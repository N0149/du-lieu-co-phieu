import fs from 'node:fs'
import path from 'node:path'
import { marked } from 'marked'
import { readLiveJsonFile } from './live-json-cache'
import { ensureFreshR2Manifest, fetchR2Text, listR2KeysByPrefix } from './r2-client'
import {
  computeThreeEngineScore,
  computeFallbackScore,
  computeDailyScoreSeries,
  getScoreClassification,
  type ScoringModelParams,
  type DynamicScoreBreakdown,
  type DailyScorePoint,
  type ScoreUpdateEvent,
  type SlugUpdateHistory,
} from './nghien-cuu-ai-scoring'
import {
  fetchAllResearchQuotes,
  fetchBatchDailyCloseHistories,
  fetchDailyCloseHistory,
  getStaticFallbackQuoteMap,
  type DailyQuoteSnapshot,
  type DailyClosePoint,
} from './nghien-cuu-ai-live-prices'

export {
  getScoreClassification,
  computeThreeEngineScore,
  computeDailyScoreSeries,
  type ScoringModelParams,
  type DynamicScoreBreakdown,
  type DailyScorePoint,
  type ScoreUpdateEvent,
  type SlugUpdateHistory,
}

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const SNAPSHOT_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'nghien_cuu_ai_snapshot.json')
const SCORING_PARAMS_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'nghien_cuu_ai_scoring_params.json')
const UPDATES_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'nghien_cuu_ai_updates.json')

const getLiveNghienCuuAiSnapshot = (): any[] => readLiveJsonFile<any[]>(SNAPSHOT_FILE, [], 15_000)
const getLiveScoringParams = (): Record<string, ScoringModelParams> =>
  readLiveJsonFile<Record<string, ScoringModelParams>>(SCORING_PARAMS_FILE, {}, 15_000)
const getLiveUpdatesMap = (): Record<string, SlugUpdateHistory> =>
  readLiveJsonFile<Record<string, SlugUpdateHistory>>(UPDATES_FILE, {}, 15_000)

export interface NghienCuuAiReport {
  slug: string
  ticker: string | null
  title: string
  displayTitle: string
  date: string
  score: number | null // Điểm gốc lúc nghiên cứu (Cấp độ 2 chuẩn hóa tại P0)
  classification: string | null // 'Siêu Hấp Dẫn' | 'Khả Quan' | 'Theo Dõi' | 'Kém Hấp Dẫn'
  price: number | null // Giá lúc nghiên cứu (P0) tính bằng k VND (VD: 50.0 = 50.000đ)
  targetPrice: number | null // Giá SOTP chuẩn hóa / mục tiêu (k VND)
  upside: number | null // Upside SOTP tại thị giá hiện tại (%)
  summary: string
  filename: string
  charCount: number
  tableCount: number
  updatedAt: string

  // Dữ liệu điều chỉnh chính xác theo ngày (3-Engine Formula)
  currentPrice: number | null // Thị giá mới nhất hôm nay (k VND)
  currentScore: number | null // Điểm hiện tại (Cấp 2) tính theo công thức 3 động cơ tại currentPrice
  scoreDelta: number | null // Biến động điểm so với lúc nghiên cứu (currentScore - score)
  currentClassification: string | null // Xếp hạng theo điểm hiện tại

  // Dữ liệu theo ngày & so sánh ngang hàng (Daily Dynamic Scoring)
  isPrimaryForTicker: boolean // true nếu là bản định giá chính thức mới nhất của mã CK
  reportPeriod: string | null // Kỳ BCTC cập nhật (VD: "Q3/2026", "T11/2026")
  scoringParams: ScoringModelParams | null // Tham số mô hình 3 động cơ gốc (cho mô phỏng & kiểm chứng)
  currentBreakdown: DynamicScoreBreakdown | null // Bóc tách 3 động cơ tại thị giá hôm nay
  baseBreakdown: DynamicScoreBreakdown | null // Bóc tách 3 động cơ tại giá lúc nghiên cứu
  prevClosePrice: number | null // Giá đóng cửa phiên liền trước (k VND)
  priceChange1D: number | null // Thay đổi giá trong ngày (k VND)
  priceChangePct1D: number | null // % thay đổi giá hôm nay so với hôm qua
  priceChangePctFromResearch: number | null // % thay đổi giá từ lúc nghiên cứu tới hôm nay
  prevDayScore: number | null // Điểm phiên liền trước
  dailyScoreDelta: number | null // Biến động điểm hôm nay so với phiên liền trước
  scoreDelta1W: number | null // Biến động điểm so với 5 phiên giao dịch trước
  scoreDelta1M: number | null // Biến động điểm so với 20 phiên giao dịch trước
  priceTradingDate: string | null // Ngày giao dịch của thị giá (DD/MM/YYYY)
  priceSource: '24hmoney' | 'entrade' | 'local-history' | 'snapshot' | null
  recentScoreHistory?: DailyScorePoint[] // Chuỗi biến động giá & điểm theo ngày (30–60 phiên gần nhất)

