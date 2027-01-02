import { NextRequest, NextResponse } from 'next/server'
import { getBctnReportAsync, getAvailableBctnTickers } from '@/lib/bctn-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkWebDocumentQuota, sanitizeBctnPreview, stripBctnRawMarkdown } from '@/lib/content-guard'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:stock-bctn:${ip}`, {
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

  try {
    const authUser = await getAuthenticatedUser(request)
    const { searchParams } = new URL(request.url)
    const yearParam = searchParams.get('year')
    const parsedYear = yearParam ? Number.parseInt(yearParam, 10) : NaN
    const year =
      Number.isFinite(parsedYear) && parsedYear >= 2018 && parsedYear <= 2035 ? parsedYear : undefined

    const bctnData = await getBctnReportAsync(ticker, year)

    // Không trừ oan hạn mức tài liệu (quota) và không khóa preview nếu mã chưa có Báo Cáo Thường Niên
    if (!bctnData || !bctnData.hasReport) {
      const availableTickers = getAvailableBctnTickers()
      return NextResponse.json(
        {
          bctnData: null,
          availableTickers,
          isLockedPreview: false,
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
      )
    }

    if (!authUser) {
      return NextResponse.json(
        {
          bctnData: sanitizeBctnPreview(bctnData),
          availableTickers: [],
          isLockedPreview: true,
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization', 'X-Robots-Tag': 'noindex' } }
      )
    }

    const quota = await checkWebDocumentQuota(
      authUser,
      ticker,
      'BCTN',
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

    const availableTickers = getAvailableBctnTickers()
    return NextResponse.json(
      { bctnData: stripBctnRawMarkdown(bctnData), availableTickers },
      { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
    )
  } catch (err) {
    console.error(`[BctnAPI] Lỗi lấy Báo Cáo Thường Niên cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
