import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ExternalLink, ShieldAlert, Sparkles } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import {
  getNghienCuuAiReportBySlugAsync,
  getNghienCuuAiReportsForTicker,
  sanitizeReportTitleForPublic,
  sanitizeReportSummaryForPublic,
} from '@/lib/nghien-cuu-ai-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { buildLockedAiPreviewHtml, checkWebDocumentQuota } from '@/lib/content-guard'
import { getClientIp } from '@/lib/security'
import { sanitizeHtml } from '@/lib/sanitize-html'
import { AuthGate } from '@/components/auth/AuthGate'
import { ProtectedReportContent } from '@/components/security/ProtectedReportContent'
import { ScoreUpdateTimeline } from '@/components/nghien-cuu-ai/ScoreUpdateTimeline'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  let report = await getNghienCuuAiReportBySlugAsync(slug)
  if (!report && slug.length <= 5) {
    const list = getNghienCuuAiReportsForTicker(slug)
    if (list.length > 0) report = await getNghienCuuAiReportBySlugAsync(list[0].slug)
  }

  if (!report) {
    return { title: 'Báo Cáo Nghiên Cứu Chuyên Sâu AI | Dữ Liệu Đầu Tư' }
  }

  // Không bao giờ đưa số điểm / giá mục tiêu VIP vào thẻ meta công khai
  const safeTitle = sanitizeReportTitleForPublic(report.displayTitle || report.title)
  const safeDesc = sanitizeReportSummaryForPublic(report.summary, report.ticker)

  return {
    title: `${safeTitle} | Dữ Liệu Đầu Tư`,
    description: safeDesc,
    alternates: { canonical: `/nghien-cuu-ai/${report.slug}` },
  }
}

