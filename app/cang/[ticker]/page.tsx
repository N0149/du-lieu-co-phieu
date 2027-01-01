import React from 'react'
import { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import {
  getStockIntel,
  getAllStocksIntel,
  getDashboardSummary,
  formatDWT,
  formatCalls,
  NON_LISTED_MARITIME_TICKERS,
} from '@/lib/maritime'
import { PortThroughputChart } from '@/components/cang-bien/PortThroughputChart'
import { YoYThroughputComparison } from '@/components/cang-bien/YoYThroughputComparison'
import { MaritimeSubNav } from '@/components/cang-bien/MaritimeSubNav'
import { StockVesselCallsTable } from '@/components/cang-bien/StockVesselCallsTable'
import { AuthGate } from '@/components/auth/AuthGate'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import {
  Ship,
  Anchor,
  Layers,
  CheckCircle,
  MapPin,
  ChevronRight,
  TrendingUp,
  DollarSign,
  Info,
  Calendar,
  ArrowLeft,
  ExternalLink,
  LayoutGrid,
  Search,
  Database,
  Sparkles,
  Zap,
} from 'lucide-react'

interface Props {
  params: Promise<{ ticker: string }>
}

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ticker } = await params
  const intel = getStockIntel(ticker)
  if (!intel) {
    return {
      title: `Cảng ${ticker.toUpperCase()} — Dữ liệu sản lượng tàu | Phân Tích Chuyên Sâu`,
    }
  }
  const canonicalPath = `/cang/${intel.ticker.toLowerCase()}`
  return {
    title: `${intel.name} (${intel.ticker}) — Sản lượng tàu, Trọng tải DWT | Cảng Biển & Vận Tải Biển`,
    description: `Số liệu vận hành ${intel.name} (${intel.ticker}): Lượt tàu qua cảng, trọng tải DWT, các bến quản lý, khung giá bốc dỡ và phân tích biên lợi nhuận gộp BCTC.`,
    alternates: {
      canonical: canonicalPath,
    },
  }
}

