import { NextRequest, NextResponse } from 'next/server'
import { getInsiderActions, getInsiderActionsLastUpdated } from '@/lib/insider-actions-service'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-insider:${ip}`, {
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
    const rawSym = (searchParams.get('symbol') || '').trim().toUpperCase()
    const symbol = /^[A-Z0-9]{2,6}$/.test(rawSym) ? rawSym : undefined
    const limitParam = parseInt(searchParams.get('limit') || '100', 10)
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 150) : 100

    // Yêu cầu đăng nhập khi lấy danh sách toàn thị trường (khớp với AuthGate trên tab Giao dịch nội bộ)
    if (!symbol) {
      const { user } = await getRequestSupabaseUser(request)
      if (!user) {
        return NextResponse.json(
          {
            success: false,
            error: 'Vui lòng đăng nhập tài khoản miễn phí để xem toàn bộ giao dịch nội bộ',
            data: [],
          },
          {
            status: 401,
            headers: {
              'Cache-Control': 'private, no-store',
              Vary: 'Cookie, Authorization',
              'X-Robots-Tag': 'noindex',
            },
          }
        )
      }
    }

    // Luôn tuân thủ RAM cache 3 phút + promise coalescing để bảo vệ IP VPS khỏi bị Stockbiz chặn
    const items = await getInsiderActions({
      symbol,
      force: false,
      limit,
    })

    const lastUpdatedMs = getInsiderActionsLastUpdated() || Date.now()

    return NextResponse.json(
      {
        success: true,
        data: items,
        total: items.length,
        lastUpdated: new Date(lastUpdatedMs).toISOString(),
      },
      {
        headers: symbol
          ? { 'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=120' }
          : {
              'Cache-Control': 'private, no-store',
              Vary: 'Cookie, Authorization',
              'X-Robots-Tag': 'noindex',
            },
      }
    )
  } catch (error) {
    console.error('[API /api/news/insider-actions] Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch insider actions data',
        data: [],
      },
      { status: 500 }
    )
  }
}
