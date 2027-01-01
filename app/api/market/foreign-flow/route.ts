import { NextRequest, NextResponse } from 'next/server'
import { getForeignFlowData } from '@/lib/foreign-flow-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:market-foreign-flow:${ip}`, {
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
    const wantRefresh = request.nextUrl.searchParams.get('refresh') === '1'
    let forceRefresh = false
    if (wantRefresh) {
      const refreshLimiter = checkInMemoryRateLimit(`rl:market-foreign-flow-refresh:${ip}`, {
        windowMs: 60_000,
        max: 4,
      })
      forceRefresh = refreshLimiter.success
    }

    const data = await getForeignFlowData(forceRefresh)
    if (!data) {
      return NextResponse.json(
        { success: false, error: 'Chưa có dữ liệu giao dịch khối ngoại.' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
      )
    }

    return NextResponse.json(
      {
        success: true,
        data,
      },
      {
        headers: {
          'Cache-Control': wantRefresh
            ? 'private, no-store'
            : 'public, max-age=180, s-maxage=900, stale-while-revalidate=600',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (err) {
    console.error('[API /api/market/foreign-flow] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu giao dịch khối ngoại.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
