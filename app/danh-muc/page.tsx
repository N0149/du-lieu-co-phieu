import fs from 'node:fs'
import path from 'node:path'
import type { Metadata } from 'next'
import { Star } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { WatchlistManager } from '@/components/watchlist/WatchlistManager'
import { AuthGate } from '@/components/auth/AuthGate'
import { getAllStocks } from '@/lib/longlivestock'
import { stocks, upside, marginOfSafety } from '@/lib/data'
import { getUserWatchlist } from '@/lib/watchlist-service'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Danh Mục Theo Dõi (Watchlist) · Dữ Liệu Đầu Tư',
  description: 'Tự tạo và quản lý danh mục cổ phiếu theo dõi cá nhân, đồng bộ tức thì trên mọi thiết bị.',
  alternates: {
    canonical: '/danh-muc',
  },
}

export default async function WatchlistPage() {
  const allStocks = getAllStocks()

  // 1. Tải trước Watchlist từ Server (SSR) để hiển thị tức thì 0ms, triệt tiêu hoàn toàn spinner
  const serverWatchlist = await getUserWatchlist()
  const initialTickers = serverWatchlist.items.map((it) => it.ticker)
  const initialUser = serverWatchlist.isAuthenticated
    ? { email: serverWatchlist.userEmail || '', id: serverWatchlist.userId || '' }
    : null

  // 1.1 Đọc dữ liệu biến động giá đa khung thời gian và sàn giao dịch
  let priceChangesMap: Record<string, any> = {}
  try {
    const pPath = path.join(process.cwd(), 'data', 'stock_price_changes.json')
    if (fs.existsSync(pPath)) {
      priceChangesMap = JSON.parse(fs.readFileSync(pPath, 'utf-8'))
    }
  } catch {}

  let exchangeMap: Record<string, string> = {}
  try {
    const exPath = path.join(process.cwd(), 'data', 'stock_exchanges.json')
    if (fs.existsSync(exPath)) {
      exchangeMap = JSON.parse(fs.readFileSync(exPath, 'utf-8'))
    }
  } catch {}

  // 2. Thu nhỏ payload manifest gửi sang Client kèm đầy đủ chỉ số so sánh
  const allManifestStocks = allStocks.map((s) => {
    const pc = priceChangesMap[s.t]
    return {
      t: s.t,
      n: s.n,
      e: s.e || exchangeMap[s.t] || 'HOSE',
      px: s.px,
      cap: s.cap ?? null,
      pe: s.pe,
      pb: s.pb,
      roe: s.roe,
      dy: s.dy ?? null,
      w1: pc?.change1w ?? s.w1 ?? null,
      m1: pc?.change1m ?? null,
      m3: pc?.change3m ?? null,
      m6: pc?.change6m ?? null,
      y1: pc?.change1y ?? null,
      ytd: pc?.changeYtd ?? null,
    }
  })

  // 3. Map thông tin cổ phiếu định giá chuyên sâu
  const curatedStocks: Record<
    string,
    { rnav: number; upside: number; mos: number; status: string; updated: boolean }
  > = {}

  for (const s of stocks) {
    curatedStocks[s.ticker] = {
      rnav: s.rnav,
      upside: upside(s),
      mos: marginOfSafety(s),
      status: s.status,
      updated: s.updated,
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-16">
      <SiteHeader />
      <main className="mx-auto max-w-[1600px] px-3 sm:px-6 py-6">
        <div className="mb-6 border-b border-white/8 pb-5">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-400">
            <Star className="size-3.5 fill-emerald-400 text-emerald-400" /> Watchlist
          </p>
          <h1 className="text-2xl font-black tracking-tight text-white lg:text-3xl">
            Danh Mục Theo Dõi Cá Nhân
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs sm:text-sm text-[#9EACB9] leading-relaxed">
            Thêm, theo dõi và quản lý các cổ phiếu bạn quan tâm với dữ liệu định giá, thị giá và chỉ số tài chính cập nhật tự động.
          </p>
        </div>

        <AuthGate
          isLoggedIn={serverWatchlist.isAuthenticated}
          variant="blur"
          blurHeight={260}
          title="Đăng nhập để xem & quản lý Danh Mục Theo Dõi"
          subtitle="Tạo tài khoản miễn phí chỉ mất 3 giây bằng Google để lưu trữ danh mục cổ phiếu yêu thích và đồng bộ dữ liệu thời gian thực trên mọi thiết bị."
          features={[
            'Tự tạo và quản lý không giới hạn danh mục cổ phiếu cá nhân',
            'Đồng bộ dữ liệu thời gian thực giữa máy tính & điện thoại',
            'Theo dõi chỉ số định giá P/E, P/B, ROE & biên an toàn tức thì',
          ]}
          ctaText="Đăng nhập tài khoản miễn phí"
        >
          <WatchlistManager
            allManifestStocks={allManifestStocks}
            curatedStocks={curatedStocks}
            initialTickers={initialTickers}
            initialUser={initialUser}
          />
        </AuthGate>
      </main>
    </div>
  )
}
