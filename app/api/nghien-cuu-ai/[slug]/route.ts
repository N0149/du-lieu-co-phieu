import { NextRequest, NextResponse } from 'next/server'
import {
  getNghienCuuAiReportBySlugAsync,
  getNghienCuuAiReportsForTicker,
} from '@/lib/nghien-cuu-ai-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import {
  checkWebDocumentQuota,
  sanitizeNghienCuuAiPreview,
  stripNghienCuuAiMarkdown,
} from '@/lib/content-guard'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:nghien-cuu-ai-detail:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', ...PRIVATE_NO_STORE_HEADERS } }
    )
  }

  try {
    const { slug } = await params
    if (!slug) {
      return NextResponse.json(
        { error: 'Thiếu slug báo cáo' },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      )
    }

    // Hỗ trợ tra cứu theo slug hoặc mã cổ phiếu
    let report = await getNghienCuuAiReportBySlugAsync(slug)
    if (!report && slug.length <= 5) {
      const tickerReports = getNghienCuuAiReportsForTicker(slug)
      if (tickerReports.length > 0) {
        report = await getNghienCuuAiReportBySlugAsync(tickerReports[0].slug)
      }
    }

    if (!report) {
      return NextResponse.json(
        { error: `Không tìm thấy báo cáo nghiên cứu AI cho "${slug}"` },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      )
    }

    // Bài chuyên đề phương pháp luận (MACRO) không chứa điểm cổ phiếu VIP -> mở đọc công khai để khách hiểu quy trình V1
    const isMacroMethodology = (report.ticker || '').toUpperCase().trim() === 'MACRO'
    if (isMacroMethodology) {
      return NextResponse.json(stripNghienCuuAiMarkdown(report), {
        headers: PRIVATE_NO_STORE_HEADERS,
      })
    }

    // Bảo vệ tầng Server: chỉ trả toàn văn & điểm định giá Nghiên cứu AI cho Hội viên VIP
    const authUser = await getAuthenticatedUser(request)
    const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)

    if (!authUser || !isVip) {
      return NextResponse.json(sanitizeNghienCuuAiPreview(report), {
        headers: PRIVATE_NO_STORE_HEADERS,
      })
    }

    // Chống cào hàng loạt theo tài khoản
    const quota = await checkWebDocumentQuota(
      authUser,
      report.ticker || slug,
      'AI_RESEARCH',
      ip
    )
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: 'DAILY_DOC_LIMIT_EXCEEDED',
          message: `Bạn đã đạt giới hạn đọc ${quota.maxTickers} báo cáo khác nhau trong 24 giờ để bảo vệ bản quyền dữ liệu.`,
        },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS }
      )
    }

    return NextResponse.json(stripNghienCuuAiMarkdown(report), {
      headers: PRIVATE_NO_STORE_HEADERS,
    })
  } catch (error) {
    console.error('[API nghien-cuu-ai] Lỗi đọc báo cáo:', error)
    return NextResponse.json(
      { error: 'Lỗi server khi tải báo cáo nghiên cứu AI' },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    )
  }
}
