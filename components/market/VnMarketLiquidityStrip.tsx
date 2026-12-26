'use client'

import { useState, useMemo, useRef } from 'react'
import {
  Activity,
  TrendingUp,
  TrendingDown,
  BarChart3,
  ArrowRight,
  Globe2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { cn } from '@/lib/utils'
import type { LiquidityDayPoint, ForeignFlowSnapshot } from '@/lib/foreign-flow-service'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'

export interface VnIndexItem {
  id: string
  label: string
  price: number
  chg: number // % biến động ngày
  d?: string
}

export interface VnMarketBreadth {
  up?: number
  down?: number
  flat?: number
}

interface VnMarketLiquidityStripProps {
  indices: VnIndexItem[]
  breadth?: VnMarketBreadth | null
  asof?: string | null
  liquidity: LiquidityDayPoint[]
  foreignSummary?: ForeignFlowSnapshot['summary'] | null
  foreignAsOf?: string | null
  onOpenForeignTab?: () => void
}

function formatDateShort(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}` : ymd
}

function formatBn(val: number): string {
  return `${val.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`
}

export function VnMarketLiquidityStrip({
  indices,
  breadth,
  asof,
  liquidity,
  foreignSummary,
  foreignAsOf,
  onOpenForeignTab,
}: VnMarketLiquidityStripProps) {
  const [windowDays, setWindowDays] = useState<30 | 60>(30)
  const chartBoxRef = useRef<HTMLDivElement | null>(null)

  const latestLiq = liquidity.length > 0 ? liquidity[liquidity.length - 1] : null
  const prevLiq = liquidity.length > 1 ? liquidity[liquidity.length - 2] : null
  const liqVsMa20Pct =
    latestLiq && latestLiq.ma20ValBn && latestLiq.ma20ValBn > 0
      ? ((latestLiq.totalValBn - latestLiq.ma20ValBn) / latestLiq.ma20ValBn) * 100
      : null

  const chartPoints = useMemo(() => {
    return liquidity.slice(-windowDays).map((pt) => ({
      ...pt,
      label: formatDateShort(pt.date),
    }))
  }, [liquidity, windowDays])

  const totalBreadth = (breadth?.up || 0) + (breadth?.down || 0) + (breadth?.flat || 0)
  const advPct = totalBreadth > 0 ? ((breadth?.up || 0) / totalBreadth) * 100 : 0
  const decPct = totalBreadth > 0 ? ((breadth?.down || 0) / totalBreadth) * 100 : 0

  const vnIndices = useMemo(() => {
    const allowed = new Set(['VNINDEX', 'VN30', 'HNXINDEX', 'UPCOMINDEX'])
    const filtered = indices.filter((i) => allowed.has(i.id))
    return filtered.length > 0 ? filtered : indices.slice(0, 4)
  }, [indices])

  return (
    <section className="space-y-4">
      {/* 1. Dải chỉ số Việt Nam + Độ rộng + Khối ngoại tóm tắt */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {vnIndices.map((idx) => {
          const isUp = idx.chg > 0
          const isDown = idx.chg < 0
          return (
            <div
              key={idx.id}
              className={cn(
                'rounded-xl border bg-[#14171f] p-3.5 shadow-sm transition-colors',
                isUp
                  ? 'border-emerald-500/20'
                  : isDown
                  ? 'border-rose-500/20'
                  : 'border-white/8'
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5] truncate">
                  {idx.label}
                </span>
                {isUp ? (
                  <TrendingUp className="size-3.5 shrink-0 text-emerald-400" />
                ) : isDown ? (
                  <TrendingDown className="size-3.5 shrink-0 text-rose-400" />
                ) : (
                  <Activity className="size-3.5 shrink-0 text-amber-400" />
                )}
              </div>
              <div className="mt-1.5 font-mono text-lg font-extrabold text-[#F0F3F6]">
                {idx.price.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-1">
                <span
                  className={cn(
                    'font-mono text-[11px] font-semibold',
                    isUp ? 'text-emerald-400' : isDown ? 'text-rose-400' : 'text-amber-300'
                  )}
                >
                  {idx.chg > 0 ? '+' : ''}
                  {idx.chg.toFixed(2)}%
                </span>
                {idx.d && (
                  <span className="font-mono text-[10px] text-[#64748b]">{formatDateShort(idx.d)}</span>
                )}
              </div>
            </div>
          )
        })}

        {/* Độ rộng 3 sàn */}
        <div className="rounded-xl border border-white/8 bg-[#14171f] p-3.5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
              Độ rộng 3 sàn
            </span>
            {asof && (
              <span className="text-[10px] font-mono text-[#64748b]">{formatDateShort(asof)}</span>
            )}
          </div>
          {totalBreadth > 0 ? (
            <>
              <div className="mt-1.5 flex items-baseline justify-between font-mono text-xs font-bold">
                <span className="text-emerald-400">▲ {breadth?.up || 0}</span>
                <span className="text-amber-300 text-[11px]">■ {breadth?.flat || 0}</span>
                <span className="text-rose-400">▼ {breadth?.down || 0}</span>
              </div>
              <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="bg-emerald-500" style={{ width: `${advPct}%` }} />
                <div className="bg-amber-400" style={{ width: `${Math.max(0, 100 - advPct - decPct)}%` }} />
                <div className="bg-rose-500" style={{ width: `${decPct}%` }} />
              </div>
            </>
          ) : (
            <span className="mt-2 text-xs text-[#64748b]">—</span>
          )}
        </div>

        {/* Thẻ Khối ngoại HOSE phiên gần nhất (Click chuyển sang Tab Khối ngoại) */}
        <button
          type="button"
          onClick={onOpenForeignTab}
          className={cn(
            'rounded-xl border p-3.5 shadow-sm text-left transition-all cursor-pointer group',
            foreignSummary && foreignSummary.hoseNet1d >= 0
              ? 'border-emerald-500/25 bg-emerald-500/[0.06] hover:border-emerald-400/50'
              : 'border-rose-500/25 bg-rose-500/[0.06] hover:border-rose-400/50'
          )}
          title="Xem chi tiết giao dịch Khối ngoại & Top cổ phiếu"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#9EACB9]">
              <Globe2 className="size-3 text-sky-400" />
              <span>Khối ngoại HOSE</span>
            </span>
            <ArrowRight className="size-3.5 text-[#8B98A5] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
          </div>
          <div
            className={cn(
              'mt-1.5 font-mono text-lg font-extrabold',
              foreignSummary && foreignSummary.hoseNet1d >= 0 ? 'text-emerald-400' : 'text-rose-400'
            )}
          >
            {foreignSummary
              ? `${foreignSummary.hoseNet1d > 0 ? '+' : ''}${formatBn(foreignSummary.hoseNet1d)}`
              : '—'}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#8B98A5] flex items-center justify-between">
            <span>
              20P:{' '}
              <strong
                className={cn(
                  'font-mono',
                  (foreignSummary?.hoseNet20d || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                )}
              >
                {foreignSummary
                  ? `${foreignSummary.hoseNet20d > 0 ? '+' : ''}${Math.round(foreignSummary.hoseNet20d).toLocaleString('vi-VN')} tỷ`
                  : '—'}
              </strong>
            </span>
            {foreignAsOf && <span className="font-mono">{formatDateShort(foreignAsOf)}</span>}
          </div>
        </button>
      </div>

      {/* 2. Biểu đồ Thanh khoản VN-Index (Khớp lệnh + Thỏa thuận vs Trung bình 20 phiên) */}
      {chartPoints.length > 0 && (
        <div
          ref={chartBoxRef}
          className="rounded-2xl border border-white/8 bg-[#14171f] p-4 shadow-lg sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#F0F3F6]">
                <BarChart3 className="size-4 text-sky-400" />
                <span>Thanh Khoản VN-INDEX (Khớp Lệnh &amp; Thỏa Thuận)</span>
              </h2>
              {latestLiq && (
                <p className="mt-0.5 text-xs text-[#9EACB9] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span>
                    Phiên <strong className="font-mono text-[#F0F3F6]">{formatDateShort(latestLiq.date)}</strong>:{' '}
                    <strong className="font-mono text-sky-400">{formatBn(latestLiq.totalValBn)}</strong>
                    <span className="text-[#8B98A5]">
                      {' '}(Khớp lệnh {formatBn(latestLiq.matchedValBn)} · Thỏa thuận {formatBn(latestLiq.putThroughValBn)})
                    </span>
                  </span>
                  {liqVsMa20Pct != null && (
                    <span
                      className={cn(
                        'font-mono font-semibold',
                        liqVsMa20Pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      )}
                    >
                      {liqVsMa20Pct >= 0 ? '+' : ''}
                      {liqVsMa20Pct.toFixed(1)}% vs TB 20 phiên
                    </span>
                  )}
                  {prevLiq && prevLiq.totalValBn > 0 && (
                    <span className="text-[#8B98A5] font-mono">
                      ({((latestLiq.totalValBn / prevLiq.totalValBn - 1) * 100 >= 0 ? '+' : '')}
                      {((latestLiq.totalValBn / prevLiq.totalValBn - 1) * 100).toFixed(1)}% so với phiên trước)
                    </span>
                  )}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#12151c] p-0.5 text-xs">
                {([30, 60] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setWindowDays(days)}
                    className={cn(
                      'rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                      windowDays === days
                        ? 'bg-emerald-500 text-white'
                        : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                    )}
                  >
                    {days} phiên
                  </button>
                ))}
              </div>
              <ChartDownloadButton
                targetRef={chartBoxRef}
                title="Thanh khoản VN-INDEX (Tỷ VND)"
                subtitle={`Khớp lệnh + Thỏa thuận vs MA20 · ${windowDays} phiên gần nhất · dulieudautu.com`}
                fileName={`thanh-khoan-vnindex-${windowDays}p`}
                size="xs"
              />
            </div>
          </div>

          <div className="relative h-56 sm:h-64 w-full">
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartPoints} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#64748b"
                  fontSize={10.5}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={10.5}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#161a23',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '10px',
                    fontSize: '11.5px',
                    color: '#F0F3F6',
                  }}
                  formatter={(value: any, name: any) => {
                    const label =
                      name === 'matchedValBn'
                        ? 'Khớp lệnh'
                        : name === 'putThroughValBn'
                        ? 'Thỏa thuận'
                        : 'Trung bình 20 phiên'
                    return [formatBn(Number(value)), label]
                  }}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload as LiquidityDayPoint | undefined
                    return row
                      ? `Phiên ${label} · VN-Index: ${row.close.toLocaleString('vi-VN')} (${row.pctChange > 0 ? '+' : ''}${row.pctChange}%)`
                      : `Phiên ${label}`
                  }}
                />
                <Bar
                  dataKey="matchedValBn"
                  stackId="liq"
                  fill="#0284c7"
                  fillOpacity={0.82}
                  radius={[0, 0, 0, 0]}
                  maxBarSize={22}
                />
                <Bar
                  dataKey="putThroughValBn"
                  stackId="liq"
                  fill="#6366f1"
                  fillOpacity={0.65}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                />
                <Line
                  type="monotone"
                  dataKey="ma20ValBn"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#9EACB9]">
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-[#0284c7]" />
              <span>Khớp lệnh (tỷ)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-[#6366f1]" />
              <span>Thỏa thuận (tỷ)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-0.5 w-3.5 bg-[#f59e0b]" />
              <span>TB 20 phiên (MA20)</span>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
