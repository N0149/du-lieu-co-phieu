'use client'

import React, { useState, useMemo, useEffect, useRef } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  ChevronRight,
  ChevronDown,
  ArrowUpDown,
  Search,
  ExternalLink,
  Layers,
  Download,
  SlidersHorizontal,
  Table2,
  LayoutGrid,
  EyeOff,
  RotateCcw,
} from 'lucide-react'
import {
  formatBillionVnd,
  type SectorL2Item,
  type CompactStockMetric,
  type StockSearchItem,
} from '@/lib/industry-types'
import { cn } from '@/lib/utils'

const SectorKqkdChart = dynamic(
  () => import('./SectorKqkdChart').then((m) => m.SectorKqkdChart),
  {
    ssr: false,
    loading: () => <div className="h-64 w-full rounded-xl bg-white/5 animate-pulse" />,
  }
)

// Ánh xạ mã ngành ICB cấp 2 -> tên ngành tương ứng trên Bộ lọc (/bo-loc?sector=...)
const ICB_L2_TO_SCREENER_SECTOR: Record<string, string> = {
  '8300': 'Ngân hàng',
  '8600': 'Bất động sản',
  '8700': 'Chứng khoán',
  '8500': 'Bảo hiểm',
  '1300': 'Hóa chất',
  '5300': 'Bán lẻ',
  '9500': 'Công nghệ thông tin',
  '3500': 'Thực phẩm & Đồ uống',
  '2300': 'Xây dựng & Vật liệu',
  '0500': 'Dầu khí',
  '7500': 'Điện & Nước',
  '4500': 'Dược phẩm & Y tế',
}

interface IndustryTableProps {
  sectors: SectorL2Item[]
  quarterLabel?: string
  excludedSymbols?: string[]
  focusedSector?: { code: string; seq: number } | null
  stockMetrics?: Record<string, CompactStockMetric>
  allStocks?: StockSearchItem[]
  onNeedMeta?: () => void
  isLoadingMeta?: boolean
  onToggleExcludeStock?: (symbol: string) => void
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

export function IndustryTable({
  sectors,
  quarterLabel = 'Gần Nhất',
  excludedSymbols = [],
  focusedSector = null,
  stockMetrics,
  allStocks,
  onNeedMeta,
  isLoadingMeta = false,
  onToggleExcludeStock,
}: IndustryTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [sortCol, setSortCol] = useState<SortColumn>('marketCap')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [expandedSectorCode, setExpandedSectorCode] = useState<string | null>(null)
  const [selectedL4Code, setSelectedL4Code] = useState<string | null>(null)
  const [stockViewMode, setStockViewMode] = useState<'table' | 'chips'>('table')
  const [showAllTableRows, setShowAllTableRows] = useState(false)
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({})

  const excludedSet = useMemo(
    () => new Set(excludedSymbols.map((s) => s.toUpperCase().trim())),
    [excludedSymbols]
  )

  const stockNameMap = useMemo(() => {
    const map = new Map<string, string>()
    if (allStocks) {
      for (const s of allStocks) {
        map.set(s.symbol.toUpperCase(), s.name)
      }
    }
    return map
  }, [allStocks])

  // Khi người dùng click một lát cắt trên Biểu đồ tròn -> mở rộng ngành đó và cuộn mượt tới dòng tương ứng
  useEffect(() => {
    if (!focusedSector?.code) return
    setSearchTerm('')
    setExpandedSectorCode(focusedSector.code)
    setSelectedL4Code(null)
    setShowAllTableRows(false)
    onNeedMeta?.()
    const timer = setTimeout(() => {
      const el = rowRefs.current[focusedSector.code]
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 60)
    return () => clearTimeout(timer)
  }, [focusedSector, onNeedMeta])

  // Xử lý sắp xếp khi click tiêu đề cột
  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortCol(col)
      setSortDir('desc')
    }
  }

