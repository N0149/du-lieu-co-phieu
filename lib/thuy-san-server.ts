import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { getReadOnlyDb } from './sqlite-cache'
import { readLiveJsonFile } from './live-json-cache'
import {
  SEAFOOD_STOCKS,
  WEEKLY_MATERIAL_PRICES,
  VASEP_SECTOR_STATS,
  type SeafoodStockIntel,
  type RawMaterialWeeklyPrice,
  type VasepMarketData,
} from './thuy-san-data'

export interface SeafoodMacroOverview {
  periodLabel: string
  monthLabel: string
  totalExportBillionUSD: number
  growthYtdYoY: number
  latestMonthExportBillionUSD: number
  latestMonthGrowthYoY: number
  pangasiusYtdBillionUSD: number
  pangasiusYtdGrowthYoY: number
  pangasiusMonthGrowthYoY: number
  shrimpYtdBillionUSD: number
  shrimpYtdGrowthYoY: number
  shrimpMonthGrowthYoY: number
}

export interface LiveSeafoodBundle {
  stocks: SeafoodStockIntel[]
  weeklyPrices: RawMaterialWeeklyPrice[]
  sectorStats: VasepMarketData[]
  macroOverview: SeafoodMacroOverview
  latestPeriodLabel: string
  priceUpdatedLabel: string
  bctcSourceLabel: string
}

const CACHE_TTL_MS = 120_000
let cachedBundle: LiveSeafoodBundle | null = null
let cachedAt = 0

function formatIsoDateVN(iso?: string): string | null {
  if (!iso) return null
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  return `${m[3]}/${m[2]}/${m[1]}`
}

function parseVnDateToSortable(dateFormatted?: string): number {
  if (!dateFormatted) return 0
  const m = dateFormatted.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return 0
  return Number(`${m[3]}${m[2].padStart(2, '0')}${m[1].padStart(2, '0')}`)
}

function quarterLabelFromIso(iso: string): string {
  const [yStr, mStr] = iso.split('-')
  const q = Math.ceil(parseInt(mStr || '3', 10) / 3)
  return `Q${q}/${yStr}`
}

function ratingFromGrowth(growth: number): {
  rating: SeafoodStockIntel['q3Forecast']['rating']
  ratingBadgeColor: SeafoodStockIntel['q3Forecast']['ratingBadgeColor']
} {
  if (growth >= 35) return { rating: 'TĂNG TRƯỞNG MẠNH', ratingBadgeColor: 'emerald' }
  if (growth >= 15) return { rating: 'TĂNG TRƯỞNG TÍCH CỰC', ratingBadgeColor: 'teal' }
  if (growth >= 0) return { rating: 'KHẢ QUAN', ratingBadgeColor: 'cyan' }
  if (growth >= -25) return { rating: 'ĐI NGANG', ratingBadgeColor: 'amber' }
  return { rating: 'THẬN TRỌNG', ratingBadgeColor: 'rose' }
}

/**
 * Đọc số liệu BCTC hợp nhất kỳ gần nhất & kỳ liền trước từ data/financial_statements.db
 * (tự động nhận diện quý mới nhất — không hardcode 2026-09-30).
 */
