import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { LongLiveStockExplorer } from '@/components/longlivestock-explorer'
import { getManifestData, getIndicesData } from '@/lib/longlivestock'

// ISR 5 phút trên VPS (đọc RAM mtimeMs 0ms + tự làm mới ngay khi /api/sync-market-data chạy)
export const revalidate = 300

export const metadata: Metadata = {
  title: 'Tra Cứu 1.560+ Mã Chứng Khoán · Thị Trường & Báo Cáo Phân Tích',
  description:
    'Tra cứu toàn diện 1.560+ mã cổ phiếu Việt Nam (HOSE, HNX, UPCOM) kèm chỉ số VN-Index, bản đồ nhiệt ngành, bộ lọc số liệu và liên kết trực tiếp tới báo cáo phân tích chuyên sâu.',
  alternates: {
    canonical: '/tra-cuu',
  },
}

export default function TraCuuPage() {
  const manifestData = getManifestData()
  const indicesData = getIndicesData()

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />
      <main className="flex-1">
        <LongLiveStockExplorer
          manifestData={manifestData}
          indicesData={indicesData}
        />
      </main>
    </div>
  )
}
