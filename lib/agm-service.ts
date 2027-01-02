import fs from 'fs'
import path from 'path'
import { marked } from 'marked'
import { ensureFreshR2Manifest, fetchR2Text, hasR2ManifestKey, listR2KeysByPrefix } from './r2-client'

export interface AgmSection {
  id: string
  number: number
  title: string
  shortTitle: string
  contentHtml: string
  rawMarkdown: string
  hasContent: boolean
  isQa?: boolean
  isCapitalIncrease?: boolean
}

export interface AgmReportData {
  ticker: string
  year: number
  title: string
  subtitle?: string
  hasReport: boolean
  isResolution?: boolean
  hasKtplInfo?: boolean
  sections: AgmSection[]
  availableYears: number[]
  ktplRate?: number | null // Tỷ lệ trích Quỹ khen thưởng & phúc lợi (%) theo Nghị quyết ĐHĐCĐ
  ktplVnd?: number | null
  stats: {
    hasQa: boolean
    hasCapitalIncrease: boolean
    tableCount: number
  }
}


const SHORT_TITLES: Record<number, string> = {
  1: '1. Kế hoạch & KQKD',
  2: '2. Phân phối LN & Cổ tức',
  3: '3. Thảo luận & Q&A',
  4: '4. Tăng vốn & ESOP',
}

function cleanMarkdownHeadingText(text: string): string {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/\\([\-*_#])/g, '$1')
    .replace(/\r/g, '')
    .trim()
}

function buildShortSectionTitle(num: number, rawTitle: string): string {
  if (SHORT_TITLES[num]) return SHORT_TITLES[num]
  const clean = cleanMarkdownHeadingText(rawTitle)
  const lower = clean.toLowerCase()
  if (/quản\s*trị|hđqt|nhân\s*sự|ban\s*kiểm\s*soát/.test(lower)) {
    return `${num}. Quản trị & HĐQT`
  }
  if (/ngành\s*nghề/.test(lower)) {
    return `${num}. Ngành nghề kinh doanh`
  }
  if (/tờ\s*trình|khác/.test(lower)) {
    return `${num}. Tờ trình trọng yếu khác`
  }
  const clipped = clean.length > 26 ? `${clean.slice(0, 24).trim()}…` : clean
  return `${num}. ${clipped || `Mục ${num}`}`
}

function stripAiPreamble(raw: string): string {
  const trimmed = raw.replace(/^\uFEFF/, '')
  const lines = trimmed.split('\n')
  const firstHeadingIdx = lines.findIndex((l) => /^#\s+/.test(l.trim()))
  if (firstHeadingIdx > 0 && firstHeadingIdx <= 10) {
    const preamble = lines.slice(0, firstHeadingIdx).join(' ').trim()
    if (
      /an analysis of|below is the detailed|structured report in vietnamese/i.test(preamble) ||
      /^(?:dưới\s*đây\s*là|dựa\s*trên\s*(?:toàn\s*bộ\s*)?tài\s*liệu|sau\s*đây\s*là|trên\s*đây\s*là|báo\s*cáo\s*(?:chi\s*tiết\s*)?(?:được\s*)?trích\s*xuất)/i.test(
        preamble
      )
    ) {
      return lines.slice(firstHeadingIdx).join('\n')
    }
  }
  return trimmed
}

function readBalancedBraces(src: string, openIdx: number): { content: string; endIdx: number } | null {
  if (src[openIdx] !== '{') return null
  let depth = 0
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) {
        return { content: src.slice(openIdx + 1, i), endIdx: i }
      }
    }
  }
  return null
}

function formatLatexExpression(expr: string): string {
  let out = expr.trim()

  // Ký hiệu toán học phổ biến (chạy TRƯỚC khi giải nén \text{} để tránh dính từ như \times\text{ACSR330})
  out = out
    .replace(/\\left\s*([(\[|])/g, '$1')
    .replace(/\\right\s*([)\]|])/g, '$1')
    .replace(/\\times(?![a-z])/g, ' × ')
    .replace(/\\cdot(?![a-z])/g, ' · ')
    .replace(/\\div(?![a-z])/g, ' ÷ ')
    .replace(/\\pm(?![a-z])/g, ' ± ')
    .replace(/\\approx(?![a-z])/g, ' ≈ ')
    .replace(/\\(?:le|leq)(?![a-z])/g, ' ≤ ')
    .replace(/\\(?:ge|geq)(?![a-z])/g, ' ≥ ')
    .replace(/\\(?:ne|neq)(?![a-z])/g, ' ≠ ')
    .replace(/\\(?:rightarrow|to)(?![a-z])/g, ' → ')
    .replace(/\\Rightarrow(?![a-z])/g, ' ⇒ ')
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')

  // Giải nén \text{...}, \mathrm{...}, \mathbf{...}, \textbf{...}, \textit{...}
  for (let pass = 0; pass < 4; pass++) {
    let changed = false
    out = out.replace(/\\(?:text|mathrm|mathbf|textbf|textit|operatorname)\s*\{([^{}]*)\}/g, (_m, inner) => {
      changed = true
      return inner
    })
    if (!changed) break
  }

  // Giải nén \frac{A}{B} (hỗ trợ ngoặc lồng)
  let fracGuard = 0
  while (out.includes('\\frac') && fracGuard < 10) {
    fracGuard++
    const idx = out.indexOf('\\frac')
    let cursor = idx + 5
    while (cursor < out.length && /\s/.test(out[cursor])) cursor++
    const num = readBalancedBraces(out, cursor)
    if (!num) break
    cursor = num.endIdx + 1
    while (cursor < out.length && /\s/.test(out[cursor])) cursor++
    const den = readBalancedBraces(out, cursor)
    if (!den) break
    const numStr = formatLatexExpression(num.content)
    const denStr = formatLatexExpression(den.content)
    const wrapNum = /\s|[+\-]/.test(numStr) ? `(${numStr})` : numStr
    const wrapDen = /\s|[+\-]/.test(denStr) ? `(${denStr})` : denStr
    out = out.slice(0, idx) + `${wrapNum} / ${wrapDen}` + out.slice(den.endIdx + 1)
  }

  // Chỉ số dưới / trên dạng _{...} và ^{...}
  out = out
    .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
    .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
    .replace(/([A-Za-z])_([A-Za-z0-9]{1,4})\b/g, '$1<sub>$2</sub>')

  // Dọn khoảng trắng thừa quanh dấu ngoặc và toán tử
  return out
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+%/g, '%')
    .trim()
}

function normalizeLatexInMarkdown(markdown: string): string {
  if (!markdown || (!markdown.includes('$') && !markdown.includes('\\times') && !markdown.includes('\\frac'))) {
    return markdown
  }

  // 1. Display math: $$...$$
  let result = markdown.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    const formatted = formatLatexExpression(inner)
    return `<span class="inline-block rounded-md bg-muted/60 px-2 py-0.5 font-mono text-[0.88em] font-medium text-foreground">${formatted}</span>`
  })

  // 2. Inline math: $...$ (tránh đụng tiền tệ như $100, $5.2M; chỉ chuyển khi có lệnh LaTeX hoặc biểu thức toán học rõ ràng)
  result = result.replace(/\$([^\n$]{2,180})\$/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed) return full
    const hasLatexCmd = /\\(?:times|frac|text|mathrm|mathbf|cdot|div|pm|approx|le|leq|ge|geq|ne|neq|rightarrow|to|%)/.test(trimmed)
    const hasSubSup = /[_^]\{[^}]+\}/.test(trimmed)
    const hasFormulaOp = /\d/.test(trimmed) && /[=×÷:]/.test(trimmed) && !/^\d[\d.,]*\s*(?:usd|tỷ|triệu|nghìn|k|m|b)?$/i.test(trimmed)
    if (!hasLatexCmd && !hasSubSup && !hasFormulaOp) {
      return full
    }
    return formatLatexExpression(trimmed)
  })

  // 3. Trường hợp hiếm lệnh \times hoặc \frac nằm trần ngoài dấu $
  result = result.replace(/\\times\b/g, '×').replace(/\\%/g, '%')

  return result
}

