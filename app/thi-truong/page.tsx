import { Suspense } from 'react'
import { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { MarketTabsContainer } from '@/components/market/MarketTabsContainer'
import { fetchWorldMarketData } from '@/lib/market-service'
import { getPePbRawData, filterValuationData } from '@/lib/pe-pb-service'
import { fetchMarketReports } from '@/lib/reports-service'
import { getCtckPreviewData } from '@/lib/ctck-service'
import { getForeignFlowData } from '@/lib/foreign-flow-service'
import { getIndicesData, getManifestData } from '@/lib/longlivestock'

// ISR 15 phút trên VPS: phục vụ tức thì từ bộ nhớ đệm, tự làm mới nền định kỳ
export const revalidate = 900

export const metadata: Metadata = {
  title: 'Thị Trường Tài Chính, Khối Ngoại, Định Giá & Dư Nợ Margin CTCK | Dữ Liệu Đầu Tư',
  description:
    'Theo dõi diễn biến VN-Index, thanh khoản, mua bán ròng khối ngoại 3 sàn, thị trường thế giới, tỷ giá & giá vàng SJC, định giá P/E, P/B VN-Index, báo cáo phân tích và thống kê dư nợ Margin 41 CTCK.',
  alternates: {
    canonical: '/thi-truong',
  },
}

export default async function MarketPage() {
  // Chạy song song tất cả các nguồn dữ liệu bằng Promise.allSettled để đạt tốc độ tối đa
  const [worldDataRes, rawPePbRes, reportsRes, ctckDataRes, foreignRes] = await Promise.allSettled([
    fetchWorldMarketData(),
    getPePbRawData(),
    fetchMarketReports(1, 20, '', '', 'market'),
    Promise.resolve().then(() => getCtckPreviewData()),
    getForeignFlowData(false),
  ])

  const initialWorldData = worldDataRes.status === 'fulfilled' ? worldDataRes.value : null

  let initialValuation = null
  if (rawPePbRes.status === 'fulfilled' && rawPePbRes.value) {
    try {
      initialValuation = filterValuationData(rawPePbRes.value, '10y')
    } catch (err) {
      console.error('[MarketPage SSR] Error filtering PE-PB data:', err)
    }
  }

  const initialReports = reportsRes.status === 'fulfilled' ? reportsRes.value : null
  const initialCtckData = ctckDataRes.status === 'fulfilled' ? ctckDataRes.value : null
  const initialForeignFlow = foreignRes.status === 'fulfilled' ? foreignRes.value : null

  // Đọc chỉ số VN-Index/VN30/HNX/UPCoM & độ rộng 3 sàn từ RAM cache 0ms
  const indicesData = getIndicesData()
  const manifestMeta = getManifestData()

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#0f1218] pb-16 text-[#F0F3F6]">
        <div className="mx-auto max-w-[1720px] px-3 sm:px-6">
          <Suspense
            fallback={
              <div className="flex h-96 items-center justify-center text-xs text-[#8B98A5]">
                Đang tải dữ liệu thị trường và báo cáo...
              </div>
            }
          >
            <MarketTabsContainer
              initialWorldData={initialWorldData}
              initialValuation={initialValuation}
              initialReports={initialReports}
              initialCtckData={initialCtckData}
              initialForeignFlow={initialForeignFlow}
              initialIndices={indicesData?.items || []}
              initialBreadth={manifestMeta?.breadth || null}
              initialAsof={manifestMeta?.asof || null}
            />
          </Suspense>
        </div>
      </main>
    </>
  )
}
