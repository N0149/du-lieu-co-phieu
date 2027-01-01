import { NextRequest, NextResponse } from 'next/server'
import { fetchMarketReports, type MarketReportCategory } from '@/lib/reports-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:market-reports:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const rawPage = parseInt(searchParams.get('page') || '1', 10)
    const rawPageSize = parseInt(searchParams.get('page_size') || '20', 10)
    const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1
    const pageSize = Number.isFinite(rawPageSize) ? Math.min(50, Math.max(1, rawPageSize)) : 20
    const search = searchParams.get('search') || ''
    const source = searchParams.get('source') || ''
    const rawCat = searchParams.get('category') || 'market'
    const category: MarketReportCategory =
      rawCat === 'industry' || rawCat === 'all' ? rawCat : 'market'

    const result = await fetchMarketReports(page, pageSize, search, source, category)

    return NextResponse.json(
      {
        success: true,
        data: result,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (error) {
    console.error('[Market Reports API Route Error]:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Không thể tải danh sách báo cáo thị trường lúc này.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
