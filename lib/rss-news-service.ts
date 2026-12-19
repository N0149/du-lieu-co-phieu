import path from 'path'
import crypto from 'crypto'
import { readLiveJsonFile } from './live-json-cache'

export type RawNewsItem = {
  id: string
  title: string
  link: string
  pubDate: string
  source: string
  ticker: string | null
  tickers?: string[]
  category: string
  summary: string
}

// Danh sách các nguồn RSS tài chính - chứng khoán - doanh nghiệp chọn lọc
export const RSS_SOURCES = [
  // 1. VnEconomy
  { name: 'VnEconomy', url: 'https://vneconomy.vn/chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'VnEconomy', url: 'https://vneconomy.vn/doanh-nhan.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'VnEconomy', url: 'https://vneconomy.vn/tai-chinh.rss', defaultCategory: 'tai-chinh' },
  { name: 'VnEconomy', url: 'https://vneconomy.vn/bat-dong-san.rss', defaultCategory: 'bat-dong-san' },

  // 2. Vietnambiz
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/doanh-nghiep.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/tai-chinh.rss', defaultCategory: 'tai-chinh' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/bat-dong-san.rss', defaultCategory: 'bat-dong-san' },

  // 3. Vietstock (Cổng thông tin tài chính - chứng khoán hàng đầu)
  { name: 'Vietstock', url: 'https://vietstock.vn/144/chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'Vietstock', url: 'https://vietstock.vn/830/chung-khoan/co-phieu.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Vietstock', url: 'https://vietstock.vn/733/doanh-nghiep.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Vietstock', url: 'https://vietstock.vn/734/tai-chinh.rss', defaultCategory: 'tai-chinh' },
  { name: 'Vietstock', url: 'https://vietstock.vn/763/bat-dong-san.rss', defaultCategory: 'bat-dong-san' },

  // 4. VietnamFinance
  { name: 'VietnamFinance', url: 'https://vietnamfinance.vn/rss.rss', defaultCategory: 'tai-chinh' },

  // 5. CafeF
  { name: 'CafeF', url: 'https://cafef.vn/doanh-nghiep.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'CafeF', url: 'https://cafef.vn/thi-truong-chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'CafeF', url: 'https://cafef.vn/tai-chinh-ngan-hang.rss', defaultCategory: 'tai-chinh' },

  // 6. Tin Nhanh Chứng Khoán (RSS chính thức có pubDate chính xác)
  { name: 'Tin Nhanh CK', url: 'https://www.tinnhanhchungkhoan.vn/rss/chung-khoan-1.rss', defaultCategory: 'thi-truong' },
  { name: 'Tin Nhanh CK', url: 'https://www.tinnhanhchungkhoan.vn/rss/doanh-nghiep-2.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Tin Nhanh CK', url: 'https://www.tinnhanhchungkhoan.vn/rss/home.rss', defaultCategory: 'thi-truong' },
]

// Từ khóa loại trừ tin rác / giật gân / xã hội
const EXCLUDED_KEYWORDS = [
  'tai nạn', 'cháy lớn', 'bốc cháy', 'vụ cháy', 'tử vong', 'chết người', 'án mạng', 'cạo đầu',
  'đánh ghen', 'ma túy', 'công an bắt', 'bị bắt', 'khởi tố vụ án giết', 'bệnh viện ở pakistan',
  'nepal', 'vụ nổ', 'ngộ độc', 'đuối nước', 'sạt lở vùi lấp', 'hoa hậu', 'showbiz', 'ca sĩ',
  'diễn viên', 'người mẫu', 'phim truyền hình', 'đám cưới', 'ly hôn', 'bắt ghen', 'thế giới động vật',
]

// Danh sách từ viết tắt 3 chữ cái phổ biến không phải mã chứng khoán
const IGNORED_TICKERS = new Set([
  'CHO', 'CỦA', 'TẠI', 'NĂM', 'GẦN', 'TỶ', 'ĐỒNG', 'USD', 'VND', 'CPI', 'GDP', 'FED', 'SBV',
  'HĐQT', 'BCTC', 'ĐHCĐ', 'ĐHĐCĐ', 'IPO', 'ETF', 'FDI', 'VN30', 'HNX', 'HOSE', 'UPCOM', 'TOP', 'BIG',
  'CEO', 'CFO', 'CTCP', 'TNHH', 'NĐT', 'VAMC', 'IMF', 'WB', 'ADB', 'OPEC', 'ECB', 'SEC', 'BOT',
  'BT', 'PPP', 'AI', 'EVN', 'PVN', 'VNMAC', 'KCN', 'BĐS', 'TTLK', 'UBCK', 'SGDCK', 'M&A',
  'KHO', 'MUA', 'BÁN', 'GIÁ', 'TĂNG', 'GIẢM', 'VỐN', 'LÃI', 'LỖ', 'THU', 'CHI', 'XUẤT', 'NHẬP',
  'VTC', 'VTV', 'HTV', 'VCCI',
])

// Danh sách mã cổ phiếu thực tế cần giữ
const REAL_TICKERS = [
  'BID', 'ACB', 'MBB', 'TCB', 'SSI', 'VND', 'VIX', 'HPG', 'VIC', 'VHM', 'VRE', 'NVL', 'DXG', 'PDR', 'BSR', 'VTP', 'IPA', 'PHR', 'SMC', 'GCF', 'MPC', 'PET', 'CTD', 'HBC', 'PNJ', 'DAN', 'SNZ', 'LHG', 'DPR', 'PPC', 'HND', 'TIP', 'SZC', 'KBC', 'IDC', 'BCM', 'SAB', 'BHN', 'GAS', 'PLX', 'POW', 'BVH', 'MSN', 'MWG', 'DGC', 'KDH', 'NLG', 'GVR', 'GEX', 'HAG', 'HNG', 'QCG'
]
REAL_TICKERS.forEach((t) => IGNORED_TICKERS.delete(t))

const COMPANY_NAME_MAP: Record<string, string> = {
  'hòa phát': 'HPG',
  'hoa phat': 'HPG',
  'vietcombank': 'VCB',
  'techcombank': 'TCB',
  'vinhomes': 'VHM',
  'vingroup': 'VIC',
  'vinamilk': 'VNM',
  'thế giới di động': 'MWG',
  'the gioi di dong': 'MWG',
  'masan': 'MSN',
  'viettel post': 'VTP',
  'lọc hóa dầu bình sơn': 'BSR',
  'lọc dầu bình sơn': 'BSR',
  'coteccons': 'CTD',
  'hòa bình': 'HBC',
  'hoa binh': 'HBC',
  'đất xanh': 'DXG',
  'dat xanh': 'DXG',
  'novaland': 'NVL',
  'phát đạt': 'PDR',
  'phat dat': 'PDR',
  'vndirect': 'VND',
  'chứng khoán ssi': 'SSI',
  'mbbank': 'MBB',
  'ngân hàng quân đội': 'MBB',
  'bidv': 'BID',
  'vietinbank': 'CTG',
  'sacombank': 'STB',
  'vpbank': 'VPB',
  'hdbank': 'HDB',
  'shb': 'SHB',
  'tpbank': 'TPB',
  'msb': 'MSB',
  'vàng bạc đá quý phú nhuận': 'PNJ',
  'đức giang': 'DGC',
  'hóa chất đức giang': 'DGC',
  'tổng công ty khí': 'GAS',
  'petrovietnam gas': 'GAS',
  'petrolimex': 'PLX',
  'pv power': 'POW',
  'bảo việt': 'BVH',
  'sabeco': 'SAB',
  'khang điền': 'KDH',
  'nam long': 'NLG',
  'vincom retail': 'VRE',
  'cao su việt nam': 'GVR',
  'tập đoàn gelex': 'GEX',
  'gelex': 'GEX',
  'hoàng anh gia lai': 'HAG',
  'quốc cường gia lai': 'QCG',
  'sonadezi': 'SNZ',
  'long hậu': 'LHG',
  'danapha': 'DAN',
  'idico': 'IDC',
  'becamex': 'BCM',
  'kinh bắc': 'KBC',
  'cao su phước hòa': 'PHR',
  'cao su đồng phú': 'DPR',
  'nhiệt điện phả lại': 'PPC',
  'nhiệt điện hải phòng': 'HND',
}

const ROOT_DIR = /*turbopackIgnore: true*/ process.cwd()
const MANIFEST_PATH = path.join(ROOT_DIR, 'data', 'longlive_manifest.json')
const NEWS_SNAPSHOT_PATH = path.join(ROOT_DIR, 'data', 'news_snapshot.json')
const MAX_NEWS_AGE_MS = 120 * 24 * 60 * 60 * 1000 // Loại bài rác quá 120 ngày (vd bài 2020)

let cachedManifestRef: any = null
let validStockSetCache: Set<string> = new Set<string>()

function getValidStockSet(): Set<string> {
  const manifest = readLiveJsonFile<{ items?: Array<{ t?: string }> } | null>(MANIFEST_PATH, null)
  if (manifest && manifest !== cachedManifestRef) {
    cachedManifestRef = manifest
    const next = new Set<string>()
    if (Array.isArray(manifest.items)) {
      for (const item of manifest.items) {
        if (item.t) next.add(item.t.toUpperCase())
      }
    }
    validStockSetCache = next
  }
  return validStockSetCache
}

export function extractTickersFromText(text: string): string[] {
  if (!text) return []
  const found = new Set<string>()
  const lower = text.toLowerCase()
  const validStocks = getValidStockSet()

  // 1. Khớp từ tên doanh nghiệp
  for (const [name, ticker] of Object.entries(COMPANY_NAME_MAP)) {
    if (lower.includes(name)) {
      found.add(ticker)
    }
  }

  // 2. Khớp trong ngoặc: (HPG), [BSR], {VTP}
  const bracketMatches = text.matchAll(/[\(\[\{]([A-Z0-9]{3,4})[\)\]\}]/g)
  for (const m of bracketMatches) {
    const t = m[1].toUpperCase()
    if (!IGNORED_TICKERS.has(t) && (validStocks.size === 0 || validStocks.has(t))) {
      found.add(t)
    }
  }

  // 3. Khớp sau từ khóa
  const keywordMatches = text.matchAll(/(?:cổ phiếu|mã|mã ck|mã cp|cp|cổ phần|ctcp)\s+([A-Z0-9]{3,4})\b/gi)
  for (const m of keywordMatches) {
    const t = m[1].toUpperCase()
    if (!IGNORED_TICKERS.has(t) && (validStocks.size === 0 || validStocks.has(t))) {
      found.add(t)
    }
  }

  // 4. Khớp dạng tiền tố
  const prefixMatches = text.matchAll(/^([A-Z0-9]{3,4})\s*[:\-]/g)
  for (const m of prefixMatches) {
    const t = m[1].toUpperCase()
    if (!IGNORED_TICKERS.has(t) && (validStocks.size === 0 || validStocks.has(t))) {
      found.add(t)
    }
  }

  // 5. Khớp các từ viết hoa 3 chữ cái trong danh mục
  if (validStocks.size > 0) {
    const tokens = text.match(/\b[A-Z0-9]{3,4}\b/g) || []
    for (const tok of tokens) {
      const t = tok.toUpperCase()
      if (validStocks.has(t) && !IGNORED_TICKERS.has(t)) {
        found.add(t)
      }
    }
  }

  return Array.from(found)
}

function isFinancialArticle(title: string, summary: string): boolean {
  const combined = `${title} ${summary}`.toLowerCase()
  for (const badKw of EXCLUDED_KEYWORDS) {
    if (combined.includes(badKw)) return false
  }
  return true
}

function classifyCategory(title: string, summary: string, defaultCat: string, tickers: string[]): string {
  const combined = `${title} ${summary}`.toLowerCase()

  if (
    tickers.length > 0 ||
    combined.includes('nghị quyết hđqt') ||
    combined.includes('báo cáo tài chính') ||
    combined.includes('bctc') ||
    combined.includes('đại hội đồng cổ đông') ||
    combined.includes('đhcđ') ||
    combined.includes('công bố thông tin') ||
    combined.includes('trả cổ tức') ||
    combined.includes('cổ tức') ||
    combined.includes('phát hành cổ phiếu') ||
    combined.includes('esop') ||
    combined.includes('lãi ròng') ||
    combined.includes('lỗ ròng') ||
    combined.includes('lợi nhuận') ||
    combined.includes('doanh thu') ||
    combined.includes('bổ nhiệm') ||
    combined.includes('miễn nhiệm')
  ) {
    return 'doanh-nghiep'
  }

  if (
    combined.includes('vn-index') ||
    combined.includes('vnindex') ||
    combined.includes('chỉ số') ||
    combined.includes('khối ngoại') ||
    combined.includes('tự doanh') ||
    combined.includes('thanh khoản') ||
    combined.includes('lãi suất') ||
    combined.includes('ngân hàng nhà nước') ||
    combined.includes('tỷ giá')
  ) {
    return 'thi-truong'
  }

  if (
    combined.includes('fed') ||
    combined.includes('wall street') ||
    combined.includes('dow jones') ||
    combined.includes('dầu thô') ||
    combined.includes('vàng thế giới') ||
    combined.includes('chứng khoán mỹ')
  ) {
    return 'quoc-te'
  }

  return defaultCat || 'thi-truong'
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  laquo: '«',
  raquo: '»',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
}

export function decodeHtmlEntities(str: string): string {
  if (!str) return ''
  let decoded = str

  // 1. Xử lý double encoding nếu có
  decoded = decoded.replace(/&amp;/g, '&')

  // 2. Giải mã mã số thập phân &#224;, &#225;, &#234;, &#243;, &#236;, &#226;...
  decoded = decoded.replace(/&#(\d+);?/g, (_, code) => {
    try {
      const num = Number(code)
      return num > 0 && num < 0x10ffff ? String.fromCodePoint(num) : ''
    } catch {
      return ''
    }
  })

  // 3. Giải mã mã số Hex &#x00E1;, &#xE2;...
  decoded = decoded.replace(/&#x([0-9a-fA-F]+);?/g, (_, hex) => {
    try {
      const num = parseInt(hex, 16)
      return num > 0 && num < 0x10ffff ? String.fromCodePoint(num) : ''
    } catch {
      return ''
    }
  })

  // 4. Giải mã các named entities phổ biến
  decoded = decoded.replace(/&([a-zA-Z]+);/g, (match, name) => {
    return NAMED_ENTITIES[name.toLowerCase()] ?? match
  })

  return decoded
}

