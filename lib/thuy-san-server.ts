import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { getReadOnlyDb } from './sqlite-cache'
import { readLiveJsonFile } from './live-json-cache'
import { getCommoditiesSnapshot } from './commodities-service'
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
  vasepPeriodLabel: string
  vasepMonthLabel: string
  totalExportBillionUSD: number
  growthYtdYoY: number
  latestMonthExportBillionUSD: number
  latestMonthGrowthYoY: number
  pangasiusYtdBillionUSD: number
  pangasiusYtdGrowthYoY: number
  pangasiusMonthGrowthYoY: number
  pangasiusSubNote: string
  shrimpYtdBillionUSD: number
  shrimpYtdGrowthYoY: number
  shrimpMonthGrowthYoY: number
}

export interface SeafoodFxRate {
  id: string
  name: string
  fullName: string
  price: string
  numericPrice: number | null
  change: string
  percent: string
  date: string
  direction: 'up' | 'down' | 'flat'
}

export interface VasepNewsItem {
  title: string
  link: string
  pubDate: string
  dateFormatted: string
  tag: string
  source: string
}

export interface SeafoodCustomsMonthlyPoint {
  periodDate: string // YYYY-MM-DD
  label: string // MM/YY
  valueMUSD: number
  accMUSD: number
  yoyPct: number | null
  status: string
}

export interface SeafoodFeedCommodity {
  id: string
  nameVi: string
  unit: string
  exchange: string
  price: number | null
  pct1d: number | null
  pct1m: number | null
  pctYtd: number | null
  latestDate: string | null
  impactNote: string
}

export interface SeafoodFreightSnapshot {
  symbol: string
  name: string
  unit: string
  latestValue: number | null
  previousValue: number | null
  changeVal: number | null
  changePct: number | null
  latestDate: string | null
  high52w: number | null
  low52w: number | null
  avg52w: number | null
  history: Array<{ date: string; value: number }>
}

export interface VasepReferenceMeta {
  isLive: boolean
  dataAsOf: string
  sourceNote: string
  latestCustomsPeriod: string | null
}

export interface LiveSeafoodBundle {
  stocks: SeafoodStockIntel[]
  weeklyPrices: RawMaterialWeeklyPrice[]
  sectorStats: VasepMarketData[]
  macroOverview: SeafoodMacroOverview
  customsMonthly: SeafoodCustomsMonthlyPoint[]
  feedCommodities: SeafoodFeedCommodity[]
  fxRates: SeafoodFxRate[]
  vasepNews: VasepNewsItem[]
  wciFreight: SeafoodFreightSnapshot | null
  vasepMeta: VasepReferenceMeta
  latestPeriodLabel: string
  priceUpdatedLabel: string
  bctcSourceLabel: string
  updatedAt: string
}

export interface SeafoodGuestPreviewBundle {
  totalStocks: number
  macroOverview: SeafoodMacroOverview
  latestPeriodLabel: string
  priceUpdatedLabel: string
  bctcSourceLabel: string
  latestPangasiusPrice: number | null
  latestPriceDate: string
  previewStocks: Array<{
    ticker: string
    name: string
    pe: number
    peAdjusted?: number
  }>
}

const CACHE_TTL_MS = 60_000
let cachedBundle: LiveSeafoodBundle | null = null
let cachedAt = 0

