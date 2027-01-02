import path from 'node:path'
import manifestRaw from '@/data/longlive_manifest.json'
import type { CorporateDisclosure } from '@/lib/disclosures'
import { getDisclosuresBySymbol, fetchLiveDisclosuresForSymbol } from '@/lib/disclosures'
import { getCachedNews, type RawNewsItem } from '@/lib/rss-news-service'
import { readLiveJsonFile } from '@/lib/live-json-cache'

export type ArticleTickerTag = {
  ticker: string
  name?: string
  price: number | null // Giá nghìn VNĐ
  changePercent: number | null // % biến động (vd: -0.56, 1.84)
}

export type CompanyArticleItem = {
  id: string
  type: 'disclosure' | 'news' // 'disclosure' = Công bố thông tin, 'news' = Báo chí
  title: string
  link: string // Đường link file PDF hoặc trang tin
  publishedAt: string // Ngày đăng (ISO hoặc YYYY-MM-DD HH:mm:ss)
  formattedTime: string // Hiển thị tiếng Việt: "4/9 lúc 17:43", "24/8 lúc 13:48"
  source: string // "CafeF_Sở", "Sở GDCK", "Vietstock", "VnEconomy", v.v.
  categoryLabel: string // "Nghị quyết HĐQT", "Cổ tức & Quyền", "BCTC & Soát xét", "Báo chí", v.v.
  imageUrl?: string // Ảnh thumbnail bài viết hoặc logo doanh nghiệp
  isImportant?: boolean // Cờ tin nhạy cảm giá ⚡
  tickers: ArticleTickerTag[] // Danh sách mã CK gắn kèm với thị giá & % biến động
  summary?: string // Tóm tắt ngắn nếu có
  resolveId?: string // ID nguồn (Vietcap IQ) để tải link gốc lười (on-click) nếu chưa resolve
  engagement?: {
    likes?: number
    comments?: number
  }
}

export type StockArticlesPayload = {
  ticker: string
  companyName: string
  total: number
  disclosureCount: number
  newsCount: number
  items: CompanyArticleItem[]
}

// Bảng tra cứu thông tin giá, sàn và tên cổ phiếu từ manifest
let stockPriceMap: Map<string, { name: string; px: number | null; w1: number | null; exchange: string }> | null = null

function getStockPriceMap() {
  if (!stockPriceMap) {
    stockPriceMap = new Map()
    const items = (manifestRaw as any)?.items || []
    for (const it of items) {
      if (it.t) {
        stockPriceMap.set(it.t.toUpperCase(), {
          name: it.n || it.t,
          px: it.px ?? null,
          w1: it.w1 ?? null,
          exchange: (it.e || 'HOSE').toUpperCase(),
        })
      }
    }
  }
  return stockPriceMap
}

function getTickerTag(tickerCode: string): ArticleTickerTag {
  const code = tickerCode.toUpperCase().trim()
  const map = getStockPriceMap()
  const info = map.get(code)
  return {
    ticker: code,
    name: info?.name,
    price: info?.px ?? null,
    changePercent: info?.w1 ?? null,
  }
}

function getCurrentVnYear(): number {
  try {
    const y = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
    }).format(new Date())
    return parseInt(y, 10) || new Date().getFullYear()
  } catch {
    return new Date().getFullYear()
  }
}

function toTimestampMs(isoDate: string): number {
  if (!isoDate) return 0
  const trimmed = isoDate.trim()
  // Chuỗi giờ VN dạng YYYY-MM-DD HH:mm:ss hoặc YYYY-MM-DDTHH:mm:ss (chưa có Z / offset)
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const t = Date.parse(trimmed.replace(' ', 'T') + '+07:00')
    return Number.isNaN(t) ? 0 : t
  }
  const t = Date.parse(trimmed.includes(' ') ? trimmed.replace(' ', 'T') : trimmed)
  return Number.isNaN(t) ? 0 : t
}

/**
 * Định dạng thời gian chuẩn tiếng Việt:
 * - Cùng năm hiện tại: "31/12 · 19:36"
 * - Khác năm hiện tại: "24/08/2025 · 13:48" (tránh nhầm bài năm cũ thành năm nay)
 */
