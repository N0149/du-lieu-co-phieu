import React from 'react'
import { formatBillionVnd, type MarketSummary } from '@/lib/industry-types'
import { TrendingUp, Layers, DollarSign, PieChart, Activity, Building2 } from 'lucide-react'

interface IndustryOverviewCardsProps {
  summary: MarketSummary
  baseSummary?: MarketSummary
  isExcluded?: boolean
}

export function IndustryOverviewCards({
  summary,
  baseSummary,
  isExcluded = false,
}: IndustryOverviewCardsProps) {
  const peDelta =
    isExcluded && baseSummary && baseSummary.pe > 0
      ? summary.pe - baseSummary.pe
      : null
  const pbDelta =
    isExcluded && baseSummary && baseSummary.pb > 0
      ? summary.pb - baseSummary.pb
      : null
  const capPctDelta =
    isExcluded && baseSummary && baseSummary.marketCap > 0
      ? ((summary.marketCap - baseSummary.marketCap) / baseSummary.marketCap) * 100
      : null
  const lnstPctDelta =
    isExcluded && baseSummary && baseSummary.lnst > 0
      ? ((summary.lnst - baseSummary.lnst) / baseSummary.lnst) * 100
      : null

  const cards = [
    {
      label: 'SL CỔ PHIẾU',
      value: summary.trackedSymbols.toLocaleString('vi-VN'),
      deltaBadge: null as string | null,
      deltaTone: 'neutral' as 'good' | 'warn' | 'neutral',
      subLabel: `Tổng ${summary.totalSymbols.toLocaleString('vi-VN')} mã niêm yết`,
      icon: Layers,
      color: 'text-blue-400',
      bgColor: 'bg-blue-500/10',
      borderColor: 'border-blue-500/20',
    },
    {
      label: 'TỔNG VỐN HÓA',
      value: formatBillionVnd(summary.marketCap),
      deltaBadge:
        capPctDelta != null && Math.abs(capPctDelta) >= 0.1
          ? `${capPctDelta > 0 ? '+' : ''}${capPctDelta.toFixed(1)}%`
          : null,
      deltaTone: 'warn' as const,
      subLabel: isExcluded ? 'Đã loại trừ cổ phiếu chọn' : 'Toàn bộ 3 sàn (HOSE, HNX, UPCoM)',
      icon: Building2,
      color: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10',
      borderColor: isExcluded ? 'border-amber-500/40' : 'border-emerald-500/20',
    },
    {
      label: 'P/E THỊ TRƯỜNG',
      value: summary.pe.toFixed(2),
      deltaBadge:
        peDelta != null && Math.abs(peDelta) >= 0.01
          ? `${peDelta > 0 ? '+' : ''}${peDelta.toFixed(2)}`
          : null,
      deltaTone: peDelta != null && peDelta < 0 ? ('good' as const) : ('warn' as const),
      subLabel: isExcluded ? 'P/E Harmonic sau loại trừ' : 'Định giá P/E vốn hóa bình quân',
      icon: Activity,
      color: isExcluded ? 'text-emerald-400' : 'text-amber-400',
      bgColor: isExcluded ? 'bg-emerald-500/10' : 'bg-amber-500/10',
      borderColor: isExcluded ? 'border-emerald-500/40' : 'border-amber-500/20',
    },
    {
      label: 'P/B THỊ TRƯỜNG',
      value: summary.pb.toFixed(2),
      deltaBadge:
        pbDelta != null && Math.abs(pbDelta) >= 0.01
          ? `${pbDelta > 0 ? '+' : ''}${pbDelta.toFixed(2)}`
          : null,
      deltaTone: pbDelta != null && pbDelta < 0 ? ('good' as const) : ('warn' as const),
      subLabel: isExcluded ? 'P/B Harmonic sau loại trừ' : 'Định giá P/B vốn hóa bình quân',
      icon: PieChart,
      color: isExcluded ? 'text-emerald-400' : 'text-purple-400',
      bgColor: isExcluded ? 'bg-emerald-500/10' : 'bg-purple-500/10',
      borderColor: isExcluded ? 'border-emerald-500/40' : 'border-purple-500/20',
    },
    {
      label: `DOANH THU KỲ ${summary.latestQuarter || 'GẦN NHẤT'}`,
      value: formatBillionVnd(summary.revenue),
      deltaBadge: null as string | null,
      deltaTone: 'neutral' as const,
      subLabel: isExcluded
        ? 'Đã loại trừ cổ phiếu chọn'
        : summary.revenueYoy != null
        ? `Tăng trưởng YoY: ${summary.revenueYoy > 0 ? '+' : ''}${summary.revenueYoy}%`
        : 'Tổng doanh thu quý',
      icon: DollarSign,
      color: 'text-cyan-400',
      bgColor: 'bg-cyan-500/10',
      borderColor: isExcluded ? 'border-amber-500/40' : 'border-cyan-500/20',
    },
    {
      label: `LNST KỲ ${summary.latestQuarter || 'GẦN NHẤT'}`,
      value: formatBillionVnd(summary.lnst),
      deltaBadge:
        lnstPctDelta != null && Math.abs(lnstPctDelta) >= 0.1
          ? `${lnstPctDelta > 0 ? '+' : ''}${lnstPctDelta.toFixed(1)}%`
          : null,
      deltaTone: 'warn' as const,
      subLabel: isExcluded
        ? 'Đã loại trừ cổ phiếu chọn'
        : summary.lnstYoy != null
        ? `Tăng trưởng YoY: ${summary.lnstYoy > 0 ? '+' : ''}${summary.lnstYoy}%`
        : 'Lợi nhuận sau thuế quý',
      icon: TrendingUp,
      color: 'text-rose-400',
      bgColor: 'bg-rose-500/10',
      borderColor: isExcluded ? 'border-amber-500/40' : 'border-rose-500/20',
    },
  ]

  const hasRatios =
    summary.roe != null ||
    summary.roa != null ||
    summary.grossMargin != null ||
    summary.netMargin != null

  return (
    <div className="space-y-3">
      {/* 6 thẻ chính */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className={`flex flex-col justify-between rounded-xl border ${card.borderColor} bg-[#161a23] p-3.5 shadow-sm transition-all hover:border-white/20`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold tracking-wider text-[#8B98A5] uppercase">
                  {card.label}
                </span>
                <span
                  className={`flex size-6 items-center justify-center rounded-lg ${card.bgColor} ${card.color}`}
                >
                  <Icon className="size-3.5" />
                </span>
              </div>

              <div className="mt-2">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="text-lg font-extrabold tracking-tight text-[#F0F3F6] sm:text-xl">
                    {card.value}
                  </span>
                  {card.deltaBadge && (
                    <span
                      title="Chênh lệch so với toàn thị trường gốc trước khi loại trừ"
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        card.deltaTone === 'good'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {card.deltaBadge}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#8B98A5]">{card.subLabel}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* Dải chỉ số sinh lời bổ sung (ROE, ROA, Biên LNG, Biên LN ròng) */}
      {hasRatios && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-xl border border-white/8 bg-[#161a23]/60 p-2.5 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between px-3 py-1 border-r border-white/5 last:border-none">
            <span className="text-[11px] font-semibold text-[#8B98A5]">
              ROE{isExcluded ? ' (TT)' : ''}:
            </span>
            <span className="text-xs font-bold text-emerald-400">
              {summary.roe != null ? `${summary.roe.toFixed(2)}%` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-1 border-r border-white/5 last:border-none">
            <span className="text-[11px] font-semibold text-[#8B98A5]">
              ROA{isExcluded ? ' (TT)' : ''}:
            </span>
            <span className="text-xs font-bold text-emerald-400">
              {summary.roa != null ? `${summary.roa.toFixed(2)}%` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-1 border-r border-white/5 last:border-none">
            <span className="text-[11px] font-semibold text-[#8B98A5]">
              BIÊN LNG{isExcluded ? ' (TT)' : ''}:
            </span>
            <span className="text-xs font-bold text-emerald-400">
              {summary.grossMargin != null ? `${summary.grossMargin.toFixed(2)}%` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-1">
            <span className="text-[11px] font-semibold text-[#8B98A5]">BIÊN LN RÒNG:</span>
            <span className="text-xs font-bold text-emerald-400">
              {summary.netMargin != null ? `${summary.netMargin.toFixed(2)}%` : '—'}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
