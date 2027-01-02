import fs from 'fs'
import path from 'path'
import { marked } from 'marked'
import { ensureFreshR2Manifest, fetchR2Text, findFirstR2Key, hasR2ManifestKey, listR2KeysByPrefix } from './r2-client'

export interface BctcSection {
  id: string
  number: number
  title: string
  shortTitle: string
  contentHtml: string
  rawMarkdown: string
  hasContent: boolean
  tableCount: number
  hasAttachedNotes?: boolean
}

export interface BctcNoteItem {
  id: string
  sectionNumber: number
  parentSectionNumber?: number
  semanticSection?: number
  noteNumber: string
  title: string
  rawTitle: string
  contentHtml: string
  rawMarkdown: string
  tableCount: number
}

export interface BctcPeriodOption {
  id: string
  label: string
  shortLabel: string
  quarter?: number
  year: number
  isLatest?: boolean
}

export interface BctcReportData {
  ticker: string
  reportType: 'HopNhat' | 'CongTyMe'
  reportTypeLabel: string
  isStandalone?: boolean
  periodKey?: string
  periodLabel?: string
  availablePeriods?: BctcPeriodOption[]
  title: string
  hasReport: boolean
  sections: BctcSection[]
  notes?: BctcNoteItem[]
  availableTypes: ('HopNhat' | 'CongTyMe')[]
  tableCount: number
}

export function getSectionShortTitle(num: number, fullTitle: string): string {
  const t = (fullTitle || '').toUpperCase()
  if (t.includes('GIẢI TRÌNH')) return `${num}. Giải trình KQKD`
  if (t.includes('BAN GIÁM ĐỐC') || t.includes('BAN TỔNG GIÁM ĐỐC') || t.includes('BAN ĐIỀU HÀNH') || t.includes('BAN LÃNH ĐẠO')) {
    return `${num}. Báo cáo BĐH`
  }
  if (t.includes('KIỂM TOÁN')) return `${num}. Báo cáo kiểm toán`
  if (t.includes('THÔNG TIN DOANH NGHIỆP') || t.includes('THÔNG TIN CHUNG') || t.includes('THÔNG TIN KHÁI QUÁT')) {
    return `${num}. Thông tin chung`
  }
  if (t.includes('CÂN ĐỐI KẾ TOÁN') || t.includes('CĐKT') || t.includes('TÌNH HÌNH TÀI CHÍNH')) {
    if (t.includes('THUYẾT MINH')) return `${num}. Thuyết minh CĐKT`
    return `${num}. Bảng CĐKT`
  }
  if (t.includes('KẾT QUẢ') && (t.includes('KINH DOANH') || t.includes('HOẠT ĐỘNG'))) {
    if (t.includes('THUYẾT MINH')) return `${num}. Thuyết minh KQKD`
    return `${num}. Báo cáo KQKD`
  }
  if (t.includes('LƯU CHUYỂN TIỀN TỆ') || t.includes('LCTT')) {
    return `${num}. Báo cáo LCTT`
  }
  if (t.includes('BÊN LIÊN QUAN') || t.includes('GIAO DỊCH VỚI')) {
    return `${num}. Bên liên quan & Khác`
  }
  if (t.includes('CHỌN LỌC') || t.includes('TRỌNG YẾU')) {
    return `${num}. TM chọn lọc`
  }
  if (t.includes('THUYẾT MINH CHI TIẾT') || t.includes('THUYẾT MINH TÀI CHÍNH') || t.includes('TOÀN BỘ CÁC BẢNG') || t.includes('THUYẾT MINH BÁO CÁO TÀI CHÍNH') || t.includes('BẢN THUYẾT MINH')) {
    return `${num}. Thuyết minh chi tiết`
  }
  const cleaned = (fullTitle || '').replace(/\*\*/g, '').trim()
  if (cleaned) {
    return `${num}. ${cleaned.length > 24 ? `${cleaned.slice(0, 22).trim()}…` : cleaned}`
  }
  return `Phần ${num}`
}

function stripBctcAiPreamble(raw: string): string {
  const trimmed = String(raw || '').replace(/^\uFEFF/, '')
  const lines = trimmed.split('\n')
  const firstHeadingIdx = lines.findIndex((l) => /^#\s+/.test(l.trim()))
  if (firstHeadingIdx > 0 && firstHeadingIdx <= 10) {
    const preamble = lines.slice(0, firstHeadingIdx).join(' ').trim()
    if (
      /an analysis of|below is the detailed|structured report in vietnamese/i.test(preamble) ||
      /^(?:dưới\s*đây\s*là|dựa\s*trên\s*(?:toàn\s*bộ\s*)?tài\s*liệu|sau\s*đây\s*là|trên\s*đây\s*là|toàn\s*(?:bộ|văn)\s*báo\s*cáo)/i.test(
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
      if (depth === 0) return { content: src.slice(openIdx + 1, i), endIdx: i }
    }
  }
  return null
}

function formatBctcLatexExpr(expr: string): string {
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
    const numStr = formatBctcLatexExpr(num.content)
    const denStr = formatBctcLatexExpr(den.content)
    const wrapNum = /\s|[+\-]/.test(numStr) ? `(${numStr})` : numStr
    const wrapDen = /\s|[+\-]/.test(denStr) ? `(${denStr})` : denStr
    out = out.slice(0, idx) + `${wrapNum} / ${wrapDen}` + out.slice(den.endIdx + 1)
  }

  out = out
    .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
    .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')

  return out.replace(/\s{2,}/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+%/g, '%').trim()
}

function normalizeBctcLatex(markdown: string): string {
  if (!markdown || (!markdown.includes('$') && !markdown.includes('\\times') && !markdown.includes('\\frac'))) {
    return markdown
  }
  let res = markdown.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    return `<span class="inline-block rounded-md bg-muted/60 px-2 py-0.5 font-mono text-[0.88em] font-medium text-foreground">${formatBctcLatexExpr(inner)}</span>`
  })
  res = res.replace(/\$([^\n$]{2,180})\$/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed) return full
    const hasLatexCmd = /\\(?:times|frac|text|mathrm|mathbf|cdot|div|pm|approx|le|leq|ge|geq|ne|neq|rightarrow|to|%)/.test(trimmed)
    const hasSubSup = /[_^]\{[^}]+\}/.test(trimmed)
    if (!hasLatexCmd && !hasSubSup) return full
    return formatBctcLatexExpr(trimmed)
  })
  return res.replace(/\\times(?![a-z])/g, '×').replace(/\\%/g, '%')
}

