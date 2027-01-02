import fs from 'node:fs'
import path from 'node:path'
import type { Metadata } from 'next'
import { Star } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { WatchlistManager } from '@/components/watchlist/WatchlistManager'
import { AuthGate } from '@/components/auth/AuthGate'
import { getAllStocks } from '@/lib/longlivestock'
import { getLocalSsiQuote } from '@/lib/ssi-market-sync'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { getUserWatchlist } from '@/lib/watchlist-service'
import { getWatchlistSignalsForTickers } from '@/lib/watchlist-signals-service'
import type { WatchlistSignalsPayload } from '@/lib/watchlist-signals-types'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'
import { getReadOnlyDb } from '@/lib/sqlite-cache'
import {
  computeAnalystConsensus,
  deduplicateCompanyReports,
  type CompanyReportItem,
} from '@/lib/company-reports-service'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const PRICE_CHANGES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'stock_price_changes.json')
const EXCHANGES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'stock_exchanges.json')
const AGM_KTPL_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'agm_ktpl_snapshot.json')
const COMPANY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports.db')
const COMPANY_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports_snapshot.json')

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Danh Mục Theo Dõi (Watchlist) · Dữ Liệu Đầu Tư',
  description:
    'Tự tạo và quản lý danh mục cổ phiếu theo dõi cá nhân, đồng bộ tức thì trên mọi thiết bị.',
  alternates: {
    canonical: '/danh-muc',
  },
}

// Cache nhẹ giá mục tiêu đồng thuận CTCK theo từng mã (tự làm mới khi file DB/snapshot thay đổi)
let consensusTargetCache: {
  mtimeMs: number
  checkedAt: number
  map: Record<string, { targetPriceVnd: number; sources: number; dominantLabel: string | null }>
} | null = null

function getConsensusTargetMap(): Record<
  string,
  { targetPriceVnd: number; sources: number; dominantLabel: string | null }
