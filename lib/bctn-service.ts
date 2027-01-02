import fs from 'fs'
import path from 'path'
import { marked } from 'marked'
import { ensureFreshR2Manifest, fetchR2Text, hasR2ManifestKey, listR2KeysByPrefix } from './r2-client'

export type BctnSectionCategory =
  | 'intro'
  | 'operations'
  | 'management'
  | 'bod'
  | 'governance'
  | 'esg'
  | 'financials'
  | 'other'

export interface BctnSection {
  id: string
  number: number
  title: string
  shortTitle: string
  category: BctnSectionCategory
  contentHtml: string
  rawMarkdown: string
  hasContent: boolean
  tableCount: number
}

export interface BctnReportData {
  ticker: string
  year: number
  title: string
  subtitle?: string
  hasReport: boolean
  sections: BctnSection[]
  availableYears: number[]
  stats: {
    tableCount: number
    sectionCount: number
    charCount: number
  }
}

function classifySectionCategory(title: string): BctnSectionCategory {
  const t = title.toUpperCase()
  if (
    t.includes('THÔNG ĐIỆP') ||
    t.includes('THƯ GỬI') ||
    t.includes('THƯ NGỎ') ||
    t.includes('THÔNG TIN CHUNG') ||
    t.includes('THÔNG TIN DOANH NGHIỆP') ||
    t.includes('GIỚI THIỆU') ||
    t.includes('TỔNG QUAN') ||
    t.includes('PHẦN MỞ ĐẦU') ||
    t.includes('KHÁT VỌNG') ||
    t.includes('CÂU CHUYỆN') ||
    t.includes('CHAIRMAN') ||
    t.includes('GENERAL INFORMATION') ||
    t.includes('OVERVIEW') ||
    t.includes('HIGHLIGHT')
  ) {
    return 'intro'
  }
  if (
    t.includes('HOẠT ĐỘNG') ||
    t.includes('SẢN XUẤT KINH DOANH') ||
    t.includes('KẾT QUẢ KINH DOANH') ||
    t.includes('DỰ ÁN') ||
    t.includes('ĐẦU TƯ') ||
    t.includes('OPERATION') ||
    t.includes('BUSINESS PERFORMANCE')
  ) {
    return 'operations'
  }
  if (
    t.includes('BAN TỔNG GIÁM ĐỐC') ||
    t.includes('BAN GIÁM ĐỐC') ||
    t.includes('BAN ĐIỀU HÀNH') ||
    t.includes('TỔNG GIÁM ĐỐC') ||
    t.includes('KẾ HOẠCH PHÁT TRIỂN') ||
    t.includes('MANAGEMENT') ||
    t.includes('CEO')
  ) {
    return 'management'
  }
  if (t.includes('HỘI ĐỒNG QUẢN TRỊ') || t.includes('HĐQT') || t.includes('BOARD OF DIRECTORS')) {
    return 'bod'
  }
  if (
    t.includes('QUẢN TRỊ CÔNG TY') ||
    t.includes('QUẢN TRỊ DOANH NGHIỆP') ||
    t.includes('BAN KIỂM SOÁT') ||
    t.includes('ỦY BAN KIỂM TOÁN') ||
    t.includes('THÙ LAO') ||
    t.includes('CƠ CẤU CỔ ĐÔNG') ||
    t.includes('GOVERNANCE')
  ) {
    return 'governance'
  }
  if (
    t.includes('PHÁT TRIỂN BỀN VỮNG') ||
    t.includes('MÔI TRƯỜNG') ||
    t.includes('XÃ HỘI') ||
    t.includes('ESG') ||
    t.includes('NGƯỜI LAO ĐỘNG') ||
    t.includes('SUSTAINAB')
  ) {
    return 'esg'
  }
  if (t.includes('BÁO CÁO TÀI CHÍNH') || t.includes('TÀI CHÍNH') || t.includes('FINANCIAL')) {
    return 'financials'
  }
  return 'other'
}