export function invalidateSeafoodCache(): void {
  cachedBundle = null
  cachedAt = 0
}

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
 * (tự động nhận diện quý mới nhất & biên lãi gộp — không hardcode quý).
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
  grossMarginPct: number | null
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
    const gpRow = kqkd.find(
      (r) =>
        Array.isArray(r) &&
        typeof r[0] === 'string' &&
        r[0].toLowerCase().includes('lợi nhuận gộp'),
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

    // Offset +3 vì 3 cột đầu của mỗi hàng KQKD trong financial_statements.db là metadata.
    // Ưu tiên LNST cổ đông công ty mẹ (nhất quán với Ngành Điện, P/E và /stock/[symbol]);
    // fallback sang LNST hợp nhất nếu dòng mẹ trống/bằng 0 liên tiếp 4 quý gần nhất.
    let npRow = meRow || hnRow
    if (meRow && hnRow) {
      const meTail = meRow.slice(3).slice(-4)
      const hnTail = hnRow.slice(3).slice(-4)
      const meAllZero = meTail.every((v) => v == null || Number(v) === 0)
      const hnHasVal = hnTail.some((v) => v != null && Number(v) !== 0)
      if (meAllZero && hnHasVal) {
        npRow = hnRow
      }
    }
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
    const latestGpRaw = gpRow?.[lastIdx + 3] ?? null
    const latestNpRaw = npRow[lastIdx + 3] ?? null
    const latestNpPrevRaw = yoyIdx >= 0 ? (npRow[yoyIdx + 3] ?? null) : null

    const prevRevRaw = prevIdx >= 0 ? (revRow?.[prevIdx + 3] ?? null) : null
    const prevNpRaw = prevIdx >= 0 ? (npRow[prevIdx + 3] ?? null) : null
    const prevNpPrevRaw = prevYoyIdx >= 0 ? (npRow[prevYoyIdx + 3] ?? null) : null

    const grossMarginPct =
      typeof latestGpRaw === 'number' &&
      typeof latestRevRaw === 'number' &&
      latestRevRaw > 0 &&
      Number.isFinite(latestGpRaw)
        ? Number(((latestGpRaw / latestRevRaw) * 100).toFixed(1))
        : null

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
      grossMarginPct,
    }
  } catch {
    return null
  }
}

function loadKtplMap(baseDir: string): Map<string, number> {
  const map = new Map<string, number>()

  const reports = readLiveJsonFile<any[]>(path.join(baseDir, 'data', 'reports-snapshot.json'), [], 30_000)
  if (Array.isArray(reports)) {
    for (const r of reports) {
      const sym = String(r?.ticker || '').toUpperCase().trim()
      if (sym && r?.bonusWelfareRate != null && Number.isFinite(Number(r.bonusWelfareRate))) {
        map.set(sym, Number(r.bonusWelfareRate))
      }
    }
  }

  const agm = readLiveJsonFile<Record<string, any>>(
    path.join(baseDir, 'data', 'agm_ktpl_snapshot.json'),
    {},
    30_000,
  )
  if (agm && typeof agm === 'object') {
    for (const [sym, info] of Object.entries(agm)) {
      if (info && typeof info.ktplRate === 'number' && Number.isFinite(info.ktplRate)) {
        map.set(sym.toUpperCase(), info.ktplRate)
      }
    }
  }

  return map
}

function loadDividendCashMap(baseDir: string): Map<string, number> {
  const map = new Map<string, number>()
  const db = getReadOnlyDb(path.join(baseDir, 'data', 'dividend_history.db'))
  if (!db) return map

  const dNow = new Date()
  dNow.setFullYear(dNow.getFullYear() - 1)
  const oneYearAgo = dNow.toISOString().slice(0, 10)

  const stmt = db.prepare('SELECT events_json FROM dividend_history WHERE symbol = ?')
  for (const s of SEAFOOD_STOCKS) {
    try {
      const row = stmt.get(s.ticker) as { events_json?: string } | undefined
      if (!row?.events_json) continue
      const events = JSON.parse(row.events_json) as any[]
      const cashVnd = events
        .filter((e) => e?.cashVnd != null && Number(e.cashVnd) > 0 && e?.date && String(e.date) >= oneYearAgo)
        .reduce((acc, e) => acc + Number(e.cashVnd), 0)
      map.set(s.ticker, cashVnd)
    } catch {}
  }
  return map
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
      // Ưu tiên bản ghi trong snapshot nếu có cập nhật mới hơn cho cùng ngày hoặc tuần mới
      if (k > 0 && typeof item.pangasius_white_meat === 'number') {
        byDate.set(k, item)
      }
    }
  }
  return Array.from(byDate.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([, v]) => v)
}

/**
 * Đọc chuỗi xuất khẩu Hàng thủy sản chính thức theo tháng từ Tổng cục Hải quan Việt Nam
 * (data/customs_trade_snapshot.json — code CN_08, dataset_category === 'main', EXPORT, THANG).
 */
