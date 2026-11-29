import type { Metadata } from 'next'
import { getAllStocks } from '@/lib/longlivestock'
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
  // Chỉ truyền đúng { t, s } siêu gọn (~40KB) thay vì nhồi cả manifest + coreCards 8.7MB xuống Client
  const liteStocks = getAllStocks().map((item) => ({
    t: item.t,
    s: item.s,
  }))

  return <BaoCaoClient liteStocks={liteStocks} />
}