function cleanBctnHeading(text: string): string {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/\\([\-*_#])/g, '$1')
    .replace(/\r/g, '')
    .trim()
}

function getBctnShortTitle(title: string, index: number, category: BctnSectionCategory): string {
  const clean = cleanBctnHeading(title)
  const t = clean.toUpperCase()
  if (t.includes('THÔNG ĐIỆP') || t.includes('THƯ GỬI') || t.includes('THƯ NGỎ CHỦ TỊCH') || t.includes('CHAIRMAN')) {
    return `${index}. Thông điệp Chủ tịch`
  }
  if (t.includes('THƯ NGỎ TỔNG GIÁM ĐỐC') || t.includes('CEO')) {
    return `${index}. Thông điệp TGĐ`
  }
  if (t.includes('MỤC LỤC')) return 'Mục lục'

  switch (category) {
    case 'intro':
      return `${index}. Thông tin chung`
    case 'operations':
      return `${index}. Hoạt động & Đầu tư`
    case 'management':
      return `${index}. Báo cáo Ban Điều hành`
    case 'bod':
      return `${index}. Đánh giá của HĐQT`
    case 'governance':
      return `${index}. Quản trị công ty`
    case 'esg':
      return `${index}. Bền vững & ESG`
    case 'financials':
      return `${index}. Báo cáo tài chính`
    default: {
      const stripped = clean
        .replace(/^[#\s]+/, '')
        .replace(/^(?:CHƯƠNG|PHẦN|MỤC|PART|CHAPTER)\s+[0-9A-Z]+[.:\-–\s]*/i, '')
        .replace(/^[IVXLCDM0-9A-F]+[.:\-–]\s*/i, '')
        .trim()
      const label = stripped || clean
      return `${index}. ${label.length > 22 ? `${label.slice(0, 20).trim()}…` : label}`
    }
  }
}

function readBalancedBraces(src: string, openIdx: number): { content: string; endIdx: number } | null {
  if (src[openIdx] !== '{') return null
  let depth = 0
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) return { content: src.slice(openIdx + 1, i), endIdx: i }
    }
  }
  return null
}

function formatBctnLatexExpr(expr: string): string {
  let out = expr.trim()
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
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')

  for (let pass = 0; pass < 4; pass++) {
    let changed = false
    out = out.replace(/\\(?:text|mathrm|mathbf|textbf|textit|operatorname)\s*\{([^{}]*)\}/g, (_m, inner) => {
      changed = true
      return inner
    })
    if (!changed) break
  }

  let guard = 0
  while (out.includes('\\frac') && guard < 10) {
    guard++
    const idx = out.indexOf('\\frac')
    let cursor = idx + 5
    while (cursor < out.length && /\s/.test(out[cursor])) cursor++
    const num = readBalancedBraces(out, cursor)
    if (!num) break
    cursor = num.endIdx + 1
    while (cursor < out.length && /\s/.test(out[cursor])) cursor++
    const den = readBalancedBraces(out, cursor)
    if (!den) break
    const numStr = formatBctnLatexExpr(num.content)
    const denStr = formatBctnLatexExpr(den.content)
    const wrapNum = /\s|[+\-]/.test(numStr) ? `(${numStr})` : numStr
    const wrapDen = /\s|[+\-]/.test(denStr) ? `(${denStr})` : denStr
    out = out.slice(0, idx) + `${wrapNum} / ${wrapDen}` + out.slice(den.endIdx + 1)
  }

  out = out
    .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
    .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')

  return out.replace(/\s{2,}/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+%/g, '%').trim()
}

function normalizeBctnLatex(markdown: string): string {
  if (!markdown || (!markdown.includes('$') && !markdown.includes('\\times') && !markdown.includes('\\frac'))) {
    return markdown
  }
  let res = markdown.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    return `<span class="inline-block rounded-md bg-muted/60 px-2 py-0.5 font-mono text-[0.88em] font-medium text-foreground">${formatBctnLatexExpr(inner)}</span>`
  })
  res = res.replace(/\$([^\n$]{2,180})\$/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed) return full
    const hasLatexCmd = /\\(?:times|frac|text|mathrm|mathbf|cdot|div|pm|approx|le|leq|ge|geq|ne|neq|rightarrow|to|%)/.test(trimmed)
    const hasSubSup = /[_^]\{[^}]+\}/.test(trimmed)
    if (!hasLatexCmd && !hasSubSup) return full
    return formatBctnLatexExpr(trimmed)
  })
  return res.replace(/\\times(?![a-z])/g, '×').replace(/\\%/g, '%')
}