export default async function StockPortDetailPage({ params }: Props) {
  const { ticker } = await params
  const intel = getStockIntel(ticker)

  if (!intel) {
    notFound()
  }

  const [authUser, summary] = await Promise.all([
    getAuthenticatedUser(),
    Promise.resolve(getDashboardSummary()),
  ])
  const isLoggedIn = Boolean(authUser)
  const isVip = isVipUser(authUser)
  const isListedStock = !NON_LISTED_MARITIME_TICKERS.has(intel.ticker.toUpperCase())

  const monthlyData = intel.free?.monthly || []
  const berths = intel.berths || []

  // Filter live calls for this stock
  const tickerCalls = (summary?.recent_port_calls || []).filter(
    (c: any) => c.stock_ticker?.toUpperCase() === intel.ticker.toUpperCase()
  )

  const latestMonth = monthlyData[monthlyData.length - 1]
  const prevMonth = monthlyData[monthlyData.length - 2]
  const totalCallsHistory = monthlyData.reduce(
    (acc, m) => acc + (m.in || 0) + (m.out || 0),
    0
  )
  const totalDwtHistory = monthlyData.reduce(
    (acc, m) => acc + (m.dwt_in || 0) + (m.dwt_out || 0),
    0
  )
  const latestDwt = (latestMonth?.dwt_in || 0) + (latestMonth?.dwt_out || 0)
  const prevDwt = (prevMonth?.dwt_in || 0) + (prevMonth?.dwt_out || 0)

  // Bảo vệ tầng Server: chỉ gửi toàn bộ chuỗi DWT lịch sử, tên cầu bến & 100+ chuyến tàu thật xuống HTML khi user là VIP
  const vnNow = new Date(Date.now() + 7 * 3600 * 1000)
  const todayIso = vnNow.toISOString().slice(0, 10)
  const currentYm = todayIso.slice(0, 7)
  const latestMonthIsPartial = Boolean(latestMonth?.partial || latestMonth?.ym === currentYm)
  const previewMonths = [2, 1, 0].map((offset, idx) => {
    const d = new Date(Date.UTC(vnNow.getUTCFullYear(), vnNow.getUTCMonth() - offset, 1))
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    return {
      ym,
      in: 18 + idx * 4,
      out: 18 + idx * 3,
      dwt_in: (18 + idx * 4) * 10000,
      dwt_out: (18 + idx * 3) * 10000,
    }
  })
  const safeMonthlyData = isVip ? monthlyData : previewMonths
  const safeBerths = isVip
    ? berths
    : berths.slice(0, 3).map((_, i) => `Cầu bến độc quyền #${i + 1} (Mở khóa VIP để xem chi tiết)`)
  const safeTickerCalls = isVip ? tickerCalls : []

  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-[#F0F3F6] selection:bg-teal-500 selection:text-slate-950">
      {/* Site Header */}
      <SiteHeader />

      <main className="flex-1 pb-24">
        {/* Top Header / Breadcrumb */}
      <div className="relative border-b border-[#1e2430] bg-gradient-to-b from-[#0f1218] via-[#141822] to-[#0f1218] py-8 sm:py-10 overflow-hidden">
        {/* Ambient Gradient Glow Lights */}
        <div className="absolute top-0 left-1/4 -translate-x-1/2 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-12 right-1/4 translate-x-1/2 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="mx-auto max-w-[1600px] px-4 space-y-6 relative z-10">
          {/* Breadcrumbs & Sub-nav */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2430] pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Link href="/" className="hover:text-slate-200 transition-colors">
                Trang chủ
              </Link>
              <ChevronRight className="size-3 text-slate-600" />
              <Link href="/cang-bien" className="hover:text-slate-200 transition-colors">
                Cảng Biển &amp; Vận Tải Biển
              </Link>
              <ChevronRight className="size-3 text-slate-600" />
              <span className="text-teal-400 font-bold">{intel.ticker}</span>
            </div>

            {/* Maritime Sub-navigation Tabs */}
            <MaritimeSubNav activeTab="tong-quan" />
          </div>

          {/* Title Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-3xl sm:text-5xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-teal-300 via-emerald-300 to-cyan-300">
                  {intel.ticker}
                </span>
                <h1 className="text-xl sm:text-3xl font-extrabold text-white">
                  {intel.name}
                </h1>
                {intel.pure_play ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-300 shadow-xs">
                    <CheckCircle className="size-3.5 text-emerald-400" />
                    Cảng thuần
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-300 shadow-xs">
                    <Layers className="size-3.5 text-amber-400" />
                    {intel.category === 'fleet' ? 'Đội tàu' : 'Đa cảng'}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-400 flex items-center gap-1.5 font-medium">
                <MapPin className="size-3.5 text-teal-400 shrink-0" />
                <span>Khu vực hoạt động: <strong className="text-slate-200">{intel.region || 'Việt Nam'}</strong></span>
              </p>
            </div>

            {isListedStock ? (
              <Link
                href={`/stock/${intel.ticker.toUpperCase()}`}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 text-slate-950 px-4 py-2 text-xs font-black shadow-md shadow-teal-500/20 hover:brightness-110 transition-all shrink-0 self-start md:self-center"
              >
                <span>Xem BCTC &amp; Định Giá {intel.ticker}</span>
                <ExternalLink className="size-4" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-semibold text-slate-300 shrink-0 self-start md:self-center">
                <Anchor className="size-3.5 text-teal-400" />
                <span>Cảng chuyên dùng chưa niêm yết</span>
              </span>
            )}
          </div>

          {/* Scope Note */}
          {intel.scope_note && (
            <div className="rounded-xl border border-teal-500/30 bg-teal-950/20 p-3.5 text-xs text-teal-200/90 leading-relaxed max-w-4xl flex items-start gap-2.5">
              <span className="text-teal-400 font-bold shrink-0">💡 Phạm vi:</span>
              <span>{intel.scope_note}</span>
            </div>
          )}

          {/* Elevated Glass KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-1">
            {/* KPI 1 */}
            <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-teal-500/40 transition-all">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between gap-1">
                <span>Tháng gần nhất ({latestMonth?.ym || '—'})</span>
                {latestMonthIsPartial ? (
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.2 text-[9px] font-bold text-amber-300">
                    Đang chạy
                  </span>
                ) : (
                  <span className="size-2 rounded-full bg-teal-400" />
                )}
              </div>
              <div className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-teal-300 to-emerald-300 mt-1.5 tracking-tight">
                {(latestMonth?.in || 0) + (latestMonth?.out || 0)} lượt
              </div>
              <div className="text-[11px] text-teal-400 font-semibold mt-0.5">
                {latestDwt > 0
                  ? formatDWT(latestDwt)
                  : latestMonthIsPartial
                    ? `Tháng chưa đóng sổ · Vào: ${latestMonth?.in || 0}`
                    : `Vào: ${latestMonth?.in || 0} | Ra: ${latestMonth?.out || 0}`}
              </div>
            </div>

            {/* KPI 2 */}
            <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-sky-500/40 transition-all">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span>Tháng trước ({prevMonth?.ym || '—'})</span>
                <span className="size-2 rounded-full bg-sky-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-sky-400 mt-1.5 tracking-tight">
                {(prevMonth?.in || 0) + (prevMonth?.out || 0)} lượt
              </div>
              <div className="text-[11px] text-slate-400 font-medium mt-0.5">
                {prevDwt > 0 ? formatDWT(prevDwt) : `Vào: ${prevMonth?.in || 0} | Ra: ${prevMonth?.out || 0}`}
              </div>
            </div>

            {/* KPI 3 */}
            <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-emerald-500/40 transition-all">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span>Cầu bến quản lý</span>
                <span className="size-2 rounded-full bg-emerald-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-emerald-400 mt-1.5 tracking-tight">
                {berths.length} Bến
              </div>
              <div className="text-[11px] text-emerald-300/80 font-semibold mt-0.5">
                Gắn trực tiếp từng bến
              </div>
            </div>

            {/* KPI 4 */}
            <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-amber-500/40 transition-all">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span>Tổng DWT lịch sử</span>
                <span className="size-2 rounded-full bg-amber-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-amber-400 mt-1.5 tracking-tight">
                {totalDwtHistory > 0 ? formatDWT(totalDwtHistory) : formatCalls(totalCallsHistory)}
              </div>
              <div className="text-[11px] text-slate-400 font-medium mt-0.5">
                {formatCalls(totalCallsHistory)} ({monthlyData.length} tháng)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Sections - BẢO VỆ GÓI VIP */}
      <div className="mx-auto max-w-[1600px] px-4 pt-8 space-y-10">
        <AuthGate
          isLoggedIn={isLoggedIn}
          isVip={isVip}
          requiredTier="vip"
          variant="blur"
          blurHeight={340}
          title={`Mở khóa Dữ Liệu Vận Hành & Chi Tiết Cầu Bến ${intel.ticker} (VIP)`}
          subtitle={`Gói Hội viên VIP (từ 95.000 đ/tháng) mở khóa toàn bộ biểu đồ sản lượng DWT theo tháng, so sánh YoY, danh sách 100+ tàu điều động và phân tích biên lợi nhuận bến nước sâu.`}
          features={[
            `Bóc tách sản lượng DWT & số lượt tàu theo từng tháng của ${intel.ticker}`,
            'So sánh tăng trưởng sản lượng YoY và nhận diện đột biến trước BCTC 45-90 ngày',
            'Danh mục toàn bộ cầu bến nước sâu & khung giá dịch vụ bốc dỡ',
            'Chi tiết danh sách 100+ chuyến tàu cập cảng gần nhất (tên tàu, DWT, mớn nước, bến đỗ)',
          ]}
          ctaText="👑 Nâng cấp Hội viên VIP để xem chi tiết"
        >
          {/* Section 1: Monthly Throughput Chart */}
          <section>
            <PortThroughputChart monthlyData={safeMonthlyData} tickerName={intel.ticker} currentYm={currentYm} />
          </section>

          {/* Section 2: YoY Comparison Table (Year-over-Year) */}
          <section>
            <YoYThroughputComparison monthlyData={safeMonthlyData} tickerName={intel.ticker} currentYm={currentYm} />
          </section>

          {/* Section 3: Affiliated Berths & Tariff Insights */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Berths Card */}
            <div className="lg:col-span-6 rounded-2xl border border-[#1e2430] bg-[#161a22] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2.5 border-b border-[#1e2430] pb-3">
                <span className="flex size-8 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30">
                  <Anchor className="size-4.5" />
                </span>
                <h3 className="text-base font-extrabold text-slate-100">
                  Danh Sách Cầu Bến Thuộc {intel.ticker}
                </h3>
              </div>

              <div className="space-y-2.5">
                {safeBerths.map((bName, idx) => {
                  const lowerB = bName.toLowerCase()
                  const isDeepSea =
                    lowerB.includes('nước sâu') ||
                    lowerB.includes('lạch huyện') ||
                    lowerB.includes('hict') ||
                    lowerB.includes('htit') ||
                    lowerB.includes('gemalink') ||
                    lowerB.includes('cái mép') ||
                    lowerB.includes('thị vải') ||
                    lowerB.includes('phước an') ||
                    lowerB.includes('cái lân') ||
                    lowerB.includes('hiệp phước') ||
                    lowerB.includes('spct') ||
                    lowerB.includes('cmit') ||
                    lowerB.includes('tcit') ||
                    lowerB.includes('ssit') ||
                    lowerB.includes('tiên sa')
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3.5 rounded-xl border border-[#1e2430] bg-[#12151c] text-xs hover:border-slate-700 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#161a22] text-[11px] font-bold text-teal-400 border border-[#1e2430]">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-200">{bName}</span>
                      </div>
                      {isDeepSea ? (
                        <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-3 py-0.5 text-[10px] font-bold text-sky-300 shadow-xs">
                          Bến Nước Sâu (Giá cao)
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#161a22] px-2.5 py-0.5 text-[10px] text-slate-400 border border-[#1e2430]">
                          Bến Sông / Tổng hợp
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Right: Tariff & Price Insights */}
            <div className="lg:col-span-6 rounded-2xl border border-[#1e2430] bg-[#161a22] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2.5 border-b border-[#1e2430] pb-3">
                <span className="flex size-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <DollarSign className="size-4.5" />
                </span>
                <h3 className="text-base font-extrabold text-slate-100">
                  Khung Giá Dịch Vụ &amp; Biên Lợi Nhuận Gộp
                </h3>
              </div>

              <div className="space-y-3.5 text-xs text-slate-400 leading-relaxed">
                <p>
                  Áp dụng theo <strong className="text-slate-200">Quyết định 810/QĐ-BGTVT</strong> (kế thừa Thông tư 39/2023/TT-BGTVT):
                </p>
                <div className="rounded-2xl border border-[#1e2430] bg-[#12151c] p-4 space-y-2.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-300">Khung giá bốc dỡ Container thường:</span>
                    <span className="font-black text-teal-400">~260.000 – 450.000 VNĐ / TEU</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-300">Bến nước sâu (Lạch Huyện, Cái Mép):</span>
                    <span className="font-black text-sky-400">~52 – 85 USD / cont (Cao hơn ~50-80%)</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  💡 Khi doanh nghiệp dịch chuyển cơ cấu sản lượng sang các bến nước sâu công suất lớn,
                  biên lợi nhuận gộp thường cải thiện mạnh mẽ trước khi BCTC quý phản ánh.
                </p>
              </div>
            </div>
          </section>

          {/* Section 4: 100 Most Recent Vessel Calls (Paginated 10 calls/page) */}
          <section>
            <StockVesselCallsTable calls={safeTickerCalls} ticker={intel.ticker} todayIso={todayIso} />
          </section>
        </AuthGate>
      </div>
    </main>
  </div>
)
}
