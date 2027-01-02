import path from 'node:path'
import { headers } from 'next/headers'
import type { Metadata } from 'next'
import DriveDocViewer from '@/components/DriveDocViewer'
import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { AuthGate } from '@/components/auth/AuthGate'
import { ProtectedReportContent } from '@/components/security/ProtectedReportContent'
import { buildLockedAiPreviewHtml, checkWebDocumentQuota } from '@/lib/content-guard'
import { getClientIp } from '@/lib/security'
import { sanitizeHtml } from '@/lib/sanitize-html'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import {
  getNghienCuuAiReportBySlugAsync,
  getNghienCuuAiReportsForTicker,
  sanitizeReportTitleForPublic,
  sanitizeReportSummaryForPublic,
} from '@/lib/nghien-cuu-ai-service'
import { ArrowLeft, BookOpen, ExternalLink, ShieldAlert, Sparkles } from 'lucide-react'

export const dynamic = 'force-dynamic'

const REPORTS_SNAPSHOT_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'reports-snapshot.json'
)

function getLiveReportsSnapshot(): any[] {
  const data = readLiveJsonFile<any[]>(REPORTS_SNAPSHOT_PATH, [], 30_000)
  return Array.isArray(data) ? data : []
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug: docId } = await params
  const matchedSnapshot = getLiveReportsSnapshot().find(
    (r) => r.driveDocId === docId || r.slug === docId || r.localSlug === docId
  )
  const localSlug = matchedSnapshot?.localSlug || docId
  const localReport = await getNghienCuuAiReportBySlugAsync(localSlug)

  // Không bao giờ đưa số điểm / giá mục tiêu VIP vào meta công khai
  const rawTitle =
    localReport?.displayTitle || matchedSnapshot?.title || 'Báo Cáo Phân Tích Doanh Nghiệp'
  const rawSummary = localReport?.summary || matchedSnapshot?.summary
  const ticker = localReport?.ticker || matchedSnapshot?.ticker || null

  return {
    title: `${sanitizeReportTitleForPublic(rawTitle)} | Dữ Liệu Đầu Tư`,
    description: sanitizeReportSummaryForPublic(rawSummary, ticker),
    alternates: { canonical: `/bao-cao/${docId}` },
  }
}

