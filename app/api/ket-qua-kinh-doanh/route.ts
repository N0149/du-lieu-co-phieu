import { NextRequest, NextResponse } from 'next/server'
import {
  getDefaultEarningsPeriodId,
  getEarningsSeasonData,
} from '@/lib/earnings-season-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-kqkd:${ip}`, {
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
    const rawPeriod = searchParams.get('period')
    const refresh = searchParams.get('refresh') === '1'
    const periodId = rawPeriod || (await getDefaultEarningsPeriodId())

    const payload = await getEarningsSeasonData(periodId, {
      liveAlerts: true,
      forceRefresh: refresh,
    })

    return NextResponse.json(
      {
        success: true,
        ...payload,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=300',
        },
      }
    )
  } catch (error) {
    console.error('[API /api/ket-qua-kinh-doanh] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu kết quả kinh doanh.' },
      { status: 500 }
    )
  }
}
