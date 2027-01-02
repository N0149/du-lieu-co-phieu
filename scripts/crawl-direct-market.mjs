/**
 * Crawl Direct Market Bot
 * Bot tự động cào và cập nhật dữ liệu tài chính trực tiếp từ CafeF & 24hMoney
 * Hoàn toàn độc lập, không phụ thuộc vào ruatichsan.com.
 *
 * Chế độ hoạt động (--mode):
 *   --mode=valuation     : Cập nhật Định Giá & Điểm 360° (Chạy 16:16 hàng ngày)
 *   --mode=insider       : Cập nhật Lịch Sử Giao Dịch Nội Bộ (Chạy 18:36 hàng ngày)
 *   --mode=shareholders  : Cập nhật Cổ Đông Lớn & Công Ty Con (Chạy ngày 1 hàng tháng)
 *   --mode=all           : Cập nhật toàn diện (Mặc định)
 *
 * Tùy chọn phạm vi:
 *   --symbol=TCB         : Cào 1 mã chỉ định
 *   --top=100            : Cào Top 100 mã vốn hóa lớn nhất
 *   --all                : Cào toàn bộ 1.530 mã
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.resolve(ROOT_DIR, "data");

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

function parseDateMs(dateStr) {
  if (!dateStr) return "";
  const match = String(dateStr).match(/\/Date\((\d+)\)\//);
  if (match) {
    const d = new Date(parseInt(match[1], 10));
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }
  if (String(dateStr).includes("-")) {
    const parts = String(dateStr).split("T")[0].split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return String(dateStr);
}

const SLICE_COLORS = [
  "#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6",
  "#ec4899", "#06b6d4", "#f97316", "#14b8a6", "#6366f1"
];

function initDatabases() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const evalCacheDir = path.join(DATA_DIR, "evaluation_cache");
  const shCacheDir = path.join(DATA_DIR, "shareholder_cache");
  if (!fs.existsSync(evalCacheDir)) fs.mkdirSync(evalCacheDir, { recursive: true });
  if (!fs.existsSync(shCacheDir)) fs.mkdirSync(shCacheDir, { recursive: true });

  const profileDb = new DatabaseSync(path.join(DATA_DIR, "company_profiles.db"));
  profileDb.exec(`
    CREATE TABLE IF NOT EXISTS company_profiles (
      symbol TEXT PRIMARY KEY,
      foreign_rate REAL,
      state_rate REAL,
      other_rate REAL,
      raw_json TEXT,
      updated_at TEXT
    );
  `);

  const evalDb = new DatabaseSync(path.join(DATA_DIR, "stock_evaluations.db"));
  evalDb.exec(`
    CREATE TABLE IF NOT EXISTS stock_evaluations (
      symbol TEXT PRIMARY KEY,
      score360_total REAL,
      score360_rating TEXT,
      pe_vs_median REAL,
      pb_vs_median REAL,
      ps_vs_median REAL,
      pe_forward REAL,
      pb_forward REAL,
      pe_forward_vs_median REAL,
      pb_forward_vs_median REAL,
      raw_json TEXT,
      updated_at TEXT
    );
  `);

  return { profileDb, evalDb };
}

// 1. Cập nhật Định Giá & Điểm 360° (24hMoney)
async function syncValuationOnly(sym, evalDb, now) {
  const moneyRes = await fetch(`https://api-finance-t19.24hmoney.vn/v2/ios/companies/index?symbol=${sym}`, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!moneyRes.ok) return;

  const json = await moneyRes.json();
  const m = json.data || {};
  const pe = Number(m.pe) || null;
  const pb = Number(m.pb) || null;
  const eps = Number(m.eps) || null;
  const bvps = Number(m.bvps) || null;
  const marketCap = Number(m.market_cap) || null;
  const sharesOut = Number(m.circulation_vol) || null;
  const volume10d = Number(m.avg_trading_vol) || null;
  const beta = Number(m.the_beta) || null;

  // Giữ nguyên các trường lịch sử/kiểm toán/score360 hiện có (không ghi đè bằng số hardcode giả và không xóa dates/bvps/auditor)
  let existingRaw = {};
  let existingDbRow = null;
  try {
    existingDbRow = evalDb.prepare("SELECT * FROM stock_evaluations WHERE symbol = ?").get(sym);
    if (existingDbRow?.raw_json) {
      existingRaw = typeof existingDbRow.raw_json === "string" ? JSON.parse(existingDbRow.raw_json) : existingDbRow.raw_json;
    }
  } catch {}
  const cachePath = path.join(DATA_DIR, "evaluation_cache", `${sym}.json`);
  if (!existingRaw || Object.keys(existingRaw).length === 0) {
    try {
      if (fs.existsSync(cachePath)) existingRaw = JSON.parse(fs.readFileSync(cachePath, "utf-8"));
    } catch {}
  }

  const prevMetrics = existingRaw?.metrics || {};
  const prevScore = existingRaw?.score360 || (existingDbRow?.score360_total != null ? {
    total: existingDbRow.score360_total,
    ratingText: existingDbRow.score360_rating,
    peVsMedian: existingDbRow.pe_vs_median,
    pbVsMedian: existingDbRow.pb_vs_median,
    psVsMedian: existingDbRow.ps_vs_median,
    peForward: existingDbRow.pe_forward,
    peForwardVsMedian: existingDbRow.pe_forward_vs_median,
    pbForward: existingDbRow.pb_forward,
    pbForwardVsMedian: existingDbRow.pb_forward_vs_median,
  } : null);

  const evalData = {
    ...existingRaw,
    symbol: sym,
    score360: prevScore,
    price: m.price != null ? Number(m.price) : (existingRaw?.price ?? null),
    metrics: {
      ...prevMetrics,
      marketCap: marketCap ?? prevMetrics.marketCap ?? null,
      pe: pe ?? prevMetrics.pe ?? null,
      eps: eps ?? prevMetrics.eps ?? null,
      volume10d: volume10d ?? prevMetrics.volume10d ?? null,
      pb: pb ?? prevMetrics.pb ?? null,
      ps: prevMetrics.ps ?? null,
      bvps: bvps ?? prevMetrics.bvps ?? null,
      sharesOut: sharesOut ?? prevMetrics.sharesOut ?? null,
      evEbitda: m.ev_per_ebitda || prevMetrics.evEbitda || null,
      beta: beta ?? prevMetrics.beta ?? null,
      auditor: m.audit_firm_name || prevMetrics.auditor || null,
    },
  };

  const evalStmt = evalDb.prepare(`
    INSERT INTO stock_evaluations (
      symbol, score360_total, score360_rating, pe_vs_median, pb_vs_median, ps_vs_median,
      pe_forward, pb_forward, pe_forward_vs_median, pb_forward_vs_median, raw_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(symbol) DO UPDATE SET
      score360_total=COALESCE(excluded.score360_total, stock_evaluations.score360_total),
      score360_rating=COALESCE(excluded.score360_rating, stock_evaluations.score360_rating),
      pe_vs_median=COALESCE(excluded.pe_vs_median, stock_evaluations.pe_vs_median),
      pb_vs_median=COALESCE(excluded.pb_vs_median, stock_evaluations.pb_vs_median),
      ps_vs_median=COALESCE(excluded.ps_vs_median, stock_evaluations.ps_vs_median),
      pe_forward=COALESCE(excluded.pe_forward, stock_evaluations.pe_forward),
      pb_forward=COALESCE(excluded.pb_forward, stock_evaluations.pb_forward),
      pe_forward_vs_median=COALESCE(excluded.pe_forward_vs_median, stock_evaluations.pe_forward_vs_median),
      pb_forward_vs_median=COALESCE(excluded.pb_forward_vs_median, stock_evaluations.pb_forward_vs_median),
      raw_json=excluded.raw_json,
      updated_at=excluded.updated_at
  `);
  evalStmt.run(
    sym,
    prevScore?.total ?? null,
    prevScore?.ratingText ?? null,
    prevScore?.peVsMedian ?? null,
    prevScore?.pbVsMedian ?? null,
    prevScore?.psVsMedian ?? null,
    prevScore?.peForward ?? null,
    prevScore?.pbForward ?? null,
    prevScore?.peForwardVsMedian ?? null,
    prevScore?.pbForwardVsMedian ?? null,
    JSON.stringify(evalData),
    now
  );

  fs.writeFileSync(cachePath, JSON.stringify(evalData, null, 2), "utf-8");
}

// 2. Cập nhật Giao dịch nội bộ (CafeF)
async function syncInsiderOnly(sym, profileDb, now) {
  const tradesRes = await fetch(`https://cafef.vn/du-lieu/Ajax/PageNew/DataHistory/GDCoDong.ashx?Symbol=${sym}&PageIndex=1&PageSize=100`, {
    headers: { "User-Agent": USER_AGENT, Referer: "https://cafef.vn/" },
  });
  if (!tradesRes.ok) return;

  const json = await tradesRes.json();
  const rawTrades = json.Data?.Data || [];
  const insiderTrades = [];
  for (const t of rawTrades) {
    const realBuy = Number(t.RealBuyVolume) || 0;
    const realSell = Number(t.RealSellVolume) || 0;
    const planBuy = Number(t.PlanBuyVolume) || 0;
    const planSell = Number(t.PlanSellVolume) || 0;
    const tradeDate = parseDateMs(t.RealEndDate || t.PlanEndDate || t.PlanBeginDate || t.PublishedDate);
    const volumeBefore = t.VolumeBeforeTransaction != null ? Number(t.VolumeBeforeTransaction) : undefined;
    const volumeAfter = Number(t.VolumeAfterTransaction) || 0;
    const ownershipRate = Number(t.TyLeSoHuu) || undefined;

    const base = {
      traderName: (t.TransactionMan || "—").replace(/<[^>]+>/g, "").trim(),
      traderPosition: (t.TransactionManPosition || "").trim(),
      leaderName: (t.RelatedMan || "").replace(/<[^>]+>/g, "").trim(),
      leaderPosition: (t.RelatedManPosition || "").trim(),
      tradeDate,
      volumeBefore,
      volumeAfter,
      ownershipRate,
    };

    if (realSell > 0 || planSell > 0) {
      insiderTrades.push({
        ...base,
        action: "SELL",
        volumeTraded: realSell,
        volumeRegistered: planSell,
      });
    }
    if (realBuy > 0 || planBuy > 0) {
      insiderTrades.push({
        ...base,
        action: "BUY",
        volumeTraded: realBuy,
        volumeRegistered: planBuy,
      });
    }
    if (realSell === 0 && planSell === 0 && realBuy === 0 && planBuy === 0) {
      insiderTrades.push({
        ...base,
        action: "NONE",
        volumeTraded: 0,
        volumeRegistered: 0,
      });
    }
  }

  insiderTrades.sort((a, b) => {
    const parseTs = (s) => {
      const p = (s || "").split("/");
      return p.length === 3 ? new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0])).getTime() : 0;
    };
    return parseTs(b.tradeDate) - parseTs(a.tradeDate);
  });

  // Đọc dữ liệu cũ để ghép vào (bảo toàn cơ cấu cổ đông và công ty con)
  const cacheFile = path.join(DATA_DIR, "shareholder_cache", `${sym}.json`);
  let existingProfile = { symbol: sym, ownership: { foreign: 0, state: 0, other: 100, shareholders: [], pieChartData: [] }, subsidiaries: [] };
  if (fs.existsSync(cacheFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf-8"));
      if (parsed.ownership) existingProfile.ownership = parsed.ownership;
      if (parsed.subsidiaries) existingProfile.subsidiaries = parsed.subsidiaries;
      if (parsed.giao_dich_noi_bo) existingProfile.giao_dich_noi_bo = parsed.giao_dich_noi_bo;
    } catch {}
  }

  existingProfile.insiderTrades = insiderTrades;

  const profileStmt = profileDb.prepare(`
    INSERT INTO company_profiles (symbol, foreign_rate, state_rate, other_rate, raw_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(symbol) DO UPDATE SET
      raw_json=excluded.raw_json,
      updated_at=excluded.updated_at
  `);
  profileStmt.run(sym, existingProfile.ownership.foreign, existingProfile.ownership.state, existingProfile.ownership.other, JSON.stringify(existingProfile), now);
  fs.writeFileSync(cacheFile, JSON.stringify(existingProfile, null, 2), "utf-8");
}

// 3. Cập nhật Cổ đông & Công ty con (CafeF)
async function syncShareholdersOnly(sym, profileDb, now) {
  const [coDongRes, subsRes] = await Promise.allSettled([
    fetch(`https://cafef.vn/du-lieu/Ajax/PageNew/CoCauSoHuu.ashx?Symbol=${sym}`, {
      headers: { "User-Agent": USER_AGENT, Referer: "https://cafef.vn/" },
    }),
    fetch(`https://cafef.vn/du-lieu/Ajax/PageNew/GetDataSubsidiaries.ashx?Symbol=${sym}`, {
      headers: { "User-Agent": USER_AGENT, Referer: "https://cafef.vn/" },
    }),
  ]);

  let rawList = [];
  let foreignRate = 0;
  let stateRate = 0;
  let otherRate = 100;

  if (coDongRes.status === "fulfilled" && coDongRes.value.ok) {
    try {
      const json = await coDongRes.value.json();
      const data = json.Data || {};
      foreignRate = Number(data.NuocNgoai) || 0;
      stateRate = Number(data.NhaNuoc) || 0;
      otherRate = Number(data.Khac) || (100 - foreignRate - stateRate);
      rawList = data.CoDongSoHuu || [];
    } catch {}
  }

  const shareholders = rawList
    .map((item) => {
      const rateStr = String(item.AssetRate || "0").replace(",", ".");
      return {
        name: item.Name || "—",
        shares: item.AssetVolume || "—",
        rate: parseFloat(rateStr) || 0,
        updated: item.UpdatedDate || "—",
      };
    })
    .sort((a, b) => b.rate - a.rate);

  const top9 = shareholders.slice(0, 9);
  const top9Sum = top9.reduce((acc, cur) => acc + cur.rate, 0);
  const dynamicOtherRate = Math.max(0, parseFloat((100 - top9Sum).toFixed(2)));

  const pieChartData = top9.map((sh, idx) => ({
    name: sh.name,
    value: sh.rate,
    color: SLICE_COLORS[idx % SLICE_COLORS.length],
  }));
  if (dynamicOtherRate > 0) {
    pieChartData.push({ name: "Cổ đông khác", value: dynamicOtherRate, color: "#64748b" });
  }

  const subsidiaries = [];
  if (subsRes.status === "fulfilled" && subsRes.value.ok) {
    try {
      const json = await subsRes.value.json();
      const data = json.Data || {};
      const rawSubs = data.Subsidiaries || data.cong_ty_con || [];
      const rawAffs = data.AssociatedCompanies || data.cong_ty_lien_ket || data.Affiliates || [];
      const rawOther = data.OtherCompanies || [];
      for (const s of rawSubs) {
        subsidiaries.push({
          name: s.Name || "—",
          charterCapital: Number(s.TotalCapital) || 0,
          contributedCapital: Number(s.SharedCapital) || 0,
          ownershipRate: Number(s.OwnershipRate) || 0,
          type: "subsidiary",
          note: s.Note || s.TradeCenter || "",
        });
      }
      for (const a of rawAffs) {
        subsidiaries.push({
          name: a.Name || "—",
          charterCapital: Number(a.TotalCapital) || 0,
          contributedCapital: Number(a.SharedCapital) || 0,
          ownershipRate: Number(a.OwnershipRate) || 0,
          type: "associate",
          note: a.Note || a.TradeCenter || "",
        });
      }
      for (const o of rawOther) {
        subsidiaries.push({
          name: o.Name || "—",
          charterCapital: Number(o.TotalCapital) || 0,
          contributedCapital: Number(o.SharedCapital) || 0,
          ownershipRate: Number(o.OwnershipRate) || 0,
          type: "associate",
          note: o.Note || o.TradeCenter || "",
        });
      }
    } catch {}
  }

  const cacheFile = path.join(DATA_DIR, "shareholder_cache", `${sym}.json`);
  let existingTrades = [];
  if (fs.existsSync(cacheFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf-8"));
      if (parsed.insiderTrades && parsed.insiderTrades.length > 0) {
        existingTrades = parsed.insiderTrades;
      } else if (parsed.giao_dich_noi_bo && parsed.giao_dich_noi_bo.length > 0) {
        existingTrades = []
        for (const t of parsed.giao_dich_noi_bo) {
          const realBuy = Number(t.real_buy) || 0;
          const realSell = Number(t.real_sell) || 0;
          const planBuy = Number(t.plan_buy) || 0;
          const planSell = Number(t.plan_sell) || 0;
          let tradeDate = t.real_end_date || t.plan_end_date || t.plan_begin_date || t.published_date || "";
          if (tradeDate && tradeDate.includes("-")) {
            const parts = tradeDate.split("-");
            if (parts.length === 3) tradeDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
          }
          const base = {
            traderName: (t.transaction_name || "—").replace(/<[^>]+>/g, "").trim(),
            traderPosition: (t.transaction_position || "").trim(),
            leaderName: (t.leader_name || "").replace(/<[^>]+>/g, "").trim(),
            leaderPosition: (t.leader_position || "").trim(),
            tradeDate,
            volumeBefore: t.volume_before != null ? Number(t.volume_before) : undefined,
            volumeAfter: Number(t.volume_after) || 0,
            ownershipRate: Number(t.ownership_rate || t.ty_le_so_huu) || undefined,
          };
          if (realSell > 0 || planSell > 0) {
            existingTrades.push({ ...base, action: "SELL", volumeTraded: realSell, volumeRegistered: planSell });
          }
          if (realBuy > 0 || planBuy > 0) {
            existingTrades.push({ ...base, action: "BUY", volumeTraded: realBuy, volumeRegistered: planBuy });
          }
          if (realSell === 0 && planSell === 0 && realBuy === 0 && planBuy === 0) {
            existingTrades.push({ ...base, action: "NONE", volumeTraded: 0, volumeRegistered: 0 });
          }
        }
      }
    } catch {}
  }

  // Nếu vẫn chưa có giao dịch nội bộ, tự động lấy luôn từ CafeF
  if (existingTrades.length === 0) {
    try {
      const tradesRes = await fetch(`https://cafef.vn/du-lieu/Ajax/PageNew/DataHistory/GDCoDong.ashx?Symbol=${sym}&PageIndex=1&PageSize=100`, {
        headers: { "User-Agent": USER_AGENT, Referer: "https://cafef.vn/" },
      });
      if (tradesRes.ok) {
        const json = await tradesRes.json();
        const rawTrades = json.Data?.Data || [];
        for (const t of rawTrades) {
          const realBuy = Number(t.RealBuyVolume) || 0;
          const realSell = Number(t.RealSellVolume) || 0;
          const planBuy = Number(t.PlanBuyVolume) || 0;
          const planSell = Number(t.PlanSellVolume) || 0;
          const tradeDate = parseDateMs(t.RealEndDate || t.PlanEndDate || t.PlanBeginDate || t.PublishedDate);
          const base = {
            traderName: (t.TransactionMan || "—").replace(/<[^>]+>/g, "").trim(),
            traderPosition: (t.TransactionManPosition || "").trim(),
            leaderName: (t.RelatedMan || "").replace(/<[^>]+>/g, "").trim(),
            leaderPosition: (t.RelatedManPosition || "").trim(),
            tradeDate,
            volumeBefore: t.VolumeBeforeTransaction != null ? Number(t.VolumeBeforeTransaction) : undefined,
            volumeAfter: Number(t.VolumeAfterTransaction) || 0,
            ownershipRate: Number(t.TyLeSoHuu) || undefined,
          };
          if (realSell > 0 || planSell > 0) {
            existingTrades.push({ ...base, action: "SELL", volumeTraded: realSell, volumeRegistered: planSell });
          }
          if (realBuy > 0 || planBuy > 0) {
            existingTrades.push({ ...base, action: "BUY", volumeTraded: realBuy, volumeRegistered: planBuy });
          }
          if (realSell === 0 && planSell === 0 && realBuy === 0 && planBuy === 0) {
            existingTrades.push({ ...base, action: "NONE", volumeTraded: 0, volumeRegistered: 0 });
          }
        }
      }
    } catch {}
  }

  const profileData = {
    symbol: sym,
    ownership: {
      foreign: foreignRate,
      state: stateRate,
      other: otherRate,
      shareholders,
      pieChartData,
    },
    subsidiaries,
    insiderTrades: existingTrades,
  };

  const profileStmt = profileDb.prepare(`
    INSERT INTO company_profiles (symbol, foreign_rate, state_rate, other_rate, raw_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(symbol) DO UPDATE SET
      foreign_rate=excluded.foreign_rate,
      state_rate=excluded.state_rate,
      other_rate=excluded.other_rate,
      raw_json=excluded.raw_json,
      updated_at=excluded.updated_at
  `);
  profileStmt.run(sym, foreignRate, stateRate, otherRate, JSON.stringify(profileData), now);
  fs.writeFileSync(cacheFile, JSON.stringify(profileData, null, 2), "utf-8");
}

async function syncSymbolDispatch(sym, { profileDb, evalDb }, mode) {
  const now = new Date().toISOString();
  if (mode === "valuation") {
    await syncValuationOnly(sym, evalDb, now);
  } else if (mode === "insider") {
    await syncInsiderOnly(sym, profileDb, now);
  } else if (mode === "shareholders") {
    await syncShareholdersOnly(sym, profileDb, now);
  } else {
    // Mode all
    await Promise.allSettled([
      syncValuationOnly(sym, evalDb, now),
      syncShareholdersOnly(sym, profileDb, now),
      syncInsiderOnly(sym, profileDb, now),
    ]);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const symbolArg = args.find((a) => a.startsWith("--symbol="))?.split("=")[1];
  const topArg = parseInt(args.find((a) => a.startsWith("--top="))?.split("=")[1] || "0", 10);
  const offsetArg = parseInt(args.find((a) => a.startsWith("--offset="))?.split("=")[1] || "0", 10);
  const limitArg = parseInt(args.find((a) => a.startsWith("--limit="))?.split("=")[1] || "0", 10);
  const modeArg = args.find((a) => a.startsWith("--mode="))?.split("=")[1] || "all";
  const isAll = args.includes("--all");

  const dbs = initDatabases();

  let tickers = [];
  const manifestPath = path.join(DATA_DIR, "longlive_manifest.json");
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    const items = manifest.items || [];
    items.sort((a, b) => (Number(b.cap) || 0) - (Number(a.cap) || 0));
    tickers = items.map((x) => x.t).filter(Boolean);
  } else {
    tickers = ["TCB", "VCB", "MBB", "ACB", "HPG", "FPT", "MWG", "VNM", "OCB"];
  }

  if (symbolArg) {
    tickers = [symbolArg.toUpperCase().trim()];
  } else if (limitArg > 0) {
    const start = Math.max(0, offsetArg);
    tickers = tickers.slice(start, start + limitArg);
  } else if (topArg > 0) {
    tickers = tickers.slice(0, topArg);
  } else if (!isAll) {
    // Mặc định chạy Top 150 mã vốn hóa lớn nhất
    tickers = tickers.slice(0, 150);
  }

  console.log(`=== BẮT ĐẦU BOT CÀO DỮ LIỆU [CHẾ ĐỘ: ${modeArg.toUpperCase()}] ===`);
  console.log(`Số lượng mã thực hiện: ${tickers.length}`);

  const CONCURRENCY = 6;
  let currentIndex = 0;
  let completed = 0;
  const startTime = Date.now();

  async function worker() {
    while (currentIndex < tickers.length) {
      const idx = currentIndex++;
      const sym = tickers[idx];
      try {
        await syncSymbolDispatch(sym, dbs, modeArg);
      } catch {}
      completed++;
      if (completed % 25 === 0 || completed === tickers.length) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        const pct = ((completed / tickers.length) * 100).toFixed(1);
        console.log(`[${completed}/${tickers.length}] (${pct}%) Đồng bộ xong ${sym} - Thời gian: ${elapsed}s`);
      }
    }
  }

  const workers = Array.from({ length: CONCURRENCY }, () => worker());
  await Promise.all(workers);

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n🎉 HOÀN TẤT ĐỒNG BỘ [${modeArg.toUpperCase()}] ${completed} MÃ TRONG ${totalTime}s!`);
}

main().catch(console.error);
