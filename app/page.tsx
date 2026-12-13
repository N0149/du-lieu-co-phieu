import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { FeaturedHighlightsStrip } from '@/components/home/FeaturedHighlightsStrip'
import { NowcastSectorStrip } from '@/components/home/NowcastSectorStrip'
import { NewsDashboard, NewsSnapshotItem } from '@/components/news/news-dashboard'
import { getHomeNowcastOverview } from '@/lib/nowcast-service'
import { getCachedNews, fetchAllRssFeeds, getLastFetchedTime } from '@/lib/rss-news-service'
import { getLiveMarketDisclosures, getRecentMarketDisclosures } from '@/lib/disclosures'
import manifestRaw from '@/data/longlive_manifest.json'

// Kích hoạt bộ nhớ đệm CDN Edge Vercel (ISR) 30 phút (1800 giây):
// Tin tức thời gian thực trong phiên vẫn được cập nhật tự động qua cơ chế polling client-side
export const revalidate = 1800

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
  try {
    const cached = getCachedNews()
    const lastTime = getLastFetchedTime()
    const isStale = !lastTime || Date.now() - lastTime > 15 * 60 * 1000
    if (cached && cached.length > 0) {
      if (isStale) {
        // Stale-While-Revalidate: Trả snapshot nội bộ ngay <2ms, cào mới ngầm ở nền không chặn SSR
        fetchAllRssFeeds(false).catch(() => {})
      }
      return cached
    }
    return await fetchAllRssFeeds(false)
  } catch (err) {
    console.warn('[HomePage] Fallback to cached:', err)
    return getCachedNews()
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
    localDisclosures.length > 0
      ? (() => {
          // Đã có công bố từ SQLite/Snapshot nội bộ: trả ngay <2ms và cập nhật nền không block SSR
          getLiveMarketDisclosures({ limit: 300 }).catch(() => {})
          return Promise.resolve(localDisclosures)
        })()
      : getLiveMarketDisclosures({ limit: 300 }).catch(() => localDisclosures),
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

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11]">
      <SiteHeader />
      <main className="flex-1">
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
