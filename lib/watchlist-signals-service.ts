import { getStockByTicker } from './longlivestock'
import { getFinancialStatements } from './financial-statements-db'
import { getStockEvaluation } from './stock-evaluation-service'
import { getDividendHistory } from './dividend-history-service'
import { scanStockRedFlags } from './red-flag-scanner'
import { getStockNowcast } from './nowcast-service'
import { getStockCommoditiesExposure } from './commodities-service'
import { getAllNghienCuuAiReports, type NghienCuuAiReport } from './nghien-cuu-ai-service'
import {
  getDefaultEarningsPeriodId,
  getEarningsSeasonData,
  type EarningsStockRow,
} from './earnings-season-service'
import type {
  WatchlistAiResearchSignal,
  WatchlistCommoditySignal,
  WatchlistEarningsSignal,
  WatchlistNowcastSignal,
  WatchlistRedFlagSignal,
  WatchlistSignalsPayload,
  WatchlistStockSignals,
} from './watchlist-signals-types'

const RED_FLAG_CACHE_TTL_MS = 10 * 60 * 1000 // 10 phút RAM cache cho mỗi mã
const MAX_RED_FLAG_CACHE_ENTRIES = 600
const AI_INDEX_TTL_MS = 60 * 1000 // 60 giây RAM cache
const MAX_TICKERS_PER_BATCH = 120

const globalSignalsCache = globalThis as unknown as {
  __wlRedFlagCache?: Map<string, { data: WatchlistRedFlagSignal | null; expiresAt: number }>
  __wlAiIndexCache?: { map: Map<string, NghienCuuAiReport>; expiresAt: number } | null
}

if (!globalSignalsCache.__wlRedFlagCache) {
  globalSignalsCache.__wlRedFlagCache = new Map()
}

function getAiResearchByTickerMap(): Map<string, NghienCuuAiReport> {
  const now = Date.now()
  if (globalSignalsCache.__wlAiIndexCache && globalSignalsCache.__wlAiIndexCache.expiresAt > now) {
    return globalSignalsCache.__wlAiIndexCache.map
  }

  const map = new Map<string, NghienCuuAiReport>()
  try {
    const reports = getAllNghienCuuAiReports()
    for (const r of reports) {
      const sym = String(r.ticker || '').toUpperCase().trim()
      if (!sym || sym === 'MACRO') continue
      const existing = map.get(sym)
      if (!existing) {
        map.set(sym, r)
      } else if (r.isPrimaryForTicker && !existing.isPrimaryForTicker) {
        map.set(sym, r)
      } else if (
        r.isPrimaryForTicker === existing.isPrimaryForTicker &&
        (r.currentScore != null || r.score != null) &&
        existing.currentScore == null &&
        existing.score == null
      ) {
        map.set(sym, r)
      }
    }
  } catch {
    // Fallback an toàn nếu snapshot chưa tồn tại
  }

  globalSignalsCache.__wlAiIndexCache = { map, expiresAt: now + AI_INDEX_TTL_MS }
  return map
}

