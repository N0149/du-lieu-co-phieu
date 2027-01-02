import { Suspense } from 'react'
import type { Metadata } from 'next'
import nextDynamic from 'next/dynamic'
import { BarChart3, TrendingUp } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { AuthGate } from '@/components/auth/AuthGate'
import { getFundsGuestPreview, type FundsGuestPreviewData } from '@/lib/fund-service'

export const revalidate = 900

const FundDashboard = nextDynamic(
  () => import('@/components/funds/fund-dashboard').then((m) => m.FundDashboard),
  {
    loading: () => (
      <div className="space-y-6">
        <div className="h-24 rounded-2xl border border-white/8 bg-[#181C26] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-white/8 bg-[#181C26] animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-2xl border border-white/8 bg-[#181C26] animate-pulse" />
      </div>
    ),
  },
)

export const metadata: Metadata = {
  title: 'Quỹ Đầu Tư Mở - Bóc Tách Khẩu Vị & Top Cổ Phiếu Nắm Giữ',
  description:
    'Theo dõi dòng tiền thông minh (Smart Money) từ hơn 70 quỹ mở Việt Nam (Dragon Capital, VinaCapital, VCBF, SSIAM,...). Thống kê top 10 cổ phiếu, top 10 ngành, so sánh hiệu suất và danh mục nắm giữ.',
  alternates: {
    canonical: '/quy-mo',
  },
  openGraph: {
    title: 'Quỹ Đầu Tư Mở - Dữ Liệu Đầu Tư Cổ Phiếu',
    description:
      'Thống kê danh mục đầu tư, giá NAV và hiệu suất sinh lời của các quỹ mở hàng đầu Việt Nam.',
  },
}

function FundsGuestPreview({ preview }: { preview: FundsGuestPreviewData }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-white/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-400 border border-blue-500/20">
              <BarChart3 className="size-3.5" />
              Smart Money Tracker
            </span>
            <span className="text-xs text-[#8B949E]">
              {preview.totalFunds} Quỹ Mở ({preview.equityCount} CP · {preview.bondCount} TP · {preview.balancedCount} CB) • Cập nhật {preview.formattedDate}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-[#F0F3F6] sm:text-3xl">
            Quỹ Đầu Tư Mở
          </h1>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#181C26] px-3.5 py-2 self-start">
          <TrendingUp className="size-4 text-emerald-400" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#8B949E]">
              Tỷ trọng {preview.top1Industry.industry}
            </div>
            <div className="font-mono text-sm font-bold text-emerald-400">
              {preview.top1Industry.avgWeight.toFixed(2)}% Top 1
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {preview.topStocks.map((item) => (
          <div key={item.symbol} className="rounded-xl border border-white/8 bg-[#181C26] p-3.5">
            <div className="font-mono font-bold text-emerald-400 text-sm">{item.symbol}</div>
            <div className="text-[11px] text-[#9EACB9] truncate">{item.industry}</div>
            <div className="mt-1 text-xs font-mono text-white">
              {item.fundCount} quỹ • TB {item.avgWeight.toFixed(1)}%
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default async function QuyMoPage() {
  const preview = await getFundsGuestPreview()
  const totalFunds = preview.totalFunds

  return (
    <div className="min-h-screen bg-[#111319] text-[#F0F3F6]">
      <SiteHeader />

      <main className="mx-auto max-w-[1600px] px-4 py-8">
        <AuthGate
          variant="blur"
          blurHeight={300}
          skipServerRefresh
          title={`Đăng nhập để xem Dữ Liệu Bóc Tách ${totalFunds} Quỹ Mở & Smart Money`}
          subtitle="Đăng nhập tài khoản miễn phí trong 3 giây bằng Google để theo dõi top holdings, khẩu vị gom mua của Dragon Capital, VinaCapital, SSIAM và so sánh đối đầu các quỹ mở..."
          features={[
            `Theo dõi danh mục nắm giữ & hiệu suất YTD/1Y/3Y của ${totalFunds} quỹ mở lớn nhất Việt Nam`,
            'Top 10 cổ phiếu & Top 10 ngành dẫn đầu tỷ trọng danh mục (bấm lọc quỹ tức thì)',
            'So sánh đối đầu 2 quỹ mở, xem Top 3 Holdings ngay trên bảng và xuất CSV',
          ]}
          ctaText="Đăng nhập tài khoản miễn phí"
          preview={<FundsGuestPreview preview={preview} />}
        >
          <Suspense
            fallback={
              <div className="h-96 rounded-2xl border border-white/8 bg-[#181C26] animate-pulse" />
            }
          >
            <FundDashboard />
          </Suspense>
        </AuthGate>

        <p className="mt-8 text-[11px] leading-relaxed text-[#8B949E]">
          * Ghi chú: Dữ liệu NAV và danh mục tài sản được đồng bộ trực tiếp từ hệ thống công bố dữ liệu quỹ mở Fmarket và
          báo cáo định kỳ của các Công ty Quản lý Quỹ (Dragon Capital, VinaCapital, Vietcombank Fund, SSIAM, Mirae Asset,...).
          Dữ liệu chỉ nhằm mục đích tham khảo và không phải là lời khuyên đầu tư tài chính.
        </p>
      </main>
    </div>
  )
}