function formatMarkdownToHtml(markdown: string): string {
  const normalized = normalizeBctnLatex(markdown)
  let html = marked.parse(normalized, { gfm: true, breaks: true }) as string

  // Xử lý bảng biểu: phân loại cột số liệu / tỷ lệ % / văn bản và bao bọc khung cuộn ngang mượt
  html = html.replace(/<table>([\s\S]*?)<\/table>/gi, (_match, tableInner: string) => {
    const theadMatch = tableInner.match(/<thead>([\s\S]*?)<\/thead>/i)
    const tbodyMatch = tableInner.match(/<tbody>([\s\S]*?)<\/tbody>/i)
    const numRegex = /^[\s\d.,()%\-–—+*]+$/

    const colIsNumeric: boolean[] = []
    const colIsPct: boolean[] = []
    if (tbodyMatch) {
      const rows = tbodyMatch[1].match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || []
      rows.forEach((r: string) => {
        const cells = r.match(/<td[^>]*>[\s\S]*?<\/td>/gi) || []
        cells.forEach((c: string, colIdx: number) => {
          const rawText = c.replace(/<[^>]+>/g, '').trim()
          if (rawText.length > 0) {
            const isNum = numRegex.test(rawText)
            const isPct = /%$/.test(rawText) || /^\d+([.,]\d+)?\s*%$/.test(rawText)
            if (colIsNumeric[colIdx] === undefined) {
              colIsNumeric[colIdx] = isNum
              colIsPct[colIdx] = isPct
            } else {
              if (!isNum) colIsNumeric[colIdx] = false
              if (!isPct) colIsPct[colIdx] = false
            }
          }
        })
      })
    }

    let newTable = tableInner
    if (theadMatch) {
      let colIdx = 0
      const newThead = theadMatch[1].replace(/<th([^>]*)>([\s\S]*?)<\/th>/gi, (_m: string, attrs: string, content: string) => {
        const isNumCol = colIsNumeric[colIdx] === true
        const isPctCol = colIsPct[colIdx] === true
        colIdx++
        const cls = isNumCol ? (isPctCol ? 'agm-th-num agm-th-pct' : 'agm-th-num') : 'agm-th-text'
        return `<th${attrs} class="${cls}">${content}</th>`
      })
      newTable = newTable.replace(theadMatch[1], newThead)
    }

    if (tbodyMatch) {
      const newTbody = tbodyMatch[1].replace(/<tr([^>]*)>([\s\S]*?)<\/tr>/gi, (_trM: string, trAttrs: string, trContent: string) => {
        let colIdx = 0
        const newTr = trContent.replace(/<td([^>]*)>([\s\S]*?)<\/td>/gi, (_tdM: string, tdAttrs: string, tdContent: string) => {
          const rawText = tdContent.replace(/<[^>]+>/g, '').trim()
          const isNum = rawText.length > 0 && numRegex.test(rawText)
          const isNumCol = colIsNumeric[colIdx] === true
          const isPctCol = colIsPct[colIdx] === true
          colIdx++
          const cls = isNum || isNumCol ? (isPctCol ? 'agm-td-num agm-td-pct' : 'agm-td-num') : 'agm-td-text'
          return `<td${tdAttrs} class="${cls}">${tdContent}</td>`
        })
        return `<tr${trAttrs}>${newTr}</tr>`
      })
      newTable = newTable.replace(tbodyMatch[1], newTbody)
    }

    return `<div class="agm-table-wrapper overflow-x-auto rounded-xl border border-border/80 my-4 shadow-2xs"><table>${newTable}</table></div>`
  })

  return html
}

