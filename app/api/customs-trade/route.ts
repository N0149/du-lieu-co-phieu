import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Một điểm trong chuỗi Cán cân thương mại theo kỳ (khớp scripts/customs_etl/analysis.py). */
export type TradeBalancePoint = {
  period_type: 'KY_1' | 'KY_2' | 'THANG' | 'QUY'
  period_date: string // ISO YYYY-MM-DD (ngày đầu kỳ)
  label: string
  export: number // USD
  import: number // USD
  balance: number // USD
  export_fdi: number
  import_fdi: number
  balance_fdi: number
  export_domestic: number
  import_domestic: number
  balance_domestic: number
}

export type CustomsTradeSnapshot = {
  generated_at: string
  rows: CustomsTradeRow[]
  matrix_rows?: CustomsTradeRow[]
  trade_balance: TradeBalancePoint[]
}

/** Kiểu dữ liệu 1 dòng thống kê XNK (khớp scripts/customs_etl/parser.py ParsedRow.to_dict()). */
export type CustomsTradeRow = {
  period_type: 'KY_1' | 'KY_2' | 'THANG' | 'QUY'
  period_date: string // ISO YYYY-MM-DD (ngày đầu kỳ)
  trade_type: 'EXPORT' | 'IMPORT'
  status?: 'SO_BO' | 'CHINH_THUC'
  dim_kind?: 'commodity' | 'country' | 'matrix' | 'province' | 'transport'
  name: string
  unit: string | null
  quantity: number | null // Lượng kỳ báo cáo
  value_usd: number | null // Trị giá kỳ báo cáo (USD)
  quantity_acc?: number | null // Lượng lũy kế
  value_acc?: number | null // Trị giá lũy kế (USD)
  code?: string | null
  category?: string | null
  iso_code?: string | null
  continent?: string | null
  dataset_category?: 'main' | 'fdi' | 'matrix' | 'province' | 'transport'
}

interface PrecomputedCache {
  raw: string
  gzip: Buffer
  etag: string
  mtime: number
  lastCheckedAt: number
}

const STAT_CHECK_INTERVAL_MS = 15_000
const COMMODITY_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'customs_commodity_snapshot.json',
)
const FULL_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'customs_trade_snapshot.json',
)

let cachedCommodity: PrecomputedCache | null = null
let cachedFull: PrecomputedCache | null = null

function getPrecomputedPayload(type: 'commodity' | 'full' = 'commodity'): PrecomputedCache {
  const now = Date.now()
  const cacheRef = type === 'full' ? cachedFull : cachedCommodity

  if (cacheRef && now - cacheRef.lastCheckedAt < STAT_CHECK_INTERVAL_MS) {
    return cacheRef
  }

  let filePath = type === 'full' ? FULL_PATH : COMMODITY_PATH

  // Fallback nếu file commodity chưa được build thì dùng file trade snapshot
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    filePath = FULL_PATH
  }

  const stats = fs.statSync(/*turbopackIgnore: true*/ filePath)

  if (!cacheRef || stats.mtimeMs > cacheRef.mtime) {
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf-8')
    const gzip = zlib.gzipSync(Buffer.from(raw), { level: 6 })
    const etag = `W/"${stats.size}-${Math.round(stats.mtimeMs)}"`
    const item: PrecomputedCache = {
      raw,
      gzip,
      etag,
      mtime: stats.mtimeMs,
      lastCheckedAt: now,
    }
    if (type === 'full') {
      cachedFull = item
    } else {
      cachedCommodity = item
    }
    return item
  }

  cacheRef.lastCheckedAt = now
  return cacheRef
}

/**
 * API phục vụ snapshot thống kê XNK (xuất từ scripts/customs_etl).
 * - Yêu cầu đăng nhập thành viên miễn phí (đồng bộ AuthGate trên /xuat-nhap-khau).
 * - Mặc định: Phục vụ customs_commodity_snapshot.json (đã nén gzip sẵn trong RAM, 0ms hit).
 * - Tham số full=1: Phục vụ customs_trade_snapshot.json (bổ sung Tỉnh/Thành, Vận tải).
 * - Tích hợp HTTP ETag (304 Not Modified) và private browser cache 30 phút.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const limiter = checkInMemoryRateLimit(`rl:trade:${ip}`, {
    windowMs: 60_000,
    max: 100,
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
      { error: 'Vui lòng đăng nhập tài khoản để xem dữ liệu thống kê xuất nhập khẩu.' },
      {
        status: 401,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  }

  if (req.nextUrl.searchParams.get('include_matrix') === '1') {
    return NextResponse.json(
      { error: 'Tham số include_matrix không còn được hỗ trợ qua API snapshot.' },
      {
        status: 400,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  }

  const isFull = req.nextUrl.searchParams.get('full') === '1'
  const cacheControlHeader = 'private, max-age=1800, stale-while-revalidate=86400'
  const varyHeader = 'Cookie, Authorization, Accept-Encoding'

  try {
    const { raw, gzip, etag } = getPrecomputedPayload(isFull ? 'full' : 'commodity')

    const ifNoneMatch = req.headers.get('if-none-match')
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': cacheControlHeader,
          Vary: varyHeader,
          'X-Robots-Tag': 'noindex',
        },
      })
    }

    const acceptsGzip = req.headers.get('accept-encoding')?.includes('gzip')
    if (acceptsGzip) {
      return new NextResponse(gzip as unknown as BodyInit, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Encoding': 'gzip',
          ETag: etag,
          'Cache-Control': cacheControlHeader,
          Vary: varyHeader,
          'X-Robots-Tag': 'noindex',
        },
      })
    }

    return new NextResponse(raw, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ETag: etag,
        'Cache-Control': cacheControlHeader,
        Vary: varyHeader,
        'X-Robots-Tag': 'noindex',
      },
    })
  } catch (err) {
    console.error('[api/customs-trade] Failed to load snapshot:', err)
    return NextResponse.json(
      { error: 'Không thể tải dữ liệu thống kê xuất nhập khẩu.' },
      {
        status: 500,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  }
}