function loadCustomsSeafoodMonthly(baseDir: string): SeafoodCustomsMonthlyPoint[] {
  try {
    const snap = readLiveJsonFile<{ rows?: any[] }>(
      path.join(baseDir, 'data', 'customs_trade_snapshot.json'),
      {},
      60_000,
    )
    const rows = Array.isArray(snap?.rows) ? snap.rows : []
    const byDate = new Map<string, any>()
    for (const r of rows) {
      if (
        r?.trade_type === 'EXPORT' &&
        r?.period_type === 'THANG' &&
        r?.code === 'CN_08' &&
        r?.dataset_category === 'main' &&
        typeof r?.period_date === 'string' &&
        typeof r?.value_usd === 'number'
      ) {
        const existing = byDate.get(r.period_date)
        // Ưu tiên số liệu CHINH_THUC nếu cùng tháng có cả SO_BO và CHINH_THUC
        if (!existing || (existing.status !== 'CHINH_THUC' && r.status === 'CHINH_THUC')) {
          byDate.set(r.period_date, r)
        }
      }
    }

    const sortedDates = Array.from(byDate.keys()).sort()
    const recentDates = sortedDates.slice(-24)

    return recentDates.map((d) => {
      const cur = byDate.get(d)!
      const [yStr, mStr] = d.split('-')
      const prevYearDate = `${parseInt(yStr, 10) - 1}-${mStr}-01`
      const prev = byDate.get(prevYearDate)
      const yoyPct =
        prev && typeof prev.value_usd === 'number' && prev.value_usd > 0
          ? Number((((cur.value_usd - prev.value_usd) / prev.value_usd) * 100).toFixed(1))
          : null

      return {
        periodDate: d,
        label: `${mStr}/${yStr.slice(-2)}`,
        valueMUSD: Math.round(cur.value_usd / 1e6),
        accMUSD: Math.round((cur.value_acc || cur.value_usd) / 1e6),
        yoyPct,
        status: String(cur.status || 'SO_BO'),
      }
    })
  } catch {
    return []
  }
}

const FEED_COMMODITY_CONFIG: Array<{ id: string; impactNote: string }> = [
  {
    id: 'soybean_meal',
    impactNote: 'Khô đậu tương chiếm tỷ trọng lớn nhất trong thức ăn cá tra & tôm — giảm giá giúp mở rộng biên gộp ANV, VHC, FMC, MPC.',
  },
  {
    id: 'soybeans',
    impactNote: 'Đầu vào ép dầu & sản xuất đạm thực vật thủy sản — chỉ báo sớm xu hướng giá thức ăn viên.',
  },
  {
    id: 'corn',
    impactNote: 'Thành phần tinh bột chính trong thức ăn thủy sản — ảnh hưởng trực tiếp chi phí nuôi trồng 6–8 tháng.',
  },
  {
    id: 'wheat',
    impactNote: 'Chất kết dính trong viên thức ăn tôm & cá tra — tác động trực tiếp đến chi phí sản xuất thức ăn.',
  },
]

function loadFeedCommodities(): SeafoodFeedCommodity[] {
  try {
    const snap = getCommoditiesSnapshot()
    const byId = new Map(snap.items.map((it) => [it.id, it]))
    const list: SeafoodFeedCommodity[] = []
    for (const cfg of FEED_COMMODITY_CONFIG) {
      const it = byId.get(cfg.id)
      if (!it) continue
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
      })
    }
    return list
  } catch {
    return []
  }
}

function loadWciFreight(baseDir: string): SeafoodFreightSnapshot | null {
  try {
    const raw = readLiveJsonFile<any>(
      path.join(baseDir, 'data', 'maritime', 'freight_rates.json'),
      null,
      30_000,
    )
    const wci = raw?.indices?.WCI
    if (!wci) return null
    const rawHistory = Array.isArray(wci.history) ? wci.history : []
    const history = rawHistory
      .slice(-20)
      .map((pt: any) => ({
        date: String(pt?.date || pt?.[0] || ''),
        value: Number(pt?.value ?? pt?.[1] ?? 0),
      }))
      .filter((pt: { date: string; value: number }) => pt.date && Number.isFinite(pt.value) && pt.value > 0)

    return {
      symbol: 'WCI',
      name: String(wci.vietnamese_name || wci.name || 'Chỉ số Cước Container Toàn cầu Drewry WCI'),
      unit: String(wci.unit || 'USD/FEU'),
      latestValue: typeof wci.latest_value === 'number' ? wci.latest_value : null,
      previousValue: typeof wci.previous_value === 'number' ? wci.previous_value : null,
      changeVal: typeof wci.change_val === 'number' ? wci.change_val : null,
      changePct: typeof wci.change_pct === 'number' ? wci.change_pct : null,
      latestDate: wci.latest_date ? String(wci.latest_date) : null,
      high52w: typeof wci.stats_52w?.high === 'number' ? wci.stats_52w.high : null,
      low52w: typeof wci.stats_52w?.low === 'number' ? wci.stats_52w.low : null,
      avg52w: typeof wci.stats_52w?.avg === 'number' ? wci.stats_52w.avg : null,
      history,
    }
  } catch {
    return null
  }
}