function formatMarkdownToHtml(markdown: string): string {
  const normalized = normalizeBctcLatex(markdown)
  let html = marked.parse(normalized, { gfm: true, breaks: true }) as string

  // Xử lý bảng biểu: Tự động phân loại cột số liệu vs cột văn bản
  html = html.replace(/<table>([\s\S]*?)<\/table>/gi, (match, tableInner) => {
    const theadMatch = tableInner.match(/<thead>([\s\S]*?)<\/thead>/i)
    const tbodyMatch = tableInner.match(/<tbody>([\s\S]*?)<\/tbody>/i)
    const numRegex = /^[\s\d.,()%\-–—+*]+$/

    // Phát hiện cột nào là cột số liệu và cột tỷ lệ % dựa vào dữ liệu trong tbody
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

    // Gắn class agm-th-num (hoặc agm-th-pct) hoặc agm-th-text cho thead
    if (theadMatch) {
      let colIdx = 0
      const newTheadContent = theadMatch[1].replace(/<th([^>]*)>([\s\S]*?)<\/th>/gi, (_m: string, attrs: string, content: string) => {
        const isNumCol = colIsNumeric[colIdx] === true
        const isPctCol = colIsPct[colIdx] === true
        colIdx++
        const cls = isNumCol ? (isPctCol ? 'agm-th-num agm-th-pct' : 'agm-th-num') : 'agm-th-text'
        return `<th${attrs} class="${cls}">${content}</th>`
      })
      newTable = newTable.replace(theadMatch[1], newTheadContent)
    }

    // Gắn class agm-td-num (hoặc agm-td-pct) hoặc agm-td-text cho tbody
    if (tbodyMatch) {
      const newTbodyContent = tbodyMatch[1].replace(/<tr([^>]*)>([\s\S]*?)<\/tr>/gi, (_trMatch: string, trAttrs: string, trContent: string) => {
        let colIdx = 0
        const newTrContent = trContent.replace(/<td([^>]*)>([\s\S]*?)<\/td>/gi, (_tdMatch: string, tdAttrs: string, tdContent: string) => {
          const rawText = tdContent.replace(/<[^>]+>/g, '').trim()
          const isNum = rawText.length > 0 && numRegex.test(rawText)
          const isNumCol = colIsNumeric[colIdx] === true
          const isPctCol = colIsPct[colIdx] === true
          colIdx++
          const cls = (isNum || isNumCol) ? (isPctCol ? 'agm-td-num agm-td-pct' : 'agm-td-num') : 'agm-td-text'
          return `<td${tdAttrs} class="${cls}">${tdContent}</td>`
        })
        return `<tr${trAttrs}>${newTrContent}</tr>`
      })
      newTable = newTable.replace(tbodyMatch[1], newTbodyContent)
    }

    return `<div class="agm-table-wrapper overflow-x-auto rounded-xl border border-border/80 my-2 sm:my-3 shadow-2xs"><table>${newTable}</table></div>`
  })

  return html
}

const IS_LOCAL_DEV = process.env.NODE_ENV !== 'production' && process.platform === 'win32'
const EXTERNAL_DIR = IS_LOCAL_DEV ? 'D:\\hoc\\lap trinh\\tai-lieu-BCTC\\ket_qua_trich_xuat' : ''
const LOCAL_DIR = path.join(process.cwd(), 'content', 'bctc')

// Thứ tự ưu tiên kỳ BCTC (mới nhất trước): Năm 2026 (KT) -> Quý 4/2026 -> Quý 3/2026 -> Bán niên 2026 -> Năm 2025 -> Thư mục gốc (legacy)
const PERIOD_SUBDIRS = ['BCTC_2026', 'Quy_4_2026', 'Quy_3_2026', 'Ban_Nien_2026', 'BCTC_2025', '']

export function hasBctcReport(ticker: string): boolean {
  if (!ticker) return false
  const sym = ticker.toUpperCase().trim()

  const candidateNames = [
    // Định dạng chuẩn mới: {TICKER}_{KỲ}_{NĂM}_{LOẠI}.md
    `${sym}_2026_HN.md`,
    `${sym}_2026_me.md`,
    `${sym}_2026.md`,
    `${sym}_Q4_2026_HN.md`,
    `${sym}_Q4_2026_me.md`,
    `${sym}_Q4_2026.md`,
    `${sym}_Q3_2026_HN.md`,
    `${sym}_Q3_2026_me.md`,
    `${sym}_Q3_2026.md`,
    `${sym}_BN_2026_HN.md`,
    `${sym}_BN_2026_me.md`,
    `${sym}_BN_2026.md`,
    `${sym}_2025_HN.md`,
    `${sym}_2025_me.md`,
    `${sym}_2025.md`,
    // Định dạng cũ (fallback tương thích)
    sym + '_HopNhat_Q3.md',
    sym + '_CongTyMe_Q3.md',
    sym + '_ThuyetMinh_HopNhat.md',
    sym + '_ThuyetMinh_CongTyMe.md',
    sym + '_ThuyetMinh_BCTC.md',
  ]

  for (const sub of PERIOD_SUBDIRS) {
    const localDir = sub ? path.join(LOCAL_DIR, sub) : LOCAL_DIR
    if (fs.existsSync(localDir)) {
      for (const name of candidateNames) {
        if (fs.existsSync(path.join(localDir, name))) return true
      }
    }

    if (EXTERNAL_DIR && fs.existsSync(/*turbopackIgnore: true*/ EXTERNAL_DIR)) {
      const extDir = sub ? path.join(EXTERNAL_DIR, sub) : EXTERNAL_DIR
      if (fs.existsSync(/*turbopackIgnore: true*/ extDir)) {
        for (const name of candidateNames) {
          if (fs.existsSync(/*turbopackIgnore: true*/ path.join(extDir, name))) return true
        }
      }
    }

    const r2Prefix = sub ? `content/bctc/${sub}` : 'content/bctc'
    for (const name of candidateNames) {
      if (hasR2ManifestKey(`${r2Prefix}/${name}`)) return true
    }
  }
  return false
}

export function hasBctcReportForPeriod(ticker: string, period: 'Ban_Nien_2026' | 'Quy_3_2026' | 'Quy_4_2026' | 'BCTC_2026' | 'BCTC_2025' | string): boolean {
  if (!ticker) return false
  const sym = ticker.toUpperCase().trim()
  const bctc2026Files = [
    `${sym}_2026_HN.md`,
    `${sym}_2026_me.md`,
    `${sym}_2026.md`,
  ]
  const q4Files = [
    `${sym}_Q4_2026_HN.md`,
    `${sym}_Q4_2026_me.md`,
    `${sym}_Q4_2026.md`,
    `${sym}_HopNhat_Q4.md`,
    `${sym}_CongTyMe_Q4.md`,
  ]
  const q3Files = [
    `${sym}_Q3_2026_HN.md`,
    `${sym}_Q3_2026_me.md`,
    `${sym}_Q3_2026.md`,
    `${sym}_HopNhat_Q3.md`,
    `${sym}_CongTyMe_Q3.md`,
  ]
  const banNienFiles = [
    `${sym}_BN_2026_HN.md`,
    `${sym}_BN_2026_me.md`,
    `${sym}_BN_2026.md`,
    `${sym}_ThuyetMinh_HopNhat.md`,
    `${sym}_ThuyetMinh_CongTyMe.md`,
    `${sym}_ThuyetMinh_BCTC.md`,
    `${sym}_HopNhat_BanNien.md`,
  ]
  const bctc2025Files = [
    `${sym}_2025_HN.md`,
    `${sym}_2025_me.md`,
    `${sym}_2025.md`,
  ]
  let files = banNienFiles
  if (period === 'BCTC_2026' || period === '2026') files = bctc2026Files
  else if (period === 'Quy_4_2026' || period === 'Q4_2026') files = q4Files
  else if (period === 'Quy_3_2026' || period === 'Q3_2026') files = q3Files
  else if (period === 'BCTC_2025' || period === '2025') files = bctc2025Files
  const localDir = path.join(/*turbopackIgnore: true*/ LOCAL_DIR, period)
  if (fs.existsSync(/*turbopackIgnore: true*/ localDir)) {
    for (const f of files) {
      if (fs.existsSync(/*turbopackIgnore: true*/ path.join(localDir, f))) return true
    }
  }
  if (EXTERNAL_DIR && fs.existsSync(/*turbopackIgnore: true*/ EXTERNAL_DIR)) {
    const extDir = path.join(EXTERNAL_DIR, period)
    if (fs.existsSync(/*turbopackIgnore: true*/ extDir)) {
      for (const f of files) {
        if (fs.existsSync(/*turbopackIgnore: true*/ path.join(extDir, f))) return true
      }
    }
  }
  for (const f of files) {
    if (hasR2ManifestKey(`content/bctc/${period}/${f}`)) return true
  }
  return false
}

