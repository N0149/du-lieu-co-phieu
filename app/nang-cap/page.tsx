import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { PricingClient } from '@/components/pricing/PricingClient'

export const metadata: Metadata = {
  title: 'Bảng Giá & Quyền Lợi Hội Viên VIP | Dữ Liệu Đầu Tư',
  description:
    'So sánh chi tiết 3 phân tầng Khách, Thành viên miễn phí và Hội viên VIP (95k/tháng, 495k/6 tháng, 890k/năm) trên Dữ Liệu Đầu Tư.',
  alternates: {
    canonical: '/nang-cap',
  },
}

export default function NangCapPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11] text-[#F0F3F6]">
      <SiteHeader />
      <main className="flex-1">
        <PricingClient />
      </main>
    </div>
  )
}
