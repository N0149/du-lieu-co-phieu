import { NextRequest, NextResponse } from 'next/server'
import {
  getAllNghienCuuAiReportsLive,
  getNghienCuuAiKpisFromReports,
  sanitizeNghienCuuAiReportForPublic,
  sanitizeNghienCuuAiKpisForPublic,
} from '@/lib/nghien-cuu-ai-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isAdminEmail, isVipUser } from '@/lib/admin-auth'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

function parseDateMs(s: string | null | undefined): number {
  if (!s) return 0
  if (s.includes('/')) {
    const [d, m, y] = s.split('/')
    const t = Date.UTC(Number(y), Number(m) - 1, Number(d))
    return isNaN(t) ? 0 : t
  }
  const t = Date.parse(s)
  return isNaN(t) ? 0 : t
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:nghien-cuu-ai-list:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const ticker = searchParams.get('ticker')
    const minScoreStr = searchParams.get('minScore')
    const query = searchParams.get('q')
    const primaryOnly = searchParams.get('primaryOnly') === '1'
    const wantsHistory = searchParams.get('includeHistory') !== '0'
    const wantsRefresh = searchParams.get('refresh') === '1'
    const daysParam = parseInt(searchParams.get('days') || '95', 10)
    const historyDays = isNaN(daysParam) ? 95 : Math.max(14, Math.min(365, daysParam))

    // Kiểm tra quyền VIP & Admin ở tầng server
    const authUser = await getAuthenticatedUser(request)
    const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)
    const isAdmin = isAdminEmail(authUser?.email)

    // Chỉ cho phép Admin hoặc CRON_SECRET ép làm mới live từ 24hMoney/Entrade (chống DDoS 240+ request)
    const cronSecret = process.env.CRON_SECRET
    const authHeader = request.headers.get('authorization') || ''
    const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`)
    const forceRefresh = wantsRefresh && (isAdmin || isCron)

    // Non-VIP không cần nạp lịch sử 60 phiên (giảm tải CPU/mạng VPS)
    const includeHistory = isVip ? wantsHistory : false

    const live = await getAllNghienCuuAiReportsLive({
      includeHistory,
      historyDays,
      forceRefresh,
    })

    const rawKpis = getNghienCuuAiKpisFromReports(live.reports, {
      latestTradingDate: live.latestTradingDate,
      fetchedAt: live.fetchedAt,
    })

    let reports = live.reports

    if (primaryOnly) {
      reports = reports.filter((r) => r.isPrimaryForTicker)
    }

    if (ticker) {
      const tNorm = ticker.toUpperCase().trim()
      reports = reports.filter((r) => (r.ticker || '').toUpperCase() === tNorm)
    }

    // Chỉ cho phép lọc theo điểm (minScore) khi là VIP để tránh brute-force dò điểm
    if (isVip && minScoreStr) {
      const minScore = parseFloat(minScoreStr)
      if (!isNaN(minScore)) {
        reports = reports.filter(
          (r) => (r.currentScore ?? r.score) != null && (r.currentScore ?? r.score)! >= minScore
        )
      }
    }

    // Làm sạch dữ liệu VIP trước khi tìm kiếm/trả về cho tài khoản chưa nâng VIP
    if (!isVip) {
      reports = reports
        .map((r) => sanitizeNghienCuuAiReportForPublic(r))
        .sort((a, b) => parseDateMs(b.date) - parseDateMs(a.date))
    }

    if (query) {
      const qLower = query.toLowerCase().trim()
      reports = reports.filter(
        (r) =>
          (r.ticker && r.ticker.toLowerCase().includes(qLower)) ||
          r.title.toLowerCase().includes(qLower) ||
          r.summary.toLowerCase().includes(qLower)
      )
    }

    const kpis = isVip ? rawKpis : sanitizeNghienCuuAiKpisForPublic(rawKpis)

    return NextResponse.json(
      {
        reports,
        kpis,
        total: reports.length,
        latestTradingDate: live.latestTradingDate,
        fetchedAt: live.fetchedAt,
        isVipPayload: isVip,
        forcedRefreshApplied: forceRefresh,
      },
      {
        headers: {
          'Cache-Control': forceRefresh
            ? 'private, no-store'
            : 'private, max-age=60, stale-while-revalidate=300',
          Vary: 'Cookie, Authorization',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (error) {
    console.error('[API nghien-cuu-ai] Lỗi danh sách báo cáo:', error)
    return NextResponse.json(
      { error: 'Lỗi server khi lấy danh sách nghiên cứu AI' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