async function computeCompactRedFlag(ticker: string): Promise<WatchlistRedFlagSignal | null> {
  const cache = globalSignalsCache.__wlRedFlagCache!
  const now = Date.now()
  const hit = cache.get(ticker)
  if (hit && hit.expiresAt > now) {
    return hit.data
  }

  try {
    const manifest = getStockByTicker(ticker)
    const [fsQuarter, fsAnnual, evaluationData, dividendHistory] = await Promise.all([
      getFinancialStatements(ticker, 'quarter'),
      getFinancialStatements(ticker, 'annual'),
      getStockEvaluation(ticker),
      getDividendHistory(ticker),
    ])

    const scanned = scanStockRedFlags({
      ticker,
      companyName: manifest?.n || ticker,
      sector: manifest?.s || '',
      icbL1: manifest?.s2 || null,
      fsQuarter,
      fsAnnual,
      evaluationData,
      dividendHistory,
      roe: manifest?.roe ?? null,
    })

    const topCheck =
      scanned.checks.find((c) => c.status === 'fail') ||
      scanned.checks.find((c) => c.status === 'warn') ||
      null

    const compact: WatchlistRedFlagSignal = {
      overallLevel: scanned.overallLevel,
      failCount: scanned.failCount,
      warnCount: scanned.warnCount,
      passCount: scanned.passCount,
      topIssue: topCheck ? `${topCheck.shortLabel}: ${topCheck.summary}` : null,
    }

    if (cache.size >= MAX_RED_FLAG_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    cache.set(ticker, { data: compact, expiresAt: now + RED_FLAG_CACHE_TTL_MS })
    return compact
  } catch {
    return null
  }
}

function buildCommoditySignal(ticker: string): WatchlistCommoditySignal | null {
  try {
    const exp = getStockCommoditiesExposure(ticker)
    if (!exp || exp.items.length === 0) return null
    const top = exp.items[0]
    const strongMover = exp.items.some(
      (it) =>
        (it.pct1w != null && Math.abs(it.pct1w) >= 5) ||
        (it.pct1m != null && Math.abs(it.pct1m) >= 8)
    )
    return {
      overallTone: exp.overallTone,
      overallLabel: exp.overallLabel,
      count: exp.items.length,
      topName: top.nameVi,
      topRole: top.role,
      topPct: top.driverPct,
      topLabel: top.driverLabel,
      strongMover,
    }
  } catch {
    return null
  }
}

function buildNowcastSignal(ticker: string): WatchlistNowcastSignal | null {
  try {
    const nc = getStockNowcast(ticker)
    if (!nc) return null
    return {
      domain: nc.domain,
      domainLabel: nc.domainLabel,
      verdict: nc.verdict,
      verdictLabel: nc.verdictLabel,
      headline: nc.headline,
      hubHref: nc.hubHref,
      periodLabel: nc.periodLabel,
    }
  } catch {
    return null
  }
}

function buildEarningsSignal(
  row: EarningsStockRow | undefined,
  periodShortLabel: string
): WatchlistEarningsSignal | null {
  if (!row) return null
  return {
    periodShortLabel,
    status: row.status,
    npQ: row.npQ,
    npYoY: row.npYoY,
    revYoY: row.revYoY,
    npTrend: row.npTrend,
    npPlanPct: row.npPlanPct,
    reportDate: row.reportDate,
  }
}

function buildAiResearchSignal(
  report: NghienCuuAiReport | undefined,
  isVip: boolean
): WatchlistAiResearchSignal | null {
  if (!report) return null
  const score = report.currentScore ?? report.score ?? null
  return {
    slug: report.slug,
    reportPeriod: report.reportPeriod || report.date || null,
    hasScore: Boolean(report.hasScore || score != null),
    currentScore: isVip ? score : null,
    currentClassification: isVip ? (report.currentClassification || report.classification || null) : null,
    upside: isVip ? (report.upside ?? null) : null,
    dailyScoreDelta: isVip ? (report.dailyScoreDelta ?? null) : null,
  }
}

/**
 * Tổng hợp 5 lớp tín hiệu liên tab cho danh sách mã trong Watchlist:
 * 1. Cờ rủi ro BCTC (Red Flag Scanner)
 * 2. Tín hiệu sớm thực địa (Nowcast 4 ngành)
 * 3. Tiến độ & tăng trưởng KQKD kỳ mới nhất (/ket-qua-kinh-doanh)
 * 4. Hàng hóa đầu ra / đầu vào tác động (/hang-hoa)
 * 5. Điểm động 3-Engine & bài phân tích chuyên sâu (/nghien-cuu-ai)
 */
export async function getWatchlistSignalsForTickers(
  rawTickers: string[],
  options?: { isVip?: boolean }
): Promise<WatchlistSignalsPayload> {
  const isVip = Boolean(options?.isVip)
  const tickers = Array.from(
    new Set(
      (rawTickers || [])
        .map((t) => String(t || '').toUpperCase().trim())
        .filter((t) => /^[A-Z0-9]{2,6}$/.test(t))
    )
  ).slice(0, MAX_TICKERS_PER_BATCH)

  if (tickers.length === 0) {
    return {
      periodLabel: null,
      signals: {},
      generatedAt: new Date().toISOString(),
    }
  }

  // 1. Nạp dữ liệu KQKD kỳ mới nhất (đọc từ RAM cache 3-5p, không gọi live alerts bên ngoài)
  let periodShortLabel: string | null = null
  const earningsByTicker = new Map<string, EarningsStockRow>()
  try {
    const periodId = await getDefaultEarningsPeriodId()
    const earningsPayload = await getEarningsSeasonData(periodId, {
      liveAlerts: false,
      isVip,
    })
    periodShortLabel = earningsPayload.period.shortLabel
    const tickerSet = new Set(tickers)
    for (const row of earningsPayload.rows) {
      const sym = row.ticker.toUpperCase()
      if (tickerSet.has(sym)) {
        earningsByTicker.set(sym, row)
      }
    }
  } catch {
    // Không làm gián đoạn các tín hiệu khác nếu KQKD tạm lỗi
  }

  // 2. Nạp chỉ mục Nghiên cứu AI (0ms từ RAM cache)
  const aiMap = getAiResearchByTickerMap()

  // 3. Quét song song Red Flags cho các mã trong danh mục (RAM cache 10p từng mã)
  const redFlagEntries = await Promise.all(
    tickers.map(async (t) => [t, await computeCompactRedFlag(t)] as const)
  )
  const redFlagMap = new Map<string, WatchlistRedFlagSignal | null>(redFlagEntries)

  // 4. Ghép toàn bộ 5 nguồn tín hiệu cho từng mã
  const signals: Record<string, WatchlistStockSignals> = {}
  for (const t of tickers) {
    signals[t] = {
      ticker: t,
      redFlag: redFlagMap.get(t) ?? null,
      nowcast: buildNowcastSignal(t),
      earnings: buildEarningsSignal(earningsByTicker.get(t), periodShortLabel || 'Mới nhất'),
      commodity: buildCommoditySignal(t),
      aiResearch: buildAiResearchSignal(aiMap.get(t), isVip),
    }
  }

  return {
    periodLabel: periodShortLabel,
    signals,
    generatedAt: new Date().toISOString(),
  }
}