export function formatArticleTime(isoDate: string): string {
  if (!isoDate) return ''
  try {
    const trimmed = isoDate.trim()
    const currentYear = getCurrentVnYear()

    // Nếu là chuỗi giờ địa phương VN không có timezone, đọc trực tiếp để không lệch giờ trên server UTC
    const naiveMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/)
    if (naiveMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
      const yr = parseInt(naiveMatch[1], 10)
      const datePart =
        yr !== currentYear
          ? `${naiveMatch[3]}/${naiveMatch[2]}/${naiveMatch[1]}`
          : `${naiveMatch[3]}/${naiveMatch[2]}`
      return naiveMatch[4] === '00' && naiveMatch[5] === '00'
        ? datePart
        : `${datePart} · ${naiveMatch[4]}:${naiveMatch[5]}`
    }

    const d = new Date(trimmed.includes(' ') ? trimmed.replace(' ', 'T') : trimmed)
    if (isNaN(d.getTime())) {
      const m = trimmed.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s+(\d{1,2}):(\d{1,2})/)
      if (m) {
        const dd = m[1].padStart(2, '0')
        const mm = m[2].padStart(2, '0')
        const yr = m[3] ? parseInt(m[3], 10) : currentYear
        const datePart = yr !== currentYear ? `${dd}/${mm}/${yr}` : `${dd}/${mm}`
        return `${datePart} · ${m[4].padStart(2, '0')}:${m[5].padStart(2, '0')}`
      }
      return isoDate
    }

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d)
    const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
    const yr = parseInt(get('year'), 10)
    const datePart =
      yr && yr !== currentYear
        ? `${get('day')}/${get('month')}/${yr}`
        : `${get('day')}/${get('month')}`
    return `${datePart} · ${get('hour')}:${get('minute')}`
  } catch {
    return isoDate
  }
}

// Tập các mã 3 chữ cái trùng từ tiếng Anh / viết tắt tài chính phổ biến -> cần ngữ cảnh mã CK rõ ràng mới khớp
const AMBIGUOUS_TICKERS = new Set([
  'USD', 'VND', 'GDP', 'CPI', 'FDI', 'CEO', 'CFO', 'COO', 'CTO', 'BOD', 'AGM', 'IPO', 'ETF',
  'TOP', 'ONE', 'NET', 'BIG', 'VIP', 'APP', 'COM', 'FIT', 'BCT', 'GAS', 'OIL', 'AIR', 'ART',
  'NEW', 'NOW', 'MAX', 'MIN', 'PRO', 'HOT', 'WIN', 'SUN', 'SKY', 'SEA', 'CAR', 'HUB', 'LAB',
  'LAW', 'TAX', 'PAY', 'BUY', 'FOX', 'MAN', 'RED', 'YES', 'ALL', 'ADD', 'FOR', 'THE', 'ARE',
  'NOT', 'CAN', 'GET', 'HAS', 'MAY', 'OUT', 'OWN', 'SEE', 'TWO', 'USE', 'WAY', 'BIT', 'BOT',
  'DOC', 'KEY', 'LOG', 'MAP', 'PEN', 'PIN', 'PIT', 'POS', 'PUB', 'RUN', 'SET', 'SUB', 'TAB',
  'TAG', 'TIN', 'TIP', 'TON', 'VAN', 'VAT', 'WEB', 'ZIP', 'ABS', 'BTT', 'VTV', 'Q1', 'Q2', 'Q3', 'Q4',
])

// Các từ viết tắt vĩ mô/chức danh tuyệt đối không gắn làm tag mã phụ từ tiêu đề báo
const NON_TICKER_ACRONYMS = new Set([
  'USD', 'VND', 'EUR', 'JPY', 'CNY', 'GDP', 'CPI', 'PMI', 'FDI', 'ODA', 'FED', 'IMF', 'WTO',
  'CEO', 'CFO', 'COO', 'CTO', 'BOD', 'AGM', 'IPO', 'ETF', 'BCT', 'UBC', 'VSD', 'HNX', 'HSX', 'SSC',
])

/**
 * Trích xuất các mã cổ phiếu xuất hiện trong tiêu đề/nội dung (chống gắn nhầm USD, CEO, TOP, NET...)
 */
