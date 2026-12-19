'use client'

import React, { useState, useMemo, useRef } from 'react'
import Link from 'next/link'
import {
  ChevronRight,
  ChevronDown,
  ArrowUpDown,
  Search,
  ExternalLink,
  Layers,
  Download,
  BarChart3,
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
import { formatBillionVnd, type SectorL2Item } from '@/lib/industry-types'
import { cn } from '@/lib/utils'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'

interface IndustryTableProps {
  sectors: SectorL2Item[]
  quarterLabel?: string
  excludedSymbols?: string[]
}

type SortColumn = 'name' | 'symbolCount' | 'marketCap' | 'revenue' | 'lnst' | 'pe' | 'pb'
type SortDirection = 'asc' | 'desc'

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val == null) return ''
  const s = String(val)
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function SectorKqkdChart({ sector }: { sector: SectorL2Item }) {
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
        <div className="flex items-center gap-2">
          <BarChart3 className="size-3.5 text-emerald-400" />
          <h4 className="text-xs font-bold text-[#F0F3F6]">
            Diễn biến Doanh thu & LNST ngành {sector.name} ({chartData.length} quý)
          </h4>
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

export function IndustryTable({
  sectors,
  quarterLabel = 'Gần Nhất',
  excludedSymbols = [],
}: IndustryTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [sortCol, setSortCol] = useState<SortColumn>('marketCap')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [expandedSectorCode, setExpandedSectorCode] = useState<string | null>(null)
  const [selectedL4Code, setSelectedL4Code] = useState<string | null>(null)

  const excludedSet = useMemo(
    () => new Set(excludedSymbols.map((s) => s.toUpperCase().trim())),
    [excludedSymbols]
  )

  // Xử lý sắp xếp khi click tiêu đề cột
  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortCol(col)
      setSortDir('desc')
    }
  }

  // Toggle drill-down (reset filter L4 khi đổi ngành)
  const toggleExpand = (code: string) => {
    setExpandedSectorCode((prev) => {
      const next = prev === code ? null : code
      setSelectedL4Code(null)
      return next
    })
  }

  // Filter & Sort rows
  const filteredAndSortedSectors = useMemo(() => {
    const list = sectors.filter((s) => {
      if (!searchTerm) return true
      const q = searchTerm.toLowerCase().trim()
      const matchName = s.name.toLowerCase().includes(q)
      const matchSymbol = s.allSymbols.some((sym) => sym.toLowerCase().includes(q))
      return matchName || matchSymbol
    })

    list.sort((a, b) => {
      const vA = a[sortCol]
      const vB = b[sortCol]

      if (vA == null) return 1
      if (vB == null) return -1

      if (typeof vA === 'string' && typeof vB === 'string') {
        return sortDir === 'asc' ? vA.localeCompare(vB) : vB.localeCompare(vA)
      }

      const numA = Number(vA)
      const numB = Number(vB)
      return sortDir === 'asc' ? numA - numB : numB - numA
    })

    return list
  }, [sectors, searchTerm, sortCol, sortDir])

  // Xuất CSV chuẩn RFC-4180
  const handleExportCsv = () => {
    if (!filteredAndSortedSectors.length) return
    const headers = [
      'Mã ICB',
      'Ngành cấp 2',
      'Ngành cấp 1',
      'Số CP',
      'Vốn hóa (tỷ)',
      'Tỷ trọng vốn hóa (%)',
      `Doanh thu ${quarterLabel} (tỷ)`,
      'Doanh thu YoY (%)',
      `LNST ${quarterLabel} (tỷ)`,
      'LNST YoY (%)',
      'P/E',
      'P/B',
    ]
    const lines = [headers.map(escapeCsvCell).join(',')]
    for (const s of filteredAndSortedSectors) {
      lines.push(
        [
          s.code,
          s.name,
          s.l1Name,
          s.symbolCount,
          Math.round(s.marketCap),
          s.marketCapRatio.toFixed(2),
          Math.round(s.revenue),
          s.revenueYoy ?? '',
          Math.round(s.lnst),
          s.lnstYoy ?? '',
          s.pe != null ? s.pe.toFixed(2) : '',
          s.pb != null ? s.pb.toFixed(2) : '',
        ]
          .map(escapeCsvCell)
          .join(',')
      )
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `co-cau-nganh-icb-${quarterLabel.replace('/', '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="rounded-2xl border border-white/8 bg-[#161a23] p-4 shadow-sm sm:p-6">
      {/* Header & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-emerald-400" />
            <h2 className="text-base font-bold text-[#F0F3F6] sm:text-lg">
              Bảng dữ liệu chi tiết các ngành ICB (Cấp 2)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#8B98A5]">
            Bấm vào từng ngành để xem biểu đồ KQKD 35 quý, lọc theo phân nhóm con L4 và toàn bộ danh sách cổ phiếu
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Ô tìm kiếm nhanh ngành hoặc mã CP */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8B98A5]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo tên ngành hoặc mã CP..."
              className="w-full rounded-xl border border-white/10 bg-[#12151c] py-2 pl-9 pr-7 text-xs text-[#F0F3F6] placeholder-[#64748B] focus:border-emerald-500/50 focus:outline-none focus:ring-1 focus:ring-emerald-500/50"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#8B98A5] hover:text-[#F0F3F6] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer"
            title="Xuất bảng 19 ngành ra file CSV"
          >
            <Download className="size-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Bảng dữ liệu */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[850px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-[#1a1f2c]/50 text-[#8B98A5]">
              <th className="py-3 pl-4 pr-2 font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('name')}
                  className="flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>Ngành</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('symbolCount')}
                  className="ml-auto flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>Số CP</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('marketCap')}
                  className="ml-auto flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>Vốn hóa</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('revenue')}
                  className="ml-auto flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>Doanh thu {quarterLabel}</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('lnst')}
                  className="ml-auto flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>LNST {quarterLabel}</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('pe')}
                  className="ml-auto flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>P/E</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
              <th className="py-3 pl-3 pr-4 text-right font-semibold">
                <button
                  type="button"
                  onClick={() => handleSort('pb')}
                  className="ml-auto flex items-center gap-1 hover:text-[#F0F3F6] cursor-pointer"
                >
                  <span>P/B</span>
                  <ArrowUpDown className="size-3" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filteredAndSortedSectors.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#8B98A5]">
                  Không tìm thấy ngành hoặc cổ phiếu nào phù hợp với từ khóa.
                </td>
              </tr>
            ) : (
              filteredAndSortedSectors.map((sector) => {
                const isExpanded = expandedSectorCode === sector.code
                const activeL4 = isExpanded && selectedL4Code
                  ? sector.level4.find((l4) => l4.code === selectedL4Code) || null
                  : null
                const displayedSymbols = activeL4 ? activeL4.symbols : sector.allSymbols

                return (
                  <React.Fragment key={sector.code}>
                    <tr
                      onClick={() => toggleExpand(sector.code)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-white/[0.04]',
                        isExpanded ? 'bg-emerald-500/[0.06]' : ''
                      )}
                    >
                      {/* Cột Tên ngành + icon toggle */}
                      <td className="py-3.5 pl-4 pr-2 font-medium text-[#F0F3F6]">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded transition-transform',
                              isExpanded ? 'bg-emerald-500/20 text-emerald-400' : 'text-[#8B98A5]'
                            )}
                          >
                            {isExpanded ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                          </span>
                          <span className="font-semibold">{sector.name}</span>
                          <span className="text-[10px] text-[#64748B]">({sector.l1Name})</span>
                        </div>
                      </td>

                      {/* Số CP */}
                      <td className="px-3 py-3.5 text-right text-[#9EACB9]">
                        {sector.symbolCount}
                      </td>

                      {/* Vốn hóa & Tỷ trọng */}
                      <td className="px-3 py-3.5 text-right">
                        <div className="font-semibold text-emerald-400">
                          {formatBillionVnd(sector.marketCap)}
                        </div>
                        <div className="text-[10px] text-[#8B98A5]">
                          {sector.marketCapRatio.toFixed(1)}% thị trường
                        </div>
                      </td>

                      {/* Doanh thu & YoY */}
                      <td className="px-3 py-3.5 text-right">
                        <div className="font-medium text-[#F0F3F6]">
                          {formatBillionVnd(sector.revenue)}
                        </div>
                        {sector.revenueYoy != null && (
                          <div
                            className={cn(
                              'text-[10px]',
                              sector.revenueYoy > 0
                                ? 'text-emerald-400'
                                : sector.revenueYoy < 0
                                ? 'text-rose-400'
                                : 'text-[#8B98A5]'
                            )}
                          >
                            {sector.revenueYoy > 0 ? '+' : ''}
                            {sector.revenueYoy}% YoY
                          </div>
                        )}
                      </td>

                      {/* LNST & YoY */}
                      <td className="px-3 py-3.5 text-right">
                        <div
                          className={cn(
                            'font-medium',
                            sector.lnst > 0
                              ? 'text-emerald-400'
                              : sector.lnst < 0
                              ? 'text-rose-400'
                              : 'text-[#9EACB9]'
                          )}
                        >
                          {formatBillionVnd(sector.lnst)}
                        </div>
                        {sector.lnstYoy != null && (
                          <div
                            className={cn(
                              'text-[10px]',
                              sector.lnstYoy > 0
                                ? 'text-emerald-400'
                                : sector.lnstYoy < 0
                                ? 'text-rose-400'
                                : 'text-[#8B98A5]'
                            )}
                          >
                            {sector.lnstYoy > 0 ? '+' : ''}
                            {sector.lnstYoy}% YoY
                          </div>
                        )}
                      </td>

                      {/* P/E */}
                      <td className="px-3 py-3.5 text-right font-medium text-amber-400">
                        {sector.pe != null ? sector.pe.toFixed(2) : '—'}
                      </td>

                      {/* P/B */}
                      <td className="py-3.5 pl-3 pr-4 text-right font-medium text-purple-400">
                        {sector.pb != null ? sector.pb.toFixed(2) : '—'}
                      </td>
                    </tr>

                    {/* Vùng mở rộng Drill-Down */}
                    {isExpanded && (
                      <tr className="bg-[#12151c]/70">
                        <td colSpan={7} className="p-4 sm:px-6 sm:py-5">
                          <div className="space-y-4">
                            {/* Biểu đồ lịch sử KQKD 35 quý của ngành */}
                            <SectorKqkdChart sector={sector} />

                            {/* Phân nhóm L4 (click để lọc nhanh cổ phiếu) */}
                            {sector.level4.length > 0 && (
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="text-xs font-bold text-[#8B98A5] uppercase tracking-wider">
                                    Các phân nhóm con ({sector.level4.length} nhóm) — Click để lọc nhanh
                                  </h4>
                                  {selectedL4Code && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedL4Code(null)}
                                      className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                                    >
                                      Xem tất cả ({sector.allSymbols.length} mã)
                                    </button>
                                  )}
                                </div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedL4Code(null)}
                                    className={cn(
                                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-all cursor-pointer',
                                      selectedL4Code === null
                                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 font-semibold'
                                        : 'border-white/10 bg-[#1a1f2c] text-[#9EACB9] hover:border-white/25 hover:text-[#F0F3F6]'
                                    )}
                                  >
                                    <span>Tất cả</span>
                                    <span className="rounded bg-white/10 px-1 text-[10px]">
                                      {sector.allSymbols.length}
                                    </span>
                                  </button>

                                  {sector.level4.map((sub) => {
                                    const isL4Active = selectedL4Code === sub.code
                                    return (
                                      <button
                                        key={sub.code}
                                        type="button"
                                        onClick={() =>
                                          setSelectedL4Code(isL4Active ? null : sub.code)
                                        }
                                        className={cn(
                                          'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-all cursor-pointer',
                                          isL4Active
                                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 font-semibold'
                                            : 'border-white/10 bg-[#1a1f2c] text-[#F0F3F6] hover:border-emerald-500/35'
                                        )}
                                      >
                                        <span className="font-semibold">{sub.name_vi}</span>
                                        <span className="rounded bg-white/10 px-1 py-0.2 text-[10px] text-[#8B98A5]">
                                          {sub.symbols.length} mã
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Danh sách các mã cổ phiếu trong ngành */}
                            <div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-xs font-bold text-[#8B98A5] uppercase tracking-wider">
                                  {activeL4
                                    ? `Cổ phiếu phân nhóm "${activeL4.name_vi}" (${displayedSymbols.length} mã)`
                                    : `Danh sách cổ phiếu trong ngành (${displayedSymbols.length} mã)`}
                                </h4>
                                <span className="text-[11px] text-[#64748B]">
                                  Bấm vào mã để xem biểu đồ & BCTC chi tiết
                                </span>
                              </div>

                              <div className="mt-2.5 flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-2">
                                {displayedSymbols.map((sym) => {
                                  const isSymExcluded = excludedSet.has(sym.toUpperCase())
                                  return (
                                    <Link
                                      key={sym}
                                      href={`/stock/${sym.toUpperCase()}`}
                                      prefetch={false}
                                      className={cn(
                                        'group inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-all',
                                        isSymExcluded
                                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-300/75 line-through hover:no-underline hover:text-amber-200'
                                          : 'border-white/10 bg-[#161a23] text-[#F0F3F6] hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-400'
                                      )}
                                      title={
                                        isSymExcluded
                                          ? `${sym} đang bị loại trừ khỏi tổng hợp ngành`
                                          : `Xem phân tích ${sym}`
                                      }
                                    >
                                      <span>{sym}</span>
                                      <ExternalLink className="size-2.5 opacity-40 transition-opacity group-hover:opacity-100" />
                                    </Link>
                                  )
                                })}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
