import React from 'react'
import { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import {
  getDashboardSummary,
  getNationalTraffic,
  getStocksCardIntelSummary,
  getTrackedMaritimeTickers,
  formatDWT,
  formatCalls,
} from '@/lib/maritime'
import { PortAuthoritiesStrip } from '@/components/cang-bien/PortAuthoritiesStrip'
import { MaritimeStockGrid } from '@/components/cang-bien/MaritimeStockGrid'
import { LivePortCallsTable } from '@/components/cang-bien/LivePortCallsTable'
import { AuthGate } from '@/components/auth/AuthGate'
import { MaritimeSubNav } from '@/components/cang-bien/MaritimeSubNav'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'

export const dynamic = 'force-dynamic'
import {
  Anchor,
  Ship,
  TrendingUp,
  Activity,
  ShieldCheck,
  ChevronRight,
  Layers,
  Sparkles,
  Zap,
  Globe2,
} from 'lucide-react'

export const metadata: Metadata = {
  title: 'Cảng Biển & Vận Tải Biển Việt Nam | Tình Báo Hàng Hải & Cước Vận Tải',
  description:
    'Nền tảng dữ liệu Cảng biển & Vận tải biển Việt Nam: trọng tải tàu (DWT), lượt tàu ra/vào từng bến, cước vận tải biển quốc tế (BDI, WCI, BDTI, BCTI) và cổ phiếu niêm yết (PHP, GMD, HAH, DVP, VOS, PVT...).',
  alternates: { canonical: '/cang-bien' },
}

export default async function CangBienPage() {
  const [authUser, summary, trafficData, stocksCardIntel, trackedTickers] = await Promise.all([
    getAuthenticatedUser(),
    Promise.resolve(getDashboardSummary()),
    Promise.resolve(getNationalTraffic()),
    Promise.resolve(getStocksCardIntelSummary()),
    Promise.resolve(getTrackedMaritimeTickers()),
  ])
  const isLoggedIn = Boolean(authUser)

  const ports = trafficData?.ports || summary?.port_authorities || []
  const stocks = summary?.stocks || []
  const allLiveCalls = summary?.recent_port_calls || []
  // Chỉ nhúng 25 dòng trang 1 (hoặc 8 dòng preview cho khách) vào SSR HTML thay vì 1.400 chuyến (~652KB);
  // tìm kiếm/lọc/phân trang 1.400 chuyến nạp tức thì (<5ms) qua /api/maritime/port-calls
  const safeLiveCalls = isLoggedIn ? allLiveCalls.slice(0, 25) : allLiveCalls.slice(0, 8)
  const uniqueCallTickers = Array.from(
    new Set(
      allLiveCalls
        .map((c: any) => (c?.stock_ticker ? String(c.stock_ticker).toUpperCase() : ''))
        .filter(Boolean)
    )
  ).sort() as string[]

  const vnNow = new Date(Date.now() + 7 * 3600 * 1000)
  const todayIso = vnNow.toISOString().slice(0, 10)
  const currentYear = vnNow.getUTCFullYear()
  let updatedLabel: string | null = null
  if (summary?.generated_at) {
    const dt = new Date(summary.generated_at)
    if (!isNaN(dt.getTime())) {
      const dd = String(dt.getDate()).padStart(2, '0')
      const mm = String(dt.getMonth() + 1).padStart(2, '0')
      const yyyy = dt.getFullYear()
      const hh = String(dt.getHours()).padStart(2, '0')
      const mi = String(dt.getMinutes()).padStart(2, '0')
      updatedLabel = `${dd}/${mm}/${yyyy} ${hh}:${mi}`
    }
  }
  const kpis = summary?.kpis || {
    total_port_authorities: ports.length || 16,
    total_calls_30d: 15635,
    total_dwt_30d: 210046708,
    tracked_stocks_count: stocks.length || 13,
    live_port_calls_count: allLiveCalls.length,
  }
  const authorityCount = kpis.total_port_authorities || ports.length || 16

  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-[#F0F3F6] selection:bg-teal-500 selection:text-slate-950">
      {/* Site Header */}
      <SiteHeader />

      <main className="flex-1 pb-24">
        {/* Top Banner / Oceanic Hero */}
      <div className="relative border-b border-[#1e2430] bg-gradient-to-b from-[#0f1218] via-[#141822] to-[#0f1218] py-8 sm:py-12 overflow-hidden">
        {/* Ambient Gradient Glow Lights */}
        <div className="absolute top-0 left-1/4 -translate-x-1/2 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-12 right-1/4 translate-x-1/2 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-900/15 via-transparent to-transparent pointer-events-none" />

        <div className="mx-auto max-w-[1600px] px-4 relative z-10 space-y-6 sm:space-y-8">
          {/* Breadcrumb & Sub-navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2430] pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Link href="/" className="hover:text-slate-200 transition-colors">
                Trang chủ
              </Link>
              <ChevronRight className="size-3 text-slate-600" />
              <span className="text-teal-400 font-bold">Cảng Biển &amp; Vận Tải Biển</span>
            </div>

            {/* Maritime Sub-navigation Tabs */}
            <MaritimeSubNav activeTab="tong-quan" />
          </div>

          {/* Hero Titles */}
          <div className="max-w-3xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1 text-xs font-black text-teal-300 shadow-sm shadow-teal-500/10">
                <Activity className="size-3.5 text-teal-400" />
                <span>DỮ LIỆU VẬN HÀNH THỜI GIAN THỰC</span>
              </div>
              {updatedLabel && (
                <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-mono text-slate-300">
                  Cập nhật: {updatedLabel}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
              Cảng Biển &amp; Vận Tải Biển Việt Nam
            </h1>
            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-3xl">
              Theo dõi trọng tải tàu (DWT), lượt tàu cập bến thực tế từ {authorityCount} Cảng vụ Hàng hải và chỉ số cước vận tải biển quốc tế —
              dự phóng sản lượng và doanh thu cổ phiếu cảng biển &amp; đội tàu trước khi BCTC quý công bố 45–90 ngày.
            </p>
          </div>

          {/* Elevated Glass KPI Stat Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-2">
            {/* Card 1: Port Authorities */}
            <div className="group rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 sm:p-5 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-teal-500/40 transition-all hover:-translate-y-0.5">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Anchor className="size-3.5 text-teal-400" />
                  Cảng vụ theo dõi
                </span>
                <span className="size-2 rounded-full bg-teal-400 animate-pulse" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white mt-2 tracking-tight">
                {authorityCount}
              </div>
              <div className="text-[11px] text-teal-400 font-semibold mt-1">
                Từ Quảng Ninh tới Cà Mau
              </div>
            </div>

            {/* Card 2: Calls 30d */}
            <div className="group rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 sm:p-5 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-sky-500/40 transition-all hover:-translate-y-0.5">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Ship className="size-3.5 text-sky-400" />
                  Lượt tàu / 30 ngày
                </span>
                <span className="size-2 rounded-full bg-sky-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-cyan-300 mt-2 tracking-tight">
                {formatCalls(kpis.total_calls_30d)}
              </div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">
                Quét tự động ca điều động
              </div>
            </div>

            {/* Card 3: DWT 30d */}
            <div className="group rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 sm:p-5 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-emerald-500/40 transition-all hover:-translate-y-0.5">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="size-3.5 text-emerald-400" />
                  Tổng DWT / 30 ngày
                </span>
                <span className="size-2 rounded-full bg-emerald-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300 mt-2 tracking-tight">
                {formatDWT(kpis.total_dwt_30d)}
              </div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">
                Trọng tải tàu qua cầu bến
              </div>
            </div>

            {/* Card 4: Tracked Stocks */}
            <div className="group rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 sm:p-5 shadow-xl shadow-black/30 backdrop-blur-sm hover:border-amber-500/40 transition-all hover:-translate-y-0.5">
              <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Layers className="size-3.5 text-amber-400" />
                  Mã cổ phiếu gắn bến
                </span>
                <span className="size-2 rounded-full bg-amber-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-amber-400 mt-2 tracking-tight">
                {kpis.tracked_stocks_count} Mã
              </div>
              <div className="text-[11px] text-amber-300/80 font-semibold mt-1">
                PHP, GMD, HAH, DVP, DXP...
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Layout - YÊU CẦU ĐĂNG NHẬP ĐỂ XEM SỐ LIỆU */}
      <div className="mx-auto max-w-[1600px] px-4 pt-8">
        <AuthGate
          isLoggedIn={isLoggedIn}
          variant="blur"
          blurHeight={360}
          title="Đăng nhập để xem Dữ Liệu Cảng Biển & Vận Tải Biển"
          subtitle={`Tạo tài khoản miễn phí trong 3 giây bằng Google để theo dõi danh mục ${kpis.tracked_stocks_count} mã cổ phiếu cảng biển & vận tải biển, sản lượng DWT và nhật ký tàu cập cảng thời gian thực.`}
          features={[
            `Dữ liệu điều động tàu thực tế từ ${authorityCount} Cảng vụ Hàng hải toàn quốc`,
            `Theo dõi ${kpis.tracked_stocks_count} mã cổ phiếu cảng biển & vận tải (GMD, HAH, PHP, DVP...)`,
            'Biến động chỉ số cước vận tải container, hàng rời và tàu dầu quốc tế',
          ]}
          ctaText="Đăng nhập tài khoản miễn phí"
        >
          <div className="space-y-12">
            {/* Section 1: Stock Grid for Investors */}
            <section className="space-y-4">
              <MaritimeStockGrid stocks={stocks} stocksIntel={stocksCardIntel} />
            </section>

            {/* Teaser Banner: Global Freight Rates Tab */}
            <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30 shrink-0">
                  <Globe2 className="size-5" />
                </span>
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-white">
                    Chỉ Số Cước Vận Tải Biển Quốc Tế 10 Năm (2016 – {currentYear})
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Biến động cước hàng rời (BDI), container viễn dương (Drewry WCI) và tàu dầu (BDTI, BCTI)
                  </p>
                </div>
              </div>
              <Link
                href="/cang-bien/cuoc-van-tai"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 text-slate-950 px-4 py-2 text-xs font-black shadow-md shadow-teal-500/20 hover:brightness-110 transition-all shrink-0"
              >
                <span>Xem Biểu Đồ 10 Năm</span>
                <ChevronRight className="size-4" />
              </Link>
            </div>

            {/* Section 2: Live Port Calls Table (Full Width) */}
            <section className="space-y-4">
              <LivePortCallsTable
                calls={safeLiveCalls}
                trackedTickers={trackedTickers}
                totalCount={isLoggedIn ? allLiveCalls.length : safeLiveCalls.length}
                availableTickers={uniqueCallTickers}
                serverPaginated={isLoggedIn}
                todayIso={todayIso}
              />
            </section>

            {/* Section 3: Port Authorities Summary (Collapsible) */}
            <section className="space-y-4">
              <PortAuthoritiesStrip ports={ports} />
            </section>

            {/* Section 4: Value Proposition & Framework */}
            <section className="rounded-3xl border border-[#1e2430] bg-[#161a22] p-6 sm:p-8 shadow-2xl shadow-black/40">
              <div className="max-w-4xl space-y-5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30">
                    <ShieldCheck className="size-4.5" />
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                    Tại sao Dữ liệu Điều động Tàu thật lại tạo ra Lợi thế Đầu tư?
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div className="rounded-2xl border border-[#1e2430] bg-[#12151c] p-5 space-y-2 hover:border-teal-500/40 transition-colors">
                    <div className="text-sm font-black text-teal-300 flex items-center gap-1.5">
                      <Zap className="size-4 text-teal-400" />
                      <span>1. Tín hiệu sớm hơn BCTC</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      BCTC chỉ xuất hiện sau khi kết thúc quý 45–90 ngày. Trong khi đó, mỗi chuyến tàu cập bến
                      được ghi nhận từng ca điều động thực tế, giúp bạn ước lượng chính xác sản lượng ngay trong quý.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#1e2430] bg-[#12151c] p-5 space-y-2 hover:border-sky-500/40 transition-colors">
                    <div className="text-sm font-black text-sky-300 flex items-center gap-1.5">
                      <Anchor className="size-4 text-sky-400" />
                      <span>2. Bến nước sâu &amp; Giá cước</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Bến nước sâu (Lạch Huyện, Cái Mép) có khung giá dịch vụ bốc dỡ cao hơn 50–80% so với bến sông.
                      Nhận diện tỷ trọng tàu ghé bến nước sâu giúp dự báo biên lợi nhuận gộp bùng nổ.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#1e2430] bg-[#12151c] p-5 space-y-2 hover:border-amber-500/40 transition-colors">
                    <div className="text-sm font-black text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="size-4 text-amber-400" />
                      <span>3. Phân biệt Cảng thuần vs Holding</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Hệ thống phân tách rõ rệt giữa các mã cảng thuần (PHP, DVP, DXP, MIPEC) có doanh thu gắn trực tiếp
                      với từng mét cầu bến và các tập đoàn đa ngành, loại bỏ hoàn toàn nhiễu số liệu.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </AuthGate>
      </div>
    </main>
  </div>
)
}
