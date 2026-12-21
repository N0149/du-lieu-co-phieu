import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { WiDataScreener } from '@/components/widata-screener'
import {
  getEnrichedScreenerStocks,
  prepareClientScreenerStocks,
} from '@/lib/screener-data-service'

export const metadata: Metadata = {
  title: 'Bộ Lọc Cổ Phiếu Chuyên Sâu · Sàng Lọc 1.560+ Mã Toàn Thị Trường',
  description:
    'Bộ lọc cổ phiếu chuyên sâu, sàng lọc 1.560+ mã (HOSE, HNX, UPCOM) theo định giá P/E, P/B, ROE, dòng tiền, tăng trưởng lợi nhuận và tín hiệu kỹ thuật.',
  alternates: {
    canonical: '/bo-loc',
  },
}

export const revalidate = 300 // Revalidate mỗi 5 phút để luôn đồng bộ giá/chỉ số mới trong phiên

export default function BoLocPage() {
  // Lấy dữ liệu đã làm giàu từ RAM cache (0ms), chỉ nhúng top 30 mã vốn hóa lớn nhất vào SSR HTML
  // để cắt giảm dung lượng trang từ ~3MB xuống <200KB (hiển thị tức thì 0ms & tối ưu SEO).
  // Toàn bộ 1.560+ mã (và chỉ số đặc quyền VIP nếu đủ quyền) sẽ tự động đồng bộ qua /api/screener/stocks.
  const allPublicStocks = prepareClientScreenerStocks(getEnrichedScreenerStocks(), false)
  const initialPreviewStocks = [...allPublicStocks]
    .sort((a, b) => (b.marketCap ?? -1) - (a.marketCap ?? -1))
    .slice(0, 30)

  return (
    <div className="min-h-screen bg-[#0f1218] text-foreground flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        <WiDataScreener
          initialStocks={initialPreviewStocks}
          initialTotalCount={allPublicStocks.length}
        />
      </main>

      <div className="border-t border-white/10 bg-[#121620] px-4 py-3 text-center text-[11px] text-muted-foreground">
        Hệ thống Bộ lọc Cổ phiếu Chuyên Sâu · Dữ liệu cập nhật từ các Sở Giao dịch Chứng khoán HOSE, HNX, UPCOM và BCTC doanh nghiệp niêm yết.
      </div>
    </div>
  )
}
