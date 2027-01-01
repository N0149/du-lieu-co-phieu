/**
 * Smart Earnings Season Sync (Đồng bộ BCTC thông minh — Cập nhật sớm, chống nghẽn mạng)
 *
 * Nguyên lý 2 chế độ giúp khách hàng thấy BCTC Q4/2026 (và các quý khác) sớm nhất
 * mà KHÔNG BAO GIỜ cào tràn lan 1.530 mã gây nghẽn mạng hay dính 429:
 *
 *   1. --mode=delta (Chạy nhẹ nhiều lần/ngày sau khi sync-disclosures):
 *      - Đọc corporate_disclosures.db & bctc_q*_live_alerts.json để tìm CHỈ NHỮNG MÃ
 *        vừa công bố BCTC / Giải trình KQKD trong 10 ngày gần nhất MÀ CHƯA CÓ KỲ MỤC TIÊU
 *        trong financial_statements.db.
 *      - Áp dụng cooldown 3 giờ/mã (tránh cào lại liên tục khi nguồn API chưa kịp số hóa PDF).
 *      - Cào cực nhẹ: concurrency=2, delay=200ms, tối đa 60 mã/lượt (~10–25 giây).
 *      - Nếu có >= 1 mã lên số mới, tùy chọn tự biên dịch lại screener_stocks_snapshot.json (--rebuild-screener).
 *
 *   2. --mode=missing-batch (Chạy vét ban đêm 01:30 sáng giờ VN trong tháng mùa BCTC):
 *      - Tìm các mã CHƯA CÓ KỲ MỤC TIÊU trong financial_statements.db theo thứ tự vốn hóa lớn -> nhỏ.
 *      - Chỉ cào theo lô nhỏ (mặc định --limit=250 mã/đêm, concurrency=2, delay=220ms).
 *      - Đảm bảo không sót mã nào (kể cả mã không có tin CafeF) mà vẫn siêu êm cho VPS/mạng.
 *
 * Cách dùng:
 *   node scripts/sync-earnings-smart.mjs --mode=delta
 *   node scripts/sync-earnings-smart.mjs --mode=delta --rebuild-screener
 *   node scripts/sync-earnings-smart.mjs --mode=missing-batch --limit=250
 *   node scripts/sync-earnings-smart.mjs --mode=delta --period=2026-Q3 --dry-run
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");

const FS_DB_PATH = path.join(DATA_DIR, "financial_statements.db");
const DISC_DB_PATH = path.join(DATA_DIR, "corporate_disclosures.db");
const MANIFEST_PATH = path.join(DATA_DIR, "longlive_manifest.json");
const STATE_PATH = path.join(DATA_DIR, ".earnings_sync_state.json");
const LOCK_PATH = path.join(DATA_DIR, ".earnings_sync.lock");

const CIPHER_KEY_HEX = "fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5";
const API_BASE_URL = "https://api.ruatichsan.com/api/v1/data/public/financial-statements";
const RTZ1_MAGIC = [82, 84, 90, 49];

const NOISE_REGEX =
  /tăng trần|giảm sàn|nhân sự|bổ nhiệm|miễn nhiệm|kiểm toán nội bộ|ủy ban kiểm toán|ban kiểm toán|hợp đồng kiểm toán|doanh nghiệp kiểm toán|chọn đơn vị kiểm toán|lựa chọn công ty kiểm toán|lựa chọn đơn vị kiểm toán|phê duyệt.{0,20}(đơn vị|công ty|doanh nghiệp) kiểm toán|thay đổi.{0,20}(đơn vị|công ty|doanh nghiệp) kiểm toán|báo cáo (tình hình )?quản trị|quản trị công ty|đăng ký mô hình|kiểm toán nhà nước|kết luận thanh tra|thanh tra chính phủ|gia hạn (thời gian )?nộp|kế hoạch kinh doanh quý/i;

let cryptoKeyCache = null;

function getVnNow() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000);
}

/**
 * Tự động suy luận kỳ BCTC mục tiêu theo lịch thực tế Việt Nam:
 * - Tháng 1, 2, 3 (và từ 25/12 trở đi): Mùa Q4 năm trước (hoặc năm hiện tại nếu tháng 12)
 * - Tháng 4, 5, 6: Mùa Q1 năm hiện tại
 * - Tháng 7, 8, 9: Mùa Q2 năm hiện tại
 * - Tháng 10, 11, 1–24/12: Mùa Q3 năm hiện tại
 */
