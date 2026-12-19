import { NextRequest, NextResponse } from 'next/server'
import {
  getCustomsDriverProfile,
  searchCustomsProfiles,
  getAllDriverProfiles,
} from '@/lib/customs-profiles'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const PRIVATE_CACHE_HEADERS = {
  'Cache-Control': 'private, max-age=600, stale-while-revalidate=3600',
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const limiter = checkInMemoryRateLimit(`rl:trade-profile:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const { user } = await getRequestSupabaseUser(req)
  if (!user) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập tài khoản để xem hồ sơ chuỗi giá trị xuất nhập khẩu.' },
      {
        status: 401,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  }

  const ticker = req.nextUrl.searchParams.get('ticker')
  const query = req.nextUrl.searchParams.get('q')

  if (ticker) {
    const profile = getCustomsDriverProfile(ticker)
    if (!profile) {
      return NextResponse.json(
        { error: 'Profile not found', ticker },
        { status: 404, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
      )
    }
    return NextResponse.json(
      { ticker: ticker.toUpperCase(), profile },
      { headers: PRIVATE_CACHE_HEADERS },
    )
  }

  if (query) {
    const results = searchCustomsProfiles(query)
    return NextResponse.json(
      { query, count: results.length, results },
      { headers: PRIVATE_CACHE_HEADERS },
    )
  }

  const all = getAllDriverProfiles()
  const tickers = Object.keys(all).sort()
  return NextResponse.json(
    { count: tickers.length, tickers },
    { headers: PRIVATE_CACHE_HEADERS },
  )
}
