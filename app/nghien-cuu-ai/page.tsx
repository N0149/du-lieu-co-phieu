import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { NghienCuuAiExplorer } from '@/components/nghien-cuu-ai/NghienCuuAiExplorer'
import {
  getAllNghienCuuAiReports,
  getNghienCuuAiKpisFromReports,
  sanitizeNghienCuuAiReportForPublic,
  sanitizeNghienCuuAiKpisForPublic,
} from '@/lib/nghien-cuu-ai-service'

// ISR 5 phút: đọc snapshot đĩa VPS (~1ms, không gọi fetch no-store trong SSR để giữ nguyên ISR).
// HTML công khai chỉ chứa bản preview đã làm sạch (0% rò rỉ điểm/tham số VIP & không nhúng 60 phiên lịch sử).
// Hội viên VIP tự động nạp giá live + điểm + lịch sử 60 phiên qua /api/nghien-cuu-ai (private, có xác thực).
export const revalidate = 300

export const metadata: Metadata = {
  title: 'Nghiên Cứu Chuyên Sâu AI & Hệ Điểm Định Giá Lãi Kép Theo Ngày | Dữ Liệu Đầu Tư',
  description:
    'Kho nghiên cứu chuyên sâu AI, bóc tách 5 trụ cột forensic, rà soát nợ vay, dòng tiền và hệ điểm định giá lãi kép 3 động cơ & V2.5/V3.0 (5-Year Exit Value) cập nhật theo thị giá từng ngày.',
  alternates: {
    canonical: '/nghien-cuu-ai',
  },
}

function parseDateMs(s: string | null | undefined): number {
  if (!s) return 0
  if (s.includes('/')) {
    const [d, m, y] = s.split('/')
    const t = Date.UTC(Number(y), Number(m) - 1, Number(d))
    return isNaN(t) ? 0 : t
  }
  const t = Date.parse(s)
  return isNaN(t) ? 0 : t
}

export default function NghienCuuAiPage() {
  const reports = getAllNghienCuuAiReports()

  // Xác định ngày giao dịch mới nhất từ snapshot giá trên VPS
  let maxMs = 0
  let latestTradingDate: string | null = null
  for (const r of reports) {
    if (r.priceTradingDate) {
      const ms = parseDateMs(r.priceTradingDate)
      if (ms > maxMs) {
        maxMs = ms
        latestTradingDate = r.priceTradingDate
      }
    }
  }

  const fetchedAt = new Date().toISOString()
  const rawKpis = getNghienCuuAiKpisFromReports(reports, {
    latestTradingDate,
    fetchedAt,
  })

  // Bản SSR công khai đã làm sạch hoàn toàn dữ liệu VIP, sắp xếp theo ngày mới nhất
  // và tinh gọn các trường null/thừa để giữ HTML < 160KB (khách Free chỉ hiển thị 6 bài preview,
  // VIP tự động nạp đầy đủ điểm & lịch sử 60 phiên qua /api/nghien-cuu-ai)
  const sortedPublic = reports
    .map((r) => sanitizeNghienCuuAiReportForPublic(r))
    .sort((a, b) => parseDateMs(b.date) - parseDateMs(a.date))

  const publicReports = sortedPublic.map((r, idx) => {
    const compact: Record<string, unknown> = {
      slug: r.slug,
      ticker: r.ticker,
      title: r.title,
      displayTitle: r.displayTitle,
      date: r.date,
      price: r.price,
      summary: idx < 12 ? r.summary : r.summary ? r.summary.slice(0, 90) : '',
      currentPrice: r.currentPrice,
      isPrimaryForTicker: r.isPrimaryForTicker,
      hasScore: r.hasScore,
      modelVersion: r.modelVersion,
    }
    if (r.reportPeriod) compact.reportPeriod = r.reportPeriod
    if (r.priceChangePct1D != null) compact.priceChangePct1D = r.priceChangePct1D
    if (r.priceTradingDate) compact.priceTradingDate = r.priceTradingDate
    if (r.priceChangePctFromResearch != null) {
      compact.priceChangePctFromResearch = r.priceChangePctFromResearch
    }
    return compact as unknown as typeof r
  })
  const publicKpis = sanitizeNghienCuuAiKpisForPublic(rawKpis)

  return (
    <div className="min-h-screen bg-[#11141c] text-foreground">
      <SiteHeader />

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-24 text-sm text-[#9EACB9]">
              Đang tải Kho Nghiên Cứu Chuyên Sâu AI...
            </div>
          }
        >
          <NghienCuuAiExplorer
            initialReports={publicReports}
            kpis={publicKpis}
            initialTradingDate={latestTradingDate}
            initialFetchedAt={fetchedAt}
          />
        </Suspense>

        <p className="mt-8 text-[11px] leading-relaxed text-[#64748B] text-center">
          Ghi chú: Hệ điểm được tính tự động theo giá đóng cửa / khớp lệnh từng ngày dựa trên mô hình chuẩn{' '}
          <span className="font-mono text-[#9EACB9]">
            V1 (3 động cơ: [Y_div + Y_ret × K_ROIC + R_SOTP] × G × 10)
          </span>{' '}
          và{' '}
          <span className="font-mono text-[#9EACB9]">
            V2.5 / V3.0 (5-Year Exit Value FV5: ((FV5 / P)^(1/5) − 1) × G × 1000)
          </span>{' '}
          (Benchmark: Gửi tiết kiệm lãi kép 10,0%/năm = 100 điểm). Số liệu mang tính chất tham khảo nghiên cứu, không phải là lời mời chào hay khuyến nghị mua bán cổ phiếu.
        </p>
      </main>
    </div>
  )
}
