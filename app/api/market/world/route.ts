import { NextRequest, NextResponse } from 'next/server'
import { fetchWorldMarketData } from '@/lib/market-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:market-world:${ip}`, {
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
      const refreshLimiter = checkInMemoryRateLimit(`rl:market-world-refresh:${ip}`, {
        windowMs: 60_000,
        max: 4,
      })
      forceRefresh = refreshLimiter.success
    }

    const data = await fetchWorldMarketData(forceRefresh)

    if (!data) {
      return NextResponse.json(
        {
          success: false,
          error: 'Không thể tải dữ liệu thị trường từ nguồn cấp',
        },
        { status: 502 }
      )
    }

    return NextResponse.json(
      {
        success: true,
        timestamp: data.updatedAt || new Date().toISOString(),
        data,
      },
      {
        headers: {
          'Cache-Control': wantRefresh
            ? 'private, no-store'
            : 'public, max-age=60, stale-while-revalidate=300',
        },
      }
    )
  } catch (error) {
    console.error('[Market World API Error]:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Không thể tải dữ liệu thị trường thế giới lúc này.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