  // Lịch sử cập nhật theo tin tức / sự kiện (Event-Driven Re-Scoring)
  updateHistory?: SlugUpdateHistory | null
  updateEvents?: ScoreUpdateEvent[] // Sắp xếp mới nhất lên trên cùng
  latestUpdate?: ScoreUpdateEvent | null
  totalFundamentalDelta?: number | null // Tổng Δ điểm nội tại cộng dồn qua các sự kiện

  // Cờ hiển thị an toàn cho giao diện công khai (không lộ số điểm VIP)
  hasScore?: boolean
  modelVersion?: 'v1' | 'v2' | 'v2.5' | 'v3' | null
}

export interface NghienCuuAiDetail extends NghienCuuAiReport {
  markdown: string
  contentHtml: string
}

export interface NghienCuuAiKpis {
  total: number
  uniqueScoredTickers: number
  superAttractive: number
  favorable: number
  watchlist: number
  avgScore: string
  maxScore: string
  topReport?: NghienCuuAiReport
  latestTradingDate?: string | null
  fetchedAt?: string
}

const CONTENT_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'content', 'nghien_cuu_ai')
const mdHtmlCache = new Map<string, { mtimeMs: number; markdown: string; contentHtml: string }>()

/**
 * Làm sạch tiêu đề báo cáo cho người dùng chưa nâng VIP / Googlebot SEO (ẩn điểm số định giá).
 */
export function sanitizeReportTitleForPublic(title: string | null | undefined): string {
  const clean = String(title || '')
    .replace(/\.(docx|pdf|doc)$/i, '')
    .trim()
  if (!clean) return 'Báo cáo nghiên cứu chuyên sâu AI'
  return clean
    .replace(/(?:điểm\s*)?[-–:]\s*(?!20\d{2}\b)(\d{2,3}(?:[.,]\d+)?)(?!\d)/gi, '· Định giá chuyên sâu (VIP)')
    .replace(/\b(\d{2,3}(?:[.,]\d+)?)\s*điểm\b/gi, '🔒 ??? điểm')
}

/**
 * Làm sạch tóm tắt báo cáo cho người dùng chưa nâng VIP / SEO meta (che toàn bộ điểm số, CAGR, SOTP/FV5, upside).
 */
export function sanitizeReportSummaryForPublic(
  summary: string | null | undefined,
  ticker?: string | null
): string {
  const raw = String(summary || '').trim()
  const sym = (ticker || '').toUpperCase().trim()
  if (!raw) {
    return sym && sym !== 'MACRO'
      ? `Báo cáo nghiên cứu chuyên sâu 5 trụ cột forensic, rà soát nợ vay, dòng tiền và định giá lãi kép cho cổ phiếu ${sym}.`
      : 'Tài liệu phương pháp và quy trình phân tích cổ phiếu chuyên sâu.'
  }
  if (sym === 'MACRO') return raw

  const redacted = raw
    .replace(/đạt\s*[\d.,]+\s*điểm/gi, 'đạt [🔒 Điểm VIP]')
    .replace(/\b\d{2,3}(?:[.,]\d+)?\s*điểm\b/gi, '[🔒 Điểm VIP]')
    .replace(/(?:CAGR|lãi kép)[^,.;)]*\d+(?:[.,]\d+)?%/gi, 'CAGR [🔒 VIP]')
    .replace(/(?:FV5|SOTP|giá mục tiêu|mục tiêu 5 năm|upside)[^,.;)]*\d[\d.,]*\s*(?:k|đ|đồng|%|VNĐ)?/gi, '[🔒 Định giá VIP]')
    .replace(/tăng\s*[+-]?\d+(?:[.,]\d+)?%/gi, 'upside [🔒 VIP]')

  return redacted.length > 260 ? `${redacted.slice(0, 257).trimEnd()}...` : redacted
}

/**
 * Loại bỏ toàn bộ dữ liệu định giá VIP khỏi 1 bản ghi NghienCuuAiReport trước khi gửi cho Guest/Free hoặc ISR HTML.
 */
export function sanitizeNghienCuuAiReportForPublic(report: NghienCuuAiReport): NghienCuuAiReport {
  const hasScore = Boolean(report.hasScore ?? (report.currentScore != null || report.score != null))
  const modelVersion =
    report.modelVersion ??
    report.currentBreakdown?.modelVersion ??
    report.scoringParams?.modelVersion ??
    null

  return {
    ...report,
    title: sanitizeReportTitleForPublic(report.title),
    displayTitle: sanitizeReportTitleForPublic(report.displayTitle || report.title),
    summary: sanitizeReportSummaryForPublic(report.summary, report.ticker),
    score: null,
    classification: null,
    targetPrice: null,
    upside: null,
    currentScore: null,
    scoreDelta: null,
    currentClassification: null,
    scoringParams: null,
    currentBreakdown: null,
    baseBreakdown: null,
    prevDayScore: null,
    dailyScoreDelta: null,
    scoreDelta1W: null,
    scoreDelta1M: null,
    recentScoreHistory: undefined,
    updateHistory: null,
    updateEvents: [],
    latestUpdate: null,
    totalFundamentalDelta: null,
    hasScore,
    modelVersion,
  }
}

