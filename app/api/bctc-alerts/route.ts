import { NextRequest, NextResponse } from 'next/server'
import { fetchLiveBctcAlerts } from '@/lib/bctc-alerts-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-bctc-alerts:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.', items: [] },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const alerts = await fetchLiveBctcAlerts()
    return NextResponse.json(
      {
        success: true,
        total: alerts.length,
        items: alerts,
        lastUpdated: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=300',
        },
      }
    )
  } catch (error) {
    console.error('[API /api/bctc-alerts] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Lỗi khi tải cảnh báo BCTC', items: [] },
      { status: 500 }
    )
  }
}