function loadSeafoodFxRates(baseDir: string): SeafoodFxRate[] {
  try {
    const raw = readLiveJsonFile<{ changeRate?: any[] }>(
      path.join(baseDir, 'data', 'world_market_snapshot.json'),
      {},
      30_000,
    )
    const wantedIds = ['VND_USD', 'VND_EUR', 'VND_JPY', 'VND_CNY', 'DXY']
    const list = Array.isArray(raw?.changeRate) ? raw.changeRate : []
    const byId = new Map(list.map((it) => [String(it?.id || ''), it]))
    const result: SeafoodFxRate[] = []
    for (const id of wantedIds) {
      const it = byId.get(id)
      if (!it) continue
      const priceStr = String(it.price ?? '')
      const num = Number(priceStr.replace(/,/g, ''))
      result.push({
        id,
        name: String(it.name || id),
        fullName: String(it.fullName || it.name || id),
        price: priceStr,
        numericPrice: Number.isFinite(num) && num > 0 ? num : null,
        change: String(it.change ?? '0'),
        percent: String(it.percent ?? '0.0%'),
        date: String(it.date ?? ''),
        direction: it.direction === 'up' || it.direction === 'down' ? it.direction : 'flat',
      })
    }
    return result
  } catch {
    return []
  }
}

function mergeSectorStats(snapshotBreakdown: unknown): VasepMarketData[] {
  if (!Array.isArray(snapshotBreakdown) || snapshotBreakdown.length === 0) {
    return VASEP_SECTOR_STATS
  }
  const snapMap = new Map<string, any>()
  for (const row of snapshotBreakdown) {
    if (row?.sector) snapMap.set(String(row.sector).toLowerCase(), row)
  }
  return VASEP_SECTOR_STATS.map((base) => {
    const snap = snapMap.get(base.sector.toLowerCase())
    if (!snap) return base
    return {
      ...base,
      total11mUSD: typeof snap.total11mUSD === 'number' ? snap.total11mUSD : base.total11mUSD,
      growth11mYoY: typeof snap.growth11mYoY === 'number' ? snap.growth11mYoY : base.growth11mYoY,
      novemberUSD: typeof snap.novemberUSD === 'number' ? snap.novemberUSD : base.novemberUSD,
      novemberGrowthYoY:
        typeof snap.novemberGrowthYoY === 'number' ? snap.novemberGrowthYoY : base.novemberGrowthYoY,
      marketDrivers:
        typeof snap.marketDrivers === 'string' && snap.marketDrivers
          ? snap.marketDrivers
          : base.marketDrivers,
    }
  })
}

