import type { Metadata } from 'next'
import { getAllStocks } from '@/lib/longlivestock'
import { getAnalystReportStats } from '@/lib/analyst-reports-stats'
import { createLiveJsonReader } from '@/lib/live-json-cache'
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

const readReportsSnapshot = createLiveJsonReader<Array<{ ticker?: string | null }>>(
  'data/reports-snapshot.json',
  [],
  60_000,
)

export default function ReportsPage() {
  // Chỉ truyền { t, s } của những mã thực sự xuất hiện trong kho báo cáo RNAV (~6KB thay vì 1.560+ mã ~70KB)
  const snapshot = readReportsSnapshot()
  const reportTickers = new Set<string>()
  for (const r of snapshot) {
    const tk = (r?.ticker || '').trim().toUpperCase()
    if (tk) reportTickers.add(tk)
  }

  const allStocks = getAllStocks()
  const filteredStocks =
    reportTickers.size > 0
      ? allStocks.filter((item) => reportTickers.has(item.t.toUpperCase()))
      : allStocks

  const liteStocks = filteredStocks.map((item) => ({
    t: item.t,
    s: item.s,
  }))
  const initialStats = getAnalystReportStats()

  return <BaoCaoClient liteStocks={liteStocks} initialStats={initialStats} />
}
