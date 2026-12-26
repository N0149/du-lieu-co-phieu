/**
 * Đồng bộ snapshot Tin tức RSS (data/news_snapshot.json) & Giao dịch Nội bộ (data/insider_actions_snapshot.json)
 * Chạy hàng ngày trong local-sync.mjs hoặc độc lập:
 *   node scripts/sync-news-snapshots.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT_DIR, 'data')
const MANIFEST_PATH = path.join(DATA_DIR, 'longlive_manifest.json')
const NEWS_SNAPSHOT_PATH = path.join(DATA_DIR, 'news_snapshot.json')
const INSIDER_SNAPSHOT_PATH = path.join(DATA_DIR, 'insider_actions_snapshot.json')

const MAX_NEWS_AGE_MS = 90 * 24 * 60 * 60 * 1000
const MAX_SNAPSHOT_NEWS = 600

const RSS_SOURCES = [
  { name: 'VnEconomy', url: 'https://vneconomy.vn/chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'VnEconomy', url: 'https://vneconomy.vn/doanh-nhan.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'VnEconomy', url: 'https://vneconomy.vn/tai-chinh.rss', defaultCategory: 'tai-chinh' },
  { name: 'VnEconomy', url: 'https://vneconomy.vn/bat-dong-san.rss', defaultCategory: 'bat-dong-san' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/doanh-nghiep.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/tai-chinh.rss', defaultCategory: 'tai-chinh' },
  { name: 'Vietnambiz', url: 'https://vietnambiz.vn/rss/bat-dong-san.rss', defaultCategory: 'bat-dong-san' },
  { name: 'Vietstock', url: 'https://vietstock.vn/144/chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'Vietstock', url: 'https://vietstock.vn/830/chung-khoan/co-phieu.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Vietstock', url: 'https://vietstock.vn/733/doanh-nghiep.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Vietstock', url: 'https://vietstock.vn/734/tai-chinh.rss', defaultCategory: 'tai-chinh' },
  { name: 'Vietstock', url: 'https://vietstock.vn/763/bat-dong-san.rss', defaultCategory: 'bat-dong-san' },
  { name: 'VietnamFinance', url: 'https://vietnamfinance.vn/rss.rss', defaultCategory: 'tai-chinh' },
  { name: 'CafeF', url: 'https://cafef.vn/doanh-nghiep.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'CafeF', url: 'https://cafef.vn/thi-truong-chung-khoan.rss', defaultCategory: 'thi-truong' },
  { name: 'CafeF', url: 'https://cafef.vn/tai-chinh-ngan-hang.rss', defaultCategory: 'tai-chinh' },
  { name: 'Tin Nhanh CK', url: 'https://www.tinnhanhchungkhoan.vn/rss/chung-khoan-1.rss', defaultCategory: 'thi-truong' },
  { name: 'Tin Nhanh CK', url: 'https://www.tinnhanhchungkhoan.vn/rss/doanh-nghiep-2.rss', defaultCategory: 'doanh-nghiep' },
  { name: 'Tin Nhanh CK', url: 'https://www.tinnhanhchungkhoan.vn/rss/home.rss', defaultCategory: 'thi-truong' },
]

const EXCLUDED_KEYWORDS = [
  'tai nạn', 'cháy lớn', 'bốc cháy', 'vụ cháy', 'tử vong', 'chết người', 'án mạng', 'cạo đầu',
  'đánh ghen', 'ma túy', 'công an bắt', 'bị bắt', 'khởi tố vụ án giết', 'bệnh viện ở pakistan',
  'nepal', 'vụ nổ', 'ngộ độc', 'đuối nước', 'sạt lở vùi lấp', 'hoa hậu', 'showbiz', 'ca sĩ',
  'diễn viên', 'người mẫu', 'phim truyền hình', 'đám cưới', 'ly hôn', 'bắt ghen', 'thế giới động vật',
  'fifa', 'asean cup', 'world cup', 'v-league', 'bóng đá', 'bản quyền phát sóng', 'mytv', 'pickleball',
  'giải trí', 'ca nhạc', 'điện ảnh', 'olympic', 'sea games',
]

const IGNORED_TICKERS = new Set([
  'CHO', 'CỦA', 'TẠI', 'NĂM', 'GẦN', 'TỶ', 'ĐỒNG', 'USD', 'EUR', 'JPY', 'CNY', 'GBP', 'AUD', 'CAD', 'SGD',
  'CPI', 'GDP', 'PMI', 'FED', 'SBV', 'NHNN', 'HĐQT', 'BCTC', 'ĐHCĐ', 'ĐHĐCĐ', 'IPO', 'ETF', 'FDI', 'ODA', 'ESG',
  'VN30', 'VN100', 'HNX', 'HOSE', 'UPCOM', 'TOP', 'BIG', 'CFO', 'CTCP', 'TNHH', 'NĐT', 'VAMC', 'IMF', 'WB', 'ADB',
  'OPEC', 'ECB', 'SEC', 'BOT', 'BT', 'PPP', 'AI', 'EVN', 'PVN', 'TKV', 'VNMAC', 'KCN', 'BĐS', 'TTLK', 'UBCK', 'SGDCK',
  'M&A', 'KHO', 'MUA', 'BÁN', 'GIÁ', 'TĂNG', 'GIẢM', 'VỐN', 'LÃI', 'LỖ', 'THU', 'CHI', 'XUẤT', 'NHẬP',
  'VTC', 'VTV', 'HTV', 'VOV', 'VCCI', 'BBC', 'CNN', 'WTO', 'WHO', 'BTC', 'ETH', 'SJC', 'VNPT', 'TTXVN',
  'USA', 'CHN', 'JPN', 'KOR', 'SGP', 'THA', 'IND', 'AUS', 'GER', 'FRA', 'GBR', 'RUS', 'UKR', 'ISR', 'IRN', 'UAE', 'KSA',
  'HOT', 'NEW', 'PRO', 'MAX', 'ONE', 'NET', 'WEB', 'APP', 'WIN', 'SUN', 'SEA', 'SKY', 'AIR', 'CAR', 'BUS',
  'TAX', 'LAW', 'DOC', 'PDF', 'URL', 'RSS', 'XML', 'CXP', 'FIFA', 'UEFA', 'ĐTCK', 'TNCK',
])

const AMBIGUOUS_TICKERS = new Set([
  'VND', 'HCM', 'TCK', 'VNF', 'VNX', 'SGI', 'VIP', 'API', 'CEO', 'FIT', 'GAS', 'OIL',
  'VNA', 'ABS', 'AMD', 'MAC', 'CAT', 'SAV', 'EVE', 'NAV', 'TVN', 'DIG',
])

const COMPANY_NAME_MAP = {
  'hòa phát': 'HPG', 'hoa phat': 'HPG', 'vietcombank': 'VCB', 'techcombank': 'TCB',
  'vinhomes': 'VHM', 'vingroup': 'VIC', 'vinamilk': 'VNM', 'thế giới di động': 'MWG',
  'the gioi di dong': 'MWG', 'bách hóa xanh': 'MWG', 'điện máy xanh': 'MWG', 'masan': 'MSN',
  'masan consumer': 'MCH', 'viettel post': 'VTP', 'viettel construction': 'CTR',
  'công trình viettel': 'CTR', 'viettel global': 'VGI', 'fpt retail': 'FRT',
  'nhà thuốc long châu': 'FRT', 'tập đoàn fpt': 'FPT', 'cổ phiếu fpt': 'FPT', 'digiworld': 'DGW',
  'lọc hóa dầu bình sơn': 'BSR', 'lọc dầu bình sơn': 'BSR', 'coteccons': 'CTD',
  'xây dựng hòa bình': 'HBC', 'đất xanh': 'DXG', 'dat xanh': 'DXG', 'novaland': 'NVL',
  'phát đạt': 'PDR', 'phat dat': 'PDR', 'dic corp': 'DIG', 'tập đoàn ceo': 'CEO',
  'ceo group': 'CEO', 'vndirect': 'VND', 'chứng khoán ssi': 'SSI', 'chứng khoán tp.hcm': 'HCM',
  'chứng khoán hsc': 'HCM', 'chứng khoán vietcap': 'VCI', 'vietcap': 'VCI',
  'chứng khoán mbs': 'MBS', 'chứng khoán vix': 'VIX', 'chứng khoán shs': 'SHS',
  'chứng khoán fpts': 'FTS', 'chứng khoán bidv': 'BSI', 'mbbank': 'MBB',
  'ngân hàng quân đội': 'MBB', 'bidv': 'BID', 'vietinbank': 'CTG', 'sacombank': 'STB',
  'vpbank': 'VPB', 'hdbank': 'HDB', 'shb': 'SHB', 'tpbank': 'TPB', 'ocb': 'OCB',
  'lpbank': 'LPB', 'eximbank': 'EIB', 'seabank': 'SSB', 'kienlongbank': 'KLB',
  'vàng bạc đá quý phú nhuận': 'PNJ', 'đức giang': 'DGC', 'hóa chất đức giang': 'DGC',
  'tổng công ty khí': 'GAS', 'petrovietnam gas': 'GAS', 'pv gas': 'GAS', 'pvoil': 'OIL',
  'pv oil': 'OIL', 'petrolimex': 'PLX', 'pv power': 'POW', 'pv drilling': 'PVD',
  'ptsc': 'PVS', 'pvtrans': 'PVT', 'đạm phú mỹ': 'DPM', 'đạm cà mau': 'DCM',
  'bảo việt': 'BVH', 'sabeco': 'SAB', 'habeco': 'BHN', 'khang điền': 'KDH',
  'nam long': 'NLG', 'vincom retail': 'VRE', 'cao su việt nam': 'GVR',
  'tập đoàn gelex': 'GEX', 'gelex': 'GEX', 'viglacera': 'VGC', 'hoàng anh gia lai': 'HAG',
  'quốc cường gia lai': 'QCG', 'sonadezi': 'SNZ', 'long hậu': 'LHG', 'danapha': 'DAN',
  'idico': 'IDC', 'becamex': 'BCM', 'kinh bắc': 'KBC', 'cao su phước hòa': 'PHR',
  'cao su đồng phú': 'DPR', 'nhiệt điện phả lại': 'PPC', 'nhiệt điện hải phòng': 'HND',
  'gemadept': 'GMD', 'vận tải và xếp dỡ hải an': 'HAH', 'xếp dỡ hải an': 'HAH',
  'viconship': 'VSC', 'cảng hải phòng': 'PHP', 'cơ điện lạnh ree': 'REE',
  'vĩnh hoàn': 'VHC', 'thủy sản nam việt': 'ANV', 'dabaco': 'DBC', 'baf việt nam': 'BAF',
  'nhựa bình minh': 'BMP', 'nhựa tiền phong': 'NTP', 'tôn hoa sen': 'HSG',
  'tập đoàn hoa sen': 'HSG', 'thép nam kim': 'NKG', 'vietnam airlines': 'HVN',
  'vietjet': 'VJC', 'cảng hàng không việt nam': 'ACV', 'vinafreight': 'VNF',
  'vipco': 'VIP', 'dược hậu giang': 'DHG', 'imexpharm': 'IMP',
}

const NAMED_ENTITIES = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', hellip: '…',
  ndash: '–', mdash: '—', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  laquo: '«', raquo: '»', bull: '•', copy: '©', reg: '®', trade: '™',
}

function decodeHtmlEntities(str) {
  if (!str) return ''
  return str
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);?/g, (_, code) => {
      try {
        const num = Number(code)
        return num > 0 && num < 0x10ffff ? String.fromCodePoint(num) : ''
      } catch { return '' }
    })
    .replace(/&#x([0-9a-fA-F]+);?/g, (_, hex) => {
      try {
        const num = parseInt(hex, 16)
        return num > 0 && num < 0x10ffff ? String.fromCodePoint(num) : ''
      } catch { return '' }
    })
    .replace(/&([a-zA-Z]+);/g, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
}

function cleanText(str) {
  if (!str) return ''
  const noCdata = str.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '')
  const decodedFirst = decodeHtmlEntities(noCdata)
  const stripped = decodedFirst.replace(/<[^>]*>/g, ' ')
  return decodeHtmlEntities(stripped).replace(/\s+/g, ' ').trim()
}

function stripAmbiguousTickerNoise(text) {
  return text
    .replace(/\(\s*(?:ĐTCK|TNCK|VNF|VNE|VS|BĐT|TTXVN|PLO|NLĐ|VOV|VTV|CAF|DNSE)\s*\)\s*[-–:]?/gi, ' ')
    .replace(/\b(?:TP\.?\s*HCM|TPHCM|thành phố\s+HCM|(?:tại|ở|khu vực|địa bàn|sân bay)\s+HCM)\b/gi, ' ')
    .replace(/\b(?:USD|EUR|JPY|CNY|GBP|AUD|SGD|KRW)\s*\/\s*VND\b/gi, ' ')
    .replace(/\bVND\s*\/\s*(?:USD|EUR|JPY|CNY|lượng|chỉ|kg|tấn|m2|cp)\b/gi, ' ')
    .replace(/(?:tỷ giá|đồng|tiền|tiết kiệm|lãi suất|huy động|triệu|tỷ|nghìn|ngàn|tài khoản|thanh toán|chi trả|mức)\s+VND\b/gi, ' ')
    .replace(/\b[\d.,]+\s*(?:nghìn|ngàn|triệu|tỷ)?\s*VND\b/gi, ' ')
    .replace(/\bSGI\s+Capital\b/gi, ' ')
    .replace(/(?:Sở\s+(?:GDCK|Giao dịch\s+chứng\s+khoán)\s+Việt\s+Nam\s*\(VNX\)|(?:lãnh đạo|chỉ số|rổ|quy định)\s+VNX|VNX[-\s]*(?:Index|Allshare|50))/gi, ' ')
}

function loadManifestMaps() {
  const validStocks = new Set()
  const companyMap = {}
  try {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    for (const it of manifest.items || []) {
      if (it.t) {
        const code = it.t.toUpperCase()
        validStocks.add(code)
        companyMap[code] = { name: it.n || '', px: typeof it.px === 'number' ? it.px : null }
      }
    }
  } catch (err) {
    console.warn('[sync-news] Không đọc được manifest:', err.message)
  }
  return { validStocks, companyMap }
}

function extractTickersFromText(text, validStocks) {
  if (!text) return []
  const found = new Set()
  const lower = text.toLowerCase()
  const cleaned = stripAmbiguousTickerNoise(text)

  const canAddExplicit = (t) =>
    /^[A-Z0-9]{3}$/.test(t) &&
    !IGNORED_TICKERS.has(t) &&
    (validStocks.size === 0 || validStocks.has(t))

  for (const [name, ticker] of Object.entries(COMPANY_NAME_MAP)) {
    if (lower.includes(name)) found.add(ticker)
  }
  for (const m of cleaned.matchAll(/[\(\[\{](?:(?:HOSE|HNX|UPCOM)\s*[:\-]\s*)?([A-Z0-9]{3})[\)\]\}]/g)) {
    const t = m[1].toUpperCase()
    if (canAddExplicit(t)) found.add(t)
  }
  for (const m of cleaned.matchAll(/(?:cổ phiếu|mã ck|mã cp|mã chứng khoán|mã|cp)\s*[:\-]?\s*([A-Z0-9]{3})(?![\p{L}\p{N}_])/giu)) {
    const t = m[1].toUpperCase()
    if (canAddExplicit(t)) found.add(t)
  }
  for (const m of cleaned.matchAll(/^([A-Z0-9]{3})\s*[:\-–]/g)) {
    const t = m[1].toUpperCase()
    if (canAddExplicit(t) && !AMBIGUOUS_TICKERS.has(t)) found.add(t)
  }
  if (validStocks.size > 0) {
    for (const m of cleaned.matchAll(/(?<![\p{L}\p{N}_])([A-Z0-9]{3})(?![\p{L}\p{N}_])/gu)) {
      const t = m[1].toUpperCase()
      if (validStocks.has(t) && !IGNORED_TICKERS.has(t) && !AMBIGUOUS_TICKERS.has(t)) {
        found.add(t)
      }
    }
  }
  return Array.from(found)
}

function isFinancialArticle(title, summary) {
  const combined = `${title} ${summary}`.toLowerCase()
  return !EXCLUDED_KEYWORDS.some((kw) => combined.includes(kw))
}

function classifyCategory(title, summary, defaultCat, tickers) {
  const combined = `${title} ${summary}`.toLowerCase()
  if (
    tickers.length > 0 ||
    combined.includes('nghị quyết hđqt') ||
    combined.includes('báo cáo tài chính') ||
    combined.includes('bctc') ||
    combined.includes('đại hội đồng cổ đông') ||
    combined.includes('đhcđ') ||
    combined.includes('công bố thông tin') ||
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

function parseRssXml(xmlText, source, validStocks) {
  const items = []
  for (const match of xmlText.matchAll(/<item[\s\S]*?<\/item>/gi)) {
    const itemXml = match[0]
    const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/title>/i)
    const title = cleanText(titleMatch ? titleMatch[1] || titleMatch[2] || '' : '')
    if (!title || title.length < 5) continue

    const linkMatch = itemXml.match(/<link>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/link>/i)
    let link = (linkMatch ? linkMatch[1] || linkMatch[2] || '' : '').trim()
    if (!link || !link.startsWith('http')) continue
    if (link.startsWith('http://vietstock.vn')) {
      link = link.replace('http://vietstock.vn', 'https://vietstock.vn')
    }

    const pubDateMatch = itemXml.match(/<pubDate>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/pubDate>/i)
    const rawDate = (pubDateMatch ? pubDateMatch[1] || pubDateMatch[2] || '' : '').trim()
    if (!rawDate) continue
    const parsed = new Date(rawDate)
    if (Number.isNaN(parsed.getTime())) continue
    const pubDate = new Date(Math.min(parsed.getTime(), Date.now())).toISOString()

    const descMatch =
      itemXml.match(/<description>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/description>/i) ||
      itemXml.match(/<content:encoded>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/content:encoded>/i)
    const summary = cleanText(descMatch ? descMatch[1] || descMatch[2] || '' : '')
    if (!isFinancialArticle(title, summary)) continue

    const tickers = extractTickersFromText(`${title} ${summary}`, validStocks)
    const category = classifyCategory(title, summary, source.defaultCategory, tickers)
    const id = `${source.name.toLowerCase().replace(/\s+/g, '')}-${crypto.createHash('md5').update(link).digest('hex')}`

    items.push({
      id,
      title,
      link,
      pubDate,
      source: source.name,
      ticker: tickers[0] || null,
      tickers,
      category,
      summary: summary.length > 280 ? summary.slice(0, 280) + '...' : summary,
    })
  }
  return items
}

async function fetchNewsSnapshot(validStocks) {
  const tasks = RSS_SOURCES.map(async (source) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      const res = await fetch(source.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
        signal: controller.signal,
      })
      if (!res.ok) return []
      const xml = await res.text()
      return parseRssXml(xml, source, validStocks)
    } catch {
      return []
    } finally {
      clearTimeout(timer)
    }
  })

  const settled = await Promise.allSettled(tasks)
  const rawAll = []
  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) rawAll.push(...r.value)
  }

  const seenLinks = new Set()
  const seenTitles = new Set()
  const minMs = Date.now() - MAX_NEWS_AGE_MS
  const unique = []

  for (const it of rawAll) {
    const ms = Date.parse(it.pubDate)
    if (Number.isNaN(ms) || ms < minMs) continue
    const cleanLink = it.link.split('?')[0].trim()
    const cleanTitle = it.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    if (seenLinks.has(cleanLink) || seenTitles.has(cleanTitle)) continue
    seenLinks.add(cleanLink)
    seenTitles.add(cleanTitle)
    unique.push(it)
  }

  unique.sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate))
  return unique.slice(0, MAX_SNAPSHOT_NEWS)
}

// === INSIDER ACTIONS SNAPSHOT ===
const POSITION_MAP = {
  'chairman of board': 'Chủ tịch HĐQT',
  'deputy chairman of board': 'Phó Chủ tịch HĐQT',
  'vice chairman of board': 'Phó Chủ tịch HĐQT',
  'board member': 'Thành viên HĐQT',
  'member of the bod': 'Thành viên HĐQT',
  'chief of executive officer': 'Tổng Giám đốc (CEO)',
  ceo: 'Tổng Giám đốc (CEO)',
  'general director': 'Tổng Giám đốc',
  'deputy ceo': 'Phó Tổng Giám đốc',
  'deputy general director': 'Phó Tổng Giám đốc',
  'chief accountant': 'Kế toán trưởng',
  'representative spokesman': 'Người đại diện CBTT',
  spokesman: 'Người đại diện CBTT',
  'control member': 'Thành viên Ban Kiểm soát',
  'head of supervisory board': 'Trưởng Ban Kiểm soát',
  'member of supervisory board': 'Thành viên Ban Kiểm soát',
  'supervisory board member': 'Thành viên Ban Kiểm soát',
  secretary: 'Thư ký HĐQT',
  'person related to': 'Người có liên quan',
  'related person': 'Người có liên quan',
  'major shareholder': 'Cổ đông lớn',
  'internal shareholder': 'Cổ đông nội bộ',
}

const TRANSACTION_MAP = {
  'registered to purchase': { vi: 'Đăng ký mua', action: 'BUY', isReg: true },
  'registered to sell': { vi: 'Đăng ký bán', action: 'SELL', isReg: true },
  purchased: { vi: 'Đã mua', action: 'BUY', isReg: false },
  sold: { vi: 'Đã bán', action: 'SELL', isReg: false },
  'stock right purchased': { vi: 'Đã mua quyền mua', action: 'BUY', isReg: false },
  'stock right sold': { vi: 'Đã bán quyền mua', action: 'SELL', isReg: false },
  'registered to purchase stock right': { vi: 'Đăng ký mua quyền mua', action: 'BUY', isReg: true },
  'registered to sell stock right': { vi: 'Đăng ký bán quyền mua', action: 'SELL', isReg: true },
}

function translatePosition(pos) {
  if (!pos || pos === '---' || !pos.trim()) return 'Người liên quan / Khác'
  const clean = pos.trim().toLowerCase()
  if (POSITION_MAP[clean]) return POSITION_MAP[clean]
  for (const [k, v] of Object.entries(POSITION_MAP)) {
    if (clean.includes(k)) return v
  }
  return pos
}

function translateTransaction(tx) {
  if (!tx) return { vi: 'Khác', action: 'OTHER', isReg: false }
  const clean = tx.trim().toLowerCase()
  if (TRANSACTION_MAP[clean]) return TRANSACTION_MAP[clean]
  if (clean.includes('purchase') || clean.includes('buy')) {
    return { vi: clean.includes('register') ? 'Đăng ký mua' : 'Đã mua', action: 'BUY', isReg: clean.includes('register') }
  }
  if (clean.includes('sell')) {
    return { vi: clean.includes('register') ? 'Đăng ký bán' : 'Đã bán', action: 'SELL', isReg: clean.includes('register') }
  }
  return { vi: tx, action: 'OTHER', isReg: false }
}

function formatVnDate(dateStr) {
  const parts = (dateStr || '').split('/')
  if (parts.length === 3) {
    return `${parts[1].padStart(2, '0')}/${parts[0].padStart(2, '0')}/${parts[2]}`
  }
  return dateStr || ''
}

async function fetchInsiderSnapshot(companyMap) {
  const STOCKBIZ_URL = 'http://en.stockbiz.vn/InsiderActionsStats.aspx'
  const CTRL_ID = 'ctl00_webPartManager_wp303436996_wp32423248_cbInsiderActions'

  const fetchPage = async (startIndex) => {
    const params = new URLSearchParams()
    params.append(`Cart_${CTRL_ID}_Callback_Param`, '')
    params.append(`Cart_${CTRL_ID}_Callback_Param`, '-1')
    params.append(`Cart_${CTRL_ID}_Callback_Param`, '1753-01-01')
    params.append(`Cart_${CTRL_ID}_Callback_Param`, '-1')
    params.append(`Cart_${CTRL_ID}_Callback_Param`, String(startIndex))

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      const res = await fetch(STOCKBIZ_URL, {
        method: 'POST',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36',
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Referer: STOCKBIZ_URL,
        },
        body: params.toString(),
        signal: controller.signal,
      })
      if (!res.ok) return ''
      return await res.text()
    } catch {
      return ''
    } finally {
      clearTimeout(timer)
    }
  }

  const pages = await Promise.all([fetchPage(0), fetchPage(20), fetchPage(40), fetchPage(60)])
  const items = []
  const seenIds = new Set()

  for (const html of pages) {
    if (!html) continue
    const trMatches = html.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || []
    for (const tr of trMatches) {
      const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
        m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      )
      if (tds.length < 6) continue
      const [rawDate, rawSymbol, rawName, rawPos, rawTx, rawShares] = tds
      if (rawDate.toLowerCase() === 'date' || rawSymbol.toLowerCase() === 'symbol' || !rawDate.includes('/')) continue
      const symbol = rawSymbol.toUpperCase().trim()
      if (!/^[A-Z0-9]{3,4}$/.test(symbol)) continue

      const shares = parseInt(rawShares.replace(/,/g, '').replace(/\./g, ''), 10) || 0
      const txInfo = translateTransaction(rawTx)
      const position = translatePosition(rawPos)
      const date = formatVnDate(rawDate)
      const info = companyMap[symbol]
      const price = info?.px ?? null
      const estimatedValue = price && shares > 0 ? parseFloat(((shares * (price * 1000)) / 1_000_000_000).toFixed(2)) : null
      const safeName = rawName.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 15)
      const id = `ia_${symbol}_${date.replace(/\//g, '')}_${shares}_${safeName}`

      if (seenIds.has(id)) continue
      seenIds.add(id)
      items.push({
        id,
        date,
        rawDate,
        symbol,
        companyName: info?.name || symbol,
        name: rawName,
        position,
        rawPosition: rawPos,
        transaction: txInfo.vi,
        rawTransaction: rawTx,
        actionType: txInfo.action,
        isRegistration: txInfo.isReg,
        shares,
        sharesFormatted: shares.toLocaleString('vi-VN'),
        price,
        estimatedValue,
      })
    }
  }
  return items
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8')
  fs.renameSync(tmpPath, filePath)
}

async function main() {
  const t0 = Date.now()
  const { validStocks, companyMap } = loadManifestMaps()

  const [newsItems, insiderItems] = await Promise.all([
    fetchNewsSnapshot(validStocks),
    fetchInsiderSnapshot(companyMap),
  ])

  if (newsItems.length > 0) {
    writeJsonAtomic(NEWS_SNAPSHOT_PATH, newsItems)
    const bySource = {}
    for (const n of newsItems) bySource[n.source] = (bySource[n.source] || 0) + 1
    console.log(`✅ [news_snapshot.json] Đã lưu ${newsItems.length} tin sạch:`, bySource)
  } else {
    console.warn('⚠️ [news_snapshot.json] Không lấy được tin mới — giữ nguyên snapshot cũ.')
  }

  if (insiderItems.length > 0) {
    writeJsonAtomic(INSIDER_SNAPSHOT_PATH, {
      updatedAt: new Date().toISOString(),
      count: insiderItems.length,
      items: insiderItems,
    })
    console.log(`✅ [insider_actions_snapshot.json] Đã lưu ${insiderItems.length} giao dịch nội bộ mới nhất.`)
  } else {
    console.warn('⚠️ [insider_actions_snapshot.json] Stockbiz không trả dữ liệu — giữ nguyên snapshot cũ (nếu có).')
  }

  console.log(`⏱️ Hoàn tất trong ${((Date.now() - t0) / 1000).toFixed(1)}s`)
}

main().catch((err) => {
  console.error('❌ [sync-news-snapshots] Lỗi:', err)
  process.exitCode = 1
})