function buildMacroOverview(
  snapshot: Record<string, any> | null,
  sectorStats: VasepMarketData[],
  customsMonthly: SeafoodCustomsMonthlyPoint[],
): SeafoodMacroOverview {
  const m = snapshot?.macroOverview
  const pangasius = sectorStats.find((s) => s.sector === 'Cá tra')
  const shrimp = sectorStats.find((s) => s.sector === 'Tôm')

  const vasepPeriodLabel = String(snapshot?.exportPeriodLabel || '11T/2026')
  const vasepMonthLabel = String(snapshot?.exportMonthLabel || 'Tháng 11')
  const latestCustoms = customsMonthly[customsMonthly.length - 1]
  let periodLabel = vasepPeriodLabel
  let monthLabel = vasepMonthLabel

  if (latestCustoms?.periodDate) {
    const [yStr, mStr] = latestCustoms.periodDate.split('-')
    const mNum = parseInt(mStr || '11', 10)
    if (mNum >= 1 && mNum <= 12) {
      periodLabel = `${mNum}T/${yStr}`
      monthLabel = `Tháng ${mNum}`
    }
  }

  // Tính YoY lũy kế từ Hải quan nếu có cùng kỳ năm trước
  let customsAccYoY: number | null = null
  if (latestCustoms?.periodDate) {
    const [yStr, mStr] = latestCustoms.periodDate.split('-')
    const prevKey = `${parseInt(yStr, 10) - 1}-${mStr}-01`
    const prevSameMonth = customsMonthly.find((p) => p.periodDate === prevKey)
    if (prevSameMonth && prevSameMonth.accMUSD > 0) {
      customsAccYoY = Number(
        (((latestCustoms.accMUSD - prevSameMonth.accMUSD) / prevSameMonth.accMUSD) * 100).toFixed(1),
      )
    }
  }

  const topPangaMkts = (pangasius?.topMarkets || [])
    .filter((mk) => mk.growthYoY > 0)
    .slice(0, 2)
    .map((mk) => `${mk.country} ${mk.growthYoY > 0 ? '+' : ''}${mk.growthYoY}%`)
    .join(' | ')

  return {
    periodLabel,
    monthLabel,
    vasepPeriodLabel,
    vasepMonthLabel,
    totalExportBillionUSD: latestCustoms
      ? Number((latestCustoms.accMUSD / 1000).toFixed(2))
      : typeof m?.totalExport11mUSD === 'number'
        ? Number((m.totalExport11mUSD / 1000).toFixed(2))
        : 11.5,
    growthYtdYoY:
      customsAccYoY ?? (typeof m?.growth11mYoY === 'number' ? m.growth11mYoY : 11.7),
    latestMonthExportBillionUSD: latestCustoms
      ? Number((latestCustoms.valueMUSD / 1000).toFixed(2))
      : typeof m?.novemberExportUSD === 'number'
        ? Number((m.novemberExportUSD / 1000).toFixed(2))
        : 1.1,
    latestMonthGrowthYoY:
      latestCustoms?.yoyPct ?? (typeof m?.novemberGrowthYoY === 'number' ? m.novemberGrowthYoY : 13.2),
    pangasiusYtdBillionUSD: pangasius?.total11mUSD
      ? Number((pangasius.total11mUSD / 1000).toFixed(2))
      : 2.19,
    pangasiusYtdGrowthYoY: pangasius?.growth11mYoY ?? 10.5,
    pangasiusMonthGrowthYoY: pangasius?.novemberGrowthYoY ?? 14.5,
    pangasiusSubNote: topPangaMkts || 'Trung Quốc & HK dẫn dắt đà hồi phục',
    shrimpYtdBillionUSD: shrimp?.total11mUSD ? Number((shrimp.total11mUSD / 1000).toFixed(2)) : 4.61,
    shrimpYtdGrowthYoY: shrimp?.growth11mYoY ?? 8.0,
    shrimpMonthGrowthYoY: shrimp?.novemberGrowthYoY ?? 0.5,
  }
}

