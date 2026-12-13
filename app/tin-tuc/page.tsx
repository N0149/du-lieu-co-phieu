import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { NewsDashboard, NewsSnapshotItem } from '@/components/news/news-dashboard'
import { getCachedNews, fetchAllRssFeeds } from '@/lib/rss-news-service'
import { getLiveMarketDisclosures, getRecentMarketDisclosures } from '@/lib/disclosures'
import { getUserWatchlist } from '@/lib/watchlist-service'
import { getInsiderActions } from '@/lib/insider-actions-service'
import manifestRaw from '@/data/longlive_manifest.json'

// Bộ nhớ đệm ISR 10 phút khớp chu kỳ làm mới tin tức:
export const revalidate = 600

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ])
}

export const metadata: Metadata = {
  title: 'Tổng Hợp Tin Tức Thị Trường & Công Bố Doanh Nghiệp Mới Nhất',
  description:
    'Cổng tổng hợp tin tức tài chính, kinh tế vĩ mô và doanh nghiệp niêm yết theo thời gian thực từ Stockbiz, Tin Nhanh CK, Vietstock, Vietnambiz, VnEconomy, CafeF, VietnamFinance. Tự động bóc tách mã cổ phiếu & biến động giá.',
  alternates: {
    canonical: '/tin-tuc',
  },
  openGraph: {
    title: 'Tổng Hợp Tin Tức Thị Trường & Công Bố Doanh Nghiệp | Dữ Liệu Đầu Tư',
    description:
      'Dòng tin trực tiếp cập nhật liên tục từ các nguồn báo tài chính hàng đầu: Stockbiz, Tin Nhanh CK, Vietstock, CafeF, VnEconomy, Vietnambiz. Bóc tách mã cổ phiếu và giá realtime.',
    url: '/tin-tuc',
    type: 'website',
  },
}

async function getInitialNews(): Promise<NewsSnapshotItem[]> {
  const fallback = getCachedNews()
  try {
    const fresh = await withTimeout(fetchAllRssFeeds(false), 4500, fallback)
    return fresh.length > 0 ? fresh : fallback
  } catch (err) {
    console.warn('[NewsPage] Fallback to cached:', err)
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
    console.warn('[NewsPage] Failed to build stockPriceMap:', err)
  }
  return map
}

interface NewsPageProps {
  searchParams?: Promise<{ tab?: string }>
}

export default async function NewsPage(props: NewsPageProps) {
  const searchParams = props.searchParams ? await props.searchParams : {}
  const rawTab = searchParams?.tab
  let defaultTab: any = 'cong-bo'
  if (rawTab === 'cong-bo' || rawTab === 'tai-lieu') {
    defaultTab = 'cong-bo'
  } else if (rawTab === 'giao-dich-noi-bo' || rawTab === 'insider' || rawTab === 'noi-bo') {
    defaultTab = 'giao-dich-noi-bo'
  } else if (rawTab === 'all' || rawTab === 'thi-truong' || rawTab === 'co-phieu') {
    defaultTab = rawTab
  }

  const localDisclosures = getRecentMarketDisclosures({ limit: 300 })
  const [initialNews, userWatchlistResult, initialInsiderActions, initialDisclosures] = await Promise.all([
    getInitialNews(),
    getUserWatchlist(),
    getInsiderActions({ limit: 80 }).catch(() => []),
    withTimeout(getLiveMarketDisclosures({ limit: 300 }), 4500, localDisclosures),
  ])
  const initialWatchlist = userWatchlistResult.items.map((it) => it.ticker)

  const relevantTickers = new Set<string>()
  initialWatchlist.forEach((t) => {
    if (t) relevantTickers.add(t.toUpperCase())
  })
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

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11]">
      <SiteHeader />
      <main className="flex-1">
        <NewsDashboard
          initialNews={initialNews}
          initialDisclosures={initialDisclosures}
          initialInsiderActions={initialInsiderActions}
          initialTrending={initialTrending}
          stockPriceMap={stockPriceMap}
          defaultTab={defaultTab}
          initialWatchlist={initialWatchlist}
        />
      </main>
    </div>
  )
}
