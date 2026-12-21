import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { getAgmKtpl } from '@/lib/agm-service'
import { getReportsForTicker } from '@/lib/report-stocks-server'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const PRIVATE_HEADERS = {
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
}

/**
 * GET /api/stock/[symbol]/vip-meta
 * Endpoint siêu nhẹ (~1ms từ RAM cache VPS) chỉ trả các thông số VIP cho trang doanh nghiệp
 * (Tỷ lệ trích Quỹ KTPL sau ĐHĐCĐ & báo cáo phân tích độc quyền có điểm/giá mục tiêu),
 * giúp trang /stock/[symbol] giữ nguyên ISR 5m mà không lộ dữ liệu VIP trong HTML công khai.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:stock-vip-meta:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { isVip: false, ktplRate: null, reports: [] },
      { status: 429, headers: { 'Retry-After': '60', ...PRIVATE_HEADERS } }
    )
  }

  const { symbol } = await context.params
  const ticker = (symbol || '').toUpperCase().trim()
  if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
    return NextResponse.json(
      { isVip: false, ktplRate: null, reports: [] },
      { status: 400, headers: { 'Cache-Control': 'private, no-store', ...PRIVATE_HEADERS } }
    )
  }

  const authUser = await getAuthenticatedUser(request)
  const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)
  if (!isVip) {
    return NextResponse.json(
      { isVip: false, ktplRate: null, reports: [] },
      { headers: { 'Cache-Control': 'private, no-store', ...PRIVATE_HEADERS } }
    )
  }

  const ktplRate = getAgmKtpl(ticker)
  const reports = getReportsForTicker(ticker)

  return NextResponse.json(
    {
      isVip: true,
      ktplRate,
      reports,
    },
    {
      headers: {
        'Cache-Control': 'private, max-age=300, stale-while-revalidate=900',
        ...PRIVATE_HEADERS,
      },
    }
  )
}
