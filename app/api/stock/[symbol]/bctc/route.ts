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
    const notesOnly = searchParams.get('notesOnly') === '1'
    const includeNotes = notesOnly || searchParams.get('includeNotes') === '1'

    // Mặc định bỏ qua extractNotesFromRaw (includeNotes=false) để tăng tốc ~2.5-3x cho tab BCTC;
    // Chỉ bật includeNotes=true khi người dùng chủ động bấm nút "Thuyết minh (TM)" trên bảng VAS
    const [bctcDataHopNhat, bctcDataCongTyMe] = await Promise.all([
      getBctcReportAsync(ticker, 'HopNhat', period, true, { includeNotes }),
      getBctcReportAsync(ticker, 'CongTyMe', period, true, { includeNotes }),
    ])

    const hasAnyReport = Boolean(bctcDataHopNhat?.hasReport || bctcDataCongTyMe?.hasReport)

    // Không trừ oan hạn mức tài liệu (quota) và không khóa preview nếu kỳ/mã này chưa có BCTC số hóa
    if (!hasAnyReport) {
      if (notesOnly) {
        return NextResponse.json(
          { bctcDataHopNhat: null, bctcDataCongTyMe: null },
          { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
        )
      }
      const availablePeriods = getAvailableBctcPeriods(ticker)
      const websiteMeta = getCompanyWebsiteMeta(ticker)
      const bctcDocuments = getCompanyBctcDocuments(ticker, websiteMeta?.website)
      const availableTickers = getAvailableBctcTickers()
      return NextResponse.json(
        {
          bctcDataHopNhat: null,
          bctcDataCongTyMe: null,
          availableTickers,
          availablePeriods,
          bctcDocuments,
          isLockedPreview: false,
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
      )
    }

    // Bảo vệ tầng Server: khách chưa đăng nhập chỉ nhận mục lục & xem trước rút gọn, không trả toàn văn & danh sách toàn bộ mã
    if (!authUser) {
      if (notesOnly) {
        return NextResponse.json(
          { error: 'AUTH_REQUIRED', isLockedPreview: true },
          { status: 401, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
        )
      }
      const availablePeriods = getAvailableBctcPeriods(ticker)
      const websiteMeta = getCompanyWebsiteMeta(ticker)
      const bctcDocuments = getCompanyBctcDocuments(ticker, websiteMeta?.website)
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

    if (notesOnly) {
      return NextResponse.json(
        {
          bctcDataHopNhat: stripBctcRawMarkdown(bctcDataHopNhat, { notesOnly: true }),
          bctcDataCongTyMe: stripBctcRawMarkdown(bctcDataCongTyMe, { notesOnly: true }),
        },
        { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
      )
    }

    const availablePeriods = getAvailableBctcPeriods(ticker)
    const websiteMeta = getCompanyWebsiteMeta(ticker)
    const bctcDocuments = getCompanyBctcDocuments(ticker, websiteMeta?.website)
    const availableTickers = getAvailableBctcTickers()
    return NextResponse.json(
      {
        bctcDataHopNhat: stripBctcRawMarkdown(bctcDataHopNhat, { preserveNotes: includeNotes }),
        bctcDataCongTyMe: stripBctcRawMarkdown(bctcDataCongTyMe, { preserveNotes: includeNotes }),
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