export default async function ReportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams?: Promise<{ view?: string }>
}) {
  const resolvedParams = await params
  const resolvedSearch = searchParams ? await searchParams : {}
  const docId = resolvedParams.slug
  const forceDriveView = resolvedSearch?.view === 'drive'

  // Kiểm tra quyền truy cập phía Server (nhận biết session đăng nhập tức thì qua RAM cache)
  const authUser = await getAuthenticatedUser()
  const isLoggedIn = Boolean(authUser)
  const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)

  // Tìm xem bài báo cáo này có file Markdown nghiên cứu chuyên sâu AI nội bộ không
  const matchedSnapshot = getLiveReportsSnapshot().find(
    (r) => r.driveDocId === docId || r.slug === docId || r.localSlug === docId
  )
  const localSlug = matchedSnapshot?.localSlug || docId
  let localReport = forceDriveView ? null : await getNghienCuuAiReportBySlugAsync(localSlug)

  // Fallback thông minh: nếu snapshot Drive chưa gắn localSlug nhưng mã CP đã có bài Markdown nghiên cứu AI nội bộ -> ưu tiên mở bản Markdown gốc nhanh & đẹp (vẫn có nút chuyển sang bản Drive gốc)
  if (!localReport && !forceDriveView && matchedSnapshot?.ticker) {
    const tickerAiReports = getNghienCuuAiReportsForTicker(matchedSnapshot.ticker)
    if (tickerAiReports.length > 0) {
      localReport = await getNghienCuuAiReportBySlugAsync(tickerAiReports[0].slug)
    }
  }

  // Chống cào hàng loạt cho tài khoản VIP (đồng bộ giới hạn 80 mã/24h với /nghien-cuu-ai/[slug])
  let quotaBlocked: { maxTickers: number } | null = null
  if (isVip && authUser) {
    const reqHeaders = await headers()
    const quota = await checkWebDocumentQuota(
      authUser,
      localReport?.ticker || matchedSnapshot?.ticker || docId,
      'AI_RESEARCH',
      getClientIp(reqHeaders)
    )
    if (!quota.allowed) {
      quotaBlocked = { maxTickers: quota.maxTickers }
    }
  }

  const displayTitle = localReport
    ? isVip
      ? (localReport.displayTitle || localReport.title).replace(/\.docx$/i, '').trim()
      : sanitizeReportTitleForPublic(localReport.displayTitle || localReport.title)
    : ''
  const displaySummary = localReport
    ? isVip
      ? localReport.summary
      : sanitizeReportSummaryForPublic(localReport.summary, localReport.ticker)
    : ''

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1600px] px-4 py-6 flex-1">
        {/* Nút quay lại */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/bao-cao"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-emerald-400 transition"
          >
            <ArrowLeft className="size-4" />
            <span>Quay lại danh sách báo cáo</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {localReport && matchedSnapshot?.driveDocId && (
              <Link
                href={`/bao-cao/${encodeURIComponent(docId)}?view=drive`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg"
              >
                <ExternalLink className="size-3.5" />
                <span>Xem tài liệu gốc (Drive)</span>
              </Link>
            )}
            {forceDriveView && matchedSnapshot?.ticker && (
              <Link
                href={`/bao-cao/${encodeURIComponent(docId)}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg"
              >
                <BookOpen className="size-3.5" />
                <span>Đọc bản Markdown nội bộ</span>
              </Link>
            )}
            {localReport && (
              <Link
                href={`/nghien-cuu-ai/${encodeURIComponent(localReport.slug)}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg"
              >
                <BookOpen className="size-3.5" />
                <span>Xem bảng điểm động 3 động cơ</span>
              </Link>
            )}
          </div>
        </div>

        {quotaBlocked ? (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-8 text-center space-y-3 max-w-2xl mx-auto">
            <ShieldAlert className="mx-auto size-10 text-amber-400" />
            <h1 className="text-lg font-bold text-white">
              Đã đạt giới hạn đọc báo cáo trong 24 giờ
            </h1>
            <p className="text-xs sm:text-sm text-[#cbd5e1]">
              Tài khoản của bạn đã xem tối đa{' '}
              <strong className="text-amber-300">{quotaBlocked.maxTickers} mã khác nhau</strong>{' '}
              trong 24 giờ qua để bảo vệ bản quyền dữ liệu. Vui lòng quay lại vào ngày mai.
            </p>
          </div>
        ) : localReport ? (
          /* Hiển thị bài đọc Markdown trực tiếp từ file nghiên cứu nội bộ */
          <div className="w-full flex flex-col bg-[#1a1e29] rounded-2xl border border-white/10 shadow-xl overflow-hidden">
            {/* Header Báo Cáo */}
            <div className="px-6 py-5 bg-[#141824] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  {localReport.ticker && (
                    <span className="rounded bg-emerald-500/20 text-emerald-400 px-2.5 py-0.5 text-xs font-bold font-mono">
                      {localReport.ticker.toUpperCase()}
                    </span>
                  )}
                  {(localReport.currentScore ?? localReport.score) != null &&
                    (isVip ? (
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-0.5 text-xs font-bold text-emerald-400">
                        {(localReport.currentScore ?? localReport.score)!.toFixed(1)} ĐIỂM ·{' '}
                        {localReport.currentClassification ?? localReport.classification}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-amber-600/10 px-3 py-0.5 text-xs font-bold text-amber-300">
                        🔒 ??? ĐIỂM · Tín hiệu VIP
                      </span>
                    ))}
                  <span className="text-xs text-[#9EACB9]">Ngày: {localReport.date}</span>
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-white">{displayTitle}</h1>
              </div>

              {localReport.ticker && localReport.ticker !== 'MACRO' && (
                <Link
                  href={`/stock/${localReport.ticker.toUpperCase()}`}
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 transition flex items-center gap-1"
                >
                  <span>Hồ sơ {localReport.ticker.toUpperCase()}</span>
                  <ExternalLink className="size-3" />
                </Link>
              )}
            </div>

            <div className="p-6 sm:p-10 text-slate-200">
              {/* TÓM TẮT ĐỊNH GIÁ & LUẬN ĐIỂM CỐT LÕI (đã làm sạch điểm/target nếu chưa VIP) */}
              {displaySummary && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5 text-xs sm:text-sm leading-relaxed text-emerald-200 mb-8 shadow-xs">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold mb-1.5 text-sm">
                    <Sparkles className="size-4" />
                    <span>TÓM TẮT ĐỊNH GIÁ &amp; LUẬN ĐIỂM CỐT LÕI</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{displaySummary}</p>
                </div>
              )}

              {/* CỔNG CHẶN VIP CHO PHẦN NỘI DUNG CHI TIẾT */}
              <AuthGate
                isLoggedIn={isLoggedIn}
                isVip={isVip}
                requiredTier="vip"
                variant="blur"
                blurHeight={300}
                title="Mở khóa Báo Cáo Chuyên Sâu (VIP)"
                subtitle="Gói Hội viên VIP mở khóa toàn bộ bài nghiên cứu định giá chuyên sâu và dự phóng tài chính."
                features={[
                  'Đọc trọn vẹn 100% luận điểm phân tích, rủi ro & dự phóng tài chính',
                  'Mở khóa bảng số liệu định giá RNAV & chiết khấu dòng tiền',
                  'Cập nhật điểm định giá động theo thị giá từng phiên giao dịch',
                ]}
                ctaText="👑 Nâng cấp VIP để đọc tiếp"
              >
                <div className="space-y-6">
                  <ProtectedReportContent documentLabel="báo cáo nghiên cứu chuyên sâu">
                    <div
                      className="prose prose-invert max-w-none text-xs sm:text-sm leading-relaxed space-y-4 font-sans [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-white [&_h1]:border-b [&_h1]:border-white/10 [&_h1]:pb-3 [&_h1]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-6 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-emerald-400 [&_h3]:mt-5 [&_strong]:text-white [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-1"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeHtml(
                          isVip ? localReport.contentHtml : buildLockedAiPreviewHtml(displaySummary)
                        ),
                      }}
                    />
                  </ProtectedReportContent>
                </div>
              </AuthGate>
            </div>
          </div>
        ) : (
          /* Fallback xem qua Google Drive Preview với các file Google Docs cũ */
          <AuthGate
            isLoggedIn={isLoggedIn}
            isVip={isVip}
            requiredTier="vip"
            variant="blur"
            blurHeight={260}
            title="Mở khóa Báo Cáo Nghiên Cứu Chi Tiết (VIP)"
            subtitle="Gói Hội viên VIP mở khóa toàn bộ tài liệu nghiên cứu định giá chuyên sâu."
            features={[
              'Xem toàn bộ tài liệu Google Docs gốc trực tiếp trên web',
              'Không cần chuyển hướng ra bên ngoài',
              'Bóc tách chi tiết luận điểm định giá và dự phóng',
            ]}
            ctaText="👑 Nâng cấp VIP để mở khóa"
          >
            <div className="space-y-4">
              <DriveDocViewer docId={docId} title="Báo Cáo Nghiên Cứu Chi Tiết" />
            </div>
          </AuthGate>
        )}
      </main>
    </div>
  )
}
