import { NextRequest, NextResponse } from 'next/server'
import { getInsiderActions, getInsiderActionsLastUpdated } from '@/lib/insider-actions-service'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const symbol = searchParams.get('symbol') || undefined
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
            headers: { 'Cache-Control': 'private, no-store' },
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
        headers: {
          'Cache-Control': symbol ? 'public, max-age=60, s-maxage=180' : 'private, no-store',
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