function readDbQuarterMetrics(
  db: DatabaseSync | null,
  ticker: string,
): {
  latestDate: string
  latestPeriodLabel: string
  prevPeriodLabel: string | null
  prevRev: number | null
  prevNp: number | null
  prevNpYoY: number | null
  latestRev: number | null
  latestRevYoY: number | null
  latestNp: number | null
  latestNpYoY: number | null
} | null {
  if (!db) return null
  try {
    const row = db
      .prepare('SELECT fiscal_dates, kqkd FROM financial_statements WHERE symbol = ? AND period_type = ?')
      .get(ticker, 'quarter') as { fiscal_dates?: string; kqkd?: string } | undefined

    if (!row?.fiscal_dates || !row?.kqkd) return null

    const dates = JSON.parse(row.fiscal_dates) as string[]
    const kqkd = JSON.parse(row.kqkd) as any[][]
    if (!Array.isArray(dates) || dates.length === 0 || !Array.isArray(kqkd)) return null

    const revRow = kqkd.find(
      (r) =>
        Array.isArray(r) &&
        typeof r[0] === 'string' &&
        r[0].toLowerCase().includes('doanh thu thuần'),
    )
    const hnRow = kqkd.find(
      (r) =>
        Array.isArray(r) &&
        typeof r[0] === 'string' &&
        r[0].toLowerCase().trim() === 'lợi nhuận sau thuế thu nhập doanh nghiệp',
    )
    const meRow = kqkd.find(
      (r) =>
        Array.isArray(r) &&
        typeof r[0] === 'string' &&
        (r[0].toLowerCase().includes('cổ đông công ty mẹ') ||
          r[0].toLowerCase().includes('cổ đông của công ty mẹ')),
    )

    // Offset +3 vì 3 cột đầu của mỗi hàng KQKD trong financial_statements.db là metadata
    const npRow = hnRow || meRow
    if (!npRow) return null

    let lastIdx = Math.min(dates.length, npRow.length - 3) - 1
    while (lastIdx > 0 && (npRow[lastIdx + 3] == null || Number.isNaN(Number(npRow[lastIdx + 3])))) {
      lastIdx -= 1
    }
    if (lastIdx < 0) return null

    const latestDate = dates[lastIdx]
    const [yStr, mStr, dStr] = latestDate.split('-')
    const yoyDate = `${parseInt(yStr, 10) - 1}-${mStr}-${dStr}`
    let yoyIdx = dates.indexOf(yoyDate)
    if (yoyIdx < 0 && lastIdx >= 4) yoyIdx = lastIdx - 4

    const prevIdx = lastIdx >= 1 ? lastIdx - 1 : -1
    let prevYoyIdx = -1
    if (prevIdx >= 0) {
      const [py, pm, pd] = dates[prevIdx].split('-')
      const pyDate = `${parseInt(py, 10) - 1}-${pm}-${pd}`
      prevYoyIdx = dates.indexOf(pyDate)
      if (prevYoyIdx < 0 && prevIdx >= 4) prevYoyIdx = prevIdx - 4
    }

    const toTy = (val: unknown): number | null => {
      if (typeof val !== 'number' || Number.isNaN(val)) return null
      return Number((val / 1e9).toFixed(1))
    }

    const calcYoY = (cur: unknown, prev: unknown): number | null => {
      if (
        typeof cur !== 'number' ||
        typeof prev !== 'number' ||
        Number.isNaN(cur) ||
        Number.isNaN(prev) ||
        prev === 0
      ) {
        return null
      }
      return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1))
    }

    const latestRevRaw = revRow?.[lastIdx + 3] ?? null
    const latestRevPrevRaw = yoyIdx >= 0 ? (revRow?.[yoyIdx + 3] ?? null) : null
    const latestNpRaw = npRow[lastIdx + 3] ?? null
    const latestNpPrevRaw = yoyIdx >= 0 ? (npRow[yoyIdx + 3] ?? null) : null

    const prevRevRaw = prevIdx >= 0 ? (revRow?.[prevIdx + 3] ?? null) : null
    const prevNpRaw = prevIdx >= 0 ? (npRow[prevIdx + 3] ?? null) : null
    const prevNpPrevRaw = prevYoyIdx >= 0 ? (npRow[prevYoyIdx + 3] ?? null) : null

    return {
      latestDate,
      latestPeriodLabel: quarterLabelFromIso(latestDate),
      prevPeriodLabel: prevIdx >= 0 ? quarterLabelFromIso(dates[prevIdx]) : null,
      prevRev: toTy(prevRevRaw),
      prevNp: toTy(prevNpRaw),
      prevNpYoY: calcYoY(prevNpRaw, prevNpPrevRaw),
      latestRev: toTy(latestRevRaw),
      latestRevYoY: calcYoY(latestRevRaw, latestRevPrevRaw),
      latestNp: toTy(latestNpRaw),
      latestNpYoY: calcYoY(latestNpRaw, latestNpPrevRaw),
    }
  } catch {
    return null
  }
}

