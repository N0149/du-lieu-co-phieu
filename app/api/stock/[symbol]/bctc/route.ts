import { NextRequest, NextResponse } from 'next/server'
import { getBctcReportAsync, getAvailableBctcTickers, getAvailableBctcPeriods } from '@/lib/bctc-service'
import { getCompanyBctcDocuments } from '@/lib/bctc-document-service'
import { getCompanyWebsiteMeta } from '@/lib/company-website-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkWebDocumentQuota, sanitizeBctcPreview, stripBctcRawMarkdown } from '@/lib/content-guard'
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
    const period = searchParams.get('period') || undefined

    const [bctcDataHopNhat, bctcDataCongTyMe] = await Promise.all([
      getBctcReportAsync(ticker, 'HopNhat', period, true),
      getBctcReportAsync(ticker, 'CongTyMe', period, true),
    ])
    const availablePeriods = getAvailableBctcPeriods(ticker)
    const websiteMeta = getCompanyWebsiteMeta(ticker)
    const bctcDocuments = getCompanyBctcDocuments(ticker, websiteMeta?.website)

    // Bảo vệ tầng Server: khách chưa đăng nhập chỉ nhận mục lục & xem trước rút gọn, không trả toàn văn & danh sách toàn bộ mã
    if (!authUser) {
      return NextResponse.json(
        {
          bctcDataHopNhat: sanitizeBctcPreview(bctcDataHopNhat),
          bctcDataCongTyMe: sanitizeBctcPreview(bctcDataCongTyMe),
          availableTickers: [],
          availablePeriods,
          bctcDocuments,
          isLockedPreview: true,
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization', 'X-Robots-Tag': 'noindex' } }
      )
    }

    const quota = await checkWebDocumentQuota(
      authUser,
      ticker,
      'BCTC',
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

    const availableTickers = getAvailableBctcTickers()
    return NextResponse.json(
      {
        bctcDataHopNhat: stripBctcRawMarkdown(bctcDataHopNhat),
        bctcDataCongTyMe: stripBctcRawMarkdown(bctcDataCongTyMe),
        availableTickers,
        availablePeriods,
        bctcDocuments,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    console.error(`[BctcAPI] Lỗi lấy Thuyết minh BCTC cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
