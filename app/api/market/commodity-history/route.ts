import { NextRequest, NextResponse } from 'next/server'
import { getCommodityHistory } from '@/lib/commodities-service'
import { resolveCommodityDef } from '@/lib/commodities-config'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const ALLOWED_RANGES = new Set(['1m', '3m', '6m', '1y', '3y', '5y', '10y'])

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:commodity-history:${ip}`, {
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
    const { searchParams } = new URL(request.url)
    const rawSymbol = (searchParams.get('symbol') || '').trim()
    const rawRange = (searchParams.get('range') || '1y').toLowerCase().trim()
    const overlay = (searchParams.get('overlay') || '').trim() || null

    if (!rawSymbol) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số mã hàng hóa (symbol).' },
        { status: 400, headers: { 'X-Robots-Tag': 'noindex' } }
      )
    }

    const def = resolveCommodityDef(rawSymbol)
    if (!def) {
      return NextResponse.json(
        { success: false, error: `Mã hàng hóa "${rawSymbol}" chưa được hỗ trợ biểu đồ lịch sử.` },
        { status: 404, headers: { 'X-Robots-Tag': 'noindex' } }
      )
    }

    const range = ALLOWED_RANGES.has(rawRange) ? rawRange : '1y'
    const data = await getCommodityHistory(def.symbol, range, overlay)

    if (!data) {
      return NextResponse.json(
        { success: false, error: 'Chưa có chuỗi lịch sử giá cho mặt hàng này.' },
        { status: 404, headers: { 'X-Robots-Tag': 'noindex' } }
      )
    }

    return NextResponse.json(
      { success: true, data },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=900',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (error) {
    console.error('[Commodity History API Error]:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể tải lịch sử giá hàng hóa lúc này.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
