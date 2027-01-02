import type { Metadata } from 'next'
import { Star } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { WatchlistManager } from '@/components/watchlist/WatchlistManager'
import { AuthGate } from '@/components/auth/AuthGate'
import { getUserWatchlist } from '@/lib/watchlist-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import {
  buildWatchlistUniverse,
  type WatchlistConsensusEntry,
  type WatchlistManifestStock,
} from '@/lib/watchlist-universe-service'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Danh Mục Theo Dõi (Watchlist) · Dữ Liệu Đầu Tư',
  description:
    'Tự tạo và quản lý danh mục cổ phiếu theo dõi cá nhân, đồng bộ tức thì trên mọi thiết bị.',
  alternates: {
    canonical: '/danh-muc',
  },
}

function WatchlistGuestPreview() {
  const sampleRows = [
    { ticker: 'HPG', name: 'Tập đoàn Hòa Phát', ex: 'HOSE', pe: '14.2x', pb: '1.5x', roe: '11.4%' },
    { ticker: 'FPT', name: 'CTCP FPT', ex: 'HOSE', pe: '22.8x', pb: '5.1x', roe: '26.5%' },
    { ticker: 'MWG', name: 'Đầu tư Thế Giới Di Động', ex: 'HOSE', pe: '18.5x', pb: '2.9x', roe: '15.8%' },
    { ticker: 'VCB', name: 'Ngân hàng Vietcombank', ex: 'HOSE', pe: '15.1x', pb: '2.7x', roe: '19.6%' },
    { ticker: 'GMD', name: 'CTCP Gemadept', ex: 'HOSE', pe: '13.4x', pb: '2.1x', roe: '16.2%' },
  ]

  return (
    <div className="rounded-xl border border-white/10 bg-[#14171f] overflow-hidden select-none pointer-events-none">
      <div className="grid grid-cols-5 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#9EACB9] border-b border-white/10 bg-[#181d28]">
        <span className="col-span-2">Mã cổ phiếu</span>
        <span className="text-right">P/E</span>
        <span className="text-right">P/B</span>
        <span className="text-right">ROE</span>
      </div>
      <div className="divide-y divide-white/5">
        {sampleRows.map((row) => (
          <div key={row.ticker} className="grid grid-cols-5 items-center px-4 py-3 text-xs">
            <div className="col-span-2 flex items-center gap-2">
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono font-bold text-emerald-400">
                {row.ticker}
              </span>
              <span className="truncate text-[#cbd5e1]">{row.name}</span>
              <span className="hidden sm:inline rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-[#9EACB9]">
                {row.ex}
              </span>
            </div>
            <span className="text-right font-mono text-white">{row.pe}</span>
            <span className="text-right font-mono text-white">{row.pb}</span>
            <span className="text-right font-mono text-emerald-400">{row.roe}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default async function WatchlistPage() {
  // 1. Tải trước Watchlist & quyền VIP từ Server (SSR qua RAM auth cache ~1ms)
  const [serverWatchlist, authUser] = await Promise.all([
    getUserWatchlist(),
    getAuthenticatedUser(),
  ])
  const isAuthenticated = serverWatchlist.isAuthenticated
  const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)
  const initialTickers = serverWatchlist.items.map((it) => it.ticker)

  // Chỉ nhúng đúng các mã nằm trong Watchlist của user vào SSR HTML (~4KB thay vì ~400KB của 1.560 mã).
  // Toàn bộ danh mục tìm kiếm 1.560+ mã và 5 lớp tín hiệu (Red Flag, Nowcast, KQKD, Hàng hóa, AI)
  // được WatchlistManager tự động nạp ngầm bất đồng bộ ngay sau khi hiển thị bảng (< 10ms TTFB).
  let allManifestStocks: WatchlistManifestStock[] = []
  let consensusStocks: Record<string, WatchlistConsensusEntry> = {}

  if (isAuthenticated && initialTickers.length > 0) {
    const tickerSet = new Set(initialTickers.map((t) => t.toUpperCase()))
    const subset = buildWatchlistUniverse({ isVip, onlyTickers: tickerSet })
    allManifestStocks = subset.stocks
    consensusStocks = subset.consensus
  }

  const initialUser = isAuthenticated
    ? { email: serverWatchlist.userEmail || '', id: serverWatchlist.userId || '' }
    : null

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
            Trung tâm theo dõi cổ phiếu cá nhân: quản lý nhiều danh mục con, đặt giá mục tiêu vùng mua, ghi chú luận điểm, theo dõi tin tức CBTT &amp; báo cáo CTCK mới nhất.
          </p>
        </div>

        <AuthGate
          isLoggedIn={isAuthenticated}
          variant="blur"
          blurHeight={260}
          preview={<WatchlistGuestPreview />}
          title="Đăng nhập để xem & quản lý Danh Mục Theo Dõi"
          subtitle="Tạo tài khoản miễn phí chỉ mất 3 giây bằng Google để lưu trữ danh mục cổ phiếu yêu thích và đồng bộ dữ liệu thời gian thực trên mọi thiết bị."
          features={[
            'Tạo nhiều danh mục theo dõi, đặt giá mục tiêu vùng mua & ghi chú đầu tư',
            'Cập nhật tự động Công bố thông tin, Tin tức & Báo cáo CTCK cho đúng mã bạn theo dõi',
            'Theo dõi P/E, P/B, ROE, % biến động & Upside đồng thuận CTCK tức thì',
          ]}
          ctaText="Đăng nhập tài khoản miễn phí"
        >
          <WatchlistManager
            allManifestStocks={allManifestStocks}
            consensusStocks={consensusStocks}
            initialWatchlists={serverWatchlist.watchlists}
            initialItems={serverWatchlist.items}
            initialTickers={initialTickers}
            initialUser={initialUser}
            initialIsVip={isVip}
            initialSignals={null}
          />
        </AuthGate>
      </main>
    </div>
  )
}
