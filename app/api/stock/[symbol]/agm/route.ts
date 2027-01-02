import { NextRequest, NextResponse } from 'next/server'
import { getAgmReportAsync, getAvailableAgmTickers } from '@/lib/agm-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { checkWebDocumentQuota, sanitizeAgmPreview, stripAgmRawMarkdown } from '@/lib/content-guard'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:stock-agm:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'private, no-store' } }
    )
  }

  const { symbol } = await context.params
  const ticker = symbol?.toUpperCase().trim()

  if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
    return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
  }

  const rawYear = request.nextUrl.searchParams.get('year')
  const parsedYear = rawYear ? Number.parseInt(rawYear, 10) : 2026
  const targetYear =
    Number.isFinite(parsedYear) && parsedYear >= 2020 && parsedYear <= 2035 ? parsedYear : 2026

  try {
    const authUser = await getAuthenticatedUser(request)
    const agmData = await getAgmReportAsync(ticker, targetYear)

    // Không trừ hạn mức tài liệu (quota) và không khóa preview nếu mã chưa có báo cáo ĐHĐCĐ
    if (!agmData || !agmData.hasReport) {
      const availableTickers = getAvailableAgmTickers(targetYear)
      return NextResponse.json(
        {
          agmData: null,
          availableTickers,
          isLockedPreview: false,
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
      )
    }

    if (!authUser) {
      return NextResponse.json(
        {
          agmData: sanitizeAgmPreview(agmData),
          availableTickers: [],
          isLockedPreview: true,
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization', 'X-Robots-Tag': 'noindex' } }
      )
    }

    const quota = await checkWebDocumentQuota(
      authUser,
      ticker,
      'AGM',
      ip
    )
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: 'DAILY_DOC_LIMIT_EXCEEDED',
          message: `Tài khoản đã đạt giới hạn tra cứu ${quota.maxTickers} mã cổ phiếu khác nhau trong 24 giờ.`,
        },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)
    const availableTickers = getAvailableAgmTickers(targetYear)
    return NextResponse.json(
      { agmData: stripAgmRawMarkdown(agmData, isVip), availableTickers },
      { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
    )
  } catch (err) {
    console.error(`[AgmAPI] Lỗi lấy ĐHĐCĐ cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