function detectTargetPeriod() {
  const vn = getVnNow();
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth() + 1;
  const d = vn.getUTCDate();

  if (m === 12 && d >= 25) return { year: y, quarter: 4, id: `${y}-Q4` };
  if (m >= 1 && m <= 3) return { year: y - 1, quarter: 4, id: `${y - 1}-Q4` };
  if (m >= 4 && m <= 6) return { year: y, quarter: 1, id: `${y}-Q1` };
  if (m >= 7 && m <= 9) return { year: y, quarter: 2, id: `${y}-Q2` };
  return { year: y, quarter: 3, id: `${y}-Q3` };
}

function parsePeriodArg(raw) {
  if (!raw) return detectTargetPeriod();
  const m = String(raw).trim().toUpperCase().match(/^(\d{4})-Q([1-4])$/);
  if (!m) return detectTargetPeriod();
  const year = Number(m[1]);
  const quarter = Number(m[2]);
  return { year, quarter, id: `${year}-Q${quarter}` };
}

function getFiscalDateLikePattern(year, quarter) {
  if (quarter === 1) return [`"${year}-01-`, `"${year}-02-`, `"${year}-03-`];
  if (quarter === 2) return [`"${year}-04-`, `"${year}-05-`, `"${year}-06-`];
  if (quarter === 3) return [`"${year}-07-`, `"${year}-08-`, `"${year}-09-`];
  return [`"${year}-10-`, `"${year}-11-`, `"${year}-12-`];
}

function hasPeriodInFiscalDates(fiscalDates, kqkd, year, quarter) {
  if (!Array.isArray(fiscalDates)) return false;
  for (let i = 0; i < fiscalDates.length; i++) {
    const m = String(fiscalDates[i] || "").match(/^(\d{4})-(\d{2})/);
    if (!m) continue;
    if (Number(m[1]) === year && Math.ceil(Number(m[2]) / 3) === quarter) {
      // Đảm bảo thực sự có ít nhất 1 chỉ tiêu KQKD khác null ở quý này (loại placeholder rỗng kiểu HGM)
      if (!Array.isArray(kqkd) || kqkd.length === 0) return false;
      return kqkd.some((row) => typeof row?.[i + 3] === "number" && Number.isFinite(row[i + 3]));
    }
  }
  return false;
}

function acquireLock() {
  if (fs.existsSync(LOCK_PATH)) {
    try {
      const stat = fs.statSync(LOCK_PATH);
      const ageMs = Date.now() - stat.mtimeMs;
      // Nếu lock cũ quá 35 phút thì coi như bị crash trước đó -> gỡ lock
      if (ageMs < 35 * 60 * 1000) {
        return false;
      }
    } catch {}
  }
  fs.writeFileSync(LOCK_PATH, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
  return true;
}

function releaseLock() {
  try {
    if (fs.existsSync(LOCK_PATH)) fs.unlinkSync(LOCK_PATH);
  } catch {}
}

function loadSyncState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      return JSON.parse(fs.readFileSync(STATE_PATH, "utf-8"));
    }
  } catch {}
  return { attempted: {} };
}

function saveSyncState(state) {
  try {
    // Dọn dẹp entry quá 14 ngày để file state luôn nhỏ gọn
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const cleaned = {};
    for (const [k, ts] of Object.entries(state.attempted || {})) {
      if (typeof ts === "number" && ts > cutoff) cleaned[k] = ts;
    }
    fs.writeFileSync(STATE_PATH, JSON.stringify({ attempted: cleaned }, null, 2));
  } catch {}
}

function loadCapSortedTickers() {
  const capMap = new Map();
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      const data = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
      if (Array.isArray(data.items)) {
        for (const item of data.items) {
          const sym = String(item?.t || "").toUpperCase().trim();
          if (sym) capMap.set(sym, Number(item.cap || 0));
        }
      }
    } catch {}
  }
  const sorted = Array.from(capMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([sym]) => sym);
  return { sorted, capMap };
}

