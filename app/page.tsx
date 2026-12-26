import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { HomeMarketTickerStrip } from '@/components/home/HomeMarketTickerStrip'
import { FeaturedHighlightsStrip } from '@/components/home/FeaturedHighlightsStrip'
import { NowcastSectorStrip } from '@/components/home/NowcastSectorStrip'
import { NewsDashboard } from '@/components/news/news-dashboard'
import { getIndicesData, getManifestData } from '@/lib/longlivestock'
import { getHomeNowcastOverview } from '@/lib/nowcast-service'
import { loadNewsPageInitialData } from '@/lib/news-page-loader'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com').replace(/\/$/, '')

// ISR 5 phút trên VPS đồng bộ với /tin-tuc
export const revalidate = 300

export const metadata: Metadata = {
  title: 'Công Bố Thông Tin 3 Sàn & Tin Tức Doanh Nghiệp Realtime | Dữ Liệu Đầu Tư',
  description:
    'Cổng tổng hợp công bố thông tin 3 sàn (HOSE, HNX, UPCOM) và dòng tin tức tài chính, kinh tế vĩ mô thời gian thực. Cập nhật BCTC, nghị quyết HĐQT, giải trình KQKD, cổ tức và biến động giá.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Công Bố Thông Tin 3 Sàn & Tin Tức Doanh Nghiệp | Dữ Liệu Đầu Tư',
    description:
      'Dòng công bố thông tin 3 sàn và tin tức doanh nghiệp niêm yết trực tiếp cập nhật liên tục từ các sở giao dịch và báo tài chính.',
    url: '/',
    type: 'website',
  },
}

export default async function HomePage() {
  const {
    initialNews,
    initialDisclosures,
    initialInsiderActions,
    initialTrending,
    stockPriceMap,
    initialServerUpdatedAt,
  } = await loadNewsPageInitialData(4000)

  const homeNowcast = getHomeNowcastOverview()
  const indicesData = getIndicesData()
  const manifestMeta = getManifestData()

  const homeJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: 'Dữ Liệu Đầu Tư',
        url: SITE_URL,
        logo: `${SITE_URL}/icon.svg`,
      },
      {
        '@type': 'WebSite',
        name: 'Dữ Liệu Đầu Tư',
        url: SITE_URL,
        inLanguage: 'vi-VN',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_URL}/stock/{search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      <SiteHeader />
      <main className="flex-1">
        <HomeMarketTickerStrip
          indices={indicesData.items || []}
          breadth={manifestMeta.breadth}
          asof={manifestMeta.asof}
        />
        <FeaturedHighlightsStrip />
        <NowcastSectorStrip overview={homeNowcast} />
        <Suspense
          fallback={
            <div className="flex h-96 items-center justify-center text-xs text-[#8B98A5]">
              Đang tải dòng tin tức &amp; công bố thông tin 3 sàn...
            </div>
          }
        >
          <NewsDashboard
            initialNews={initialNews}
            initialDisclosures={initialDisclosures}
            initialInsiderActions={initialInsiderActions}
            initialTrending={initialTrending}
            stockPriceMap={stockPriceMap}
            defaultTab="cong-bo"
            initialWatchlist={[]}
            initialServerUpdatedAt={initialServerUpdatedAt}
          />
        </Suspense>
      </main>
    </div>
  )
}
