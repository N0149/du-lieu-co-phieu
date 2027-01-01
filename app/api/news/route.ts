import { NextRequest, NextResponse } from 'next/server'
import { fetchAllRssFeeds, getLastFetchedTime, type RawNewsItem } from '@/lib/rss-news-service'
import { buildCompactStockPriceMap } from '@/lib/news-page-loader'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isAdminEmail } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'
export const maxDuration = 30 // Cho phép Next.js serverless chạy tối đa 30s khi quét RSS

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-news:${ip}`, {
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
    const ticker = searchParams.get('ticker') || ''
    const source = searchParams.get('source') || ''
    const query = searchParams.get('q') || searchParams.get('search') || ''
    const category = searchParams.get('category') || searchParams.get('tab') || 'all'
    const compact = searchParams.get('compact') === '1' || searchParams.get('compact') === 'true'
    const rawLimit = parseInt(searchParams.get('limit') || '50', 10)
    const rawPage = parseInt(searchParams.get('page') || '1', 10)
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 50
    const page = Number.isFinite(rawPage) ? Math.max(rawPage, 1) : 1

    // Public GET luôn tuân thủ cache 10 phút trên RAM (không cho user/bot ép cào nguồn gốc liên tục gây block IP VPS).
    // Khi hết 10 phút, đúng 1 lượt cào chạy chung (Promise coalescing) và chia sẻ cho toàn bộ người dùng.
    let items: RawNewsItem[] = await fetchAllRssFeeds(false)

    // 1. Lọc theo danh mục
    if (category && category !== 'all') {
      if (category === 'doanh-nghiep' || category === 'stock' || category === 'co-phieu') {
        items = items.filter((item) => item.category === 'doanh-nghiep' || item.ticker || (item.tickers && item.tickers.length > 0))
      } else if (category === 'thi-truong' || category === 'market') {
        items = items.filter(
          (item) =>
            item.category === 'thi-truong' ||
            item.category === 'quoc-te' ||
            item.category === 'tai-chinh' ||
            item.category === 'bat-dong-san'
        )
      } else if (category === 'quoc-te' || category === 'global') {
        items = items.filter((item) => item.category === 'quoc-te')
      }
    }

    // 2. Lọc theo mã cổ phiếu
    if (ticker) {
      const tNorm = ticker.toUpperCase().trim()
      items = items.filter(
        (item) =>
          (item.ticker && item.ticker.toUpperCase() === tNorm) ||
          (item.tickers && item.tickers.some((t) => t.toUpperCase() === tNorm)) ||
          item.title.toUpperCase().includes(tNorm)
      )
    }

    // 3. Lọc theo nguồn tin
    if (source && source !== 'all') {
      const sNorm = source.toLowerCase().trim()
      items = items.filter((item) => item.source.toLowerCase().includes(sNorm))
    }

    // 4. Tìm kiếm từ khóa
    if (query && query.trim()) {
      const q = query.toLowerCase().trim()
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.summary && item.summary.toLowerCase().includes(q)) ||
          (item.ticker && item.ticker.toLowerCase() === q) ||
          (item.tickers && item.tickers.some((t) => t.toLowerCase() === q))
      )
    }

    const total = items.length
    const startIndex = (page - 1) * limit
    const paginatedItems = items.slice(startIndex, startIndex + limit).map((item) =>
      compact
        ? {
            id: item.id,
            title: item.title,
            link: item.link,
            pubDate: item.pubDate,
            source: item.source,
            ticker: item.ticker,
            tickers: item.tickers,
            category: item.category,
          }
        : item
    )

    // Thống kê danh mục và ticker hot
    const tickerCounts: Record<string, number> = {}
    items.forEach((item) => {
      const rawList = [item.ticker, ...(item.tickers || [])]
      rawList.forEach((t) => {
        const code = typeof t === 'string' ? t.toUpperCase().trim() : null
        if (code && /^[A-Z0-9]{3}$/.test(code) && !code.includes('OBJECT')) {
          tickerCounts[code] = (tickerCounts[code] || 0) + 1
        }
      })
    })

    const trendingTickers = Object.entries(tickerCounts)
      .map(([t, count]) => ({ ticker: t, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15)

    const pageTickers = new Set<string>()
    for (const it of paginatedItems) {
      if (it.ticker) pageTickers.add(it.ticker.toUpperCase())
      if (Array.isArray(it.tickers)) {
        for (const t of it.tickers) {
          if (typeof t === 'string') pageTickers.add(t.toUpperCase())
        }
      }
    }
    const stockPrices = buildCompactStockPriceMap(pageTickers)

    const cacheControl = 'public, max-age=60, s-maxage=600, stale-while-revalidate=300'

    return NextResponse.json(
      {
        success: true,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        lastUpdated: getLastFetchedTime() || Date.now(),
        trendingTickers,
        stockPrices,
        items: paginatedItems,
      },
      {
        headers: {
          'Cache-Control': cacheControl,
        },
      }
    )
  } catch (error) {
    console.error('[API /api/news] Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi khi tải dữ liệu tin tức',
        items: [],
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-news-post:${ip}`, {
    windowMs: 60_000,
    max: 10,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const cronSecret = process.env.CRON_SECRET
    const authHeader = request.headers.get('authorization') || ''
    let isAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`)
    if (!isAuthorized) {
      const authUser = await getAuthenticatedUser(request)
      isAuthorized = isAdminEmail(authUser?.email)
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, error: 'Không có quyền thực hiện thao tác này' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
      )
    }

    const items = await fetchAllRssFeeds(true)
    return NextResponse.json(
      {
        success: true,
        message: `Đã đồng bộ thành công ${items.length} tin tức từ các nguồn RSS`,
        total: items.length,
        lastUpdated: getLastFetchedTime(),
      },
      { headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  } catch (err) {
    console.error('[API /api/news POST] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Lỗi làm mới RSS' },
      { status: 500 }
    )
  }
}
