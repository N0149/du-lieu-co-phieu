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
  const rawManifest = getManifestData()
  const indicesData = getIndicesData()

  // Loại bỏ trường nặng không dùng trong giao diện /tra-cuu (sparkline 12 điểm, dvy, ngày d từng dòng)
  // giúp giảm mạnh dung lượng HTML & RSC payload khi SSR 1.560+ mã cổ phiếu
  const manifestData = {
    count: rawManifest.count,
    asof: rawManifest.asof,
    breadth: rawManifest.breadth,
    groups: [],
    items: rawManifest.items.map((item) => ({
      t: item.t,
      n: item.n,
      s: item.s,
      e: item.e,
      et: item.et,
      px: item.px,
      cap: item.cap,
      pe: item.pe,
      pb: item.pb,
      roe: item.roe,
      port: item.port,
      g: item.g,
      s2: item.s2,
      w1: item.w1,
      d: '',
      div: item.div,
      dy: item.dy,
      ...(item.st ? { st: item.st } : {}),
    })),
  }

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
