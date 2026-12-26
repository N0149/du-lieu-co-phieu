import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { EarningsSeasonClient } from '@/components/earnings/EarningsSeasonClient'
import {
  getDefaultEarningsPeriodId,
  getEarningsSeasonData,
} from '@/lib/earnings-season-service'

export const metadata: Metadata = {
  title: 'Kết Quả Kinh Doanh & Radar Mùa BCTC Toàn Thị Trường | Dữ Liệu Đầu Tư',
  description:
    'Bảng theo dõi mùa báo cáo tài chính theo từng quý & cả năm toàn thị trường (HOSE, HNX, UPCOM): doanh thu, lãi ròng, tăng trưởng YoY/QoQ, % hoàn thành kế hoạch năm, sức mạnh giá SMG và link file BCTC gốc.',
  alternates: {
    canonical: '/ket-qua-kinh-doanh',
  },
}

export const revalidate = 180 // Revalidate mỗi 3 phút

export default async function KetQuaKinhDoanhPage({
  searchParams,
}: {
  searchParams?: Promise<{ period?: string }>
}) {
  const sp = searchParams ? await searchParams : {}
  const requestedPeriod = typeof sp?.period === 'string' && sp.period.trim() ? sp.period.trim() : null
  const defaultPeriod = requestedPeriod || (await getDefaultEarningsPeriodId())
  const fullData = await getEarningsSeasonData(defaultPeriod, { liveAlerts: false, isVip: false })

  // Tối ưu SSR HTML (giảm từ ~1MB xuống ~95KB giống /bo-loc):
  // Nhúng đúng 100 dòng trang đầu vào SSR để render tức thì 0ms, sau đó client tự hydrate toàn bộ danh sách qua API.
  const isPartial = fullData.rows.length > 100
  const initialData = isPartial
    ? { ...fullData, rows: fullData.rows.slice(0, 100) }
    : fullData

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0f1218] text-foreground flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        <EarningsSeasonClient initialData={initialData} initialIsPartial={isPartial} />
      </main>

      <div className="border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#121620] px-4 py-3 text-center text-[11px] text-muted-foreground">
        Trung tâm Kết Quả Kinh Doanh &amp; Radar Mùa BCTC · Dữ liệu tổng hợp từ BCTC doanh nghiệp niêm yết (HOSE, HNX, UPCOM), kế hoạch ĐHĐCĐ và luồng công bố thông tin sở giao dịch.
      </div>
    </div>
  )
}
