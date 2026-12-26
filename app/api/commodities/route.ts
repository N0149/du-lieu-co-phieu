import { NextRequest, NextResponse } from 'next/server'
import { getCommoditiesSnapshot } from '@/lib/commodities-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:commodities-list:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const snapshot = getCommoditiesSnapshot()
    return NextResponse.json(
      {
        success: true,
        data: snapshot,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=900',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (error) {
    console.error('[API /api/commodities Error]:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu bảng giá hàng hóa lúc này.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
