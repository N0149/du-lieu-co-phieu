import React, { Suspense } from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { ChevronRight, Fish, TrendingUp } from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { AuthGate } from '@/components/auth/AuthGate';
import {
  getSeafoodGuestPreviewBundle,
  type SeafoodGuestPreviewBundle,
} from '@/lib/thuy-san-server';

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
  title: 'Ngành Thủy Sản VASEP & Hải Quan | Kết Quả Kinh Doanh 14 Cổ Phiếu | Dữ Liệu Cổ Phiếu',
  description:
    'Hệ thống dữ liệu ngành Thủy sản kết nối Hải quan Việt Nam & VASEP: Biểu đồ xuất khẩu thủy sản 24 tháng, diễn biến giá cá tra - tôm hàng tuần, giá thức ăn thủy sản (đậu tương, ngô, lúa mì), cước container Drewry WCI live, P/E thực tế trừ KTPL và BCTC hợp nhất 14 cổ phiếu niêm yết (VHC, ANV, FMC, MPC, IDI, CAT, ABT, CMX, CCA, KHS, AAM, ACL, SEA, SJ1).',
  alternates: { canonical: '/thuy-san' },
};

function SeafoodGuestPreview({ preview }: { preview: SeafoodGuestPreviewBundle }) {
  const { macroOverview, latestPeriodLabel, totalStocks, latestPangasiusPrice, latestPriceDate, previewStocks } =
    preview;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Xuất Khẩu {macroOverview.periodLabel}</span>
            <span className="flex items-center text-emerald-400 font-semibold text-[11px]">
              <TrendingUp className="size-3 mr-0.5" /> {macroOverview.growthYtdYoY > 0 ? '+' : ''}
              {macroOverview.growthYtdYoY}%
            </span>
          </div>
          <div className="mt-1.5 text-xl font-black text-white">
            {macroOverview.totalExportBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="text-xs text-slate-400">Cá Tra ({macroOverview.vasepPeriodLabel})</div>
          <div className="mt-1.5 text-xl font-black text-cyan-400">
            {macroOverview.pangasiusYtdBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="text-xs text-slate-400">Tôm Xuất Khẩu ({macroOverview.vasepPeriodLabel})</div>
          <div className="mt-1.5 text-xl font-black text-emerald-400">
            {macroOverview.shrimpYtdBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5">
          <div className="text-xs text-slate-400">Giá Cá Tra ({latestPriceDate})</div>
          <div className="mt-1.5 text-xl font-black text-amber-400">
            {latestPangasiusPrice ? `${(latestPangasiusPrice / 1000).toFixed(1)}k đ/kg` : '—'}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <div className="text-xs text-emerald-300">BCTC {latestPeriodLabel}</div>
          <div className="mt-1.5 text-xl font-black text-emerald-400">{totalStocks} cổ phiếu</div>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#141721] p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {previewStocks.map((s) => (
          <div key={s.ticker} className="rounded-lg border border-white/5 bg-[#0e1118] p-3">
            <div className="font-black text-emerald-400 text-sm">{s.ticker}</div>
            <div className="text-[11px] text-slate-400 truncate">{s.name}</div>
            <div className="mt-1 text-xs font-mono text-white">
              P/E thực: {s.peAdjusted ?? s.pe}x
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function ThuySanPage() {
  const preview = await getSeafoodGuestPreviewBundle();
  const { totalStocks, macroOverview, latestPeriodLabel, priceUpdatedLabel, bctcSourceLabel } = preview;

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
                  HẢI QUAN VN &amp; VASEP {macroOverview.periodLabel} · BCTC CHÍNH THỨC {latestPeriodLabel}
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
                Dữ Liệu Thủy Sản &amp; Kết Quả Kinh Doanh {totalStocks} Cổ Phiếu Niêm Yết
              </h1>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-3xl">
                Kết nối trực tiếp số liệu xuất khẩu thủy sản theo tháng từ <strong className="text-white">Tổng cục Hải quan Việt Nam</strong>,
                giá nguyên liệu thức ăn (đậu tương, ngô, lúa mì), cước container <strong className="text-white">Drewry WCI</strong> live,
                bảng giá nguyên liệu tuần VASEP và BCTC hợp nhất {latestPeriodLabel} + P/E thực tế trừ KTPL của {totalStocks} cổ phiếu:{' '}
                <strong className="text-white">VHC</strong>, <strong className="text-white">ANV</strong>,{' '}
                <strong className="text-white">FMC</strong>, <strong className="text-white">MPC</strong>,{' '}
                <strong className="text-white">IDI</strong>, <strong className="text-emerald-400">SEA</strong>,{' '}
                <strong className="text-emerald-400">SJ1</strong>, <strong className="text-emerald-400">CAT</strong>,{' '}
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
            skipServerRefresh
            title="Mở khóa Dữ Liệu Thủy Sản Hải Quan, VASEP & 14 Cổ Phiếu"
            subtitle="Đăng nhập tài khoản miễn phí để xem biểu đồ xuất khẩu 24 tháng, giá nguyên liệu thức ăn, cước Drewry WCI live và định giá P/E trừ KTPL của 14 cổ phiếu thủy sản."
            features={[
              'Biểu đồ kim ngạch xuất khẩu thủy sản 24 tháng chính thức từ Hải quan VN',
              'Giá thức ăn thủy sản live (Đậu tương, Khô đậu tương, Ngô) & Cước container Drewry WCI',
              'So sánh BCTC, biên gộp, cổ tức & P/E thực tế trừ KTPL của 14 cổ phiếu thủy sản',
            ]}
            ctaText="Đăng nhập để xem dữ liệu thủy sản"
            preview={<SeafoodGuestPreview preview={preview} />}
          >
            <Suspense
              fallback={
                <div className="h-96 w-full rounded-2xl border border-white/5 bg-[#141822] animate-pulse" />
              }
            >
              <ThuySanDashboard />
            </Suspense>
          </AuthGate>
        </div>
      </main>
    </div>
  );
}