const IS_LOCAL_DEV = process.env.NODE_ENV !== 'production' && process.platform === 'win32'
const EXTERNAL_DIRS = IS_LOCAL_DEV
  ? [
      'D:\\hoc\\lap trinh\\tai-lieu-BCTC\\ket_qua_trich_xuat\\BCTN_2026',
      'D:\\hoc\\lap trinh\\tai-lieu-BCTC\\ket_qua_trich_xuat\\BCTN_2025',
    ]
  : []

export function hasBctnReport(ticker: string, year?: number): boolean {
  if (!ticker) return false
  const sym = ticker.toUpperCase().trim()
  const yearsToCheck = year ? [year] : [2026, 2025]

  for (const y of yearsToCheck) {
    if (IS_LOCAL_DEV) {
      for (const extDir of EXTERNAL_DIRS) {
        if (fs.existsSync(/*turbopackIgnore: true*/ extDir)) {
          const extPath = path.join(extDir, `${sym}_BCTN_${y}.md`)
          if (fs.existsSync(/*turbopackIgnore: true*/ extPath)) return true
        }
      }
    }

    const localPath = path.join(process.cwd(), 'content', 'bctn', String(y), `${sym}_BCTN_${y}.md`)
    if (fs.existsSync(/*turbopackIgnore: true*/ localPath)) return true

    if (hasR2ManifestKey(`content/bctn/${y}/${sym}_BCTN_${y}.md`)) return true
  }

  return false
}

const _cachedBctnTickers = new Map<string, { list: string[]; time: number }>()

export function getAvailableBctnTickers(year?: number): string[] {
  const cacheKey = year ? String(year) : 'all'
  const now = Date.now()
  const cached = _cachedBctnTickers.get(cacheKey)
  if (cached && now - cached.time < 60000) {
    return cached.list
  }

  const tickerSet = new Set<string>()
  const addFileTicker = (filename: string) => {
    if (!filename.endsWith('.md')) return
    const parts = path.basename(filename).split('_')
    if (parts.length >= 2 && parts[0]) {
      tickerSet.add(parts[0].toUpperCase())
    }
  }

  // 1. Quét thư mục ngoài (ưu tiên nguồn trực tiếp mới nhất)
  if (IS_LOCAL_DEV) {
    for (const extDir of EXTERNAL_DIRS) {
      if (!fs.existsSync(/*turbopackIgnore: true*/ extDir)) continue
      try {
        fs.readdirSync(/*turbopackIgnore: true*/ extDir).forEach((f) => {
          if (year && !f.endsWith(`_${year}.md`)) return
          addFileTicker(f)
        })
      } catch {
        // ignore
      }
    }
  }

  // 2. Quét thư mục nội bộ content/bctn/{year}
  const baseDir = path.join(process.cwd(), 'content', 'bctn')
  if (year) {
    const localDir = path.join(baseDir, String(year))
    if (fs.existsSync(localDir)) {
      try {
        fs.readdirSync(localDir).forEach(addFileTicker)
      } catch {}
    }
  } else if (fs.existsSync(baseDir)) {
    try {
      const yearDirs = fs
        .readdirSync(baseDir)
        .filter((d) => fs.statSync(path.join(baseDir, d)).isDirectory() && !isNaN(Number(d)))
      for (const y of yearDirs) {
        fs.readdirSync(path.join(baseDir, y)).forEach(addFileTicker)
      }
    } catch {}
  }

  // 3. Fallback: quét từ R2 manifest khi content/bctn không nằm trong bundle
  const r2Prefix = year ? `content/bctn/${year}/` : 'content/bctn/'
  for (const key of listR2KeysByPrefix(r2Prefix)) {
    addFileTicker(key)
  }

  const result = Array.from(tickerSet).sort((a, b) => a.localeCompare(b))
  _cachedBctnTickers.set(cacheKey, { list: result, time: now })
  return result
}

