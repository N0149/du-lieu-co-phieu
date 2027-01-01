import path from 'node:path';
import { getReadOnlyDb } from './sqlite-cache';
import { readLiveJsonFile, invalidateLiveJsonFile } from './live-json-cache';
import { getCommoditiesSnapshot } from './commodities-service';
import {
  POWER_STOCKS,
  RESERVOIRS_HYDRO_DATA,
  HOURLY_SMP_PRICES,
  DAILY_GENERATION_BY_FUEL,
  DAILY_GENERATION_BY_OWNER,
  EAV_REGULATION_DOCS,
  type PowerStockIntel,
  type ReservoirHydroData,
} from './nganh-dien-data';

const CACHE_TTL_MS = 60 * 1000;
let cachedStocks: PowerStockIntel[] | null = null;
let cachedAt = 0;

export const NGANH_DIEN_OFFLINE_DIR = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'nganh_dien',
);

export const NGANH_DIEN_OFFLINE_FILES = [
  'nsmo_chu_so_huu.json',
  'nsmo_loai_hinh_nguon.json',
  'nsmo_smp_48_chu_ky.json',
  'nsmo_tong_quan_he_thong.json',
  'nsmo_daily_history.json',
  'noaa_enso_oni.json',
  'eav_quan_trac_ho_chua.json',
  'eav_bieu_gia_act_tranh_duoc.json',
  'sync_metadata.json',
] as const;

export interface EnsoOniPoint {
  season: string;
  year: number;
  label: string;
  totalSst: number;
  anom: number;
}

export interface EnsoOniSnapshot {
  source: string;
  url?: string;
  isLive: boolean;
  updatedAt: string;
  latest: EnsoOniPoint;
  phase: 'EL_NINO_STRONG' | 'EL_NINO' | 'NEUTRAL' | 'LA_NINA' | 'LA_NINA_STRONG';
  phaseVi: string;
  tone: 'amber' | 'cyan' | 'emerald';
  impactNote: string;
  history: EnsoOniPoint[];
}

export interface NsmoDailyHistoryPoint {
  date: string;
  pMaxMW: number | null;
  totalGenerationMillionKWh: number | null;
  hydroPct: number | null;
  coalPct: number | null;
  gasPct: number | null;
  renewablePct: number | null;
  avgSmp: number | null;
  maxSmp: number | null;
  minSmp?: number | null;
  liveSmpCycles: number;
  zeroPriceCycles?: number;
}

export interface PowerInputCommodity {
  id: string;
  nameVi: string;
  unit: string;
  exchange: string;
  price: number | null;
  pct1d: number | null;
  pct1m: number | null;
  pctYtd: number | null;
  latestDate: string | null;
  impactNote: string;
}

export interface PowerSmpMeta {
  operatingDate: string;
  isLive: boolean;
  liveCyclesCount: number;
  zeroPriceCyclesCount: number;
  totalCycles: number;
  maxSmp: number | null;
  maxTime: string;
  minSmp: number | null;
  minTime: string;
  avgDaySmp: number | null;
  solarValleyMin: number | null;
  solarValleyTime: string;
}

export interface PowerReservoirsMeta {
  isLive: boolean;
  dataDate: string;
  source: string;
  sourceNote: string;
}

export interface PowerGuestPreviewBundle {
  totalStocks: number;
  totalReservoirs: number;
  hydroPct: number;
  coalPct: number;
  peakSmp: number;
  peakSmpTime: string;
  liveSmpCycles: number;
  pMaxMW: number;
  totalGenerationMillionKWh: number;
  operatingDate: string;
  previewStocks: Array<{
    ticker: string;
    category: string;
    totalCapacityMW: number;
  }>;
}

export interface AvoidedCostActTariffSlot {
  CaoDiem: number;
  BinhThuong: number;
  ThapDiem: number;
}

export interface AvoidedCostActRegion {
  MuaKho: AvoidedCostActTariffSlot;
  MuaMua: AvoidedCostActTariffSlot;
}

export interface AvoidedCostActData {
  source?: string;
  regulation?: string;
  applicableTo?: string;
  affectedStocks?: string[];
  updatedAt?: string;
  tariffs?: {
    MienBac?: AvoidedCostActRegion;
    MienTrung?: AvoidedCostActRegion;
    MienNam?: AvoidedCostActRegion;
  };
  timeSlots?: Record<string, string>;
  keyInsight?: string;
}