export function getAvailableBctcTickersForPeriod(period: 'Ban_Nien_2026' | 'Quy_3_2026' | 'Quy_4_2026' | string): string[] {
  const tickerSet = new Set<string>()
  const scan = (dir: string) => {
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return
    try {
      const entries = fs.readdirSync(dir)
      for (const entry of entries) {
        if (entry.endsWith('.md')) {
          const t = entry.split('_')[0].toUpperCase()
          if (t && t.length >= 3 && t.length <= 5) tickerSet.add(t)
        }
      }
    } catch {}
  }
  scan(path.join(LOCAL_DIR, period))
  if (EXTERNAL_DIR && fs.existsSync(/*turbopackIgnore: true*/ EXTERNAL_DIR)) {
    scan(path.join(EXTERNAL_DIR, period))
  }
  for (const key of listR2KeysByPrefix(`content/bctc/${period}/`)) {
    if (!key.endsWith('.md')) continue
    const t = path.basename(key).split('_')[0].toUpperCase()
    if (t && t.length >= 3 && t.length <= 5) tickerSet.add(t)
  }
  return Array.from(tickerSet).sort((a, b) => a.localeCompare(b))
}

let _cachedBctcTickers: { list: string[]; time: number } | null = null

export function getAvailableBctcTickers(): string[] {
  const now = Date.now()
  if (_cachedBctcTickers && now - _cachedBctcTickers.time < 60000) {
    return _cachedBctcTickers.list
  }

  const tickerSet = new Set<string>()
  const officialDirSet = new Set(PERIOD_SUBDIRS.filter(Boolean))

  // Chỉ quét đúng các thư mục kỳ BCTC chính thức (tránh lẫn AGM_2026, BCTN_*, Quy_3_2026_ban_cu_rut_gon)
  const scanOfficialPeriods = (baseDir: string) => {
    if (!fs.existsSync(/*turbopackIgnore: true*/ baseDir)) return
    for (const sub of PERIOD_SUBDIRS) {
      const targetDir = sub ? path.join(/*turbopackIgnore: true*/ baseDir, sub) : baseDir
      if (!fs.existsSync(/*turbopackIgnore: true*/ targetDir)) continue
      try {
        const entries = fs.readdirSync(/*turbopackIgnore: true*/ targetDir)
        for (const entry of entries) {
          if (!entry.endsWith('.md')) continue
          const t = entry.split('_')[0].toUpperCase()
          if (t && t.length >= 2 && t.length <= 6 && /^[A-Z0-9]+$/.test(t)) {
            tickerSet.add(t)
          }
        }
      } catch {}
    }
  }

  // 1. Quét từ LOCAL_DIR
  scanOfficialPeriods(LOCAL_DIR)

  // 2. Quét từ EXTERNAL_DIR (chỉ các thư mục kỳ BCTC hợp lệ)
  if (EXTERNAL_DIR) {
    scanOfficialPeriods(EXTERNAL_DIR)
  }

  // 3. Fallback: quét từ R2 manifest (chỉ các thư mục kỳ BCTC hợp lệ)
  for (const key of listR2KeysByPrefix('content/bctc/')) {
    if (!key.endsWith('.md')) continue
    const parts = key.split('/')
    // content/bctc/{sub}/{file}.md hoặc content/bctc/{file}.md
    if (parts.length >= 4 && !officialDirSet.has(parts[2])) continue
    const t = path.basename(key).split('_')[0].toUpperCase()
    if (t && t.length >= 2 && t.length <= 6 && /^[A-Z0-9]+$/.test(t)) {
      tickerSet.add(t)
    }
  }

  const result = Array.from(tickerSet).sort((a, b) => a.localeCompare(b))
  _cachedBctcTickers = { list: result, time: now }
  return result
}

export function getAvailableBctcPeriods(ticker: string): BctcPeriodOption[] {
  if (!ticker) return []
  const sym = ticker.toUpperCase().trim()
  const list: BctcPeriodOption[] = []

  const checkPeriodExists = (sub: string, files: string[]) => {
    // 1. Local dir
    const localDir = path.join(/*turbopackIgnore: true*/ LOCAL_DIR, sub)
    if (fs.existsSync(/*turbopackIgnore: true*/ localDir)) {
      for (const f of files) {
        if (fs.existsSync(/*turbopackIgnore: true*/ path.join(localDir, f))) return true
      }
    }
    // 2. External dir
    if (EXTERNAL_DIR && fs.existsSync(/*turbopackIgnore: true*/ EXTERNAL_DIR)) {
      const extDir = path.join(EXTERNAL_DIR, sub)
      if (fs.existsSync(/*turbopackIgnore: true*/ extDir)) {
        for (const f of files) {
          if (fs.existsSync(/*turbopackIgnore: true*/ path.join(extDir, f))) return true
        }
      }
    }
    // 3. R2 manifest fallback
    for (const f of files) {
      if (hasR2ManifestKey(`content/bctc/${sub}/${f}`)) return true
    }
    return false
  }

  // Năm 2026 (Kiểm toán)
  const bctc2026Files = [
    `${sym}_2026_HN.md`,
    `${sym}_2026_me.md`,
    `${sym}_2026.md`,
  ]
  if (checkPeriodExists('BCTC_2026', bctc2026Files)) {
    list.push({
      id: 'BCTC_2026',
      label: 'Báo cáo tài chính năm 2026 (KT)',
      shortLabel: 'Năm 2026',
      year: 2026,
      isLatest: true,
    })
  }

  // Quý 4/2026
  const q4Files = [
    `${sym}_Q4_2026_HN.md`,
    `${sym}_Q4_2026_me.md`,
    `${sym}_Q4_2026.md`,
    `${sym}_HopNhat_Q4.md`,
    `${sym}_CongTyMe_Q4.md`,
  ]
  if (checkPeriodExists('Quy_4_2026', q4Files)) {
    list.push({
      id: 'Quy_4_2026',
      label: 'Báo cáo tài chính quý 4',
      shortLabel: 'Quý 4/2026',
      quarter: 4,
      year: 2026,
      isLatest: !list.some((p) => p.id === 'BCTC_2026'),
    })
  }

  // Quý 3/2026
  const q3Files = [
    `${sym}_Q3_2026_HN.md`,
    `${sym}_Q3_2026_me.md`,
    `${sym}_Q3_2026.md`,
    `${sym}_HopNhat_Q3.md`,
    `${sym}_CongTyMe_Q3.md`,
    `${sym}_ThuyetMinh_HopNhat.md`,
    `${sym}_ThuyetMinh_CongTyMe.md`,
  ]
  if (checkPeriodExists('Quy_3_2026', q3Files)) {
    list.push({
      id: 'Quy_3_2026',
      label: 'Báo cáo tài chính quý 3',
      shortLabel: 'Quý 3/2026',
      quarter: 3,
      year: 2026,
      isLatest: !list.some((p) => p.id === 'BCTC_2026' || p.id === 'Quy_4_2026'),
    })
  }

  // Bán niên 2026
  const banNienFiles = [
    `${sym}_BN_2026_HN.md`,
    `${sym}_BN_2026_me.md`,
    `${sym}_BN_2026.md`,
    `${sym}_ThuyetMinh_HopNhat.md`,
    `${sym}_ThuyetMinh_CongTyMe.md`,
    `${sym}_ThuyetMinh_BCTC.md`,
    `${sym}_HopNhat_BanNien.md`,
  ]
  if (checkPeriodExists('Ban_Nien_2026', banNienFiles)) {
    list.push({
      id: 'Ban_Nien_2026',
      label: 'Báo cáo tài chính bán niên',
      shortLabel: 'Bán niên 2026',
      year: 2026,
    })
  }

  // Năm 2025 (Kiểm toán)
  const bctc2025Files = [
    `${sym}_2025_HN.md`,
    `${sym}_2025_me.md`,
    `${sym}_2025.md`,
  ]
  if (checkPeriodExists('BCTC_2025', bctc2025Files)) {
    list.push({
      id: 'BCTC_2025',
      label: 'Báo cáo tài chính năm 2025',
      shortLabel: 'Năm 2025',
      year: 2025,
    })
  }

  return list
}

