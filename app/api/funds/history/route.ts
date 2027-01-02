import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

type RangeKey = '6M' | '1Y' | '3Y' | '5Y' | 'ALL'

interface NavPoint {
  date: string // YYYY-MM-DD
  value: number
}

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const CACHE_TTL_MS = 15 * 60 * 1000
const MAX_CACHE_SIZE = 200
const navCache = new Map<string, CacheEntry<NavPoint[]>>()
const vnIndexCache = new Map<string, CacheEntry<NavPoint[]>>()

const VALID_RANGES = new Set<RangeKey>(['6M', '1Y', '3Y', '5Y', 'ALL'])

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    map.delete(key)
    return null
  }
  return entry.value
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, value: T) {
  if (map.size >= MAX_CACHE_SIZE) {
    const oldestKey = map.keys().next().value
    if (oldestKey) map.delete(oldestKey)
  }
  map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS })
}

function computeDateWindow(range: RangeKey): { fromIso: string; fromCompact: string; toCompact: string; fromUnix: number; toUnix: number } {
  const now = new Date()
  const toUnix = Math.floor(now.getTime() / 1000)
  const from = new Date(now)
  if (range === '6M') from.setMonth(from.getMonth() - 6)
  else if (range === '1Y') from.setFullYear(from.getFullYear() - 1)
  else if (range === '3Y') from.setFullYear(from.getFullYear() - 3)
  else if (range === '5Y') from.setFullYear(from.getFullYear() - 5)
  else from.setFullYear(from.getFullYear() - 15)

  const fmtCompact = (d: Date) => {
    const y = d.getUTCFullYear()
    const m = String(d.getUTCMonth() + 1).padStart(2, '0')
    const day = String(d.getUTCDate()).padStart(2, '0')
    return `${y}${m}${day}`
  }
  const fromIso = from.toISOString().slice(0, 10)
  return {
    fromIso,
    fromCompact: fmtCompact(from),
    toCompact: fmtCompact(now),
    fromUnix: Math.floor(from.getTime() / 1000),
    toUnix,
  }
}

async function fetchFundNavHistory(productId: number, range: RangeKey): Promise<NavPoint[]> {
  const cacheKey = `${productId}:${range}`
  const cached = getCached(navCache, cacheKey)
  if (cached) return cached

  const { fromCompact, toCompact } = computeDateWindow(range)
  const res = await fetch('https://api.fmarket.vn/res/product/get-nav-history', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    body: JSON.stringify({
      isAllData: range === 'ALL' ? 1 : 0,
      productId,
      fromDate: fromCompact,
      toDate: toCompact,
    }),
    signal: AbortSignal.timeout(12_000),
  })

  if (!res.ok) {
    throw new Error(`Fmarket NAV history HTTP ${res.status}`)
  }

  const json = await res.json()
  const rows = Array.isArray(json?.data) ? json.data : []

  const dedup = new Map<string, number>()
  for (const row of rows) {
    const date = typeof row?.navDate === 'string' ? row.navDate.slice(0, 10) : ''
    const nav = Number(row?.nav)
    if (date && Number.isFinite(nav) && nav > 0) {
      dedup.set(date, nav)
    }
  }

  const series: NavPoint[] = Array.from(dedup.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }))

  setCached(navCache, cacheKey, series)
  return series
}

async function fetchVnIndexHistory(range: RangeKey): Promise<NavPoint[]> {
  const cached = getCached(vnIndexCache, range)
  if (cached) return cached

  try {
    const { fromUnix, toUnix } = computeDateWindow(range)
    const url = `https://services.entrade.com.vn/chart-api/v2/ohlcs/index?from=${fromUnix}&to=${toUnix}&symbol=VNINDEX&resolution=1D`
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) return []

    const json = await res.json()
    const tsList: number[] = Array.isArray(json?.t) ? json.t : []
    const closes: number[] = Array.isArray(json?.c) ? json.c : []
    const len = Math.min(tsList.length, closes.length)

    const dedup = new Map<string, number>()
    for (let i = 0; i < len; i++) {
      const t = tsList[i]
      const c = closes[i]
      if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue
      // Convert UTC epoch to Asia/Ho_Chi_Minh YYYY-MM-DD
      const d = new Date((t + 7 * 3600) * 1000)
      const date = d.toISOString().slice(0, 10)
      dedup.set(date, c)
    }

    const series: NavPoint[] = Array.from(dedup.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, value]) => ({ date, value }))

    setCached(vnIndexCache, range, series)
    return series
  } catch {
    return []
  }
}

function calcMaxDrawdown(values: number[]): number | null {
  if (values.length < 2) return null
  let peak = values[0]
  let maxDd = 0
  for (const v of values) {
    if (v > peak) peak = v
    if (peak > 0) {
      const dd = ((v - peak) / peak) * 100
      if (dd < maxDd) maxDd = dd
    }
  }
  return Number(maxDd.toFixed(2))
}

