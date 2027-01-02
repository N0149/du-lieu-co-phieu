import fs from 'node:fs'
import path from 'node:path'
import { createLiveJsonReader } from '@/lib/live-json-cache'
import { getAllStocks } from '@/lib/longlivestock'
import { getPeersComparisonData, type PeerMetricItem } from '@/lib/peers-service'
import { getStockPriceHistory, type DailyPricePoint } from '@/lib/stock-price-history-service'
import { getFinancialStatements } from '@/lib/financial-statements-db'
import { getStockEvaluation } from '@/lib/stock-evaluation-service'
import { getDividendHistory } from '@/lib/dividend-history-service'
import { scanStockRedFlags } from '@/lib/red-flag-scanner'
import { getSmartMoneyRadar } from '@/lib/smart-money-radar'
import { getStockNowcast } from '@/lib/nowcast-service'
import { getStockCommoditiesExposure } from '@/lib/commodities-service'
import { getAllNghienCuuAiReports, type NghienCuuAiReport } from '@/lib/nghien-cuu-ai-service'

interface ScreenerSnapshotRow {
  ticker: string
  name?: string
  exchange?: string
  sector?: string
  industry?: string
  icbL1?: string
  icbL2?: string
  price?: number | null
  marketCap?: number | null
  pe?: number | null
  peAdjusted?: number | null
  pb?: number | null
  roe?: number | null
  eps?: number | null
  bvps?: number | null
  div?: number | null
  dy?: number | null
  dy3yAvg?: number | null
  change1w?: number | null
  change1m?: number | null
  change3m?: number | null
  change6m?: number | null
  change1y?: number | null
  change3y?: number | null
  changeYtd?: number | null
  rsi14?: number | null
  volume20d?: number | null
  ktplRate?: number | null
  reportCount?: number | null
  isVN30?: boolean
  isPort?: boolean
  planProfitGrowthY?: number | null
}

type ScreenerRawFile =
  | ScreenerSnapshotRow[]
  | { items?: ScreenerSnapshotRow[]; stocks?: ScreenerSnapshotRow[] }

const readScreenerSnapshot = createLiveJsonReader<ScreenerRawFile>(
  'data/screener_stocks_snapshot.json',
  [],
  60_000
)

export type CompareRange = '3m' | '6m' | '1y' | '3y' | '5y'
export type ComparePeriod = 'annual' | 'quarter'

export interface CompareStockHistoryPoint {
  date: string
  label: string
  revenue: number | null
  netProfit: number | null
  roe: number | null
  roa: number | null
  grossMargin: number | null
  netMargin: number | null
  equity: number | null
  assets: number | null
}

export interface CompareRadarScores {
  valuation: number
  profitability: number
  growth: number
  health: number
  dividend: number
  overall: number
}

export interface CompareRedFlagSummary {
  overallLevel: 'safe' | 'caution' | 'danger'
  failCount: number
  warnCount: number
  passCount: number
  topIssue: string | null
}

export interface CompareSmartMoneySummary {
  overallTone: 'bullish' | 'neutral' | 'bearish' | 'none'
  overallLabel: string
  fundCount: number
  avgFundWeightPct: number | null
  brokerReports90d: number
  brokerRaised90d: number
  brokerLowered90d: number
  brokerAvgTargetVnd: number | null
  brokerUpsidePct: number | null
  insiderNetShares: number
}

export interface CompareNowcastSummary {
  domainLabel: string
  verdict: 'positive' | 'neutral' | 'caution'
  verdictLabel: string
  headline: string
  hubHref: string
}

export interface CompareCommoditySummary {
  overallTone: 'positive' | 'negative' | 'neutral'
  overallLabel: string
  count: number
  topName: string
  topPct: number | null
  topLabel: '1T' | '1W' | '1D' | null
}

export interface CompareAiResearchSummary {
  slug: string
  reportPeriod: string | null
  hasScore: boolean
  currentScore: number | null
  currentClassification: string | null
  upside: number | null
}

export interface CompareStockItem {
  ticker: string
  name: string
  exchange: string
  sector: string
  icbL2: string
  isVN30: boolean
  isPort: boolean
  periodLabel: string

