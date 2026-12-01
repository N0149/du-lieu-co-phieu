import fs from 'node:fs';
import path from 'node:path';
import { getReadOnlyDb } from './sqlite-cache';
import { POWER_STOCKS, type PowerStockIntel } from './nganh-dien-data';

const CACHE_TTL_MS = 60 * 1000;
let cachedStocks: PowerStockIntel[] | null = null;
let cachedAt = 0;

interface KqkdSummary {
  periodLabel: string;
  revenueBn: number;
  profitBn: number;
  revenueGrowthYoY: number;
  profitGrowthYoY: number;
  ttmProfitBn: number | null;
  equityBn: number | null;
  cdktShares: number | null;
}

function roundBillion(valVnd: number): number {
  const bn = valVnd / 1e9;
  const rounded = Math.abs(bn) < 1 ? Math.round(bn * 100) / 100 : Math.round(bn * 10) / 10;
  return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
}

function findRowByKeywords(rows: any[][], keywords: string[]): any[] | null {
  if (!Array.isArray(rows)) return null;
  for (const kw of keywords) {
    const exact = rows.find((r) => typeof r?.[0] === 'string' && r[0].trim().toLowerCase() === kw);
    if (exact) return exact;
  }
  for (const kw of keywords) {
    const partial = rows.find((r) => typeof r?.[0] === 'string' && r[0].trim().toLowerCase().includes(kw));
    if (partial) return partial;
  }
  return null;
}

