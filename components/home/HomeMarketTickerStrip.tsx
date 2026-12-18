import Link from 'next/link'
import { TrendingUp, TrendingDown, Minus, ArrowUpRight, Activity } from 'lucide-react'
import type { MarketIndexItem } from '@/lib/longlivestock'
import { cn } from '@/lib/utils'

interface HomeMarketTickerStripProps {
  indices: MarketIndexItem[]
  breadth?: {
    up: number
    down: number
    flat: number
  }
  asof?: string
}

const SHORT_LABEL_MAP: Record<string, string> = {
  VNINDEX: 'VN-Index',
  VN30: 'VN30',
  HNXINDEX: 'HNX',
  UPCOMINDEX: 'UPCOM',
  USDVND: 'USD/VND',
  GOLD: 'Vàng',
  BRENT: 'Brent',
}

const DISPLAY_ORDER = ['VNINDEX', 'VN30', 'HNXINDEX', 'UPCOMINDEX', 'USDVND', 'GOLD', 'BRENT']

function formatIndexPrice(item: MarketIndexItem): string {
  if (item.id === 'USDVND') {
    return Math.round(item.price).toLocaleString('vi-VN')
  }
  return item.price.toLocaleString('vi-VN', {
    minimumFractionDigits: item.price >= 1000 ? 2 : 2,
    maximumFractionDigits: 2,
  })
}

export function HomeMarketTickerStrip({
  indices,
  breadth,
  asof,
}: HomeMarketTickerStripProps) {
  const byId = new Map(indices.map((i) => [i.id.toUpperCase(), i]))
  const ordered = DISPLAY_ORDER.map((id) => byId.get(id)).filter(
    (x): x is MarketIndexItem => Boolean(x)
  )

  if (ordered.length === 0) return null

  const hasBreadth = Boolean(breadth && (breadth.up > 0 || breadth.down > 0 || breadth.flat > 0))

  return (
    <section
      aria-label="Chỉ số thị trường chứng khoán Việt Nam và thế giới"
      className="border-b border-white/8 bg-[#0e121a]/95 px-3 py-2 sm:px-4 lg:px-6"
    >
      <div className="flex items-center justify-between gap-3">
        {/* Scrollable horizontal ticker strip */}
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Link
            href="/thi-truong"
            prefetch={false}
            className="hidden shrink-0 items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400 transition-colors hover:bg-emerald-500/20 xl:inline-flex"
          >
            <Activity className="size-3" />
            <span>Nhịp thị trường</span>
          </Link>

          {ordered.map((item) => {
            const isUp = item.chg > 0
            const isDown = item.chg < 0
            const shortLabel = SHORT_LABEL_MAP[item.id.toUpperCase()] || item.label
            const isVnIndex = ['VNINDEX', 'VN30', 'HNXINDEX', 'UPCOMINDEX'].includes(
              item.id.toUpperCase()
            )

            return (
              <Link
                key={item.id}
                href="/thi-truong"
                prefetch={false}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1 text-xs transition-colors',
                  isVnIndex
                    ? 'border-white/10 bg-[#151a24] hover:border-emerald-500/40'
                    : 'border-white/6 bg-[#11151e] hover:border-white/15'
                )}
                title={`${item.label}: ${formatIndexPrice(item)}${item.unit ? ` ${item.unit}` : ''} (${item.chg > 0 ? '+' : ''}${item.chg.toFixed(2)}%)`}
              >
                <span className="font-semibold text-[#cbd5e1]">{shortLabel}</span>
                <span className="font-mono font-bold tabular-nums text-[#f0f3f6]">
                  {formatIndexPrice(item)}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums',
                    isUp
                      ? 'text-emerald-400'
                      : isDown
                      ? 'text-rose-400'
                      : 'text-amber-400'
                  )}
                >
                  {isUp ? (
                    <TrendingUp className="size-3" />
                  ) : isDown ? (
                    <TrendingDown className="size-3" />
                  ) : (
                    <Minus className="size-3" />
                  )}
                  <span>
                    {isUp ? '+' : ''}
                    {item.chg.toFixed(2)}%
                  </span>
                </span>
              </Link>
            )
          })}

          {hasBreadth && breadth && (
            <Link
              href="/nganh"
              prefetch={false}
              className="hidden shrink-0 items-center gap-2 rounded-lg border border-white/8 bg-[#121620] px-2.5 py-1 font-mono text-[11px] transition-colors hover:border-emerald-500/35 lg:inline-flex"
              title={`Độ rộng toàn thị trường${asof ? ` (phiên ${asof})` : ''}`}
            >
              <span className="font-sans text-[10px] font-semibold text-[#94a3b8]">Độ rộng</span>
              <span className="font-bold text-emerald-400">▲ {breadth.up}</span>
              <span className="text-amber-400">■ {breadth.flat}</span>
              <span className="font-bold text-rose-400">▼ {breadth.down}</span>
            </Link>
          )}
        </div>

        {/* Quick link to /thi-truong */}
        <Link
          href="/thi-truong"
          prefetch={false}
          className="hidden shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] transition-colors hover:border-emerald-500/40 hover:text-emerald-300 md:inline-flex"
        >
          <span>P/E VN-Index</span>
          <ArrowUpRight className="size-3.5 text-emerald-400" />
        </Link>
      </div>
    </section>
  )
}