> {
  const now = Date.now()
  if (consensusTargetCache && now - consensusTargetCache.checkedAt < 30_000) {
    return consensusTargetCache.map
  }

  let mtimeMs = 0
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ COMPANY_DB_PATH)) {
      mtimeMs = fs.statSync(/*turbopackIgnore: true*/ COMPANY_DB_PATH).mtimeMs
    } else if (fs.existsSync(/*turbopackIgnore: true*/ COMPANY_SNAPSHOT_PATH)) {
      mtimeMs = fs.statSync(/*turbopackIgnore: true*/ COMPANY_SNAPSHOT_PATH).mtimeMs
    }
  } catch {}

  if (consensusTargetCache && consensusTargetCache.mtimeMs === mtimeMs && mtimeMs > 0) {
    consensusTargetCache.checkedAt = now
    return consensusTargetCache.map
  }

  let rows: CompanyReportItem[] = []
  const db = getReadOnlyDb(COMPANY_DB_PATH)
  if (db) {
    try {
      rows = db
        .prepare(
          `SELECT id, symbol, title, slug, source, date, display_date as displayDate,
                  recommendation, target_price as targetPrice, page_count as pageCount,
                  description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
           FROM company_reports
           WHERE target_price IS NOT NULL AND target_price > 0
           ORDER BY date DESC, id DESC`
        )
        .all() as unknown as CompanyReportItem[]
    } catch {}
  }
  if (rows.length === 0) {
    rows = readLiveJsonFile<CompanyReportItem[]>(COMPANY_SNAPSHOT_PATH, [], 60_000).filter(
      (r) => r.targetPrice != null && r.targetPrice > 0
    )
  }

  const bySymbol = new Map<string, CompanyReportItem[]>()
  for (const r of rows) {
    const sym = (r.symbol || '').toUpperCase().trim()
    if (!sym) continue
    const list = bySymbol.get(sym)
    if (list) list.push(r)
    else bySymbol.set(sym, [r])
  }

  const map: Record<string, { targetPriceVnd: number; sources: number; dominantLabel: string | null }> = {}
  for (const [sym, items] of bySymbol.entries()) {
    const deduped = deduplicateCompanyReports(items)
    const consensus = computeAnalystConsensus(deduped)
    if (consensus?.avgTargetPrice && consensus.avgTargetPrice > 0) {
      map[sym] = {
        targetPriceVnd: consensus.avgTargetPrice,
        sources: consensus.targetPriceCount,
        dominantLabel: consensus.dominantLabel,
      }
    }
  }

  consensusTargetCache = { mtimeMs, checkedAt: now, map }
  return map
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

  // Guest chưa đăng nhập: không nhúng 1.560+ mã xuống HTML (giảm ~95% payload & bảo mật dữ liệu)
  let allManifestStocks: {
    t: string
    n: string
    e: string
    px: number | null
    d1: number | null
    val: number | null
    cap: number | null
    pe: number | null
    peAdj: number | null
    ktpl: number | null
    hasKtpl: boolean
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
  const consensusStocks: Record<
    string,
    { targetPriceVnd: number; upside: number; sources: number; dominantLabel: string | null }
  > = {}

  if (isAuthenticated) {
    const allStocks = getAllStocks()
    const priceChangesMap = readLiveJsonFile<Record<string, any>>(PRICE_CHANGES_PATH, {}, 30_000)
    const exchangeMap = readLiveJsonFile<Record<string, string>>(EXCHANGES_PATH, {}, 60_000)
    const ktplMap = readLiveJsonFile<Record<string, { ktplRate?: number }>>(AGM_KTPL_PATH, {}, 60_000)
    const targetMap = getConsensusTargetMap()

    allManifestStocks = allStocks.map((s) => {
      const pc = priceChangesMap[s.t]
      const ssi = getLocalSsiQuote(s.t)
      const effectivePxK = ssi?.priceK && ssi.priceK > 0 ? ssi.priceK : s.px
      const d1 =
        ssi?.changePercent != null && Number.isFinite(ssi.changePercent) ? ssi.changePercent : null
      const val =
        ssi?.accumulatedVal != null && Number.isFinite(ssi.accumulatedVal) ? ssi.accumulatedVal : null

      const ktplRaw = ktplMap[s.t]?.ktplRate
      const hasKtpl = typeof ktplRaw === 'number' && Number.isFinite(ktplRaw) && ktplRaw > 0
      const ktpl = isVip && typeof ktplRaw === 'number' && Number.isFinite(ktplRaw) ? ktplRaw : null
      const peAdj =
        isVip && s.pe != null && s.pe > 0 && ktpl != null && ktpl > 0 && ktpl < 100
          ? Math.round((s.pe / (1 - ktpl / 100)) * 10) / 10
          : isVip
            ? s.pe ?? null
            : null

      const targetInfo = targetMap[s.t.toUpperCase()]
      if (targetInfo && effectivePxK != null && effectivePxK > 0) {
        const currentVnd = effectivePxK * 1000
        const upsidePct = ((targetInfo.targetPriceVnd - currentVnd) / currentVnd) * 100
        if (Number.isFinite(upsidePct) && Math.abs(upsidePct) <= 500) {
          consensusStocks[s.t.toUpperCase()] = {
            targetPriceVnd: targetInfo.targetPriceVnd,
            upside: Math.round(upsidePct * 10) / 10,
            sources: targetInfo.sources,
            dominantLabel: targetInfo.dominantLabel,
          }
        }
      }

      return {
        t: s.t,
        n: s.n,
        e: s.e || exchangeMap[s.t] || 'UPCOM',
        px: effectivePxK,
        d1,
        val,
        cap: s.cap ?? null,
        pe: s.pe,
        peAdj,
        ktpl,
        hasKtpl,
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
  }

  const initialTickers = serverWatchlist.items.map((it) => it.ticker)
  const initialUser = isAuthenticated
    ? { email: serverWatchlist.userEmail || '', id: serverWatchlist.userId || '' }
    : null

  // Nạp sẵn 5 lớp tín hiệu liên tab (Red Flag + Nowcast + KQKD + Hàng hóa + Nghiên cứu AI) cho các mã trong Watchlist
  let initialSignals: WatchlistSignalsPayload | null = null
  if (isAuthenticated && initialTickers.length > 0) {
    try {
      initialSignals = await getWatchlistSignalsForTickers(initialTickers, { isVip })
    } catch {
      initialSignals = null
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
            initialSignals={initialSignals}
          />
        </AuthGate>
      </main>
    </div>
  )
}