/**
 * Ẩn các chỉ số lộ top cổ phiếu trong KPI khi gửi cho Guest/Free/ISR.
 */
export function sanitizeNghienCuuAiKpisForPublic(kpis: NghienCuuAiKpis): NghienCuuAiKpis {
  return {
    ...kpis,
    avgScore: '🔒',
    maxScore: '🔒',
    topReport: undefined,
  }
}

function parseReportDateMs(dateStr: string | null | undefined): number {
  if (!dateStr) return 0
  const s = String(dateStr).trim()
  if (s.includes('/')) {
    const [d, m, y] = s.split('/')
    const t = Date.UTC(Number(y), Number(m) - 1, Number(d))
    return isNaN(t) ? 0 : t
  }
  const t = Date.parse(s)
  return isNaN(t) ? 0 : t
}

/**
 * Đảm bảo KHÔNG bỏ sót mã cổ phiếu nào ở chế độ "Mỗi mã 1 bản mới nhất" (primaryOnly=true):
 * - Các mã chưa có entry `isPrimaryForTicker=true` trong scoring_params sẽ tự chọn bản mới nhất làm primary.
 * - Các bài Chuyên đề quy trình (`MACRO`) cũng được giữ hiển thị.
 */
function ensurePrimaryCoverage(reports: NghienCuuAiReport[]): NghienCuuAiReport[] {
  const tickersWithPrimary = new Set<string>()
  const byTicker = new Map<string, NghienCuuAiReport[]>()

  for (const r of reports) {
    const t = (r.ticker || '').toUpperCase().trim()
    if (!t || t === 'MACRO') {
      r.isPrimaryForTicker = true
      continue
    }
    if (r.isPrimaryForTicker) {
      tickersWithPrimary.add(t)
    }
    const bucket = byTicker.get(t)
    if (bucket) bucket.push(r)
    else byTicker.set(t, [r])
  }

  for (const [ticker, list] of byTicker.entries()) {
    if (tickersWithPrimary.has(ticker) || list.length === 0) continue
    const best = [...list].sort((a, b) => {
      const scoreA = a.currentScore ?? a.score
      const scoreB = b.currentScore ?? b.score
      if ((scoreB != null) !== (scoreA != null)) return scoreB != null ? 1 : -1
      const dateDiff = parseReportDateMs(b.date) - parseReportDateMs(a.date)
      if (dateDiff !== 0) return dateDiff
      return (b.charCount || 0) - (a.charCount || 0)
    })[0]
    best.isPrimaryForTicker = true
  }

  return reports
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Tính điểm hiện tại điều chỉnh theo thị giá (tương thích ngược + hỗ trợ công thức 3 động cơ nếu có slug/params)
 */
export function calculateCurrentScore(
  baseScore: number | null,
  basePrice: number | null,
  currentPrice: number | null,
  params?: ScoringModelParams | null
): { currentScore: number | null; scoreDelta: number | null } {
  if (params && currentPrice != null && currentPrice > 0) {
    const bd = computeThreeEngineScore(params, currentPrice)
    const refBase = params.baseScore ?? baseScore ?? bd.score
    return {
      currentScore: bd.score,
      scoreDelta: round1(bd.score - refBase),
    }
  }
  return computeFallbackScore(baseScore, basePrice, currentPrice)
}

/**
 * Chuyển đổi công thức LaTeX thô ($...$ và $$...$$) sang HTML/Unicode đẹp mắt (không lộ cú pháp \ge, \rightarrow, \frac...)
 * và tự sửa lỗi in đậm gãy (- *Tiêu đề:**) từ file Word chuyển đổi.
 */
function renderLatexExprToHtml(rawExpr: string): string {
  let s = rawExpr.trim()
  if (!s) return ''

  // Xóa lệnh căn chỉnh/khoảng trắng LaTeX không cần thiết
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, '')
  s = s.replace(/\\(?:quad|qquad|,|;|!|:)/g, ' ')

  // Chuyển \mathbf{...} -> <strong>...</strong>, \text{...}/\mathrm{...}/\textit{...} TRƯỚC \frac
  // để các phân số có chứa \text{ tỷ} bên trong không bị lồng ngoặc nhọn
  for (let pass = 0; pass < 4; pass++) {
    const next = s
      .replace(/\\(?:mathbf|textbf|boldsymbol)\{([^{}]+)\}/g, '<strong>$1</strong>')
      .replace(/\\(?:text|mathrm|operatorname|mathit|textit)\{([^{}]+)\}/g, '$1')
    if (next === s) break
    s = next
  }

  // Chuyển \frac{a}{b} hoặc \dfrac{a}{b} (sau khi đã tháo \text{...})
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1 / $2)')
    if (next === s) break
    s = next
  }

  // Ký hiệu toán học phổ biến trong báo cáo định giá
  const symbolMap: Array<[RegExp, string]> = [
    [/\\iff\b|\\Longleftrightarrow\b/g, '⇔'],
    [/\\implies\b|\\Rightarrow\b/g, '⇒'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\leftarrow\b/g, '←'],
    [/\\ge\b|\\geq\b/g, '≥'],
    [/\\le\b|\\leq\b/g, '≤'],
    [/\\ne\b|\\neq\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\times\b/g, '×'],
    [/\\div\b/g, '÷'],
    [/\\cdot\b/g, '·'],
    [/\\pm\b/g, '±'],
    [/\\infty\b/g, '∞'],
    [/\\Delta\b/g, 'Δ'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\sigma\b/g, 'σ'],
    [/\\sum\b/g, 'Σ'],
    [/\\min\b/g, 'min'],
    [/\\max\b/g, 'max'],
    [/\\%/g, '%'],
    [/\\&/g, '&amp;'],
    [/\\_/g, '_'],
    [/\\\{/g, '{'],
    [/\\\}/g, '}'],
    [/\\ /g, ' '],
  ]
  for (const [re, rep] of symbolMap) {
    s = s.replace(re, rep)
  }

  // Chỉ số trên & chỉ số dưới: ^{...} / _{...} và dạng đơn giản ^5, _2
  s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
  s = s.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
  s = s.replace(/([A-Za-z0-9)\]])\^([0-9n])/g, '$1<sup>$2</sup>')
  s = s.replace(/([A-Za-z])_([A-Za-z0-9]{1,6})\b/g, '$1<sub>$2</sub>')

  // Xóa dấu ngoặc nhọn nhóm thừa còn sót lại
  s = s.replace(/[{}]/g, '')
  s = s.replace(/\s{2,}/g, ' ').trim()
  return s
}

