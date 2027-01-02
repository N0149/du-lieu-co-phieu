import { Suspense } from 'react'
import path from 'node:path'
import type { Metadata } from 'next'
import nextDynamic from 'next/dynamic'
import { TrendingUp, TrendingDown, Scale, ArrowUpRight, ArrowDownLeft } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { AuthGate } from '@/components/auth/AuthGate'
import type { TradeBalancePoint } from '@/components/TradeBalanceChart'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { TIER_A_STOCKS } from '@/lib/tier-a-stocks'

export const revalidate = 1800

const CustomsTradeViewer = nextDynamic(
  () => import('@/components/customs-trade-viewer').then((m) => m.CustomsTradeViewer),
  {
    loading: () => (
      <div className="space-y-4">
        <div className="h-12 rounded-xl border border-border bg-card animate-pulse" />
        <div className="h-80 rounded-xl border border-border bg-card animate-pulse" />
        <div className="h-96 rounded-xl border border-border bg-card animate-pulse" />
      </div>
    ),
  },
)

const TRADE_BALANCE_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'customs_trade_balance.json',
)

interface CustomsGuestPreviewData {
  latestLabel: string
  latestExportBn: number
  latestImportBn: number
  latestBalanceBn: number
  latestFdiSharePct: number
  totalPeriods: number
  tradeBalance: TradeBalancePoint[]
  recentMonths: Array<{
    label: string
    exportBn: number
    importBn: number
    balanceBn: number
  }>
}

function getCustomsGuestPreview(): CustomsGuestPreviewData {
  const rawAll = readLiveJsonFile<TradeBalancePoint[]>(TRADE_BALANCE_PATH, [], 30_000)
  const all = Array.isArray(rawAll) ? rawAll : []
  const months = all
    .filter((p) => p?.period_type === 'THANG')
    .sort((a, b) => String(a.period_date).localeCompare(String(b.period_date)))

  const latest = months[months.length - 1]
  const expBn = latest ? Number((latest.export / 1e9).toFixed(2)) : 0
  const impBn = latest ? Number((latest.import / 1e9).toFixed(2)) : 0
  const balBn = latest ? Number((latest.balance / 1e9).toFixed(2)) : 0
  const fdiPct =
    latest && latest.export > 0 ? Number(((latest.export_fdi / latest.export) * 100).toFixed(1)) : 0

  return {
    latestLabel: latest?.label || 'Mới nhất',
    latestExportBn: expBn,
    latestImportBn: impBn,
    latestBalanceBn: balBn,
    latestFdiSharePct: fdiPct,
    totalPeriods: all.length,
    tradeBalance: all,
    recentMonths: months.slice(-6).reverse().map((m) => ({
      label: m.label,
      exportBn: Number((m.export / 1e9).toFixed(2)),
      importBn: Number((m.import / 1e9).toFixed(2)),
      balanceBn: Number((m.balance / 1e9).toFixed(2)),
    })),
  }
}