  // Valuation & Scale
  price: number | null // k VND
  marketCap: number | null // Tỷ VND
  pe: number | null
  peAdjusted: number | null // P/E Thực (sau Quỹ KTPL - VIP only)
  ktplRate: number | null // % Quỹ KTPL (VIP only)
  hasKtplInfo: boolean // true nếu doanh nghiệp có dữ liệu KTPL (để UI hiện khóa VIP chuẩn)
  pb: number | null
  eps: number | null // VND
  bvps: number | null // VND

  // Profitability
  roe: number | null
  roa: number | null
  grossMargin: number | null
  netMargin: number | null

  // Operating & Growth
  revenue: number | null // Tỷ VND
  grossProfit: number | null // Tỷ VND
  netProfit: number | null // Tỷ VND
  revenueGrowthYoY: number | null // %
  netProfitGrowthYoY: number | null // %
  planProfitGrowthY: number | null // %

  // Financial Health
  assets: number | null // Tỷ VND
  equity: number | null // Tỷ VND
  liabilities: number | null // Tỷ VND
  inventory: number | null // Tỷ VND
  receivables: number | null // Tỷ VND
  debtToEquity: number | null // lần
  equityToAssets: number | null // %

  // Dividend & Momentum
  div: number | null // VND
  dy: number | null // %
  dy3yAvg: number | null // %
  change1w: number | null
  change1m: number | null
  change3m: number | null
  change6m: number | null
  changeYtd: number | null
  change1y: number | null
  change3y: number | null
  rsi14: number | null
  volume20d: number | null

  // Multi-period history & radar
  history: CompareStockHistoryPoint[]
  radar: CompareRadarScores

  // Tín hiệu liên tab (Red Flag · Smart Money · Nowcast · Hàng hóa · Nghiên cứu AI)
  redFlag?: CompareRedFlagSummary | null
  smartMoney?: CompareSmartMoneySummary | null
  nowcast?: CompareNowcastSummary | null
  commodity?: CompareCommoditySummary | null
  aiResearch?: CompareAiResearchSummary | null
}

export interface ComparePriceSeriesPoint {
  date: string // DD/MM/YYYY
  ymd: string // YYYY-MM-DD
  values: Record<string, number | null> // % change rebased to 0 (includes VNINDEX if available)
  rawPrices: Record<string, number | null> // k VND for stocks, index points for VNINDEX
}

export interface CompareSearchOption {
  t: string
  n: string
  e: string
  s2: string
}

export interface StockComparePayload {
  symbols: string[]
  period: ComparePeriod
  range: CompareRange
  isVip: boolean
  hasVnIndex: boolean
  generatedAt: string
  stocks: CompareStockItem[]
  priceSeries: ComparePriceSeriesPoint[]
  suggestedPeers: CompareSearchOption[]
}

const VNINDEX_CACHE_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'price_history',
  '_VNINDEX.json'
)
let vnIndexRamCache: { points: DailyPricePoint[]; expiresAt: number } | null = null
let vnIndexFailCooldownUntil = 0