function formatMarkdownToHtml(markdown: string): string {
  const normalized = normalizeLatexInMarkdown(markdown)
  // Parse with marked
  let html = marked.parse(normalized, { gfm: true, breaks: true }) as string

  // Wrap tables with a responsive overflow container
  html = html.replace(
    /<table>/g,
    '<div class="agm-table-wrapper overflow-x-auto rounded-xl border border-border/80 my-4 shadow-2xs"><table>'
  )
  html = html.replace(/<\/table>/g, '</table></div>')

  return html
}

function stripMarkdownSyntax(md: string): string {
  return String(md || '')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/---+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function detectHasQa(bodyMarkdown: string): boolean {
  const plain = stripMarkdownSyntax(bodyMarkdown)
  if (plain.length < 40) return false
  const lower = plain.toLowerCase()

  // Các cụm từ khẳng định rõ ràng KHÔNG ghi nhận nội dung Q&A chi tiết trong tài liệu
  const hasNoQaPhrase =
    /(?:không\s+(?:có|ghi\s+nhận|phát\s+sinh|tìm\s+thấy|đề\s+cập|trình\s+bày|chứa)\s+(?:bất\s+kỳ\s+)?(?:chi\s+tiết\s+)?(?:danh\s+sách\s+)?(?:từng\s+cặp\s+)?(?:nội\s+dung\s+|thông\s+tin\s+)?(?:câu\s+hỏi|chất\s+vấn|thảo\s+luận|ý\s+kiến|q&a|phiên\s+hỏi|trao\s+đổi|phản\s+hồi)|không\s+có\s+cổ\s+đông\s+(?:nào\s+)?(?:đặt\s+câu\s+hỏi|phát\s+biểu|chất\s+vấn|có\s+ý\s+kiến|góp\s+ý)|chưa\s+có\s+(?:biên\s+bản|nội\s+dung\s+thảo\s+luận|q&a)|tài\s+liệu\s+(?:chỉ|không)\s+(?:bao\s+gồm|có|ghi\s+nhận)\s+(?:nội\s+dung\s+)?(?:q&a|thảo\s+luận|chất\s+vấn|biên\s+bản))/i.test(
      lower
    )

  if (hasNoQaPhrase && plain.length < 750) return false

  // Nếu có cấu trúc hỏi - đáp thực sự (cổ đông hỏi + lãnh đạo trả lời/giải đáp)
  const hasExplicitQaDialogue =
    /(?:câu\s*hỏi\s*\d*\s*[:.-]|cổ\s*đông\s*(?:đặt\s*câu\s*hỏi|hỏi|chất\s*vấn|kiến\s*nghị|góp\s*ý|đề\s*nghị)|hỏi\s*:\s*\S)/.test(lower) &&
    /(?:trả\s*lời|giải\s*đáp|chủ\s*tọa|ban\s*lãnh\s*đạo|hđqt\s*trả\s*lời|tgđ\s*trả\s*lời|đoàn\s*chủ\s*tịch)/.test(lower)
  if (hasExplicitQaDialogue) return true

  if (
    lower.includes('không có nội dung q&a') ||
    lower.includes('không ghi nhận nội dung q&a') ||
    lower.includes('không ghi nhận câu hỏi') ||
    lower.includes('không có ý kiến thảo luận')
  ) {
    return plain.length >= 750
  }

  return true
}

export function detectHasCapitalIncrease(bodyMarkdown: string): boolean {
  const plain = stripMarkdownSyntax(bodyMarkdown)
  if (plain.length < 40) return false
  const lower = plain.toLowerCase()

  // 1. Dấu hiệu định lượng cụ thể khẳng định CÓ phương án phát hành / tăng vốn / ESOP / trái phiếu chuyển đổi thực tế
  const hasConcreteIssuanceDetails =
    /(?:số\s*lượng\s*(?:cổ\s*phiếu|trái\s*phiếu)\s*(?:dự\s*kiến\s*)?(?:phát\s*hành|chào\s*bán)|tổng\s*giá\s*trị\s*(?:phát\s*hành|chào\s*bán)|vốn\s*điều\s*lệ\s*(?:dự\s*kiến\s*)?sau\s*(?:khi\s*)?(?:phát\s*hành|tăng\s*vốn)|giá\s*(?:chào\s*bán|phát\s*hành)\s*(?:dự\s*kiến)?\s*[:\s]+\d|tỷ\s*lệ\s*(?:phát\s*hành|thực\s*hiện\s*quyền)\s*[:\s]+\d|đối\s*tượng\s*(?:phát\s*hành|chào\s*bán)\s*[:\s]+(?:cổ\s*đông|cán\s*bộ|nhà\s*đầu\s*tư))/i.test(
      lower
    )

  // Trường hợp chỉ báo cáo hủy phương án cũ / đã hoàn tất năm cũ và năm nay không phát hành thêm
  const isCancellationOrPastOnly =
    /(?:hủy\s*bỏ\s*(?:thực\s*hiện\s*)?phương\s*án\s*(?:tăng\s*vốn|phát\s*hành)|không\s*triển\s*khai\s*đợt|đã\s*hoàn\s*tất\s*(?:toàn\s*bộ\s*)?đợt\s*phát\s*hành\s*(?:từ\s*)?(?:cuối\s*)?năm\s*202[345])/i.test(
      lower
    ) &&
    !/(?:thông\s*qua\s*(?:tờ\s*trình|phương\s*án)\s*(?:phát\s*hành|tăng\s*vốn|chào\s*bán|esop)\s*(?:năm\s*202[567]|mới)|số\s*lượng\s*(?:cổ\s*phiếu|trái\s*phiếu)\s*dự\s*kiến\s*phát\s*hành\s*[:\s]+\d|vốn\s*điều\s*lệ\s*dự\s*kiến\s*sau\s*(?:khi\s*)?phát\s*hành)/i.test(
      lower
    )

  if (hasConcreteIssuanceDetails && !isCancellationOrPastOnly) {
    return true
  }

  // 2. Đoạn mở đầu hoặc cả mục khẳng định KHÔNG có phương án tăng vốn / phát hành / ESOP
  const startsWithNo =
    /^(?:không\s*có\.?(?:\s|$)|(?:dựa\s*trên|trong)\s+[^.]{0,160}(?:không\s*có\.?|không\s*(?:trình|thực\s*hiện|ghi\s*nhận|đề\s*cập|phát\s*sinh)\s+(?:bất\s+kỳ\s+)?(?:kế\s*hoạch|phương\s*án|tờ\s*trình|nội\s*dung|chương\s*trình|đề\s*xuất)?\s*(?:tăng\s*vốn|phát\s*hành|esop|chào\s*bán)))/i.test(
      lower
    )

  const hasExplicitNoPlan =
    /(?:không\s+(?:có|trình|thực\s+hiện|ghi\s+nhận|đề\s+cập|phát\s+sinh)\s+(?:bất\s+kỳ\s+)?(?:kế\s+hoạch|phương\s+án|tờ\s+trình|nội\s+dung|chương\s+trình|đề\s+xuất)?\s*(?:tăng\s+vốn|phát\s+hành|esop|chào\s+bán)|chưa\s+có\s+(?:kế\s+hoạch|phương\s+án)\s+(?:tăng\s+vốn|phát\s+hành)|không\s+thực\s+hiện\s+(?:tăng\s+vốn|phát\s+hành)|giữ\s+nguyên\s+vốn\s+điều\s+lệ)/i.test(
      lower
    )

  if (isCancellationOrPastOnly) return false
  if (startsWithNo && plain.length < 950) return false
  if (hasExplicitNoPlan && plain.length < 850) return false

  // 3. Fallback: mục dài có bảng/số liệu tăng vốn thực sự
  const hasNumbersAndIssuance =
    /(?:phát\s*hành|chào\s*bán|esop|tăng\s*vốn\s*điều\s*lệ)/i.test(lower) &&
    /(?:\d[\d.,]*\s*(?:cổ\s*phiếu|cp|tỷ\s*đồng|triệu\s*cổ\s*phiếu|%))/.test(lower) &&
    !hasExplicitNoPlan

  return hasNumbersAndIssuance || plain.length >= 950
}

const EXTERNAL_DIR =
  process.platform === 'win32' && process.env.NODE_ENV !== 'production'
    ? 'D:\\hoc\\lap trinh\\tai-lieu-PDF\\ket_qua_trich_xuat'
    : ''

export function hasAgmReport(ticker: string, year = 2026): boolean {
  if (!ticker) return false
  const sym = ticker.toUpperCase().trim()
  const filePath = path.join(
    process.cwd(),
    'content',
    'agm',
    String(year),
    `${sym}_ChiTiet_AGM_${year}.md`
  )
  if (fs.existsSync(filePath)) return true

  if (EXTERNAL_DIR && fs.existsSync(EXTERNAL_DIR)) {
    const extPath = path.join(EXTERNAL_DIR, `${sym}_ChiTiet_AGM_${year}.md`)
    if (fs.existsSync(extPath)) return true
  }
  return hasR2ManifestKey(`content/agm/${year}/${sym}_ChiTiet_AGM_${year}.md`)
}

const _cachedAgmTickersMap = new Map<number, { list: string[]; time: number }>()

export function getAvailableAgmTickers(year = 2026): string[] {
  const now = Date.now()
  const cached = _cachedAgmTickersMap.get(year)
  if (cached && now - cached.time < 60000) {
    return cached.list
  }

  const tickerSet = new Set<string>()

  // 1. Thư mục nội bộ
  const dir = path.join(process.cwd(), 'content', 'agm', String(year))
  if (fs.existsSync(dir)) {
    fs.readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .forEach((f) => {
        const t = f.split('_')[0].toUpperCase()
        if (t) tickerSet.add(t)
      })
  }

  // 2. Thư mục nguồn tự động quét (chỉ trên máy dev Windows)
  if (EXTERNAL_DIR && fs.existsSync(EXTERNAL_DIR)) {
    try {
      const yearSuffix = `_AGM_${year}.md`
      fs.readdirSync(EXTERNAL_DIR)
        .filter((f) => f.endsWith(yearSuffix))
        .forEach((f) => {
          const t = f.split('_')[0].toUpperCase()
          if (t) tickerSet.add(t)
        })
    } catch {
      // ignore
    }
  }

  // 3. Fallback: quét từ R2 manifest
  for (const key of listR2KeysByPrefix(`content/agm/${year}/`)) {
    if (!key.endsWith('.md')) continue
    const t = path.basename(key).split('_')[0].toUpperCase()
    if (t) tickerSet.add(t)
  }

  const result = Array.from(tickerSet).sort((a, b) => a.localeCompare(b))
  _cachedAgmTickersMap.set(year, { list: result, time: now })
  return result
}

const AGM_REPORT_CACHE_MAX = 60
const AGM_REPORT_CACHE_TTL_MS = 5 * 60 * 1000
const _parsedAgmCache = new Map<string, { data: AgmReportData; time: number; mtimeMs?: number; yearsKey: string }>()

function getCachedAgmReport(cacheKey: string, mtimeMs: number | undefined, yearsKey: string): AgmReportData | null {
  const entry = _parsedAgmCache.get(cacheKey)
  if (!entry) return null
  const now = Date.now()
  if (now - entry.time > AGM_REPORT_CACHE_TTL_MS) {
    _parsedAgmCache.delete(cacheKey)
    return null
  }
  if (entry.yearsKey !== yearsKey) {
    _parsedAgmCache.delete(cacheKey)
    return null
  }
  if (mtimeMs !== undefined && entry.mtimeMs !== mtimeMs) {
    _parsedAgmCache.delete(cacheKey)
    return null
  }
  // Refresh LRU order
  _parsedAgmCache.delete(cacheKey)
  _parsedAgmCache.set(cacheKey, entry)
  return entry.data
}

function setCachedAgmReport(cacheKey: string, data: AgmReportData, mtimeMs: number | undefined, yearsKey: string): void {
  if (_parsedAgmCache.has(cacheKey)) {
    _parsedAgmCache.delete(cacheKey)
  } else if (_parsedAgmCache.size >= AGM_REPORT_CACHE_MAX) {
    const oldestKey = _parsedAgmCache.keys().next().value
    if (oldestKey) _parsedAgmCache.delete(oldestKey)
  }
  _parsedAgmCache.set(cacheKey, { data, time: Date.now(), mtimeMs, yearsKey })
}

function findLocalAgmYears(sym: string): Map<number, string> {
  const baseDir = path.join(process.cwd(), 'content', 'agm')
  const yearFileMap = new Map<number, string>()

  if (fs.existsSync(baseDir)) {
    const yearDirs = fs
      .readdirSync(baseDir)
      .filter((d) => fs.statSync(path.join(baseDir, d)).isDirectory() && !isNaN(Number(d)))
      .map(Number)
      .sort((a, b) => b - a)

    for (const y of yearDirs) {
      const p = path.join(baseDir, String(y), `${sym}_ChiTiet_AGM_${y}.md`)
      if (fs.existsSync(p)) {
        yearFileMap.set(y, p)
      }
    }
  }

  // Kiểm tra thêm thư mục EXTERNAL_DIR (chỉ máy dev Windows) và ưu tiên nếu mới nhất
  if (EXTERNAL_DIR && fs.existsSync(EXTERNAL_DIR)) {
    try {
      const extRegex = new RegExp(`^${sym}_ChiTiet_AGM_(\\d{4})\\.md$`, 'i')
      for (const f of fs.readdirSync(EXTERNAL_DIR)) {
        const m = f.match(extRegex)
        if (!m) continue
        const y = Number(m[1])
        yearFileMap.set(y, path.join(EXTERNAL_DIR, f))
      }
    } catch {
      // ignore
    }
  }

  return yearFileMap
}

export function getAgmReport(ticker: string, targetYear = 2026): AgmReportData | null {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()

  const localMap = findLocalAgmYears(sym)
  const availableYears = Array.from(localMap.keys()).sort((a, b) => b - a)
  if (availableYears.length === 0) {
    return null
  }

  const selectedYear = availableYears.includes(targetYear) ? targetYear : availableYears[0]
  const filePath = localMap.get(selectedYear)
  if (!filePath || !fs.existsSync(filePath)) {
    return null
  }

  const mtimeMs = fs.statSync(filePath).mtimeMs
  const yearsKey = availableYears.join(',')
  const cacheKey = `local:${sym}:${selectedYear}`
  const cached = getCachedAgmReport(cacheKey, mtimeMs, yearsKey)
  if (cached) return cached

  const raw = fs.readFileSync(filePath, 'utf-8')
  const parsed = parseAgmMarkdown(sym, selectedYear, availableYears, raw)
  setCachedAgmReport(cacheKey, parsed, mtimeMs, yearsKey)
  return parsed
}

export async function getAgmReportAsync(ticker: string, targetYear = 2026): Promise<AgmReportData | null> {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()

  const localMap = findLocalAgmYears(sym)
  const r2YearKeyMap = new Map<number, string>()

  const collectR2Years = () => {
    for (const key of listR2KeysByPrefix('content/agm/')) {
      const m = key.match(/^content\/agm\/(\d+)\/([^/]+)$/)
      if (!m) continue
      const y = Number(m[1])
      if (m[2].toUpperCase() === `${sym}_CHITIET_AGM_${y}.MD`) {
        r2YearKeyMap.set(y, key)
      }
    }
  }

  collectR2Years()
  if (localMap.size === 0 && r2YearKeyMap.size === 0) {
    await ensureFreshR2Manifest()
    collectR2Years()
  }

  const availableYears = Array.from(new Set([...localMap.keys(), ...r2YearKeyMap.keys()])).sort((a, b) => b - a)
  if (availableYears.length === 0) return null

  const selectedYear = availableYears.includes(targetYear) ? targetYear : availableYears[0]
  const yearsKey = availableYears.join(',')

  // 1. Ưu tiên file local nếu có cho năm được chọn
  const localFilePath = localMap.get(selectedYear)
  if (localFilePath && fs.existsSync(localFilePath)) {
    const mtimeMs = fs.statSync(localFilePath).mtimeMs
    const cacheKey = `local:${sym}:${selectedYear}`
    const cached = getCachedAgmReport(cacheKey, mtimeMs, yearsKey)
    if (cached) return cached

    const raw = fs.readFileSync(localFilePath, 'utf-8')
    const parsed = parseAgmMarkdown(sym, selectedYear, availableYears, raw)
    setCachedAgmReport(cacheKey, parsed, mtimeMs, yearsKey)
    return parsed
  }

  // 2. Fallback tải từ R2
  const r2Key = r2YearKeyMap.get(selectedYear)
  if (!r2Key) return null

  const cacheKey = `r2:${sym}:${selectedYear}`
  const cached = getCachedAgmReport(cacheKey, undefined, yearsKey)
  if (cached) return cached

  const raw = await fetchR2Text(r2Key)
  if (!raw) return null
  const parsed = parseAgmMarkdown(sym, selectedYear, availableYears, raw)
  setCachedAgmReport(cacheKey, parsed, undefined, yearsKey)
  return parsed
}

export function parseAgmMarkdown(
  sym: string,
  selectedYear: number,
  availableYears: number[],
  rawInput: string
): AgmReportData {
  const raw = stripAiPreamble(rawInput || '')
  const lines = raw.split('\n')

  // Extract title and subtitle (làm sạch ký tự Markdown thô **, \-)
  let title = `${sym} - Báo Cáo Chi Tiết ĐHĐCĐ Thường Niên Năm ${selectedYear}`
  let subtitle: string | undefined

  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    const l = lines[i].trim()
    if (l.startsWith('# ')) {
      title = cleanMarkdownHeadingText(l.replace(/^#\s+/, ''))
    } else if (l.startsWith('*(') && l.endsWith(')*')) {
      subtitle = cleanMarkdownHeadingText(l.slice(2, -2))
    }
  }

  // Phân biệt tài liệu đã có Nghị quyết/Biên bản vs Tài liệu họp/Dự thảo tờ trình
  const headerProbe = `${title} ${subtitle || ''} ${raw.slice(0, 1400)}`
  const isDraftOnly =
    /(?:tài\s*liệu\s*họp|dự\s*thảo|tờ\s*trình\s*đại\s*hội)/i.test(headerProbe) &&
    !/(?:nghị\s*quyết|biên\s*bản\s*(?:họp|đại\s*hội)|đã\s*(?:được\s*)?(?:biểu\s*quyết\s*)?thông\s*qua)/i.test(headerProbe)
  const isResolution = !isDraftOnly

  // Tách các Mục (hỗ trợ cả `## MỤC 1:` và `## **MỤC 1:...**`)
  const sectionRegex = /^##\s+(?:\*\*)?MỤC\s+(\d+)[:.\s]+([^\n]+)/gim
  const matches: { number: number; title: string; index: number }[] = []
  let match: RegExpExecArray | null

  while ((match = sectionRegex.exec(raw)) !== null) {
    matches.push({
      number: Number(match[1]),
      title: cleanMarkdownHeadingText(match[2]),
      index: match.index,
    })
  }

  const sections: AgmSection[] = []
  let hasQa = false
  let hasCapitalIncrease = false

  if (matches.length > 0) {
    for (let i = 0; i < matches.length; i++) {
      const current = matches[i]
      const nextIndex = i + 1 < matches.length ? matches[i + 1].index : raw.length
      const sectionRaw = raw.slice(current.index, nextIndex)

      // Bỏ dòng tiêu đề ## MỤC ...
      const firstLineBreak = sectionRaw.indexOf('\n')
      const bodyMarkdown = firstLineBreak !== -1 ? sectionRaw.slice(firstLineBreak + 1).trim() : ''

      const isQa = current.number === 3
      const isCap = current.number === 4

      if (isQa) {
        hasQa = detectHasQa(bodyMarkdown)
      }

      if (isCap) {
        hasCapitalIncrease = detectHasCapitalIncrease(bodyMarkdown)
      }

      sections.push({
        id: `muc-${current.number}`,
        number: current.number,
        title: `MỤC ${current.number}: ${current.title}`,
        shortTitle: buildShortSectionTitle(current.number, current.title),
        contentHtml: formatMarkdownToHtml(bodyMarkdown),
        rawMarkdown: bodyMarkdown,
        hasContent: bodyMarkdown.length > 0,
        isQa,
        isCapitalIncrease: isCap,
      })
    }
  } else {
    // Fallback cho các file biên bản gốc không dùng chuẩn `## MỤC X:` (VD: NDC)
    const fallbackHeadingRegex = /^#{1,2}\s+([^\n]+)/gm
    const fbMatches: { title: string; index: number }[] = []
    let fm: RegExpExecArray | null
    while ((fm = fallbackHeadingRegex.exec(raw)) !== null) {
      const cleaned = cleanMarkdownHeadingText(fm[1])
      // Bỏ qua tiêu đề đầu trang trùng title nếu ngay đầu file
      if (fm.index < 60 && cleaned === title) continue
      fbMatches.push({ title: cleaned, index: fm.index })
    }

    if (fbMatches.length > 0) {
      fbMatches.forEach((curr, idx) => {
        const nextIdx = idx + 1 < fbMatches.length ? fbMatches[idx + 1].index : raw.length
        const secRaw = raw.slice(curr.index, nextIdx)
        const firstLb = secRaw.indexOf('\n')
        const bodyMd = firstLb !== -1 ? secRaw.slice(firstLb + 1).trim() : ''
        if (!bodyMd) return
        const num = sections.length + 1
        const lowerTitle = curr.title.toLowerCase()
        const isQa = /thảo\s*luận|q&a|chất\s*vấn/.test(lowerTitle)
        const isCap = /tăng\s*vốn|esop|phát\s*hành/.test(lowerTitle)
        if (isQa && detectHasQa(bodyMd)) hasQa = true
        if (isCap && detectHasCapitalIncrease(bodyMd)) hasCapitalIncrease = true
        sections.push({
          id: `muc-${num}`,
          number: num,
          title: curr.title,
          shortTitle: buildShortSectionTitle(num, curr.title),
          contentHtml: formatMarkdownToHtml(bodyMd),
          rawMarkdown: bodyMd,
          hasContent: true,
          isQa,
          isCapitalIncrease: isCap,
        })
      })
    }

    if (sections.length === 0 && raw.trim().length > 0) {
      sections.push({
        id: 'muc-1',
        number: 1,
        title: `Nội dung chi tiết ĐHĐCĐ ${selectedYear}`,
        shortTitle: '1. Nội dung chi tiết',
        contentHtml: formatMarkdownToHtml(raw.trim()),
        rawMarkdown: raw.trim(),
        hasContent: true,
      })
    }
  }

  // Đếm chính xác số lượng bảng HTML đã được render (tránh đếm nhầm số cột |---|)
  const tableCount = sections.reduce(
    (sum, sec) => sum + (sec.contentHtml.match(/<table\b/gi) || []).length,
    0
  )

  const agmKtpl = getAgmKtplInfo(sym, selectedYear)
  let ktplRate = agmKtpl?.ktplRate ?? null
  let ktplVnd = agmKtpl?.ktplVnd ?? null

  // Fallback: nếu chưa có trong snapshot (hoặc xem năm khác), bóc tách trực tiếp on-the-fly từ nội dung markdown
  if (ktplRate === null && raw) {
    const extracted = extractKtplFromMarkdown(raw, sym, selectedYear)
    if (extracted !== null) {
      ktplRate = extracted.rate
      ktplVnd = extracted.ktplVnd ?? null
      if (agmKtplCache && selectedYear === 2026) {
        agmKtplCache[sym] = { ticker: sym, year: selectedYear, ktplRate, ktplVnd }
      }
    }
  }

  return {
    ticker: sym,
    year: selectedYear,
    title,
    subtitle,
    hasReport: true,
    isResolution,
    hasKtplInfo: ktplRate !== null,
    sections,
    availableYears,
    ktplRate,
    ktplVnd,
    stats: {
      hasQa,
      hasCapitalIncrease,
      tableCount,
    },
  }
}

function parseThousand(str: string): number | null {
  if (!str) return null
  const clean = str.replace(/[*_~()$\\]/g, '').trim()
  if (clean === '' || clean === '-') return null
  const commas = (clean.match(/,/g) || []).length
  const dots = (clean.match(/\./g) || []).length
  if (commas > 1 && dots <= 1) return parseFloat(clean.replace(/,/g, ''))
  return parseFloat(clean.replace(/\./g, '').replace(',', '.'))
}

function splitPlanForYear(targetText: string, agmYear: number): string {
  const prevYear = agmYear - 1
  const headingRegex = new RegExp(
    `\\n#{3,4}\\s+(?![^\\n]*\\b2\\.1\\b)(?![^\\n]*\\b${prevYear}\\b)[^\\n]*(?:kế\\s*hoạch|dự\\s*kiến|bảng\\s*2)[^\\n]*${agmYear}[^\\n]*`,
    'gi'
  )
  const match = headingRegex.exec(targetText)
  if (match) {
    return targetText.slice(0, match.index)
  }
  return targetText
}

function stripFundBalanceSections(targetText: string): string {
  return targetText.replace(
    /\n#{3,4}\s+(?:bảng\s*)?(?:tình\s*hình\s*(?:số\s*dư\s*)?(?:các\s*)?quỹ|số\s*dư\s*(?:các\s*)?quỹ|biến\s*động\s*(?:các\s*)?quỹ)[\s\S]*?(?=\n#{2,4}\s+|$)/gi,
    ''
  )
}

export function extractKtplFromMarkdown(
  content: string,
  ticker = '',
  agmYear = 2026
): { rate: number; method: string; ktplVnd: number | null; lnstVnd: number | null } | null {
  const prevYear = agmYear - 1
  const prevPrevYear = agmYear - 2
  let targetText = content
  // Hỗ trợ cả `## MỤC 2:` và `## **MỤC 2:...**`
  const m2Match = content.match(/##\s+(?:\*\*)?MỤC\s+2[:.\s]+([\s\S]*?)(?=##\s+(?:\*\*)?MỤC\s+\d|$)/i)
  if (m2Match) targetText = m2Match[1]

  // Tách phần kế hoạch năm tới (agmYear) và bảng biến động số dư quỹ
  let currentYearText = splitPlanForYear(targetText, agmYear)
  currentYearText = stripFundBalanceSections(currentYearText)
  const lines = currentYearText.split('\n')

  // Detect unit
  const isTrieuDong = /triệu\s*đồng|trđ|\(trđ\)/i.test(currentYearText)
  const isTyDong = /tỷ\s*đồng|\(tỷ\s*đồng\)/i.test(currentYearText)
  const minVal = isTyDong ? 0.001 : isTrieuDong ? 0.5 : 100000
  const minLnstVal = isTyDong ? 0.1 : isTrieuDong ? 50 : 100000000

  // Track header columns
  let headerCols: string[] | null = null
  let thucHienColIdx = -1

  for (const line of lines) {
    if (!line.includes('|')) continue
    const cols = line.split('|').map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1)
    if (cols.some((c) => /chỉ\s*tiêu|nội\s*dung|thuyết\s*minh|khoản\s*mục/i.test(c))) {
      headerCols = cols
      thucHienColIdx = cols.findIndex((c) => /thực\s*hiện/i.test(c) && !/tỷ\s*lệ|%/i.test(c))
      break
    }
  }

  function isNoteCol(idx: number, cellText: string): boolean {
    if (headerCols && headerCols[idx] && /ghi\s*chú|diễn\s*giải|căn\s*cứ|quy\s*định|giải\s*trình/i.test(headerCols[idx])) return true
    if (/^trong\s*đó:|^căn\s*cứ:|^theo\s*nđ/i.test(cellText.replace(/[*_~]/g, '').trim())) return true
    return false
  }

  const prevPrevYearRegex = new RegExp(`chưa\\s*phân\\s*phối\\s*trên\\s*bctc|năm\\s*${prevPrevYear}|năm\\s*trước|đầu\\s*năm`, 'i')
  const prevYearMatchRegex = new RegExp(`${prevYear}|năm\\s*nay|phát\\s*sinh|thực\\s*hiện`, 'i')
  const planYearExcludeRegex = new RegExp(`chưa\\s*phân\\s*phối\\s*trên\\s*bctc|năm\\s*${prevPrevYear}|năm\\s*trước|đầu\\s*năm|kế\\s*hoạch\\s*${agmYear}`, 'i')
  const planRowExcludeRegex = new RegExp(`kế\\s*hoạch\\s*${agmYear}|dự\\s*kiến\\s*${agmYear}`, 'i')

  let lnst: number | null = null
  for (const line of lines) {
    if (!line.includes('|')) continue
    const cols = line.split('|').map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1)
    if (cols.length < 2) continue

    let nameCol = cols[1] || ''
    if (cols[0] && (cols[0].length > 10 || /^(Lợi\s*nhuận|Trích|Quỹ|Doanh\s*thu|Cổ\s*tức|Tổng|Chỉ\s*tiêu|Nội\s*dung)/i.test(cols[0].replace(/[*_~]/g, '').trim()))) {
      nameCol = cols[0]
    }

    if (/^[\d.*-]*\s*trích|^[\d.*-]*\s*quỹ|chi\s*trả\s*cổ\s*tức|chia\s*cổ\s*tức/i.test(nameCol)) continue
    if (prevPrevYearRegex.test(line)) continue

    if (/lợi\s*nhuận\s*sau\s*thuế|lnst/i.test(nameCol) && prevYearMatchRegex.test(line)) {
      const vals: number[] = []
      for (let i = 0; i < cols.length; i++) {
        if (cols[i] === nameCol || isNoteCol(i, cols[i])) continue
        const c = cols[i]
        if (/^(triệu\s*đồng|đồng|tỷ\s*đồng|vnđ|%|đvt)$/i.test(c.replace(/[*_~]/g, '').trim())) continue
        const numMatches = [...c.matchAll(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/g)]
        for (const m of numMatches) {
          const v = parseThousand(m[0])
          if (v !== null && v > minLnstVal && !c.includes('%')) vals.push(v)
        }
      }
      if (vals.length > 0) {
        if (thucHienColIdx !== -1 && cols[thucHienColIdx]) {
          const m = cols[thucHienColIdx].match(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/)
          if (m) {
            const v = parseThousand(m[0])
            if (v && v > minLnstVal) {
              lnst = v
              break
            }
          }
        }
        if (/kế\s*hoạch.*thực\s*hiện/i.test(currentYearText) && vals.length >= 2) {
          lnst = vals[1]
        } else {
          lnst = vals[vals.length - 1]
        }
        break
      }
    }
  }

  if (!lnst) {
    for (const line of lines) {
      if (!line.includes('|')) continue
      const cols = line.split('|').map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1)
      if (cols.length < 2) continue

      let nameCol = cols[1] || ''
      if (cols[0] && (cols[0].length > 10 || /^(Lợi\s*nhuận|Trích|Quỹ|Doanh\s*thu|Cổ\s*tức|Tổng|Chỉ\s*tiêu|Nội\s*dung)/i.test(cols[0].replace(/[*_~]/g, '').trim()))) {
        nameCol = cols[0]
      }

      if (/^[\d.*-]*\s*trích|^[\d.*-]*\s*quỹ|chi\s*trả\s*cổ\s*tức|chia\s*cổ\s*tức/i.test(nameCol)) continue
      if (planYearExcludeRegex.test(line)) continue

      if (/lợi\s*nhuận\s*sau\s*thuế|lnst|lợi\s*nhuận\s*được\s*phân\s*phối|lợi\s*nhuận\s*(?:thực\s*hiện\s*)?phân\s*phối|lợi\s*nhuận\s*sử\s*dụng\s*để\s*phân\s*phối|tổng\s*lợi\s*nhuận\s*phân\s*phối/i.test(nameCol)) {
        const vals: number[] = []
        for (let i = 0; i < cols.length; i++) {
          if (cols[i] === nameCol || isNoteCol(i, cols[i])) continue
          const c = cols[i]
          if (/^(triệu\s*đồng|đồng|tỷ\s*đồng|vnđ|%|đvt)$/i.test(c.replace(/[*_~]/g, '').trim())) continue
          const numMatches = [...c.matchAll(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/g)]
          for (const m of numMatches) {
            const v = parseThousand(m[0])
            if (v !== null && v > minLnstVal && !c.includes('%')) vals.push(v)
          }
        }
        if (vals.length > 0) {
          if (thucHienColIdx !== -1 && cols[thucHienColIdx]) {
            const m = cols[thucHienColIdx].match(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/)
            if (m) {
              const v = parseThousand(m[0])
              if (v && v > minLnstVal) {
                lnst = v
                break
              }
            }
          }
          if (/kế\s*hoạch.*thực\s*hiện/i.test(currentYearText) && vals.length >= 2) {
            lnst = vals[1]
          } else {
            lnst = vals[vals.length - 1]
          }
          break
        }
      }
    }
  }

  // Fallback LNST if still null
  if (!lnst) {
    for (const line of lines) {
      if (!line.includes('|')) continue
      const cols = line.split('|').map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1)
      if (cols.length < 2) continue
      let nameCol = cols[1] || ''
      if (cols[0] && (cols[0].length > 10 || /^(Lợi\s*nhuận|Trích|Quỹ|Doanh\s*thu|Cổ\s*tức|Tổng|Chỉ\s*tiêu|Nội\s*dung)/i.test(cols[0].replace(/[*_~]/g, '').trim()))) {
        nameCol = cols[0]
      }
      if (/lợi\s*nhuận\s*sau\s*thuế\s*chưa\s*phân\s*phối\s*lũy\s*kế|lợi\s*nhuận\s*sau\s*thuế\s*dùng\s*để\s*trích/i.test(nameCol)) {
        for (let i = 0; i < cols.length; i++) {
          if (cols[i] === nameCol || isNoteCol(i, cols[i])) continue
          const c = cols[i]
          const numMatches = [...c.matchAll(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/g)]
          for (const m of numMatches) {
            const v = parseThousand(m[0])
            if (v !== null && v > minLnstVal && !c.includes('%')) {
              lnst = v
              break
            }
          }
          if (lnst) break
        }
        if (lnst) break
      }
    }
  }

  const nonShareholderRegex = /(khen\s*thưởng|phúc\s*lợi|ktpl|quỹ\s*thưởng|trích\s*thưởng|thưởng\s*(?:cho\s*)?(?:ban\s*)?(?:bgđ|bđh|hđqt|bks|ubkt|nql|tgđ|giám\s*đốc|điều\s*hành|quản\s*lý|kiểm\s*soát|cán\s*bộ|nhân\s*viên|lao\s*động|chủ\s*chốt|người\s*quản\s*lý)|thưởng\s*(?:do\s*)?(?:hoàn\s*thành|vượt|hiệu\s*quả)|thưởng\s*(?:hội\s*đồng\s*quản\s*trị|ban\s*kiểm\s*soát|ban\s*giám\s*đốc|ban\s*điều\s*hành|thành\s*viên)|thù\s*lao\s*hđqt|thù\s*lao\s*(?:hội\s*đồng\s*quản\s*trị|bks|ban\s*kiểm\s*soát|ubkt)|công\s*tác\s*xã\s*hội|từ\s*thiện|an\s*sinh\s*xã\s*hội)/i
  const pureEquityRegex = /^(?:trích\s*(?:lập\s*)?)?(quỹ\s*đầu\s*tư\s*phát\s*triển|quỹ\s*đtpt|quỹ\s*dự\s*trữ|quỹ\s*dự\s*phòng|cổ\s*tức|cổ\s*phiếu\s*thưởng|thưởng\s*bằng\s*cổ\s*phiếu|lợi\s*nhuận\s*(?:còn\s*lại|chưa\s*(?:phân\s*phối|chia)|chuyển\s*sang|để\s*lại|năm\s*trước)|lnst\s*còn\s*lại)/i

  function getSttLevel(stt: string, nameCol: string, line: string): number {
    if (/trong\s*đó/i.test(line) || /trong\s*đó/i.test(nameCol)) return 99
    const clean = (stt || '').replace(/[*_~]/g, '').trim()
    const cleanName = (nameCol || '').replace(/[*_~]/g, '').trim()
    if (/^\+/.test(clean) || /^\+/.test(cleanName)) return 4
    if (/^[-–—•]/.test(cleanName)) return 3
    if (!clean || clean === '') return 99
    if (/^\d+$/.test(clean) || /^[IVXLCDM]+$/i.test(clean) || /^[A-Z]$/.test(clean)) return 1
    if (/^\d+\.\d+$/.test(clean) || /^[a-z]$/.test(clean)) return 2
    if (/^[-–—•]/.test(clean)) return 2
    if (/^\d+\.\d+\.\d+/.test(clean)) return 3
    if (/^[a-z]\d+/.test(clean)) return 3
    return 2
  }

  const items: { text: string; vnd: number | null; pct: number | null; level: number }[] = []
  const seenLines = new Set<string>()
  let activeParentLevel: number | null = null
  let activeCombinedLevel: number | null = null
  let hasExplicitZeroRow = false

  for (const line of lines) {
    if (!line.includes('|')) continue
    if (planRowExcludeRegex.test(line)) continue

    const cols = line.split('|').map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1)
    if (cols.length < 2) continue

    let rawStt = cols[0] || ''
    let nameCol = cols[1] || ''
    let valueColumns = cols.slice(2)

    if (cols[0] && (cols[0].length > 10 || /^(Lợi\s*nhuận|Trích|Quỹ|Doanh\s*thu|Cổ\s*tức|Tổng|Chỉ\s*tiêu|Nội\s*dung)/i.test(cols[0].replace(/[*_~]/g, '').trim()))) {
      nameCol = cols[0]
      rawStt = ''
      valueColumns = cols.slice(1)
    }

    const level = getSttLevel(rawStt, nameCol, line)

    if (activeParentLevel !== null && level <= activeParentLevel) {
      activeParentLevel = null
    }
    const cleanName = nameCol.replace(/[*_~]/g, '').trim()
    if (activeCombinedLevel !== null && level <= activeCombinedLevel && !/^[-–—•+]/.test(cleanName)) {
      activeCombinedLevel = null
    }

    if (!nonShareholderRegex.test(cleanName) && /lợi\s*nhuận\s*sau\s*thuế|lnst|doanh\s*thu/i.test(cleanName)) continue

    if (!nonShareholderRegex.test(cleanName)) {
      if (!nonShareholderRegex.test(line) || pureEquityRegex.test(cleanName)) continue
    } else {
      if (pureEquityRegex.test(cleanName)) continue
    }

    if (activeParentLevel !== null && level > activeParentLevel) {
      continue
    }
    if (activeCombinedLevel !== null) {
      const isSubOfCombined = level > activeCombinedLevel ||
                              /^[-–—•+]/.test(cleanName) ||
                              /^[-–—•+]/.test(rawStt.replace(/[*_~]/g, '').trim()) ||
                              /trong\s*đó/i.test(line) ||
                              /%\s*(?:quỹ\s*)?ktpl/i.test(line)
      if (isSubOfCombined) {
        continue
      }
    }

    if (/tán\s*thành|thông\s*qua|biểu\s*quyết/i.test(line) && !/lnst|lợi\s*nhuận|tháng\s*lương/i.test(line)) {
      continue
    }

    const cleanKey = line.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/g, '').slice(0, 25)
    if (seenLines.has(cleanKey)) continue
    seenLines.add(cleanKey)

    const valueColsText = valueColumns.join(' | ')
    const isZeroRow = /(?:^|[^\d.,])0+(?:[.,]0+)?\s*%|\b0\s*(?:đồng|vnđ)|\b0\s*\(|không\s*trích|chưa\s*trích/i.test(valueColsText) ||
                      (valueColumns.length > 0 && valueColumns.every((c) => {
                        const cl = c.replace(/[*_~]/g, '').trim()
                        return cl === '0' || cl === '0,0' || cl === '0.0' || cl === '-' || /(?:^|[^\d.,])0+(?:[.,]0+)?\s*%/.test(cl)
                      }))

    if (isZeroRow) {
      hasExplicitZeroRow = true
      items.push({ text: line.trim(), vnd: 0, pct: 0, level })
      continue
    }

    const vals: number[] = []
    for (let i = 0; i < cols.length; i++) {
      if (cols[i] === nameCol || isNoteCol(i, cols[i])) continue
      const c = cols[i]
      if (/^(triệu\s*đồng|đồng|tỷ\s*đồng|vnđ|%|đvt)$/i.test(c.replace(/[*_~]/g, '').trim())) continue
      if (/^\s*\d+\s*tháng/i.test(c.replace(/[*_~]/g, '').trim())) continue

      const numMatches = [...c.matchAll(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/g)]
      for (const m of numMatches) {
        const idx = c.indexOf(m[0])
        const after = c.slice(idx + m[0].length, idx + m[0].length + 10)
        if (/^\s*tháng/i.test(after)) continue

        const val = parseThousand(m[0])
        if (val !== null && val >= minVal) {
          if (c.includes('%') && val <= 100 && !c.toLowerCase().includes('tỷ') && !c.toLowerCase().includes('triệu')) {
            continue
          }
          vals.push(val)
        }
      }
    }

    const pctMatch = valueColsText.match(/(?:~|\s|=)?([*_~]*\d+(?:[.,]\d+)?)[*_~]*\s*%/i)
    let pct: number | null = null
    if (pctMatch && !/tán\s*thành|thông\s*qua|biểu\s*quyết/i.test(valueColsText)) {
      const p = parseThousand(pctMatch[1])
      if (p !== null && p <= 100) pct = p
    }
    // Fallback: tỷ lệ % ghi ngay trong tên khoản mục, VD: "Quỹ khen thưởng và phúc lợi (5%)"
    if (pct === null) {
      const namePctMatch = cleanName.match(/\(\s*(\d+(?:[.,]\d+)?)\s*%(?:\s*(?:\/|\s)?\s*(?:lnst|lợi\s*nhuận\s*sau\s*thuế))?\s*\)/i)
      if (namePctMatch) {
        const p = parseThousand(namePctMatch[1])
        if (p !== null && p > 0 && p <= 100) pct = p
      }
    }

    let vnd: number | null = null
    if (vals.length > 0) {
      if (thucHienColIdx !== -1 && cols[thucHienColIdx]) {
        const m = cols[thucHienColIdx].match(/\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\b/)
        if (m) {
          const v = parseThousand(m[0])
          if (v && v >= minVal) vnd = v
        }
      }
      if (vnd === null) {
        if (/kế\s*hoạch.*thực\s*hiện/i.test(currentYearText) && vals.length >= 2) {
          vnd = vals[1]
        } else {
          vnd = vals[vals.length - 1]
        }
      }
    }

    if (vnd !== null || pct !== null) {
      items.push({ text: line.trim(), vnd, pct, level })
      const isCombinedKtpl = /(?:khen\s*thưởng.*phúc\s*lợi|phúc\s*lợi.*khen\s*thưởng|ktpl)/i.test(cleanName)
      if (isCombinedKtpl) {
        activeCombinedLevel = level
      }
      if (level < 99) {
        activeParentLevel = level
      }
    }
  }

  let totalVnd = 0
  let totalPct = 0
  let positiveCount = 0
  items.forEach((it) => {
    if (it.vnd) {
      totalVnd += it.vnd
      positiveCount++
    }
    if (it.pct) {
      totalPct += it.pct
      positiveCount++
    }
  })

  if (positiveCount === 0 && hasExplicitZeroRow) {
    return { rate: 0, method: 'table_zero', ktplVnd: 0, lnstVnd: lnst }
  }

  if (lnst && totalVnd > 0 && totalVnd < lnst) {
    const rate = Math.round((totalVnd / lnst) * 10000) / 100
    return {
      rate,
      method: 'table_vnd_sum',
      ktplVnd: totalVnd,
      lnstVnd: lnst,
    }
  }

  if (totalPct > 0 && totalPct <= 100) {
    return {
      rate: Math.round(totalPct * 100) / 100,
      method: 'table_pct_sum',
      ktplVnd: totalVnd > 0 ? totalVnd : null,
      lnstVnd: lnst ?? null,
    }
  }

  const patterns = [
    /(?:tỷ\s*lệ\s*trích\s*(?:lập\s*)?(?:quỹ\s*)?(?:khen\s*thưởng\s*(?:[,/&\-–—]|và)?\s*phúc\s*lợi|ktpl)|quỹ\s*khen\s*thưởng\s*(?:[,/&\-–—]|và)?\s*phúc\s*lợi)[^:\n*]{0,80}[:*]+\s*(?:(?:có\s*)?trích[^*\d\n]{0,30})?(?:\*\*)?([0-9]+(?:[.,][0-9]+)?)\s*%(?:\*\*)?/i,
    /(?:khen\s*thưởng\s*(?:[,/&\-–—]|và)?\s*phúc\s*lợi|ktpl)[^\n]{0,120}?(?:chiếm|tương\s*đương|tương\s*ứng)\s*(?:khoảng|~)?\s*(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%(?:\*\*)?/i,
    /\(\s*(?:tương\s*đương|tương\s*ứng|chiếm)\s*(?:khoảng|~)?\s*(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%\s*(?:\*\*)?\s*lnst/i,
    /(?:khen\s*thưởng\s*[,/&]?\s*phúc\s*lợi|ktpl)\s*\(\s*(?:tỷ\s*lệ\s*)?(?:\*\*)?0?(\d+(?:[.,]\d+)?)\s*%\s*(?:\/|\s)?\s*lnst(?:\*\*)?\s*\)/i,
    /(?:trích|trích\s*lập)\s*(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%(?:\*\*)?\s*(?:trên\s*)?(?:lnst|lợi\s*nhuận\s*sau\s*thuế)[^\n]{0,80}?(?:khen\s*thưởng|phúc\s*lợi|ktpl)/i,
    /(?:khen\s*thưởng\s*[,/&]?\s*phúc\s*lợi|ktpl)[^\n]{0,50}?\(\s*(\d+(?:[.,]\d+)?)\s*%\s*\)/i,
    /trích\s*(?:lập\s*)?(?:quỹ\s*)?(?:khen\s*thưởng\s*(?:[,/&\-–—]|và)?\s*phúc\s*lợi|ktpl)[^\n]{0,80}?(?:trích\s*)?(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%(?:\*\*)?\s*(?:trên\s*)?(?:lnst|lợi\s*nhuận\s*sau\s*thuế)/i,
    /trích\s*(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%(?:\*\*)?\s*trên\s*lợi\s*nhuận\s*sau\s*thuế[^\n]{0,60}?(?:khen\s*thưởng|phúc\s*lợi|ktpl)/i,
    /quỹ\s*khen\s*thưởng[^\n]{0,40}?trích\s*(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%(?:\*\*)?/i,
    /quỹ\s*phúc\s*lợi[^\n]{0,40}?trích\s*(?:\*\*)?(\d+(?:[.,]\d+)?)\s*%(?:\*\*)?/i,
  ]

  for (const pat of patterns) {
    const m = targetText.match(pat)
    if (m) {
      const val = parseThousand(m[1])
      if (val !== null && val <= 100) return { rate: val, method: 'direct_regex', ktplVnd: null, lnstVnd: lnst }
    }
  }

  if (
    /(?:không|chưa)\s*(?:thực\s*hiện\s*)?trích\s*(?:lập\s*)?(?:các\s*)?(?:quỹ\s*)?(?:này|khen\s*thưởng|phúc\s*lợi|ktpl)/i.test(targetText) ||
    /không\s*có\s*(?:báo\s*cáo\s*)?trích\s*lập\s*(?:riêng\s*)?(?:quỹ\s*)?(?:khen\s*thưởng|phúc\s*lợi|ktpl)/i.test(targetText) ||
    /không\s*trích\s*(?:lập\s*)?quỹ\s*ktpl/i.test(targetText) ||
    /tỷ\s*lệ\s*trích\s*lập\s*các\s*quỹ\s*khen\s*thưởng\s*phúc\s*lợi[^\n]{0,60}?0%/i.test(targetText) ||
    /không\s*trích\s*(?:lập\s*)?(?:các\s*)?quỹ/i.test(targetText)
  ) {
    return { rate: 0, method: 'no_fund_text', ktplVnd: 0, lnstVnd: lnst }
  }

  for (const line of lines) {
    if (!line.includes('|')) continue
    if (!/khen\s*thưởng|ktpl|phúc\s*lợi/i.test(line)) continue
    if (/\|\s*0\s*\|/i.test(line) || /\|\s*0\s*vnđ/i.test(line) || /\|\s*\*\*0\*\*\s*\|/i.test(line) || /\|\s*0%\s*\|/i.test(line) || /\|\s*0%\s*\([^)]*\)\s*\|/i.test(line) || /\|\s*\*\*0%\s*\([^)]*\)\*\*\s*\|/i.test(line) || /\|\s*\*\*0%\*\*\s*\|/i.test(line) || /\|\s*0\s*\(/i.test(line)) {
      return { rate: 0, method: 'table_zero', ktplVnd: 0, lnstVnd: lnst }
    }
  }

  if (/(?:không|chưa)\s*(?:thực\s*hiện\s*)?trích\s*(?:lập\s*)?(?:quỹ\s*)?(?:khen\s*thưởng|phúc\s*lợi|ktpl)/i.test(content)) {
    return { rate: 0, method: 'doc_no_fund', ktplVnd: 0, lnstVnd: null }
  }

  return null
}

let agmKtplCache: Record<string, { ticker: string; year: number; ktplRate: number; ktplVnd: number | null }> | null = null

export function getAllAgmKtpl(): Record<string, { ticker: string; year: number; ktplRate: number; ktplVnd: number | null }> {
  if (process.env.NODE_ENV === 'production' && agmKtplCache) return agmKtplCache
  const snapPath = path.join(process.cwd(), 'data', 'agm_ktpl_snapshot.json')
  if (fs.existsSync(snapPath)) {
    try {
      agmKtplCache = JSON.parse(fs.readFileSync(snapPath, 'utf-8'))
      return agmKtplCache || {}
    } catch {
      // ignore
    }
  }
  return {}
}

export function getAgmKtplInfo(ticker: string, year = 2026) {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()
  const map = getAllAgmKtpl()
  if (map[sym] && map[sym].year === year) return map[sym]

  // On-the-fly extract from file if not in snapshot (or requesting another year)
  const filePath = path.join(process.cwd(), 'content', 'agm', String(year), `${sym}_ChiTiet_AGM_${year}.md`)
  const extPath = EXTERNAL_DIR ? path.join(EXTERNAL_DIR, `${sym}_ChiTiet_AGM_${year}.md`) : ''
  const targetFile = fs.existsSync(filePath) ? filePath : extPath && fs.existsSync(extPath) ? extPath : null
  if (targetFile) {
    try {
      const content = fs.readFileSync(targetFile, 'utf-8')
      const res = extractKtplFromMarkdown(content, sym, year)
      if (res) {
        const item = { ticker: sym, year, ktplRate: res.rate, ktplVnd: res.ktplVnd ?? null }
        if (agmKtplCache && year === 2026) agmKtplCache[sym] = item
        return item
      }
    } catch {}
  }
  return map[sym] ?? null
}

export function getAgmKtpl(ticker: string): number | null {
  const info = getAgmKtplInfo(ticker)
  return info && typeof info.ktplRate === 'number' ? info.ktplRate : null
}

