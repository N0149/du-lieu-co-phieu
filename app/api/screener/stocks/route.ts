import fs from 'node:fs'
import path from 'node:path'
import { NextResponse } from 'next/server'
import {
  getEnrichedScreenerStocks,
  prepareClientScreenerStocks,
} from '@/lib/screener-data-service'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isVipUser } from '@/lib/admin-auth'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const TRACKED_STAMP_PATHS = [
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'screener_stocks_snapshot.json'),
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'longlive_manifest.json'),
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'stock_price_changes.json'),
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'funds_snapshot.json'),
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'nghien_cuu_ai_snapshot.json'),
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'foreign_flow_snapshot.json'),
]

function getSnapshotStamp(): string {
  return TRACKED_STAMP_PATHS.map((p) => {
    try {
      const st = fs.statSync(p)
      return `${Math.floor(st.mtimeMs)}-${st.size}`
    } catch {
      return '0'
    }
  }).join('_')
}

export async function GET(request: Request) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:screener-stocks:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } },
    )
  }

  try {
    const { user } = await getRequestSupabaseUser(request)
    const isVip = isVipUser(user)
    const stocks = prepareClientScreenerStocks(getEnrichedScreenerStocks(), isVip)

    // ETag yếu theo trạng thái VIP + mtime snapshot giúp trình duyệt re-validate 304 (0 byte)
    const etag = `W/"scr-${isVip ? 'vip' : 'pub'}-${stocks.length}-${getSnapshotStamp()}"`
    const ifNoneMatch = request.headers.get('if-none-match')
    const cacheHeaders: Record<string, string> = {
      'Cache-Control': 'private, max-age=180, stale-while-revalidate=600',
      Vary: 'Cookie, Authorization',
      ETag: etag,
      'X-Robots-Tag': 'noindex',
    }

    if (ifNoneMatch && ifNoneMatch.includes(etag)) {
      return new NextResponse(null, { status: 304, headers: cacheHeaders })
    }

    return NextResponse.json(
      {
        success: true,
        isVip,
        total: stocks.length,
        data: stocks,
        updatedAt: new Date().toISOString(),
      },
      { headers: cacheHeaders },
    )
  } catch (err) {
    console.error('Lỗi API /api/screener/stocks:', err)
    return NextResponse.json(
      { success: false, error: 'Lỗi xử lý dữ liệu bộ lọc' },
      {
        status: 500,
        headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' },
      },
    )
  }
}
