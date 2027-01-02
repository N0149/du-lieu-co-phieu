'use client'

import React, { useMemo } from 'react'
import {
  ShieldAlert,
  BarChart3,
  Radio,
  Flame,
  Sparkles,
  Loader2,
  X,
  Columns3,
} from 'lucide-react'
import type { WatchlistStockSignals } from '@/lib/watchlist-signals-types'
import { cn } from '@/lib/utils'

export type WatchlistSignalFilter =
  | 'all'
  | 'redFlag'
  | 'kqkd'
  | 'nowcast'
  | 'commodity'
  | 'aiScore'

interface WatchlistSignalsStripProps {
  tickers: string[]
  signalsMap: Record<string, WatchlistStockSignals>
  periodLabel: string | null
  loading: boolean
  activeFilter: WatchlistSignalFilter
  onFilterChange: (filter: WatchlistSignalFilter) => void
  isRadarPresetActive: boolean
  onToggleRadarPreset: () => void
}

export function WatchlistSignalsStrip({
  tickers,
  signalsMap,
  periodLabel,
  loading,
  activeFilter,
  onFilterChange,
  isRadarPresetActive,
  onToggleRadarPreset,
}: WatchlistSignalsStripProps) {
  const stats = useMemo(() => {
    let redFlagDanger = 0
    let redFlagCaution = 0
    let redFlagTotalFlagged = 0
    let kqkdReported = 0
    let kqkdStrong = 0
    let nowcastTotal = 0
    let nowcastPositive = 0
    let nowcastCaution = 0
    let commodityTotal = 0
    let commodityStrong = 0
    let aiTotal = 0

    for (const raw of tickers) {
      const sig = signalsMap[raw.toUpperCase()]
      if (!sig) continue

      if (sig.redFlag) {
        if (sig.redFlag.failCount > 0) {
          redFlagDanger++
          redFlagTotalFlagged++
        } else if (sig.redFlag.warnCount > 0) {
          redFlagCaution++
          redFlagTotalFlagged++
        }
      }

      if (sig.earnings) {
        kqkdReported++
        if (
          sig.earnings.npTrend === 'turnaround' ||
          (sig.earnings.npYoY != null && sig.earnings.npYoY >= 20)
        ) {
          kqkdStrong++
        }
      }

      if (sig.nowcast) {
        nowcastTotal++
        if (sig.nowcast.verdict === 'positive') nowcastPositive++
        else if (sig.nowcast.verdict === 'caution') nowcastCaution++
      }

      if (sig.commodity) {
        commodityTotal++
        if (sig.commodity.strongMover) commodityStrong++
      }

      if (sig.aiResearch) {
        aiTotal++
      }
    }

    return {
      redFlagDanger,
      redFlagCaution,
      redFlagTotalFlagged,
      kqkdReported,
      kqkdStrong,
      nowcastTotal,
      nowcastPositive,
      nowcastCaution,
      commodityTotal,
      commodityStrong,
      aiTotal,
    }
  }, [tickers, signalsMap])

  if (tickers.length === 0) return null

  const cards: Array<{
    key: Exclude<WatchlistSignalFilter, 'all'>
    label: string
    count: number
    sub: string
    Icon: React.ComponentType<{ className?: string }>
    accentActive: string
    accentIdle: string
    iconColor: string
    valueColor: string
  }> = [
    {
      key: 'redFlag',
      label: 'Cờ Rủi Ro BCTC',
      count: stats.redFlagTotalFlagged,
      sub:
        stats.redFlagDanger > 0
          ? `${stats.redFlagDanger} cờ đỏ · ${stats.redFlagCaution} lưu ý`
          : stats.redFlagCaution > 0
          ? `${stats.redFlagCaution} mã cần lưu ý`
          : 'Không có cờ rủi ro lớn',
      Icon: ShieldAlert,
      accentActive: 'border-rose-500/60 bg-rose-500/15 ring-1 ring-rose-500/30',
      accentIdle:
        stats.redFlagDanger > 0
          ? 'border-rose-500/30 bg-rose-500/[0.05] hover:border-rose-500/50'
          : 'border-white/8 bg-[#14171f] hover:border-white/20',
      iconColor: stats.redFlagDanger > 0 ? 'text-rose-400' : 'text-amber-400',
      valueColor:
        stats.redFlagDanger > 0
          ? 'text-rose-400'
          : stats.redFlagCaution > 0
          ? 'text-amber-300'
          : 'text-emerald-400',
    },
    {
      key: 'kqkd',
      label: `KQKD ${periodLabel || 'Mới nhất'}`,
      count: stats.kqkdReported,
      sub:
        stats.kqkdReported > 0
          ? `${stats.kqkdReported}/${tickers.length} đã ra BCTC${stats.kqkdStrong > 0 ? ` · ${stats.kqkdStrong} tăng mạnh` : ''}`
          : 'Chưa có mã ra BCTC kỳ này',
      Icon: BarChart3,
      accentActive: 'border-emerald-500/60 bg-emerald-500/15 ring-1 ring-emerald-500/30',
      accentIdle: 'border-white/8 bg-[#14171f] hover:border-emerald-500/35',
      iconColor: 'text-emerald-400',
      valueColor: stats.kqkdReported > 0 ? 'text-emerald-400' : 'text-[#9EACB9]',
    },
    {
      key: 'nowcast',
      label: 'Nowcast Thực Địa',
      count: stats.nowcastTotal,
      sub:
        stats.nowcastTotal > 0
          ? `${stats.nowcastPositive} tích cực${stats.nowcastCaution > 0 ? ` · ${stats.nowcastCaution} thận trọng` : ''}`
          : 'Cảng, Điện, Thủy sản, XNK',
      Icon: Radio,
      accentActive: 'border-sky-500/60 bg-sky-500/15 ring-1 ring-sky-500/30',
      accentIdle: 'border-white/8 bg-[#14171f] hover:border-sky-500/35',
      iconColor: 'text-sky-400',
      valueColor: stats.nowcastTotal > 0 ? 'text-sky-300' : 'text-[#9EACB9]',
    },
    {
      key: 'commodity',
      label: 'Hàng Hóa Tác Động',
      count: stats.commodityTotal,
      sub:
        stats.commodityStrong > 0
          ? `${stats.commodityStrong} mã biến động mạnh`
          : stats.commodityTotal > 0
          ? 'Đầu ra & đầu vào ổn định'
          : 'Không có mã gắn hàng hóa',
      Icon: Flame,
      accentActive: 'border-orange-500/60 bg-orange-500/15 ring-1 ring-orange-500/30',
      accentIdle:
        stats.commodityStrong > 0
          ? 'border-orange-500/30 bg-orange-500/[0.05] hover:border-orange-500/50'
          : 'border-white/8 bg-[#14171f] hover:border-orange-500/35',
      iconColor: 'text-orange-400',
      valueColor: stats.commodityTotal > 0 ? 'text-orange-300' : 'text-[#9EACB9]',
    },
    {
      key: 'aiScore',
      label: 'Nghiên Cứu AI',
      count: stats.aiTotal,
      sub:
        stats.aiTotal > 0
          ? `${stats.aiTotal} mã có báo cáo RNAV / 3-Engine`
          : 'Chưa có bài AI trong nhóm này',
      Icon: Sparkles,
      accentActive: 'border-violet-500/60 bg-violet-500/15 ring-1 ring-violet-500/30',
      accentIdle: 'border-white/8 bg-[#14171f] hover:border-violet-500/35',
      iconColor: 'text-violet-400',
      valueColor: stats.aiTotal > 0 ? 'text-violet-300' : 'text-[#9EACB9]',
    },
  ]

  return (
    <div className="rounded-xl border border-white/10 bg-[#10141d] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-white">
            <Radio className="size-3.5 text-emerald-400" />
            <span>Radar Tín Hiệu Danh Mục</span>
          </span>
          <span className="hidden sm:inline text-[11px] text-[#8B949E]">
            Liên kết tự động từ BCTC · KQKD · Nowcast · Hàng hóa · Nghiên cứu AI (nhấn để lọc nhanh)
          </span>
          {loading && (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
              <Loader2 className="size-3 animate-spin" />
              <span>Đang đồng bộ...</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2 py-1 text-[11px] font-semibold text-[#cbd5e1] cursor-pointer transition-colors"
            >
              <X className="size-3" />
              <span>Bỏ lọc</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleRadarPreset}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
              isRadarPresetActive
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-white/12 bg-[#14171f] text-[#cbd5e1] hover:border-emerald-500/40 hover:text-emerald-300'
            )}
            title="Chuyển nhanh bảng sang 5 cột Tín hiệu liên tab (KQKD, Rủi ro, Nowcast, Hàng hóa, Điểm AI)"
          >
            <Columns3 className="size-3.5" />
            <span>{isRadarPresetActive ? 'Đang bật bộ cột Radar' : 'Hiện 5 cột Radar'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {cards.map((c) => {
          const isActive = activeFilter === c.key
          const Icon = c.Icon
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onFilterChange(isActive ? 'all' : c.key)}
              className={cn(
                'rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1',
                isActive ? c.accentActive : c.accentIdle
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10.5px] font-semibold text-[#cbd5e1] truncate">
                  {c.label}
                </span>
                <Icon className={cn('size-3.5 shrink-0', c.iconColor)} />
              </div>
              <div className="flex items-baseline gap-1">
                <span className={cn('font-mono text-base font-black leading-none', c.valueColor)}>
                  {c.count}
                </span>
                <span className="text-[10px] text-[#8B949E]">mã</span>
              </div>
              <span className="text-[10px] text-[#8B949E] truncate">{c.sub}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
