import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'
import { getWatchlistSignalsForTickers } from '@/lib/watchlist-signals-service'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:watchlist-signals:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  const authUser = await getAuthenticatedUser(request)
  if (!authUser) {
    return NextResponse.json(
      { success: false, error: 'Vui lòng đăng nhập để xem tín hiệu Danh mục theo dõi.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }

  const isVip = Boolean(authUser.isVip) || isVipUser(authUser)

  try {
    const { searchParams } = new URL(request.url)
    const rawSymbols = searchParams.get('symbols') || searchParams.get('tickers') || ''
    const symbols = rawSymbols
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))

    const payload = await getWatchlistSignalsForTickers(symbols, { isVip })

    return NextResponse.json(
      {
        success: true,
        ...payload,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=60, stale-while-revalidate=180',
          Vary: 'Cookie, Authorization',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (error) {
    console.error('[API /api/watchlist/signals] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu tín hiệu cho danh mục.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
