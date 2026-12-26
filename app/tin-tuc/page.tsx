import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { NewsDashboard } from '@/components/news/news-dashboard'
import { loadNewsPageInitialData } from '@/lib/news-page-loader'

// ISR 5 phút trên VPS: không dùng cookies()/searchParams trên Server Component để trang tải tức thì < 30ms
export const revalidate = 300

export const metadata: Metadata = {
  title: 'Tổng Hợp Tin Tức Thị Trường & Công Bố Doanh Nghiệp Mới Nhất',
  description:
    'Cổng tổng hợp tin tức tài chính, kinh tế vĩ mô và doanh nghiệp niêm yết theo thời gian thực từ Stockbiz, Tin Nhanh CK, Vietstock, Vietnambiz, VnEconomy, CafeF, VietnamFinance. Tự động bóc tách mã cổ phiếu & biến động giá.',
  alternates: {
    canonical: '/tin-tuc',
  },
  openGraph: {
    title: 'Tổng Hợp Tin Tức Thị Trường & Công Bố Doanh Nghiệp | Dữ Liệu Đầu Tư',
    description:
      'Dòng tin trực tiếp cập nhật liên tục từ các nguồn báo tài chính hàng đầu: Stockbiz, Tin Nhanh CK, Vietstock, CafeF, VnEconomy, Vietnambiz. Bóc tách mã cổ phiếu và giá realtime.',
    url: '/tin-tuc',
    type: 'website',
  },
}

export default async function NewsPage() {
  const {
    initialNews,
    initialDisclosures,
    initialInsiderActions,
    initialTrending,
    stockPriceMap,
    initialServerUpdatedAt,
  } = await loadNewsPageInitialData(3500)

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11]">
      <SiteHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="flex h-96 items-center justify-center text-xs text-[#8B98A5]">
              Đang tải dòng tin tức &amp; công bố thông tin 3 sàn...
            </div>
          }
        >
          <NewsDashboard
            initialNews={initialNews}
            initialDisclosures={initialDisclosures}
            initialInsiderActions={initialInsiderActions}
            initialTrending={initialTrending}
            stockPriceMap={stockPriceMap}
            initialServerUpdatedAt={initialServerUpdatedAt}
          />
        </Suspense>
      </main>
    </div>
  )
}
