import manifestRaw from '@/data/longlive_manifest.json'
import customStocksRaw from '@/data/custom_stocks_manifest.json'
import indicesRaw from '@/data/longlive_indices.json'
import coreCardsRaw from '@/data/company_core_cards.json'
import exchangeMapRaw from '@/data/stock_exchanges.json'
import { getLiveStockQuote } from './live-quote-service'
import { getStockCandles } from './stock-price-history-service'
import { removeVietnameseAccents } from './stock-utils'

export { removeVietnameseAccents }

const exchangeMap = exchangeMapRaw as Record<string, string>

export type StockManifestItem = {
  t: string // Ticker (e.g. "HPG")
  n: string // Company Name
  s: string // Detailed sector (e.g. "Thép")
  e: string // Exchange (e.g. "HOSE", "HNX", "UPCOM")
  et: 'bank' | 'insurance' | 'stock' | 'nonbank' // Entity Type
  px: number | null // Price in k VND (e.g. 22.1 = 22,100 VND)
  cap: number | null // Market cap in billion VND (e.g. 186590)
  pe: number | null // P/E
  pb: number | null // P/B
  roe: number | null // ROE %
  port: boolean // Port indicator (cảng biển)
  g: string // ICB Level 1 Group (e.g. "Nguyên vật liệu", "Tài chính")
  s2: string // ICB Level 2 Sector (e.g. "Tài nguyên Cơ bản", "Ngân hàng")
  w1: number | null // 1-week change %
  d: string // Date YYYY-MM-DD
  div: number | null // Dividend cash VND
  dvy?: number | null // Dividend year
  dy: number | null // Dividend Yield %
  spark?: number[] // 12-point sparkline
  st?: 'active' | 'suspended' | 'delisted' | 'inactive' // Status
}

export type MarketIndexItem = {
  id: string
  label: string
  price: number
  chg: number
  d: string
  unit: string
  stale?: boolean
}

export type MarketIndicesData = {
  updated: string
  items: MarketIndexItem[]
}

export type MarketManifestData = {
  count: number
  asof: string
  breadth: {
    up: number
    down: number
    flat: number
  }
  groups: {
    g: string
    chg: number
    n: number
  }[]
  items: StockManifestItem[]
}

export type StockFinancialYear = {
  year: number
  revenue: number | null
  profit: number | null
  assets: number | null
  equity: number | null
  liabilities: number | null
  eps: number | null
  bvps: number | null
  roe: number | null
  roa: number | null
  gross_margin: number | null
  net_margin: number | null
  current_ratio: number | null
  debt_to_equity: number | null
  revenue_growth: number | null
  npat_growth: number | null
  z_score?: number | null
  dividend?: number | null
  src?: string
}

export type CoreSegmentItem = {
  segment: string
  description: string
  role: string
  tag: string
}

export type CoreBentoCard = {
  title: string
  items: string[]
}

export type CoreCardData = {
  monogram?: string
  logoUrl?: string | null
  companyName?: string | null
  subtitle?: string | null
  mainMarketTag?: string | null
  segments?: CoreSegmentItem[]
  bentoCards?: CoreBentoCard[]
  citation?: string | null
  snippet?: string | null
  pills?: string[]
}

export type PriceWeeklyItem = {
  d: string // Date YYYY-MM-DD
  c: number // Close price (k VND)
  v: number // Volume
}

export type PortThroughputItem = {
  year: number
  dwt?: number | null
  vessels?: number | null
}

export type StockDetailData = {
  ticker: string
  company: {
    name: string
    exchange: string
    sector: string
    entity_type: string
    status: string
    status_note: string | null
    status_date: string | null
    business_lines?: string[]
    icb_code?: string
    icb_l1?: string
    icb_l2?: string
  }
  profile: string
  market: {
    price: number | null
    market_cap_ty: number | null
    shares_m: number | null
    foreign_pct: number | null
    state_pct: number | null
    high_1y: number | null
    low_1y: number | null
  }
  valuation: {
    eps: number | null
    bvps: number | null
    pe: number | null
    pb: number | null
    dividend: number | null
  }
  financials: StockFinancialYear[]
  shareholders?: {
    name: string
    shares: number
    pct: number
  }[]
  price_weekly?: PriceWeeklyItem[]
  throughput?: PortThroughputItem[]
  is_port?: boolean
  coreCard?: CoreCardData | null
}

export function getManifestData(): MarketManifestData {
  return manifestRaw as unknown as MarketManifestData
}

export function getIndicesData(): MarketIndicesData {
  return indicesRaw as unknown as MarketIndicesData
}

let cachedAllStocks: StockManifestItem[] | null = null

export function getAllStocks(): StockManifestItem[] {
  if (cachedAllStocks) return cachedAllStocks
  const data = getManifestData()
  const items = data.items || []
  
  // Tự động gộp các mã cổ phiếu bổ sung từ custom_stocks_manifest (không bao giờ bị ghi đè bởi GitHub Action sync)
  const existingSet = new Set(items.map((s) => s.t.toUpperCase()))
  const customItems = ((customStocksRaw as unknown as StockManifestItem[]) || []).filter(
    (cs) => !existingSet.has(cs.t.toUpperCase())
  )

  const combined = [...items, ...customItems]
  cachedAllStocks = combined.map((s) => ({
    ...s,
    e: s.e || exchangeMap[s.t] || 'UPCOM',
  }))
  return cachedAllStocks
}