export interface BctcSplitNotesResult {
  cdktNotes: string
  kqkdNotes: string
  lcttNotes: string
}

export function extractSubNotesFromPhan5(p5Raw: string): BctcSplitNotesResult {
  if (!p5Raw || p5Raw.trim().length === 0) {
    return { cdktNotes: '', kqkdNotes: '', lcttNotes: '' }
  }

  const lines = p5Raw.split('\n')
  let currentTarget: 'cdkt' | 'kqkd' | 'lctt' = 'cdkt'

  const cdktLines: string[] = []
  const kqkdLines: string[] = []
  const lcttLines: string[] = []

  let startIndex = 0
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    if (/^#{1,3}\s*(?:##)?\s*PHẦN\s+5/i.test(lines[i].trim())) {
      startIndex = i + 1
      break
    }
  }

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    const headingMatch = trimmed.match(/^#{2,4}\s*(?:([IVXLCDM]+|\d+)\.|\bThuyết minh\s+(\d+)[:\s]+)?\s*([^\r\n]+)/i)
    if (headingMatch && !trimmed.match(/^#+\s*PHẦN/i)) {
      const numOrRoman = (headingMatch[1] || headingMatch[2] || '').toUpperCase()
      const title = (headingMatch[3] || '').toUpperCase()

      const isKqkdHeading =
        (title.includes('KẾT QUẢ') && (title.includes('KINH DOANH') || title.includes('HOẠT ĐỘNG'))) ||
        title.includes('DOANH THU VÀ CHI PHÍ') ||
        (numOrRoman === 'VI' && (title.includes('THÔNG TIN BỔ SUNG') || title.includes('KHOẢN MỤC') || title.includes('BÁO CÁO'))) ||
        (numOrRoman === 'II' && (title.includes('THUYẾT MINH') || title.includes('BÁO CÁO') || title.includes('KẾT QUẢ'))) ||
        (numOrRoman === '6' && title.includes('KẾT QUẢ')) ||
        title.startsWith('DOANH THU BÁN HÀNG') ||
        title.startsWith('TỔNG DOANH THU') ||
        title.startsWith('DOANH THU CUNG CẤP DỊCH VỤ') ||
        title.startsWith('GIÁ VỐN HÀNG BÁN') ||
        title.startsWith('DOANH THU HOẠT ĐỘNG TÀI CHÍNH') ||
        title.startsWith('CHI PHÍ TÀI CHÍNH') ||
        title.startsWith('CHI PHÍ BÁN HÀNG') ||
        title.startsWith('CHI PHÍ QUẢN LÝ') ||
        title.startsWith('CHI PHÍ SẢN XUẤT') ||
        title.startsWith('THU NHẬP KHÁC') ||
        title.startsWith('CHI PHÍ KHÁC') ||
        title.startsWith('CHI PHÍ THUẾ') ||
        /^(?:##|###|####)\s+(?:Thuyết minh\s+)?\d+[\.:\s]+(?:TỔNG\s+)?DOANH THU/i.test(trimmed)

      const isLcttHeading =
        title.includes('LƯU CHUYỂN TIỀN TỆ') ||
        (numOrRoman === 'VII' && (title.includes('THÔNG TIN BỔ SUNG') || title.includes('LƯU CHUYỂN') || title.includes('TIỀN TỆ'))) ||
        title.includes('BÊN LIÊN QUAN') ||
        title.includes('GIAO DỊCH VỚI CÁC BÊN') ||
        title.includes('NGHIỆP VỤ VỚI CÁC BÊN') ||
        title.includes('THÙ LAO VÀ THƯỞNG') ||
        title.includes('LƯƠNG, THÙ LAO') ||
        (numOrRoman === 'VIII' && title.includes('THÔNG TIN KHÁC')) ||
        (numOrRoman === 'III' && title.includes('BÊN LIÊN QUAN')) ||
        (numOrRoman === '7' && (title.includes('LƯU CHUYỂN') || title.includes('THÔNG TIN KHÁC')))

      const isCdktHeading =
        title.includes('CÂN ĐỐI KẾ TOÁN') ||
        title.includes('TÌNH HÌNH TÀI CHÍNH') ||
        (numOrRoman === 'V' && (title.includes('THÔNG TIN BỔ SUNG') || title.includes('CÁC SỰ KIỆN') || title.includes('GIAO DỊCH TRỌNG YẾU'))) ||
        (numOrRoman === 'I' && (title.includes('THUYẾT MINH') || title.includes('CÂN ĐỐI'))) ||
        (numOrRoman === '5' && title.includes('CÂN ĐỐI KẾ TOÁN')) ||
        title.includes('TIỀN VÀ CÁC KHOẢN TƯƠNG ĐƯƠNG') ||
        title.includes('ĐẦU TƯ TÀI CHÍNH') ||
        title.includes('PHẢI THU') ||
        title.includes('HÀNG TỒN KHO') ||
        title.includes('TÀI SẢN CỐ ĐỊNH') ||
        title.includes('VAY VÀ NỢ') ||
        title.includes('VỐN CHỦ SỞ HỮU')

      if (isKqkdHeading) {
        currentTarget = 'kqkd'
      } else if (isLcttHeading) {
        currentTarget = 'lctt'
      } else if (isCdktHeading) {
        currentTarget = 'cdkt'
      }
    }

    if (currentTarget === 'kqkd') {
      kqkdLines.push(line)
    } else if (currentTarget === 'lctt') {
      lcttLines.push(line)
    } else {
      cdktLines.push(line)
    }
  }

  return {
    cdktNotes: cdktLines.join('\n').trim(),
    kqkdNotes: kqkdLines.join('\n').trim(),
    lcttNotes: lcttLines.join('\n').trim(),
  }
}

function buildBctcCandidateFiles(
  sym: string,
  type: 'HopNhat' | 'CongTyMe',
  preferredPeriod?: string
): { scanSubDirs: string[]; candidateFiles: string[] } {
  let scanSubDirs = PERIOD_SUBDIRS
  let isStrictPeriod = false
  const cleanPeriod = preferredPeriod?.trim()
  if (cleanPeriod && /^[A-Za-z0-9_-]{2,32}$/.test(cleanPeriod)) {
    scanSubDirs = [cleanPeriod]
    isStrictPeriod = true
  }

  const isHN = type === 'HopNhat'
  const suffix = isHN ? 'HN' : 'me'
  let candidateFiles: string[] = []
  if (isStrictPeriod && (cleanPeriod === 'BCTC_2026' || cleanPeriod === '2026')) {
    candidateFiles = [
      `${sym}_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_2026.md`] : []),
    ]
  } else if (isStrictPeriod && cleanPeriod === 'Quy_4_2026') {
    candidateFiles = [
      `${sym}_Q4_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_Q4_2026.md`] : []),
      `${sym}_${type}_Q4.md`,
      `${sym}_ThuyetMinh_${type}.md`,
      ...(isHN ? [`${sym}_ThuyetMinh_BCTC.md`] : []),
    ]
  } else if (isStrictPeriod && cleanPeriod === 'Ban_Nien_2026') {
    candidateFiles = [
      `${sym}_BN_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_BN_2026.md`] : []),
      sym + '_ThuyetMinh_' + type + '.md',
      ...(type === 'HopNhat' ? [sym + '_ThuyetMinh_BCTC.md', sym + '_HopNhat_BanNien.md', sym + '_BanNien.md'] : [sym + '_CongTyMe_BanNien.md']),
    ]
  } else if (isStrictPeriod && cleanPeriod === 'Quy_3_2026') {
    candidateFiles = [
      `${sym}_Q3_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_Q3_2026.md`] : []),
      sym + '_' + type + '_Q3.md',
      sym + '_ThuyetMinh_' + type + '.md',
      ...(type === 'HopNhat' ? [sym + '_ThuyetMinh_BCTC.md'] : []),
    ]
  } else if (isStrictPeriod && (cleanPeriod === 'BCTC_2025' || cleanPeriod === '2025')) {
    candidateFiles = [
      `${sym}_2025_${suffix}.md`,
      ...(isHN ? [`${sym}_2025.md`] : []),
    ]
  } else {
    candidateFiles = [
      `${sym}_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_2026.md`] : []),
      `${sym}_Q4_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_Q4_2026.md`] : []),
      `${sym}_Q3_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_Q3_2026.md`] : []),
      `${sym}_BN_2026_${suffix}.md`,
      ...(isHN ? [`${sym}_BN_2026.md`] : []),
      `${sym}_2025_${suffix}.md`,
      ...(isHN ? [`${sym}_2025.md`] : []),
      sym + '_' + type + '_Q3.md',
      sym + '_ThuyetMinh_' + type + '.md',
      ...(type === 'HopNhat' ? [sym + '_ThuyetMinh_BCTC.md', sym + '_HopNhat_BanNien.md'] : []),
    ]
  }

  return { scanSubDirs, candidateFiles }
}

