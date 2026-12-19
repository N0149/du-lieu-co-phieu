import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { NewsDashboard, NewsSnapshotItem } from '@/components/news/news-dashboard'
import { getCachedNews, fetchAllRssFeeds, getLastFetchedTime } from '@/lib/rss-news-service'
import {
  getLiveMarketDisclosures,
  getRecentMarketDisclosures,
  getLiveDisclosuresLastUpdated,
} from '@/lib/disclosures'
import { getInsiderActions } from '@/lib/insider-actions-service'
import { getManifestData } from '@/lib/longlivestock'

// ISR 5 phút trên VPS: không dùng cookies()/searchParams trên Server Component để trang tải tức thì < 30ms
export const revalidate = 300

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
    const fresh = await withTimeout(fetchAllRssFeeds(false), 3500, fallback)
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
    const items = getManifestData()?.items || []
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

export default async function NewsPage() {
  const localDisclosures = getRecentMarketDisclosures({ limit: 300 })

  // Chạy song song; giao dịch nội bộ chỉ lấy tối đa 6 dòng preview cho Guest (full 100 dòng nạp qua API xác thực)
  const [initialNews, previewInsiderActions, initialDisclosures] = await Promise.all([
    getInitialNews(),
    withTimeout(getInsiderActions({ limit: 6 }), 2500, []),
    withTimeout(getLiveMarketDisclosures({ limit: 300 }), 3500, localDisclosures),
  ])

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

  const latestServerTs = Math.max(
    getLiveDisclosuresLastUpdated(),
    getLastFetchedTime(),
    Date.now()
  )

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11]">
      <SiteHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="flex h-96 items-center justify-center text-xs text-[#8B98A5]">
              Đang tải dòng tin tức & công bố thông tin 3 sàn...
            </div>
          }
        >
          <NewsDashboard
            initialNews={initialNews}
            initialDisclosures={initialDisclosures}
            initialInsiderActions={previewInsiderActions}
            initialTrending={initialTrending}
            stockPriceMap={stockPriceMap}
            initialServerUpdatedAt={new Date(latestServerTs).toISOString()}
          />
        </Suspense>
      </main>
    </div>
  )
}
