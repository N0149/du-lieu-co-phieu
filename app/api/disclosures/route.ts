import { NextRequest, NextResponse } from 'next/server'
import {
  getDisclosuresBySymbol,
  getLiveMarketDisclosures,
  fetchLiveDisclosuresForSymbol,
  getLiveDisclosuresLastUpdated,
} from '@/lib/disclosures'
import { buildCompactStockPriceMap } from '@/lib/news-page-loader'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-disclosures:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.', data: [] },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const rawSymbol = (searchParams.get('symbol') || searchParams.get('ticker') || '').trim().toUpperCase()
    const symbol = /^[A-Z0-9]{2,6}$/.test(rawSymbol) ? rawSymbol : ''
    const exchange = searchParams.get('exchange') || 'ALL'
    const docType = searchParams.get('docType') || searchParams.get('type') || 'ALL'
    const importantOnly = searchParams.get('important') === 'true' || searchParams.get('important') === '1'
    const q = searchParams.get('q')?.toLowerCase() || ''
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10) || 50, 1), 500)

    let items: any[] = []
    if (symbol) {
      items = getDisclosuresBySymbol(symbol, limit)
      if (items.length === 0) {
        try {
          const live = await fetchLiveDisclosuresForSymbol(symbol)
          if (live && live.length > 0) {
            items = live.slice(0, limit)
          }
        } catch {}
      }
    } else {
      // Luôn tuân thủ cache 3 phút toàn server để tránh nhiều user bấm Làm mới gây block IP VPS từ CafeF
      items = await getLiveMarketDisclosures({ limit, exchange, docType, importantOnly, forceRefresh: false })
    }

    if (q) {
      items = items.filter(
        (it) =>
          it.title?.toLowerCase().includes(q) ||
          it.symbol?.toLowerCase().includes(q) ||
          it.doc_type_label?.toLowerCase().includes(q)
      )
    }

    const lastUpdatedMs = getLiveDisclosuresLastUpdated()
    const stockPrices = buildCompactStockPriceMap(items.map((it) => it?.symbol).filter(Boolean))
    const cacheControl = 'public, max-age=30, s-maxage=180, stale-while-revalidate=120'

    return NextResponse.json(
      {
        success: true,
        count: items.length,
        data: items,
        stockPrices,
        asOf: new Date(lastUpdatedMs || Date.now()).toISOString(),
      },
      {
        headers: {
          'Cache-Control': cacheControl,
        },
      }
    )
  } catch (err) {
    console.error('[API /api/disclosures] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Lỗi khi tải dữ liệu công bố thông tin', data: [] },
      { status: 500 }
    )
  }
}