export interface BctcParseOptions {
  includeNotes?: boolean
}

const BCTC_REPORT_CACHE_MAX = 40
const BCTC_REPORT_CACHE_TTL_MS = 5 * 60 * 1000
const _parsedBctcCache = new Map<string, { data: BctcReportData; time: number; mtimeMs?: number }>()

function getCachedBctcReport(cacheKey: string, mtimeMs?: number): BctcReportData | null {
  const entry = _parsedBctcCache.get(cacheKey)
  if (!entry) return null
  if (Date.now() - entry.time > BCTC_REPORT_CACHE_TTL_MS) {
    _parsedBctcCache.delete(cacheKey)
    return null
  }
  if (mtimeMs !== undefined && entry.mtimeMs !== mtimeMs) {
    _parsedBctcCache.delete(cacheKey)
    return null
  }
  _parsedBctcCache.delete(cacheKey)
  _parsedBctcCache.set(cacheKey, entry)
  return entry.data
}

function setCachedBctcReport(cacheKey: string, data: BctcReportData, mtimeMs?: number): void {
  if (_parsedBctcCache.has(cacheKey)) {
    _parsedBctcCache.delete(cacheKey)
  } else if (_parsedBctcCache.size >= BCTC_REPORT_CACHE_MAX) {
    const oldestKey = _parsedBctcCache.keys().next().value
    if (oldestKey) _parsedBctcCache.delete(oldestKey)
  }
  _parsedBctcCache.set(cacheKey, { data, time: Date.now(), mtimeMs })
}

export function getBctcReport(
  ticker: string,
  preferredType: 'HopNhat' | 'CongTyMe' = 'HopNhat',
  preferredPeriod?: string,
  strictType = false,
  options?: BctcParseOptions
): BctcReportData | null {
  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()

  const availableTypes: ('HopNhat' | 'CongTyMe')[] = []

  const checkFileExists = (type: 'HopNhat' | 'CongTyMe') => {
    const { scanSubDirs, candidateFiles } = buildBctcCandidateFiles(sym, type, preferredPeriod)

    for (const sub of scanSubDirs) {
      // 1. Local dir
      const localDir = sub ? path.join(LOCAL_DIR, sub) : LOCAL_DIR
      if (fs.existsSync(localDir)) {
        for (const fname of candidateFiles) {
          const p = path.join(localDir, fname)
          if (fs.existsSync(p)) return p
        }
      }

      // 2. External dir
      if (EXTERNAL_DIR && fs.existsSync(/*turbopackIgnore: true*/ EXTERNAL_DIR)) {
        const extDir = sub ? path.join(EXTERNAL_DIR, sub) : EXTERNAL_DIR
        if (fs.existsSync(/*turbopackIgnore: true*/ extDir)) {
          for (const fname of candidateFiles) {
            const ep = path.join(extDir, fname)
            if (fs.existsSync(/*turbopackIgnore: true*/ ep)) return ep
          }
        }
      }
    }
    return null
  }

  const hopNhatPath = checkFileExists('HopNhat')
  if (hopNhatPath) availableTypes.push('HopNhat')

  const congTyMePath = checkFileExists('CongTyMe')
  if (congTyMePath) availableTypes.push('CongTyMe')

  if (availableTypes.length === 0) {
    return null
  }

  if (strictType && !availableTypes.includes(preferredType)) {
    return null
  }

  const selectedType: 'HopNhat' | 'CongTyMe' = availableTypes.includes(preferredType)
    ? preferredType
    : availableTypes[0]

  const activeFilePath = selectedType === 'HopNhat' ? hopNhatPath : congTyMePath
  if (!activeFilePath || !fs.existsSync(activeFilePath)) {
    return null
  }

  const includeNotes = options?.includeNotes !== false
  const mtimeMs = fs.statSync(activeFilePath).mtimeMs
  const cacheKey = `local:${activeFilePath}:${selectedType}:${availableTypes.join(',')}:${includeNotes ? 1 : 0}`
  const cached = getCachedBctcReport(cacheKey, mtimeMs)
  if (cached) return cached

  const raw = fs.readFileSync(activeFilePath, 'utf-8')
  const parsed = parseBctcMarkdown(sym, selectedType, availableTypes, activeFilePath, raw, options)
  setCachedBctcReport(cacheKey, parsed, mtimeMs)
  return parsed
}

export async function getBctcReportAsync(
  ticker: string,
  preferredType: 'HopNhat' | 'CongTyMe' = 'HopNhat',
  preferredPeriod?: string,
  strictType = false,
  options?: BctcParseOptions
): Promise<BctcReportData | null> {
  const local = getBctcReport(ticker, preferredType, preferredPeriod, strictType, options)
  if (local) return local

  if (!ticker) return null
  const sym = ticker.toUpperCase().trim()
  await ensureFreshR2Manifest()

  const findR2KeyForType = (type: 'HopNhat' | 'CongTyMe') => {
    const { scanSubDirs, candidateFiles } = buildBctcCandidateFiles(sym, type, preferredPeriod)
    const keys: string[] = []
    for (const sub of scanSubDirs) {
      const prefix = sub ? `content/bctc/${sub}` : 'content/bctc'
      for (const fname of candidateFiles) {
        keys.push(`${prefix}/${fname}`)
      }
    }
    return findFirstR2Key(keys)
  }

  const availableTypes: ('HopNhat' | 'CongTyMe')[] = []
  const hopNhatKey = findR2KeyForType('HopNhat')
  if (hopNhatKey) availableTypes.push('HopNhat')
  const congTyMeKey = findR2KeyForType('CongTyMe')
  if (congTyMeKey) availableTypes.push('CongTyMe')

  if (availableTypes.length === 0) return null

  if (strictType && !availableTypes.includes(preferredType)) {
    return null
  }

  const selectedType: 'HopNhat' | 'CongTyMe' = availableTypes.includes(preferredType)
    ? preferredType
    : availableTypes[0]

  const activeKey = selectedType === 'HopNhat' ? hopNhatKey : congTyMeKey
  if (!activeKey) return null

  const includeNotes = options?.includeNotes !== false
  const cacheKey = `r2:${activeKey}:${selectedType}:${availableTypes.join(',')}:${includeNotes ? 1 : 0}`
  const cached = getCachedBctcReport(cacheKey)
  if (cached) return cached

  const raw = await fetchR2Text(activeKey)
  if (!raw) return null

  const parsed = parseBctcMarkdown(sym, selectedType, availableTypes, activeKey, raw, options)
  setCachedBctcReport(cacheKey, parsed)
  return parsed
}

