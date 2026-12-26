import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import {
  getInternalDisclosuresForSymbols,
  getLiveMarketDisclosures,
  getDisclosuresBySymbol,
  fetchLiveDisclosuresForSymbol,
  type CorporateDisclosure,
} from '@/lib/disclosures'
import { getCachedNews, fetchAllRssFeeds, getLastFetchedTime, type RawNewsItem } from '@/lib/rss-news-service'
import { getStockByTicker } from '@/lib/longlivestock'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isAdminEmail } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'
export const maxDuration = 20

const MAX_WATCHLIST_SYMBOLS = 300
const DEFAULT_DAYS = 30
const MERGED_CACHE_TTL_MS = 60 * 1000 // 1 phút
const FORCE_REFRESH_MIN_COOLDOWN_MS = 30 * 1000 // Tối thiểu 30s mới cho user thường làm mới lại 1 cacheKey
const MAX_MERGED_CACHE_ENTRIES = 100
const SMALL_WATCHLIST_FALLBACK_LIMIT = 20
const MAX_EMPTY_SYMBOL_LIVE_CHECKS = 4

const EXCHANGES_FILE = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'stock_exchanges.json')
function getLiveStockExchanges(): Record<string, string> {
  return readLiveJsonFile<Record<string, string>>(EXCHANGES_FILE, {}, 60_000)
}

type WatchlistDisclosureItem = CorporateDisclosure & {
  resolveId?: string
}

type WatchlistNewsItem = {
  id: string
  title: string
  link: string
  pubDate: string
  source: string
  ticker: string | null
  tickers: string[]
  category: string
  summary?: string
  resolveId?: string
}

type WatchlistFeedPayload = {
  disclosures: WatchlistDisclosureItem[]
  news: WatchlistNewsItem[]
  stockPrices: Record<string, { px: number | null; w1: number | null }>
  meta: {
    symbols: string[]
    days: number
    disclosureCount: number
    newsCount: number
    sourceMode: 'internal+live'
    asOf: string
  }
}

const globalForWatchlistFeed = globalThis as unknown as {
  __watchlistFeedCache?: Map<string, { payload: WatchlistFeedPayload; timestamp: number }>
}

if (!globalForWatchlistFeed.__watchlistFeedCache) {
  globalForWatchlistFeed.__watchlistFeedCache = new Map()
}

