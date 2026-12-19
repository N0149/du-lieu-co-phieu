import React, { Suspense } from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { ChevronRight, Zap, Waves, Activity, Gauge, Compass } from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { AuthGate } from '@/components/auth/AuthGate';
import { getPowerDashboardBundle, type PowerDashboardBundle } from '@/lib/nganh-dien-live-service';

export const revalidate = 300;

const NganhDienDashboard = nextDynamic(
  () => import('@/components/nganh-dien/NganhDienDashboard').then((m) => m.NganhDienDashboard),
  {
    loading: () => (
      <div className="mx-auto max-w-[1600px] px-4 py-8">
        <div className="h-96 w-full rounded-2xl border border-white/5 bg-[#141822] animate-pulse" />
      </div>
    ),
  },
);

export const metadata: Metadata = {
  title: 'Dữ Liệu Ngành Điện NSMO & EAV | Kết Quả & Triển Vọng 36 Cổ Phiếu | Dữ Liệu Cổ Phiếu',
  description:
    'Hệ thống giám sát dữ liệu ngành Điện kết nối dữ liệu điều độ NSMO và thủy văn hồ chứa EAV: Giám sát giá cận biên thị trường SMP 48 chu kỳ, quan trắc 16 hồ thủy điện trọng điểm và dữ liệu KQKD 36 cổ phiếu điện (POW, PGV, NT2, QTP, HND, PPC, BTP, NBP, VSH, TMP, SHP, SJD, SBA, TBC, GHC, DRL, VPD, VCP, HJS, NED, SEB, EIC, BSA, REE, GEG, HDG, TTA, SBH, HPD, GSM, SJE, SD9, SD3, TV1, S55, SDT).',
  alternates: { canonical: '/nganh-dien' },
};

