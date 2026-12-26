import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { CommoditiesHubClient } from '@/components/commodities/CommoditiesHubClient'
import { getCommoditiesSnapshot } from '@/lib/commodities-service'

// ISR 15 phút trên VPS: đọc trực tiếp snapshot đĩa/RAM (<5ms), không bao giờ nghẽn upstream
export const revalidate = 900

export const metadata: Metadata = {
  title: 'Bảng Giá 50+ Hàng Hóa Thế Giới & Tác Động Cổ Phiếu Việt Nam | Dữ Liệu Đầu Tư',
  description:
    'Theo dõi giá 50+ hàng hóa hàng ngày (Dầu Brent, Thép HRC, Than cốc, Quặng sắt, Phân đạm Urea, Xút NaOH, Nhựa PVC/PP, Sợi Cotton, Sợi Polyester, PTA, Sữa, Dầu cọ, Heo hơi, Cao su, Cước WCI/BDI) gắn trực tiếp cổ phiếu sàn Việt Nam.',
  alternates: {
    canonical: '/hang-hoa',
  },
}

function downsampleSparkline(
  points: Array<{ ymd: string; p: number }> | undefined,
  maxPoints = 12
): Array<{ ymd: string; p: number }> {
  if (!Array.isArray(points) || points.length <= maxPoints) return points || []
  const out: Array<{ ymd: string; p: number }> = []
  const step = (points.length - 1) / (maxPoints - 1)
  for (let i = 0; i < maxPoints; i++) {
    out.push(points[Math.round(i * step)])
  }
  return out
}

export default function HangHoaPage() {
  const rawSnapshot = getCommoditiesSnapshot()
  // Nén sparkline30d từ 30 điểm xuống 12 điểm đại diện (giữ nguyên độ nét trên SVG 84px, giảm mạnh RSC/HTML)
  const snapshot = {
    ...rawSnapshot,
    items: (rawSnapshot.items || []).map((item) => ({
      ...item,
      sparkline30d: downsampleSparkline(item.sparkline30d, 12),
    })),
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#0f1218] pb-16 text-[#F0F3F6]">
        <div className="mx-auto max-w-[1720px] px-3 sm:px-6">
          <CommoditiesHubClient initialSnapshot={snapshot} />
        </div>
      </main>
    </>
  )
}