let ruatichsanStocksMapCache: Record<string, { symbol: string; name: string; shortName?: string; exchange?: string }> | null = null

function getRuatichsanStocksMap(): Record<string, { symbol: string; name: string; shortName?: string; exchange?: string }> | null {
  if (typeof window !== 'undefined') return null
  if (!ruatichsanStocksMapCache) {
    try {
      const req = typeof eval !== 'undefined' ? eval('require') : null
      const fs = req ? req('fs') : null
      const path = req ? req('path') : null
      const p = path.join(process.cwd(), 'data', 'ruatichsan_stocks_map.json')
      if (fs.existsSync(p)) {
        ruatichsanStocksMapCache = JSON.parse(fs.readFileSync(p, 'utf-8'))
      }
    } catch {}
  }
  return ruatichsanStocksMapCache
}

export function getStockByTicker(ticker: string): StockManifestItem | undefined {
  const tNorm = ticker.toUpperCase().trim()
  const found = getAllStocks().find((s) => s.t.toUpperCase() === tNorm)
  if (found) return found

  // Dự phòng: Tìm từ danh mục toàn bộ cổ phiếu TTCK Việt Nam (Ruatichsan fallback - chỉ chạy trên server)
  const ruaMap = getRuatichsanStocksMap()
  const ruaItem = ruaMap ? ruaMap[tNorm] : null
  if (ruaItem) {
    const fallbackItem: StockManifestItem = {
      t: ruaItem.symbol || tNorm,
      n: ruaItem.name || ruaItem.shortName || tNorm,
      s: 'Đang cập nhật ngành',
      e: ruaItem.exchange || exchangeMap[tNorm] || 'UPCOM',
      et: 'nonbank',
      px: null,
      cap: null,
      pe: null,
      pb: null,
      roe: null,
      port: false,
      g: 'Khác',
      s2: 'Khác',
      w1: null,
      d: new Date().toISOString().split('T')[0],
      div: null,
      dy: null,
    }
    return fallbackItem
  }

  return undefined
}

/**
 * Lấy Mảng kinh doanh cốt lõi (Core Card) trích từ BCTN trực tiếp từ file nội bộ (0ms latency, 100% offline)
 */
export function getLocalCoreCard(ticker: string): CoreCardData | null {
  const tNorm = ticker.toUpperCase().trim()
  const map = coreCardsRaw as Record<string, CoreCardData | null>
  return map[tNorm] || null
}

/**
 * Phân tích bóc tách khối core-card từ HTML trang stock của longlivestock
 */
export function parseCoreCardFromHtml(html: string, ticker: string): CoreCardData | null {
  if (!html || !html.includes('core-card')) return null

  try {
    const monoMatch = html.match(/<div class="core-mono"[^>]*>(.*?)<\/div>/)
    const logoMatch = html.match(/<img class="core-logo"[^>]*src="([^"]+)"[^>]*>/)
    const idMatch = html.match(/<div class="core-id">\s*<b>(.*?)<\/b>\s*<span>(.*?)<\/span>/)
    const tagMatch = html.match(/<div class="core-tag">(.*?)<\/div>/)
    const citeMatch = html.match(/<div class="core-cite">([\s\S]*?)<\/div>/)
    const snippetMatch = html.match(/<p class="core-snippet">([\s\S]*?)<\/p>/)

    const rows: CoreSegmentItem[] = []
    const tbodyMatch = html.match(/<table class="core-table">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)
    if (tbodyMatch) {
      const rowMatches = tbodyMatch[1].matchAll(
        /<tr>\s*<td class="core-seg">\s*<b>(.*?)<\/b>\s*<small>([\s\S]*?)<\/small>\s*<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>\s*<span class="core-pill">(.*?)<\/span>\s*<\/td>\s*<\/tr>/g
      )
      for (const m of rowMatches) {
        rows.push({
          segment: m[1].trim(),
          description: m[2].trim(),
          role: m[3].trim(),
          tag: m[4].trim(),
        })
      }
    }

    const miniMatches = Array.from(
      html.matchAll(/<div class="core-mini">\s*<h4>(.*?)<\/h4>\s*<ul>([\s\S]*?)<\/ul>\s*<\/div>/g)
    )
    const bentoCards: CoreBentoCard[] = miniMatches.map((m) => {
      const title = m[1].trim()
      const items = Array.from(m[2].matchAll(/<li>([\s\S]*?)<\/li>/g)).map((li) => li[1].trim())
      return { title, items }
    })

    const pillsMatch = html.match(/<div class="core-bl">([\s\S]*?)<\/div>/)
    let pills: string[] = []
    if (pillsMatch) {
      pills = Array.from(pillsMatch[1].matchAll(/<span class="core-pill">(.*?)<\/span>/g)).map((m) =>
        m[1].trim()
      )
    }

    return {
      monogram: monoMatch ? monoMatch[1] : ticker ? ticker[0] : '',
      logoUrl: logoMatch ? logoMatch[1] : null,
      companyName: idMatch ? idMatch[1] : null,
      subtitle: idMatch ? idMatch[2] : null,
      mainMarketTag: tagMatch ? tagMatch[1] : null,
      segments: rows,
      bentoCards: bentoCards,
      citation: citeMatch ? citeMatch[1] : null,
      snippet: snippetMatch ? snippetMatch[1] : null,
      pills: pills,
    }
  } catch (err) {
    console.error(`Error parsing coreCard for ${ticker}:`, err)
    return null
  }
}