function loadFinancialMap(): Map<string, KqkdSummary> {
  const map = new Map<string, KqkdSummary>();
  const dbPath = path.join(process.cwd(), 'data', 'financial_statements.db');
  const db = getReadOnlyDb(dbPath);
  if (!db) return map;

  const stmt = db.prepare(
    'SELECT fiscal_dates, cdkt, kqkd FROM financial_statements WHERE symbol = ? AND period_type = ?'
  );

  for (const base of POWER_STOCKS) {
    try {
      const row = stmt.get(base.ticker, 'quarter') as any;
      if (!row) continue;
      const dates: string[] = JSON.parse(row.fiscal_dates);
      const cdkt: any[][] = JSON.parse(row.cdkt);
      const kqkd: any[][] = JSON.parse(row.kqkd);
      if (!Array.isArray(dates) || dates.length === 0 || !Array.isArray(kqkd)) continue;

      const meRow = findRowByKeywords(kqkd, [
        'lợi nhuận sau thuế của cổ đông công ty mẹ',
        'lợi nhuận của cổ đông của công ty mẹ',
        'cổ đông của công ty mẹ',
        'cổ đông công ty mẹ',
      ]);
      const hnRow = findRowByKeywords(kqkd, [
        'lãi/(lỗ) thuần sau thuế',
        'lợi nhuận sau thuế thu nhập doanh nghiệp',
        'lợi nhuận sau thuế',
      ]);
      const revRow = findRowByKeywords(kqkd, [
        'doanh thu thuần về bán hàng và cung cấp dịch vụ',
        'doanh thu thuần',
        'doanh thu bán hàng và cung cấp dịch vụ',
      ]);

      // BCTC rows have 3 metadata columns [name, level, code, ...values] matching fiscalDates 1:1
      let profitVals: Array<number | null> = meRow ? meRow.slice(3) : hnRow ? hnRow.slice(3) : [];
      if (
        meRow &&
        hnRow &&
        profitVals.slice(-4).every((v) => !v || v === 0) &&
        hnRow
          .slice(3)
          .slice(-4)
          .some((v) => v && v !== 0)
      ) {
        profitVals = hnRow.slice(3);
      }
      const revVals: Array<number | null> = revRow ? revRow.slice(3) : [];

      let lastIdx = Math.min(dates.length, profitVals.length) - 1;
      while (lastIdx > 0 && (profitVals[lastIdx] == null || isNaN(Number(profitVals[lastIdx])))) {
        lastIdx -= 1;
      }
      if (lastIdx < 0) continue;

      const latestDate = dates[lastIdx];
      const [yStr, mStr, dStr] = latestDate.split('-');
      const qNum = Math.ceil(parseInt(mStr || '3', 10) / 3);
      const periodLabel = `Q${qNum}/${yStr}`;

      const yoyDate = `${parseInt(yStr, 10) - 1}-${mStr}-${dStr}`;
      let yoyIdx = dates.indexOf(yoyDate);
      if (yoyIdx < 0 && lastIdx >= 4) yoyIdx = lastIdx - 4;

      const latestProfitVnd = Number(profitVals[lastIdx]) || 0;
      const yoyProfitVnd = yoyIdx >= 0 ? Number(profitVals[yoyIdx]) || 0 : 0;
      const latestRevVnd = Number(revVals[lastIdx]) || 0;
      const yoyRevVnd = yoyIdx >= 0 ? Number(revVals[yoyIdx]) || 0 : 0;

      const profitGrowthYoY =
        yoyProfitVnd !== 0 ? Math.round(((latestProfitVnd - yoyProfitVnd) / Math.abs(yoyProfitVnd)) * 1000) / 10 : 0;
      const revenueGrowthYoY =
        yoyRevVnd !== 0 ? Math.round(((latestRevVnd - yoyRevVnd) / Math.abs(yoyRevVnd)) * 1000) / 10 : 0;

      let ttmProfitBn: number | null = null;
      if (lastIdx >= 3) {
        const last4 = profitVals.slice(lastIdx - 3, lastIdx + 1);
        if (last4.every((v) => v != null && !isNaN(Number(v)))) {
          const sumVnd = last4.reduce((acc: number, v) => acc + Number(v), 0);
          ttmProfitBn = Math.round((sumVnd / 1e9) * 10) / 10;
        }
      }

      const eqRow = findRowByKeywords(cdkt, ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu']);
      let equityBn: number | null = null;
      if (eqRow) {
        const vals = eqRow.slice(3).filter((v) => v != null && !isNaN(Number(v)));
        if (vals.length > 0) {
          equityBn = Math.round((Number(vals[vals.length - 1]) / 1e9) * 10) / 10;
        }
      }

      const capRow = findRowByKeywords(cdkt, ['vốn góp', 'vốn đầu tư của chủ sở hữu', 'vốn điều lệ', 'vốn góp của chủ sở hữu']);
      let cdktShares: number | null = null;
      if (capRow) {
        const vals = capRow.slice(3).filter((v) => v != null && !isNaN(Number(v)));
        if (vals.length > 0 && Number(vals[vals.length - 1]) > 0) {
          cdktShares = Math.round(Number(vals[vals.length - 1]) / 10000);
        }
      }

      map.set(base.ticker, {
        periodLabel,
        revenueBn: roundBillion(latestRevVnd),
        profitBn: roundBillion(latestProfitVnd),
        revenueGrowthYoY,
        profitGrowthYoY,
        ttmProfitBn,
        equityBn,
        cdktShares,
      });
    } catch {
      // Skip malformed row and fall back to static snapshot
    }
  }

  return map;
}

function loadKtplRateMap(): Map<string, number> {
  const map = new Map<string, number>();
  const baseDir = process.cwd();

  const reportsPath = path.join(baseDir, 'data', 'reports-snapshot.json');
  if (fs.existsSync(reportsPath)) {
    try {
      const repList = JSON.parse(fs.readFileSync(reportsPath, 'utf-8')) as any[];
      for (const r of repList) {
        const sym = (r?.ticker || '').toUpperCase().trim();
        if (sym && r?.bonusWelfareRate != null) {
          map.set(sym, Number(r.bonusWelfareRate));
        }
      }
    } catch {}
  }

  const agmPath = path.join(baseDir, 'data', 'agm_ktpl_snapshot.json');
  if (fs.existsSync(agmPath)) {
    try {
      const agmData = JSON.parse(fs.readFileSync(agmPath, 'utf-8')) as Record<string, any>;
      for (const [sym, info] of Object.entries(agmData)) {
        if (info && typeof info.ktplRate === 'number') {
          map.set(sym.toUpperCase(), info.ktplRate);
        }
      }
    } catch {}
  }

  return map;
}

function loadDividendMap(): Map<string, number> {
  const map = new Map<string, number>();
  const dbPath = path.join(process.cwd(), 'data', 'dividend_history.db');
  const db = getReadOnlyDb(dbPath);
  if (!db) return map;

  const dNow = new Date();
  dNow.setFullYear(dNow.getFullYear() - 1);
  const oneYearAgo = dNow.toISOString().slice(0, 10);

  const stmt = db.prepare('SELECT events_json FROM dividend_history WHERE symbol = ?');
  for (const base of POWER_STOCKS) {
    try {
      const row = stmt.get(base.ticker) as any;
      if (!row?.events_json) continue;
      const events = JSON.parse(row.events_json) as any[];
      const cashVnd = events
        .filter((e) => e?.cashVnd != null && Number(e.cashVnd) > 0 && e?.date && String(e.date) >= oneYearAgo)
        .reduce((acc, e) => acc + Number(e.cashVnd), 0);
      map.set(base.ticker, cashVnd);
    } catch {}
  }
  return map;
}

function loadManifestAndEvalShares(): {
  manifestMap: Map<string, { px?: number; cap?: number; pe?: number; pb?: number }>;
  evalSharesMap: Map<string, number>;
} {
  const manifestMap = new Map<string, { px?: number; cap?: number; pe?: number; pb?: number }>();
  const evalSharesMap = new Map<string, number>();

  const mfPath = path.join(process.cwd(), 'data', 'longlive_manifest.json');
  if (fs.existsSync(mfPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(mfPath, 'utf-8'));
      for (const it of raw?.items || []) {
        if (it?.t) manifestMap.set(String(it.t).toUpperCase(), it);
      }
    } catch {}
  }

  const evalPath = path.join(process.cwd(), 'data', 'stock_evaluations.db');
  const evalDb = getReadOnlyDb(evalPath);
  if (evalDb) {
    const stmt = evalDb.prepare('SELECT raw_json FROM stock_evaluations WHERE symbol = ?');
    for (const base of POWER_STOCKS) {
      try {
        const row = stmt.get(base.ticker) as any;
        if (!row?.raw_json) continue;
        const parsed = JSON.parse(row.raw_json);
        const shares = parsed?.metrics?.sharesOut;
        if (typeof shares === 'number' && shares > 0) {
          evalSharesMap.set(base.ticker, shares);
        }
      } catch {}
    }
  }

  return { manifestMap, evalSharesMap };
}