async function getVnIndexDailyPoints(): Promise<DailyPricePoint[]> {
  const now = Date.now()
  if (vnIndexRamCache && vnIndexRamCache.expiresAt > now) {
    return vnIndexRamCache.points
  }

  let diskPoints: DailyPricePoint[] = []
  let diskUpdatedMs = 0
  if (fs.existsSync(VNINDEX_CACHE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VNINDEX_CACHE_PATH, 'utf-8'))
      if (Array.isArray(parsed?.points) && parsed.points.length > 0) {
        diskPoints = parsed.points
        diskUpdatedMs = parsed.updatedAt ? Date.parse(parsed.updatedAt) || 0 : 0
      }
    } catch {
      // ignore corrupted disk cache
    }
  }

  // Nếu đĩa mới cập nhật trong 6 giờ gần nhất, dùng luôn 0ms
  if (diskPoints.length > 100 && now - diskUpdatedMs < 6 * 3600 * 1000) {
    vnIndexRamCache = { points: diskPoints, expiresAt: now + 30 * 60 * 1000 }
    return diskPoints
  }

  if (now < vnIndexFailCooldownUntil && diskPoints.length > 0) {
    return diskPoints
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const to = Math.floor(now / 1000)
    const from = to - 365 * 6 * 86400
    const url = `https://services.entrade.com.vn/chart-api/v2/ohlcs/index?symbol=VNINDEX&resolution=1D&from=${from}&to=${to}`
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal,
      cache: 'no-store',
    })
    if (res.ok) {
      const d = await res.json()
      const ts: number[] = Array.isArray(d?.t) ? d.t : []
      const cs: number[] = Array.isArray(d?.c) ? d.c : []
      if (ts.length > 50 && ts.length === cs.length) {
        const pts: DailyPricePoint[] = []
        for (let i = 0; i < ts.length; i++) {
          const t = Number(ts[i])
          const c = Number(cs[i])
          if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue
          const dt = new Date(t * 1000)
          const dd = String(dt.getUTCDate()).padStart(2, '0')
          const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
          const yy = dt.getUTCFullYear()
          pts.push({ time: t, date: `${dd}/${mm}/${yy}`, close: Number(c.toFixed(2)) })
        }
        if (pts.length > 50) {
          vnIndexRamCache = { points: pts, expiresAt: now + 30 * 60 * 1000 }
          try {
            fs.mkdirSync(path.dirname(VNINDEX_CACHE_PATH), { recursive: true })
            fs.writeFileSync(
              VNINDEX_CACHE_PATH,
              JSON.stringify({ symbol: 'VNINDEX', updatedAt: new Date(now).toISOString(), points: pts })
            )
          } catch {
            // ignore read-only disk
          }
          return pts
        }
      }
    }
    vnIndexFailCooldownUntil = now + 5 * 60 * 1000
  } catch {
    vnIndexFailCooldownUntil = now + 5 * 60 * 1000
  } finally {
    clearTimeout(timer)
  }

  if (diskPoints.length > 0) {
    vnIndexRamCache = { points: diskPoints, expiresAt: now + 10 * 60 * 1000 }
  }
  return diskPoints
}

function getScreenerMap(): Map<string, ScreenerSnapshotRow> {
  const raw = readScreenerSnapshot()
  const arr = Array.isArray(raw) ? raw : raw?.items || raw?.stocks || []
  const map = new Map<string, ScreenerSnapshotRow>()
  for (const row of arr) {
    if (row?.ticker) {
      map.set(row.ticker.toUpperCase().trim(), row)
    }
  }
  return map
}

export function getCompareSearchOptions(): CompareSearchOption[] {
  return getAllStocks().map((s) => ({
    t: s.t,
    n: s.n,
    e: s.e,
    s2: s.s2 || s.s || 'Khác',
  }))
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)))
}

function weightedAverage(entries: Array<[number | null, number]>, fallback: number): number {
  let sum = 0
  let weight = 0
  for (const [val, w] of entries) {
    if (val != null && Number.isFinite(val)) {
      sum += val * w
      weight += w
    }
  }
  return weight > 0 ? clamp(sum / weight) : fallback
}

function parseDmyToYmd(dmy: string): string | null {
  if (!dmy) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(dmy)) return dmy
  const m = dmy.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

function rangeToYearsAndDays(range: CompareRange): { years: number; days: number } {
  switch (range) {
    case '3m':
      return { years: 1, days: 92 }
    case '6m':
      return { years: 1, days: 185 }
    case '1y':
      return { years: 2, days: 366 }
    case '3y':
      return { years: 4, days: 365 * 3 + 2 }
    case '5y':
      return { years: 6, days: 365 * 5 + 3 }
    default:
      return { years: 2, days: 366 }
  }
}

function computeYoY(
  history: NonNullable<PeerMetricItem['history']>,
  field: 'revenue' | 'netProfit',
  period: ComparePeriod
): number | null {
  if (!history || history.length < 2) return null
  const latestIdx = history.length - 1
  const prevIdx = period === 'annual' ? latestIdx - 1 : latestIdx - 4
  if (prevIdx < 0) return null
  const cur = history[latestIdx]?.[field]
  const prev = history[prevIdx]?.[field]
  if (cur == null || prev == null || !Number.isFinite(cur) || !Number.isFinite(prev)) return null
  if (prev <= 0) return null
  return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1))
}