export function parseBctcMarkdown(
  sym: string,
  selectedType: 'HopNhat' | 'CongTyMe',
  availableTypes: ('HopNhat' | 'CongTyMe')[],
  activeFilePath: string,
  rawInput: string,
  options?: BctcParseOptions
): BctcReportData {
  const raw = stripBctcAiPreamble(rawInput)
  // Xác định kỳ báo cáo thực tế
  let periodKey = 'Quy_3_2026'
  let periodLabel = 'Báo cáo tài chính quý 3'
  if (
    activeFilePath.includes('BCTC_2026') ||
    /(?:^|[\\/])[A-Z0-9]{2,6}_2026(?:_(?:HN|me))?\.md$/i.test(activeFilePath)
  ) {
    periodKey = 'BCTC_2026'
    periodLabel = 'Báo cáo tài chính năm 2026 (KT)'
  } else if (activeFilePath.includes('Ban_Nien_2026') || activeFilePath.includes('BanNien') || activeFilePath.includes('_BN_')) {
    periodKey = 'Ban_Nien_2026'
    periodLabel = 'Báo cáo tài chính bán niên'
  } else if (activeFilePath.includes('Quy_4_2026') || activeFilePath.includes('_Q4')) {
    periodKey = 'Quy_4_2026'
    periodLabel = 'Báo cáo tài chính quý 4'
  } else if (activeFilePath.includes('Quy_3_2026') || activeFilePath.includes('_Q3')) {
    periodKey = 'Quy_3_2026'
    periodLabel = 'Báo cáo tài chính quý 3'
  } else if (activeFilePath.includes('BCTC_2025') || activeFilePath.includes('_2025')) {
    periodKey = 'BCTC_2025'
    periodLabel = 'Báo cáo tài chính năm 2025'
  }

  const lines = raw.split('\n')

  const defaultPeriodTitle =
    periodKey === 'BCTC_2026'
      ? 'NĂM 2026 (KIỂM TOÁN)'
      : periodKey === 'Quy_4_2026'
      ? 'QUÝ 4/2026'
      : periodKey === 'Quy_3_2026'
      ? 'QUÝ 3/2026'
      : periodKey === 'BCTC_2025'
      ? 'NĂM 2025'
      : 'BÁN NIÊN 2026'
  let title = `${sym} - BÁO CÁO TÀI CHÍNH & THUYẾT MINH ${defaultPeriodTitle} (${selectedType === 'HopNhat' ? 'Hợp nhất' : 'Công ty mẹ'})`
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const l = lines[i].trim()
    if (l.startsWith('# ')) {
      let rawH1 = l.replace(/^#\s+/, '').replace(/\*\*/g, '').trim()
      // Chuẩn hóa tiêu đề: loại bỏ văn bản OCR nhầm lẫn "Giữa niên độ" cho file Quý 3 mà không gây lặp "Quý 3/2026 QUÝ III"
      if (periodKey === 'Quy_3_2026' && /giữa niên độ/i.test(rawH1)) {
        if (/quý\s*(?:3|iii)/i.test(rawH1)) {
          rawH1 = rawH1
            .replace(/\(\s*báo\s*cáo\s*tài\s*chính\s*giữa\s*niên\s*độ\s*\)/gi, '')
            .replace(/\bgiữa\s*niên\s*độ\b/gi, '')
            .replace(/\s{2,}/g, ' ')
            .trim()
        } else {
          rawH1 = rawH1
            .replace(/\(Báo cáo tài chính Giữa niên độ\)/i, '(Báo cáo Quý 3/2026)')
            .replace(/giữa niên độ/i, 'Quý 3/2026')
        }
      }
      title = rawH1
      break
    }
  }

  // Phát hiện công ty độc lập không có công ty con (VD: AAM_Q3_2026.md) để không gắn nhầm nhãn "BCTC Hợp nhất"
  const fileBase = path.basename(activeFilePath)
  const fileIndicatesConsolidated = /_HN\.md$|HopNhat/i.test(fileBase)
  const titleIndicatesConsolidated = /HỢP\s*NHẤT/i.test(title) || /HỢP\s*NHẤT/i.test(raw.slice(0, 600))
  const isStandalone =
    selectedType === 'HopNhat' &&
    availableTypes.length === 1 &&
    !fileIndicatesConsolidated &&
    !titleIndicatesConsolidated

  // 1. Kiểm tra xem tài liệu có PHẦN 5 riêng biệt không để tự động tích hợp Thuyết minh vào Phần 2, 3, 4
  const p5Match = raw.match(/^(?:#{1,4}\s*(?:##)?\s*PHẦN\s+5[:\s]+[^\n]*)/im)
  const subNotes = p5Match ? extractSubNotesFromPhan5(raw.slice(p5Match.index)) : null
  const hasExternalPhan5 = !!p5Match

  // Tách các Phần: # PHẦN, ## PHẦN, ### PHẦN 0, 1, 2, 3, 4...
  const sectionRegex = /^#{1,4}\s*(?:##)?\s*(?:\*\*)?PHẦN\s+(\d+)[:.\s]+([^\n]+)/gim
  const matches: { number: number; title: string; index: number }[] = []
  let match: RegExpExecArray | null

  while ((match = sectionRegex.exec(raw)) !== null) {
    matches.push({
      number: Number(match[1]),
      title: match[2].replace(/\*\*/g, '').trim(),
      index: match.index,
    })
  }

  // Fallback cho BCTC không ghi chữ "PHẦN X:" mà dùng heading cấp 2 (## BÁO CÁO TÌNH HÌNH TÀI CHÍNH, ## BẢNG CÂN ĐỐI...)
  // Khử trùng lặp tiêu đề lặp lại theo trang PDF (VD: MBS_Q3_2026.md tránh bị tách thành 27 tab)
  if (matches.length === 0) {
    const h2Regex = /^##\s+([^\n]+)/gm
    const seenFallbackTitles = new Set<string>()
    let h2Match: RegExpExecArray | null
    while ((h2Match = h2Regex.exec(raw)) !== null) {
      const headingTitle = h2Match[1].replace(/\*\*/g, '').trim()
      const upper = headingTitle.toUpperCase()
      if (upper === 'MỤC LỤC' || upper.startsWith('CÔNG BỐ THÔNG TIN')) continue
      const normKey = upper.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
      if (seenFallbackTitles.has(normKey)) continue
      seenFallbackTitles.add(normKey)
      // Đánh số tuần tự 1, 2, 3... khớp hoàn toàn giữa tiêu đề và nút tab
      const secNum = matches.length + 1
      matches.push({
        number: secNum,
        title: headingTitle,
        index: h2Match.index,
      })
    }
  }

  const sections: BctcSection[] = []
  const sectionCountMap: Record<number, number> = {}
  const usedIds = new Set<string>()

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i]
    sectionCountMap[current.number] = (sectionCountMap[current.number] || 0) + 1
    const occurrence = sectionCountMap[current.number]

    let secId = `phan-${current.number}`
    let colIndex = occurrence
    while (usedIds.has(secId)) {
      secId = `phan-${current.number}-${colIndex}`
      colIndex++
    }
    usedIds.add(secId)

    const nextIndex = i + 1 < matches.length ? matches[i + 1].index : raw.length
    const sectionRaw = raw.slice(current.index, nextIndex)

    const firstLineBreak = sectionRaw.indexOf('\n')
    let bodyMarkdown = firstLineBreak !== -1 ? sectionRaw.slice(firstLineBreak + 1).trim() : ''

    let hasAttachedNotes = false
    let customTitle = `PHẦN ${current.number}: ${current.title}`
    let customShortTitle = getSectionShortTitle(current.number, current.title)

    // Nếu tài liệu có PHẦN 5 tách rời, tự động gắn Thuyết minh chi tiết tương ứng vào Phần 2, 3, 4
    if (hasExternalPhan5 && subNotes) {
      if (
        current.number === 2 &&
        subNotes.cdktNotes &&
        !bodyMarkdown.includes('THUYẾT MINH CHI TIẾT BẢNG CÂN ĐỐI KẾ TOÁN')
      ) {
        bodyMarkdown = `<div id="bang-chinh-${secId}" class="scroll-mt-24"></div>\n\n` +
          bodyMarkdown +
          `\n\n---\n\n<div id="thuyet-minh-${secId}" class="scroll-mt-24 pt-6 pb-2">\n` +
          `<div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 mb-4">\n` +
          `  <div class="flex items-center gap-2.5">\n` +
          `    <span class="text-lg">📑</span>\n` +
          `    <div>\n` +
          `      <div class="text-sm font-bold text-foreground">THUYẾT MINH CHI TIẾT BẢNG CÂN ĐỐI KẾ TOÁN</div>\n` +
          `      <div class="text-xs text-muted-foreground">Toàn bộ các bảng biểu và phụ lục giải trình tiền mặt, đầu tư tài chính, công nợ, tồn kho, TSCĐ, nợ vay, nguồn vốn...</div>\n` +
          `    </div>\n` +
          `  </div>\n` +
          `  <a href="#bang-chinh-${secId}" class="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline px-3 py-1.5 rounded-lg bg-background/80 border border-border shadow-2xs">\n` +
          `    ↑ Về Bảng chính\n` +
          `  </a>\n` +
          `</div>\n` +
          `</div>\n\n${subNotes.cdktNotes}`
        hasAttachedNotes = true
        customTitle = `PHẦN 2: ${current.title.replace(/\s*\(GIỮA NIÊN ĐỘ\)/i, '')} & THUYẾT MINH CHI TIẾT`
        customShortTitle = '2. Bảng CĐKT & Thuyết minh'
      } else if (
        current.number === 3 &&
        subNotes.kqkdNotes &&
        !bodyMarkdown.includes('THUYẾT MINH CHI TIẾT KẾT QUẢ KINH DOANH')
      ) {
        bodyMarkdown = `<div id="bang-chinh-${secId}" class="scroll-mt-24"></div>\n\n` +
          bodyMarkdown +
          `\n\n---\n\n<div id="thuyet-minh-${secId}" class="scroll-mt-24 pt-6 pb-2">\n` +
          `<div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 mb-4">\n` +
          `  <div class="flex items-center gap-2.5">\n` +
          `    <span class="text-lg">📑</span>\n` +
          `    <div>\n` +
          `      <div class="text-sm font-bold text-foreground">THUYẾT MINH CHI TIẾT BÁO CÁO KẾT QUẢ KINH DOANH</div>\n` +
          `      <div class="text-xs text-muted-foreground">Toàn bộ các bảng biểu và phụ lục giải trình doanh thu bán hàng, giảm trừ, giá vốn, chi phí tài chính, chi phí quản lý...</div>\n` +
          `    </div>\n` +
          `  </div>\n` +
          `  <a href="#bang-chinh-${secId}" class="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline px-3 py-1.5 rounded-lg bg-background/80 border border-border shadow-2xs">\n` +
          `    ↑ Về Bảng chính\n` +
          `  </a>\n` +
          `</div>\n` +
          `</div>\n\n${subNotes.kqkdNotes}`
        hasAttachedNotes = true
        customTitle = `PHẦN 3: ${current.title} & THUYẾT MINH CHI TIẾT`
        customShortTitle = '3. Báo cáo KQKD & Thuyết minh'
      } else if (
        current.number === 4 &&
        subNotes.lcttNotes &&
        !bodyMarkdown.includes('THUYẾT MINH LƯU CHUYỂN TIỀN TỆ')
      ) {
        bodyMarkdown = `<div id="bang-chinh-${secId}" class="scroll-mt-24"></div>\n\n` +
          bodyMarkdown +
          `\n\n---\n\n<div id="thuyet-minh-${secId}" class="scroll-mt-24 pt-6 pb-2">\n` +
          `<div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/25 mb-4">\n` +
          `  <div class="flex items-center gap-2.5">\n` +
          `    <span class="text-lg">📑</span>\n` +
          `    <div>\n` +
          `      <div class="text-sm font-bold text-foreground">THUYẾT MINH LƯU CHUYỂN TIỀN TỆ & CÁC BÊN LIÊN QUAN</div>\n` +
          `      <div class="text-xs text-muted-foreground">Toàn bộ các bảng biểu và phụ lục giải trình lưu chuyển tiền tệ, thù lao HĐQT/BKS, các giao dịch trọng yếu...</div>\n` +
          `    </div>\n` +
          `  </div>\n` +
          `  <a href="#bang-chinh-${secId}" class="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline px-3 py-1.5 rounded-lg bg-background/80 border border-border shadow-2xs">\n` +
          `    ↑ Về Bảng chính\n` +
          `  </a>\n` +
          `</div>\n` +
          `</div>\n\n${subNotes.lcttNotes}`
        hasAttachedNotes = true
        customTitle = `PHẦN 4: ${current.title} & THUYẾT MINH CHI TIẾT`
        customShortTitle = '4. Báo cáo LCTT & Thuyết minh'
      }
    }

    const contentHtml = formatMarkdownToHtml(bodyMarkdown)
    const secTableCount = (contentHtml.match(/<table/gi) || []).length

    if (!hasAttachedNotes) {
      if (occurrence > 1) {
        if (current.number === 5) {
          customShortTitle = '5. Toàn bộ TM'
        } else {
          customShortTitle = `${customShortTitle} (${occurrence})`
        }
      } else if (current.number === 5 && (current.title.toUpperCase().includes('CHỌN LỌC') || current.title.toUpperCase().includes('TRỌNG YẾU'))) {
        customShortTitle = '5. TM chọn lọc'
      }
    }

    sections.push({
      id: secId,
      number: current.number,
      title: customTitle,
      shortTitle: customShortTitle,
      contentHtml,
      rawMarkdown: bodyMarkdown,
      hasContent: bodyMarkdown.length > 0,
      tableCount: secTableCount,
      hasAttachedNotes,
    })
  }

  // Nếu không regex được PHẦN, đưa toàn bộ vào 1 section
  if (sections.length === 0) {
    const contentHtml = formatMarkdownToHtml(raw)
    const totalTableCount = (contentHtml.match(/<table/gi) || []).length
    sections.push({
      id: 'toan-bo',
      number: 1,
      title: 'Toàn bộ nội dung Thuyết minh BCTC',
      shortTitle: 'Toàn bộ Thuyết minh',
      contentHtml,
      rawMarkdown: raw,
      hasContent: raw.length > 0,
      tableCount: totalTableCount,
    })
  }

  // Tính tổng số bảng biểu gốc chính xác KHÔNG cần parse lại toàn bộ markdown lần 2
  const markdownSepCount = (raw.match(/^\s*\|[\s-:|]+\|\s*$/gm) || []).filter((l) => l.includes('-')).length
  const sectionSumTables = sections.reduce((sum, s) => sum + s.tableCount, 0)
  const totalTableCount = hasExternalPhan5
    ? markdownSepCount || sectionSumTables
    : sectionSumTables

  const notes = options?.includeNotes === false ? undefined : extractNotesFromRaw(raw)

  return {
    ticker: sym,
    reportType: selectedType,
    reportTypeLabel: isStandalone ? 'BCTC Riêng' : selectedType === 'HopNhat' ? 'Hợp nhất' : 'Công ty mẹ',
    isStandalone,
    periodKey,
    periodLabel,
    availablePeriods: getAvailableBctcPeriods(sym),
    title,
    hasReport: true,
    sections,
    notes,
    availableTypes,
    tableCount: totalTableCount,
  }
}