function cleanText(str: string): string {
  if (!str) return ''
  const noCdata = str
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .replace(/<[^>]*>/g, ' ')

  const decoded = decodeHtmlEntities(noCdata)

  return decoded
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseRssItemsFromXml(xmlText: string, source: { name: string; defaultCategory: string }): RawNewsItem[] {
  const items: RawNewsItem[] = []
  if (!xmlText) return items

  const itemMatches = xmlText.matchAll(/<item[\s\S]*?<\/item>/gi)

  for (const match of itemMatches) {
    const itemXml = match[0]

    // Tiêu đề
    const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/title>/i)
    const title = cleanText(titleMatch ? titleMatch[1] || titleMatch[2] || '' : '')
    if (!title || title.length < 5) continue

    // Link
    const linkMatch = itemXml.match(/<link>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/link>/i)
    let link = (linkMatch ? linkMatch[1] || linkMatch[2] || '' : '').trim()
    if (!link || !link.startsWith('http')) continue
    if (link.startsWith('http://vietstock.vn')) {
      link = link.replace('http://vietstock.vn', 'https://vietstock.vn')
    }

    // Ngày xuất bản (bỏ qua bài không có pubDate hợp lệ để tránh bài cũ đội lốt "vừa xong")
    const pubDateMatch = itemXml.match(/<pubDate>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/pubDate>/i)
    const rawDate = (pubDateMatch ? pubDateMatch[1] || pubDateMatch[2] || '' : '').trim()
    if (!rawDate) continue
    const parsed = new Date(rawDate)
    if (isNaN(parsed.getTime())) continue
    const clampedMs = Math.min(parsed.getTime(), Date.now())
    const pubDate = new Date(clampedMs).toISOString()

    // Tóm tắt
    const descMatch =
      itemXml.match(/<description>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/description>/i) ||
      itemXml.match(/<content:encoded>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/content:encoded>/i)
    const rawDesc = descMatch ? descMatch[1] || descMatch[2] || '' : ''
    const summary = cleanText(rawDesc)

    if (!isFinancialArticle(title, summary)) {
      continue
    }

    const tickers = extractTickersFromText(`${title} ${summary}`)
    const primaryTicker = tickers.length > 0 ? tickers[0] : null
    const category = classifyCategory(title, summary, source.defaultCategory, tickers)

    const id = `${source.name.toLowerCase().replace(/\s+/g, '')}-${crypto.createHash('md5').update(link).digest('hex')}`

    items.push({
      id,
      title,
      link,
      pubDate,
      source: source.name,
      ticker: primaryTicker,
      tickers,
      category,
      summary: summary.length > 280 ? summary.slice(0, 280) + '...' : summary,
    })
  }

  return items
}