  // Toggle drill-down (reset filter L4 khi đổi ngành & nạp lười chỉ số từng mã)
  const toggleExpand = (code: string) => {
    setExpandedSectorCode((prev) => {
      const next = prev === code ? null : code
      setSelectedL4Code(null)
      setShowAllTableRows(false)
      if (next) onNeedMeta?.()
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
            Bấm vào từng ngành để xem biểu đồ lịch sử KQKD theo quý, lọc theo phân nhóm con L4 và toàn bộ cổ phiếu đang niêm yết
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
                      ref={(el) => {
                        rowRefs.current[sector.code] = el
                      }}
                      onClick={() => toggleExpand(sector.code)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-white/[0.04] scroll-mt-36',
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
                            <SectorKqkdChart
                              sector={sector}
                              hasExcludedInSector={sector.allSymbols.some((sym) =>
                                excludedSet.has(sym.toUpperCase())
                              )}
                            />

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

                            {/* Danh sách các mã cổ phiếu trong ngành (Bảng chỉ số mini hoặc Chips + Liên thông Bộ lọc) */}
                            {(() => {
                              const sortedRows = displayedSymbols
                                .map((sym) => {
                                  const upper = sym.toUpperCase()
                                  const metric = stockMetrics?.[upper]
                                  return {
                                    symbol: upper,
                                    name: stockNameMap.get(upper) || '',
                                    cap: metric?.[0] ?? null,
                                    pe: metric?.[1] ?? null,
                                    pb: metric?.[2] ?? null,
                                    rev: metric?.[3] ?? null,
                                    lnst: metric?.[4] ?? null,
                                  }
                                })
                                .sort((a, b) => (b.cap ?? -1) - (a.cap ?? -1))

                              const mappedScreenerSector = !activeL4
                                ? ICB_L2_TO_SCREENER_SECTOR[sector.code]
                                : undefined
                              const screenerHref = mappedScreenerSector
                                ? `/bo-loc?sector=${encodeURIComponent(mappedScreenerSector)}`
                                : `/bo-loc?tickers=${encodeURIComponent(
                                    sortedRows
                                      .slice(0, 40)
                                      .map((r) => r.symbol)
                                      .join(',')
                                  )}`

                              const visibleTableRows = showAllTableRows
                                ? sortedRows
                                : sortedRows.slice(0, 20)

                              return (
                                <div>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-bold text-[#8B98A5] uppercase tracking-wider">
                                      {activeL4
                                        ? `Cổ phiếu phân nhóm "${activeL4.name_vi}" (${displayedSymbols.length} mã)`
                                        : `Danh sách cổ phiếu trong ngành (${displayedSymbols.length} mã)`}
                                    </h4>

                                    <div className="flex flex-wrap items-center gap-2">
                                      {/* Nút chuyển đổi Bảng chỉ số / Chips */}
                                      <div className="flex rounded-lg border border-white/10 bg-[#161a23] p-0.5 text-[11px]">
                                        <button
                                          type="button"
                                          onClick={() => setStockViewMode('table')}
                                          className={cn(
                                            'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer',
                                            stockViewMode === 'table'
                                              ? 'bg-emerald-500 text-white'
                                              : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                                          )}
                                        >
                                          <Table2 className="size-3" />
                                          <span>Bảng chỉ số</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setStockViewMode('chips')}
                                          className={cn(
                                            'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer',
                                            stockViewMode === 'chips'
                                              ? 'bg-emerald-500 text-white'
                                              : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                                          )}
                                        >
                                          <LayoutGrid className="size-3" />
                                          <span>Danh sách mã</span>
                                        </button>
                                      </div>

                                      {/* Nút liên thông sang Bộ lọc cổ phiếu */}
                                      <Link
                                        href={screenerHref}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 transition-colors"
                                      >
                                        <SlidersHorizontal className="size-3" />
                                        <span>Mở trong Bộ lọc →</span>
                                      </Link>
                                    </div>
                                  </div>

                                  {stockViewMode === 'table' ? (
                                    isLoadingMeta && !stockMetrics ? (
                                      <div className="mt-2.5 space-y-1.5">
                                        {[...Array(5)].map((_, idx) => (
                                          <div
                                            key={idx}
                                            className="h-7 w-full animate-pulse rounded bg-white/5"
                                          />
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="mt-2.5 space-y-2">
                                        <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-white/8 bg-[#161a23]/80">
                                          <table className="w-full min-w-[660px] border-collapse text-left text-xs">
                                            <thead className="sticky top-0 z-10 bg-[#1a1f2c] text-[11px] text-[#8B98A5]">
                                              <tr className="border-b border-white/10">
                                                <th className="py-2 pl-3 font-medium">Mã CP</th>
                                                <th className="px-2.5 py-2 font-medium">Doanh nghiệp</th>
                                                <th className="px-2.5 py-2 text-right font-medium">Vốn hóa (tỷ)</th>
                                                <th className="px-2.5 py-2 text-right font-medium">P/E</th>
                                                <th className="px-2.5 py-2 text-right font-medium">P/B</th>
                                                <th className="px-2.5 py-2 text-right font-medium">DT {quarterLabel}</th>
                                                <th className="px-2.5 py-2 text-right font-medium">LNST {quarterLabel}</th>
                                                {onToggleExcludeStock && (
                                                  <th className="py-2 pl-2 pr-3 text-right font-medium">Loại trừ</th>
                                                )}
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5">
                                              {visibleTableRows.map((stk) => {
                                                const isSymExcluded = excludedSet.has(stk.symbol)
                                                return (
                                                  <tr
                                                    key={stk.symbol}
                                                    className={cn(
                                                      'transition-colors hover:bg-white/[0.03]',
                                                      isSymExcluded && 'bg-amber-500/[0.05] opacity-75'
                                                    )}
                                                  >
                                                    <td className="py-1.5 pl-3">
                                                      <Link
                                                        href={`/stock/${stk.symbol}`}
                                                        prefetch={false}
                                                        className={cn(
                                                          'group inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition-colors',
                                                          isSymExcluded
                                                            ? 'bg-amber-500/15 text-amber-300 line-through hover:no-underline'
                                                            : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                                                        )}
                                                      >
                                                        <span>{stk.symbol}</span>
                                                        <ExternalLink className="size-2.5 opacity-40 group-hover:opacity-100" />
                                                      </Link>
                                                    </td>
                                                    <td
                                                      className="px-2.5 py-1.5 text-[#9EACB9] max-w-[220px] truncate"
                                                      title={stk.name || stk.symbol}
                                                    >
                                                      {stk.name || '—'}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 text-right font-mono font-medium text-emerald-400">
                                                      {stk.cap != null && stk.cap > 0
                                                        ? Math.round(stk.cap).toLocaleString('vi-VN')
                                                        : '—'}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 text-right font-mono text-amber-400">
                                                      {stk.pe != null ? stk.pe.toFixed(1) : '—'}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 text-right font-mono text-purple-400">
                                                      {stk.pb != null ? stk.pb.toFixed(2) : '—'}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 text-right font-mono text-[#F0F3F6]">
                                                      {stk.rev != null && stk.rev !== 0
                                                        ? Math.round(stk.rev).toLocaleString('vi-VN')
                                                        : '—'}
                                                    </td>
                                                    <td
                                                      className={cn(
                                                        'px-2.5 py-1.5 text-right font-mono font-medium',
                                                        stk.lnst != null && stk.lnst > 0
                                                          ? 'text-emerald-400'
                                                          : stk.lnst != null && stk.lnst < 0
                                                          ? 'text-rose-400'
                                                          : 'text-[#8B98A5]'
                                                      )}
                                                    >
                                                      {stk.lnst != null && stk.lnst !== 0
                                                        ? Math.round(stk.lnst).toLocaleString('vi-VN')
                                                        : '—'}
                                                    </td>
                                                    {onToggleExcludeStock && (
                                                      <td className="py-1.5 pl-2 pr-3 text-right">
                                                        <button
                                                          type="button"
                                                          onClick={() => onToggleExcludeStock(stk.symbol)}
                                                          title={
                                                            isSymExcluded
                                                              ? `Khôi phục ${stk.symbol} vào tổng hợp ngành`
                                                              : `Loại trừ ${stk.symbol} khỏi tổng hợp ngành`
                                                          }
                                                          className={cn(
                                                            'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                                                            isSymExcluded
                                                              ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                                              : 'border border-white/10 bg-white/5 text-[#8B98A5] hover:border-amber-500/40 hover:bg-amber-500/15 hover:text-amber-300'
                                                          )}
                                                        >
                                                          {isSymExcluded ? (
                                                            <>
                                                              <RotateCcw className="size-2.5" />
                                                              <span>Khôi phục</span>
                                                            </>
                                                          ) : (
                                                            <>
                                                              <EyeOff className="size-2.5" />
                                                              <span>Loại</span>
                                                            </>
                                                          )}
                                                        </button>
                                                      </td>
                                                    )}
                                                  </tr>
                                                )
                                              })}
                                            </tbody>
                                          </table>
                                        </div>

                                        {sortedRows.length > 20 && (
                                          <div className="flex justify-center">
                                            <button
                                              type="button"
                                              onClick={() => setShowAllTableRows((prev) => !prev)}
                                              className="rounded-lg border border-white/10 bg-[#161a23] px-3 py-1 text-[11px] font-semibold text-[#9EACB9] hover:border-emerald-500/40 hover:text-emerald-300 transition-colors cursor-pointer"
                                            >
                                              {showAllTableRows
                                                ? 'Thu gọn (Top 20 vốn hóa)'
                                                : `Xem tất cả ${sortedRows.length} mã trong nhóm`}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    )
                                  ) : (
                                    <div className="mt-2.5 flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-2">
                                      {sortedRows.map((stk) => {
                                        const isSymExcluded = excludedSet.has(stk.symbol)
                                        return (
                                          <Link
                                            key={stk.symbol}
                                            href={`/stock/${stk.symbol}`}
                                            prefetch={false}
                                            className={cn(
                                              'group inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-all',
                                              isSymExcluded
                                                ? 'border-amber-500/35 bg-amber-500/10 text-amber-300/75 line-through hover:no-underline hover:text-amber-200'
                                                : 'border-white/10 bg-[#161a23] text-[#F0F3F6] hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-400'
                                            )}
                                            title={
                                              isSymExcluded
                                                ? `${stk.symbol} đang bị loại trừ khỏi tổng hợp ngành`
                                                : `Xem phân tích ${stk.symbol}`
                                            }
                                          >
                                            <span>{stk.symbol}</span>
                                            <ExternalLink className="size-2.5 opacity-40 transition-opacity group-hover:opacity-100" />
                                          </Link>
                                        )
                                      })}
                                    </div>
                                  )}
                                </div>
                              )
                            })()}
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