function preprocessReportMarkdown(markdown: string): string {
  let text = markdown.replace(/^---[\s\S]*?---\s*/, '')

  // 1. Sửa lỗi bullet bị cắt mất 1 dấu * từ script Word -> MD: "- *Tiêu đề:**" -> "- **Tiêu đề:**"
  text = text.replace(/^([ \t]*-\s+)\*([^\s*\n][^*\n]*?:\*\*)/gm, '$1**$2')
  // Sửa trường hợp "- *Tiêu đề**" (không có dấu :)
  text = text.replace(/^([ \t]*-\s+)\*([^\s*\n][^*\n]*?\*\*)/gm, '$1**$2')

  // 2. Xử lý công thức khối $$...$$ (kể cả dạng có dòng trống bên trong)
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_match, expr) => {
    const rendered = renderLatexExprToHtml(String(expr || ''))
    if (!rendered) return ''
    return `\n<div class="my-3 overflow-x-auto rounded-xl border border-emerald-500/20 bg-[#121622] px-4 py-2.5 text-center font-mono text-xs sm:text-sm text-emerald-200">${rendered}</div>\n`
  })

  // 3. Xử lý công thức inline $...$ (tránh đụng tiền tệ kiểu $100 - $200 bằng cách chỉ khớp khi có lệnh LaTeX hoặc ký tự toán học/chỉ số)
  text = text.replace(/\$([^$\n]{1,420})\$/g, (full, expr) => {
    const inner = String(expr || '')
    const looksLikeMath =
      /\\[a-zA-Z]+|[_^]|[<>=×÷±→⇒⇔≥≤≈]|(?:\d\s*[/+\-*]\s*\d)/.test(inner)
    if (!looksLikeMath) return full
    const rendered = renderLatexExprToHtml(inner)
    return `<span class="font-mono text-emerald-200/95">${rendered}</span>`
  })

  // 4. Dọn rác KaTeX copy-paste vào Word không có dấu $ (VD: "→\rightarrow→", "WcatalystW_{\text{catalyst}}Wcatalyst​")
  text = text
    .replace(/([A-Za-z]+)([A-Za-z0-9]+)\1_\{(?:\\text\{)?\2\}?\}\1\2\u200B?/g, '$1<sub>$2</sub>')
    .replace(/([→⇒⇔≥≤×≈±÷≠←])\\(?:rightarrow|to|Rightarrow|implies|iff|ge|geq|le|leq|times|approx|pm|div|ne|neq|leftarrow)\1/g, '$1')
  for (let pass = 0; pass < 3; pass++) {
    const next = text
      .replace(/\\(?:text|mathrm|operatorname|mathit|textit)\{([^{}]+)\}/g, '$1')
      .replace(/\\(?:mathbf|textbf|boldsymbol)\{([^{}]+)\}/g, '<strong>$1</strong>')
      .replace(/\\d?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1 / $2)')
    if (next === text) break
    text = next
  }
  text = text
    .replace(/\\(?:iff|Longleftrightarrow)\b/g, '⇔')
    .replace(/\\(?:implies|Rightarrow)\b/g, '⇒')
    .replace(/\\(?:rightarrow|to)\b/g, '→')
    .replace(/\\(?:ge|geq)\b/g, '≥')
    .replace(/\\(?:le|leq)\b/g, '≤')
    .replace(/\\times\b/g, '×')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\pm\b/g, '±')
    .replace(/\\cdot\b/g, '·')

  return text
}