function computeRadarScores(item: Omit<CompareStockItem, 'radar'>, isVip: boolean): CompareRadarScores {
  // 1. Valuation: chỉ dùng peAdjusted khi isVip=true (không rò rỉ dữ liệu VIP qua điểm số)
  const peUse = isVip && item.peAdjusted != null && item.peAdjusted > 0 ? item.peAdjusted : item.pe
  let peScore: number | null = null
  if (peUse != null && peUse > 0) {
    if (peUse <= 8) peScore = 95
    else if (peUse <= 12) peScore = 82
    else if (peUse <= 16) peScore = 68
    else if (peUse <= 22) peScore = 52
    else if (peUse <= 30) peScore = 35
    else peScore = 20
  } else if (peUse != null && peUse < 0) {
    peScore = 10
  }

  let pbScore: number | null = null
  if (item.pb != null && item.pb > 0) {
    if (item.pb <= 1.0) pbScore = 92
    else if (item.pb <= 1.6) pbScore = 78
    else if (item.pb <= 2.5) pbScore = 62
    else if (item.pb <= 4.0) pbScore = 42
    else pbScore = 22
  }
  const valuation = weightedAverage(
    [
      [peScore, 0.65],
      [pbScore, 0.35],
    ],
    28
  )

  // 2. Profitability (ROE + Net Margin — không thưởng điểm cao khi null)
  let roeScore: number | null = null
  if (item.roe != null) {
    if (item.roe >= 22) roeScore = 95
    else if (item.roe >= 16) roeScore = 82
    else if (item.roe >= 12) roeScore = 68
    else if (item.roe >= 7) roeScore = 50
    else if (item.roe >= 0) roeScore = 30
    else roeScore = 10
  }
  let nmScore: number | null = null
  if (item.netMargin != null) {
    if (item.netMargin >= 20) nmScore = 92
    else if (item.netMargin >= 12) nmScore = 76
    else if (item.netMargin >= 6) nmScore = 58
    else if (item.netMargin >= 0) nmScore = 36
    else nmScore = 10
  }
  const profitability = weightedAverage(
    [
      [roeScore, 0.65],
      [nmScore, 0.35],
    ],
    28
  )

  // 3. Growth (Revenue YoY + Net Profit YoY)
  const scoreGrowthVal = (g: number | null): number | null => {
    if (g == null) return null
    if (g >= 35) return 95
    if (g >= 20) return 82
    if (g >= 10) return 68
    if (g >= 0) return 52
    if (g >= -15) return 32
    return 15
  }
  const growth = weightedAverage(
    [
      [scoreGrowthVal(item.revenueGrowthYoY), 0.45],
      [scoreGrowthVal(item.netProfitGrowthYoY), 0.55],
    ],
    30
  )

  // 4. Financial Health (Ngân hàng/Tài chính đo bằng VCSH/Tổng tài sản; Phi tài chính đo bằng Nợ/VCSH)
  const isFinancial = /ngân hàng|bảo hiểm|tài chính|chứng khoán/i.test(`${item.sector} ${item.icbL2}`)
  let health = 32
  if (isFinancial) {
    if (item.equityToAssets != null) {
      if (item.equityToAssets >= 12) health = 88
      else if (item.equityToAssets >= 9) health = 76
      else if (item.equityToAssets >= 7) health = 64
      else health = 45
    }
  } else if (item.debtToEquity != null) {
    if (item.debtToEquity <= 0.5) health = 94
    else if (item.debtToEquity <= 1.0) health = 80
    else if (item.debtToEquity <= 1.8) health = 62
    else if (item.debtToEquity <= 3.0) health = 42
    else health = 22
  }

  // 5. Dividend & Price Momentum
  const dyVal = item.dy3yAvg ?? item.dy
  let dyScore: number | null = null
  if (dyVal != null) {
    if (dyVal >= 7) dyScore = 95
    else if (dyVal >= 5) dyScore = 82
    else if (dyVal >= 3) dyScore = 66
    else if (dyVal > 0) dyScore = 48
    else dyScore = 25
  }
  let momScore: number | null = null
  if (item.change1y != null) {
    if (item.change1y >= 40) momScore = 92
    else if (item.change1y >= 15) momScore = 76
    else if (item.change1y >= 0) momScore = 58
    else if (item.change1y >= -15) momScore = 38
    else momScore = 20
  }
  const dividend = weightedAverage(
    [
      [dyScore, 0.6],
      [momScore, 0.4],
    ],
    30
  )

  const overall = clamp(
    valuation * 0.25 + profitability * 0.25 + growth * 0.2 + health * 0.15 + dividend * 0.15
  )

  return { valuation, profitability, growth, health, dividend, overall }
}

