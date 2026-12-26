'use client'

import React, { useState, useMemo, useRef } from 'react'
import { BarChart3 } from 'lucide-react'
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
import { formatBillionVnd, type SectorL2Item } from '@/lib/industry-types'
import { cn } from '@/lib/utils'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'

interface SectorKqkdChartProps {
  sector: SectorL2Item
  hasExcludedInSector?: boolean
}

export function SectorKqkdChart({ sector, hasExcludedInSector = false }: SectorKqkdChartProps) {
  const [quarterWindow, setQuarterWindow] = useState<'8q' | '16q' | 'all'>('16q')
  const chartBoxRef = useRef<HTMLDivElement | null>(null)

  const chartData = useMemo(() => {
    const qs = sector.quarters || []
    const revs = sector.revenueHistory || []
    const lnsts = sector.lnstHistory || []
    const len = Math.min(qs.length, revs.length, lnsts.length)
    if (len === 0) return []

    const allPoints = []
    for (let i = 0; i < len; i++) {
      allPoints.push({
        quarter: qs[i],
        revenue: Math.round(revs[i] || 0),
        lnst: Math.round(lnsts[i] || 0),
      })
    }

    if (quarterWindow === '8q') return allPoints.slice(-8)
    if (quarterWindow === '16q') return allPoints.slice(-16)
    return allPoints
  }, [sector.quarters, sector.revenueHistory, sector.lnstHistory, quarterWindow])

  if (chartData.length === 0) return null

  return (
    <div
      ref={chartBoxRef}
      className="rounded-xl border border-white/8 bg-[#161a23] p-3.5 sm:p-4"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="size-3.5 text-emerald-400" />
          <h4 className="text-xs font-bold text-[#F0F3F6]">
            Diễn biến Doanh thu &amp; LNST ngành {sector.name} ({chartData.length} quý)
          </h4>
          {hasExcludedInSector && (
            <span className="rounded bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              Chuỗi lịch sử theo tổng ngành gốc
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#12151c] p-0.5 text-[11px]">
            {(
              [
                { key: '8q', label: '8 Quý' },
                { key: '16q', label: '16 Quý' },
                { key: 'all', label: `Tất cả (${sector.quarters?.length || 0}Q)` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setQuarterWindow(opt.key)
                }}
                className={cn(
                  'rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer',
                  quarterWindow === opt.key
                    ? 'bg-emerald-500 text-white'
                    : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <ChartDownloadButton
            targetRef={chartBoxRef}
            title={`KQKD ngành ${sector.name}`}
            subtitle={`Doanh thu & LNST theo quý (tỷ VND) · dulieudautu.com`}
            fileName={`kqkd-nganh-${sector.code}`}
            size="xs"
          />
        </div>
      </div>

      <div className="relative h-56 w-full sm:h-64">
        <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="quarter"
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
            />
            <YAxis
              yAxisId="left"
              stroke="#38bdf8"
              fontSize={10}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) =>
                v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
              }
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke="#10b981"
              fontSize={10}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) =>
                v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
              }
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#1a1f2c',
                borderColor: 'rgba(255,255,255,0.15)',
                borderRadius: '10px',
                fontSize: '11px',
                color: '#F0F3F6',
              }}
              formatter={(value: any, name: any) => [
                formatBillionVnd(Number(value)),
                name === 'revenue' ? 'Doanh thu' : 'LNST',
              ]}
              labelFormatter={(label) => `Kỳ: ${label}`}
            />
            <Bar
              yAxisId="left"
              dataKey="revenue"
              name="revenue"
              fill="#0284c7"
              fillOpacity={0.75}
              radius={[3, 3, 0, 0]}
              maxBarSize={24}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="lnst"
              name="lnst"
              stroke="#10b981"
              strokeWidth={2.2}
              dot={{ r: 2.5, fill: '#10b981' }}
              activeDot={{ r: 4.5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex items-center justify-center gap-5 text-[11px] text-[#9EACB9]">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-xs bg-[#0284c7]" />
          <span>Doanh thu (tỷ, trục trái)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#10b981]" />
          <span>LNST (tỷ, trục phải)</span>
        </div>
      </div>
    </div>
  )
}