/**
 * Tổng hợp dữ liệu live 0ms RAM cho 14 cổ phiếu thủy sản + Hải quan VN + VASEP + Thức ăn + Drewry WCI.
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
    items?: Array<{ t?: string; px?: number; cap?: number; pe?: number; pb?: number; dy?: number }>
  }>(path.join(baseDir, 'data', 'longlive_manifest.json'), {}, 15_000)

  const manifestMap = new Map<
    string,
    { px?: number; cap?: number; pe?: number; pb?: number; dy?: number }
  >()
  for (const it of manifestRaw?.items || []) {
    if (it?.t) manifestMap.set(String(it.t).toUpperCase(), it)
  }

  const ktplMap = loadKtplMap(baseDir)
  const divCashMap = loadDividendCashMap(baseDir)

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

    const ktplRate = ktplMap.has(sym) ? ktplMap.get(sym)! : null
    const peAdjusted =
      resolvedPe > 0 && ktplRate != null && ktplRate > 0 && ktplRate < 100
        ? Math.round((resolvedPe / (1 - ktplRate / 100)) * 10) / 10
        : resolvedPe

    const cashDiv = divCashMap.get(sym)
    const dividendYield =
      cashDiv != null && cashDiv > 0 && resolvedPriceK > 0
        ? Math.round((cashDiv / (resolvedPriceK * 1000)) * 1000) / 10
        : typeof mf?.dy === 'number' && Number.isFinite(mf.dy)
          ? Math.round(mf.dy * 10) / 10
          : 0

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

    const resolvedRevGrowth =
      dbMetrics?.latestRevYoY != null ? dbMetrics.latestRevYoY : baseStock.q3Forecast.revenueGrowthYoY
    const resolvedNpGrowth =
      dbMetrics?.latestNpYoY != null ? dbMetrics.latestNpYoY : baseStock.q3Forecast.profitGrowthYoY

    const dynamicRating = ratingFromGrowth(resolvedNpGrowth)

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
      peAdjusted,
      ktplRate,
      dividendYield,
      grossMarginPct: dbMetrics?.grossMarginPct ?? null,
      pb: resolvedPb,
      q2Actual,
      q3Forecast,
    }
  })

  const latestPeriodLabel =
    Array.from(periodCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Q3/2026'

  const weeklyPrices = mergeWeeklyPrices(vasepSnapshot?.latestWeeklyPrices)
  const sectorStats = mergeSectorStats(vasepSnapshot?.sectorBreakdown)
  const customsMonthly = loadCustomsSeafoodMonthly(baseDir)
  const macroOverview = buildMacroOverview(vasepSnapshot, sectorStats, customsMonthly)
  const feedCommodities = loadFeedCommodities()
  const fxRates = loadSeafoodFxRates(baseDir)
  const vasepNews: VasepNewsItem[] = Array.isArray(vasepSnapshot?.latestNews)
    ? vasepSnapshot.latestNews
    : []
  const wciFreight = loadWciFreight(baseDir)

  const latestCustoms = customsMonthly[customsMonthly.length - 1]
  const vasepMeta: VasepReferenceMeta = {
    isLive: Boolean(vasepSnapshot?.isLive ?? false),
    dataAsOf: String(vasepSnapshot?.dataAsOf || weeklyPrices[0]?.dateFormatted || '27/11/2026'),
    sourceNote: String(
      vasepSnapshot?.sourceNote ||
        'Bảng giá nguyên liệu tuần VASEP là mốc tham chiếu gần nhất; số liệu xuất khẩu tháng được đồng bộ trực tiếp từ Tổng cục Hải quan Việt Nam.',
    ),
    latestCustomsPeriod: latestCustoms ? `T${latestCustoms.label}` : null,
  }

  const asofVn = formatIsoDateVN(manifestRaw?.asof)
  const priceUpdatedLabel = asofVn ? `Thị giá đồng bộ ${asofVn}` : 'Thị giá đồng bộ mới nhất'
  const bctcSourceLabel = `BCTC ${latestPeriodLabel} & Hải quan ${macroOverview.periodLabel}`

  cachedBundle = {
    stocks: enrichedStocks,
    weeklyPrices,
    sectorStats,
    macroOverview,
    customsMonthly,
    feedCommodities,
    fxRates,
    vasepNews,
    wciFreight,
    vasepMeta,
    latestPeriodLabel,
    priceUpdatedLabel,
    bctcSourceLabel,
    updatedAt: manifestRaw?.asof || new Date().toISOString(),
  }
  cachedAt = now
  return cachedBundle
}

/**
 * Payload nhẹ (< 2 KB) dành riêng cho SSR public preview của `/thuy-san`.
 * Không gửi toàn bộ 14 cổ phiếu, bảng giá tuần hay thống kê chi tiết ra HTML công khai.
 */
export async function getSeafoodGuestPreviewBundle(): Promise<SeafoodGuestPreviewBundle> {
  const bundle = await getLiveSeafoodBundle()
  const latestWeek = bundle.weeklyPrices[0]
  return {
    totalStocks: bundle.stocks.length,
    macroOverview: bundle.macroOverview,
    latestPeriodLabel: bundle.latestPeriodLabel,
    priceUpdatedLabel: bundle.priceUpdatedLabel,
    bctcSourceLabel: bundle.bctcSourceLabel,
    latestPangasiusPrice: latestWeek?.pangasius_white_meat ?? null,
    latestPriceDate: latestWeek?.dateFormatted || bundle.vasepMeta.dataAsOf,
    previewStocks: bundle.stocks.slice(0, 4).map((s) => ({
      ticker: s.ticker,
      name: s.name,
      pe: s.pe,
      peAdjusted: s.peAdjusted,
    })),
  }
}
