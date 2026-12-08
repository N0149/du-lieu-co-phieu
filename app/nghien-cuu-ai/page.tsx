import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { NghienCuuAiExplorer } from '@/components/nghien-cuu-ai/NghienCuuAiExplorer'
import { getAllNghienCuuAiReportsLive } from '@/lib/nghien-cuu-ai-service'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Nghiên Cứu Chuyên Sâu AI & Hệ Điểm Định Giá Lãi Kép Theo Ngày | Dữ Liệu Đầu Tư',
  description:
    'Kho nghiên cứu chuyên sâu AI, bóc tách 5 trụ cột forensic, rà soát nợ vay, dòng tiền và hệ điểm định giá 3 động cơ tự động cập nhật chính xác theo giá thị trường từng ngày (Benchmark gửi tiết kiệm 10%/năm = 100 điểm).',
  alternates: {
    canonical: '/nghien-cuu-ai',
  },
}

export default async function NghienCuuAiPage() {
  const { reports, kpis, latestTradingDate, fetchedAt } = await getAllNghienCuuAiReportsLive({
    includeHistory: true,
    historyDays: 95,
  })

  return (
    <div className="min-h-screen bg-[#11141c] text-foreground">
      <SiteHeader />

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        <NghienCuuAiExplorer
          initialReports={reports}
          kpis={kpis}
          initialTradingDate={latestTradingDate}
          initialFetchedAt={fetchedAt}
        />

        <p className="mt-8 text-[11px] leading-relaxed text-[#64748B] text-center">
          Ghi chú: Hệ điểm được tính tự động theo giá đóng cửa / khớp lệnh từng ngày dựa trên công thức chuẩn 3 động cơ{' '}
          <span className="font-mono text-[#9EACB9]">[Y_div(P) + Y_ret(P) × K_ROIC + R_SOTP(P)] × G-Score × 10</span>{' '}
          (Benchmark: Gửi tiết kiệm lãi kép 10,0%/năm = 100 điểm). Số liệu mang tính chất tham khảo nghiên cứu, không phải là lời mời chào hay khuyến nghị mua bán cổ phiếu.
        </p>
      </main>
    </div>
  )
}