function PowerGuestPreview({ bundle }: { bundle: PowerDashboardBundle }) {
  const hydroFuel =
    bundle.fuelDistribution.find((f: any) => String(f.fuel || f.category || '').includes('Thủy điện')) || {
      percentage: 16.6,
      generationMWh: 171661,
    };
  const coalFuel =
    bundle.fuelDistribution.find((f: any) =>
      String(f.fuel || f.category || '')
        .toLowerCase()
        .includes('than'),
    ) || { percentage: 54.3 };
  const peakSmp =
    bundle.smp.length > 0
      ? [...bundle.smp].sort(
          (a: any, b: any) => (b.smpHT ?? b.smpAvg ?? 0) - (a.smpHT ?? a.smpAvg ?? 0),
        )[0]
      : { smpHT: 2153, time: '19:00' };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#161a23] p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Zap className="size-3.5 text-amber-400" /> Danh mục theo dõi
          </span>
          <div className="mt-1 text-2xl font-black text-white">{bundle.stocks.length} mã</div>
          <span className="text-[10px] text-slate-500">Bao phủ HOSE, HNX &amp; UPCoM</span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#161a23] p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Waves className="size-3.5 text-cyan-400" /> Hồ chứa thủy điện
          </span>
          <div className="mt-1 text-2xl font-black text-cyan-400">{bundle.reservoirs.length} hồ</div>
          <span className="text-[10px] text-slate-500">Liên kết bậc thang hạ lưu EAV</span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#161a23] p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Activity className="size-3.5 text-emerald-400" /> Thủy điện &amp; Than
          </span>
          <div className="mt-1 text-2xl font-black text-emerald-400">
            {hydroFuel.percentage ?? hydroFuel.sharePercent ?? 0}%
          </div>
          <span className="text-[10px] text-slate-500">
            Nhiệt điện Than: {coalFuel.percentage ?? coalFuel.sharePercent ?? 0}%
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#161a23] p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Gauge className="size-3.5 text-purple-400" /> Giá SMP Đỉnh Tối
          </span>
          <div className="mt-1 text-2xl font-black text-purple-400">
            {(peakSmp.smpHT ?? peakSmp.smpAvg ?? 0).toLocaleString('vi-VN')} đ
          </div>
          <span className="text-[10px] text-slate-500">Khung {peakSmp.time}</span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#161a23] p-4 col-span-2 sm:col-span-1">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Compass className="size-3.5 text-amber-400" /> Phụ tải Pmax
          </span>
          <div className="mt-1 text-2xl font-black text-amber-400">
            {bundle.systemSummary.pMaxMW.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MW
          </div>
          <span className="text-[10px] text-slate-500">
            A ngày: {bundle.systemSummary.totalGenerationMillionKWh.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr kWh
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#161a23] p-6 space-y-3">
        <div className="h-4 w-56 rounded bg-white/10" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {bundle.stocks.slice(0, 6).map((s) => (
            <div key={s.ticker} className="rounded-lg border border-white/5 bg-[#0f1218] p-3 flex items-center justify-between">
              <div>
                <div className="font-bold text-white text-sm">{s.ticker}</div>
                <div className="text-[11px] text-slate-400">{s.category}</div>
              </div>
              <div className="text-right font-mono text-xs text-amber-400 font-bold">
                {s.totalCapacityMW.toLocaleString('vi-VN')} MW
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function NganhDienPage() {
  const initialBundle = await getPowerDashboardBundle();

  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-[#F0F3F6] selection:bg-amber-500 selection:text-slate-950">
      <SiteHeader />

      <main className="flex-1 pb-24">
        {/* Hero Banner with Energy Amber/Cyan Glow */}
        <div className="relative border-b border-[#1e2430] bg-gradient-to-b from-[#0f1218] via-[#151926] to-[#0f1218] py-8 sm:py-12 overflow-hidden">
          <div className="absolute top-0 left-1/4 -translate-x-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute top-12 right-1/4 translate-x-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-950/20 via-transparent to-transparent pointer-events-none" />

          <div className="mx-auto max-w-[1600px] px-4 relative z-10 space-y-6 sm:space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2430] pb-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Link href="/" className="hover:text-slate-200 transition-colors">
                  Trang chủ
                </Link>
                <ChevronRight className="size-3 text-slate-600" />
                <span className="text-amber-400 font-bold">Ngành Điện &amp; Dữ Liệu NSMO - EAV</span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <span className="flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-amber-400">
                  <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
                  Dữ Liệu Điều Độ NSMO &amp; Hồ Chứa EAV
                </span>
              </div>
            </div>

            <div className="max-w-4xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-black text-amber-400 shadow-sm shadow-amber-500/10">
                <Zap className="size-3.5" />
                <span>CHỈ BÁO SỚM KẾT QUẢ KINH DOANH TỪ HỆ THỐNG ĐIỀU ĐỘ &amp; THỦY VĂN HỒ CHỨA</span>
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
                Dữ Liệu Ngành Điện &amp; Kết Quả Kinh Doanh 36 Cổ Phiếu Niêm Yết
              </h1>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-3xl">
                Bóc tách trực tiếp số liệu điều độ từ <strong className="text-white">NSMO</strong> (sản lượng phát theo loại hình, sản lượng theo chủ đầu tư, giá cận biên SMP 48 chu kỳ)
                và dữ liệu thủy văn 16 hồ chứa trọng điểm từ <strong className="text-white">EAV / EVN</strong>.
                Giám sát chính xác từng nhà máy và liên kết bậc thang hạ lưu của 36 cổ phiếu điện:{' '}
                <strong className="text-white">POW</strong>, <strong className="text-white">PGV</strong>,{' '}
                <strong className="text-white">NT2</strong>, <strong className="text-white">QTP</strong>,{' '}
                <strong className="text-white">HND</strong>, <strong className="text-white">PPC</strong>,{' '}
                <strong className="text-white">VSH</strong>, <strong className="text-white">TMP</strong>,{' '}
                <strong className="text-white">REE</strong>, <strong className="text-white">HDG</strong>,{' '}
                <strong className="text-white">SBH</strong>, <strong className="text-white">BSA</strong>,{' '}
                <strong className="text-white">DRL</strong>, <strong className="text-white">VPD</strong>...
              </p>
            </div>
          </div>
        </div>

        {/* Main Interactive Dashboard */}
        <div className="mx-auto max-w-[1600px] px-4 py-8">
          <AuthGate
            variant="blur"
            blurHeight={380}
            title="Mở khóa Giám Sát Điều Độ NSMO & Thủy Văn 16 Hồ Chứa"
            subtitle="Đăng nhập tài khoản miễn phí để xem giá cận biên SMP 48 chu kỳ, sản lượng phát điện và số liệu thủy văn 16 hồ thủy điện."
            features={[
              'Giám sát giá điện cận biên SMP 48 chu kỳ & cơ cấu nguồn NSMO',
              'Số liệu mực nước & lưu lượng về của 16 hồ thủy điện trọng điểm',
              'Đăng nhập nhanh 1-click bằng Google',
            ]}
            ctaText="Đăng nhập để xem dữ liệu ngành điện"
            preview={<PowerGuestPreview bundle={initialBundle} />}
          >
            <Suspense
              fallback={
                <div className="h-96 w-full rounded-2xl border border-white/5 bg-[#141822] animate-pulse" />
              }
            >
              <NganhDienDashboard initialBundle={initialBundle} />
            </Suspense>
          </AuthGate>
        </div>
      </main>
    </div>
  );
}
