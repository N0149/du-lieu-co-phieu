import type { Metadata } from 'next'
import { getAllStocks } from '@/lib/longlivestock'
import { getAnalystReportStats } from '@/lib/analyst-reports-stats'
import { BaoCaoClient } from '@/components/reports/BaoCaoClient'

export const revalidate = 3600

export const metadata: Metadata = {
  title: 'Báo Cáo Phân Tích Doanh Nghiệp, Ngành & Vĩ Mô | Dữ Liệu Đầu Tư',
  description:
    'Kho báo cáo phân tích doanh nghiệp, báo cáo ngành, chiến lược vĩ mô và định giá tài sản RNAV chuyên sâu.',
  alternates: {
    canonical: '/bao-cao',
  },
}

export default function ReportsPage() {
  // Chỉ truyền đúng { t, s } siêu gọn (~40KB) + stats đếm nhanh từ SQLite (0.1ms)
  const liteStocks = getAllStocks().map((item) => ({
    t: item.t,
    s: item.s,
  }))
  const initialStats = getAnalystReportStats()

  return <BaoCaoClient liteStocks={liteStocks} initialStats={initialStats} />
}