export function slugifyText(text: string): string {
  if (!text) return ''
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export async function fetchStockbizNews(): Promise<RawNewsItem[]> {
  const items: RawNewsItem[] = []
  const urls = ['https://stockbiz.vn/', 'https://stockbiz.vn/tin-tuc']
  const seenPostIds = new Set<number>()

  for (const pageUrl of urls) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 6500)

      const res = await fetch(pageUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      })
      clearTimeout(timeoutId)

      if (!res.ok) continue
      const html = await res.text()
      const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)
      if (!match) continue

      const data = JSON.parse(match[1])
      const postsMap = data.props?.pageProps?.initialState?.posts?.posts || {}

      for (const [, val] of Object.entries(postsMap)) {
        const postsList = (val as any)?.posts || (Array.isArray(val) ? val : [])
        for (const p of postsList) {
          if (!p || !p.postID || seenPostIds.has(p.postID) || !p.title) continue
          seenPostIds.add(p.postID)

          const title = cleanText(p.title)
          if (!title || title.length < 5) continue

          const summary = cleanText(p.description || '')
          if (!isFinancialArticle(title, summary)) continue

          const slug = slugifyText(title)
          const link = `https://stockbiz.vn/tin-tuc/${slug || '-'}/${p.postID}`

          let pubDate = new Date().toISOString()
          if (p.date) {
            const parsed = new Date(p.date)
            if (!isNaN(parsed.getTime())) pubDate = parsed.toISOString()
          }

          const extractedTickers = extractTickersFromText(`${title} ${summary}`)
          if (Array.isArray(p.taggedSymbols)) {
            for (const symItem of p.taggedSymbols) {
              const raw =
                typeof symItem === 'string'
                  ? symItem
                  : symItem?.symbol || symItem?.ticker || symItem?.code
              if (typeof raw === 'string') {
                const u = raw.toUpperCase().trim()
                if (u && /^[A-Z0-9]{3}$/.test(u) && !IGNORED_TICKERS.has(u) && !extractedTickers.includes(u)) {
                  extractedTickers.push(u)
                }
              }
            }
          }

          let defaultCat = 'thi-truong'
          const groupName = (p.postGroup?.name || '').toLowerCase()
          if (
            groupName.includes('doanh nghiệp') ||
            groupName.includes('chứng khoán') ||
            extractedTickers.length > 0
          ) {
            defaultCat = 'doanh-nghiep'
          } else if (groupName.includes('quốc tế') || groupName.includes('thế giới')) {
            defaultCat = 'quoc-te'
          }

          const category = classifyCategory(title, summary, defaultCat, extractedTickers)
          const primaryTicker = extractedTickers.length > 0 ? extractedTickers[0] : null
          const id = `stockbiz-${p.postID}`

          items.push({
            id,
            title,
            link,
            pubDate,
            source: 'Stockbiz',
            ticker: primaryTicker,
            tickers: extractedTickers,
            category,
            summary: summary.length > 280 ? summary.slice(0, 280) + '...' : summary,
          })
        }
      }
    } catch {
      // Ignore individual fetch failure to keep other sources resilient
    }
  }

  return items
}