function parseTimestampMs(dateStr: string): number {
  if (!dateStr) return 0
  const trimmed = dateStr.trim()

  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const ms = Date.parse(trimmed.replace(' ', 'T') + '+07:00')
    if (!Number.isNaN(ms)) return ms
  }

  const vnMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
  if (vnMatch) {
    const [, dd, mm, yyyy, hh = '00', min = '00', ss = '00'] = vnMatch
    const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${hh.padStart(2, '0')}:${min.padStart(2, '0')}:${ss.padStart(2, '0')}+07:00`
    const ms = Date.parse(iso)
    if (!Number.isNaN(ms)) return ms
  }

  const parsed = Date.parse(trimmed)
  return Number.isNaN(parsed) ? 0 : parsed
}

function normalizeTitleKey(title: string): string {
  return (title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 90)
}

function isForeignTickerPrefix(title: string, sym: string): boolean {
  const prefixMatch = (title || '').trim().match(/^([A-Z0-9]{3,4})\s*[:\-–]/)
  if (!prefixMatch) return false
  const prefixSym = prefixMatch[1].toUpperCase()
  const exchanges = getLiveStockExchanges()
  return prefixSym !== sym && Boolean(exchanges[prefixSym] || prefixSym.length === 3)
}

function isPressArticle(d: CorporateDisclosure, sym: string): boolean {
  const title = (d.title || '').trim()
  const url = (d.file_url || '').trim()
  const prefixRe = new RegExp(`^${sym}\\s*[:\\-–]`, 'i')
  if (prefixRe.test(title)) return false
  if (url.includes('/du-lieu/') || /\.pdf(\?.*)?$/i.test(url)) return false
  return Boolean(url) && d.source === 'CafeF_Sở'
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:watchlist-feed:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = (request.headers.get('authorization') || '').trim()
  const isCronRequest = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`)
  const authUser = isCronRequest ? null : await getAuthenticatedUser(request)

  if (!isCronRequest && !authUser) {
    return NextResponse.json(
      { success: false, error: 'Vui lòng đăng nhập tài khoản để xem dòng tin Danh mục theo dõi.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const rawSymbols = searchParams.get('symbols') || searchParams.get('tickers') || ''
    const daysParam = parseInt(searchParams.get('days') || String(DEFAULT_DAYS), 10)
    const days = Number.isFinite(daysParam) ? Math.min(Math.max(daysParam, 1), 90) : DEFAULT_DAYS
    const wantsRefresh =
      searchParams.get('refresh') === 'true' ||
      searchParams.get('refresh') === '1' ||
      searchParams.get('refresh') === 'force'

    const isAdminOrCron = Boolean(wantsRefresh && (isCronRequest || isAdminEmail(authUser?.email)))

    const symbols = Array.from(
      new Set(
        rawSymbols
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))
      )
    ).slice(0, MAX_WATCHLIST_SYMBOLS)

    if (symbols.length === 0) {
      return NextResponse.json({
        success: true,
        disclosures: [],
        news: [],
        stockPrices: {},
        meta: {
          symbols: [],
          days,
          disclosureCount: 0,
          newsCount: 0,
          sourceMode: 'internal+live',
          asOf: new Date().toISOString(),
        },
      })
    }

    const cacheKey = `${[...symbols].sort().join(',')}|${days}`
    const cache = globalForWatchlistFeed.__watchlistFeedCache!
    const cached = cache.get(cacheKey)
    const cacheAge = cached ? Date.now() - cached.timestamp : Infinity
    // Chống spam ?refresh=1: non-admin chỉ được làm mới nếu cache đã cũ hơn 30s
    const canBypassCache =
      wantsRefresh && (isAdminOrCron || cacheAge >= FORCE_REFRESH_MIN_COOLDOWN_MS)

    if (!canBypassCache && cached && cacheAge < MERGED_CACHE_TTL_MS) {
      return NextResponse.json({
        success: true,
        ...cached.payload,
        cached: true,
      })
    }

    const symbolSet = new Set(symbols)
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000
    const stockPrices: Record<string, { px: number | null; w1: number | null }> = {}
    for (const sym of symbols) {
      const info = getStockByTicker(sym)
      if (info) {
        stockPrices[sym] = {
          px: info.px ?? null,
          w1: info.w1 ?? null,
        }
      }
    }

    // 1. TẦNG NỘI BỘ SIÊU TỐC (< 5ms): Lấy toàn bộ CBTT trong N ngày gần nhất cho cả Watchlist (6 đến 300 mã)
    const internalDisclosures = getInternalDisclosuresForSymbols(symbols, days)

    // 2. CHỈ CÀO THÊM TIN MỚI NHẤT TOÀN THỊ TRƯỜNG (luôn tuân thủ RAM cache 3p/10p để bảo vệ IP VPS)
    const newsLastFetched = getLastFetchedTime()
    const cachedRss = getCachedNews()
    const rssNeedsFetch = cachedRss.length === 0 || !newsLastFetched

    const [liveMarketRes, rssRes] = await Promise.allSettled([
      getLiveMarketDisclosures({ limit: 300, forceRefresh: false }),
      rssNeedsFetch
        ? fetchAllRssFeeds(false)
        : (() => {
            if (Date.now() - newsLastFetched > 3 * 60 * 1000) {
              fetchAllRssFeeds(false).catch(() => {})
            }
            return Promise.resolve(cachedRss)
          })(),
    ])

    const liveMarketDisclosures: CorporateDisclosure[] =
      liveMarketRes.status === 'fulfilled'
        ? liveMarketRes.value.filter((d) => {
            const sym = d.symbol?.toUpperCase()
            if (!sym || !symbolSet.has(sym)) return false
            const ts = parseTimestampMs(d.published_at)
            return ts === 0 || ts >= cutoffMs
          })
        : []

    const rssPool: RawNewsItem[] = rssRes.status === 'fulfilled' ? rssRes.value : cachedRss

    // 3. Hợp nhất CBTT từ Kho nội bộ + Tin mới toàn sàn, đồng thời tách tin báo chí sang mảng news
    const disclosureMap = new Map<string, WatchlistDisclosureItem>()
    const newsMap = new Map<string, WatchlistNewsItem>()
    const symbolHitCounts = new Map<string, number>()

    const upsertDisclosure = (d: CorporateDisclosure) => {
      const sym = (d.symbol || '').toUpperCase().trim()
      if (!sym || !symbolSet.has(sym)) return
      if (isForeignTickerPrefix(d.title, sym)) return

      const titleKey = normalizeTitleKey(d.title)
      if (!titleKey) return

      // Nếu là bài báo CafeF lẫn trong luồng CBTT -> đưa sang tab Tin tức để bảng Tài liệu luôn sạch
      if (isPressArticle(d, sym)) {
        if (!newsMap.has(titleKey)) {
          const ts = parseTimestampMs(d.published_at)
          newsMap.set(titleKey, {
            id: d.id,
            title: d.title,
            link: d.file_url || '',
            pubDate: ts > 0 ? new Date(ts).toISOString() : d.published_at,
            source: 'CafeF',
            ticker: sym,
            tickers: [sym],
            category: 'doanh-nghiep',
          })
        }
        symbolHitCounts.set(sym, (symbolHitCounts.get(sym) || 0) + 1)
        return
      }

      const key = `${sym}:${titleKey}`
      const existing = disclosureMap.get(key)
      if (!existing) {
        disclosureMap.set(key, {
          ...d,
          symbol: sym,
          exchange: (d.exchange || getLiveStockExchanges()[sym] || 'UPCOM').toUpperCase(),
        })
        symbolHitCounts.set(sym, (symbolHitCounts.get(sym) || 0) + 1)
      } else {
        if (!existing.file_url && d.file_url) {
          existing.file_url = d.file_url
        }
        if (existing.published_at.endsWith('00:00:00') && !d.published_at.endsWith('00:00:00')) {
          existing.published_at = d.published_at
        }
        if (d.is_important) {
          existing.is_important = 1
        }
      }
    }

    // Tin mới live lên trước để ưu tiên link/giờ mới nhất, sau đó là kho nội bộ 30 ngày
    for (const d of liveMarketDisclosures) upsertDisclosure(d)
    for (const d of internalDisclosures) upsertDisclosure(d)

    // 4. Fallback nhẹ CHỈ cho các mã trống (0 tin trong N ngày) khi Watchlist nhỏ (<= 20 mã, tối đa 4 mã trống)
    if (symbols.length <= SMALL_WATCHLIST_FALLBACK_LIMIT) {
      const emptySymbols = symbols.filter((s) => (symbolHitCounts.get(s) || 0) === 0)
      if (emptySymbols.length > 0) {
        // Kiểm tra lịch sử cũ hơn trong kho nội bộ (SQLite) trước (0ms), nếu vẫn trống mới cào nhẹ CafeF cho tối đa 4 mã
        const stillEmpty: string[] = []
        for (const sym of emptySymbols) {
          const olderLocal = getDisclosuresBySymbol(sym, 5)
          if (olderLocal.length > 0) {
            olderLocal.slice(0, 3).forEach(upsertDisclosure)
          } else {
            stillEmpty.push(sym)
          }
        }

        if (stillEmpty.length > 0) {
          const liveFallbackResults = await Promise.allSettled(
            stillEmpty.slice(0, MAX_EMPTY_SYMBOL_LIVE_CHECKS).map((sym) => fetchLiveDisclosuresForSymbol(sym, false))
          )
          for (const res of liveFallbackResults) {
            if (res.status === 'fulfilled' && res.value.length > 0) {
              res.value.slice(0, 3).forEach(upsertDisclosure)
            }
          }
        }
      }
    }

    // 5. Lọc tin báo chí RSS trong N ngày cho tập mã Watchlist
    for (const item of rssPool) {
      const ts = parseTimestampMs(item.pubDate)
      if (ts > 0 && ts < cutoffMs) continue

      const itemTickers = Array.from(
        new Set(
          [item.ticker, ...(item.tickers || [])]
            .map((t) => (typeof t === 'string' ? t.toUpperCase().trim() : ''))
            .filter((t) => Boolean(t) && /^[A-Z0-9]{2,6}$/.test(t))
        )
      )
      const matchedTickers = itemTickers.filter((t) => symbolSet.has(t))
      if (matchedTickers.length === 0) continue

      const titleKey = normalizeTitleKey(item.title) || item.id
      const existing = newsMap.get(titleKey)
      if (!existing) {
        newsMap.set(titleKey, {
          id: item.id,
          title: item.title,
          link: item.link || '',
          pubDate: ts > 0 ? new Date(ts).toISOString() : item.pubDate,
          source: item.source || 'Báo chí',
          ticker: matchedTickers[0],
          tickers: itemTickers,
          category: item.category || 'doanh-nghiep',
          summary: item.summary,
        })
      } else {
        existing.tickers = Array.from(new Set([...existing.tickers, ...itemTickers]))
      }
    }

    const disclosures = Array.from(disclosureMap.values()).sort(
      (a, b) => parseTimestampMs(b.published_at) - parseTimestampMs(a.published_at)
    )
    const news = Array.from(newsMap.values()).sort(
      (a, b) => parseTimestampMs(b.pubDate) - parseTimestampMs(a.pubDate)
    )

    const payload: WatchlistFeedPayload = {
      disclosures,
      news,
      stockPrices,
      meta: {
        symbols,
        days,
        disclosureCount: disclosures.length,
        newsCount: news.length,
        sourceMode: 'internal+live',
        asOf: new Date().toISOString(),
      },
    }

    if (cache.size >= MAX_MERGED_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value
      if (oldestKey) cache.delete(oldestKey)
    }
    cache.set(cacheKey, { payload, timestamp: Date.now() })

    return NextResponse.json({
      success: true,
      ...payload,
      cached: false,
    })
  } catch (err: any) {
    console.error('[API /api/watchlist/feed] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Lỗi máy chủ khi tải dữ liệu Danh mục theo dõi. Vui lòng thử lại.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
