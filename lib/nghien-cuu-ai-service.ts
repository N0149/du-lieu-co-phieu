import fs from 'fs'
import path from 'path'
import { marked } from 'marked'
import nghienCuuAiSnapshotFallback from '@/data/nghien_cuu_ai_snapshot.json'
import scoringParamsFallback from '@/data/nghien_cuu_ai_scoring_params.json'
import updatesFallback from '@/data/nghien_cuu_ai_updates.json'
import { createLiveJsonReader } from './live-json-cache'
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

const getLiveNghienCuuAiSnapshot = createLiveJsonReader<any[]>(
  'data/nghien_cuu_ai_snapshot.json',
  nghienCuuAiSnapshotFallback as any[],
)
const getLiveScoringParams = createLiveJsonReader<Record<string, ScoringModelParams>>(
  'data/nghien_cuu_ai_scoring_params.json',
  scoringParamsFallback as Record<string, ScoringModelParams>,
)
const getLiveUpdatesMap = createLiveJsonReader<Record<string, SlugUpdateHistory>>(
  'data/nghien_cuu_ai_updates.json',
  updatesFallback as Record<string, SlugUpdateHistory>,
)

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

const CONTENT_DIR = path.join(process.cwd(), 'content', 'nghien_cuu_ai')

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
 * Format Markdown thành HTML chuẩn, hỗ trợ bảng biểu số liệu (tabular numerals)
 */
export function formatReportMarkdownToHtml(markdown: string): string {
  const cleanMarkdown = markdown.replace(/^---[\s\S]*?---\s*/, '')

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
  const baseClassification = getScoreClassification(baseScore) ?? r.classification ?? null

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
  const currentClassification = getScoreClassification(currentScore)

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
  } as NghienCuuAiReport
}

/**
 * Lấy danh sách báo cáo đồng bộ (dùng fallback snapshot tĩnh + công thức 3 động cơ chính xác).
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

  return uniqueReports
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
 * Đọc nội dung Markdown của 1 báo cáo (local hoặc R2)
 */
async function loadReportMarkdownAsync(report: NghienCuuAiReport): Promise<string> {
  const filePath = path.join(CONTENT_DIR, `${report.slug}.md`)
  if (fs.existsSync(filePath)) {
    return fs.readFileSync(filePath, 'utf-8')
  }
  if (fs.existsSync(CONTENT_DIR)) {
    const candidateFiles = fs.readdirSync(CONTENT_DIR)
    const matched = candidateFiles.find(
      (f) => f.includes(report.slug) || (report.ticker && f.startsWith(report.ticker))
    )
    if (matched) {
      return fs.readFileSync(path.join(CONTENT_DIR, matched), 'utf-8')
    }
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
  return markdown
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

  const filePath = path.join(CONTENT_DIR, `${report.slug}.md`)
  let markdown = ''
  if (fs.existsSync(filePath)) {
    markdown = fs.readFileSync(filePath, 'utf-8')
  } else if (fs.existsSync(CONTENT_DIR)) {
    const candidateFiles = fs.readdirSync(CONTENT_DIR)
    const matched = candidateFiles.find(
      (f) => f.includes(report.slug) || f.startsWith(report.ticker || 'NONE')
    )
    if (matched) {
      markdown = fs.readFileSync(path.join(CONTENT_DIR, matched), 'utf-8')
    }
  }

  const contentHtml = formatReportMarkdownToHtml(markdown)

  return {
    ...report,
    markdown,
    contentHtml,
  }
}

/**
 * Lấy báo cáo theo slug (async, hỗ trợ R2 + giá & điểm live hôm nay + chuỗi lịch sử ngày 90 ngày)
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
  const markdown = await loadReportMarkdownAsync(report)
  const contentHtml = formatReportMarkdownToHtml(markdown)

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
  const primaryScored = list.filter((r) => r.isPrimaryForTicker && (r.currentScore ?? r.score) != null)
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