function mergeWeeklyPrices(snapshotPrices: unknown): RawMaterialWeeklyPrice[] {
  const byDate = new Map<number, RawMaterialWeeklyPrice>()
  for (const item of WEEKLY_MATERIAL_PRICES) {
    const k = parseVnDateToSortable(item.dateFormatted)
    if (k > 0) byDate.set(k, item)
  }
  if (Array.isArray(snapshotPrices)) {
    for (const raw of snapshotPrices) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as RawMaterialWeeklyPrice
      const k = parseVnDateToSortable(item.dateFormatted)
      if (k > 0 && !byDate.has(k) && typeof item.pangasius_white_meat === 'number') {
        byDate.set(k, item)
      }
    }
  }
  return Array.from(byDate.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([, v]) => v)
}

function buildMacroOverview(
  snapshot: Record<string, any> | null,
  sectorStats: VasepMarketData[],
): SeafoodMacroOverview {
  const m = snapshot?.macroOverview
  const pangasius = sectorStats.find((s) => s.sector === 'Cá tra')
  const shrimp = sectorStats.find((s) => s.sector === 'Tôm')

  return {
    periodLabel: '11T/2026',
    monthLabel: 'Tháng 11',
    totalExportBillionUSD:
      typeof m?.totalExport11mUSD === 'number' ? Number((m.totalExport11mUSD / 1000).toFixed(2)) : 11.5,
    growthYtdYoY: typeof m?.growth11mYoY === 'number' ? m.growth11mYoY : 11.7,
    latestMonthExportBillionUSD:
      typeof m?.novemberExportUSD === 'number' ? Number((m.novemberExportUSD / 1000).toFixed(2)) : 1.1,
    latestMonthGrowthYoY: typeof m?.novemberGrowthYoY === 'number' ? m.novemberGrowthYoY : 13.2,
    pangasiusYtdBillionUSD: pangasius?.total11mUSD
      ? Number((pangasius.total11mUSD / 1000).toFixed(2))
      : 2.19,
    pangasiusYtdGrowthYoY: pangasius?.growth11mYoY ?? 10.5,
    pangasiusMonthGrowthYoY: pangasius?.novemberGrowthYoY ?? 14.5,
    shrimpYtdBillionUSD: shrimp?.total11mUSD ? Number((shrimp.total11mUSD / 1000).toFixed(2)) : 4.61,
    shrimpYtdGrowthYoY: shrimp?.growth11mYoY ?? 8.0,
    shrimpMonthGrowthYoY: shrimp?.novemberGrowthYoY ?? 0.5,
  }
}

/**
 * Tổng hợp dữ liệu live 0ms RAM cho 12 cổ phiếu thủy sản + VASEP snapshot:
 * - Đọc longlive_manifest.json qua readLiveJsonFile (mtimeMs) -> 0 external HTTP call khi SSR.
 * - Đọc financial_statements.db qua getReadOnlyDb (pooled connection) -> tự động nhận diện quý mới nhất.
 * - Đọc data/thuy_san_vasep_snapshot.json qua readLiveJsonFile (mtimeMs) -> tự nạp nóng khi cron cập nhật.
 */
