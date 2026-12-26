import { NextRequest, NextResponse } from 'next/server'
import { getIndustryMetaData } from '@/lib/industry-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-industry-meta:${ip}`, {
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
    const meta = await getIndustryMetaData()
    return NextResponse.json(
      {
        success: true,
        ...meta,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=600',
        },
      }
    )
  } catch (err) {
    console.error('[API /api/industry/meta] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu chi tiết cổ phiếu ngành' },
      { status: 500 }
    )
  }
}