/**
 * Tải toàn bộ dữ liệu chi tiết cổ phiếu gồm tài chính, giá tuần, sản lượng cảng và mảng kinh doanh cốt lõi
 * 100% Local-First / Zero-Latency: Đọc trực tiếp từ kho dữ liệu nội bộ sẵn có.
 */
export async function fetchStockDetailData(
  tickerUpper: string,
  initialWeeklyPrices: PriceWeeklyItem[] = []
): Promise<StockDetailData | null> {
  const ticker = tickerUpper.toUpperCase().trim()
  const manifestItem = getStockByTicker(ticker)

  if (!manifestItem) {
    return null
  }

  // 1. Đọc Mảng kinh doanh cốt lõi trực tiếp từ file JSON nội bộ (0ms, 100% offline)
  const coreCardData: CoreCardData | null = getLocalCoreCard(ticker)

  // 2. Lấy giá mới nhất từ nguồn live (24hMoney, timeout 800ms),
  // nếu chưa có thì fallback sang nến đóng cửa mới nhất (cùng nguồn với Tab Tổng quan)
  const liveQuote = await getLiveStockQuote(ticker)
  let resolvedPriceK: number | null = liveQuote?.priceK ?? null

  if (resolvedPriceK == null) {
    try {
      const candles = await getStockCandles(ticker, 1)
      if (candles && candles.length > 0) {
        const lastCandle = candles[candles.length - 1]
        if (lastCandle?.close > 0) {
          resolvedPriceK = lastCandle.close
        }
      }
    } catch {
      // Bỏ qua lỗi mạng, dùng fallback manifestItem.px bên dưới
    }
  }

  const finalPriceK = resolvedPriceK ?? manifestItem.px ?? null
  const priceRatio =
    finalPriceK != null && manifestItem.px != null && manifestItem.px > 0
      ? finalPriceK / manifestItem.px
      : null
  const adjustedCap =
    manifestItem.cap != null && priceRatio != null
      ? Math.round(manifestItem.cap * priceRatio)
      : (manifestItem.cap ?? null)
  const adjustedPe =
    manifestItem.pe != null && priceRatio != null
      ? Math.round(manifestItem.pe * priceRatio * 10) / 10
      : (manifestItem.pe ?? null)
  const adjustedPb =
    manifestItem.pb != null && priceRatio != null
      ? Math.round(manifestItem.pb * priceRatio * 100) / 100
      : (manifestItem.pb ?? null)

  // 3. Chuỗi giá tuần
  const weeklyPrices = [...initialWeeklyPrices]

  // Cập nhật chuỗi price_weekly với giá phiên hôm nay nếu có
  if (liveQuote && weeklyPrices.length > 0) {
    const parts = liveQuote.tradingDate?.split('/') // DD/MM/YYYY
    const todayIso = parts && parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : null
    if (todayIso) {
      const last = weeklyPrices[weeklyPrices.length - 1]
      if (last.d < todayIso) {
        weeklyPrices.push({
          d: todayIso,
          c: liveQuote.priceK,
          v: liveQuote.volume ?? last.v,
        })
      } else if (last.d === todayIso) {
        last.c = liveQuote.priceK
        if (liveQuote.volume) last.v = liveQuote.volume
      }
    }
  }

  // Tạo kết quả tổng hợp 100% từ dữ liệu nội bộ
  const result: StockDetailData = {
    ticker: manifestItem.t || ticker,
    company: {
      name: manifestItem.n || ticker,
      exchange: manifestItem.e || '',
      sector: manifestItem.s || '',
      entity_type: manifestItem.et || 'nonbank',
      status: manifestItem.st || 'active',
      status_note: null,
      status_date: null,
      business_lines: [],
      icb_l1: manifestItem.g,
      icb_l2: manifestItem.s2,
    },
    profile: `${manifestItem.n || ticker} là doanh nghiệp niêm yết thuộc ngành ${manifestItem.s || ''}.`,
    market: {
      price: finalPriceK,
      market_cap_ty: adjustedCap,
      shares_m: null,
      foreign_pct: null,
      state_pct: null,
      high_1y: null,
      low_1y: null,
    },
    valuation: {
      eps: null,
      bvps: null,
      pe: adjustedPe,
      pb: adjustedPb,
      dividend: manifestItem.div ?? null,
    },
    financials: [],
    shareholders: [],
    price_weekly: weeklyPrices,
    throughput: [],
    is_port: manifestItem.port ?? false,
    coreCard: coreCardData,
  }

  return result
}
