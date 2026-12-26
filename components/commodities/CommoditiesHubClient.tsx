'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { StockLink } from '@/components/stock-link'
import {
  Flame,
  Search,
  TrendingUp,
  TrendingDown,
  ArrowUpDown,
  LineChart,
  LayoutGrid,
  Table as TableIcon,
  Clock,
  X,
  ArrowUpRight,
  GitCompare,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  COMMODITY_CATEGORIES,
  type CommodityCategory,
  type CommoditiesSnapshotPayload,
  type CommoditySnapshotItem,
} from '@/lib/commodities-config'
import { CommodityCorrelationModal } from './CommodityCorrelationModal'

interface CommoditiesHubClientProps {
  initialSnapshot: CommoditiesSnapshotPayload
}

type SortField = 'default' | 'pct1d' | 'pct1w' | 'pct1m' | 'pctYtd' | 'pct1y' | 'name'

function formatUpdatedVN(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    }).format(d)
  } catch {
    return iso.slice(0, 16)
  }
}

function fmtPrice(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—'
  if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 1 })
  if (Math.abs(v) >= 10) return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return v.toLocaleString('en-US', { maximumFractionDigits: 3 })
}

function fmtPct(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}%`
}

function pctColor(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return 'text-[#64748b]'
  if (v > 0) return 'text-emerald-400'
  if (v < 0) return 'text-rose-400'
  return 'text-amber-300'
}

function MiniSparkline({ points }: { points: Array<{ ymd: string; p: number }> }) {
  if (!points || points.length < 2) {
    return <span className="text-[10px] text-[#64748b]">—</span>
  }
  const vals = points.map((pt) => pt.p)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = Math.max(0.0001, max - min)
  const w = 84
  const h = 24
  const coords = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * w
    const y = h - 2 - ((v - min) / span) * (h - 4)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const isUp = vals[vals.length - 1] >= vals[0]
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={isUp ? '#10b981' : '#f43f5e'}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={coords.join(' ')}
      />
    </svg>
  )
}

function Range52WBar({ low, high, current }: { low: number | null; high: number | null; current: number | null }) {
  if (low == null || high == null || current == null || high <= low) {
    return <span className="text-[10px] text-[#64748b]">—</span>
  }
  const pct = Math.max(0, Math.min(100, Math.round(((current - low) / (high - low)) * 100)))
  return (
    <div className="w-24 space-y-1">
      <div className="relative h-1.5 rounded-full bg-white/10">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
          style={{ width: `${pct}%` }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-2.5 rounded-full bg-white shadow"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between font-mono text-[9.5px] text-[#8B98A5]">
        <span>{fmtPrice(low)}</span>
        <span>{fmtPrice(high)}</span>
      </div>
    </div>
  )
}

export function CommoditiesHubClient({ initialSnapshot }: CommoditiesHubClientProps) {
  const items = initialSnapshot.items || []
  const [selectedCategory, setSelectedCategory] = useState<'all' | CommodityCategory>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortField, setSortField] = useState<SortField>('default')
  const [sortDesc, setSortDesc] = useState(true)
  const [viewMode, setViewMode] = useState<'table' | 'sector'>('table')
  const [activeModalItem, setActiveModalItem] = useState<CommoditySnapshotItem | null>(null)
  // SSR chỉ render 16 dòng đầu (đủ phủ kín màn hình đầu tiên + SEO), sau khi hydrate hiện đầy đủ 52+ hàng hóa tức thì
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    setIsHydrated(true)
  }, [])

  const summaryKpis = useMemo(() => {
    const with1d = items.filter((i) => i.pct1d != null)
    const upCount = with1d.filter((i) => (i.pct1d ?? 0) > 0).length
    const downCount = with1d.filter((i) => (i.pct1d ?? 0) < 0).length

    const with1m = items.filter((i) => i.pct1m != null)
    const sorted1m = [...with1m].sort((a, b) => (b.pct1m ?? -999) - (a.pct1m ?? -999))
    const topGainer1m = sorted1m[0] || null
    const topLoser1m = sorted1m[sorted1m.length - 1] || null

    return { upCount, downCount, flatCount: with1d.length - upCount - downCount, topGainer1m, topLoser1m }
  }, [items])

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: items.length }
    for (const it of items) {
      map[it.category] = (map[it.category] || 0) + 1
    }
    return map
  }, [items])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const qUpper = searchQuery.trim().toUpperCase()

    let list = items.filter((it) => {
      if (selectedCategory !== 'all' && it.category !== selectedCategory) return false
      if (!q) return true
      return (
        it.nameVi.toLowerCase().includes(q) ||
        it.nameEn.toLowerCase().includes(q) ||
        it.symbol.toLowerCase().includes(q) ||
        it.impactNote.toLowerCase().includes(q) ||
        it.beneficiaryStocks.some((s) => s.includes(qUpper)) ||
        it.costPressureStocks.some((s) => s.includes(qUpper))
      )
    })

    if (sortField !== 'default') {
      list = [...list].sort((a, b) => {
        if (sortField === 'name') {
          return sortDesc ? b.nameVi.localeCompare(a.nameVi) : a.nameVi.localeCompare(b.nameVi)
        }
        const av = a[sortField]
        const bv = b[sortField]
        if (av == null && bv == null) return 0
        if (av == null) return 1
        if (bv == null) return -1
        return sortDesc ? bv - av : av - bv
      })
    }

    return list
  }, [items, selectedCategory, searchQuery, sortField, sortDesc])

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDesc((prev) => !prev)
    } else {
      setSortField(field)
      setSortDesc(true)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="-mx-3 sm:-mx-6 border-b border-white/8 bg-[#14171f]/95 px-4 py-5 sm:px-6 backdrop-blur-md">
        <div className="mx-auto max-w-[1720px] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-400">
              <Flame className="size-4" />
              <span>TRUNG TÂM GIÁ HÀNG HÓA TOÀN CẦU &amp; CỔ PHIẾU CHU KỲ VIỆT NAM</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Bảng Giá {items.length} Hàng Hóa Hàng Ngày &amp; Tác Động Doanh Nghiệp
            </h1>
            <p className="text-xs sm:text-sm text-[#9EACB9] max-w-3xl">
              Theo dõi biến động đa khung thời gian (1D · 1W · 1M · YTD · 1Y) từ CME, ICE, COMEX, NYMEX, SGX, SHFE và cước tàu biển,
              gắn trực tiếp nhóm cổ phiếu Việt Nam <span className="text-emerald-400 font-semibold">hưởng lợi đầu ra</span> &amp;{' '}
              <span className="text-amber-300 font-semibold">nhạy chi phí đầu vào</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#181d28] px-3 py-2 text-xs text-[#9EACB9]">
              <Clock className="size-3.5 text-amber-400" />
              <span>Đồng bộ:</span>
              <strong className="font-mono text-white">{formatUpdatedVN(initialSnapshot.updatedAt)}</strong>
            </div>
            <Link
              href="/thi-truong"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-[#F0F3F6] hover:bg-white/10 transition-colors"
            >
              <span>Về Thị trường</span>
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1720px] space-y-5">
        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-white/10 bg-[#151922] p-4 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">Độ rộng phiên gần nhất</div>
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-2xl font-black text-emerald-400">{summaryKpis.upCount} tăng</span>
              <span className="text-white/20">/</span>
              <span className="font-mono text-2xl font-black text-rose-400">{summaryKpis.downCount} giảm</span>
            </div>
            <div className="text-[11px] text-[#9EACB9]">Tổng {items.length} hàng hóa · {COMMODITY_CATEGORIES.length} nhóm chu kỳ</div>
          </div>

          <button
            type="button"
            onClick={() => summaryKpis.topGainer1m && setActiveModalItem(summaryKpis.topGainer1m)}
            className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4 text-left hover:bg-emerald-500/[0.09] transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              <span>Sóng tăng mạnh nhất (1 Tháng)</span>
              <TrendingUp className="size-3.5" />
            </div>
            {summaryKpis.topGainer1m ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-extrabold text-white truncate">{summaryKpis.topGainer1m.nameVi}</span>
                  <span className="font-mono text-base font-black text-emerald-400 shrink-0">
                    {fmtPct(summaryKpis.topGainer1m.pct1m)}
                  </span>
                </div>
                <div className="text-[11px] text-[#9EACB9] truncate">
                  Mã chú ý: {summaryKpis.topGainer1m.beneficiaryStocks.slice(0, 4).join(', ') || '—'}
                </div>
              </>
            ) : (
              <div className="text-xs text-[#8B98A5]">—</div>
            )}
          </button>

          <button
            type="button"
            onClick={() => summaryKpis.topLoser1m && setActiveModalItem(summaryKpis.topLoser1m)}
            className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.05] p-4 text-left hover:bg-rose-500/[0.09] transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-rose-400">
              <span>Giảm mạnh nhất (1 Tháng)</span>
              <TrendingDown className="size-3.5" />
            </div>
            {summaryKpis.topLoser1m ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-extrabold text-white truncate">{summaryKpis.topLoser1m.nameVi}</span>
                  <span className="font-mono text-base font-black text-rose-400 shrink-0">
                    {fmtPct(summaryKpis.topLoser1m.pct1m)}
                  </span>
                </div>
                <div className="text-[11px] text-[#9EACB9] truncate">
                  Giảm áp lực đầu vào:{' '}
                  {summaryKpis.topLoser1m.costPressureStocks.slice(0, 4).join(', ') ||
                    summaryKpis.topLoser1m.beneficiaryStocks.slice(0, 4).join(', ') ||
                    '—'}
                </div>
              </>
            ) : (
              <div className="text-xs text-[#8B98A5]">—</div>
            )}
          </button>

          <div className="rounded-2xl border border-sky-500/25 bg-sky-500/[0.05] p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
              <GitCompare className="size-3.5" />
              <span>Chồng tương quan Cổ phiếu</span>
            </div>
            <p className="text-xs text-[#cbd5e1] leading-relaxed">
              Click bất kỳ hàng hóa nào để mở biểu đồ <strong>10 năm</strong> và <strong>chồng đường giá %</strong> của cổ phiếu VN liên quan.
            </p>
          </div>
        </div>

        {/* Filter Bar: Categories + Search + View Mode */}
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#151922] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Box */}
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8B98A5]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm hàng hóa hoặc mã CP VN (VD: HPG, STK, DPM, BMP, VNM, DBC, HAH)..."
                className="w-full rounded-xl border border-white/10 bg-[#10131a] py-2 pl-9 pr-8 text-xs text-white placeholder-[#64748b] focus:border-amber-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8B98A5] hover:text-white cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {/* Legend & View Toggle */}
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <div className="hidden xl:flex items-center gap-3 text-[#9EACB9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-400" />
                  <span>Hưởng lợi khi giá tăng</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-amber-400" />
                  <span>Chi phí đầu vào (tốt khi giảm)</span>
                </span>
              </div>

              <div className="flex items-center rounded-xl border border-white/10 bg-[#10131a] p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors',
                    viewMode === 'table' ? 'bg-amber-500 text-black' : 'text-[#9EACB9] hover:text-white'
                  )}
                >
                  <TableIcon className="size-3.5" />
                  <span>Bảng chi tiết</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('sector')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors',
                    viewMode === 'sector' ? 'bg-amber-500 text-black' : 'text-[#9EACB9] hover:text-white'
                  )}
                >
                  <LayoutGrid className="size-3.5" />
                  <span>Theo {COMMODITY_CATEGORIES.length} nhóm</span>
                </button>
              </div>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={cn(
                'shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer',
                selectedCategory === 'all'
                  ? 'border-amber-400 bg-amber-500 text-black'
                  : 'border-white/10 bg-white/5 text-[#9EACB9] hover:text-white'
              )}
            >
              Tất cả ({categoryCounts.all || 0})
            </button>
            {COMMODITY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer',
                  selectedCategory === cat.id
                    ? 'border-amber-400 bg-amber-500 text-black'
                    : 'border-white/10 bg-white/5 text-[#9EACB9] hover:text-white'
                )}
              >
                {cat.shortLabel} ({categoryCounts[cat.id] || 0})
              </button>
            ))}
          </div>
        </div>

        {/* MAIN CONTENT: TABLE OR SECTOR CARDS */}
        {viewMode === 'table' ? (
          <div className="rounded-2xl border border-white/10 bg-[#151922] shadow-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-[#11151d] text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
                    <th className="py-3 pl-4 pr-2 min-w-[210px]">
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>Hàng hóa</span>
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">Giá mới nhất</th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1d')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>1D</span>
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1w')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>1W</span>
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1m')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>1M</span>
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pctYtd')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>YTD</span>
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1y')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>1Y</span>
                        <ArrowUpDown className="size-3" />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-center whitespace-nowrap">Xu hướng 30P</th>
                    <th className="py-3 px-2 whitespace-nowrap">Vùng 52 tuần</th>
                    <th className="py-3 px-2 min-w-[230px]">Cổ phiếu VN chịu tác động</th>
                    <th className="py-3 pr-4 pl-2 text-right whitespace-nowrap">Biểu đồ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-sm text-[#8B98A5]">
                        Không tìm thấy mặt hàng hoặc mã cổ phiếu phù hợp với “{searchQuery}”.
                      </td>
                    </tr>
                  ) : (
                    (isHydrated ? filteredItems : filteredItems.slice(0, 16)).map((item) => {
                      const catMeta = COMMODITY_CATEGORIES.find((c) => c.id === item.category)
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setActiveModalItem(item)}
                          className="group hover:bg-amber-500/[0.06] transition-colors cursor-pointer"
                        >
                          <td className="py-3 pl-4 pr-2">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white group-hover:text-amber-300 transition-colors">
                                  {item.nameVi}
                                </span>
                                <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#9EACB9]">
                                  {item.symbol}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[10.5px] text-[#8B98A5]">
                                <span className={cn('rounded border px-1.5 py-0 text-[9.5px] font-semibold', catMeta?.accentClass)}>
                                  {catMeta?.shortLabel}
                                </span>
                                <span>· {item.exchange}</span>
                                <span>· {item.unit}</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-2 text-right font-mono">
                            <div className="font-extrabold text-white text-[13px]">{fmtPrice(item.price)}</div>
                            <div className="text-[10px] text-[#8B98A5]">
                              {item.latestDate ? item.latestDate.slice(5).split('-').reverse().join('/') : '—'}
                            </div>
                          </td>

                          <td className={cn('py-3 px-2 text-right font-mono font-bold', pctColor(item.pct1d))}>
                            <span
                              className={cn(
                                'inline-block rounded px-1.5 py-0.5 text-[11px]',
                                (item.pct1d ?? 0) > 0
                                  ? 'bg-emerald-500/12'
                                  : (item.pct1d ?? 0) < 0
                                    ? 'bg-rose-500/12'
                                    : 'bg-white/5'
                              )}
                            >
                              {fmtPct(item.pct1d)}
                            </span>
                          </td>
                          <td className={cn('py-3 px-2 text-right font-mono font-semibold', pctColor(item.pct1w))}>
                            {fmtPct(item.pct1w)}
                          </td>
                          <td className={cn('py-3 px-2 text-right font-mono font-semibold', pctColor(item.pct1m))}>
                            {fmtPct(item.pct1m)}
                          </td>
                          <td className={cn('py-3 px-2 text-right font-mono font-semibold', pctColor(item.pctYtd))}>
                            {fmtPct(item.pctYtd)}
                          </td>
                          <td className={cn('py-3 px-2 text-right font-mono font-semibold', pctColor(item.pct1y))}>
                            {fmtPct(item.pct1y)}
                          </td>

                          <td className="py-3 px-2">
                            <div className="flex justify-center">
                              <MiniSparkline points={item.sparkline30d} />
                            </div>
                          </td>

                          <td className="py-3 px-2">
                            <Range52WBar low={item.low52w} high={item.high52w} current={item.price} />
                          </td>

                          <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap gap-1">
                              {item.beneficiaryStocks.slice(0, 4).map((sym) => (
                                <StockLink
                                  key={`b-${sym}`}
                                  href={`/stock/${sym}`}
                                  className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                                  title={`${sym}: Hưởng lợi đầu ra khi giá ${item.nameVi} tăng`}
                                >
                                  ↑ {sym}
                                </StockLink>
                              ))}
                              {item.costPressureStocks.slice(0, 3).map((sym) => (
                                <StockLink
                                  key={`c-${sym}`}
                                  href={`/stock/${sym}`}
                                  className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
                                  title={`${sym}: Chi phí đầu vào — hưởng lợi khi giá ${item.nameVi} giảm`}
                                >
                                  ↓ {sym}
                                </StockLink>
                              ))}
                            </div>
                          </td>

                          <td className="py-3 pr-4 pl-2 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setActiveModalItem(item)
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500 hover:text-black transition-colors cursor-pointer"
                            >
                              <LineChart className="size-3.5" />
                              <span>Soi 10N</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {COMMODITY_CATEGORIES.filter(
              (cat) => selectedCategory === 'all' || selectedCategory === cat.id
            ).map((cat) => {
              const groupItems = filteredItems.filter((it) => it.category === cat.id)
              if (groupItems.length === 0) return null
              return (
                <section key={cat.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                        <span className={cn('rounded-lg border px-2 py-0.5 text-xs', cat.accentClass)}>
                          {cat.label}
                        </span>
                        <span className="text-xs font-mono text-[#8B98A5]">({groupItems.length} mặt hàng)</span>
                      </h2>
                      <p className="mt-0.5 text-xs text-[#9EACB9]">{cat.description}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {groupItems.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setActiveModalItem(item)}
                        className="group flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#151922] p-4 hover:border-amber-500/40 hover:bg-[#181d29] transition-all cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-sm font-extrabold text-white group-hover:text-amber-300 truncate">
                                {item.nameVi}
                              </h3>
                              <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#9EACB9]">
                                {item.symbol}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8B98A5] mt-0.5">
                              {item.exchange} · {item.unit}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono text-base font-black text-white">{fmtPrice(item.price)}</div>
                            <div className={cn('font-mono text-xs font-bold', pctColor(item.pct1d))}>
                              {fmtPct(item.pct1d)} (1D)
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/6 bg-[#10131a] px-3 py-2 text-[11px]">
                          <div className="grid grid-cols-3 gap-3 font-mono">
                            <div>
                              <span className="text-[#64748b] block text-[9.5px]">1M</span>
                              <span className={cn('font-bold', pctColor(item.pct1m))}>{fmtPct(item.pct1m)}</span>
                            </div>
                            <div>
                              <span className="text-[#64748b] block text-[9.5px]">YTD</span>
                              <span className={cn('font-bold', pctColor(item.pctYtd))}>{fmtPct(item.pctYtd)}</span>
                            </div>
                            <div>
                              <span className="text-[#64748b] block text-[9.5px]">1Y</span>
                              <span className={cn('font-bold', pctColor(item.pct1y))}>{fmtPct(item.pct1y)}</span>
                            </div>
                          </div>
                          <MiniSparkline points={item.sparkline30d} />
                        </div>

                        <p className="text-[11.5px] leading-relaxed text-[#9EACB9]">{item.impactNote}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap gap-1">
                            {item.beneficiaryStocks.slice(0, 4).map((sym) => (
                              <StockLink
                                key={sym}
                                href={`/stock/${sym}`}
                                className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                              >
                                ↑ {sym}
                              </StockLink>
                            ))}
                            {item.costPressureStocks.slice(0, 3).map((sym) => (
                              <StockLink
                                key={sym}
                                href={`/stock/${sym}`}
                                className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 hover:bg-amber-500/25"
                              >
                                ↓ {sym}
                              </StockLink>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveModalItem(item)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:underline cursor-pointer"
                          >
                            <Sparkles className="size-3" />
                            <span>Chồng CP</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal Biểu đồ 10 năm + Chồng đường giá Cổ phiếu VN */}
      {activeModalItem && (
        <CommodityCorrelationModal
          symbol={activeModalItem.symbol}
          initialName={activeModalItem.nameVi}
          unit={activeModalItem.unit}
          beneficiaryStocks={activeModalItem.beneficiaryStocks}
          costPressureStocks={activeModalItem.costPressureStocks}
          impactNote={activeModalItem.impactNote}
          onClose={() => setActiveModalItem(null)}
        />
      )}
    </div>
  )
}
