'use client'

import React from 'react'
import Link from 'next/link'
import {
  Anchor,
  Zap,
  Fish,
  Package,
  Radio,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react'
import type { HomeNowcastOverview, NowcastDomain, NowcastVerdict } from '@/lib/nowcast-service'
import { cn } from '@/lib/utils'

interface NowcastSectorStripProps {
  overview: HomeNowcastOverview
}

function getDomainConfig(domain: NowcastDomain) {
  switch (domain) {
    case 'maritime':
      return {
        Icon: Anchor,
        border: 'border-sky-500/25 hover:border-sky-500/50',
        iconBg: 'bg-sky-500/15 text-sky-400',
        statColor: 'text-sky-300',
        pillHover: 'hover:border-sky-400/50 hover:text-sky-300',
      }
    case 'power':
      return {
        Icon: Zap,
        border: 'border-amber-500/25 hover:border-amber-500/50',
        iconBg: 'bg-amber-500/15 text-amber-400',
        statColor: 'text-amber-300',
        pillHover: 'hover:border-amber-400/50 hover:text-amber-300',
      }
    case 'seafood':
      return {
        Icon: Fish,
        border: 'border-cyan-500/25 hover:border-cyan-500/50',
        iconBg: 'bg-cyan-500/15 text-cyan-400',
        statColor: 'text-cyan-300',
        pillHover: 'hover:border-cyan-400/50 hover:text-cyan-300',
      }
    case 'customs':
    default:
      return {
        Icon: Package,
        border: 'border-violet-500/25 hover:border-violet-500/50',
        iconBg: 'bg-violet-500/15 text-violet-400',
        statColor: 'text-violet-300',
        pillHover: 'hover:border-violet-400/50 hover:text-violet-300',
      }
  }
}

function getVerdictChip(verdict: NowcastVerdict) {
  switch (verdict) {
    case 'positive':
      return {
        cls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
        Icon: TrendingUp,
      }
    case 'caution':
      return {
        cls: 'border-rose-500/35 bg-rose-500/12 text-rose-300',
        Icon: TrendingDown,
      }
    default:
      return {
        cls: 'border-amber-500/35 bg-amber-500/12 text-amber-300',
        Icon: Minus,
      }
  }
}

export function NowcastSectorStrip({ overview }: NowcastSectorStripProps) {
  if (!overview?.cards?.length) return null

  return (
    <section
      aria-label="Tín hiệu sớm trước BCTC 4 ngành thực địa"
      className="border-b border-[#1f242d] bg-[#0d1118] px-3 py-3 sm:px-4 lg:px-6"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
            <Radio className="size-3 animate-pulse" />
            Tín hiệu sớm trước BCTC (Nowcast)
          </span>
          <span className="text-xs text-[#9aa0a6]">
            Đọc trước xu hướng KQKD từ dữ liệu thực địa Cảng vụ · NSMO · VASEP · Hải quan
          </span>
        </div>
        <span className="text-[11px] font-mono text-[#7c8594]">{overview.updatedLabel}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {overview.cards.map((card) => {
          const dom = getDomainConfig(card.domain)
          const ver = getVerdictChip(card.verdict)
          const DomainIcon = dom.Icon
          const VerdictIcon = ver.Icon

          return (
            <div
              key={card.domain}
              className={cn(
                'rounded-xl border bg-[#121722]/90 p-3 flex flex-col justify-between gap-2 transition-all',
                dom.border
              )}
            >
              <div className="space-y-1.5">
                {/* Top row: domain + verdict */}
                <div className="flex items-center justify-between gap-1.5">
                  <Link
                    href={card.hubHref}
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f0f3f6] hover:text-white transition-colors"
                  >
                    <span className={cn('flex size-6 items-center justify-center rounded-lg', dom.iconBg)}>
                      <DomainIcon className="size-3.5" />
                    </span>
                    <span>{card.domainLabel}</span>
                  </Link>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold shrink-0',
                      ver.cls
                    )}
                  >
                    <VerdictIcon className="size-2.5" />
                    <span>{card.verdictLabel}</span>
                  </span>
                </div>

                {/* Big stat + sub */}
                <div className="flex items-baseline gap-2 pt-0.5">
                  <span className={cn('font-mono text-lg font-extrabold tracking-tight', dom.statColor)}>
                    {card.keyStat}
                  </span>
                  <span className="text-[11px] text-[#8b949e] truncate">{card.keyStatSub}</span>
                </div>

                {/* Headline */}
                <p className="text-[11.5px] text-[#cbd5e1] leading-snug line-clamp-2">
                  {card.headline}
                </p>
              </div>

              {/* Footer: clickable top tickers + hub link */}
              <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[#1f2633]">
                <div className="flex flex-wrap items-center gap-1">
                  {card.topTickers.map((t) => (
                    <Link
                      key={t.ticker}
                      href={`/stock/${t.ticker}`}
                      prefetch={false}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border border-[#263042] bg-[#0d1118] px-1.5 py-0.5 text-[10.5px] font-mono font-bold text-[#e2e8f0] transition-colors',
                        dom.pillHover
                      )}
                    >
                      <span>{t.ticker}</span>
                      <span className="text-[9.5px] font-semibold text-emerald-400">{t.badge}</span>
                    </Link>
                  ))}
                </div>
                <Link
                  href={card.hubHref}
                  prefetch={false}
                  title={`Xem chi tiết ${card.domainLabel}`}
                  className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#8b949e] hover:text-[#f0f3f6] shrink-0"
                >
                  <span>Hub</span>
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