function buildRebasedPriceSeries(
  symbols: string[],
  historiesBySymbol: Map<string, DailyPricePoint[]>,
  vnIndexPoints: DailyPricePoint[],
  range: CompareRange
): { series: ComparePriceSeriesPoint[]; hasVnIndex: boolean } {
  const { days } = rangeToYearsAndDays(range)
  const cutoffMs = Date.now() - days * 86400 * 1000
  const cutoffYmd = new Date(cutoffMs).toISOString().slice(0, 10)

  const mapBySymbol = new Map<string, Map<string, { date: string; closeVal: number }>>()
  const allDates = new Set<string>()

  for (const sym of symbols) {
    const pts = historiesBySymbol.get(sym) || []
    const m = new Map<string, { date: string; closeVal: number }>()
    for (const pt of pts) {
      const ymd = parseDmyToYmd(pt.date)
      if (!ymd || ymd < cutoffYmd || !Number.isFinite(pt.close) || pt.close <= 0) continue
      const closeK = pt.close > 1000 ? Number((pt.close / 1000).toFixed(2)) : Number(pt.close.toFixed(2))
      m.set(ymd, { date: pt.date, closeVal: closeK })
      allDates.add(ymd)
    }
    mapBySymbol.set(sym, m)
  }

  // Nạp chuỗi VN-Index (điểm số thực, KHÔNG chia 1000!)
  const vniMap = new Map<string, { date: string; closeVal: number }>()
  for (const pt of vnIndexPoints) {
    const ymd = parseDmyToYmd(pt.date)
    if (!ymd || ymd < cutoffYmd || !Number.isFinite(pt.close) || pt.close <= 0) continue
    vniMap.set(ymd, { date: pt.date, closeVal: Number(pt.close.toFixed(2)) })
  }
  const hasVnIndex = vniMap.size > 10
  if (hasVnIndex) {
    mapBySymbol.set('VNINDEX', vniMap)
  }

  const sortedYmds = Array.from(allDates).sort()
  if (sortedYmds.length === 0) return { series: [], hasVnIndex: false }

  const trackKeys = hasVnIndex ? [...symbols, 'VNINDEX'] : [...symbols]
  const basePrice = new Map<string, number>()
  const lastKnown = new Map<string, number>()
  const series: ComparePriceSeriesPoint[] = []

  for (const ymd of sortedYmds) {
    const [y, mo, d] = ymd.split('-')
    const dmy = `${d}/${mo}/${y}`
    const values: Record<string, number | null> = {}
    const rawPrices: Record<string, number | null> = {}

    for (const key of trackKeys) {
      const found = mapBySymbol.get(key)?.get(ymd)
      if (found) {
        lastKnown.set(key, found.closeVal)
        if (!basePrice.has(key)) {
          basePrice.set(key, found.closeVal)
        }
      }
      const cur = lastKnown.get(key) ?? null
      const base = basePrice.get(key) ?? null
      rawPrices[key] = cur
      if (cur != null && base != null && base > 0) {
        values[key] = Number((((cur - base) / base) * 100).toFixed(2))
      } else {
        values[key] = null
      }
    }

    series.push({ date: dmy, ymd, values, rawPrices })
  }

  const maxPts = 140
  if (series.length <= maxPts) return { series, hasVnIndex }
  const sampled: ComparePriceSeriesPoint[] = []
  const step = (series.length - 1) / (maxPts - 1)
  for (let i = 0; i < maxPts; i++) {
    sampled.push(series[Math.round(i * step)])
  }
  return { series: sampled, hasVnIndex }
}