export default async function NghienCuuAiDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  let report = await getNghienCuuAiReportBySlugAsync(slug)
  if (!report && slug.length <= 5) {
    const list = getNghienCuuAiReportsForTicker(slug)
    if (list.length > 0) report = await getNghienCuuAiReportBySlugAsync(list[0].slug)
  }

  if (!report) {
    notFound()
  }

  // Kiểm tra quyền truy cập phía Server
  const authUser = await getAuthenticatedUser()
  const isLoggedIn = Boolean(authUser)
  const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)

  // Chống cào hàng loạt cho tài khoản VIP cả trên trang SSR (đóng lỗ hổng bypass /api/nghien-cuu-ai/[slug])
  let quotaBlocked: { maxTickers: number } | null = null
  if (isVip && authUser) {
    const reqHeaders = await headers()
    const quota = await checkWebDocumentQuota(
      authUser,
      report.ticker || report.slug,
      'AI_RESEARCH',
      getClientIp(reqHeaders)
    )
    if (!quota.allowed) {
      quotaBlocked = { maxTickers: quota.maxTickers }
    }
  }

  const displayTitle = isVip
    ? report.displayTitle || report.title
    : sanitizeReportTitleForPublic(report.displayTitle || report.title)
  const displaySummary = isVip
    ? report.summary
    : sanitizeReportSummaryForPublic(report.summary, report.ticker)

  const bd = report.currentBreakdown
  const isExitValueModel =
    bd?.modelVersion === 'v3' || bd?.modelVersion === 'v2.5' || bd?.modelVersion === 'v2'
  const targetRefPerShare = bd?.fv5PerShare ?? report.scoringParams?.sotpPerShare ?? null

  return (
    <div className="min-h-screen bg-[#11141c] text-foreground">
      <SiteHeader />

      <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
        {/* Nút quay lại */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/nghien-cuu-ai"
            className="inline-flex items-center gap-2 rounded-xl bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-semibold text-[#9EACB9] hover:text-white transition-colors border border-white/10"
          >
            <ArrowLeft className="size-4" />
            <span>Quay lại danh mục Nghiên cứu chuyên sâu AI</span>
          </Link>

          {report.ticker && report.ticker !== 'MACRO' && (
            <Link
              href={`/stock/${report.ticker.toUpperCase()}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3.5 py-2 text-xs font-semibold transition-all border border-emerald-500/30"
            >
              <span>Xem hồ sơ tài chính {report.ticker.toUpperCase()}</span>
              <ExternalLink className="size-3.5" />
            </Link>
          )}
        </div>

        {/* Header báo cáo */}
        <header className="rounded-2xl border border-white/10 bg-[#1c212d] p-6 sm:p-8 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center gap-2">
            {report.ticker && (
              <span className="rounded-lg bg-emerald-500/20 text-emerald-400 px-3 py-1 text-sm font-black font-mono border border-emerald-500/30">
                {report.ticker}
              </span>
            )}

            {isVip && bd?.modelVersion === 'v3' && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 px-2.5 py-1 text-xs font-bold font-mono text-cyan-200">
                V3.0 · G = {bd.gScore.toFixed(2)}
              </span>
            )}

            {isVip && (bd?.modelVersion === 'v2.5' || bd?.modelVersion === 'v2') && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 px-2.5 py-1 text-xs font-bold font-mono text-cyan-200">
                {bd.modelVersion.toUpperCase()} · Hạng {bd.qgGrade || '—'}
                {bd.qgScore != null ? ` (${bd.qgScore.toFixed(1)}/10)` : ''}
              </span>
            )}

            {isVip && (report.currentScore ?? report.score) != null ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-1 text-xs font-bold text-emerald-400">
                <span>⭐ {(report.currentScore ?? report.score)!.toFixed(1)} ĐIỂM HÔM NAY</span>
                {report.dailyScoreDelta != null && Math.abs(report.dailyScoreDelta) >= 0.1 && (
                  <span
                    className={
                      report.dailyScoreDelta > 0
                        ? 'text-emerald-300 font-mono'
                        : 'text-amber-300 font-mono'
                    }
                  >
                    (
                    {report.dailyScoreDelta > 0
                      ? `+${report.dailyScoreDelta.toFixed(1)}`
                      : report.dailyScoreDelta.toFixed(1)}
                    đ phiên nay)
                  </span>
                )}
                <span>· {report.currentClassification ?? report.classification}</span>
              </span>
            ) : report.score == null && report.currentScore == null ? (
              <span className="rounded-full bg-purple-500/15 border border-purple-500/30 px-3 py-1 text-xs font-semibold text-purple-400">
                Chuyên Đề Phân Tích
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-3.5 py-1 text-xs font-bold text-amber-300">
                🔒 ??? ĐIỂM (VIP)
              </span>
            )}

            <span className="text-xs text-[#9EACB9] font-mono">Ngày NC: {report.date}</span>

            {report.currentPrice != null && (
              <span className="text-xs text-[#9EACB9]">
                Thị giá {report.priceTradingDate ? `(${report.priceTradingDate})` : 'hiện tại'}:{' '}
                <b className="font-mono text-emerald-400">{report.currentPrice.toFixed(2)} k₫</b>
                {report.priceChangePct1D != null && report.priceChangePct1D !== 0 && (
                  <span
                    className={
                      report.priceChangePct1D > 0
                        ? 'ml-1 font-mono text-emerald-400'
                        : 'ml-1 font-mono text-rose-400'
                    }
                  >
                    (
                    {report.priceChangePct1D > 0
                      ? `+${report.priceChangePct1D.toFixed(2)}%`
                      : `${report.priceChangePct1D.toFixed(2)}%`}
                    )
                  </span>
                )}
              </span>
            )}

            {report.price != null && (
              <span className="text-xs text-[#9EACB9]">
                Giá lúc NC: <b className="font-mono text-white">{report.price.toFixed(1)} k₫</b>
                {isVip && report.score != null && (
                  <span className="font-mono text-[#64748B]"> ({report.score.toFixed(1)}đ)</span>
                )}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
            {displayTitle}
          </h1>

          {/* Bóc tách động cơ theo giá hôm nay (dành cho VIP) */}
          {isVip && bd && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                <div className="text-[10px] text-emerald-300/80 uppercase font-semibold">
                  Điểm Hôm Nay (Cấp 2)
                </div>
                <div className="mt-1 text-lg font-black font-mono text-emerald-400">
                  {bd.score.toFixed(1)}đ
                </div>
                <div className="text-[10px] text-[#9EACB9] font-mono">
                  CAGR {bd.cagrPct.toFixed(2)}%/năm
                </div>
              </div>
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                <div className="text-[10px] text-cyan-300/80 uppercase font-semibold">
                  Phòng Thủ (Cấp 1)
                </div>
                <div className="mt-1 text-lg font-black font-mono text-cyan-300">
                  {bd.defensiveScore.toFixed(1)}đ
                </div>
                <div className="text-[10px] text-[#9EACB9]">
                  {isExitValueModel ? 'Lõi Core Only' : '0đ mở khóa SOTP'}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-[10px] text-[#9EACB9] uppercase font-semibold">
                  Cổ Tức Y_div
                </div>
                <div className="mt-1 text-lg font-bold font-mono text-white">
                  {bd.yDivPct.toFixed(2)}%
                </div>
                <div className="text-[10px] text-[#64748B] font-mono">
                  {report.scoringParams?.dividendPerShare != null
                    ? `${report.scoringParams.dividendPerShare.toFixed(2)} k₫/cp`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-[10px] text-[#9EACB9] uppercase font-semibold">
                  Tái Đầu Tư (Y_ret×K)
                </div>
                <div className="mt-1 text-lg font-bold font-mono text-white">
                  {bd.reinvestPct.toFixed(2)}%
                </div>
                <div className="text-[10px] text-[#64748B] font-mono">
                  K={report.scoringParams?.kRoic ?? '—'} · G={bd.gScore}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-[10px] text-[#9EACB9] uppercase font-semibold">
                  {isExitValueModel ? 'Mục Tiêu 5N (FV5)' : 'Thưởng SOTP (R_SOTP)'}
                </div>
                <div className="mt-1 text-lg font-bold font-mono text-amber-300">
                  +{bd.rSotpPct.toFixed(2)}%
                </div>
                <div className="text-[10px] text-[#64748B] font-mono">
                  {isExitValueModel ? 'FV5 ' : 'SOTP '}
                  {targetRefPerShare != null ? `${targetRefPerShare.toFixed(1)}k` : '—'} (
                  {bd.sotpUpsidePct != null
                    ? `${bd.sotpUpsidePct > 0 ? '+' : ''}${bd.sotpUpsidePct}%`
                    : '—'}
                  )
                </div>
              </div>
              <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-3">
                <div className="text-[10px] text-purple-300/80 uppercase font-semibold">
                  {bd.modelVersion === 'v3' ? 'Giá Mua ≥140đ' : 'Giá Mua ≥200đ'}
                </div>
                <div className="mt-1 text-lg font-bold font-mono text-purple-300">
                  {bd.modelVersion === 'v3'
                    ? bd.buyPrice140
                      ? `≤ ${bd.buyPrice140.toFixed(1)}k`
                      : '—'
                    : bd.buyPrice200
                      ? `≤ ${bd.buyPrice200.toFixed(1)}k`
                      : '—'}
                </div>
                <div className="text-[10px] text-[#9EACB9] font-mono">
                  100tr/5N → {bd.compound100m5Y.toFixed(0)}tr
                </div>
              </div>
            </div>
          )}

          {/* Nhật ký cập nhật sự kiện & Quá trình thay đổi điểm (VIP) */}
          {isVip && report.updateEvents && report.updateEvents.length > 0 && (
            <ScoreUpdateTimeline report={report} />
          )}

          {/* Tóm tắt cốt lõi (đã làm sạch điểm/target nếu chưa VIP) */}
          {displaySummary && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs sm:text-sm leading-relaxed text-emerald-200">
              <div className="flex items-center gap-2 text-emerald-400 font-bold mb-1.5 text-sm">
                <Sparkles className="size-4" />
                <span>TÓM TẮT ĐỊNH GIÁ &amp; LUẬN ĐIỂM CỐT LÕI:</span>
              </div>
              <p className="text-slate-200 leading-relaxed">{displaySummary}</p>
            </div>
          )}
        </header>

        {/* Nội dung bài viết chi tiết - Khóa bằng AuthGate cho Hội viên VIP + kiểm soát hạn mức 24h */}
        <article className="rounded-2xl border border-white/10 bg-[#1a1e29] p-6 sm:p-10 shadow-2xl">
          {quotaBlocked ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-center space-y-3">
              <ShieldAlert className="mx-auto size-9 text-amber-400" />
              <h2 className="text-base font-bold text-white">
                Đã đạt giới hạn đọc tài liệu trong 24 giờ
              </h2>
              <p className="text-xs sm:text-sm text-[#cbd5e1] max-w-lg mx-auto">
                Tài khoản của bạn đã xem tối đa{' '}
                <strong className="text-amber-300">{quotaBlocked.maxTickers} mã khác nhau</strong>{' '}
                trong 24 giờ qua để bảo vệ bản quyền dữ liệu. Vui lòng quay lại vào ngày mai.
              </p>
            </div>
          ) : (
            <AuthGate
              isLoggedIn={isLoggedIn}
              isVip={isVip}
              requiredTier="vip"
              variant="blur"
              blurHeight={320}
              title="Mở khóa Toàn Bộ Nghiên Cứu Chuyên Sâu AI (VIP)"
              subtitle="Báo cáo phân tích chuyên sâu được định giá độc quyền bởi AI dành riêng cho Hội viên VIP (từ 95.000 đ/tháng)."
              features={[
                'Bóc tách chi tiết định giá tài sản ngầm & RNAV',
                'Đầy đủ bảng biểu dự phóng tài chính & kịch bản rủi ro',
                'Luận điểm phân tích độc quyền từ mô hình AI chuyên sâu',
              ]}
              ctaText="👑 Nâng cấp VIP để đọc toàn bộ"
            >
              <ProtectedReportContent documentLabel="báo cáo Nghiên cứu AI">
                <div
                  className="prose prose-invert max-w-none text-xs sm:text-sm leading-relaxed space-y-4 font-sans text-slate-200 [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-white [&_h1]:border-b [&_h1]:border-white/10 [&_h1]:pb-3 [&_h1]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-6 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-emerald-400 [&_h3]:mt-5 [&_strong]:text-white [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-1"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeHtml(
                      isVip ? report.contentHtml : buildLockedAiPreviewHtml(displaySummary)
                    ),
                  }}
                />
              </ProtectedReportContent>
            </AuthGate>
          )}
        </article>
      </main>
    </div>
  )
}