/**
 * Format Markdown thành HTML chuẩn, hỗ trợ bảng biểu số liệu (tabular numerals) và công thức định giá sạch đẹp
 */
export function formatReportMarkdownToHtml(markdown: string): string {
  const cleanMarkdown = preprocessReportMarkdown(markdown)

  let html = marked.parse(cleanMarkdown, { gfm: true, breaks: true }) as string

  html = html.replace(/<table>([\s\S]*?)<\/table>/gi, (_match, tableInner) => {
    return `<div class="overflow-x-auto my-4 rounded-xl border border-white/10 bg-[#161a23] shadow-md"><table class="w-full border-collapse text-xs sm:text-sm">${tableInner}</table></div>`
  })

  html = html
    .replace(
      /<thead[^>]*>/gi,
      '<thead class="bg-white/[0.04] border-b border-white/10 text-slate-300 font-semibold uppercase tracking-wider">'
    )
    .replace(/<th([^>]*)>/gi, '<th$1 class="px-3 py-2.5 text-left font-semibold border-b border-white/10">')
    .replace(/<td([^>]*)>/gi, '<td$1 class="px-3 py-2 border-b border-white/5 text-slate-200">')
    .replace(/<tr([^>]*)>/gi, '<tr$1 class="hover:bg-white/[0.02] transition-colors">')

  return html
}

/**
 * Dựng 1 bản ghi NghienCuuAiReport đầy đủ từ raw snapshot + quote theo ngày + chuỗi lịch sử đóng cửa
 */