function extractMentionedTickers(text: string, primaryTicker: string): ArticleTickerTag[] {
  if (!text) return [getTickerTag(primaryTicker)]
  const result: ArticleTickerTag[] = []
  const seen = new Set<string>()

  // Luôn cho primaryTicker lên đầu
  const normPrimary = primaryTicker.toUpperCase().trim()
  result.push(getTickerTag(normPrimary))
  seen.add(normPrimary)

  const map = getStockPriceMap()

  // Tìm các mã viết hoa 3-4 chữ cái trong ngoặc (case-sensitive)
  const bracketMatches = text.matchAll(/[\(\[\{]([A-Z0-9]{3,4})[\)\]\}]/g)
  for (const m of bracketMatches) {
    const t = m[1]
    if (!seen.has(t) && !NON_TICKER_ACRONYMS.has(t) && map.has(t)) {
      result.push(getTickerTag(t))
      seen.add(t)
    }
  }

  // Tìm các mã đứng trước dấu : (ví dụ: LHG: ..., DIG: ...)
  const prefixMatches = text.matchAll(/(?:^|\s)([A-Z0-9]{3,4})\s*:/g)
  for (const m of prefixMatches) {
    const t = m[1]
    if (!seen.has(t) && !NON_TICKER_ACRONYMS.has(t) && map.has(t)) {
      result.push(getTickerTag(t))
      seen.add(t)
    }
  }

  // Khớp tối đa 4 mã phụ nếu có trong văn bản (bỏ qua toàn bộ AMBIGUOUS_TICKERS)
  if (result.length < 3) {
    const tokens = text.match(/\b[A-Z0-9]{3}\b/g) || []
    for (const tok of tokens) {
      if (!seen.has(tok) && !AMBIGUOUS_TICKERS.has(tok) && map.has(tok)) {
        result.push(getTickerTag(tok))
        seen.add(tok)
        if (result.length >= 4) break
      }
    }
  }

  return result
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Kiểm tra bài báo RSS/snapshot có thực sự nói về mã `sym` không (diệt false-positive cho CEO, ONE, NET, TOP, GAS, COM, USD...)
 */
function matchesNewsItemForSymbol(
  item: RawNewsItem,
  sym: string,
  companyName: string
): boolean {
  const title = item.title || ''
  const summary = item.summary || ''
  const itemTicker = (item.ticker || '').toUpperCase().trim()
  const itemTickers = (item.tickers || []).map((t) =>
    (typeof t === 'string' ? t : (t as any)?.ticker || (t as any)?.symbol || '').toUpperCase().trim()
  )

  if (itemTicker === sym || itemTickers.includes(sym)) return true

  const esc = escapeRegExp(sym)
  // Làm sạch tên công ty (bỏ tiền tố CTCP / Công ty Cổ phần / Tổng Công ty...) để so khớp tên thương hiệu thực sự
  const brandName = (companyName || '')
    .replace(/^(tổng\s+công\s+ty|công\s+ty\s+cổ\s+phần|công\s+ty\s+tnhh|ctcp|ngân\s+hàng\s+tmcp|ngân\s+hàng\s+thương\s+mại\s+cổ\s+phần|tập\s+đoàn)\s+/i, '')
    .trim()
    .toLowerCase()

  if (AMBIGUOUS_TICKERS.has(sym)) {
    // Với mã trùng từ phổ thông (CEO, ONE, NET, TOP, GAS, COM, USD...): chỉ nhận khi có ngữ cảnh mã CK rõ ràng (case-sensitive)
    const strictContextRe = new RegExp(
      `[\\(\\[\\{]${esc}[\\)\\]\\}]|^${esc}\\s*[:\\-–]|(?:cổ\\s+phiếu|mã\\s+(?:ck|cp)?|ctcp|tập\\s+đoàn)\\s+${esc}\\b`
    )
    if (strictContextRe.test(title)) return true
    if (brandName.length >= 6 && title.toLowerCase().includes(brandName)) return true
    return false
  }

  // Mã bình thường (HPG, FPT, VCB, MWG...): khớp case-sensitive theo ranh giới từ trên tiêu đề
  const exactTickerRe = new RegExp(`(?<![A-Z0-9])${esc}(?![A-Z0-9])`)
  if (exactTickerRe.test(title)) return true
  if (brandName.length >= 6 && (title.toLowerCase().includes(brandName) || summary.toLowerCase().includes(brandName))) {
    return true
  }
  return false
}

/**
 * Kiểm tra xem một URL có phải là link bài viết hoặc văn bản công bố thông tin thực sự hay không.
 * Loại bỏ:
 * 1. File ảnh / logo / thumbnail (.png, .jpg, .svg, ...)
 * 2. Link hồ sơ tổng quan công ty chung chung của CafeF (không phải bài viết / sự kiện cụ thể),
 *    ví dụ: https://s.cafef.vn/hose/MWG-cong-ty-co-phan-dau-tu-the-gioi-di-dong.chn
 *           https://cafef.vn/du-lieu/upcom/aic-tong-cong-ty-co-phan-bao-hiem-hang-khong.chn
 * 3. Link không hợp lệ hoặc không bắt đầu bằng http:// hoặc https://
 */
export function isRealArticleLink(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false
  const clean = url.trim()
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) return false

  // Loại bỏ file ảnh
  if (/\.(png|jpe?g|webp|gif|svg|ico)(\?.*)?$/i.test(clean)) return false

  // Loại bỏ link trang hồ sơ công ty chung chung của CafeF (chỉ có /hose/, /hnx/, /upcom/ + tên cty)
  if (
    /s\.cafef\.vn\/(upcom|hose|hnx)\/[A-Z0-9]+-[^/]+\.chn/i.test(clean) ||
    /cafef\.vn\/du-lieu\/(upcom|hose|hnx)\/[a-z0-9]+-[^/]+\.chn/i.test(clean)
  ) {
    return false
  }

  // Loại bỏ link trang dữ liệu rỗng hoặc không có ID sự kiện
  if (/cafef\.vn\/du-lieu\/(upcom|hose|hnx)\/?$/i.test(clean)) return false

  return true
}

