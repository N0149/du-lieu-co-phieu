import { NextRequest, NextResponse } from 'next/server'
import {
  getNghienCuuAiReportBySlugAsync,
  getNghienCuuAiReportsForTicker,
} from '@/lib/nghien-cuu-ai-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { checkWebDocumentQuota, sanitizeNghienCuuAiPreview, stripNghienCuuAiMarkdown } from '@/lib/content-guard'
import { getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params
    if (!slug) {
      return NextResponse.json({ error: 'Thiếu slug báo cáo' }, { status: 400 })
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
        { status: 404 }
      )
    }

    // Bảo vệ tầng Server: chỉ trả toàn văn Nghiên cứu AI cho Hội viên VIP
    const authUser = await getAuthenticatedUser(request)
    const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)

    if (!authUser || !isVip) {
      return NextResponse.json(sanitizeNghienCuuAiPreview(report), {
        headers: { 'Cache-Control': 'private, no-store' },
      })
    }

    // Chống cào hàng loạt theo tài khoản
    const quota = await checkWebDocumentQuota(
      authUser,
      report.ticker || slug,
      'AI_RESEARCH',
      getClientIp(request.headers)
    )
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: 'DAILY_DOC_LIMIT_EXCEEDED',
          message: `Bạn đã đạt giới hạn đọc ${quota.maxTickers} báo cáo khác nhau trong 24 giờ để bảo vệ bản quyền dữ liệu.`,
        },
        { status: 429, headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    return NextResponse.json(stripNghienCuuAiMarkdown(report), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[API nghien-cuu-ai] Lỗi đọc báo cáo:', error)
    return NextResponse.json(
      { error: 'Lỗi server khi tải báo cáo nghiên cứu AI' },
      { status: 500 }
    )
  }
}