export async function fetchTinNhanhCKNews(): Promise<RawNewsItem[]> {
  const items: RawNewsItem[] = []
  const sections = [
    { url: 'https://tinnhanhchungkhoan.vn/tin-moi.html', defaultCat: 'thi-truong' },
    { url: 'https://tinnhanhchungkhoan.vn/chung-khoan/', defaultCat: 'thi-truong' },
    { url: 'https://tinnhanhchungkhoan.vn/doanh-nghiep/', defaultCat: 'doanh-nghiep' },
  ]
  const seenLinks = new Set<string>()

  for (const sec of sections) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 6500)

      const res = await fetch(sec.url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      })
      clearTimeout(timeoutId)

      if (!res.ok) continue
      const html = await res.text()
      const articles = [...html.matchAll(/<article[\s\S]*?<\/article>/gi)]

      for (const m of articles) {
        const art = m[0]
        const linkMatch =
          art.match(/<a[^>]*href=["'](https?:\/\/www\.tinnhanhchungkhoan\.vn\/[^"']*-post\d+\.html|\/[^"']*-post\d+\.html)["'][^>]*title=["']([\s\S]*?)["']/i) ||
          art.match(/<h2[^>]*class=["'][^"']*story__heading[^"']*["'][\s\S]*?<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
        if (!linkMatch) continue

        let link = linkMatch[1].trim()
        if (link.startsWith('/')) link = `https://www.tinnhanhchungkhoan.vn${link}`
        const cleanLink = link.split('?')[0].trim()
        if (seenLinks.has(cleanLink)) continue
        seenLinks.add(cleanLink)

        const title = cleanText(linkMatch[2] || '')
        if (!title || title.length < 5) continue

        const timeMatch =
          art.match(/<time[^>]*datetime=["']([^"']+)["']/i) ||
          art.match(/<time[^>]*>([\s\S]*?)<\/time>/i)
        let pubDate: string | null = null
        if (timeMatch && timeMatch[1]) {
          const rawT = timeMatch[1].trim()
          const parsed = new Date(rawT)
          if (!isNaN(parsed.getTime())) {
            pubDate = new Date(Math.min(parsed.getTime(), Date.now())).toISOString()
          } else {
            const vnMatch = rawT.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{1,2})/)
            if (vnMatch) {
              const [, d, mo, y, h, min] = vnMatch
              const vnParsed = new Date(`${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}T${h.padStart(2, '0')}:${min.padStart(2, '0')}:00+07:00`)
              if (!isNaN(vnParsed.getTime())) pubDate = vnParsed.toISOString()
            }
          }
        }
        // Bỏ qua các thẻ bài quảng bá/sidebar không có thời gian xuất bản
        if (!pubDate) continue

        const summaryMatch =
          art.match(/<div[^>]*class=["'][^"']*(?:story__summary|summary|s-content)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
          art.match(/<p[^>]*class=["'][^"']*(?:story__summary|summary)[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)
        const summary = summaryMatch ? cleanText(summaryMatch[1]) : ''

        if (!isFinancialArticle(title, summary)) continue

        const tickers = extractTickersFromText(`${title} ${summary}`)
        const primaryTicker = tickers.length > 0 ? tickers[0] : null
        const category = classifyCategory(title, summary, sec.defaultCat, tickers)
        const id = `tinnhanhck-${crypto.createHash('md5').update(cleanLink).digest('hex')}`

        items.push({
          id,
          title,
          link: cleanLink,
          pubDate,
          source: 'Tin Nhanh CK',
          ticker: primaryTicker,
          tickers,
          category,
          summary: summary.length > 280 ? summary.slice(0, 280) + '...' : summary,
        })
      }
    } catch {
      // Continue next section
    }
  }

  return items
}

