import { getCachedNews, fetchAllRssFeeds, getLastFetchedTime } from './rss-news-service'
import {
  getLiveMarketDisclosures,
  getRecentMarketDisclosures,
  getLiveDisclosuresLastUpdated,
  type CorporateDisclosure,
} from './disclosures'
import { getInsiderActions, type InsiderActionRecord } from './insider-actions-service'
import { getManifestData } from './longlivestock'
import type { NewsSnapshotItem } from '@/components/news/news-dashboard'

const SSR_NEWS_LIMIT = 60
const SSR_DISCLOSURES_LIMIT = 60

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ])
}

/**
 * Tạo bảng giá rút gọn { px, w1 } từ RAM manifest cho đúng tập mã được yêu cầu (~0ms).
 * Dùng chung cho SSR (/tin-tuc, /) và API (/api/news, /api/disclosures) để mọi badge mã đều có giá thật.
 */
export function buildCompactStockPriceMap(
  tickers: Iterable<string>
): Record<string, { px: number | null; w1: number | null }> {
  const wanted = new Set<string>()
  for (const raw of tickers) {
    if (typeof raw !== 'string') continue
    const code = raw.trim().toUpperCase()
    if (code && /^[A-Z0-9]{2,6}$/.test(code)) wanted.add(code)
  }
  const result: Record<string, { px: number | null; w1: number | null }> = {}
  if (wanted.size === 0) return result

  try {
    const manifestItems = getManifestData()?.items || []
    for (const it of manifestItems) {
      const code = it.t?.toUpperCase()
      if (code && wanted.has(code)) {
        result[code] = {
          px: it.px ?? null,
          w1: it.w1 ?? null,
        }
      }
    }
  } catch (err) {
    console.warn('[NewsPageLoader] Failed to build stockPriceMap:', err)
  }
  return result
}

export interface NewsPageInitialData {
  initialNews: NewsSnapshotItem[]
  initialDisclosures: CorporateDisclosure[]
  initialInsiderActions: InsiderActionRecord[]
  initialTrending: { ticker: string; count: number }[]
  stockPriceMap: Record<string, { px: number | null; w1: number | null }>
  initialServerUpdatedAt: string
  totalNewsCount: number
  totalDisclosuresCount: number
}

/**
 * Tải dữ liệu SSR tinh gọn cho trang chủ (/) và /tin-tuc.
 * Chỉ truyền 60 CBTT + 60 tin tức mới nhất (lược bỏ summary không render trên dòng tin)
 * và stockPriceMap cắt gọn đúng các mã xuất hiện -> giảm >80% dung lượng HTML SSR (~750KB -> ~120KB).
 */
export async function loadNewsPageInitialData(timeoutMs = 3500): Promise<NewsPageInitialData> {
  const cachedNewsFallback = getCachedNews()
  const localDisclosuresFallback = getRecentMarketDisclosures({ limit: SSR_DISCLOSURES_LIMIT })

  const [allNews, previewInsiderActions, allDisclosures] = await Promise.all([
    withTimeout(fetchAllRssFeeds(false), timeoutMs, cachedNewsFallback).then((res) =>
      res.length > 0 ? res : cachedNewsFallback
    ),
    withTimeout(getInsiderActions({ limit: 6 }), Math.min(timeoutMs, 2500), [] as InsiderActionRecord[]),
    withTimeout(
      getLiveMarketDisclosures({ limit: SSR_DISCLOSURES_LIMIT }),
      timeoutMs,
      localDisclosuresFallback
    ),
  ])

  const initialDisclosures = allDisclosures.slice(0, SSR_DISCLOSURES_LIMIT)
  const initialNews: NewsSnapshotItem[] = allNews.slice(0, SSR_NEWS_LIMIT).map((it) => ({
    id: it.id,
    title: it.title,
    link: it.link,
    pubDate: it.pubDate,
    source: it.source,
    ticker: it.ticker,
    tickers: it.tickers,
    category: it.category,
  }))

  // Chỉ truyền giá cho các mã xuất hiện trong 60 CBTT & 60 tin tức ban đầu
  const relevantTickers = new Set<string>()
  for (const d of initialDisclosures) {
    if (d.symbol) relevantTickers.add(d.symbol.toUpperCase())
  }
  for (const item of initialNews) {
    if (item.ticker) relevantTickers.add(item.ticker.toUpperCase())
    if (Array.isArray(item.tickers)) {
      for (const t of item.tickers) {
        if (typeof t === 'string' && /^[A-Z0-9]{3}$/.test(t)) {
          relevantTickers.add(t.toUpperCase())
        }
      }
    }
  }

  // Tính trending tickers trên toàn bộ pool tin tức
  const tickerCounts: Record<string, number> = {}
  for (const item of allNews) {
    const rawList = [item.ticker, ...(item.tickers || [])]
    for (const t of rawList) {
      const code = typeof t === 'string' ? t.toUpperCase().trim() : null
      if (code && /^[A-Z0-9]{3}$/.test(code) && !code.includes('OBJECT')) {
        tickerCounts[code] = (tickerCounts[code] || 0) + 1
      }
    }
  }
  const initialTrending = Object.entries(tickerCounts)
    .map(([t, count]) => ({ ticker: t, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15)

  const stockPriceMap = buildCompactStockPriceMap(relevantTickers)

  // Dùng mốc cập nhật thật của cache/snapshot (không ép Date.now() che mất cache cũ)
  const latestRealTs = Math.max(getLiveDisclosuresLastUpdated(), getLastFetchedTime())
  const initialServerUpdatedAt = new Date(latestRealTs > 0 ? latestRealTs : Date.now()).toISOString()

  return {
    initialNews,
    initialDisclosures,
    initialInsiderActions: previewInsiderActions,
    initialTrending,
    stockPriceMap,
    initialServerUpdatedAt,
    totalNewsCount: allNews.length,
    totalDisclosuresCount: Math.max(allDisclosures.length, 300),
  }
}