function lookupAtOrBefore(series: NavPoint[], date: string): number | null {
  if (series.length === 0) return null
  let lo = 0
  let hi = series.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (series[mid].date <= date) {
      ans = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return ans >= 0 ? series[ans].value : null
}

function downsample<T>(arr: T[], maxPoints: number): T[] {
  if (arr.length <= maxPoints) return arr
  const step = (arr.length - 1) / (maxPoints - 1)
  const out: T[] = []
  for (let i = 0; i < maxPoints - 1; i++) {
    out.push(arr[Math.round(i * step)])
  }
  out.push(arr[arr.length - 1])
  return out
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:funds-hist:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const { user } = await getRequestSupabaseUser(request)
  if (!user) {
    return NextResponse.json(
      { success: false, error: 'Vui lòng đăng nhập tài khoản để xem biểu đồ lịch sử NAV.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const { searchParams } = new URL(request.url)
  const rawIds = (searchParams.get('ids') || '').trim()
  const rawRange = (searchParams.get('range') || '1Y').toUpperCase() as RangeKey
  const range: RangeKey = VALID_RANGES.has(rawRange) ? rawRange : '1Y'
  const includeRaw = searchParams.get('raw') === '1'

  const ids = rawIds
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0 && n < 1_000_000)
    .slice(0, 2)

  if (ids.length === 0) {
    return NextResponse.json(
      { success: false, error: 'Thiếu tham số mã quỹ (ids) hợp lệ.' },
      { status: 400 },
    )
  }

  try {
    const [f1Series, f2Series, vnSeries] = await Promise.all([
      fetchFundNavHistory(ids[0], range),
      ids[1] && ids[1] !== ids[0] ? fetchFundNavHistory(ids[1], range) : Promise.resolve([]),
      fetchVnIndexHistory(range),
    ])

    if (f1Series.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          range,
          points: [],
          summary: null,
          rawNavs: [],
        },
      })
    }

    const hasF2 = f2Series.length > 0
    const startDate = hasF2
      ? f1Series[0].date > f2Series[0].date
        ? f1Series[0].date
        : f2Series[0].date
      : f1Series[0].date

    const dateSet = new Set<string>()
    for (const p of f1Series) {
      if (p.date >= startDate) dateSet.add(p.date)
    }
    if (hasF2) {
      for (const p of f2Series) {
        if (p.date >= startDate) dateSet.add(p.date)
      }
    }
    const dates = Array.from(dateSet).sort()

    const baseF1 = lookupAtOrBefore(f1Series, dates[0])
    const baseF2 = hasF2 ? lookupAtOrBefore(f2Series, dates[0]) : null
    const baseVn = lookupAtOrBefore(vnSeries, dates[0]) ?? (vnSeries.find((p) => p.date >= dates[0])?.value ?? null)

    const f1ValsForDd: number[] = []
    const f2ValsForDd: number[] = []
    const vnValsForDd: number[] = []

    const fullPoints = dates.map((date) => {
      const v1 = lookupAtOrBefore(f1Series, date)
      const v2 = hasF2 ? lookupAtOrBefore(f2Series, date) : null
      const vVn = lookupAtOrBefore(vnSeries, date)

      if (v1 != null) f1ValsForDd.push(v1)
      if (v2 != null) f2ValsForDd.push(v2)
      if (vVn != null) vnValsForDd.push(vVn)

      return {
        date,
        f1: v1 != null && baseF1 ? Number((((v1 - baseF1) / baseF1) * 100).toFixed(2)) : null,
        f1Nav: v1,
        ...(hasF2
          ? {
              f2: v2 != null && baseF2 ? Number((((v2 - baseF2) / baseF2) * 100).toFixed(2)) : null,
              f2Nav: v2,
            }
          : {}),
        vnindex:
          vVn != null && baseVn ? Number((((vVn - baseVn) / baseVn) * 100).toFixed(2)) : null,
      }
    })

    const lastPt = fullPoints[fullPoints.length - 1]
    const f1Return = lastPt?.f1 ?? null
    const f2Return = hasF2 ? ((lastPt as { f2?: number | null })?.f2 ?? null) : null
    const vnindexReturn = lastPt?.vnindex ?? null

    const summary = {
      startDate: dates[0],
      endDate: dates[dates.length - 1],
      f1Return,
      f2Return,
      vnindexReturn,
      f1Alpha:
        f1Return != null && vnindexReturn != null
          ? Number((f1Return - vnindexReturn).toFixed(2))
          : null,
      f2Alpha:
        f2Return != null && vnindexReturn != null
          ? Number((f2Return - vnindexReturn).toFixed(2))
          : null,
      f1MaxDrawdown: calcMaxDrawdown(f1ValsForDd),
      f2MaxDrawdown: hasF2 ? calcMaxDrawdown(f2ValsForDd) : null,
      vnindexMaxDrawdown: calcMaxDrawdown(vnValsForDd),
    }

    const sampledPoints = downsample(fullPoints, 160)

    return NextResponse.json(
      {
        success: true,
        data: {
          range,
          points: sampledPoints,
          summary,
          ...(includeRaw
            ? {
                rawNavs: f1Series.map((p) => ({ date: p.date, nav: p.value })),
              }
            : {}),
        },
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=300, stale-while-revalidate=900',
          Vary: 'Cookie, Authorization',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  } catch (error) {
    console.error('[API /api/funds/history] Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Không thể tải dữ liệu lịch sử NAV từ Fmarket. Vui lòng thử lại.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }
}
