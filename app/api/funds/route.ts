import { NextRequest, NextResponse } from 'next/server'
import { getFundsSnapshot } from '@/lib/fund-service'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:funds:${ip}`, {
    windowMs: 60_000,
    max: 90,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const { user } = await getRequestSupabaseUser(request)
  if (!user) {
    return NextResponse.json(
      { success: false, error: 'Vui lòng đăng nhập tài khoản để xem dữ liệu Quỹ Mở.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }

  try {
    const data = await getFundsSnapshot()
    return NextResponse.json(
      {
        success: true,
        data,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=300, stale-while-revalidate=900',
          Vary: 'Cookie, Authorization',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  } catch (error: any) {
    console.error('[API /api/funds] Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi tải dữ liệu quỹ mở. Vui lòng thử lại.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }
}