export interface PowerSystemSummary {
  source?: string;
  operatingDate?: string;
  pMaxMW: number;
  pMaxTime: string;
  totalGenerationMillionKWh: number;
  updatedAt?: string;
}

export interface PowerDashboardBundle {
  updatedAt: string;
  metadata: Record<string, any>;
  stocks: PowerStockIntel[];
  reservoirs: ReservoirHydroData[];
  reservoirsUpdatedAt: string;
  reservoirsMeta: PowerReservoirsMeta;
  smp: any[];
  smpUpdatedAt: string;
  smpMeta: PowerSmpMeta;
  fuelDistribution: any[];
  ownerDistribution: any[];
  systemSummary: PowerSystemSummary;
  dailyHistory: NsmoDailyHistoryPoint[];
  ensoOni: EnsoOniSnapshot | null;
  inputCommodities: PowerInputCommodity[];
  avoidedCostAct: AvoidedCostActData | null;
  regulations: typeof EAV_REGULATION_DOCS;
}

interface KqkdSummary {
  periodLabel: string;
  revenueBn: number;
  profitBn: number;
  revenueGrowthYoY: number;
  profitGrowthYoY: number;
  grossMarginPct: number | null;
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
  const dbPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'financial_statements.db');
  const db = getReadOnlyDb(dbPath);
  if (!db) return map;

  const stmt = db.prepare(
    'SELECT fiscal_dates, cdkt, kqkd FROM financial_statements WHERE symbol = ? AND period_type = ?',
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
      const gpRow = findRowByKeywords(kqkd, [
        'lợi nhuận gộp về bán hàng và cung cấp dịch vụ',
        'lợi nhuận gộp',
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
      const gpVals: Array<number | null> = gpRow ? gpRow.slice(3) : [];
      const latestGpRaw = gpVals[lastIdx];
      const grossMarginPct =
        latestGpRaw != null &&
        !isNaN(Number(latestGpRaw)) &&
        latestRevVnd > 0
          ? Math.round((Number(latestGpRaw) / latestRevVnd) * 1000) / 10
          : null;

      const profitGrowthYoY =
        yoyProfitVnd !== 0
          ? Math.round(((latestProfitVnd - yoyProfitVnd) / Math.abs(yoyProfitVnd)) * 1000) / 10
          : 0;
      const revenueGrowthYoY =
        yoyRevVnd !== 0
          ? Math.round(((latestRevVnd - yoyRevVnd) / Math.abs(yoyRevVnd)) * 1000) / 10
          : 0;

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

      const capRow = findRowByKeywords(cdkt, [
        'vốn góp',
        'vốn đầu tư của chủ sở hữu',
        'vốn điều lệ',
        'vốn góp của chủ sở hữu',
      ]);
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
        grossMarginPct,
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
  const baseDir = /*turbopackIgnore: true*/ process.cwd();

  const reportsPath = path.join(baseDir, 'data', 'reports-snapshot.json');
  const repList = readLiveJsonFile<any[]>(reportsPath, [], 30_000);
  if (Array.isArray(repList)) {
    for (const r of repList) {
      const sym = (r?.ticker || '').toUpperCase().trim();
      if (sym && r?.bonusWelfareRate != null) {
        map.set(sym, Number(r.bonusWelfareRate));
      }
    }
  }

  const agmPath = path.join(baseDir, 'data', 'agm_ktpl_snapshot.json');
  const agmData = readLiveJsonFile<Record<string, any>>(agmPath, {}, 30_000);
  if (agmData && typeof agmData === 'object') {
    for (const [sym, info] of Object.entries(agmData)) {
      if (info && typeof info.ktplRate === 'number') {
        map.set(sym.toUpperCase(), info.ktplRate);
      }
    }
  }

  return map;
}

function loadDividendMap(): Map<string, number> {
  const map = new Map<string, number>();
  const dbPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'dividend_history.db');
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
  const baseDir = /*turbopackIgnore: true*/ process.cwd();

  const mfPath = path.join(baseDir, 'data', 'longlive_manifest.json');
  const raw = readLiveJsonFile<{ items?: Array<{ t?: string; px?: number; cap?: number; pe?: number; pb?: number }> }>(
    mfPath,
    {},
    15_000,
  );
  for (const it of raw?.items || []) {
    if (it?.t) manifestMap.set(String(it.t).toUpperCase(), it);
  }

  const evalPath = path.join(baseDir, 'data', 'stock_evaluations.db');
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

export function invalidatePowerOfflineCache(): void {
  cachedStocks = null;
  cachedAt = 0;
  for (const file of NGANH_DIEN_OFFLINE_FILES) {
    invalidateLiveJsonFile(path.join(/*turbopackIgnore: true*/ NGANH_DIEN_OFFLINE_DIR, file));
  }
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
      mf?.px && mf.px > 0 ? Math.round(mf.px * 100) / 100 : base.currentPrice;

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
      grossMarginPct: fin?.grossMarginPct ?? base.grossMarginPct ?? null,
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

function readOfflineJson<T>(filename: string, fallback: T): T {
  return readLiveJsonFile<T>(
    path.join(/*turbopackIgnore: true*/ NGANH_DIEN_OFFLINE_DIR, filename),
    fallback,
    15_000,
  );
}

const POWER_COMMODITY_CONFIG: Array<{ id: string; impactNote: string }> = [
  {
    id: 'coking_coal',
    impactNote: 'Tín hiệu xu hướng giá than nhập khẩu — tác động chi phí biến đổi QTP, HND, PPC, PGV, DTK',
  },
  {
    id: 'natgas',
    impactNote: 'Chuẩn khí Henry Hub (tham chiếu LNG) — ảnh hưởng trực tiếp NT2, POW (Nhơn Trạch 3&4), PGV',
  },
  {
    id: 'brent',
    impactNote: 'Giá dầu Brent tham chiếu công thức giá khí nội địa (46% FO) của POW, NT2, PGV',
  },
  {
    id: 'wti',
    impactNote: 'Dầu chuẩn WTI — phản ánh nhanh chu kỳ năng lượng toàn cầu',
  },
  {
    id: 'heating_oil',
    impactNote: 'Nhiên liệu dầu Diesel (DO) — chi phí chạy dầu giờ cao điểm mùa khô & dự phòng',
  },
];

function loadPowerInputCommodities(): PowerInputCommodity[] {
  try {
    const snap = getCommoditiesSnapshot();
    const byId = new Map(snap.items.map((item) => [item.id, item]));
    const list: PowerInputCommodity[] = [];
    for (const cfg of POWER_COMMODITY_CONFIG) {
      const it = byId.get(cfg.id);
      if (!it) continue;
      list.push({
        id: it.id,
        nameVi: it.nameVi,
        unit: it.unit,
        exchange: it.exchange,
        price: it.price ?? null,
        pct1d: it.pct1d ?? null,
        pct1m: it.pct1m ?? null,
        pctYtd: it.pctYtd ?? null,
        latestDate: it.latestDate ?? null,
        impactNote: cfg.impactNote,
      });
    }
    return list;
  } catch {
    return [];
  }
}

function normalizeOperatingDate(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  return s.length >= 10 ? s.slice(0, 10) : s;
}

/**
 * Tổng hợp đầy đủ bundle dữ liệu Ngành Điện (40 mã + NSMO + 16 Hồ chứa EAV + Biểu giá ACT + Hàng hóa đầu vào)
 * từ RAM cache (mtimeMs), phục vụ API route xác thực 0ms.
 */
export async function getPowerDashboardBundle(): Promise<PowerDashboardBundle> {
  const liveStocks = await getEnrichedPowerStocks();

  const offlineOwner = readOfflineJson<any>('nsmo_chu_so_huu.json', {
    source: 'https://www.nsmo.vn/',
    data: DAILY_GENERATION_BY_OWNER,
  });

  const offlineFuel = readOfflineJson<any>('nsmo_loai_hinh_nguon.json', {
    source: 'https://www.nsmo.vn/',
    data: DAILY_GENERATION_BY_FUEL,
  });

  const offlineSmp = readOfflineJson<any>('nsmo_smp_48_chu_ky.json', {
    source: 'https://www.nsmo.vn/',
    cycles: HOURLY_SMP_PRICES,
  });

  const offlineReservoirs = readOfflineJson<any>('eav_quan_trac_ho_chua.json', {
    source: 'https://hochuathuydien.evn.com.vn/',
    isLive: false,
    dataDate: '11/2026',
    sourceNote: 'Mốc tham chiếu cuối mùa tích nước.',
    reservoirs: RESERVOIRS_HYDRO_DATA,
  });

  const offlineSystem = readOfflineJson<PowerSystemSummary>('nsmo_tong_quan_he_thong.json', {
    source: 'https://www.nsmo.vn/',
    pMaxMW: 51207.4,
    pMaxTime: '17:50',
    totalGenerationMillionKWh: 1051.9,
  });

  const offlineDailyHistory = readOfflineJson<{ items?: NsmoDailyHistoryPoint[] }>(
    'nsmo_daily_history.json',
    { items: [] },
  );

  const offlineEnsoOni = readOfflineJson<EnsoOniSnapshot | null>(
    'noaa_enso_oni.json',
    null,
  );

  const offlineAct = readOfflineJson<AvoidedCostActData | null>(
    'eav_bieu_gia_act_tranh_duoc.json',
    null,
  );

  const offlineMeta = readOfflineJson<Record<string, any>>('sync_metadata.json', {
    lastSyncTime: '',
    status: 'OFFLINE_READY',
  });

  const updatedAt =
    offlineMeta?.lastSyncTime ||
    offlineSystem?.updatedAt ||
    offlineFuel?.updatedAt ||
    '';

  const smpCycles: any[] = Array.isArray(offlineSmp?.cycles)
    ? offlineSmp.cycles
    : HOURLY_SMP_PRICES;
  const liveCycles = smpCycles.filter(
    (c: any) => typeof (c?.smpHT ?? c?.smpAvg) === 'number' && Number.isFinite(c?.smpHT ?? c?.smpAvg),
  );
  const smpSummary = offlineSmp?.summary || {};
  const fallbackMax = liveCycles.reduce(
    (best: any, cur: any) => ((cur.smpHT ?? cur.smpAvg) > (best?.smpHT ?? best?.smpAvg ?? -Infinity) ? cur : best),
    null,
  );
  const fallbackMin = liveCycles.reduce(
    (best: any, cur: any) => ((cur.smpHT ?? cur.smpAvg) < (best?.smpHT ?? best?.smpAvg ?? Infinity) ? cur : best),
    null,
  );
  const fallbackAvg =
    liveCycles.length > 0
      ? Math.round(
          (liveCycles.reduce((acc: number, c: any) => acc + Number(c.smpHT ?? c.smpAvg), 0) / liveCycles.length) * 10,
        ) / 10
      : null;

  const zeroPriceCyclesCount =
    typeof offlineSmp?.zeroPriceCyclesCount === 'number'
      ? offlineSmp.zeroPriceCyclesCount
      : typeof smpSummary.zeroPriceCyclesCount === 'number'
        ? smpSummary.zeroPriceCyclesCount
        : liveCycles.filter((c: any) => Number(c.smpHT ?? c.smpAvg) === 0).length;

  const smpMeta: PowerSmpMeta = {
    operatingDate: normalizeOperatingDate(offlineSmp?.operatingDate || offlineSystem?.operatingDate),
    isLive: Boolean(offlineSmp?.isLive ?? liveCycles.length > 0),
    liveCyclesCount:
      typeof offlineSmp?.liveCyclesCount === 'number' ? offlineSmp.liveCyclesCount : liveCycles.length,
    zeroPriceCyclesCount,
    totalCycles: typeof offlineSmp?.totalCycles === 'number' ? offlineSmp.totalCycles : 48,
    maxSmp:
      typeof smpSummary.maxSmp === 'number'
        ? smpSummary.maxSmp
        : fallbackMax
          ? Number(fallbackMax.smpHT ?? fallbackMax.smpAvg)
          : null,
    maxTime: String(smpSummary.maxTime || fallbackMax?.time || 'N/A'),
    minSmp:
      typeof smpSummary.minSmp === 'number'
        ? smpSummary.minSmp
        : fallbackMin
          ? Number(fallbackMin.smpHT ?? fallbackMin.smpAvg)
          : null,
    minTime: String(smpSummary.minTime || fallbackMin?.time || 'N/A'),
    avgDaySmp: typeof smpSummary.avgDaySmp === 'number' ? smpSummary.avgDaySmp : fallbackAvg,
    solarValleyMin: typeof smpSummary.solarValleyMin === 'number' ? smpSummary.solarValleyMin : null,
    solarValleyTime: String(smpSummary.solarValleyTime || 'Chưa có dữ liệu trưa'),
  };

  const reservoirsMeta: PowerReservoirsMeta = {
    isLive: Boolean(offlineReservoirs?.isLive ?? false),
    dataDate: String(offlineReservoirs?.dataDate || '11/2026'),
    source: String(offlineReservoirs?.source || 'EVN / EAV'),
    sourceNote: String(
      offlineReservoirs?.sourceNote ||
        'Cổng quan trắc hồ chứa trực tuyến EVN hiện yêu cầu xác thực nội bộ — số liệu là mốc tham chiếu gần nhất.',
    ),
  };

  const systemOperatingDate = normalizeOperatingDate(
    offlineSystem?.operatingDate || offlineMeta?.operatingDate || offlineSmp?.operatingDate,
  );

  return {
    updatedAt,
    metadata: offlineMeta,
    stocks: liveStocks,
    reservoirs: Array.isArray(offlineReservoirs?.reservoirs)
      ? offlineReservoirs.reservoirs
      : RESERVOIRS_HYDRO_DATA,
    reservoirsUpdatedAt: offlineReservoirs?.updatedAt || '2026-11-30T17:00:00',
    reservoirsMeta,
    smp: smpCycles,
    smpUpdatedAt: offlineSmp?.updatedAt || updatedAt,
    smpMeta,
    fuelDistribution: Array.isArray(offlineFuel?.data)
      ? offlineFuel.data
      : DAILY_GENERATION_BY_FUEL,
    ownerDistribution: Array.isArray(offlineOwner?.data)
      ? offlineOwner.data
      : DAILY_GENERATION_BY_OWNER,
    systemSummary: {
      source: offlineSystem?.source,
      operatingDate: systemOperatingDate,
      pMaxMW: offlineSystem?.pMaxMW || 51207.4,
      pMaxTime: offlineSystem?.pMaxTime || '17:50',
      totalGenerationMillionKWh: offlineSystem?.totalGenerationMillionKWh || 1051.9,
      updatedAt: offlineSystem?.updatedAt,
    },
    dailyHistory: Array.isArray(offlineDailyHistory?.items) ? offlineDailyHistory.items : [],
    ensoOni: offlineEnsoOni,
    inputCommodities: loadPowerInputCommodities(),
    avoidedCostAct: offlineAct,
    regulations: EAV_REGULATION_DOCS,
  };
}

/**
 * Payload nhẹ (< 2 KB) dành riêng cho SSR public preview của `/nganh-dien`.
 * Không gửi toàn bộ danh sách 40 cổ phiếu, 16 hồ chứa hay 48 chu kỳ SMP ra HTML công khai.
 */
export async function getPowerGuestPreviewBundle(): Promise<PowerGuestPreviewBundle> {
  const bundle = await getPowerDashboardBundle();
  const hydroFuel = bundle.fuelDistribution.find((f: any) =>
    String(f.fuel || f.category || '').includes('Thủy điện'),
  );
  const coalFuel = bundle.fuelDistribution.find((f: any) =>
    String(f.fuel || f.category || '')
      .toLowerCase()
      .includes('than'),
  );

  return {
    totalStocks: bundle.stocks.length,
    totalReservoirs: bundle.reservoirs.length,
    hydroPct: Number(hydroFuel?.percentage ?? hydroFuel?.sharePercent ?? 0),
    coalPct: Number(coalFuel?.percentage ?? coalFuel?.sharePercent ?? 0),
    peakSmp: bundle.smpMeta.maxSmp ?? 0,
    peakSmpTime: bundle.smpMeta.maxTime || 'N/A',
    liveSmpCycles: bundle.smpMeta.liveCyclesCount,
    pMaxMW: bundle.systemSummary.pMaxMW,
    totalGenerationMillionKWh: bundle.systemSummary.totalGenerationMillionKWh,
    operatingDate: bundle.systemSummary.operatingDate || bundle.smpMeta.operatingDate || '',
    previewStocks: bundle.stocks.slice(0, 6).map((s) => ({
      ticker: s.ticker,
      category: s.category,
      totalCapacityMW: s.totalCapacityMW,
    })),
  };
}
