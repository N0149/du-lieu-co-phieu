import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { buildWatchlistUniverse } from '@/lib/watchlist-universe-service'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(request)
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng đăng nhập để tải danh mục cổ phiếu.' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
      )
    }

    const isVip = Boolean(authUser.isVip) || isVipUser(authUser)
    const { stocks, consensus } = buildWatchlistUniverse({ isVip })

    return NextResponse.json(
      {
        success: true,
        isVip,
        stocks,
        consensus,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=180, stale-while-revalidate=600',
          Vary: 'Cookie, Authorization',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (err) {
    console.error('[API watchlist/universe] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Lỗi tải dữ liệu danh mục cổ phiếu' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } }
    )
  }
}