export function cleanArticleLink(url?: string | null): string {
  if (!url || !isRealArticleLink(url)) return ''
  return url.trim()
}

function normalizeKey(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/([a-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const ARTICLES_TTL_MS = 5 * 60 * 1000 // 5 phút cache RAM theo mã cổ phiếu
const MAX_ARTICLES_CACHE_ENTRIES = 200
const MAX_DETAIL_CACHE_ENTRIES = 500
const MAX_PRE_RESOLVE_DETAILS = 6

type VietcapListItem = {
  id: string
  newsId?: number
  newsTitle?: string
  title?: string
  newsImageUrl?: string
  newsSmallImageUrl?: string
  newsSource?: string | null
  newsSourceLink?: string | null
  newsShortContent?: string | null
  publicDate?: string
  publishedDate?: string
}

type VietcapDetailResolved = {
  link: string
  source: string
  summary?: string
}

const globalForArticles = globalThis as unknown as {
  __stockArticlesCache?: Map<string, { payload: StockArticlesPayload; timestamp: number }>
  __stockArticlesInFlight?: Map<string, Promise<StockArticlesPayload>>
  __vietcapDetailCache?: Map<string, VietcapDetailResolved>
}
if (!globalForArticles.__stockArticlesCache) {
  globalForArticles.__stockArticlesCache = new Map()
}
if (!globalForArticles.__stockArticlesInFlight) {
  globalForArticles.__stockArticlesInFlight = new Map()
}
if (!globalForArticles.__vietcapDetailCache) {
  globalForArticles.__vietcapDetailCache = new Map()
}

const EXCHANGE_SOURCE_CODES = new Set(['HOSE', 'HNX', 'UPCOM', 'VSD', 'VSDC', 'SSC', 'UBCKNN'])

function mapVietcapSourceName(rawSource?: string | null, exchange = 'HOSE'): string {
  const s = (rawSource || '').trim()
  if (!s) return ''
  const upper = s.toUpperCase()
  if (upper === 'HOSE' || upper === 'HSX') return 'Sở GDCK HOSE'
  if (upper === 'HNX') return 'Sở GDCK HNX'
  if (upper === 'UPCOM') return 'Sở GDCK UPCoM'
  if (upper === 'VSD' || upper === 'VSDC') return 'VSDC'
  if (upper === 'SSC' || upper === 'UBCKNN') return 'UBCKNN'
  if (upper === 'DTCK') return 'Tin Nhanh CK'
  if (upper === 'NDH') return 'Người Đồng Hành'
  if (upper === 'DAUTU' || upper === 'BAODAUTU') return 'Báo Đầu Tư'
  if (upper === 'CAFEF') return 'CafeF'
  if (upper === 'VIETSTOCK') return 'Vietstock'
  if (upper === 'VNECONOMY') return 'VnEconomy'
  if (upper === 'VIETNAMBIZ') return 'VietnamBiz'
  if (upper === 'VIETNAMFINANCE') return 'VietnamFinance'
  if (upper === 'STOCKBIZ') return 'Stockbiz'
  if (upper === 'FIINGROUP' || upper === 'VIETCAP') return `Sở GDCK ${exchange || 'HOSE'}`
  return s
}

function isLikelyDisclosure(title: string, sym: string, sourceCode?: string | null): boolean {
  const srcUpper = (sourceCode || '').trim().toUpperCase()
  if (srcUpper && EXCHANGE_SOURCE_CODES.has(srcUpper)) return true
  if (srcUpper && !['FIINGROUP', 'VIETCAP'].includes(srcUpper)) return false

  const trimmed = (title || '').trim()
  const prefixRe = new RegExp(`^${sym}\\s*[:\\-–]`, 'i')
  if (prefixRe.test(trimmed)) return true

  const lower = trimmed.toLowerCase()
  return (
    lower.includes('cbtt') ||
    lower.includes('công bố thông tin') ||
    lower.includes('nghị quyết hđqt') ||
    lower.includes('quyết định hđqt') ||
    lower.includes('nghị quyết đhđcđ') ||
    lower.includes('biên bản họp') ||
    lower.includes('báo cáo tình hình quản trị') ||
    lower.includes('báo cáo tài chính') ||
    lower.includes('giấy chứng nhận đăng ký') ||
    lower.includes('ngày đkcc') ||
    lower.includes('đăng ký cuối cùng')
  )
}

function classifyCategoryLabel(title: string, isDisc: boolean): { label: string; isImportant: boolean } {
  const t = (title || '').toLowerCase()
  if (
    t.includes('cảnh báo') ||
    t.includes('kiểm soát') ||
    t.includes('hạn chế giao dịch') ||
    t.includes('đình chỉ giao dịch') ||
    t.includes('hủy niêm yết')
  ) {
    return { label: 'Cảnh báo & Kiểm soát', isImportant: true }
  }
  if (t.includes('giải trình') || t.includes('chênh lệch') || t.includes('biến động kqkd')) {
    return { label: 'Giải trình KQKD', isImportant: true }
  }
  if (t.includes('soát xét') || t.includes('kiểm toán') || t.includes('báo cáo tài chính') || t.includes('bctc')) {
    return { label: isDisc ? 'BCTC & Soát xét' : 'Phân tích KQKD', isImportant: true }
  }
  if (t.includes('cổ tức') || t.includes('đkcc') || t.includes('chốt ngày') || t.includes('chi trả')) {
    return { label: 'Cổ tức & Quyền', isImportant: true }
  }
  if (t.includes('đhđcđ') || t.includes('đhcđ') || t.includes('đại hội đồng cổ đông')) {
    return { label: 'ĐHĐCĐ', isImportant: t.includes('bất thường') }
  }
  if (t.includes('hđqt') || t.includes('bổ nhiệm') || t.includes('miễn nhiệm')) {
    return { label: isDisc ? 'Nghị quyết HĐQT' : 'Doanh nghiệp', isImportant: false }
  }
  if (t.includes('giao dịch') || t.includes('cổ đông lớn') || t.includes('nội bộ')) {
    return { label: 'Giao dịch nội bộ', isImportant: false }
  }
  return { label: isDisc ? 'Công bố thông tin' : 'Báo chí', isImportant: false }
}

function upsertDisclosureIntoMap(
  articlesMap: Map<string, CompanyArticleItem>,
  d: CorporateDisclosure,
  sym: string
) {
  const titleClean = (d.title || '').trim()
  const key = normalizeKey(titleClean)
  if (!key) return

  const tags = extractMentionedTickers(titleClean, sym)
  const formattedTime = formatArticleTime(d.published_at)
  const isImg = /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(d.file_url || '')
  const realLink = cleanArticleLink(d.file_url)
  const docImageUrl = isImg ? d.file_url : undefined

  const prefixRe = new RegExp(`^${sym}\\s*[:\\-–]`, 'i')
  const isCafefPress =
    d.source === 'CafeF_Sở' &&
    Boolean(realLink) &&
    !realLink.includes('/du-lieu/') &&
    !/\.pdf(\?.*)?$/i.test(realLink) &&
    !prefixRe.test(titleClean)

  const itemType: 'disclosure' | 'news' = isCafefPress ? 'news' : 'disclosure'
  const itemSource = isCafefPress
    ? 'CafeF'
    : d.source === 'CafeF_Sở'
    ? `Sở GDCK ${d.exchange || 'HOSE'}`
    : d.source === 'Vietcap_FiinGroup'
    ? `Sở GDCK ${d.exchange || 'HOSE'}`
    : d.source || 'Công bố thông tin'
  const itemCategory = isCafefPress ? 'Báo chí' : d.doc_type_label || 'Công bố thông tin'

  const existing = articlesMap.get(key)
  if (existing) {
    if (realLink && !cleanArticleLink(existing.link)) {
      existing.link = realLink
    }
    if (!existing.imageUrl && docImageUrl) {
      existing.imageUrl = docImageUrl
    }
    if (d.source === 'CafeF_Sở' && !isCafefPress) {
      existing.source = `Sở GDCK ${d.exchange || 'HOSE'}`
    }
    return
  }

  articlesMap.set(key, {
    id: d.id,
    type: itemType,
    title: titleClean,
    link: realLink,
    imageUrl: docImageUrl,
    publishedAt: d.published_at,
    formattedTime: formattedTime || d.published_at,
    source: itemSource,
    categoryLabel: itemCategory,
    isImportant: Boolean(d.is_important),
    tickers: tags,
  })
}

/**
 * Lấy danh sách bài viết & sự kiện theo từng mã từ Vietcap IQ (1 request duy nhất)
 */
async function fetchVietcapNewsForSymbol(sym: string): Promise<VietcapListItem[]> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 3000)
  try {
    const today = new Date()
    const toDate = today.toISOString().slice(0, 10).replace(/-/g, '')
    const fromDate = new Date(today.getTime() - 365 * 2 * 86400000).toISOString().slice(0, 10).replace(/-/g, '')
    const url = `https://iq.vietcap.com.vn/api/iq-insight-service/v1/news?ticker=${encodeURIComponent(sym)}&fromDate=${fromDate}&toDate=${toDate}&languageId=1&page=0&size=50`

    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: controller.signal,
    })
    if (!res.ok) return []
    const json = await res.json()
    return Array.isArray(json?.data?.content) ? json.data.content : []
  } catch {
    return []
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Resolve link báo gốc, tên nguồn & tóm tắt cho 1 bài viết Vietcap IQ (có cache RAM)
 */
export async function resolveVietcapArticleDetail(
  vcId: string,
  exchange = 'HOSE'
): Promise<VietcapDetailResolved | null> {
  const cleanId = (vcId || '').trim()
  if (!/^[a-f0-9]{24}$/i.test(cleanId)) return null

  const cache = globalForArticles.__vietcapDetailCache!
  const cached = cache.get(cleanId)
  if (cached) return cached

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 1500)
  try {
    const res = await fetch(`https://iq.vietcap.com.vn/api/iq-insight-service/v1/news/${encodeURIComponent(cleanId)}`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const json = await res.json()
    const d = json?.data
    if (!d) return null

    const resolved: VietcapDetailResolved = {
      link: cleanArticleLink(d.newsSourceLink),
      source: mapVietcapSourceName(d.newsSource || d.sourceCode, exchange),
      summary: typeof d.newsShortContent === 'string' && d.newsShortContent.trim()
        ? d.newsShortContent.trim()
        : undefined,
    }

    if (cache.size >= MAX_DETAIL_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value
      if (oldestKey) cache.delete(oldestKey)
    }
    cache.set(cleanId, resolved)
    return resolved
  } catch {
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Trích xuất toàn bộ bài viết (Công bố thông tin + Báo chí) của một mã cổ phiếu
 * Kết hợp:
 *  1. Công bố thông tin: getDisclosuresBySymbol() + live CafeF (2 trang ~60 tin)
 *  2. Tin tức báo chí: getCachedNews() + news_snapshot.json + Vietcap IQ theo mã
 */
const NEWS_SNAPSHOT_PATH = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'data', 'news_snapshot.json')

export function getStockArticles(
  ticker: string,
  companyName = '',
  liveDisclosures?: CorporateDisclosure[],
  vietcapItems?: VietcapListItem[]
): StockArticlesPayload {
  const sym = ticker.toUpperCase().trim()
  const articlesMap = new Map<string, CompanyArticleItem>()
  const stockMeta = getStockPriceMap().get(sym)
  const resolvedCompanyName = companyName || stockMeta?.name || sym
  const defaultExchange = stockMeta?.exchange || 'HOSE'

  // 1. Lấy thông tin công bố (Corporate Disclosures) chính chủ theo mã (dùng singleton SQLite pool + live disclosures)
  try {
    const dbDisclosures = getDisclosuresBySymbol(sym, 120)
    const allDisclosures = [...(liveDisclosures || []), ...dbDisclosures]
    for (const d of allDisclosures) {
      upsertDisclosureIntoMap(articlesMap, d, sym)
    }
  } catch (err) {
    console.warn(`[StockArticlesService] Error loading disclosures for ${sym}:`, err)
  }

  // 2. Lấy tin tức báo chí (News) từ kho tin tức dự án (dùng readLiveJsonFile cache + khớp mã chính xác chống false-positive)
  try {
    const cachedNews = getCachedNews() || []
    let snapshotNews: RawNewsItem[] = []
    if (cachedNews.length === 0) {
      const raw = readLiveJsonFile<RawNewsItem[] | { items?: RawNewsItem[] }>(NEWS_SNAPSHOT_PATH, [])
      snapshotNews = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : []
    }

    const allNewsPool = [...cachedNews, ...snapshotNews]

    for (const item of allNewsPool) {
      if (!matchesNewsItemForSymbol(item, sym, resolvedCompanyName)) continue

      const titleClean = (item.title || '').trim()
      const key = normalizeKey(titleClean)
      if (!key || articlesMap.has(key)) continue

      const tags = extractMentionedTickers(titleClean, sym)
      const formattedTime = formatArticleTime(item.pubDate)
      const validLink = cleanArticleLink(item.link)

      articlesMap.set(key, {
        id: item.id,
        type: 'news',
        title: titleClean,
        link: validLink,
        publishedAt: item.pubDate,
        formattedTime: formattedTime || item.pubDate,
        source: item.source || 'Báo chí',
        categoryLabel:
          item.category === 'doanh-nghiep'
            ? 'Doanh nghiệp'
            : item.category === 'thi-truong'
            ? 'Thị trường'
            : 'Tin tức báo chí',
        imageUrl: (item as any).imageUrl || (item as any).image || undefined,
        summary: item.summary,
        tickers: tags,
      })
    }
  } catch (err) {
    console.warn(`[StockArticlesService] Error loading news for ${sym}:`, err)
  }

  // 3.5 Trộn thêm tin tức & sự kiện lịch sử theo mã từ Vietcap IQ
  if (vietcapItems && vietcapItems.length > 0) {
    const detailCache = globalForArticles.__vietcapDetailCache!
    for (const vc of vietcapItems) {
      const titleClean = (vc.newsTitle || vc.title || '').trim()
      const key = normalizeKey(titleClean)
      if (!key) continue

      const publishedAt = (vc.publicDate || vc.publishedDate || '').trim()
      const cachedDetail = vc.id ? detailCache.get(vc.id) : undefined
      const vcImage = vc.newsImageUrl || vc.newsSmallImageUrl || undefined
      const vcLink = cleanArticleLink(cachedDetail?.link || vc.newsSourceLink)
      const vcSourceRaw = cachedDetail?.source || mapVietcapSourceName(vc.newsSource, defaultExchange)
      const isDisc = isLikelyDisclosure(titleClean, sym, cachedDetail?.source || vc.newsSource)

      const existing = articlesMap.get(key)
      if (existing) {
        if (!existing.imageUrl && vcImage) {
          existing.imageUrl = vcImage
        }
        if (vcLink && !cleanArticleLink(existing.link)) {
          existing.link = vcLink
        }
        if (!existing.summary && (cachedDetail?.summary || vc.newsShortContent)) {
          existing.summary = cachedDetail?.summary || vc.newsShortContent || undefined
        }
        if (publishedAt && existing.publishedAt.endsWith('00:00:00') && !publishedAt.endsWith('00:00:00')) {
          existing.publishedAt = publishedAt
          existing.formattedTime = formatArticleTime(publishedAt)
        }
        continue
      }

      const { label, isImportant } = classifyCategoryLabel(titleClean, isDisc)
      articlesMap.set(key, {
        id: vc.newsId ? `vci_${vc.newsId}` : `vci_${vc.id}`,
        type: isDisc ? 'disclosure' : 'news',
        title: titleClean,
        link: vcLink,
        imageUrl: vcImage,
        publishedAt,
        formattedTime: formatArticleTime(publishedAt) || publishedAt,
        source: vcSourceRaw || (isDisc ? `Sở GDCK ${defaultExchange}` : 'Báo chí'),
        categoryLabel: label,
        isImportant,
        tickers: extractMentionedTickers(titleClean, sym),
        summary: cachedDetail?.summary || vc.newsShortContent || undefined,
        resolveId: !vcLink && /^[a-f0-9]{24}$/i.test(vc.id || '') ? vc.id : undefined,
      })
    }
  }

  // 4. Sắp xếp danh sách theo thời gian mới nhất lên đầu
  const allItems = Array.from(articlesMap.values()).sort((a, b) => {
    const timeA = toTimestampMs(a.publishedAt)
    const timeB = toTimestampMs(b.publishedAt)
    return timeB - timeA
  })

  const disclosureCount = allItems.filter((it) => it.type === 'disclosure').length
  const newsCount = allItems.filter((it) => it.type === 'news').length

  return {
    ticker: sym,
    companyName: companyName || sym,
    total: allItems.length,
    disclosureCount,
    newsCount,
    items: allItems,
  }
}

/**
 * Trích xuất bài viết và công bố thông tin (Async)
 * Luôn đồng bộ song song CafeF live + Vietcap IQ theo mã (có cache RAM TTL 5 phút để đạt ~0ms cho lần sau)
 */
export async function getStockArticlesAsync(
  ticker: string,
  companyName = '',
  forceRefresh = false,
  skipPreResolve = false
): Promise<StockArticlesPayload> {
  const sym = ticker.toUpperCase().trim()
  if (!sym) {
    return { ticker: sym, companyName, total: 0, disclosureCount: 0, newsCount: 0, items: [] }
  }

  const cache = globalForArticles.__stockArticlesCache!
  const cached = cache.get(sym)
  if (!forceRefresh && cached && Date.now() - cached.timestamp < ARTICLES_TTL_MS) {
    return cached.payload
  }

  // Gộp các request trùng thời điểm cho cùng 1 mã cổ phiếu
  const inFlightMap = globalForArticles.__stockArticlesInFlight!
  const existingFlight = !forceRefresh ? inFlightMap.get(sym) : undefined
  if (existingFlight) {
    return existingFlight
  }

  const task = (async (): Promise<StockArticlesPayload> => {
    try {
      const [cafefRes, vietcapRes] = await Promise.allSettled([
        fetchLiveDisclosuresForSymbol(sym, forceRefresh),
        fetchVietcapNewsForSymbol(sym),
      ])

      const liveDisclosures = cafefRes.status === 'fulfilled' ? cafefRes.value : []
      const vietcapItems = vietcapRes.status === 'fulfilled' ? vietcapRes.value : []

      const payload = getStockArticles(sym, companyName, liveDisclosures, vietcapItems)

      // Pre-resolve song song tối đa 8 bài mới nhất chưa có link gốc (ưu tiên tin báo chí)
      const candidates = skipPreResolve
        ? []
        : payload.items
            .filter((it) => !it.link && it.resolveId)
            .sort((a, b) => (a.type === 'news' ? -1 : 1) - (b.type === 'news' ? -1 : 1))
            .slice(0, MAX_PRE_RESOLVE_DETAILS)

      if (candidates.length > 0) {
        const defaultExchange = getStockPriceMap().get(sym)?.exchange || 'HOSE'
        await Promise.allSettled(
          candidates.map(async (item) => {
            const resolved = await resolveVietcapArticleDetail(item.resolveId!, defaultExchange)
            if (!resolved) return
            if (resolved.link) {
              item.link = resolved.link
              delete item.resolveId
            }
            if (resolved.source) {
              item.source = resolved.source
              const isDisc = isLikelyDisclosure(item.title, sym, resolved.source)
              item.type = isDisc ? 'disclosure' : 'news'
              const { label } = classifyCategoryLabel(item.title, isDisc)
              item.categoryLabel = label
            }
            if (!item.summary && resolved.summary) {
              item.summary = resolved.summary
            }
          })
        )
        payload.disclosureCount = payload.items.filter((it) => it.type === 'disclosure').length
        payload.newsCount = payload.items.filter((it) => it.type === 'news').length
      }

      if (cache.size >= MAX_ARTICLES_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value
        if (oldestKey) cache.delete(oldestKey)
      }
      cache.set(sym, { payload, timestamp: Date.now() })

      return payload
    } catch (e) {
      console.warn(`[StockArticlesService] Async fetch failed for ${sym}:`, e)
      return cached?.payload || getStockArticles(sym, companyName)
    } finally {
      inFlightMap.delete(sym)
    }
  })()

  inFlightMap.set(sym, task)
  return task
}
