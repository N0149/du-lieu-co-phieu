import { NextRequest, NextResponse } from 'next/server'
import {
  getStockComparePayload,
  type ComparePeriod,
  type CompareRange,
} from '@/lib/stock-compare-service'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const VALID_RANGES = new Set<CompareRange>(['3m', '6m', '1y', '3y', '5y'])

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:api-compare:${ip}`, {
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
    const rawSymbols = searchParams.get('symbols') || searchParams.get('ma') || ''
    const rawPeriod = (searchParams.get('period') || 'annual').toLowerCase()
    const rawRange = (searchParams.get('range') || '1y').toLowerCase() as CompareRange

    const period: ComparePeriod = rawPeriod === 'quarter' ? 'quarter' : 'annual'
    const range: CompareRange = VALID_RANGES.has(rawRange) ? rawRange : '1y'

    const symbols = rawSymbols
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))

    if (symbols.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng chọn ít nhất 1 mã cổ phiếu hợp lệ để so sánh.' },
        { status: 400 }
      )
    }

    const payload = await getStockComparePayload(symbols, period, range)
    return NextResponse.json(
      { success: true, ...payload },
      {
        headers: {
          'Cache-Control': 'public, max-age=180, s-maxage=300, stale-while-revalidate=600',
        },
      }
    )
  } catch (error) {
    console.error('[API /api/compare] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể tải dữ liệu so sánh cổ phiếu. Vui lòng thử lại.' },
      { status: 500 }
    )
  }
}
