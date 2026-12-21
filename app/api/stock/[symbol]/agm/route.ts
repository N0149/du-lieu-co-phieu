import { NextRequest, NextResponse } from 'next/server'
import { getAgmReportAsync, getAvailableAgmTickers } from '@/lib/agm-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkWebDocumentQuota, sanitizeAgmPreview, stripAgmRawMarkdown } from '@/lib/content-guard'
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
    const agmData = await getAgmReportAsync(ticker, 2026)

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

    const availableTickers = getAvailableAgmTickers(2026)
    return NextResponse.json(
      { agmData: stripAgmRawMarkdown(agmData), availableTickers },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    console.error(`[AgmAPI] Lỗi lấy ĐHĐCĐ cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