function CustomsGuestPreview({ preview }: { preview: CustomsGuestPreviewData }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Xuất khẩu {preview.latestLabel}</span>
            <ArrowUpRight className="size-3.5 text-emerald-500" />
          </div>
          <div className="mt-1 font-mono text-2xl font-black text-emerald-500">
            ${preview.latestExportBn.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Nhập khẩu {preview.latestLabel}</span>
            <ArrowDownLeft className="size-3.5 text-sky-500" />
          </div>
          <div className="mt-1 font-mono text-2xl font-black text-sky-500">
            ${preview.latestImportBn.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Cán cân thương mại</span>
            {preview.latestBalanceBn >= 0 ? (
              <TrendingUp className="size-3.5 text-emerald-500" />
            ) : (
              <TrendingDown className="size-3.5 text-rose-500" />
            )}
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-black ${
              preview.latestBalanceBn >= 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            {preview.latestBalanceBn >= 0 ? '+' : ''}$
            {preview.latestBalanceBn.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tỷ trọng khối FDI (XK)</span>
            <Scale className="size-3.5 text-amber-500" />
          </div>
          <div className="mt-1 font-mono text-2xl font-black text-amber-500">
            {preview.latestFdiSharePct}%
          </div>
        </div>
      </div>

      {preview.recentMonths.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Cán cân Xuất Nhập Khẩu 6 Tháng Gần Nhất (Tỷ USD)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {preview.recentMonths.map((m) => (
              <div key={m.label} className="rounded-lg border border-border/60 bg-background/60 p-2.5 text-xs font-mono">
                <div className="font-sans font-semibold text-foreground">{m.label}</div>
                <div className="mt-1 text-emerald-500">XK: ${m.exportBn} tỷ</div>
                <div className="text-sky-500">NK: ${m.importBn} tỷ</div>
                <div className={m.balanceBn >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                  CC: {m.balanceBn >= 0 ? '+' : ''}${m.balanceBn} tỷ
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export const metadata: Metadata = {
  title: 'Thống Kê Xuất Nhập Khẩu - Phân Tích Chuyên Sâu Cổ Phiếu',
  description:
    `Số liệu thống kê xuất nhập khẩu hàng hóa Việt Nam theo kỳ/tháng/quý (nguồn Tổng cục Hải quan) — ma trận so sánh mặt hàng, cán cân thương mại và hồ sơ chuỗi giá trị ${TIER_A_STOCKS.length} cổ phiếu niêm yết.`,
  alternates: {
    canonical: '/xuat-nhap-khau',
  },
}

export default async function XuatNhapKhauPage() {
  const preview = getCustomsGuestPreview()
  const tierACount = TIER_A_STOCKS.length

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        {/* Page heading */}
        <div className="mb-5 flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-widest text-primary">
              Dữ liệu · Thống kê Hải quan
            </p>
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground lg:text-3xl">
              Thống Kê Xuất Nhập Khẩu
            </h1>
            <p className="mt-2 max-w-3xl text-pretty text-sm text-muted-foreground">
              Số liệu xuất nhập khẩu hàng hóa theo kỳ 15 ngày / tháng / quý của Tổng cục Hải quan Việt Nam, liên kết chuỗi giá trị {tierACount} mã cổ phiếu niêm yết.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-500 self-start sm:self-auto">
            <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Kỳ mới nhất: {preview.latestLabel} · Tổng cục Hải quan VN</span>
          </div>
        </div>

        <AuthGate
          variant="blur"
          blurHeight={380}
          skipServerRefresh
          title="Mở khóa Thống Kê Hải Quan & Chuỗi Giá Trị Cổ Phiếu"
          subtitle={`Đăng nhập tài khoản miễn phí để xem ma trận xuất nhập khẩu theo tháng/quý, cán cân thương mại ${preview.totalPeriods} kỳ và hồ sơ chuỗi giá trị ${tierACount} mã niêm yết.`}
          features={[
            'Ma trận xuất nhập khẩu chi tiết theo tháng/quý/kỳ 15 ngày & Top mặt hàng tăng trưởng YoY',
            'Biểu đồ Cán cân thương mại Tổng thể, Trong nước vs FDI từ Tổng cục Hải quan',
            `Bóc tách chuỗi giá trị liên kết trực tiếp với ${tierACount} cổ phiếu xuất nhập khẩu`,
          ]}
          ctaText="Đăng nhập để xem dữ liệu xuất nhập khẩu"
          preview={<CustomsGuestPreview preview={preview} />}
        >
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-card p-12 text-sm text-muted-foreground">
                Đang khởi tạo dữ liệu thống kê xuất nhập khẩu…
              </div>
            }
          >
            <CustomsTradeViewer tradeBalanceData={preview.tradeBalance} />
          </Suspense>
        </AuthGate>

        <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground">
          Ghi chú: Số liệu thống kê sơ bộ theo kỳ báo cáo (SO_BO) — có thể thay đổi khi có số
          chính thức. Đơn vị: Lượng theo ĐVT của từng mặt hàng; Trị giá tính bằng USD.
        </p>
      </main>
    </div>
  )
}