function getAlreadyReportedSet(year, quarter) {
  const set = new Set();
  if (!fs.existsSync(FS_DB_PATH)) return set;
  const db = new DatabaseSync(FS_DB_PATH, { readOnly: true });
  try {
    db.exec("PRAGMA busy_timeout = 5000;");
    const patterns = getFiscalDateLikePattern(year, quarter);
    const whereClause = patterns.map(() => "fiscal_dates LIKE ?").join(" OR ");
    const params = patterns.map((p) => `%${p}%`);
    const rows = db
      .prepare(
        `SELECT symbol, fiscal_dates, kqkd FROM financial_statements WHERE period_type = 'quarter' AND (${whereClause})`
      )
      .all(...params);
    for (const r of rows) {
      if (!r?.symbol) continue;
      try {
        const fd = JSON.parse(r.fiscal_dates || "[]");
        const kq = JSON.parse(r.kqkd || "[]");
        if (hasPeriodInFiscalDates(fd, kq, year, quarter)) {
          set.add(String(r.symbol).toUpperCase().trim());
        }
      } catch {}
    }
  } finally {
    db.close();
  }
  return set;
}

function titleMatchesTargetPeriod(title, year, quarter) {
  const t = (title || "").toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t || NOISE_REGEX.test(t)) return false;
  if (!/(bctc|báo cáo tài chính|soát xét|kqkd|kết quả kinh doanh|lợi nhuận|giải trình)/i.test(t)) {
    return false;
  }
  const hasYear = t.includes(String(year));
  if (!hasYear && /20\d{2}/.test(t)) return false;
  if (quarter === 4 && /quý\s*(1|2|3|i|ii|iii)\b|\bq[123]\b|bán niên|6 tháng|9 tháng/i.test(t) && !/quý\s*(4|iv)\b|\bq4\b/i.test(t)) {
    return false;
  }
  return true;
}

function getDeltaCandidatesFromRadar(year, quarter, lookbackDays = 14) {
  const candidates = new Set();

  // 1. Nguồn corporate_disclosures.db
  if (fs.existsSync(DISC_DB_PATH)) {
    const db = new DatabaseSync(DISC_DB_PATH, { readOnly: true });
    try {
      db.exec("PRAGMA busy_timeout = 3000;");
      const sinceDate = new Date(Date.now() + 7 * 60 * 60 * 1000 - lookbackDays * 86400 * 1000)
        .toISOString()
        .slice(0, 10);
      const rows = db
        .prepare(
          `SELECT symbol, title FROM disclosures
           WHERE doc_type IN ('BCTC_SOAT_XET', 'GIAI_TRINH_KQKD')
             AND published_at >= ?
           ORDER BY published_at DESC`
        )
        .all(sinceDate);

      for (const r of rows) {
        const sym = String(r.symbol || "").toUpperCase().trim();
        const title = String(r.title || "");
        if (!sym || sym.length > 5) continue;
        if (!titleMatchesTargetPeriod(title, year, quarter)) continue;
        candidates.add(sym);
      }
    } catch (err) {
      console.warn("⚠️ Không đọc được corporate_disclosures.db:", err.message);
    } finally {
      db.close();
    }
  }

  // 2. Nguồn bctc_q*_live_alerts.json
  const alertFiles = [
    path.join(DATA_DIR, `bctc_q${quarter}_${year}_live_alerts.json`),
    path.join(DATA_DIR, `bctc_q${quarter}_live_alerts.json`),
  ];
  for (const fp of alertFiles) {
    if (!fs.existsSync(fp)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(fp, "utf-8"));
      const arr = Array.isArray(raw) ? raw : Object.values(raw || {});
      for (const item of arr) {
        const sym = String(item?.ticker || "").toUpperCase().trim();
        if (sym && sym.length <= 5) candidates.add(sym);
      }
    } catch {}
  }

  return Array.from(candidates);
}

function isRtz1Compressed(buf) {
  if (!buf || buf.length < RTZ1_MAGIC.length) return false;
  return RTZ1_MAGIC.every((b, i) => buf[i] === b);
}

async function decompressRtz1Gzip(buf) {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(buf);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function getCryptoKey() {
  if (cryptoKeyCache) return cryptoKeyCache;
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g).map((h) => parseInt(h, 16)));
  cryptoKeyCache = await crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, ["decrypt"]);
  return cryptoKeyCache;
}

