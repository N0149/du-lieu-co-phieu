import { Suspense } from 'react'
import type { Metadata } from 'next'
import { BarChart3, TrendingUp } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { FundDashboard } from '@/components/funds/fund-dashboard'
import { AuthGate } from '@/components/auth/AuthGate'
import { getFundsSnapshot } from '@/lib/fund-service'
import type { FundSnapshotData } from '@/lib/funds-types'

export const revalidate = 900

export const metadata: Metadata = {
  title: 'Quỹ Đầu Tư Mở - Bóc Tách Khẩu Vị & Top Cổ Phiếu Nắm Giữ',
  description:
    'Theo dõi dòng tiền thông minh (Smart Money) từ hơn 70 quỹ mở Việt Nam (Dragon Capital, VinaCapital, VCBF, SSIAM,...). Thống kê top 10 cổ phiếu và nhóm ngành được gom mua nhiều nhất.',
  alternates: {
    canonical: '/quy-mo',
  },
  openGraph: {
    title: 'Quỹ Đầu Tư Mở - Dữ Liệu Đầu Tư Cổ Phiếu',
    description:
      'Thống kê danh mục đầu tư, giá NAV và hiệu suất sinh lời của các quỹ mở hàng đầu Việt Nam.',
  },
}

function FundsGuestPreview({ snapshot }: { snapshot: FundSnapshotData }) {
  const top1Industry = snapshot.topIndustries[0] || { industry: 'Ngân hàng', avgWeight: 25 }
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-white/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-400 border border-blue-500/20">
              <BarChart3 className="size-3.5" />
              Smart Money Tracker
            </span>
            <span className="text-xs text-[#8B949E]">
              {snapshot.funds.length} Quỹ Mở • Cập nhật {snapshot.formattedDate}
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
              Tỷ trọng {top1Industry.industry}
            </div>
            <div className="font-mono text-sm font-bold text-emerald-400">
              {top1Industry.avgWeight.toFixed(2)}% Top 1
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {snapshot.topStocks.slice(0, 5).map((item) => (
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
  const snapshotData = await getFundsSnapshot()
  const totalFunds = snapshotData.funds.length

  return (
    <div className="min-h-screen bg-[#111319] text-[#F0F3F6]">
      <SiteHeader />

      <main className="mx-auto max-w-[1600px] px-4 py-8">
        <AuthGate
          variant="blur"
          blurHeight={300}
          title={`Đăng nhập để xem Dữ Liệu Bóc Tách ${totalFunds} Quỹ Mở & Smart Money`}
          subtitle="Đăng nhập tài khoản miễn phí trong 3 giây bằng Google để theo dõi top holdings, khẩu vị gom mua/bán ròng của Dragon Capital, VinaCapital, SSIAM..."
          features={[
            `Theo dõi danh mục nắm giữ của ${totalFunds} quỹ mở lớn nhất Việt Nam`,
            'Top 10 cổ phiếu & ngành dẫn đầu tỷ trọng danh mục cập nhật định kỳ',
            'Tra cứu chi tiết danh mục tài sản, hiệu suất YTD/1Y/3Y và xuất CSV',
          ]}
          ctaText="Đăng nhập tài khoản miễn phí"
          preview={<FundsGuestPreview snapshot={snapshotData} />}
        >
          <Suspense
            fallback={
              <div className="h-96 rounded-2xl border border-white/8 bg-[#181C26] animate-pulse" />
            }
          >
            <FundDashboard initialData={snapshotData} />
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
