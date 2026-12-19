import React, { Suspense } from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { ChevronRight, Fish, TrendingUp } from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { AuthGate } from '@/components/auth/AuthGate';
import { getLiveSeafoodBundle, type LiveSeafoodBundle } from '@/lib/thuy-san-server';

export const revalidate = 600;

const ThuySanDashboard = nextDynamic(
  () => import('@/components/thuy-san/ThuySanDashboard').then((m) => m.ThuySanDashboard),
  {
    loading: () => (
      <div className="mx-auto max-w-[1600px] px-4 py-8">
        <div className="h-96 w-full rounded-2xl border border-white/5 bg-[#141822] animate-pulse" />
      </div>
    ),
  },
);

export const metadata: Metadata = {
  title: 'Ngành Thủy Sản VASEP & Kết Quả Kinh Doanh 12 Cổ Phiếu | Dữ Liệu Cổ Phiếu',
  description:
    'Hệ thống dữ liệu ngành Thủy sản kết nối VASEP: Bóc tách kim ngạch xuất khẩu 11 tháng đầu năm, diễn biến giá nguyên liệu hàng tuần, thị giá – định giá đồng bộ trực tiếp và BCTC hợp nhất 12 cổ phiếu niêm yết.',
  alternates: { canonical: '/thuy-san' },
};

function SeafoodGuestPreview({ bundle }: { bundle: LiveSeafoodBundle }) {
  const { macroOverview, weeklyPrices, stocks, latestPeriodLabel } = bundle;
  const latestWeek = weeklyPrices[0];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Xuất Khẩu {macroOverview.periodLabel}</span>
            <span className="flex items-center text-emerald-400 font-semibold text-[11px]">
              <TrendingUp className="size-3 mr-0.5" /> +{macroOverview.growthYtdYoY}%
            </span>
          </div>
          <div className="mt-1.5 text-xl font-black text-white">
            {macroOverview.totalExportBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="text-xs text-slate-400">Cá Tra {macroOverview.periodLabel}</div>
          <div className="mt-1.5 text-xl font-black text-cyan-400">
            {macroOverview.pangasiusYtdBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="text-xs text-slate-400">Tôm Xuất Khẩu {macroOverview.periodLabel}</div>
          <div className="mt-1.5 text-xl font-black text-emerald-400">
            {macroOverview.shrimpYtdBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="text-xs text-slate-400">Giá Cá Tra Nguyên Liệu</div>
          <div className="mt-1.5 text-xl font-black text-amber-400">
            {latestWeek ? `${(latestWeek.pangasius_white_meat / 1000).toFixed(1)}k đ/kg` : '—'}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <div className="text-xs text-emerald-300">BCTC {latestPeriodLabel}</div>
          <div className="mt-1.5 text-xl font-black text-emerald-400">{stocks.length} cổ phiếu</div>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#141721] p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stocks.slice(0, 4).map((s) => (
          <div key={s.ticker} className="rounded-lg border border-white/5 bg-[#0e1118] p-3">
            <div className="font-black text-emerald-400 text-sm">{s.ticker}</div>
            <div className="text-[11px] text-slate-400 truncate">{s.name}</div>
            <div className="mt-1 text-xs font-mono text-white">P/E: {s.pe}x</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function ThuySanPage() {
  const bundle = await getLiveSeafoodBundle();
  const { stocks, weeklyPrices, sectorStats, macroOverview, latestPeriodLabel, priceUpdatedLabel, bctcSourceLabel } =
    bundle;

  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-[#F0F3F6] selection:bg-emerald-500 selection:text-slate-950">
      <SiteHeader />

      <main className="flex-1 pb-24">
        {/* Hero Banner with Oceanic Gradient Glow */}
        <div className="relative border-b border-[#1e2430] bg-gradient-to-b from-[#0f1218] via-[#141824] to-[#0f1218] py-8 sm:py-12 overflow-hidden">
          <div className="absolute top-0 left-1/4 -translate-x-1/2 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute top-12 right-1/4 translate-x-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-950/20 via-transparent to-transparent pointer-events-none" />

          <div className="mx-auto max-w-[1600px] px-4 relative z-10 space-y-6 sm:space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2430] pb-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Link href="/" className="hover:text-slate-200 transition-colors">
                  Trang chủ
                </Link>
                <ChevronRight className="size-3 text-slate-600" />
                <span className="text-emerald-400 font-bold">Thủy Sản &amp; VASEP</span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-emerald-400">
                  <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {bctcSourceLabel} • {priceUpdatedLabel}
                </span>
              </div>
            </div>

            <div className="max-w-4xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-black text-emerald-400 shadow-sm shadow-emerald-500/10">
                <Fish className="size-3.5" />
                <span>
                  VASEP {macroOverview.periodLabel} &amp; BCTC CHÍNH THỨC {latestPeriodLabel}
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
                Dữ Liệu Thủy Sản &amp; Kết Quả Kinh Doanh {stocks.length} Cổ Phiếu Niêm Yết
              </h1>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-3xl">
                Bóc tách số liệu kim ngạch xuất khẩu {macroOverview.periodLabel}, diễn biến giá nguyên liệu hàng tuần từ VASEP,
                đồng bộ thị giá – P/E – vốn hóa trực tiếp cùng BCTC hợp nhất {latestPeriodLabel} của {stocks.length} cổ phiếu tiêu biểu:{' '}
                <strong className="text-white">VHC</strong>, <strong className="text-white">ANV</strong>,{' '}
                <strong className="text-white">FMC</strong>, <strong className="text-white">MPC</strong>,{' '}
                <strong className="text-white">IDI</strong>, <strong className="text-emerald-400">CAT</strong>,{' '}
                <strong className="text-emerald-400">ABT</strong>, <strong className="text-emerald-400">CMX</strong>,{' '}
                <strong className="text-emerald-400">CCA</strong>, <strong className="text-emerald-400">KHS</strong>,{' '}
                <strong className="text-emerald-400">AAM</strong>, <strong className="text-emerald-400">ACL</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Main Interactive Dashboard */}
        <div className="mx-auto max-w-[1600px] px-4 py-8">
          <AuthGate
            variant="blur"
            blurHeight={380}
            title="Mở khóa Dữ Liệu Thủy Sản VASEP & Giá Nguyên Liệu Tuần"
            subtitle="Đăng nhập tài khoản miễn phí để xem biến động giá cá tra, tôm và so sánh kết quả kinh doanh 12 cổ phiếu thủy sản."
            features={[
              'Diễn biến giá nguyên liệu hàng tuần (cá tra, tôm, nghêu)',
              'So sánh chi tiết biên lợi nhuận & xuất khẩu 12 cổ phiếu',
              'Đăng nhập tức thì bằng tài khoản Google',
            ]}
            ctaText="Đăng nhập để xem dữ liệu thủy sản"
            preview={<SeafoodGuestPreview bundle={bundle} />}
          >
            <Suspense
              fallback={
                <div className="h-96 w-full rounded-2xl border border-white/5 bg-[#141822] animate-pulse" />
              }
            >
              <ThuySanDashboard
                stocks={stocks}
                weeklyPrices={weeklyPrices}
                sectorStats={sectorStats}
                macroOverview={macroOverview}
                latestPeriodLabel={latestPeriodLabel}
                priceUpdatedLabel={priceUpdatedLabel}
                bctcSourceLabel={bctcSourceLabel}
              />
            </Suspense>
          </AuthGate>
        </div>
      </main>
    </div>
  );
}
