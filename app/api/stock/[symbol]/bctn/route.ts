import { NextRequest, NextResponse } from 'next/server'
import { getBctnReportAsync, getAvailableBctnTickers } from '@/lib/bctn-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkWebDocumentQuota, sanitizeBctnPreview, stripBctnRawMarkdown } from '@/lib/content-guard'
import { getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await context.params
  const ticker = symbol?.toUpperCase().trim()

  if (!ticker) {
    return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
  }

  try {
    const authUser = await getAuthenticatedUser(request)
    const { searchParams } = new URL(request.url)
    const yearParam = searchParams.get('year')
    const year = yearParam ? parseInt(yearParam, 10) : undefined

    const bctnData = await getBctnReportAsync(ticker, year)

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
      getClientIp(request.headers)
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
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    console.error(`[BctnAPI] Lỗi lấy Báo Cáo Thường Niên cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
