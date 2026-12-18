import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { HomeMarketTickerStrip } from '@/components/home/HomeMarketTickerStrip'
import { FeaturedHighlightsStrip } from '@/components/home/FeaturedHighlightsStrip'
import { NowcastSectorStrip } from '@/components/home/NowcastSectorStrip'
import { NewsDashboard, NewsSnapshotItem } from '@/components/news/news-dashboard'
import { getIndicesData } from '@/lib/longlivestock'
import { getHomeNowcastOverview } from '@/lib/nowcast-service'
import { getCachedNews, fetchAllRssFeeds } from '@/lib/rss-news-service'
import { getLiveMarketDisclosures, getRecentMarketDisclosures } from '@/lib/disclosures'
import manifestRaw from '@/data/longlive_manifest.json'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com').replace(/\/$/, '')

// Kích hoạt bộ nhớ đệm CDN Edge Vercel (ISR) 10 phút (600 giây) khớp chu kỳ làm mới tin tức:
export const revalidate = 600

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ])
}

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

async function getInitialNews(): Promise<NewsSnapshotItem[]> {
  const fallback = getCachedNews()
  try {
    // Await trực tiếp có timeout 4.5s để Vercel ISR thực sự lưu tin mới thay vì ngắt tiến trình nền
    const fresh = await withTimeout(fetchAllRssFeeds(false), 4500, fallback)
    return fresh.length > 0 ? fresh : fallback
  } catch (err) {
    console.warn('[HomePage] Fallback to cached:', err)
    return fallback
  }
}

function getStockPriceMap(
  relevantTickers: Set<string>
): Record<string, { px: number | null; w1: number | null }> {
  const map: Record<string, { px: number | null; w1: number | null }> = {}
  try {
    const items = (manifestRaw as any)?.items || []
    for (const it of items) {
      const code = it.t?.toUpperCase()
      if (code && relevantTickers.has(code)) {
        map[code] = {
          px: it.px ?? null,
          w1: it.w1 ?? null,
        }
      }
    }
  } catch (err) {
    console.warn('[HomePage] Failed to build stockPriceMap:', err)
  }
  return map
}

export default async function HomePage() {
  const localDisclosures = getRecentMarketDisclosures({ limit: 300 })
  const [initialNews, initialDisclosures] = await Promise.all([
    getInitialNews(),
    withTimeout(getLiveMarketDisclosures({ limit: 300 }), 4500, localDisclosures),
  ])

  const initialWatchlist: string[] = []

  // Chỉ truyền giá cho các mã xuất hiện trong tin tức & công bố thông tin (giảm ~90% kích thước map)
  const relevantTickers = new Set<string>()
  initialDisclosures.forEach((d) => {
    if (d.symbol) relevantTickers.add(d.symbol.toUpperCase())
  })

  // Calculate trending tickers
  const tickerCounts: Record<string, number> = {}
  initialNews.forEach((item) => {
    const rawList = [item.ticker, ...(item.tickers || [])]
    rawList.forEach((t) => {
      const code = typeof t === 'string' ? t.toUpperCase().trim() : null
      if (code && /^[A-Z0-9]{3}$/.test(code) && !code.includes('OBJECT')) {
        relevantTickers.add(code)
        tickerCounts[code] = (tickerCounts[code] || 0) + 1
      }
    })
  })

  const stockPriceMap = getStockPriceMap(relevantTickers)

  const initialTrending = Object.entries(tickerCounts)
    .map(([t, count]) => ({ ticker: t, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15)

  const homeNowcast = getHomeNowcastOverview()
  const indicesData = getIndicesData()
  const manifestMeta = manifestRaw as {
    asof?: string
    breadth?: { up: number; down: number; flat: number }
  }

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
        <NewsDashboard
          initialNews={initialNews}
          initialDisclosures={initialDisclosures}
          initialTrending={initialTrending}
          stockPriceMap={stockPriceMap}
          defaultTab="cong-bo"
          initialWatchlist={initialWatchlist}
        />
      </main>
    </div>
  )
}
