import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "../data");
const ARCHIVE_REPORTS_DIR = path.join(DATA_DIR, "widata_archive", "reports");

export const CANONICAL_SOURCE_MAP = {
  BETA: "BETA",
  VIKKIBANKS: "VikkiBankS",
  YUANTA: "YSVN",
  BVSC: "BVS",
  "VIETINBANK SECURITIES": "CTS",
  "GTJA (VIETNAM)": "GTJA",
  VPBS: "VPX",
  VPBANKS: "VPX",
  VCSC: "Vietcap",
  VNDIRECT: "VNDS",
  SBSI: "SBS",
  "EVS.,JSC": "EVS",
};

export const CANONICAL_SECTOR_MAP = {
  "bất động sản khu công nghiệp": "Bất động sản khu công nghiệp",
  "bất động sản công nghiệp": "Bất động sản khu công nghiệp",
  "dệt may": "Dệt May",
  "thực phẩm và đồ uống": "Thực phẩm & Đồ uống",
  "thực phẩm & đồ uống": "Thực phẩm & Đồ uống",
  "xuất nhập khẩu": "Xuất nhập khẩu",
  logistics: "Vận tải & Logistics",
  "vận tải & logistics": "Vận tải & Logistics",
  "công nghệ và viễn thông": "Công nghệ",
  "xây lắp & đầu tư công": "Xây dựng",
  "xăng dầu": "Dầu khí",
  "nhựa pvc": "Nhựa",
};

export function normalizeSource(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "Khác";
  return CANONICAL_SOURCE_MAP[trimmed.toUpperCase()] || trimmed;
}

export function normalizeSector(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "Chưa phân loại";
  return CANONICAL_SECTOR_MAP[trimmed.toLowerCase()] || trimmed;
}

/**
 * Chuẩn hóa & kiểm duyệt URL báo cáo:
 * - Loại bỏ chuỗi "locked" (WiData che link với tài khoản khách), URL rỗng hoặc đường dẫn tương đối (tránh lỗi 404 /locked).
 * - Tự động chuyển link Vietcap `/api/cms-api/uploads/file/...` (bị SPA chặn tải trực tiếp) sang trang bài phân tích gốc `trung-tam-phan-tich/<slug>`.
 */
