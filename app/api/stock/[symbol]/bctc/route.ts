import { NextRequest, NextResponse } from 'next/server'
import { getBctcReportAsync, getAvailableBctcTickers, getAvailableBctcPeriods } from '@/lib/bctc-service'
import { getCompanyBctcDocuments } from '@/lib/bctc-document-service'
import { getCompanyWebsiteMeta } from '@/lib/company-website-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkWebDocumentQuota, sanitizeBctcPreview, stripBctcRawMarkdown } from '@/lib/content-guard'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:stock-bctc:${ip}`, {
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
    const rawPeriod = searchParams.get('period')?.trim() || undefined
    const ALLOWED_PERIODS = new Set([
      'Quy_4_2026',
      'Quy_3_2026',
      'Ban_Nien_2026',
      'BCTC_2025',
      '2025',
      'Quy_1_2027',
      'Quy_2_2027',
      'Ban_Nien_2027',
      'Quy_3_2027',
      'Quy_4_2027',
      'BCTC_2026',
    ])
    if (rawPeriod && !ALLOWED_PERIODS.has(rawPeriod)) {
      return NextResponse.json({ error: 'Kỳ báo cáo không hợp lệ' }, { status: 400 })
    }
    const period = rawPeriod

    // Bỏ qua extractNotesFromRaw (includeNotes=false) để tăng tốc ~2.5-3x và cắt ~60% dung lượng JSON không sử dụng ở web
    const [bctcDataHopNhat, bctcDataCongTyMe] = await Promise.all([
      getBctcReportAsync(ticker, 'HopNhat', period, true, { includeNotes: false }),
      getBctcReportAsync(ticker, 'CongTyMe', period, true, { includeNotes: false }),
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

    const availableTickers = getAvailableBctcTickers()
    return NextResponse.json(
      {
        bctcDataHopNhat: stripBctcRawMarkdown(bctcDataHopNhat),
        bctcDataCongTyMe: stripBctcRawMarkdown(bctcDataCongTyMe),
        availableTickers,
        availablePeriods,
        bctcDocuments,
      },
      { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
    )
  } catch (err) {
    console.error(`[BctcAPI] Lỗi lấy Thuyết minh BCTC cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