function hydrateReport(
  r: any,
  quoteMap: Map<string, DailyQuoteSnapshot>,
  historyMap?: Map<string, DailyClosePoint[]>
): NghienCuuAiReport {
  const slug = String(r.slug || '')
  const tickerUpper = (r.ticker || '').toUpperCase().trim()
  const params: ScoringModelParams | null = getLiveScoringParams()[slug] ?? null
  const updateHistory: SlugUpdateHistory | null = getLiveUpdatesMap()[slug] ?? null
  const updateEvents: ScoreUpdateEvent[] =
    updateHistory && Array.isArray(updateHistory.events)
      ? [...updateHistory.events].sort((a, b) =>
          b.dateIso.localeCompare(a.dateIso) || (b.createdAt || '').localeCompare(a.createdAt || '')
        )
      : []
  const latestUpdate: ScoreUpdateEvent | null = updateEvents.length > 0 ? updateEvents[0] : null
  const totalFundamentalDelta: number | null =
    updateEvents.length > 0
      ? round1(updateEvents.reduce((acc, ev) => acc + (ev.fundamentalDelta || 0), 0))
      : null

  // Dùng thông số đã kiểm chứng từ báo cáo (khắc phục các mã trước đây bị null/lệch)
  const basePrice: number | null = params ? params.basePrice : (r.price ?? null)
  const baseBreakdown = params ? computeThreeEngineScore(params, params.basePrice) : null
  const baseScore: number | null = params ? params.baseScore : (r.score ?? null)
  const baseClassification =
    baseBreakdown?.classification ?? getScoreClassification(baseScore) ?? r.classification ?? null

  const quote = tickerUpper && tickerUpper !== 'MACRO' ? quoteMap.get(tickerUpper) ?? null : null
  const candles =
    tickerUpper && tickerUpper !== 'MACRO' && historyMap ? historyMap.get(tickerUpper) ?? [] : []

  // Thị giá hiện tại (k VNĐ)
  const livePx: number | null =
    quote?.price ?? (candles.length > 0 ? candles[candles.length - 1].close : null)

  // Bóc tách 3 động cơ tại thị giá hôm nay
  const currentBreakdown =
    params && livePx != null && livePx > 0 ? computeThreeEngineScore(params, livePx) : null

  const { currentScore, scoreDelta } = calculateCurrentScore(baseScore, basePrice, livePx, params)
  const currentClassification =
    currentBreakdown?.classification ?? getScoreClassification(currentScore)

  // Giá phiên liền trước (ưu tiên basic_price từ 24hMoney, dự phòng phiên áp chót của nến ngày)
  let prevClosePrice: number | null = quote?.prevClose ?? null
  if (prevClosePrice == null && candles.length >= 2) {
    prevClosePrice = candles[candles.length - 2].close
  }

  // Biến động giá 1 ngày
  const priceChange1D =
    quote?.change != null
      ? quote.change
      : livePx != null && prevClosePrice != null
        ? round2(livePx - prevClosePrice)
        : null

  const priceChangePct1D =
    quote?.changePercent != null
      ? quote.changePercent
      : livePx != null && prevClosePrice != null && prevClosePrice > 0
        ? round2(((livePx - prevClosePrice) / prevClosePrice) * 100)
        : null

  const priceChangePctFromResearch =
    livePx != null && basePrice != null && basePrice > 0
      ? round1(((livePx - basePrice) / basePrice) * 100)
      : null

  // Tính điểm phiên liền trước & biến động điểm 1 ngày (Hôm nay vs Hôm qua)
  let prevDayScore: number | null = null
  let dailyScoreDelta: number | null = null
  if (currentScore != null && prevClosePrice != null && prevClosePrice > 0) {
    const prevCalc = calculateCurrentScore(baseScore, basePrice, prevClosePrice, params)
    prevDayScore = prevCalc.currentScore
    if (prevDayScore != null) {
      dailyScoreDelta = round1(currentScore - prevDayScore)
    }
  }

  // Chuỗi điểm lịch sử theo ngày (30–60 phiên gần nhất) + biến động 1W / 1M
  let recentScoreHistory: DailyScorePoint[] | undefined = undefined
  let scoreDelta1W: number | null = null
  let scoreDelta1M: number | null = null

  if (candles.length > 0 && (params || (baseScore != null && basePrice != null))) {
    const series = computeDailyScoreSeries(params, baseScore, basePrice, candles, {
      updateHistory,
    })
    if (series.length > 0) {
      recentScoreHistory = series.slice(-60)
      const latestPt = series[series.length - 1]
      const currentRefScore = currentScore ?? latestPt.score

      // Nếu chưa có prevDayScore từ basic_price thì lấy từ nến liền trước
      if (dailyScoreDelta == null && series.length >= 2) {
        prevDayScore = series[series.length - 2].score
        dailyScoreDelta = round1(currentRefScore - prevDayScore)
      }

      // 5 phiên trước (~1 tuần giao dịch)
      const idx1W = series.length - 1 - 5
      if (idx1W >= 0) {
        scoreDelta1W = round1(currentRefScore - series[idx1W].score)
      }

      // 20 phiên trước (~1 tháng giao dịch)
      const idx1M = series.length - 1 - 20
      if (idx1M >= 0) {
        scoreDelta1M = round1(currentRefScore - series[idx1M].score)
      } else if (series.length >= 10) {
        scoreDelta1M = round1(currentRefScore - series[0].score)
      }
    }
  }

  const targetPrice = params?.fv5PerShare ?? params?.sotpPerShare ?? r.targetPrice ?? null
  const upside =
    currentBreakdown?.sotpUpsidePct ??
    (targetPrice != null && livePx != null && livePx > 0
      ? round1(((targetPrice - livePx) / livePx) * 100)
      : r.upside ?? null)

  return {
    ...r,
    score: baseScore,
    classification: baseClassification,
    price: basePrice,
    targetPrice,
    upside,
    currentPrice: livePx,
    currentScore,
    scoreDelta,
    currentClassification,
    isPrimaryForTicker: Boolean(params?.isPrimaryForTicker),
    reportPeriod: params?.reportPeriod ?? null,
    scoringParams: params,
    currentBreakdown,
    baseBreakdown,
    prevClosePrice,
    priceChange1D,
    priceChangePct1D,
    priceChangePctFromResearch,
    prevDayScore,
    dailyScoreDelta,
    scoreDelta1W,
    scoreDelta1M,
    priceTradingDate: quote?.tradingDate ?? null,
    priceSource: quote?.source ?? (candles.length > 0 ? 'entrade' : null),
    recentScoreHistory,
    updateHistory,
    updateEvents,
    latestUpdate,
    totalFundamentalDelta,
    hasScore: currentScore != null || baseScore != null,
    modelVersion: currentBreakdown?.modelVersion ?? params?.modelVersion ?? null,
  } as NghienCuuAiReport
}

/**
 * Lấy danh sách báo cáo đồng bộ (dùng fallback snapshot đĩa + công thức 3 động cơ chính xác).
 * Giữ tương thích hoàn toàn cho các caller đồng bộ (sitemap, report-stocks, v.v.).
 */
export function getAllNghienCuuAiReports(): NghienCuuAiReport[] {
  const quoteMap = getStaticFallbackQuoteMap()
  const seenSlugs = new Set<string>()
  const uniqueReports: NghienCuuAiReport[] = []

  for (const r of getLiveNghienCuuAiSnapshot()) {
    if (!r.slug || seenSlugs.has(r.slug)) continue
    seenSlugs.add(r.slug)
    uniqueReports.push(hydrateReport(r, quoteMap))
  }

  return ensurePrimaryCoverage(uniqueReports)
}

/**
 * Lấy toàn bộ danh sách báo cáo với GIÁ & ĐIỂM CẬP NHẬT CHÍNH XÁC THEO NGÀY (Live 24hMoney + Entrade 1D).
 */