export async function getStockComparePayload(
  rawSymbols: string[],
  period: ComparePeriod = 'annual',
  range: CompareRange = '1y',
  options?: { isVip?: boolean }
): Promise<StockComparePayload> {
  const isVip = Boolean(options?.isVip)
  const screenerMap = getScreenerMap()
  const allManifest = getAllStocks()
  const manifestMap = new Map(allManifest.map((s) => [s.t.toUpperCase(), s]))

  // Lọc chỉ giữ các mã cổ phiếu THỰC TẾ có trong hệ thống (tránh tạo cột rỗng ảo như ABCXYZ)
  const symbols = Array.from(
    new Set(
      rawSymbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{2,6}$/.test(s) && (manifestMap.has(s) || screenerMap.has(s)))
    )
  ).slice(0, 4)

  if (symbols.length === 0) {
    return {
      symbols: [],
      period,
      range,
      isVip,
      hasVnIndex: false,
      generatedAt: new Date().toISOString(),
      stocks: [],
      priceSeries: [],
      suggestedPeers: [],
    }
  }

  const { years } = rangeToYearsAndDays(range)

  const [peersList, priceHistories, vnIndexPoints] = await Promise.all([
    getPeersComparisonData(symbols, period),
    Promise.all(
      symbols.map(async (sym) => {
        try {
          const hist = await getStockPriceHistory(sym, years)
          return [sym, hist?.points || []] as const
        } catch {
          return [sym, [] as DailyPricePoint[]] as const
        }
      })
    ),
    getVnIndexDailyPoints(),
  ])

  const peerBySym = new Map<string, PeerMetricItem>(
    peersList.map((p) => [p.ticker.toUpperCase(), p])
  )
  const historiesBySymbol = new Map<string, DailyPricePoint[]>(priceHistories)

  // Nạp chỉ mục Nghiên cứu AI (0ms RAM cache) + quét song song Red Flags cho 2-4 mã so sánh
  const aiByTicker = new Map<string, NghienCuuAiReport>()
  try {
    for (const r of getAllNghienCuuAiReports()) {
      const tk = String(r.ticker || '').toUpperCase().trim()
      if (!tk || tk === 'MACRO') continue
      const existing = aiByTicker.get(tk)
      if (!existing || (r.isPrimaryForTicker && !existing.isPrimaryForTicker)) {
        aiByTicker.set(tk, r)
      }
    }
  } catch {}

  const redFlagEntries = await Promise.all(
    symbols.map(async (sym): Promise<[string, CompareRedFlagSummary | null]> => {
      try {
        const man = manifestMap.get(sym)
        const scr = screenerMap.get(sym)
        const [fsQ, fsA, evData, divHist] = await Promise.all([
          getFinancialStatements(sym, 'quarter'),
          getFinancialStatements(sym, 'annual'),
          getStockEvaluation(sym),
          getDividendHistory(sym),
        ])
        const scanned = scanStockRedFlags({
          ticker: sym,
          companyName: scr?.name || man?.n || sym,
          sector: scr?.sector || man?.s || '',
          icbL1: scr?.icbL1 || man?.s2 || null,
          fsQuarter: fsQ,
          fsAnnual: fsA,
          evaluationData: evData,
          dividendHistory: divHist,
          roe: scr?.roe ?? man?.roe ?? null,
        })
        const topCheck =
          scanned.checks.find((c) => c.status === 'fail') ||
          scanned.checks.find((c) => c.status === 'warn') ||
          null
        return [
          sym,
          {
            overallLevel: scanned.overallLevel,
            failCount: scanned.failCount,
            warnCount: scanned.warnCount,
            passCount: scanned.passCount,
            topIssue: topCheck ? `${topCheck.shortLabel}: ${topCheck.summary}` : null,
          },
        ]
      } catch {
        return [sym, null]
      }
    })
  )
  const redFlagBySym = new Map<string, CompareRedFlagSummary | null>(redFlagEntries)

  const stocks: CompareStockItem[] = symbols.map((sym) => {
    const scr = screenerMap.get(sym)
    const man = manifestMap.get(sym)
    const peer = peerBySym.get(sym)

    const equity = peer?.equity ?? null
    const assets = peer?.assets ?? null
    const liabilities = peer?.liabilities ?? null
    const debtToEquity =
      equity != null && equity > 0 && liabilities != null
        ? Number((liabilities / equity).toFixed(2))
        : null
    const equityToAssets =
      assets != null && assets > 0 && equity != null
        ? Number(((equity / assets) * 100).toFixed(1))
        : null

    const peerHistory = peer?.history || []
    const revenueGrowthYoY = computeYoY(peerHistory, 'revenue', period)
    const netProfitGrowthYoY = computeYoY(peerHistory, 'netProfit', period)

    const rawKtpl = scr?.ktplRate ?? null
    const rawPeAdj = scr?.peAdjusted ?? null
    const hasKtplInfo = rawKtpl != null
    const currentPxK = scr?.price ?? man?.px ?? peer?.price ?? null
    const currentPxVnd = currentPxK != null && currentPxK > 0 ? currentPxK * 1000 : null
    const companyName = scr?.name || peer?.name || man?.n || sym

    // Smart Money Radar (CTCK 90N + Quỹ Mở + Nội bộ)
    let smartMoney: CompareSmartMoneySummary | null = null
    try {
      const sm = getSmartMoneyRadar(sym, companyName, currentPxVnd)
      if (sm) {
        smartMoney = {
          overallTone: sm.overallTone,
          overallLabel: sm.overallLabel,
          fundCount: sm.funds.fundCount,
          avgFundWeightPct: sm.funds.avgWeightPct,
          brokerReports90d: sm.broker.reports90dCount,
          brokerRaised90d: sm.broker.raisedCount,
          brokerLowered90d: sm.broker.loweredCount,
          brokerAvgTargetVnd: sm.broker.avgTarget90d,
          brokerUpsidePct: sm.broker.upsidePct,
          insiderNetShares: sm.insiders.netShares,
        }
      }
    } catch {}

    // Nowcast thực địa
    let nowcast: CompareNowcastSummary | null = null
    try {
      const nc = getStockNowcast(sym)
      if (nc) {
        nowcast = {
          domainLabel: nc.domainLabel,
          verdict: nc.verdict,
          verdictLabel: nc.verdictLabel,
          headline: nc.headline,
          hubHref: nc.hubHref,
        }
      }
    } catch {}

    // Hàng hóa tác động
    let commodity: CompareCommoditySummary | null = null
    try {
      const cm = getStockCommoditiesExposure(sym)
      if (cm && cm.items.length > 0) {
        const top = cm.items[0]
        commodity = {
          overallTone: cm.overallTone,
          overallLabel: cm.overallLabel,
          count: cm.items.length,
          topName: top.nameVi,
          topPct: top.driverPct,
          topLabel: top.driverLabel,
        }
      }
    } catch {}

    // Nghiên cứu chuyên sâu AI (bảo mật VIP)
    const aiRep = aiByTicker.get(sym)
    const aiScoreRaw = aiRep ? (aiRep.currentScore ?? aiRep.score ?? null) : null
    const aiResearch: CompareAiResearchSummary | null = aiRep
      ? {
          slug: aiRep.slug,
          reportPeriod: aiRep.reportPeriod || aiRep.date || null,
          hasScore: Boolean(aiRep.hasScore || aiScoreRaw != null),
          currentScore: isVip ? aiScoreRaw : null,
          currentClassification: isVip
            ? (aiRep.currentClassification || aiRep.classification || null)
            : null,
          upside: isVip ? (aiRep.upside ?? null) : null,
        }
      : null

    const baseItem: Omit<CompareStockItem, 'radar'> = {
      ticker: sym,
      name: companyName,
      exchange: scr?.exchange || man?.e || '—',
      sector: scr?.sector || peer?.sector || man?.s || 'Khác',
      icbL2: scr?.icbL2 || man?.s2 || man?.g || 'Khác',
      isVN30: Boolean(scr?.isVN30),
      isPort: Boolean(scr?.isPort ?? man?.port),
      periodLabel: peer?.periodLabel || (period === 'annual' ? 'Năm gần nhất' : 'Quý gần nhất'),

      price: currentPxK,
      marketCap: scr?.marketCap ?? man?.cap ?? peer?.marketCap ?? null,
      pe: scr?.pe ?? man?.pe ?? peer?.pe ?? null,
      peAdjusted: isVip ? rawPeAdj : null,
      ktplRate: isVip ? rawKtpl : null,
      hasKtplInfo,
      pb: scr?.pb ?? man?.pb ?? peer?.pb ?? null,
      eps: scr?.eps ?? null,
      bvps: scr?.bvps ?? null,

      roe: peer?.roe ?? scr?.roe ?? man?.roe ?? null,
      roa: peer?.roa ?? null,
      grossMargin: peer?.grossMargin ?? null,
      netMargin: peer?.netMargin ?? null,

      revenue: peer?.revenue ?? null,
      grossProfit: peer?.grossProfit ?? null,
      netProfit: peer?.netProfit ?? null,
      revenueGrowthYoY,
      netProfitGrowthYoY,
      planProfitGrowthY: scr?.planProfitGrowthY ?? null,

      assets,
      equity,
      liabilities,
      inventory: peer?.inventory ?? null,
      receivables: peer?.receivables ?? null,
      debtToEquity,
      equityToAssets,

      div: scr?.div ?? man?.div ?? null,
      dy: scr?.dy ?? man?.dy ?? null,
      dy3yAvg: scr?.dy3yAvg ?? null,
      change1w: scr?.change1w ?? man?.w1 ?? null,
      change1m: scr?.change1m ?? null,
      change3m: scr?.change3m ?? null,
      change6m: scr?.change6m ?? null,
      changeYtd: scr?.changeYtd ?? null,
      change1y: scr?.change1y ?? null,
      change3y: scr?.change3y ?? null,
      rsi14: scr?.rsi14 ?? null,
      volume20d: scr?.volume20d ?? null,

      history: peerHistory.slice(-10).map((h) => ({
        date: h.date,
        label: h.label,
        revenue: h.revenue,
        netProfit: h.netProfit,
        roe: h.roe,
        roa: h.roa,
        grossMargin: h.grossMargin,
        netMargin: h.netMargin,
        equity: h.equity,
        assets: h.assets,
      })),

      redFlag: redFlagBySym.get(sym) ?? null,
      smartMoney,
      nowcast,
      commodity,
      aiResearch,
    }

    return {
      ...baseItem,
      radar: computeRadarScores(baseItem, isVip),
    }
  })

  // Gợi ý nhanh tối đa 6 đối thủ cùng ngành ICB L2 (xếp theo vốn hóa giảm dần)
  const selectedSet = new Set(symbols)
  const primaryIcb = stocks[0]?.icbL2 || ''
  const primarySector = stocks[0]?.sector || ''
  const suggestedPeers: CompareSearchOption[] = allManifest
    .filter((m) => {
      const sym = m.t.toUpperCase()
      if (selectedSet.has(sym)) return false
      if (primaryIcb && primaryIcb !== 'Khác' && (m.s2 || m.g) === primaryIcb) return true
      if (primarySector && primarySector !== 'Khác' && m.s === primarySector) return true
      return false
    })
    .sort((a, b) => (b.cap || 0) - (a.cap || 0))
    .slice(0, 6)
    .map((m) => ({
      t: m.t,
      n: m.n,
      e: m.e,
      s2: m.s2 || m.s || 'Khác',
    }))

  const { series: priceSeries, hasVnIndex } = buildRebasedPriceSeries(
    symbols,
    historiesBySymbol,
    vnIndexPoints,
    range
  )

  return {
    symbols,
    period,
    range,
    isVip,
    hasVnIndex,
    generatedAt: new Date().toISOString(),
    stocks,
    priceSeries,
    suggestedPeers,
  }
}
