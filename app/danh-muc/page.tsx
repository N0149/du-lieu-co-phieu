import path from 'node:path'
import type { Metadata } from 'next'
import { Star } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { WatchlistManager } from '@/components/watchlist/WatchlistManager'
import { AuthGate } from '@/components/auth/AuthGate'
import { getAllStocks } from '@/lib/longlivestock'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { stocks, upside, marginOfSafety } from '@/lib/data'
import { getUserWatchlist } from '@/lib/watchlist-service'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const PRICE_CHANGES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'stock_price_changes.json')
const EXCHANGES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'stock_exchanges.json')
const AGM_KTPL_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'agm_ktpl_snapshot.json')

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
  // 1. Tải trước Watchlist từ Server (SSR qua RAM auth cache ~1ms)
  const serverWatchlist = await getUserWatchlist()
  const isAuthenticated = serverWatchlist.isAuthenticated

  // Guest chưa đăng nhập: không nhúng 1.560 mã & curatedStocks RNAV xuống HTML (giảm ~95% payload & bảo mật dữ liệu)
  let allManifestStocks: {
    t: string
    n: string
    e: string
    px: number | null
    cap: number | null
    pe: number | null
    peAdj: number | null
    ktpl: number | null
    pb: number | null
    roe: number | null
    dy: number | null
    w1: number | null
    m1: number | null
    m3: number | null
    m6: number | null
    y1: number | null
    ytd: number | null
  }[] = []
  const curatedStocks: Record<
    string,
    { rnav: number; upside: number; mos: number; status: string; updated: boolean }
  > = {}

  if (isAuthenticated) {
    const allStocks = getAllStocks()
    const priceChangesMap = readLiveJsonFile<Record<string, any>>(PRICE_CHANGES_PATH, {}, 30_000)
    const exchangeMap = readLiveJsonFile<Record<string, string>>(EXCHANGES_PATH, {}, 60_000)
    const ktplMap = readLiveJsonFile<Record<string, { ktplRate?: number }>>(AGM_KTPL_PATH, {}, 60_000)

    allManifestStocks = allStocks.map((s) => {
      const pc = priceChangesMap[s.t]
      const ktplRaw = ktplMap[s.t]?.ktplRate
      const ktpl = typeof ktplRaw === 'number' && Number.isFinite(ktplRaw) ? ktplRaw : null
      const peAdj =
        s.pe != null && s.pe > 0 && ktpl != null && ktpl > 0 && ktpl < 100
          ? Math.round((s.pe / (1 - ktpl / 100)) * 10) / 10
          : s.pe ?? null
      return {
        t: s.t,
        n: s.n,
        e: s.e || exchangeMap[s.t] || 'HOSE',
        px: s.px,
        cap: s.cap ?? null,
        pe: s.pe,
        peAdj,
        ktpl,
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

    for (const s of stocks) {
      curatedStocks[s.ticker] = {
        rnav: s.rnav,
        upside: upside(s),
        mos: marginOfSafety(s),
        status: s.status,
        updated: s.updated,
      }
    }
  }

  const initialTickers = serverWatchlist.items.map((it) => it.ticker)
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
            Thêm, theo dõi và quản lý các cổ phiếu bạn quan tâm với dữ liệu định giá, thị giá và chỉ số tài chính cập nhật tự động.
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