export async function getAllNghienCuuAiReportsLive(options?: {
  includeHistory?: boolean
  historyDays?: number
  forceRefresh?: boolean
}): Promise<{
  reports: NghienCuuAiReport[]
  kpis: NghienCuuAiKpis
  latestTradingDate: string | null
  fetchedAt: string
}> {
  const includeHistory = options?.includeHistory ?? true
  const historyDays = options?.historyDays ?? 95
  const forceRefresh = options?.forceRefresh ?? false

  const rawList = getLiveNghienCuuAiSnapshot()
  const scoringParamsMap = getLiveScoringParams()
  const allTickers = Array.from(
    new Set(
      rawList
        .map((r) => String(r.ticker || '').toUpperCase().trim())
        .filter((t) => t && t !== 'MACRO')
    )
  )

  const { quotes, fetchedAt, latestTradingDate } = await fetchAllResearchQuotes(
    allTickers,
    forceRefresh
  )

  let historyMap: Map<string, DailyClosePoint[]> | undefined = undefined
  if (includeHistory) {
    // Chỉ cần tải lịch sử nến ngày cho các mã có chấm điểm
    const scoredTickers = Array.from(
      new Set(
        rawList
          .filter((r) => scoringParamsMap[r.slug] || r.score != null)
          .map((r) => String(r.ticker || '').toUpperCase().trim())
          .filter((t) => t && t !== 'MACRO')
      )
    )
    historyMap = await fetchBatchDailyCloseHistories(
      scoredTickers,
      historyDays,
      quotes,
      forceRefresh
    )
  }

  const seenSlugs = new Set<string>()
  const uniqueReports: NghienCuuAiReport[] = []

  for (const r of rawList) {
    if (!r.slug || seenSlugs.has(r.slug)) continue
    seenSlugs.add(r.slug)
    uniqueReports.push(hydrateReport(r, quotes, historyMap))
  }

  ensurePrimaryCoverage(uniqueReports)

  const kpis = getNghienCuuAiKpisFromReports(uniqueReports, {
    latestTradingDate,
    fetchedAt,
  })

  return {
    reports: uniqueReports,
    kpis,
    latestTradingDate,
    fetchedAt,
  }
}

/**
 * Đọc file Markdown local và cache cả HTML đã render theo mtimeMs (0ms trên VPS).
 */
function readCachedLocalMarkdownAndHtml(filePath: string): { markdown: string; contentHtml: string } | null {
  try {
    const stat = fs.statSync(filePath)
    const cached = mdHtmlCache.get(filePath)
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return { markdown: cached.markdown, contentHtml: cached.contentHtml }
    }
    const markdown = fs.readFileSync(filePath, 'utf-8')
    const contentHtml = formatReportMarkdownToHtml(markdown)
    mdHtmlCache.set(filePath, { mtimeMs: stat.mtimeMs, markdown, contentHtml })
    return { markdown, contentHtml }
  } catch {
    return null
  }
}

function findLocalMarkdownFile(report: NghienCuuAiReport): string | null {
  const safeSlug = String(report.slug || '').replace(/[^a-zA-Z0-9._-]/g, '')
  if (safeSlug) {
    const exactPath = path.join(/*turbopackIgnore: true*/ CONTENT_DIR, `${safeSlug}.md`)
    if (fs.existsSync(exactPath)) return exactPath
  }
  if (fs.existsSync(CONTENT_DIR)) {
    const candidateFiles = fs.readdirSync(CONTENT_DIR)
    const matched = candidateFiles.find(
      (f) => f.includes(report.slug) || (report.ticker && f.startsWith(report.ticker))
    )
    if (matched) {
      return path.join(/*turbopackIgnore: true*/ CONTENT_DIR, matched)
    }
  }
  return null
}

/**
 * Đọc nội dung Markdown + HTML của 1 báo cáo (ưu tiên cache RAM local theo mtimeMs, fallback R2)
 */
async function loadReportContentAsync(report: NghienCuuAiReport): Promise<{
  markdown: string
  contentHtml: string
}> {
  const localFile = findLocalMarkdownFile(report)
  if (localFile) {
    const hit = readCachedLocalMarkdownAndHtml(localFile)
    if (hit) return hit
  }

  let markdown = (await fetchR2Text(`content/nghien_cuu_ai/${report.slug}.md`)) || ''
  if (!markdown) {
    await ensureFreshR2Manifest()
    const r2Files = listR2KeysByPrefix('content/nghien_cuu_ai/')
    const matchedKey = r2Files.find(
      (k) => k.includes(report.slug) || (report.ticker && path.basename(k).startsWith(report.ticker))
    )
    if (matchedKey) {
      markdown = (await fetchR2Text(matchedKey)) || ''
    }
  }
  return {
    markdown,
    contentHtml: formatReportMarkdownToHtml(markdown),
  }
}

/**
 * Lấy báo cáo theo slug (đồng bộ)
 */
export function getNghienCuuAiReportBySlug(slug: string): NghienCuuAiDetail | null {
  const normSlug = slug.toLowerCase().trim()
  const allReports = getAllNghienCuuAiReports()
  const report = allReports.find(
    (r) => r.slug.toLowerCase() === normSlug || r.filename.toLowerCase() === normSlug
  )

  if (!report) return null

  const localFile = findLocalMarkdownFile(report)
  const loaded = localFile
    ? readCachedLocalMarkdownAndHtml(localFile)
    : null

  return {
    ...report,
    markdown: loaded?.markdown ?? '',
    contentHtml: loaded?.contentHtml ?? '',
  }
}

