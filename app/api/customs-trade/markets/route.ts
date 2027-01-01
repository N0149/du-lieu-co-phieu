import { NextRequest, NextResponse } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

interface RawCountryEntry {
  c: string
  iso?: string
  v: number
  acc?: number
}

interface MarketBreakdownFile {
  generated_at: string
  months: string[]
  commodities: Record<string, Record<string, Record<string, RawCountryEntry[]>>>
}

interface CachedMarkets {
  data: MarketBreakdownFile
  normIndex: Map<string, string>
  mtime: number
  lastCheckedAt: number
}

const STAT_CHECK_INTERVAL_MS = 15_000
const MARKETS_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'customs_market_breakdown.json',
)

let cache: CachedMarkets | null = null

function normalizeVi(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function loadMarketBreakdown(): CachedMarkets | null {
  const now = Date.now()
  if (cache && now - cache.lastCheckedAt < STAT_CHECK_INTERVAL_MS) {
    return cache
  }
  if (!fs.existsSync(/*turbopackIgnore: true*/ MARKETS_PATH)) {
    return null
  }
  const stats = fs.statSync(/*turbopackIgnore: true*/ MARKETS_PATH)
  if (cache && stats.mtimeMs <= cache.mtime) {
    cache.lastCheckedAt = now
    return cache
  }

  const raw = fs.readFileSync(/*turbopackIgnore: true*/ MARKETS_PATH, 'utf-8')
  const data = JSON.parse(raw) as MarketBreakdownFile
  const normIndex = new Map<string, string>()
  for (const name of Object.keys(data.commodities || {})) {
    normIndex.set(normalizeVi(name), name)
  }

  cache = {
    data,
    normIndex,
    mtime: stats.mtimeMs,
    lastCheckedAt: now,
  }
  return cache
}

function calcPct(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (cur == null || prev == null || prev <= 0) return null
  return Number((((cur - prev) / prev) * 100).toFixed(1))
}

function formatMonthLabel(ym: string): { short: string; full: string } {
  const [y, m] = ym.split('-')
  return {
    short: `${m}/${y.slice(2)}`,
    full: `Tháng ${m}/${y}`,
  }
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const limiter = checkInMemoryRateLimit(`rl:trade-markets:${ip}`, {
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
      { error: 'Vui lòng đăng nhập tài khoản để xem phân tích thị trường xuất nhập khẩu.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const loaded = loadMarketBreakdown()
  if (!loaded) {
    return NextResponse.json(
      { error: 'Dữ liệu phân bổ thị trường đang được khởi tạo. Vui lòng thử lại sau.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const commodityQuery = req.nextUrl.searchParams.get('commodity')?.trim()
  if (!commodityQuery) {
    return NextResponse.json(
      {
        generated_at: loaded.data.generated_at,
        months: loaded.data.months,
        commodities: Object.keys(loaded.data.commodities).sort(),
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=600, stale-while-revalidate=3600',
          Vary: 'Cookie, Authorization',
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  }

  // Exact match -> normalized match -> substring match
  let matchedName: string | undefined = loaded.data.commodities[commodityQuery]
    ? commodityQuery
    : undefined
  if (!matchedName) {
    const nq = normalizeVi(commodityQuery)
    matchedName = loaded.normIndex.get(nq)
    if (!matchedName) {
      for (const [nk, orig] of loaded.normIndex.entries()) {
        if (nk.includes(nq) || nq.includes(nk)) {
          matchedName = orig
          break
        }
      }
    }
  }

  if (!matchedName) {
    return NextResponse.json(
      { error: 'Không tìm thấy dữ liệu thị trường cho mặt hàng này.', commodity: commodityQuery },
      { status: 404, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const flowMap = loaded.data.commodities[matchedName] || {}
  const availableTradeTypes = (['EXPORT', 'IMPORT'] as const).filter(
    (t) => flowMap[t] && Object.keys(flowMap[t]).length > 0,
  )

  const requestedFlow = req.nextUrl.searchParams.get('trade_type')?.toUpperCase()
  const tradeType: 'EXPORT' | 'IMPORT' =
    requestedFlow === 'IMPORT' && availableTradeTypes.includes('IMPORT')
      ? 'IMPORT'
      : requestedFlow === 'EXPORT' && availableTradeTypes.includes('EXPORT')
        ? 'EXPORT'
        : availableTradeTypes[0] ?? 'EXPORT'

  const monthSeriesMap = flowMap[tradeType] || {}
  const sortedMonths = Object.keys(monthSeriesMap).sort()
  if (sortedMonths.length === 0) {
    return NextResponse.json(
      { error: 'Mặt hàng chưa có dữ liệu chi tiết theo quốc gia.', commodity: matchedName },
      { status: 404, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    )
  }

  const trendCount = Math.min(24, Math.max(6, Number(req.nextUrl.searchParams.get('months') || 12)))
  const latestMonth = sortedMonths[sortedMonths.length - 1]
  const prevMonth = sortedMonths.length >= 2 ? sortedMonths[sortedMonths.length - 2] : null
  const [ly, lm] = latestMonth.split('-')
  const yoyMonth = `${Number(ly) - 1}-${lm}`

  const latestEntries = monthSeriesMap[latestMonth] || []
  const prevEntries = prevMonth ? monthSeriesMap[prevMonth] || [] : []
  const yoyEntries = monthSeriesMap[yoyMonth] || []

  const prevByCountry = new Map(prevEntries.map((e) => [e.c, e.v]))
  const yoyByCountry = new Map(yoyEntries.map((e) => [e.c, e.v]))

  const totalLatestUsd = latestEntries.reduce((sum, e) => sum + (e.v || 0), 0)
  const totalPrevMonthUsd = prevEntries.reduce((sum, e) => sum + (e.v || 0), 0)
  const totalYoyUsd = yoyEntries.reduce((sum, e) => sum + (e.v || 0), 0)
  const totalYtdUsd = latestEntries.reduce((sum, e) => sum + (e.acc || 0), 0)

  const topMarkets = latestEntries.slice(0, 15).map((e) => {
    const prevVal = prevByCountry.get(e.c)
    const yoyVal = yoyByCountry.get(e.c)
    return {
      country: e.c,
      isoCode: e.iso ?? null,
      latestUsd: e.v,
      sharePct: totalLatestUsd > 0 ? Number(((e.v / totalLatestUsd) * 100).toFixed(1)) : 0,
      momPct: calcPct(e.v, prevVal),
      yoyPct: calcPct(e.v, yoyVal),
      ytdUsd: e.acc ?? null,
      ytdSharePct:
        e.acc != null && totalYtdUsd > 0 ? Number(((e.acc / totalYtdUsd) * 100).toFixed(1)) : null,
    }
  })

  const top5Names = topMarkets.slice(0, 5).map((m) => m.country)
  const trendMonths = sortedMonths.slice(-trendCount)
  const trendSeries = trendMonths.map((ym) => {
    const { short, full } = formatMonthLabel(ym)
    const entries = monthSeriesMap[ym] || []
    const byCountry = new Map(entries.map((e) => [e.c, e.v]))
    const pt: Record<string, string | number | null> = {
      month: ym,
      label: short,
      fullLabel: full,
    }
    for (const cName of top5Names) {
      const v = byCountry.get(cName)
      pt[cName] = v != null ? Number((v / 1e6).toFixed(2)) : null
    }
    return pt
  })

  return NextResponse.json(
    {
      commodity: matchedName,
      tradeType,
      availableTradeTypes,
      latestMonth,
      latestLabel: formatMonthLabel(latestMonth).full,
      totalLatestUsd,
      totalMomPct: calcPct(totalLatestUsd, totalPrevMonthUsd),
      totalYoyPct: calcPct(totalLatestUsd, totalYoyUsd),
      totalYtdUsd,
      top5SharePct: Number(
        topMarkets
          .slice(0, 5)
          .reduce((acc, m) => acc + m.sharePct, 0)
          .toFixed(1),
      ),
      topMarkets,
      top5Names,
      trendSeries,
    },
    {
      headers: {
        'Cache-Control': 'private, max-age=600, stale-while-revalidate=3600',
        Vary: 'Cookie, Authorization',
        'X-Robots-Tag': 'noindex',
      },
    },
  )
}