const BCTN_REPORT_CACHE_MAX = 30
const BCTN_REPORT_CACHE_TTL_MS = 5 * 60 * 1000
const _parsedBctnCache = new Map<string, { data: BctnReportData; time: number; mtimeMs?: number; yearsKey: string }>()

function getCachedBctnReport(cacheKey: string, mtimeMs: number | undefined, yearsKey: string): BctnReportData | null {
  const entry = _parsedBctnCache.get(cacheKey)
  if (!entry) return null
  if (Date.now() - entry.time > BCTN_REPORT_CACHE_TTL_MS) {
    _parsedBctnCache.delete(cacheKey)
    return null
  }
  if (entry.yearsKey !== yearsKey) {
    _parsedBctnCache.delete(cacheKey)
    return null
  }
  if (mtimeMs !== undefined && entry.mtimeMs !== mtimeMs) {
    _parsedBctnCache.delete(cacheKey)
    return null
  }
  _parsedBctnCache.delete(cacheKey)
  _parsedBctnCache.set(cacheKey, entry)
  return entry.data
}

function setCachedBctnReport(cacheKey: string, data: BctnReportData, mtimeMs: number | undefined, yearsKey: string): void {
  if (_parsedBctnCache.has(cacheKey)) {
    _parsedBctnCache.delete(cacheKey)
  } else if (_parsedBctnCache.size >= BCTN_REPORT_CACHE_MAX) {
    const oldestKey = _parsedBctnCache.keys().next().value
    if (oldestKey) _parsedBctnCache.delete(oldestKey)
  }
  _parsedBctnCache.set(cacheKey, { data, time: Date.now(), mtimeMs, yearsKey })
}

function findLocalBctnYears(sym: string): Map<number, string> {
  const yearFileMap = new Map<number, string>()
  const baseDir = path.join(process.cwd(), 'content', 'bctn')

  if (fs.existsSync(/*turbopackIgnore: true*/ baseDir)) {
    try {
      const yearDirs = fs
        .readdirSync(/*turbopackIgnore: true*/ baseDir)
        .filter((d) => {
          const full = path.join(/*turbopackIgnore: true*/ baseDir, d)
          return fs.statSync(/*turbopackIgnore: true*/ full).isDirectory() && !isNaN(Number(d))
        })
        .map(Number)

      for (const y of yearDirs) {
        const p = path.join(/*turbopackIgnore: true*/ baseDir, String(y), `${sym}_BCTN_${y}.md`)
        if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
          yearFileMap.set(y, p)
        }
      }
    } catch {}
  }

  // Kiểm tra EXTERNAL_DIRS (ưu tiên đọc file mới nhất trên dev Windows)
  if (IS_LOCAL_DEV) {
    const extRegex = new RegExp(`^${sym}_BCTN_(\\d{4})\\.md$`, 'i')
    for (const extDir of EXTERNAL_DIRS) {
      if (!fs.existsSync(/*turbopackIgnore: true*/ extDir)) continue
      try {
        for (const f of fs.readdirSync(/*turbopackIgnore: true*/ extDir)) {
          const m = f.match(extRegex)
          if (!m) continue
          const y = Number(m[1])
          yearFileMap.set(y, path.join(/*turbopackIgnore: true*/ extDir, f))
        }
      } catch {}
    }
  }

  return yearFileMap
}

