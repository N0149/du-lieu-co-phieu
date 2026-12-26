import { NextRequest, NextResponse } from 'next/server'
import { fetchAllRssFeeds, getLastFetchedTime } from '@/lib/rss-news-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-tin-tuc:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.', items: [] },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const tab = (searchParams.get('tab') || 'all').toLowerCase()
    const search = (searchParams.get('q') || '').trim().toLowerCase()
    const source = (searchParams.get('source') || 'all').trim().toLowerCase()
    const ticker = (searchParams.get('ticker') || '').trim().toUpperCase()
    const savedParam = searchParams.get('saved') || ''
    const savedIds = savedParam ? new Set(savedParam.split(',').filter(Boolean)) : null
    const rawLimit = parseInt(searchParams.get('limit') || '200', 10)
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 200

    // Dùng chung 1 luồng RAM cache RSS (lib/rss-news-service.ts) để tránh cào trùng nguồn báo
    const allNews = await fetchAllRssFeeds(false)

    let filtered = allNews
    if (tab === 'saved' && savedIds) {
      filtered = filtered.filter((i) => savedIds.has(i.id))
    } else if (tab === 'stock' || tab === 'co-phieu' || tab === 'doanh-nghiep') {
      filtered = filtered.filter((i) => i.category === 'doanh-nghiep' || i.ticker || (i.tickers && i.tickers.length > 0))
    } else if (tab === 'market' || tab === 'thi-truong') {
      filtered = filtered.filter(
        (i) => i.category === 'thi-truong' || i.category === 'tai-chinh' || i.category === 'bat-dong-san' || i.category === 'quoc-te'
      )
    } else if (tab === 'global' || tab === 'quoc-te') {
      filtered = filtered.filter((i) => i.category === 'quoc-te')
    }

    if (source && source !== 'all') {
      filtered = filtered.filter((i) => i.source.toLowerCase() === source)
    }
    if (ticker) {
      filtered = filtered.filter(
        (i) =>
          i.ticker?.toUpperCase() === ticker ||
          (i.tickers && i.tickers.some((t) => t.toUpperCase() === ticker))
      )
    }
    if (search) {
      filtered = filtered.filter(
        (i) =>
          i.title.toLowerCase().includes(search) ||
          (i.summary && i.summary.toLowerCase().includes(search)) ||
          i.ticker?.toLowerCase() === search
      )
    }

    const tickerCounts: Record<string, number> = {}
    for (const item of allNews) {
      for (const t of item.tickers || []) {
        if (/^[A-Z0-9]{3}$/.test(t)) {
          tickerCounts[t] = (tickerCounts[t] || 0) + 1
        }
      }
    }
    const trendingTickers = Object.entries(tickerCounts)
      .map(([t, count]) => ({ ticker: t, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15)

    const tabCounts = {
      all: allNews.length,
      market: allNews.filter((i) => i.category === 'thi-truong' || i.category === 'tai-chinh').length,
      stock: allNews.filter((i) => i.category === 'doanh-nghiep' || (i.tickers && i.tickers.length > 0)).length,
      global: allNews.filter((i) => i.category === 'quoc-te').length,
    }

    return NextResponse.json(
      {
        success: true,
        updatedAt: new Date(getLastFetchedTime() || Date.now()).toISOString(),
        total: filtered.length,
        tabCounts,
        trendingTickers,
        items: filtered.slice(0, limit),
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=300',
        },
      }
    )
  } catch (error) {
    console.error('[API /api/tin-tuc] Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Không thể tải dữ liệu tin tức',
        items: [],
      },
      { status: 500 }
    )
  }
}
