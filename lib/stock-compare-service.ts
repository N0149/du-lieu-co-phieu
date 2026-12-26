import { createLiveJsonReader } from '@/lib/live-json-cache'
import { getAllStocks } from '@/lib/longlivestock'
import { getPeersComparisonData, type PeerMetricItem } from '@/lib/peers-service'
import { getStockPriceHistory, type DailyPricePoint } from '@/lib/stock-price-history-service'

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
  peAdjusted: number | null // P/E Thực (sau Quỹ KTPL)
  ktplRate: number | null // % Quỹ KTPL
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
}

export interface ComparePriceSeriesPoint {
  date: string // DD/MM/YYYY
  ymd: string // YYYY-MM-DD
  values: Record<string, number | null> // % change rebased to 0
  rawPrices: Record<string, number | null> // k VND
}

export interface StockComparePayload {
  symbols: string[]
  period: ComparePeriod
  range: CompareRange
  generatedAt: string
  stocks: CompareStockItem[]
  priceSeries: ComparePriceSeriesPoint[]
}

export interface CompareSearchOption {
  t: string
  n: string
  e: string
  s2: string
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
  // history in peers-service is chronological (oldest -> newest)
  const latestIdx = history.length - 1
  const prevIdx = period === 'annual' ? latestIdx - 1 : latestIdx - 4
  if (prevIdx < 0) return null
  const cur = history[latestIdx]?.[field]
  const prev = history[prevIdx]?.[field]
  if (cur == null || prev == null || !Number.isFinite(cur) || !Number.isFinite(prev)) return null
  if (prev <= 0) return null
  return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1))
}

function computeRadarScores(item: Omit<CompareStockItem, 'radar'>): CompareRadarScores {
  // 1. Valuation (lower P/E thực & P/B = higher score)
  const peUse = item.peAdjusted != null && item.peAdjusted > 0 ? item.peAdjusted : item.pe
  let peScore = 45
  if (peUse != null && peUse > 0) {
    if (peUse <= 8) peScore = 95
    else if (peUse <= 12) peScore = 82
    else if (peUse <= 16) peScore = 68
    else if (peUse <= 22) peScore = 52
    else if (peUse <= 30) peScore = 35
    else peScore = 20
  } else if (peUse != null && peUse < 0) {
    peScore = 12
  }
  let pbScore = 45
  if (item.pb != null && item.pb > 0) {
    if (item.pb <= 1.0) pbScore = 92
    else if (item.pb <= 1.6) pbScore = 78
    else if (item.pb <= 2.5) pbScore = 62
    else if (item.pb <= 4.0) pbScore = 42
    else pbScore = 22
  }
  const valuation = clamp(peScore * 0.65 + pbScore * 0.35)

  // 2. Profitability (ROE + Net Margin)
  let roeScore = 40
  if (item.roe != null) {
    if (item.roe >= 22) roeScore = 95
    else if (item.roe >= 16) roeScore = 82
    else if (item.roe >= 12) roeScore = 68
    else if (item.roe >= 7) roeScore = 50
    else if (item.roe >= 0) roeScore = 30
    else roeScore = 10
  }
  let nmScore = 45
  if (item.netMargin != null) {
    if (item.netMargin >= 20) nmScore = 92
    else if (item.netMargin >= 12) nmScore = 76
    else if (item.netMargin >= 6) nmScore = 58
    else if (item.netMargin >= 0) nmScore = 36
    else nmScore = 10
  }
  const profitability = clamp(roeScore * 0.65 + nmScore * 0.35)

  // 3. Growth (Revenue YoY + Net Profit YoY)
  const scoreGrowthVal = (g: number | null) => {
    if (g == null) return 45
    if (g >= 35) return 95
    if (g >= 20) return 82
    if (g >= 10) return 68
    if (g >= 0) return 52
    if (g >= -15) return 32
    return 15
  }
  const growth = clamp(
    scoreGrowthVal(item.revenueGrowthYoY) * 0.45 + scoreGrowthVal(item.netProfitGrowthYoY) * 0.55
  )

  // 4. Financial Health (Equity/Assets & Debt/Equity; banks naturally have higher leverage)
  const isFinancial = /ngân hàng|bảo hiểm|tài chính|chứng khoán/i.test(
    `${item.sector} ${item.icbL2}`
  )
  let health = 55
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
  let dyScore = 35
  if (dyVal != null) {
    if (dyVal >= 7) dyScore = 95
    else if (dyVal >= 5) dyScore = 82
    else if (dyVal >= 3) dyScore = 66
    else if (dyVal > 0) dyScore = 48
    else dyScore = 25
  }
  let momScore = 50
  if (item.change1y != null) {
    if (item.change1y >= 40) momScore = 92
    else if (item.change1y >= 15) momScore = 76
    else if (item.change1y >= 0) momScore = 58
    else if (item.change1y >= -15) momScore = 38
    else momScore = 20
  }
  const dividend = clamp(dyScore * 0.6 + momScore * 0.4)

  const overall = clamp(
    valuation * 0.25 + profitability * 0.25 + growth * 0.2 + health * 0.15 + dividend * 0.15
  )

  return { valuation, profitability, growth, health, dividend, overall }
}