export function extractNotesFromRaw(rawMarkdown: string): BctcNoteItem[] {
  const lines = rawMarkdown.split('\n')
  const notes: BctcNoteItem[] = []
  const usedNoteIds = new Set<string>()
  let currentSection = 0
  let currentSubSection = 0
  let currentNote: {
    id: string
    sectionNumber: number
    parentSectionNumber?: number
    semanticSection?: number
    noteNumber: string
    title: string
    rawTitle: string
    lines: string[]
  } | null = null

  const finishCurrentNote = () => {
    if (!currentNote) return
    const body = currentNote.lines.join('\n').trim()
    const contentHtml = formatMarkdownToHtml(body)
    const tableCount = (contentHtml.match(/<table/gi) || []).length
    notes.push({
      id: currentNote.id,
      sectionNumber: currentNote.sectionNumber,
      parentSectionNumber: currentNote.parentSectionNumber,
      semanticSection: currentNote.semanticSection,
      noteNumber: currentNote.noteNumber,
      title: currentNote.title,
      rawTitle: currentNote.rawTitle,
      rawMarkdown: body,
      contentHtml,
      tableCount,
    })
    currentNote = null
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // 1. Nhận diện đầu mục PHẦN lớn (# PHẦN, ## PHẦN)
    const secMatch = line.match(/^#{1,4}\s*(?:##)?\s*PHẦN\s+(\d+)[:\s]+([^\r\n]+)/i)
    if (secMatch) {
      finishCurrentNote()
      currentSection = parseInt(secMatch[1], 10)
      currentSubSection = 0
      continue
    }

    // 2. Nhận diện các phân nhóm La Mã lớn trong Phần 5 (I., II., III., V., VI., VII., VIII...)
    const subSecMatch = line.match(/^#{2}\s+(?:[IVXLCDM]+\.)\s*([^\r\n]+)/i)
    if (subSecMatch && currentSection >= 5) {
      const subTitleUpper = subSecMatch[1].toUpperCase()
      if (subTitleUpper.includes('CÂN ĐỐI KẾ TOÁN') || subTitleUpper.includes('TÌNH HÌNH TÀI CHÍNH')) {
        currentSubSection = 2
      } else if (subTitleUpper.includes('KẾT QUẢ') && (subTitleUpper.includes('KINH DOANH') || subTitleUpper.includes('HOẠT ĐỘNG'))) {
        currentSubSection = 3
      } else if (subTitleUpper.includes('LƯU CHUYỂN TIỀN TỆ')) {
        currentSubSection = 4
      } else if (subTitleUpper.includes('BÊN LIÊN QUAN') || subTitleUpper.includes('THÔNG TIN KHÁC') || subTitleUpper.includes('GIAO DỊCH VỚI')) {
        currentSubSection = 4
      }
      continue
    }

    // 3. Nhận diện từng note cụ thể:
    // Hỗ trợ:
    // - ### 1. Tiền...
    // - ## 4. TIỀN VÀ CÁC KHOẢN... (như trong HAH)
    // - ### Thuyết minh 1: Tiền...
    const noteMatch = line.match(/^#{2,3}\s+(?:Thuyết minh\s+(\d+)[:\s]+|([A-Za-z0-9\.]+)\.?\s+)?([^\r\n]+)/i)
    if (noteMatch && !line.match(/^#+\s*PHẦN/i)) {
      finishCurrentNote()
      const rawTitle = (noteMatch[3] || '').trim()
      const rawPrefix = (noteMatch[2] || noteMatch[1] || '').trim()
      const noteNum = rawPrefix.replace(/\.$/, '')
      const title = rawTitle.replace(/^[\d\.\s]+/, '').trim()

      let semanticSec = currentSection
      if (currentSection >= 5) {
        if (currentSubSection > 0) {
          semanticSec = currentSubSection
        } else {
          const tUp = (title || rawTitle).toUpperCase()
          if (
            tUp.includes('DOANH THU') ||
            tUp.includes('GIÁ VỐN') ||
            tUp.includes('CHI PHÍ TÀI CHÍNH') ||
            tUp.includes('CHI PHÍ BÁN HÀNG') ||
            tUp.includes('CHI PHÍ QUẢN LÝ') ||
            tUp.includes('THUẾ') ||
            tUp.includes('LÃI CƠ BẢN') ||
            tUp.includes('EPS') ||
            tUp.includes('KẾT QUẢ KINH DOANH')
          ) {
            semanticSec = 3
          } else if (
            tUp.includes('TIỀN') ||
            tUp.includes('ĐẦU TƯ TÀI CHÍNH') ||
            tUp.includes('PHẢI THU') ||
            tUp.includes('HÀNG TỒN KHO') ||
            tUp.includes('TÀI SẢN') ||
            tUp.includes('CHI PHÍ TRẢ TRƯỚC') ||
            tUp.includes('PHẢI TRẢ') ||
            tUp.includes('VAY') ||
            tUp.includes('VỐN CHỦ SỞ HỮU') ||
            tUp.includes('NỢ')
          ) {
            semanticSec = 2
          } else if (tUp.includes('LƯU CHUYỂN TIỀN TỆ') || tUp.includes('BÊN LIÊN QUAN') || tUp.includes('GIAO DỊCH VỚI')) {
            semanticSec = 4
          }
        }
      }

      let noteId = 'sec-' + semanticSec + '-note-' + (noteNum || notes.length + 1)
      let nSuffix = 2
      while (usedNoteIds.has(noteId)) {
        noteId = `sec-${semanticSec}-note-${noteNum || notes.length + 1}-${nSuffix}`
        nSuffix++
      }
      usedNoteIds.add(noteId)

      currentNote = {
        id: noteId,
        sectionNumber: semanticSec,
        parentSectionNumber: currentSection,
        semanticSection: semanticSec,
        noteNumber: noteNum,
        title: title || rawTitle,
        rawTitle: line.replace(/^#{2,3}\s+/, '').trim(),
        lines: [],
      }
    } else if (currentNote) {
      currentNote.lines.push(line)
    }
  }

  finishCurrentNote()
  return notes
}