export function getBctnReport(ticker: string, targetYear?: number): BctnReportData | null {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()

  const localMap = findLocalBctnYears(sym)
  const availableYears = Array.from(localMap.keys()).sort((a, b) => b - a)
  if (availableYears.length === 0) {
    return null
  }

  const selectedYear =
    targetYear && availableYears.includes(targetYear) ? targetYear : availableYears[0]

  const filePath = localMap.get(selectedYear)
  if (!filePath || !fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    return null
  }

  const mtimeMs = fs.statSync(/*turbopackIgnore: true*/ filePath).mtimeMs
  const yearsKey = availableYears.join(',')
  const cacheKey = `local:${sym}:${selectedYear}`
  const cached = getCachedBctnReport(cacheKey, mtimeMs, yearsKey)
  if (cached) return cached

  const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf-8')
  const parsed = parseBctnMarkdown(sym, selectedYear, availableYears, raw)
  setCachedBctnReport(cacheKey, parsed, mtimeMs, yearsKey)
  return parsed
}

export async function getBctnReportAsync(ticker: string, targetYear?: number): Promise<BctnReportData | null> {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()

  const localMap = findLocalBctnYears(sym)
  const r2YearKeyMap = new Map<number, string>()

  const collectR2Years = () => {
    for (const key of listR2KeysByPrefix('content/bctn/')) {
      const m = key.match(/^content\/bctn\/(\d+)\/([^/]+)$/)
      if (!m) continue
      const y = Number(m[1])
      if (m[2].toUpperCase() === `${sym}_BCTN_${y}.MD`) {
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

  const selectedYear =
    targetYear && availableYears.includes(targetYear) ? targetYear : availableYears[0]
  const yearsKey = availableYears.join(',')

  // 1. Ưu tiên file local nếu có cho năm được chọn
  const localFilePath = localMap.get(selectedYear)
  if (localFilePath && fs.existsSync(/*turbopackIgnore: true*/ localFilePath)) {
    const mtimeMs = fs.statSync(/*turbopackIgnore: true*/ localFilePath).mtimeMs
    const cacheKey = `local:${sym}:${selectedYear}`
    const cached = getCachedBctnReport(cacheKey, mtimeMs, yearsKey)
    if (cached) return cached

    const raw = fs.readFileSync(/*turbopackIgnore: true*/ localFilePath, 'utf-8')
    const parsed = parseBctnMarkdown(sym, selectedYear, availableYears, raw)
    setCachedBctnReport(cacheKey, parsed, mtimeMs, yearsKey)
    return parsed
  }

  // 2. Fallback tải từ R2
  const key = r2YearKeyMap.get(selectedYear)
  if (!key) return null

  const cacheKey = `r2:${sym}:${selectedYear}`
  const cached = getCachedBctnReport(cacheKey, undefined, yearsKey)
  if (cached) return cached

  const raw = await fetchR2Text(key)
  if (!raw) return null
  const parsed = parseBctnMarkdown(sym, selectedYear, availableYears, raw)
  setCachedBctnReport(cacheKey, parsed, undefined, yearsKey)
  return parsed
}

export function parseBctnMarkdown(
  sym: string,
  selectedYear: number,
  availableYears: number[],
  raw: string
): BctnReportData {
  const lines = raw.split('\n')

  // Trích xuất tiêu đề chính và phụ (làm sạch Markdown thô **, \-)
  let title = `${sym} - Báo Cáo Thường Niên Năm ${selectedYear}`
  let subtitle: string | undefined

  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    const l = lines[i].trim()
    if (l.startsWith('# ') && !title.includes('BÁO CÁO THƯỜNG NIÊN')) {
      const cleaned = cleanBctnHeading(l.replace(/^#\s+/, ''))
      if (cleaned.length > 5) title = cleaned
    } else if (l.startsWith('*(') && l.endsWith(')*')) {
      subtitle = cleanBctnHeading(l.slice(2, -2))
    } else if (l.startsWith('*') && l.endsWith('*') && l.length > 6 && !subtitle) {
      subtitle = cleanBctnHeading(l.slice(1, -1))
    }
  }

  const isMetaBoilerplateHeading = (headingText: string): boolean => {
    const up = cleanBctnHeading(headingText).toUpperCase()
    return (
      up === 'MỤC LỤC' ||
      up.startsWith('MỤC LỤC ') ||
      up === 'TABLE OF CONTENTS' ||
      up === 'ABBREVIATIONS' ||
      up.startsWith('CÔNG BỐ THÔNG TIN')
    )
  }

  // Bóc tách phân cấp thông minh (Tier 1: `#` -> Tier 2: `##` -> Fallback `##` tự do -> Tier 3: `###`)
  function findTierMatches(regex: RegExp) {
    const list: { lineIndex: number; title: string }[] = []
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim()
      if (
        i < 8 &&
        (l.includes('BÁO CÁO THƯỜNG NIÊN') ||
          l.includes('CÔNG TY CỔ PHẦN') ||
          l.includes('CÔNG BỐ THÔNG TIN') ||
          l.includes('ANNUAL REPORT'))
      ) {
        continue
      }
      const m = l.match(regex)
      if (m) {
        const cleanedTitle = cleanBctnHeading(m[1])
        if (isMetaBoilerplateHeading(cleanedTitle)) continue
        list.push({ lineIndex: i, title: cleanedTitle })
      }
    }
    return list
  }

  const chapterPattern =
    '(?:(?:CHƯƠNG|PHẦN|MỤC|PART|CHAPTER)\\s+[0-9A-Z]+[.:\\-–—\\s]+|[IVXLCDM]+[.:\\-–—]\\s+|[A-F][.:\\-–—]\\s+|\\d{1,2}[.:\\-–—\\s]+\\s*[A-ZÀ-Ỹ])\\s*[^\\n]+|THÔNG ĐIỆP[^\\n]+|THƯ GỬI[^\\n]+|THƯ NGỎ[^\\n]+|KHÁT VỌNG[^\\n]+|CHAIRMAN[\x27’]S\\s+MESSAGE[^\\n]*|CEO[\x27’]S\\s+MESSAGE[^\\n]*|20\\d{2}\\s+HIGHLIGHT[^\\n]*'

  const h1Regex = new RegExp(`^#\\s+(?:\\*\\*)?(${chapterPattern})`, 'i')
  const h2Regex = new RegExp(`^##\\s+(?:\\*\\*)?(${chapterPattern})`, 'i')
  const h3Regex = new RegExp(`^###\\s+(?:\\*\\*)?((?:(?:CHƯƠNG|PHẦN|MỤC|PART|CHAPTER)\\s+[0-9A-Z]+[.:\\-–—\\s]+|[IVXLCDM]+[.:\\-–—]\\s+|[A-F][.:\\-–—]\\s+|\\d{1,2}[.:\\-–—\\s]+\\s*[A-ZÀ-Ỹ])\\s*[^\\n]+)`, 'i')

  const h1Matches = findTierMatches(h1Regex)
  const h2Matches = findTierMatches(h2Regex)

  let tierMatches: { lineIndex: number; title: string }[] = []

  // Ưu tiên tier có số chương đẹp (3..14), tránh tụt xuống h3 gây xé vụn 20-30 tab (ADS, BIC, MSR...)
  if (h1Matches.length >= 3 && h1Matches.length <= 15) {
    tierMatches = h1Matches
  } else if (h2Matches.length >= 3 && h2Matches.length <= 15) {
    tierMatches = h2Matches
  } else if (h1Matches.length >= 2) {
    tierMatches = h1Matches
  } else if (h2Matches.length >= 2) {
    tierMatches = h2Matches
  } else {
    // Fallback cho các BCTN dùng tiêu đề `## ` không đánh số (VD: MCH)
    const genericH2 = findTierMatches(/^##\s+(?:\*\*)?([^\n]+)/)
    if (genericH2.length >= 2 && genericH2.length <= 16) {
      tierMatches = genericH2
    } else {
      const h3Matches = findTierMatches(h3Regex)
      if (h3Matches.length >= 2 && h3Matches.length <= 18) {
        tierMatches = h3Matches
      } else if (genericH2.length >= 2) {
        tierMatches = genericH2.slice(0, 16)
      }
    }
  }

  // Tính vị trí ký tự index trong toàn bộ chuỗi raw
  const lineCharStarts: number[] = [0]
  let curOffset = 0
  for (let i = 0; i < lines.length; i++) {
    curOffset += lines[i].length + 1
    lineCharStarts.push(curOffset)
  }

  const sections: BctnSection[] = []

  if (tierMatches.length >= 2) {
    const firstMatchOffset = lineCharStarts[tierMatches[0].lineIndex]
    if (firstMatchOffset > 250) {
      const introRaw = raw.slice(0, firstMatchOffset).trim()
      if (introRaw.length > 80) {
        const introHtml = formatMarkdownToHtml(introRaw)
        const tCount = (introHtml.match(/<table\b/gi) || []).length
        sections.push({
          id: 'sec-intro',
          number: 0,
          title: 'Lời mở đầu & Thông tin khái quát',
          shortTitle: 'Khái quát & Mở đầu',
          category: 'intro',
          contentHtml: introHtml,
          rawMarkdown: introRaw,
          hasContent: true,
          tableCount: tCount,
        })
      }
    }

    for (let i = 0; i < tierMatches.length; i++) {
      const current = tierMatches[i]
      const curStart = lineCharStarts[current.lineIndex]
      const nextStart =
        i + 1 < tierMatches.length
          ? lineCharStarts[tierMatches[i + 1].lineIndex]
          : raw.length
      const fullSlice = raw.slice(curStart, nextStart).trim()

      // Bỏ dòng tiêu đề đầu chương để không bị hiển thị lặp 2 lần (đã in ở Card Header)
      const firstLineBreak = fullSlice.indexOf('\n')
      const bodyMarkdown = firstLineBreak !== -1 ? fullSlice.slice(firstLineBreak + 1).trim() : ''

      const category = classifySectionCategory(current.title)
      const secNumber = sections.length + 1
      const shortTitle = getBctnShortTitle(current.title, secNumber, category)
      const contentHtml = formatMarkdownToHtml(bodyMarkdown || fullSlice)
      const tableCount = (contentHtml.match(/<table\b/gi) || []).length

      sections.push({
        id: `sec-${secNumber}`,
        number: secNumber,
        title: current.title,
        shortTitle,
        category,
        contentHtml,
        rawMarkdown: bodyMarkdown || fullSlice,
        hasContent: (bodyMarkdown || fullSlice).length > 0,
        tableCount,
      })
    }
  } else {
    // Trường hợp đặc biệt, hiển thị toàn bộ
    const fullHtml = formatMarkdownToHtml(raw)
    const tableCount = (fullHtml.match(/<table\b/gi) || []).length
    sections.push({
      id: 'sec-all',
      number: 1,
      title: 'Toàn bộ Báo Cáo Thường Niên',
      shortTitle: 'Toàn bộ báo cáo',
      category: 'intro',
      contentHtml: fullHtml,
      rawMarkdown: raw,
      hasContent: raw.length > 0,
      tableCount,
    })
  }

  // Cộng tổng chính xác số thẻ <table> HTML thực tế từ các chương & đếm ký tự văn bản thuần (bỏ cú pháp bảng |---|)
  const totalTableCount = sections.reduce((sum, sec) => sum + sec.tableCount, 0)
  const readableCharCount = raw
    .replace(/^\s*\|[\s-:|]+\|\s*$/gm, '')
    .replace(/[|*_#`~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().length

  return {
    ticker: sym,
    year: selectedYear,
    title,
    subtitle,
    hasReport: true,
    sections,
    availableYears,
    stats: {
      tableCount: totalTableCount,
      sectionCount: sections.length,
      charCount: readableCharCount,
    },
  }
}