export async function getLiveSeafoodBundle(): Promise<LiveSeafoodBundle> {
  const now = Date.now()
  if (cachedBundle && now - cachedAt < CACHE_TTL_MS) {
    return cachedBundle
  }

  const baseDir = /*turbopackIgnore: true*/ process.cwd()
  const fsDb = getReadOnlyDb(path.join(baseDir, 'data', 'financial_statements.db'))

  const manifestRaw = readLiveJsonFile<{
    asof?: string
    items?: Array<{ t?: string; px?: number; cap?: number; pe?: number; pb?: number }>
  }>(path.join(baseDir, 'data', 'longlive_manifest.json'), {}, 15_000)

  const manifestMap = new Map<string, { px?: number; cap?: number; pe?: number; pb?: number }>()
  for (const it of manifestRaw?.items || []) {
    if (it?.t) manifestMap.set(String(it.t).toUpperCase(), it)
  }

  const vasepSnapshot = readLiveJsonFile<Record<string, any> | null>(
    path.join(baseDir, 'data', 'thuy_san_vasep_snapshot.json'),
    null,
    30_000,
  )

  const periodCounts = new Map<string, number>()

  const enrichedStocks: SeafoodStockIntel[] = SEAFOOD_STOCKS.map((baseStock) => {
    const sym = baseStock.ticker.toUpperCase()
    const mf = manifestMap.get(sym)

    const resolvedPriceK =
      mf?.px != null && mf.px > 0 ? Math.round(mf.px * 100) / 100 : baseStock.currentPrice
    const resolvedMarketCap =
      mf?.cap != null && mf.cap > 0 ? Math.round(mf.cap) : baseStock.marketCap
    const resolvedPe =
      mf?.pe != null && Number.isFinite(mf.pe) ? Math.round(mf.pe * 10) / 10 : baseStock.pe
    const resolvedPb =
      mf?.pb != null && Number.isFinite(mf.pb) ? Math.round(mf.pb * 100) / 100 : baseStock.pb

    const dbMetrics = readDbQuarterMetrics(fsDb, sym)
    const latestPeriod = dbMetrics?.latestPeriodLabel || 'Q3/2026'
    periodCounts.set(latestPeriod, (periodCounts.get(latestPeriod) ?? 0) + 1)

    const q2Actual =
      dbMetrics && dbMetrics.prevRev != null && dbMetrics.prevNp != null
        ? {
            periodLabel: dbMetrics.prevPeriodLabel ?? 'Q2/2026',
            revenue: dbMetrics.prevRev,
            netProfit: dbMetrics.prevNp,
            growthYoY: dbMetrics.prevNpYoY ?? baseStock.q2Actual.growthYoY,
          }
        : { ...baseStock.q2Actual, periodLabel: 'Q2/2026' }

    const isQ3_2026 = dbMetrics?.latestDate === '2026-09-30'
    const resolvedRevGrowth =
      dbMetrics && dbMetrics.latestRev != null
        ? isQ3_2026 && (sym === 'FMC' || sym === 'CAT')
          ? baseStock.q3Forecast.revenueGrowthYoY
          : (dbMetrics.latestRevYoY ?? baseStock.q3Forecast.revenueGrowthYoY)
        : baseStock.q3Forecast.revenueGrowthYoY

    const resolvedNpGrowth =
      dbMetrics && dbMetrics.latestNp != null
        ? isQ3_2026 && sym === 'CAT'
          ? baseStock.q3Forecast.profitGrowthYoY
          : (dbMetrics.latestNpYoY ?? baseStock.q3Forecast.profitGrowthYoY)
        : baseStock.q3Forecast.profitGrowthYoY

    const dynamicRating = isQ3_2026
      ? {
          rating: baseStock.q3Forecast.rating,
          ratingBadgeColor: baseStock.q3Forecast.ratingBadgeColor,
        }
      : ratingFromGrowth(resolvedNpGrowth)

    const q3Forecast =
      dbMetrics && dbMetrics.latestRev != null && dbMetrics.latestNp != null
        ? {
            ...baseStock.q3Forecast,
            periodLabel: latestPeriod,
            revenueEst: dbMetrics.latestRev,
            profitEst: dbMetrics.latestNp,
            revenueGrowthYoY: resolvedRevGrowth,
            profitGrowthYoY: resolvedNpGrowth,
            rating: dynamicRating.rating,
            ratingBadgeColor: dynamicRating.ratingBadgeColor,
          }
        : { ...baseStock.q3Forecast, periodLabel: latestPeriod }

    return {
      ...baseStock,
      currentPrice: resolvedPriceK,
      marketCap: resolvedMarketCap,
      pe: resolvedPe,
      pb: resolvedPb,
      q2Actual,
      q3Forecast,
    }
  })

  const latestPeriodLabel =
    Array.from(periodCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Q3/2026'

  const weeklyPrices = mergeWeeklyPrices(vasepSnapshot?.latestWeeklyPrices)
  const sectorStats = VASEP_SECTOR_STATS
  const macroOverview = buildMacroOverview(vasepSnapshot, sectorStats)

  const asofVn = formatIsoDateVN(manifestRaw?.asof)
  const priceUpdatedLabel = asofVn ? `Thị giá đồng bộ ${asofVn}` : 'Thị giá đồng bộ mới nhất'
  const bctcSourceLabel = `BCTC ${latestPeriodLabel} & VASEP ${macroOverview.periodLabel}`

  cachedBundle = {
    stocks: enrichedStocks,
    weeklyPrices,
    sectorStats,
    macroOverview,
    latestPeriodLabel,
    priceUpdatedLabel,
    bctcSourceLabel,
  }
  cachedAt = now
  return cachedBundle
}