async function decryptApiResponse(res) {
  if (res.headers.get("X-Encrypted") !== "1") return await res.json();
  const buf = await res.arrayBuffer();
  const key = await getCryptoKey();
  const rawBytes = new Uint8Array(buf);
  const iv = rawBytes.slice(0, 12);
  const ciphertext = rawBytes.slice(12);
  const decryptedBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  const decryptedBytes = new Uint8Array(decryptedBuf);
  const finalBytes = isRtz1Compressed(decryptedBytes)
    ? await decompressRtz1Gzip(decryptedBytes.subarray(RTZ1_MAGIC.length))
    : decryptedBytes;
  return JSON.parse(new TextDecoder().decode(finalBytes));
}

async function fetchStatement(symbol, periodType, retries = 2) {
  const url = `${API_BASE_URL}/${periodType}/${encodeURIComponent(symbol)}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Origin: "https://ruatichsan.com",
          Referer: `https://ruatichsan.com/company?symbol=${symbol}`,
        },
      });
      clearTimeout(timer);

      if (res.status === 429) {
        // Backoff lịch sự khi nguồn giới hạn tốc độ
        await new Promise((r) => setTimeout(r, attempt * 3000));
        continue;
      }
      if (!res.ok) return null;
      return await decryptApiResponse(res);
    } catch {
      if (attempt === retries) return null;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.find((a) => a.startsWith("--mode="))?.split("=")[1] || "delta";
  const periodRaw = args.find((a) => a.startsWith("--period="))?.split("=")[1];
  const limitArg = Number(args.find((a) => a.startsWith("--limit="))?.split("=")[1]);
  const concurrencyArg = Number(args.find((a) => a.startsWith("--concurrency="))?.split("=")[1]) || 2;
  const delayArg = Number(args.find((a) => a.startsWith("--delay="))?.split("=")[1]) || 200;
  const cooldownHoursArg = Number(args.find((a) => a.startsWith("--cooldown-hours="))?.split("=")[1]);
  const dryRun = args.includes("--dry-run");
  const rebuildScreener = args.includes("--rebuild-screener");

  const period = parsePeriodArg(periodRaw);
  const cooldownMs =
    (Number.isFinite(cooldownHoursArg) ? cooldownHoursArg : mode === "delta" ? 3 : 20) * 60 * 60 * 1000;
  const maxBatch = Number.isFinite(limitArg) && limitArg > 0 ? limitArg : mode === "delta" ? 60 : 250;

  if (!dryRun && !acquireLock()) {
    console.log("⏭️  Một tiến trình đồng bộ BCTC khác đang chạy — bỏ qua lượt này để tránh nghẽn mạng.");
    return;
  }

  try {
    const reportedSet = getAlreadyReportedSet(period.year, period.quarter);
    const { sorted: allSorted, capMap } = loadCapSortedTickers();
    const state = loadSyncState();
    const now = Date.now();

    let rawTargets = [];
    if (mode === "delta") {
      const radarTickers = getDeltaCandidatesFromRadar(period.year, period.quarter, 14);
      rawTargets = radarTickers.filter((sym) => !reportedSet.has(sym));
      // Ưu tiên vốn hóa lớn trước
      rawTargets.sort((a, b) => (capMap.get(b) || 0) - (capMap.get(a) || 0));
    } else {
      // missing-batch: lấy các mã chưa có kỳ mới theo vốn hóa lớn -> nhỏ
      rawTargets = allSorted.filter((sym) => !reportedSet.has(sym));
    }

    // Lọc bỏ mã vừa mới kiểm tra trong thời gian cooldown (tránh cào lặp vô ích)
    const filteredTargets = rawTargets
      .filter((sym) => {
        const key = `${period.id}:${sym}`;
        const lastAttempt = state.attempted?.[key] || 0;
        return now - lastAttempt >= cooldownMs;
      })
      .slice(0, maxBatch);

    console.log("================================================================");
    console.log(`🎯 SMART EARNINGS SYNC [${mode.toUpperCase()}] · Kỳ mục tiêu: ${period.id}`);
    console.log(
      `📊 Đã có trong DB: ${reportedSet.size} mã | Ứng viên cần kiểm tra: ${rawTargets.length} | Lượt này: ${filteredTargets.length} mã`
    );
    console.log(`🛡️  Tốc độ an toàn: concurrency=${concurrencyArg}, delay=${delayArg}ms, cooldown=${(cooldownMs / 3600000).toFixed(1)}h`);
    console.log("================================================================");

    if (filteredTargets.length === 0) {
      console.log("✅ Không có mã mới cần kéo ở lượt này — 0 request gửi đi.");
      return;
    }

    if (dryRun) {
      console.log("🔍 [DRY-RUN] Top mã sẽ cào:", filteredTargets.slice(0, 25).join(", "));
      return;
    }

    const db = new DatabaseSync(FS_DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");

    const upsertStmt = db.prepare(`
      INSERT OR REPLACE INTO financial_statements (
        symbol, period_type, fiscal_dates, cdkt, kqkd, lctt, data_source, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
    `);

    let newlyReportedCount = 0;
    const newlyReportedTickers = [];
    let checkedCount = 0;
    let idx = 0;
    const startedAt = Date.now();

    async function worker() {
      while (idx < filteredTargets.length) {
        const currentIdx = idx++;
        const sym = filteredTargets[currentIdx];
        if (!sym) break;

        try {
          // Chỉ kéo quarter trước — cực nhẹ! Chỉ kéo thêm annual nếu thực sự có kỳ mới (hoặc Q4)
          const qData = await fetchStatement(sym, "quarter");
          checkedCount++;
          state.attempted[`${period.id}:${sym}`] = Date.now();

          if (qData && Array.isArray(qData.fiscalDates) && qData.fiscalDates.length > 0) {
            const hasNew = hasPeriodInFiscalDates(qData.fiscalDates, qData.kqkd, period.year, period.quarter);
            if (hasNew) {
              upsertStmt.run(
                sym,
                "quarter",
                JSON.stringify(qData.fiscalDates),
                JSON.stringify(qData.cdkt || []),
                JSON.stringify(qData.kqkd || []),
                JSON.stringify(qData.lctt || []),
                qData.dataSource || "Ruatichsan"
              );

              // Khi đã có Q4 mới -> kéo luôn bản annual cho khớp cả năm
              if (period.quarter === 4) {
                const aData = await fetchStatement(sym, "annual");
                if (aData && Array.isArray(aData.fiscalDates) && aData.fiscalDates.length > 0) {
                  upsertStmt.run(
                    sym,
                    "annual",
                    JSON.stringify(aData.fiscalDates),
                    JSON.stringify(aData.cdkt || []),
                    JSON.stringify(aData.kqkd || []),
                    JSON.stringify(aData.lctt || []),
                    aData.dataSource || "Ruatichsan"
                  );
                }
              }

              newlyReportedCount++;
              newlyReportedTickers.push(sym);
              console.log(`  ✅ [${checkedCount}/${filteredTargets.length}] ${sym} ĐÃ LÊN SỐ ${period.id}!`);
            }
          }
        } catch (err) {
          console.warn(`  ⚠️ Lỗi kiểm tra ${sym}:`, err.message);
        }

        if (delayArg > 0) {
          await new Promise((r) => setTimeout(r, delayArg));
        }
      }
    }

    await Promise.all(Array.from({ length: concurrencyArg }, () => worker()));
    db.close();
    saveSyncState(state);

    const sec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log("----------------------------------------------------------------");
    console.log(
      `🏁 Hoàn tất trong ${sec}s | Đã kiểm tra: ${checkedCount} mã | Lên số mới ${period.id}: ${newlyReportedCount} mã`
    );
    if (newlyReportedTickers.length > 0) {
      console.log(`🆕 Danh sách mới cập nhật: ${newlyReportedTickers.join(", ")}`);
    }

    // Tự động biên dịch lại screener snapshot nếu có mã mới lên số và được bật --rebuild-screener
    if (rebuildScreener && newlyReportedCount > 0) {
      console.log("🔄 Phát hiện BCTC mới -> Đang cập nhật lại screener_stocks_snapshot.json...");
      try {
        execSync("node scripts/sync-screener-snapshot.mjs", { cwd: ROOT_DIR, stdio: "inherit" });
      } catch (err) {
        console.warn("⚠️ Lỗi khi rebuild screener snapshot:", err.message);
      }
    }
  } finally {
    releaseLock();
  }
}

main().catch((err) => {
  releaseLock();
  console.error(err);
  process.exit(1);
});
