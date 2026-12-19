import manifestRaw from '@/data/longlive_manifest.json'
import customStocksRaw from '@/data/custom_stocks_manifest.json'
import indicesRaw from '@/data/longlive_indices.json'
import coreCardsRaw from '@/data/company_core_cards.json'
import exchangeMapRaw from '@/data/stock_exchanges.json'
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
    roe?: number | null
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

let cachedServerManifest: MarketManifestData | null = null
let cachedServerManifestMtime = 0
let lastManifestCheckAt = 0

let cachedServerIndices: MarketIndicesData | null = null
let cachedServerIndicesMtime = 0
let lastIndicesCheckAt = 0

let cachedAllStocks: StockManifestItem[] | null = null
let cachedAllStocksMtime = -1
const LIVE_FILE_CHECK_MS = 15_000

export function getManifestData(): MarketManifestData {
  if (typeof window === 'undefined') {
    const now = Date.now()
    if (!cachedServerManifest || now - lastManifestCheckAt > LIVE_FILE_CHECK_MS) {
      lastManifestCheckAt = now
      try {
        const req = typeof eval !== 'undefined' ? eval('require') : null
        const fs = req ? req('fs') : null
        const path = req ? req('path') : null
        if (fs && path) {
          const p = path.join(process.cwd(), 'data', 'longlive_manifest.json')
          if (fs.existsSync(p)) {
            const mtime = fs.statSync(p).mtimeMs
            if (!cachedServerManifest || mtime !== cachedServerManifestMtime) {
              cachedServerManifest = JSON.parse(fs.readFileSync(p, 'utf-8')) as MarketManifestData
              cachedServerManifestMtime = mtime
              cachedAllStocks = null
            }
          }
        }
      } catch {}
    }
    if (cachedServerManifest) return cachedServerManifest
  }
  return manifestRaw as unknown as MarketManifestData
}

export function getIndicesData(): MarketIndicesData {
  if (typeof window === 'undefined') {
    const now = Date.now()
    if (!cachedServerIndices || now - lastIndicesCheckAt > LIVE_FILE_CHECK_MS) {
      lastIndicesCheckAt = now
      try {
        const req = typeof eval !== 'undefined' ? eval('require') : null
        const fs = req ? req('fs') : null
        const path = req ? req('path') : null
        if (fs && path) {
          const p = path.join(process.cwd(), 'data', 'longlive_indices.json')
          if (fs.existsSync(p)) {
            const mtime = fs.statSync(p).mtimeMs
            if (!cachedServerIndices || mtime !== cachedServerIndicesMtime) {
              cachedServerIndices = JSON.parse(fs.readFileSync(p, 'utf-8')) as MarketIndicesData
              cachedServerIndicesMtime = mtime
            }
          }
        }
      } catch {}
    }
    if (cachedServerIndices) return cachedServerIndices
  }
  return indicesRaw as unknown as MarketIndicesData
}

export function getAllStocks(): StockManifestItem[] {
  const data = getManifestData()
  if (cachedAllStocks && cachedAllStocksMtime === cachedServerManifestMtime) {
    return cachedAllStocks
  }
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
  cachedAllStocksMtime = cachedServerManifestMtime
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
 * Note: `fetchStockDetailData` (server-only, uses `stock-price-history-service` / `node:fs`)
 * lives in `lib/longlivestock-server.ts` so client components can safely import `lib/longlivestock.ts`
 * without pulling `node:fs` into browser bundles.
 */
