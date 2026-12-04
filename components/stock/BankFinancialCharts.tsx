'use client'

import React, { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts'
import type { BankAnalysisData } from '@/lib/banking-types'
import { Landmark, ExternalLink, Maximize2 } from 'lucide-react'
import { ChartModal } from './ChartModal'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'

interface BankFinancialChartsProps {
  symbol: string
  data: BankAnalysisData
}

export function BankFinancialCharts({ symbol, data }: BankFinancialChartsProps) {
  const router = useRouter()
  const [expandedChart, setExpandedChart] = useState<'radar' | 'loanTerm' | 'customerGroup' | null>(null)
  const radarRef = useRef<HTMLDivElement>(null)
  const loanTermRef = useRef<HTMLDivElement>(null)
  const customerGroupRef = useRef<HTMLDivElement>(null)
  const modalBankRef = useRef<HTMLDivElement>(null)

  if (!data.isBank || !data.spider) {
    return null
  }

  const { spider, loanTermChart, customerGroupChart } = data

  const handleNavigate = (targetSymbol: string) => {
    if (!targetSymbol) return
    router.push(`/stock/${targetSymbol.toUpperCase().trim()}`)
  }

  return (
    <div className="space-y-5 rounded-2xl border border-white/10 bg-[#161a23] p-4 shadow-sm sm:p-6">
      {/* Header tổng quan ngành ngân hàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Landmark className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#F0F3F6] sm:text-base">
                Phân Tích Chuyên Sâu & So Sánh Ngành Ngân Hàng
              </h3>
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                {spider.period}
              </span>
            </div>
            <p className="text-xs text-[#8B98A5]">
              Bấm vào từng cột ngân hàng trên biểu đồ để chuyển nhanh sang xem chi tiết mã đó
            </p>
          </div>
        </div>

        {/* Xếp hạng tổng thể & Điểm số */}
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-1.5 text-right">
            <div className="text-[10px] font-semibold text-amber-300 uppercase tracking-wider">
              Xếp hạng toàn ngành
            </div>
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="text-lg font-black text-amber-400">
                #{spider.overall_place}
              </span>
              <span className="text-xs font-semibold text-[#8B98A5]">
                / {spider.totalBanks} ngân hàng
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-3.5 py-1.5 text-right">
            <div className="text-[10px] font-semibold text-emerald-300 uppercase tracking-wider">
              Điểm tổng hợp
            </div>
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="text-lg font-black text-emerald-400">
                {spider.overall_points}
              </span>
              <span className="text-xs font-semibold text-[#8B98A5]">
                / {spider.max_points} đ
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid 3 biểu đồ chuyên biệt */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 1. Biểu đồ Radar mạng nhện 11 chỉ tiêu */}
        <div className="flex flex-col justify-between rounded-xl border border-white/8 bg-[#12151c]/80 p-4 shadow-sm">
          <div>
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#F0F3F6]">
                So Sánh Trong Ngành Ngân Hàng
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-emerald-400">
                  {symbol} #{spider.overall_place}/{spider.totalBanks}
                </span>
                <ChartDownloadButton
                  targetRef={radarRef}
                  title={`${symbol} · So sánh 11 chỉ tiêu ngành Ngân hàng`}
                  subtitle={`Xếp hạng #${spider.overall_place}/${spider.totalBanks} · ${spider.period}`}
                  fileName={`${symbol}-ngan-hang-radar`}
                  className="text-[10px] px-1.5 py-0.5 bg-white/5 hover:bg-white/10 border-white/10 text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => setExpandedChart('radar')}
                  className="flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 px-1.5 py-0.5 rounded border border-white/10 transition-colors cursor-pointer"
                  title="Mở rộng biểu đồ"
                >
                  <Maximize2 className="size-3 text-emerald-400" />
                  <span className="hidden sm:inline">Mở rộng</span>
                </button>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-[#8B98A5]">
              Vùng phủ càng rộng thể hiện năng lực tổng thể càng vượt trội so với trung vị ngành
            </p>
          </div>

          <div
            ref={radarRef}
            className="my-2 h-72 w-full cursor-pointer group relative"
            onClick={() => setExpandedChart('radar')}
            title="Bấm vào để phóng lớn biểu đồ"
          >
            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900/80 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded border border-white/10 pointer-events-none flex items-center gap-1 shadow z-10">
              <Maximize2 className="size-2.5" />
              <span>Mở rộng</span>
            </div>
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="75%" data={spider.radarData}>
                <PolarGrid stroke="#334155" strokeDasharray="3 3" />
                <PolarAngleAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 9.5, fontWeight: 500 }}
                />
                <PolarRadiusAxis domain={[0, 100]} axisLine={false} tick={false} />
                <Radar
                  name={symbol}
                  dataKey="normalizedScore"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.35}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload
                      return (
                        <div className="rounded-xl border border-white/10 bg-[#1a1f2c] p-2.5 text-xs shadow-xl backdrop-blur-md">
                          <p className="font-bold text-[#F0F3F6]">{item.label}</p>
                          <div className="mt-1.5 space-y-0.5 text-[11px]">
                            <p className="text-emerald-400">
                              Giá trị {symbol}: <span className="font-bold">{item.formattedValue}</span>
                            </p>
                            <p className="text-amber-400">
                              Thứ hạng ngành: <span className="font-bold">#{item.totalBanks - item.rank + 1} / {item.totalBanks}</span>
                            </p>
                            {item.industryMedian != null && (
                              <p className="text-[#8B98A5]">
                                Trung vị ngành: {item.industryMedian}{item.unit}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    }
                    return null
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between border-t border-white/5 pt-2 text-[10px] text-[#8B98A5]">
            <span>(Dữ liệu chuẩn hóa đến {spider.period})</span>
            <span className="text-emerald-400 font-semibold">11 chỉ tiêu cốt lõi</span>
          </div>
        </div>

        {/* 2. Biểu đồ Cơ cấu cho vay theo kỳ hạn */}
        {loanTermChart && (
          <div className="flex flex-col justify-between rounded-xl border border-white/8 bg-[#12151c]/80 p-4 shadow-sm">
            <div>
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#F0F3F6]">
                  {loanTermChart.title}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#8B98A5]">100% Stacked</span>
                  <ChartDownloadButton
                    targetRef={loanTermRef}
                    title={`${symbol} · ${loanTermChart.title}`}
                    subtitle={`Cơ cấu kỳ hạn vay · ${spider.period}`}
                    fileName={`${symbol}-co-cau-ky-han-vay`}
                    className="text-[10px] px-1.5 py-0.5 bg-white/5 hover:bg-white/10 border-white/10 text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedChart('loanTerm')}
                    className="flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 px-1.5 py-0.5 rounded border border-white/10 transition-colors cursor-pointer"
                    title="Mở rộng biểu đồ"
                  >
                    <Maximize2 className="size-3 text-amber-400" />
                    <span className="hidden sm:inline">Mở rộng</span>
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[11px] text-[#8B98A5]">
                Tỷ trọng vay ngắn hạn vs trung, dài hạn (bấm vào cột để xem)
              </p>
            </div>

            <div
              ref={loanTermRef}
              className="my-2 h-72 w-full cursor-pointer group relative"
              onClick={() => setExpandedChart('loanTerm')}
              title="Bấm vào để phóng lớn biểu đồ"
            >
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900/80 text-amber-400 text-[10px] px-1.5 py-0.5 rounded border border-white/10 pointer-events-none flex items-center gap-1 shadow z-10">
                <Maximize2 className="size-2.5" />
                <span>Mở rộng</span>
              </div>
              <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={loanTermChart.items}
                  margin={{ top: 10, right: 0, left: -25, bottom: 20 }}
                  onClick={(state: any) => {
                    const sym = state?.activePayload?.[0]?.payload?.symbol || state?.activeLabel
                    if (sym) handleNavigate(sym)
                  }}
                  className="cursor-pointer"
                >
                  <XAxis
                    dataKey="symbol"
                    interval={0}
                    angle={-45}
                    textAnchor="end"
                    tick={({ x, y, payload }) => {
                      const isCur = payload.value === symbol
                      return (
                        <text
                          x={x}
                          y={y}
                          dy={10}
                          textAnchor="end"
                          fill={isCur ? '#f59e0b' : '#94a3b8'}
                          fontSize={isCur ? 10.5 : 8.5}
                          fontWeight={isCur ? 800 : 500}
                          transform={`rotate(-45, ${x}, ${y})`}
                          className="cursor-pointer hover:fill-amber-400 transition-colors select-none"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleNavigate(payload.value)
                          }}
                        >
                          {payload.value}
                        </text>
                      )
                    }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#64748b', fontSize: 9 }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload
                        return (
                          <div className="rounded-xl border border-white/10 bg-[#1a1f2c] p-2.5 text-xs shadow-xl backdrop-blur-md">
                            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1">
                              <span className="font-extrabold text-amber-400">{item.symbol}</span>
                              <span className="flex items-center gap-0.5 text-[10px] text-emerald-400">
                                Xem mã <ExternalLink className="size-2.5" />
                              </span>
                            </div>
                            <p className="text-amber-300 mt-1.5">
                              Cho vay Ngắn hạn: <span className="font-bold">{item.primaryPct}%</span>
                            </p>
                            <p className="text-slate-300">
                              Cho vay Trung, Dài hạn: <span className="font-bold">{item.secondaryPct}%</span>
                            </p>
                            <p className="mt-1.5 border-t border-white/5 pt-1 text-[10px] text-[#8B98A5]">
                              👉 Bấm vào cột để chuyển đến trang {item.symbol}
                            </p>
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                  <Bar
                    dataKey="primaryPct"
                    stackId="term"
                    cursor="pointer"
                    onClick={(entry: any) => {
                      if (entry?.symbol) handleNavigate(entry.symbol)
                    }}
                  >
                    {loanTermChart.items.map((entry, index) => (
                      <Cell
                        key={`cell-nh-${index}`}
                        fill={entry.isCurrent ? '#f59e0b' : '#475569'}
                        className="hover:opacity-80 transition-opacity cursor-pointer"
                      />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="secondaryPct"
                    stackId="term"
                    cursor="pointer"
                    onClick={(entry: any) => {
                      if (entry?.symbol) handleNavigate(entry.symbol)
                    }}
                  >
                    {loanTermChart.items.map((entry, index) => (
                      <Cell
                        key={`cell-dh-${index}`}
                        fill={entry.isCurrent ? '#fbbf24' : '#1e293b'}
                        className="hover:opacity-80 transition-opacity cursor-pointer"
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 border-t border-white/5 pt-2 text-[10px]">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-amber-500" />
                <span className="text-[#8B98A5]">{loanTermChart.primaryLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-slate-600" />
                <span className="text-[#8B98A5]">{loanTermChart.secondaryLabel}</span>
              </div>
            </div>
          </div>
        )}

        {/* 3. Biểu đồ Cơ cấu cho vay theo nhóm khách hàng */}
        {customerGroupChart && (
          <div className="flex flex-col justify-between rounded-xl border border-white/8 bg-[#12151c]/80 p-4 shadow-sm">
            <div>
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#F0F3F6]">
                  {customerGroupChart.title}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#8B98A5]">100% Stacked</span>
                  <ChartDownloadButton
                    targetRef={customerGroupRef}
                    title={`${symbol} · ${customerGroupChart.title}`}
                    subtitle={`Cơ cấu nhóm khách hàng · ${spider.period}`}
                    fileName={`${symbol}-co-cau-khach-hang`}
                    className="text-[10px] px-1.5 py-0.5 bg-white/5 hover:bg-white/10 border-white/10 text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedChart('customerGroup')}
                    className="flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 px-1.5 py-0.5 rounded border border-white/10 transition-colors cursor-pointer"
                    title="Mở rộng biểu đồ"
                  >
                    <Maximize2 className="size-3 text-amber-400" />
                    <span className="hidden sm:inline">Mở rộng</span>
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[11px] text-[#8B98A5]">
                Tỷ lệ khách hàng cá nhân vs doanh nghiệp (bấm vào cột để xem)
              </p>
            </div>

            <div
              ref={customerGroupRef}
              className="my-2 h-72 w-full cursor-pointer group relative"
              onClick={() => setExpandedChart('customerGroup')}
              title="Bấm vào để phóng lớn biểu đồ"
            >
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900/80 text-amber-400 text-[10px] px-1.5 py-0.5 rounded border border-white/10 pointer-events-none flex items-center gap-1 shadow z-10">
                <Maximize2 className="size-2.5" />
                <span>Mở rộng</span>
              </div>
              <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={customerGroupChart.items}
                  margin={{ top: 10, right: 0, left: -25, bottom: 20 }}
                  onClick={(state: any) => {
                    const sym = state?.activePayload?.[0]?.payload?.symbol || state?.activeLabel
                    if (sym) handleNavigate(sym)
                  }}
                  className="cursor-pointer"
                >
                  <XAxis
                    dataKey="symbol"
                    interval={0}
                    angle={-45}
                    textAnchor="end"
                    tick={({ x, y, payload }) => {
                      const isCur = payload.value === symbol
                      return (
                        <text
                          x={x}
                          y={y}
                          dy={10}
                          textAnchor="end"
                          fill={isCur ? '#f59e0b' : '#94a3b8'}
                          fontSize={isCur ? 10.5 : 8.5}
                          fontWeight={isCur ? 800 : 500}
                          transform={`rotate(-45, ${x}, ${y})`}
                          className="cursor-pointer hover:fill-amber-400 transition-colors select-none"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleNavigate(payload.value)
                          }}
                        >
                          {payload.value}
                        </text>
                      )
                    }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#64748b', fontSize: 9 }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload
                        return (
                          <div className="rounded-xl border border-white/10 bg-[#1a1f2c] p-2.5 text-xs shadow-xl backdrop-blur-md">
                            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1">
                              <span className="font-extrabold text-amber-400">{item.symbol}</span>
                              <span className="flex items-center gap-0.5 text-[10px] text-emerald-400">
                                Xem mã <ExternalLink className="size-2.5" />
                              </span>
                            </div>
                            <p className="text-amber-300 mt-1.5">
                              Khách hàng cá nhân: <span className="font-bold">{item.primaryPct}%</span>
                            </p>
                            <p className="text-slate-300">
                              Khách hàng tổ chức: <span className="font-bold">{item.secondaryPct}%</span>
                            </p>
                            <p className="mt-1.5 border-t border-white/5 pt-1 text-[10px] text-[#8B98A5]">
                              👉 Bấm vào cột để chuyển đến trang {item.symbol}
                            </p>
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                  <Bar
                    dataKey="primaryPct"
                    stackId="cust"
                    cursor="pointer"
                    onClick={(entry: any) => {
                      if (entry?.symbol) handleNavigate(entry.symbol)
                    }}
                  >
                    {customerGroupChart.items.map((entry, index) => (
                      <Cell
                        key={`cell-cn-${index}`}
                        fill={entry.isCurrent ? '#f59e0b' : '#475569'}
                        className="hover:opacity-80 transition-opacity cursor-pointer"
                      />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="secondaryPct"
                    stackId="cust"
                    cursor="pointer"
                    onClick={(entry: any) => {
                      if (entry?.symbol) handleNavigate(entry.symbol)
                    }}
                  >
                    {customerGroupChart.items.map((entry, index) => (
                      <Cell
                        key={`cell-tc-${index}`}
                        fill={entry.isCurrent ? '#fbbf24' : '#1e293b'}
                        className="hover:opacity-80 transition-opacity cursor-pointer"
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 border-t border-white/5 pt-2 text-[10px]">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-amber-500" />
                <span className="text-[#8B98A5]">{customerGroupChart.primaryLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-slate-600" />
                <span className="text-[#8B98A5]">{customerGroupChart.secondaryLabel}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL PHÓNG TO BIỂU ĐỒ NGÂN HÀNG ── */}
      {expandedChart === 'radar' && (
        <ChartModal
          isOpen={expandedChart === 'radar'}
          onClose={() => setExpandedChart(null)}
          title="SO SÁNH TOÀN DIỆN 11 CHỈ TIÊU NGÀNH NGÂN HÀNG"
          subtitle={`Mã ${symbol} · Xếp hạng #${spider.overall_place}/${spider.totalBanks} toàn ngành · Chu kỳ ${spider.period}`}
          badge={
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              Điểm: {spider.overall_points}/{spider.max_points} đ
            </span>
          }
          headerExtra={
            <ChartDownloadButton
              targetRef={modalBankRef}
              title={`${symbol} · So sánh 11 chỉ tiêu ngành Ngân hàng`}
              subtitle={`Xếp hạng #${spider.overall_place}/${spider.totalBanks} · ${spider.period}`}
              fileName={`${symbol}-ngan-hang-radar`}
              size="sm"
            />
          }
          footerExtra={
            <div className="flex items-center justify-between w-full text-xs text-slate-400">
              <span>(Dữ liệu chuẩn hóa đến {spider.period} · Vùng phủ xanh càng lớn thể hiện năng lực vượt trội)</span>
              <span className="text-emerald-400 font-semibold">11 chỉ tiêu chất lượng tài sản & hiệu quả sinh lời</span>
            </div>
          }
        >
          <div ref={modalBankRef} className="relative h-[520px] w-full">
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
            <ResponsiveContainer width="100%" height={520}>
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={spider.radarData}>
                <PolarGrid stroke="#334155" strokeDasharray="3 3" />
                <PolarAngleAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                />
                <PolarRadiusAxis domain={[0, 100]} axisLine={false} tick={false} />
                <Radar
                  name={symbol}
                  dataKey="normalizedScore"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="#10b981"
                  fillOpacity={0.35}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload
                      return (
                        <div className="rounded-xl border border-white/10 bg-[#1a1f2c] p-3 text-xs shadow-xl backdrop-blur-md min-w-[200px]">
                          <p className="font-bold text-[#F0F3F6] text-sm border-b border-white/10 pb-1">{item.label}</p>
                          <div className="mt-2 space-y-1 text-xs">
                            <p className="text-emerald-400">
                              Giá trị {symbol}: <span className="font-bold">{item.formattedValue}</span>
                            </p>
                            <p className="text-amber-400">
                              Thứ hạng ngành: <span className="font-bold">#{item.totalBanks - item.rank + 1} / {item.totalBanks}</span>
                            </p>
                            {item.industryMedian != null && (
                              <p className="text-[#8B98A5]">
                                Trung vị ngành: {item.industryMedian}{item.unit}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    }
                    return null
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </ChartModal>
      )}

      {expandedChart === 'loanTerm' && loanTermChart && (
        <ChartModal
          isOpen={expandedChart === 'loanTerm'}
          onClose={() => setExpandedChart(null)}
          title={loanTermChart.title}
          subtitle="So sánh cơ cấu kỳ hạn vay giữa các ngân hàng niêm yết (Bấm vào cột để xem chi tiết từng mã)"
          badge={
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
              100% Stacked
            </span>
          }
          headerExtra={
            <ChartDownloadButton
              targetRef={modalBankRef}
              title={`${symbol} · ${loanTermChart.title}`}
              subtitle={`Cơ cấu kỳ hạn vay · ${spider.period}`}
              fileName={`${symbol}-co-cau-ky-han-vay`}
              size="sm"
            />
          }
          footerExtra={
            <div className="flex flex-wrap items-center justify-start gap-5 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-xs bg-amber-500" />
                <span className="text-slate-300 font-medium">{loanTermChart.primaryLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-xs bg-slate-600" />
                <span className="text-slate-300 font-medium">{loanTermChart.secondaryLabel}</span>
              </div>
              <span className="text-slate-500 italic text-[11px] ml-auto">👉 Bấm vào bất kỳ cột nào để mở trang chi tiết của ngân hàng đó</span>
            </div>
          }
        >
          <div ref={modalBankRef} className="relative h-[520px] w-full">
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
            <ResponsiveContainer width="100%" height={520}>
              <BarChart
                data={loanTermChart.items}
                margin={{ top: 15, right: 15, left: -20, bottom: 25 }}
                onClick={(state: any) => {
                  const sym = state?.activePayload?.[0]?.payload?.symbol || state?.activeLabel
                  if (sym) handleNavigate(sym)
                }}
                className="cursor-pointer"
              >
                <XAxis
                  dataKey="symbol"
                  interval={0}
                  angle={-45}
                  textAnchor="end"
                  tick={({ x, y, payload }) => {
                    const isCur = payload.value === symbol
                    return (
                      <text
                        x={x}
                        y={y}
                        dy={10}
                        textAnchor="end"
                        fill={isCur ? '#f59e0b' : '#94a3b8'}
                        fontSize={isCur ? 12 : 10}
                        fontWeight={isCur ? 800 : 500}
                        transform={`rotate(-45, ${x}, ${y})`}
                        className="cursor-pointer hover:fill-amber-400 transition-colors select-none"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleNavigate(payload.value)
                        }}
                      >
                        {payload.value}
                      </text>
                    )
                  }}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload
                      return (
                        <div className="rounded-xl border border-white/10 bg-[#1a1f2c] p-3 text-xs shadow-xl backdrop-blur-md min-w-[220px]">
                          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5 mb-1.5">
                            <span className="font-extrabold text-amber-400 text-sm">{item.symbol}</span>
                            <span className="flex items-center gap-0.5 text-xs text-emerald-400 font-semibold">
                              Xem chi tiết <ExternalLink className="size-3" />
                            </span>
                          </div>
                          <p className="text-amber-300">
                            Cho vay Ngắn hạn: <span className="font-bold">{item.primaryPct}%</span>
                          </p>
                          <p className="text-slate-300">
                            Cho vay Trung, Dài hạn: <span className="font-bold">{item.secondaryPct}%</span>
                          </p>
                          <p className="mt-2 border-t border-white/5 pt-1.5 text-[11px] text-[#8B98A5]">
                            👉 Bấm vào cột để chuyển đến trang {item.symbol}
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Bar
                  dataKey="primaryPct"
                  stackId="term"
                  cursor="pointer"
                  onClick={(entry: any) => {
                    if (entry?.symbol) handleNavigate(entry.symbol)
                  }}
                >
                  {loanTermChart.items.map((entry, index) => (
                    <Cell
                      key={`cell-modal-nh-${index}`}
                      fill={entry.isCurrent ? '#f59e0b' : '#475569'}
                      className="hover:opacity-80 transition-opacity cursor-pointer"
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="secondaryPct"
                  stackId="term"
                  cursor="pointer"
                  onClick={(entry: any) => {
                    if (entry?.symbol) handleNavigate(entry.symbol)
                  }}
                >
                  {loanTermChart.items.map((entry, index) => (
                    <Cell
                      key={`cell-modal-dh-${index}`}
                      fill={entry.isCurrent ? '#fbbf24' : '#1e293b'}
                      className="hover:opacity-80 transition-opacity cursor-pointer"
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartModal>
      )}

      {expandedChart === 'customerGroup' && customerGroupChart && (
        <ChartModal
          isOpen={expandedChart === 'customerGroup'}
          onClose={() => setExpandedChart(null)}
          title={customerGroupChart.title}
          subtitle="So sánh tỷ trọng cho vay khách hàng cá nhân vs tổ chức giữa các ngân hàng (Bấm vào cột để xem từng mã)"
          badge={
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
              100% Stacked
            </span>
          }
          headerExtra={
            <ChartDownloadButton
              targetRef={modalBankRef}
              title={`${symbol} · ${customerGroupChart.title}`}
              subtitle={`Cơ cấu nhóm khách hàng · ${spider.period}`}
              fileName={`${symbol}-co-cau-khach-hang`}
              size="sm"
            />
          }
          footerExtra={
            <div className="flex flex-wrap items-center justify-start gap-5 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-xs bg-amber-500" />
                <span className="text-slate-300 font-medium">{customerGroupChart.primaryLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-xs bg-slate-600" />
                <span className="text-slate-300 font-medium">{customerGroupChart.secondaryLabel}</span>
              </div>
              <span className="text-slate-500 italic text-[11px] ml-auto">👉 Bấm vào bất kỳ cột nào để mở trang chi tiết của ngân hàng đó</span>
            </div>
          }
        >
          <div ref={modalBankRef} className="relative h-[520px] w-full">
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
            <ResponsiveContainer width="100%" height={520}>
              <BarChart
                data={customerGroupChart.items}
                margin={{ top: 15, right: 15, left: -20, bottom: 25 }}
                onClick={(state: any) => {
                  const sym = state?.activePayload?.[0]?.payload?.symbol || state?.activeLabel
                  if (sym) handleNavigate(sym)
                }}
                className="cursor-pointer"
              >
                <XAxis
                  dataKey="symbol"
                  interval={0}
                  angle={-45}
                  textAnchor="end"
                  tick={({ x, y, payload }) => {
                    const isCur = payload.value === symbol
                    return (
                      <text
                        x={x}
                        y={y}
                        dy={10}
                        textAnchor="end"
                        fill={isCur ? '#f59e0b' : '#94a3b8'}
                        fontSize={isCur ? 12 : 10}
                        fontWeight={isCur ? 800 : 500}
                        transform={`rotate(-45, ${x}, ${y})`}
                        className="cursor-pointer hover:fill-amber-400 transition-colors select-none"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleNavigate(payload.value)
                        }}
                      >
                        {payload.value}
                      </text>
                    )
                  }}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload
                      return (
                        <div className="rounded-xl border border-white/10 bg-[#1a1f2c] p-3 text-xs shadow-xl backdrop-blur-md min-w-[220px]">
                          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5 mb-1.5">
                            <span className="font-extrabold text-amber-400 text-sm">{item.symbol}</span>
                            <span className="flex items-center gap-0.5 text-xs text-emerald-400 font-semibold">
                              Xem chi tiết <ExternalLink className="size-3" />
                            </span>
                          </div>
                          <p className="text-amber-300">
                            Khách hàng cá nhân: <span className="font-bold">{item.primaryPct}%</span>
                          </p>
                          <p className="text-slate-300">
                            Khách hàng tổ chức: <span className="font-bold">{item.secondaryPct}%</span>
                          </p>
                          <p className="mt-2 border-t border-white/5 pt-1.5 text-[11px] text-[#8B98A5]">
                            👉 Bấm vào cột để chuyển đến trang {item.symbol}
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                <Bar
                  dataKey="primaryPct"
                  stackId="cust"
                  cursor="pointer"
                  onClick={(entry: any) => {
                    if (entry?.symbol) handleNavigate(entry.symbol)
                  }}
                >
                  {customerGroupChart.items.map((entry, index) => (
                    <Cell
                      key={`cell-modal-cn-${index}`}
                      fill={entry.isCurrent ? '#f59e0b' : '#475569'}
                      className="hover:opacity-80 transition-opacity cursor-pointer"
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="secondaryPct"
                  stackId="cust"
                  cursor="pointer"
                  onClick={(entry: any) => {
                    if (entry?.symbol) handleNavigate(entry.symbol)
                  }}
                >
                  {customerGroupChart.items.map((entry, index) => (
                    <Cell
                      key={`cell-modal-tc-${index}`}
                      fill={entry.isCurrent ? '#fbbf24' : '#1e293b'}
                      className="hover:opacity-80 transition-opacity cursor-pointer"
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartModal>
      )}
    </div>
  )
}