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

function formatMarkdownToHtml(markdown: string): string {
  let html = marked.parse(markdown, { gfm: true, breaks: true }) as string

  // Bao bọc các bảng số liệu để có thể cuộn ngang mượt mà, viền bo tròn, đổ bóng đẹp mắt
  html = html.replace(
    /<table>/gi,
    '<div class="agm-table-wrapper overflow-x-auto rounded-xl border border-border/80 my-4 shadow-2xs"><table>'
  )
  html = html.replace(/<\/table>/gi, '</table></div>')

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

export function getBctnReport(ticker: string, targetYear?: number): BctnReportData | null {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()

  const availableYearsSet = new Set<number>()

  // Tìm các năm có dữ liệu trong content/bctn
  const baseDir = path.join(process.cwd(), 'content', 'bctn')
  if (fs.existsSync(baseDir)) {
    const yearDirs = fs
      .readdirSync(baseDir)
      .filter((d) => fs.statSync(path.join(baseDir, d)).isDirectory() && !isNaN(Number(d)))
      .map(Number)

    for (const y of yearDirs) {
      const p = path.join(baseDir, String(y), `${sym}_BCTN_${y}.md`)
      if (fs.existsSync(p)) {
        availableYearsSet.add(y)
      }
    }
  }

  // Kiểm tra tất cả EXTERNAL_DIRS
  if (IS_LOCAL_DEV) {
    for (const extDir of EXTERNAL_DIRS) {
      if (!fs.existsSync(/*turbopackIgnore: true*/ extDir)) continue
      for (const y of [2026, 2025]) {
        const extPath = path.join(extDir, `${sym}_BCTN_${y}.md`)
        if (fs.existsSync(/*turbopackIgnore: true*/ extPath)) {
          availableYearsSet.add(y)
        }
      }
    }
  }

  const availableYears = Array.from(availableYearsSet).sort((a, b) => b - a)
  if (availableYears.length === 0) {
    return null
  }

  const selectedYear =
    targetYear && availableYears.includes(targetYear) ? targetYear : availableYears[0]

  // Tìm file path ưu tiên: EXTERNAL_DIRS -> local content
  let filePath = path.join(baseDir, String(selectedYear), `${sym}_BCTN_${selectedYear}.md`)
  if (IS_LOCAL_DEV) {
    for (const extDir of EXTERNAL_DIRS) {
      if (!fs.existsSync(/*turbopackIgnore: true*/ extDir)) continue
      const extPath = path.join(extDir, `${sym}_BCTN_${selectedYear}.md`)
      if (fs.existsSync(/*turbopackIgnore: true*/ extPath)) {
        filePath = extPath
        break
      }
    }
  }

  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    return null
  }

  const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf-8')
  return parseBctnMarkdown(sym, selectedYear, availableYears, raw)
}

export async function getBctnReportAsync(ticker: string, targetYear?: number): Promise<BctnReportData | null> {
  const local = getBctnReport(ticker, targetYear)
  if (local) return local

  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()
  await ensureFreshR2Manifest()

  const r2Keys = listR2KeysByPrefix('content/bctn/')
  const availableYears: number[] = []
  const yearKeyMap = new Map<number, string>()

  for (const key of r2Keys) {
    const m = key.match(/^content\/bctn\/(\d+)\/([^/]+)$/)
    if (!m) continue
    const y = Number(m[1])
    if (m[2].toUpperCase() === `${sym}_BCTN_${y}.MD`) {
      if (!availableYears.includes(y)) availableYears.push(y)
      yearKeyMap.set(y, key)
    }
  }
  availableYears.sort((a, b) => b - a)
  if (availableYears.length === 0) return null

  const selectedYear =
    targetYear && availableYears.includes(targetYear) ? targetYear : availableYears[0]
  const key = yearKeyMap.get(selectedYear)
  if (!key) return null

  const raw = await fetchR2Text(key)
  if (!raw) return null
  return parseBctnMarkdown(sym, selectedYear, availableYears, raw)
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
    '(?:(?:CHƯƠNG|PHẦN|MỤC|PART|CHAPTER)\\s+[0-9A-Z]+[.:\-–\\s]+|[IVXLCDM]+[.:\-–]\\s+|[A-F][.:\-–]\\s+|\\d{1,2}[.:\-–\\s]+\\s*[A-ZÀ-Ỹ])\\s*[^\\n]+|THÔNG ĐIỆP[^\\n]+|THƯ GỬI[^\\n]+|THƯ NGỎ[^\\n]+|KHÁT VỌNG[^\\n]+|CHAIRMAN[\x27’]S\\s+MESSAGE[^\\n]*|CEO[\x27’]S\\s+MESSAGE[^\\n]*|20\\d{2}\\s+HIGHLIGHT[^\\n]*'

  const h1Regex = new RegExp(`^#\\s+(?:\\*\\*)?(${chapterPattern})`, 'i')
  const h2Regex = new RegExp(`^##\\s+(?:\\*\\*)?(${chapterPattern})`, 'i')
  const h3Regex = new RegExp(`^###\\s+(?:\\*\\*)?((?:(?:CHƯƠNG|PHẦN|MỤC|PART|CHAPTER)\\s+[0-9A-Z]+[.:\-–\\s]+|[IVXLCDM]+[.:\-–]\\s+|[A-F][.:\-–]\\s+|\\d{1,2}[.:\-–\\s]+\\s*[A-ZÀ-Ỹ])\\s*[^\\n]+)`, 'i')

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

  // Cộng tổng chính xác số thẻ <table> HTML thực tế từ các chương (tránh đếm nhầm số cột |---|)
  const totalTableCount = sections.reduce((sum, sec) => sum + sec.tableCount, 0)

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
      charCount: raw.length,
    },
  }
}