export function sanitizeReportUrl(rawUrl, slug = "") {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  if (s.toLowerCase() === "locked" || /\/locked(\b|$)/i.test(s)) return "";
  if (!/^https?:\/\//i.test(s)) return "";

  if (/vietcap\.com\.vn\/api\/cms-api\/uploads\//i.test(s)) {
    const cleanSlug = String(slug || "").trim().replace(/^\/+/, "").replace(/^trung-tam-phan-tich\//i, "");
    if (cleanSlug) {
      return `https://www.vietcap.com.vn/trung-tam-phan-tich/${cleanSlug}`;
    }
    return "";
  }
  return s;
}

function getReportIdPrefix(id) {
  const m = String(id || "").match(/^([a-z]+)_/i);
  return m ? m[1].toLowerCase() : "num";
}

function isGenericAutoTitle(title) {
  const t = String(title || "").trim();
  if (t.length < 16) return true;
  return /^[A-Z0-9]{2,5}\s*[:\-–]\s*(Khuyến nghị|Báo cáo cập nhật|Báo cáo Phân tích)/i.test(t);
}

function parseIsoDateMs(dateStr) {
  if (!dateStr) return 0;
  const m = String(dateStr).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 0;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function deduplicateCompanyReportRows(items) {
  if (!Array.isArray(items) || items.length <= 1) {
    return (items || []).map((item) => ({
      ...item,
      source: normalizeSource(item.source),
    }));
  }

  const normalized = items.map((item) => ({
    ...item,
    source: normalizeSource(item.source),
    downloadUrl: sanitizeReportUrl(item.downloadUrl ?? item.download_url, item.slug),
  }));

  const sorted = [...normalized].sort((a, b) => {
    const cmp = (b.date || "").localeCompare(a.date || "");
    if (cmp !== 0) return cmp;
    return String(b.id || "").localeCompare(String(a.id || ""));
  });

  const kept = [];
  const MAX_DIFF_MS = 5 * 24 * 60 * 60 * 1000;

  for (const item of sorted) {
    const itemSym = (item.symbol || "").toUpperCase().trim();
    const itemSrc = item.source.toUpperCase();
    const itemMs = parseIsoDateMs(item.date);
    const itemPrefix = getReportIdPrefix(item.id);

    let merged = false;
    for (let i = 0; i < kept.length; i++) {
      const existing = kept[i];
      if ((existing.symbol || "").toUpperCase().trim() !== itemSym) continue;
      if (existing.source.toUpperCase() !== itemSrc) continue;

      const existMs = parseIsoDateMs(existing.date);
      if (itemMs > 0 && existMs > 0 && Math.abs(existMs - itemMs) > MAX_DIFF_MS) continue;

      const existPrefix = getReportIdPrefix(existing.id);
      const bothHavePrice = existing.targetPrice != null && item.targetPrice != null;
      const samePrice = bothHavePrice && Math.abs(existing.targetPrice - item.targetPrice) <= 100;
      const crossProvider = existPrefix !== itemPrefix;

      const isDuplicate =
        (samePrice && (crossProvider || Math.abs(existMs - itemMs) <= 2 * 24 * 60 * 60 * 1000)) ||
        (crossProvider && (!bothHavePrice || samePrice));

      if (isDuplicate) {
        const existGeneric = isGenericAutoTitle(existing.title);
        const itemGeneric = isGenericAutoTitle(item.title);
        const chosenTitle =
          existGeneric && !itemGeneric
            ? item.title
            : !existGeneric && itemGeneric
              ? existing.title
              : (existing.title || "").length >= (item.title || "").length
                ? existing.title
                : item.title;

        kept[i] = {
          ...existing,
          title: chosenTitle,
          recommendation: existing.recommendation || item.recommendation,
          targetPrice: existing.targetPrice ?? item.targetPrice,
          description:
            (existing.description || "").length >= (item.description || "").length
              ? existing.description
              : item.description,
          downloadUrl: existing.downloadUrl || item.downloadUrl,
          pageCount: existing.pageCount || item.pageCount,
          thumbnailUrl: existing.thumbnailUrl || item.thumbnailUrl,
        };
        merged = true;
        break;
      }
    }

    if (!merged) kept.push(item);
  }

  return kept;
}

/**
 * Nạp ngược (Hydrate) dữ liệu lịch sử từ company_reports_snapshot.json vào SQLite
 * nếu SQLite chưa có hoặc ít bản ghi hơn snapshot (bảo vệ GitHub Actions không xóa dữ liệu cũ).
 */
export function hydrateCompanyDbFromSnapshot(db) {
  const snapPath = path.join(DATA_DIR, "company_reports_snapshot.json");
  if (!fs.existsSync(snapPath)) return 0;

  try {
    const existingCount = db.prepare("SELECT count(*) as c FROM company_reports").get()?.c || 0;
    const snap = JSON.parse(fs.readFileSync(snapPath, "utf8"));
    if (!Array.isArray(snap) || snap.length === 0) return 0;
    if (existingCount >= snap.length * 0.9) return 0;

    const stmt = db.prepare(`
      INSERT OR IGNORE INTO company_reports (
        id, symbol, title, slug, source, date, display_date,
        recommendation, target_price, page_count, description,
        download_url, thumbnail_url, pdf_key, thumb_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '')
    `);

    let inserted = 0;
    db.exec("BEGIN");
    for (const r of snap) {
      if (!r?.id || !r?.symbol || !r?.title) continue;
      const res = stmt.run(
        String(r.id),
        String(r.symbol).toUpperCase().trim(),
        String(r.title).trim(),
        r.slug || "",
        normalizeSource(r.source),
        r.date || "",
        r.displayDate || r.display_date || "",
        r.recommendation || null,
        r.targetPrice ?? r.target_price ?? null,
        Number(r.pageCount ?? r.page_count) || 0,
        r.description || "",
        r.downloadUrl || r.download_url || "",
        r.thumbnailUrl || r.thumbnail_url || ""
      );
      if (res.changes > 0) inserted++;
    }
    db.exec("COMMIT");
    console.log(`🔄 [Hydrate] Đã nạp trước ${inserted} báo cáo doanh nghiệp lịch sử từ snapshot vào SQLite.`);
    return inserted;
  } catch (err) {
    console.warn("⚠️ [Hydrate] Không thể nạp company_reports_snapshot.json:", err.message);
    return 0;
  }
}

/**
 * Nạp ngược (Hydrate) dữ liệu lịch sử từ industry_reports_snapshot.json vào SQLite.
 */
export function hydrateIndustryDbFromSnapshot(db) {
  const snapPath = path.join(DATA_DIR, "industry_reports_snapshot.json");
  if (!fs.existsSync(snapPath)) return 0;

  try {
    const existingCount = db.prepare("SELECT count(*) as c FROM industry_reports").get()?.c || 0;
    const snap = JSON.parse(fs.readFileSync(snapPath, "utf8"));
    if (!Array.isArray(snap) || snap.length === 0) return 0;
    if (existingCount >= snap.length * 0.9) return 0;

    const stmt = db.prepare(`
      INSERT OR IGNORE INTO industry_reports (
        id, slug, title, source, date, display_date, scope,
        sector_name, symbol, description, page_count,
        download_url, thumbnail_url, recommendation, target_price
      ) VALUES (?, ?, ?, ?, ?, ?, 'sector', ?, NULL, ?, ?, ?, ?, NULL, NULL)
    `);

    let inserted = 0;
    db.exec("BEGIN");
    for (const r of snap) {
      if (!r?.id || !r?.title) continue;
      const res = stmt.run(
        String(r.id),
        r.slug || "",
        String(r.title).trim(),
        normalizeSource(r.source),
        r.date || "",
        r.displayDate || r.display_date || "",
        normalizeSector(r.sectorName || r.sector_name),
        r.description || "",
        Number(r.pageCount ?? r.page_count) || 0,
        r.downloadUrl || r.download_url || "",
        r.thumbnailUrl || r.thumbnail_url || ""
      );
      if (res.changes > 0) inserted++;
    }
    db.exec("COMMIT");
    console.log(`🔄 [Hydrate] Đã nạp trước ${inserted} báo cáo ngành lịch sử từ snapshot vào SQLite.`);
    return inserted;
  } catch (err) {
    console.warn("⚠️ [Hydrate] Không thể nạp industry_reports_snapshot.json:", err.message);
    return 0;
  }
}

/**
 * Chuẩn hóa tên CTCK, tên ngành và chuyển các bài Vĩ mô bị nhầm trong industry_reports.db sang macro_reports.json.
 */
export function cleanupReportDatabases() {
  const compDbPath = path.join(DATA_DIR, "company_reports.db");
  if (fs.existsSync(compDbPath)) {
    const compDb = new DatabaseSync(compDbPath);
    try {
      const rawRows = compDb
        .prepare(
          `SELECT id, symbol, title, slug, source, date, display_date as displayDate,
                  recommendation, target_price as targetPrice, page_count as pageCount,
                  description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
           FROM company_reports
           ORDER BY date DESC, id DESC`
        )
        .all();

      const deduped = deduplicateCompanyReportRows(rawRows);
      // Loại bỏ các dòng có link bị khóa ("locked") hoặc không có URL hợp lệ để khách không bấm vào bài không đọc được
      const readable = deduped.filter((r) => Boolean(sanitizeReportUrl(r.downloadUrl, r.slug)));
      const keptIds = new Set(readable.map((r) => String(r.id)));
      const removedCount = rawRows.length - readable.length;
      const unreadableCount = deduped.length - readable.length;

      const updateStmt = compDb.prepare(`
        UPDATE company_reports
        SET title = ?, source = ?, recommendation = ?, target_price = ?,
            description = ?, download_url = ?, page_count = ?, thumbnail_url = ?
        WHERE id = ?
      `);
      const deleteStmt = compDb.prepare("DELETE FROM company_reports WHERE id = ?");

      compDb.exec("BEGIN");
      for (const r of readable) {
        updateStmt.run(
          r.title,
          r.source,
          r.recommendation ?? null,
          r.targetPrice ?? null,
          r.description || "",
          sanitizeReportUrl(r.downloadUrl, r.slug),
          Number(r.pageCount) || 0,
          r.thumbnailUrl || "",
          String(r.id)
        );
      }
      for (const raw of rawRows) {
        if (!keptIds.has(String(raw.id))) {
          deleteStmt.run(String(raw.id));
        }
      }
      compDb.exec("COMMIT");
      console.log(
        `🧹 [Cleanup] company_reports.db: chuẩn hóa CTCK/URL, khử ${removedCount} dòng (trùng + ${unreadableCount} bài locked/trống link), còn ${readable.length} bài đọc được 100%.`
      );
    } finally {
      compDb.close();
    }
  }

  const indDbPath = path.join(DATA_DIR, "industry_reports.db");
  if (fs.existsSync(indDbPath)) {
    const indDb = new DatabaseSync(indDbPath);
    try {
      // 1. Chuyển các bài "Vĩ mô & Chiến lược" bị lẫn trong industry_reports.db sang macro_reports.json
      const macroMisplaced = indDb
        .prepare(
          `SELECT id, title, source, date, download_url as downloadUrl
           FROM industry_reports
           WHERE sector_name = 'Vĩ mô & Chiến lược'`
        )
        .all();

      if (macroMisplaced.length > 0) {
        if (!fs.existsSync(ARCHIVE_REPORTS_DIR)) {
          fs.mkdirSync(ARCHIVE_REPORTS_DIR, { recursive: true });
        }
        const macroFile = path.join(ARCHIVE_REPORTS_DIR, "macro_reports.json");
        let existingMacro = [];
        if (fs.existsSync(macroFile)) {
          try {
            existingMacro = JSON.parse(fs.readFileSync(macroFile, "utf8"));
          } catch {}
        }
        const existingKeys = new Set(
          existingMacro.map((m) => `${String(m.id)}|${String(m.title || "").trim().toLowerCase()}`)
        );
        let moved = 0;
        for (const item of macroMisplaced) {
          const titleKey = String(item.title || "").trim().toLowerCase();
          const already = existingMacro.some(
            (m) => String(m.id) === String(item.id) || String(m.title || "").trim().toLowerCase() === titleKey
          );
          if (!already && !existingKeys.has(`${item.id}|${titleKey}`)) {
            existingMacro.push({
              id: item.id,
              title: item.title,
              source: normalizeSource(item.source),
              date: item.date ? `${String(item.date).slice(0, 10)}T00:00:00.000Z` : "",
              url: item.downloadUrl || "",
              category: "Báo cáo Vĩ mô",
              created_at: new Date().toISOString(),
            });
            moved++;
          }
        }
        existingMacro.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
        fs.writeFileSync(macroFile, JSON.stringify(existingMacro.slice(0, 500), null, 2), "utf8");

        indDb.prepare("DELETE FROM industry_reports WHERE sector_name = 'Vĩ mô & Chiến lược'").run();
        console.log(
          `🧹 [Cleanup] Đã chuyển ${macroMisplaced.length} bài 'Vĩ mô & Chiến lược' ra khỏi industry_reports.db (+${moved} vào macro_reports.json).`
        );
      }

      // 2. Chuẩn hóa sector_name, source & URL + xóa bài locked/trống link + khử trùng
      const indRows = indDb
        .prepare("SELECT id, slug, title, source, date, sector_name, download_url FROM industry_reports ORDER BY date DESC, id DESC")
        .all();

      const updateInd = indDb.prepare(
        "UPDATE industry_reports SET source = ?, sector_name = ?, download_url = ? WHERE id = ?"
      );
      const deleteInd = indDb.prepare("DELETE FROM industry_reports WHERE id = ?");

      const seenInd = new Map();
      let indRemoved = 0;
      let indUnreadable = 0;

      indDb.exec("BEGIN");
      for (const r of indRows) {
        const cleanUrl = sanitizeReportUrl(r.download_url, r.slug);
        if (!cleanUrl) {
          deleteInd.run(r.id);
          indRemoved++;
          indUnreadable++;
          continue;
        }
        const normSrc = normalizeSource(r.source);
        const normSec = normalizeSector(r.sector_name);
        const dedupKey = `${String(r.title || "").trim().toLowerCase()}|${normSrc.toUpperCase()}|${String(r.date || "").slice(0, 10)}`;

        if (seenInd.has(dedupKey)) {
          deleteInd.run(r.id);
          indRemoved++;
        } else {
          updateInd.run(normSrc, normSec, cleanUrl, r.id);
          seenInd.set(dedupKey, { id: r.id, download_url: cleanUrl });
        }
      }
      indDb.exec("COMMIT");
      console.log(
        `🧹 [Cleanup] industry_reports.db: chuẩn hóa ngành/URL, loại ${indRemoved} dòng (${indUnreadable} bài locked/trống link), còn ${indRows.length - indRemoved} bài đọc được 100%.`
      );
    } finally {
      indDb.close();
    }
  }

  // 3. Dọn sạch các bài locked / trống URL trong 4 file JSON Vĩ mô, Chiến lược, Trái phiếu & Tin IR
  for (const fname of ["macro_reports.json", "strategy_reports.json", "bond_reports.json", "ir_news.json"]) {
    const fp = path.join(ARCHIVE_REPORTS_DIR, fname);
    if (!fs.existsSync(fp)) continue;
    try {
      const arr = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (!Array.isArray(arr)) continue;
      const cleaned = arr
        .map((r) => ({
          ...r,
          source: normalizeSource(r.source),
          url: sanitizeReportUrl(r.url, r.slug),
        }))
        .filter((r) => Boolean(r.url));
      if (cleaned.length !== arr.length) {
        fs.writeFileSync(fp, JSON.stringify(cleaned, null, 2), "utf8");
        console.log(
          `🧹 [Cleanup] ${fname}: đã loại ${arr.length - cleaned.length} bài locked/lỗi link (còn ${cleaned.length} bài sạch).`
        );
      }
    } catch (err) {
      console.warn(`⚠️ [Cleanup] Không thể dọn ${fname}:`, err.message);
    }
  }
}

export function exportSnapshots({ force = false } = {}) {
  console.log("📦 Bắt đầu xuất snapshot JSON cho Production...");

  // 1. Export company_reports_snapshot.json (kèm safety guard chống xóa nhầm)
  const compDbPath = path.join(DATA_DIR, "company_reports.db");
  if (fs.existsSync(compDbPath)) {
    const compDb = new DatabaseSync(compDbPath, { readOnly: true });
    const rawCompRows = compDb
      .prepare(
        `
      SELECT id, symbol, title, slug, source, date, display_date as displayDate,
             recommendation, target_price as targetPrice, page_count as pageCount,
             description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
      FROM company_reports
      ORDER BY date DESC, id DESC
    `
      )
      .all();
    compDb.close();

    const compRows = deduplicateCompanyReportRows(rawCompRows);
    const compSnapshotPath = path.join(DATA_DIR, "company_reports_snapshot.json");
    let prevCount = 0;
    if (fs.existsSync(compSnapshotPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(compSnapshotPath, "utf8"));
        if (Array.isArray(prev)) prevCount = prev.length;
      } catch {}
    }

    if (!force && prevCount > 500 && compRows.length < Math.floor(prevCount * 0.75)) {
      console.warn(
        `🛑 [Safety Guard] Từ chối ghi đè company_reports_snapshot.json vì số lượng tụt bất thường (${compRows.length} < 75% của ${prevCount}). Dùng --force nếu cố ý.`
      );
    } else {
      fs.writeFileSync(compSnapshotPath, JSON.stringify(compRows, null, 2), "utf8");
      const uniqueStocks = new Set(compRows.map((r) => r.symbol)).size;
      const latestDate = compRows[0]?.date || "";
      fs.writeFileSync(
        path.join(DATA_DIR, "company_reports_summary.json"),
        JSON.stringify(
          {
            totalReports: compRows.length,
            totalSymbols: uniqueStocks,
            totalStocksWithReports: uniqueStocks,
            latestDate,
            latestReportDate: latestDate,
            updatedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        "utf8"
      );
      console.log(`✅ Xuất thành công company_reports_snapshot.json: ${compRows.length} báo cáo (${uniqueStocks} mã)`);
    }
  }

  // 2. Export industry_reports_snapshot.json & industry-reports.json (kèm safety guard)
  const indDbPath = path.join(DATA_DIR, "industry_reports.db");
  if (fs.existsSync(indDbPath)) {
    const indDb = new DatabaseSync(indDbPath, { readOnly: true });
    const indRows = indDb
      .prepare(
        `
      SELECT id, title, slug, source, date, display_date as displayDate,
             scope, symbol, recommendation, target_price as targetPrice,
             page_count as pageCount, description, download_url as downloadUrl,
             thumbnail_url as thumbnailUrl, sector_name as sectorName
      FROM industry_reports
      ORDER BY date DESC, id DESC
    `
      )
      .all()
      .map((r) => ({
        ...r,
        source: normalizeSource(r.source),
        sectorName: normalizeSector(r.sectorName),
      }));
    indDb.close();

    const indSnapshotPath = path.join(DATA_DIR, "industry_reports_snapshot.json");
    let prevIndCount = 0;
    if (fs.existsSync(indSnapshotPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(indSnapshotPath, "utf8"));
        if (Array.isArray(prev)) prevIndCount = prev.length;
      } catch {}
    }

    if (!force && prevIndCount > 100 && indRows.length < Math.floor(prevIndCount * 0.75)) {
      console.warn(
        `🛑 [Safety Guard] Từ chối ghi đè industry_reports_snapshot.json vì số lượng tụt bất thường (${indRows.length} < 75% của ${prevIndCount}).`
      );
    } else {
      fs.writeFileSync(indSnapshotPath, JSON.stringify(indRows, null, 2), "utf8");
      const sectorSet = new Set();
      for (const row of indRows) {
        if (row.sectorName && row.sectorName !== "Chưa phân loại") {
          sectorSet.add(row.sectorName);
        }
      }
      fs.writeFileSync(
        path.join(DATA_DIR, "industry-reports.json"),
        JSON.stringify(
          {
            updatedAt: new Date().toISOString(),
            total: indRows.length,
            availableSectors: Array.from(sectorSet).sort(),
            reports: indRows,
          },
          null,
          2
        ),
        "utf8"
      );
      console.log(`✅ Xuất thành công industry_reports_snapshot.json: ${indRows.length} báo cáo`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  if (args.has("--cleanup")) {
    cleanupReportDatabases();
  }
  exportSnapshots({ force: args.has("--force") });
}