/**
 * Lấy báo cáo theo slug (async, hỗ trợ cache RAM local + R2 + giá & điểm live hôm nay + chuỗi lịch sử ngày 90 ngày)
 */
export async function getNghienCuuAiReportBySlugAsync(
  slug: string
): Promise<NghienCuuAiDetail | null> {
  const normSlug = slug.toLowerCase().trim()
  const rawList = getLiveNghienCuuAiSnapshot()
  const raw = rawList.find(
    (r) =>
      String(r.slug || '').toLowerCase() === normSlug ||
      String(r.filename || '').toLowerCase() === normSlug
  )
  if (!raw) return null

  const ticker = String(raw.ticker || '').toUpperCase().trim()
  let quoteMap = getStaticFallbackQuoteMap()
  let historyMap: Map<string, DailyClosePoint[]> | undefined = undefined

  if (ticker && ticker !== 'MACRO') {
    const [{ quotes }, candles] = await Promise.all([
      fetchAllResearchQuotes([ticker]),
      fetchDailyCloseHistory(ticker, 120),
    ])
    quoteMap = quotes
    const cloned = candles.map((c) => ({ ...c }))
    const q = quotes.get(ticker)
    if (q && q.price > 0 && q.tradingDateIso) {
      const last = cloned[cloned.length - 1]
      if (!last || q.tradingDateIso > last.date) {
        cloned.push({ date: q.tradingDateIso, close: q.price })
      } else if (q.tradingDateIso === last.date) {
        last.close = q.price
      }
    }
    historyMap = new Map([[ticker, cloned]])
  }

  const report = hydrateReport(raw, quoteMap, historyMap)
  const { markdown, contentHtml } = await loadReportContentAsync(report)

  return {
    ...report,
    markdown,
    contentHtml,
  }
}

/**
 * Lấy danh sách báo cáo theo mã cổ phiếu (ưu tiên bản mới nhất lên đầu)
 */
export function getNghienCuuAiReportsForTicker(ticker: string): NghienCuuAiReport[] {
  const tNorm = ticker.toUpperCase().trim()
  return getAllNghienCuuAiReports()
    .filter((r) => (r.ticker || '').toUpperCase() === tNorm)
    .sort((a, b) => Number(b.isPrimaryForTicker) - Number(a.isPrimaryForTicker))
}

/**
 * Tính các chỉ số KPI từ danh sách báo cáo (mặc định khử trùng lặp mỗi mã 1 bản chính thức mới nhất để thống kê chính xác)
 */
export function getNghienCuuAiKpisFromReports(
  list: NghienCuuAiReport[],
  meta?: { latestTradingDate?: string | null; fetchedAt?: string }
): NghienCuuAiKpis {
  const total = list.length
  const primaryScored = list.filter(
    (r) =>
      r.isPrimaryForTicker &&
      (r.ticker || '').toUpperCase() !== 'MACRO' &&
      (r.currentScore ?? r.score) != null
  )
  const effectiveList = primaryScored.length > 0 ? primaryScored : list

  const superAttractive = effectiveList.filter(
    (r) => (r.currentScore ?? r.score) != null && (r.currentScore ?? r.score)! >= 200
  ).length
  const favorable = effectiveList.filter(
    (r) =>
      (r.currentScore ?? r.score) != null &&
      (r.currentScore ?? r.score)! >= 150 &&
      (r.currentScore ?? r.score)! < 200
  ).length
  const watchlist = effectiveList.filter(
    (r) =>
      (r.currentScore ?? r.score) != null &&
      (r.currentScore ?? r.score)! >= 100 &&
      (r.currentScore ?? r.score)! < 150
  ).length

  const scoresOnly = effectiveList
    .map((r) => r.currentScore ?? r.score)
    .filter((s): s is number => s != null)
  const avgScore =
    scoresOnly.length > 0
      ? (scoresOnly.reduce((a, b) => a + b, 0) / scoresOnly.length).toFixed(1)
      : '—'
  const maxScore = scoresOnly.length > 0 ? Math.max(...scoresOnly).toFixed(1) : '—'

  const topReport = effectiveList.find((r) => (r.currentScore ?? r.score)?.toFixed(1) === maxScore)

  return {
    total,
    uniqueScoredTickers: primaryScored.length,
    superAttractive,
    favorable,
    watchlist,
    avgScore,
    maxScore,
    topReport,
    latestTradingDate: meta?.latestTradingDate ?? null,
    fetchedAt: meta?.fetchedAt,
  }
}

/**
 * Tính các chỉ số KPI cho trang nghiên cứu chuyên sâu AI (đồng bộ)
 */
export function getNghienCuuAiKpis(): NghienCuuAiKpis {
  return getNghienCuuAiKpisFromReports(getAllNghienCuuAiReports())
}