function buildRebasedPriceSeries(
  symbols: string[],
  historiesBySymbol: Map<string, DailyPricePoint[]>,
  range: CompareRange
): ComparePriceSeriesPoint[] {
  const { days } = rangeToYearsAndDays(range)
  const cutoffMs = Date.now() - days * 86400 * 1000
  const cutoffYmd = new Date(cutoffMs).toISOString().slice(0, 10)

  // Map each symbol's points by YYYY-MM-DD (price in k VND)
  const mapBySymbol = new Map<string, Map<string, { date: string; closeK: number }>>()
  const allDates = new Set<string>()

  for (const sym of symbols) {
    const pts = historiesBySymbol.get(sym) || []
    const m = new Map<string, { date: string; closeK: number }>()
    for (const pt of pts) {
      const ymd = parseDmyToYmd(pt.date)
      if (!ymd || ymd < cutoffYmd || !Number.isFinite(pt.close) || pt.close <= 0) continue
      const closeK = pt.close > 1000 ? Number((pt.close / 1000).toFixed(2)) : Number(pt.close.toFixed(2))
      m.set(ymd, { date: pt.date, closeK })
      allDates.add(ymd)
    }
    mapBySymbol.set(sym, m)
  }

  const sortedYmds = Array.from(allDates).sort()
  if (sortedYmds.length === 0) return []

  // Forward-fill missing trading days & rebase each ticker to its first available price in range
  const basePrice = new Map<string, number>()
  const lastKnown = new Map<string, number>()
  const series: ComparePriceSeriesPoint[] = []

  for (const ymd of sortedYmds) {
    const [y, mo, d] = ymd.split('-')
    const dmy = `${d}/${mo}/${y}`
    const values: Record<string, number | null> = {}
    const rawPrices: Record<string, number | null> = {}

    for (const sym of symbols) {
      const found = mapBySymbol.get(sym)?.get(ymd)
      if (found) {
        lastKnown.set(sym, found.closeK)
        if (!basePrice.has(sym)) {
          basePrice.set(sym, found.closeK)
        }
      }
      const cur = lastKnown.get(sym) ?? null
      const base = basePrice.get(sym) ?? null
      rawPrices[sym] = cur
      if (cur != null && base != null && base > 0) {
        values[sym] = Number((((cur - base) / base) * 100).toFixed(2))
      } else {
        values[sym] = null
      }
    }

    series.push({ date: dmy, ymd, values, rawPrices })
  }

  // Downsample to max ~140 points for crisp SVG rendering and fast payload
  const maxPts = 140
  if (series.length <= maxPts) return series
  const sampled: ComparePriceSeriesPoint[] = []
  const step = (series.length - 1) / (maxPts - 1)
  for (let i = 0; i < maxPts; i++) {
    sampled.push(series[Math.round(i * step)])
  }
  return sampled
}

export async function getStockComparePayload(
  rawSymbols: string[],
  period: ComparePeriod = 'annual',
  range: CompareRange = '1y'
): Promise<StockComparePayload> {
  const symbols = Array.from(
    new Set(
      rawSymbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))
    )
  ).slice(0, 4)

  if (symbols.length === 0) {
    return {
      symbols: [],
      period,
      range,
      generatedAt: new Date().toISOString(),
      stocks: [],
      priceSeries: [],
    }
  }

  const screenerMap = getScreenerMap()
  const allManifest = getAllStocks()
  const manifestMap = new Map(allManifest.map((s) => [s.t.toUpperCase(), s]))
  const { years } = rangeToYearsAndDays(range)

  const [peersList, priceHistories] = await Promise.all([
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
  ])

  const peerBySym = new Map<string, PeerMetricItem>(
    peersList.map((p) => [p.ticker.toUpperCase(), p])
  )
  const historiesBySymbol = new Map<string, DailyPricePoint[]>(priceHistories)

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

    const baseItem: Omit<CompareStockItem, 'radar'> = {
      ticker: sym,
      name: scr?.name || peer?.name || man?.n || sym,
      exchange: scr?.exchange || man?.e || '—',
      sector: scr?.sector || peer?.sector || man?.s || 'Khác',
      icbL2: scr?.icbL2 || man?.s2 || man?.g || 'Khác',
      isVN30: Boolean(scr?.isVN30),
      isPort: Boolean(scr?.isPort ?? man?.port),
      periodLabel: peer?.periodLabel || (period === 'annual' ? 'Năm gần nhất' : 'Quý gần nhất'),

      price: scr?.price ?? man?.px ?? peer?.price ?? null,
      marketCap: scr?.marketCap ?? man?.cap ?? peer?.marketCap ?? null,
      pe: scr?.pe ?? man?.pe ?? peer?.pe ?? null,
      peAdjusted: scr?.peAdjusted ?? null,
      ktplRate: scr?.ktplRate ?? null,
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
    }

    return {
      ...baseItem,
      radar: computeRadarScores(baseItem),
    }
  })

  const priceSeries = buildRebasedPriceSeries(symbols, historiesBySymbol, range)

  return {
    symbols,
    period,
    range,
    generatedAt: new Date().toISOString(),
    stocks,
    priceSeries,
  }
}