// TTL chuẩn cho tin tức báo chí RSS: 10 phút (bảo vệ IP VPS & tiết kiệm tài nguyên)
export const NEWS_CACHE_TTL_MS = 10 * 60 * 1000
// Hard cooldown tối thiểu kể cả khi forceRefresh = true (chống spam / chống bị báo chặn IP VPS)
const MIN_FORCE_REFRESH_COOLDOWN_MS = 2 * 60 * 1000

// In-memory cache (lưu trên globalThis để giữ ổn định qua các lần HMR trên môi trường dev)
const globalForRss = globalThis as unknown as {
  __inMemoryNewsCache?: RawNewsItem[] | null
  __lastFetchedTimestamp?: number
  __fetchPromise?: Promise<RawNewsItem[]> | null
}

export function isNewsCacheFresh(): boolean {
  return Boolean(
    globalForRss.__inMemoryNewsCache &&
      globalForRss.__inMemoryNewsCache.length > 0 &&
      globalForRss.__lastFetchedTimestamp &&
      Date.now() - globalForRss.__lastFetchedTimestamp < NEWS_CACHE_TTL_MS
  )
}

export async function fetchAllRssFeeds(force = false): Promise<RawNewsItem[]> {
  const hasCache = Boolean(globalForRss.__inMemoryNewsCache && globalForRss.__inMemoryNewsCache.length > 0)
  const elapsed = globalForRss.__lastFetchedTimestamp ? Date.now() - globalForRss.__lastFetchedTimestamp : Infinity

  if (!force && hasCache && elapsed < NEWS_CACHE_TTL_MS) {
    return globalForRss.__inMemoryNewsCache!
  }

  // Chống spam forceRefresh: dù force=true vẫn không cào lại nếu vừa mới cào trong vòng 2 phút
  if (force && hasCache && elapsed < MIN_FORCE_REFRESH_COOLDOWN_MS) {
    return globalForRss.__inMemoryNewsCache!
  }

  // Nếu đang có request cào RSS chạy song song, chờ chung 1 promise (tránh trả snapshot cũ và tránh cào trùng)
  if (globalForRss.__fetchPromise) {
    return globalForRss.__fetchPromise
  }

  globalForRss.__fetchPromise = (async () => {
    try {
      const rssFetchTasks = RSS_SOURCES.map(async (source) => {
        try {
          const controller = new AbortController()
          const timeoutId = setTimeout(() => controller.abort(), 5000)

          const res = await fetch(source.url, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
              Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
            },
            ...(force ? { cache: 'no-store' as const } : { next: { revalidate: 600 } }),
            signal: controller.signal,
          })
          clearTimeout(timeoutId)

          if (!res.ok) return []
          const xmlText = await res.text()
          return parseRssItemsFromXml(xmlText, source)
        } catch {
          return []
        }
      })

      const allTasks = [
        ...rssFetchTasks,
        fetchStockbizNews(),
      ]

      const results = await Promise.allSettled(allTasks)
      const allItems: RawNewsItem[] = []

      for (const r of results) {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) {
          allItems.push(...r.value)
        }
      }

      if (allItems.length === 0) {
        if (globalForRss.__inMemoryNewsCache && globalForRss.__inMemoryNewsCache.length > 0) {
          return globalForRss.__inMemoryNewsCache
        }
        return getCachedNews()
      }

      const seenLinks = new Set<string>()
      const seenTitles = new Set<string>()
      const uniqueItems: RawNewsItem[] = []

      for (const it of allItems) {
        if (!it.title || !it.link) continue
        const cleanLink = it.link.split('?')[0].trim()
        const cleanTitle = it.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

        if (seenLinks.has(cleanLink) || seenTitles.has(cleanTitle)) {
          continue
        }

        seenLinks.add(cleanLink)
        seenTitles.add(cleanTitle)

        // Sanitize item tickers strictly
        let tickers: string[] = []
        if (Array.isArray(it.tickers)) {
          tickers = it.tickers
            .map((t) => {
              if (typeof t === 'string') return t.toUpperCase().trim()
              if (t && typeof t === 'object') {
                const s = (t as any).symbol || (t as any).ticker || (t as any).code
                return typeof s === 'string' ? s.toUpperCase().trim() : null
              }
              return null
            })
            .filter((t): t is string => !!t && /^[A-Z0-9]{3}$/.test(t) && !t.includes('OBJECT'))
        }
        let primary = it.ticker
        if (primary) {
          if (typeof primary !== 'string' || !/^[A-Z0-9]{3}$/.test(primary) || primary.includes('OBJECT')) {
            primary = tickers.length > 0 ? tickers[0] : null
          }
        } else if (tickers.length > 0) {
          primary = tickers[0]
        }

        uniqueItems.push({
          ...it,
          ticker: primary,
          tickers: Array.from(new Set(tickers)),
        })
      }

      // Lọc bỏ bài rác quá cũ (> 120 ngày) & sắp xếp giảm dần theo thời gian công bố
      const minAllowedMs = Date.now() - MAX_NEWS_AGE_MS
      const freshItems = uniqueItems.filter((it) => {
        const ms = Date.parse(it.pubDate)
        return !Number.isNaN(ms) && ms >= minAllowedMs
      })
      freshItems.sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())

      globalForRss.__inMemoryNewsCache = freshItems
      globalForRss.__lastFetchedTimestamp = Date.now()

      return freshItems
    } catch (err) {
      console.warn('[RSS Service] Fetch error, falling back to cache/bundled:', err)
      if (globalForRss.__inMemoryNewsCache && globalForRss.__inMemoryNewsCache.length > 0) {
        return globalForRss.__inMemoryNewsCache
      }
      return getCachedNews()
    } finally {
      globalForRss.__fetchPromise = null
    }
  })()

  return globalForRss.__fetchPromise
}