function ratingFromGrowth(growth: number): {
  rating: PowerStockIntel['q3Forecast']['rating'];
  ratingBadgeColor: PowerStockIntel['q3Forecast']['ratingBadgeColor'];
} {
  if (growth >= 30) return { rating: 'TĂNG TRƯỞNG MẠNH', ratingBadgeColor: 'emerald' };
  if (growth >= 10) return { rating: 'TĂNG TRƯỞNG TÍCH CỰC', ratingBadgeColor: 'teal' };
  if (growth >= 0) return { rating: 'KHẢ QUAN', ratingBadgeColor: 'cyan' };
  if (growth >= -15) return { rating: 'ĐI NGANG', ratingBadgeColor: 'amber' };
  return { rating: 'SUY GIẢM', ratingBadgeColor: 'rose' };
}

/**
 * Enrich all 36 power stocks 100% from internal databases and snapshots:
 * financial_statements.db, agm_ktpl_snapshot.json, reports-snapshot.json,
 * dividend_history.db, stock_evaluations.db, and longlive_manifest.json.
 * Zero external third-party API calls.
 */
export async function getEnrichedPowerStocks(): Promise<PowerStockIntel[]> {
  const now = Date.now();
  if (cachedStocks && now - cachedAt < CACHE_TTL_MS) {
    return cachedStocks;
  }

  const finMap = loadFinancialMap();
  const ktplMap = loadKtplRateMap();
  const divMap = loadDividendMap();
  const { manifestMap, evalSharesMap } = loadManifestAndEvalShares();

  const enriched: PowerStockIntel[] = POWER_STOCKS.map((base) => {
    const fin = finMap.get(base.ticker);
    const mf = manifestMap.get(base.ticker);

    const currentPrice =
      mf?.px && mf.px > 0
        ? Math.round(mf.px * 100) / 100
        : base.currentPrice;

    const sharesOut =
      base.sharesOut ?? evalSharesMap.get(base.ticker) ?? fin?.cdktShares ?? null;

    const marketCap =
      sharesOut && currentPrice > 0
        ? Math.round((currentPrice * 1000 * sharesOut) / 1e9)
        : mf?.cap ?? base.marketCap;

    const ttmProfit = fin?.ttmProfitBn ?? base.ttmProfit ?? null;
    const pe =
      marketCap > 0 && ttmProfit != null && ttmProfit > 0
        ? Math.round((marketCap / ttmProfit) * 10) / 10
        : mf?.pe ?? base.pe;

    const ktplRate = ktplMap.has(base.ticker)
      ? ktplMap.get(base.ticker)!
      : base.ktplRate ?? null;

    const peAdjusted =
      pe > 0 && ktplRate != null && ktplRate > 0 && ktplRate < 100
        ? Math.round((pe / (1 - ktplRate / 100)) * 10) / 10
        : pe;

    const pb =
      marketCap > 0 && fin?.equityBn && fin.equityBn > 0
        ? Math.round((marketCap / fin.equityBn) * 100) / 100
        : mf?.pb ?? base.pb;

    const cashDiv = divMap.get(base.ticker);
    const dividendYield =
      cashDiv != null && currentPrice > 0
        ? Math.round((cashDiv / (currentPrice * 1000)) * 1000) / 10
        : base.dividendYield;

    const growth = fin ? fin.profitGrowthYoY : base.q3Forecast.profitGrowthYoY;
    const { rating, ratingBadgeColor } = ratingFromGrowth(growth);

    return {
      ...base,
      currentPrice,
      marketCap,
      sharesOut,
      ttmProfit,
      pe,
      peAdjusted,
      ktplRate,
      pb,
      dividendYield,
      q3Forecast: {
        ...base.q3Forecast,
        periodLabel: fin?.periodLabel ?? base.q3Forecast.periodLabel,
        revenueEst: fin ? fin.revenueBn : base.q3Forecast.revenueEst,
        profitEst: fin ? fin.profitBn : base.q3Forecast.profitEst,
        revenueGrowthYoY: fin ? fin.revenueGrowthYoY : base.q3Forecast.revenueGrowthYoY,
        profitGrowthYoY: growth,
        rating,
        ratingBadgeColor,
      },
    };
  });

  cachedStocks = enriched;
  cachedAt = now;
  return enriched;
}