export function getCachedNews(): RawNewsItem[] {
  const minAllowedMs = Date.now() - MAX_NEWS_AGE_MS
  const sanitizeList = (list: RawNewsItem[]): RawNewsItem[] => {
    return (list || [])
      .filter((it) => {
        const ms = Date.parse(it.pubDate || '')
        return Number.isNaN(ms) || ms >= minAllowedMs
      })
      .map((it) => {
        let tickers: string[] = []
        if (Array.isArray(it.tickers)) {
          tickers = it.tickers
            .map((t) => {
              if (typeof t === 'string') return t.toUpperCase().trim()
              if (t && typeof t === 'object') {
                const s = (t as any).symbol || (t as any).ticker || (t as any).code
                return typeof s === 'string' ? s.toUpperCase().trim() : null
              }
              return null
            })
            .filter((t): t is string => !!t && /^[A-Z0-9]{3}$/.test(t) && !t.includes('OBJECT'))
        }
        let primary = it.ticker
        if (primary) {
          if (typeof primary !== 'string' || !/^[A-Z0-9]{3}$/.test(primary) || primary.includes('OBJECT')) {
            primary = tickers.length > 0 ? tickers[0] : null
          }
        } else if (tickers.length > 0) {
          primary = tickers[0]
        }
        return {
          ...it,
          ticker: primary,
          tickers: Array.from(new Set(tickers)),
        }
      })
  }

  if (globalForRss.__inMemoryNewsCache && globalForRss.__inMemoryNewsCache.length > 0) {
    return sanitizeList(globalForRss.__inMemoryNewsCache)
  }
  // Đọc snapshot trên ổ cứng qua mtimeMs RAM cache (0ms, không đóng gói 520KB vào bundle server)
  const diskSnapshot = readLiveJsonFile<RawNewsItem[]>(NEWS_SNAPSHOT_PATH, [])
  return sanitizeList(Array.isArray(diskSnapshot) ? diskSnapshot : [])
}

export function getLastFetchedTime(): number {
  return globalForRss.__lastFetchedTimestamp || 0
}
