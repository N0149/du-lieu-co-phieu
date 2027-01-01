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
  ArrowUp,
  ArrowDown,
  LineChart,
  LayoutGrid,
  Table as TableIcon,
  Clock,
  X,
  ArrowUpRight,
  GitCompare,
  Sparkles,
  Gauge,
  Zap,
  Filter,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  COMMODITY_CATEGORIES,
  COMMODITY_DEFINITIONS,
  resolveCommodityDef,
  type CommodityCategory,
  type CommoditiesSnapshotPayload,
  type CommoditySnapshotItem,
} from '@/lib/commodities-config'
import { CommodityCorrelationModal } from './CommodityCorrelationModal'

interface CommoditiesHubClientProps {
  initialSnapshot: CommoditiesSnapshotPayload
}

type SortField = 'default' | 'pct1d' | 'pct1w' | 'pct1m' | 'pctYtd' | 'pct1y' | 'name'
type SignalFilter = 'all' | 'movers_1m' | 'near_low52w' | 'near_high52w'

const CNY_PER_USD_REF = 7.25

const UNIT_EXPLAIN: Record<string, string> = {
  'USd/Lb': 'US Cent / Pound (100 USd = 1 USD; 1 Pound ≈ 0.4536 kg)',
  'USd/Bu': 'US Cent / Bushel (giạ ngũ cốc; 100 USd = 1 USD)',
  'USD/Cwt': 'USD / Hundredweight (1 Cwt ≈ 45.36 kg)',
  'USD/Short Ton': 'USD / Tấn ngắn Mỹ (≈ 0.907 tấn hệ mét)',
  'USD/1000 bf': 'USD / 1.000 Board Feet gỗ xẻ',
  'USD/MMBtu': 'USD / Triệu đơn vị nhiệt Anh (MMBtu)',
  'USD/FEU': 'USD / Container tiêu chuẩn 40 feet (FEU)',
  'CNY/Tấn': `Nhân dân tệ / Tấn (hiển thị kèm quy đổi tham chiếu ~USD/T theo tỷ giá ${CNY_PER_USD_REF})`,
}

const ALIAS_LOOKUP = new Map<string, string[]>()
for (const def of COMMODITY_DEFINITIONS) {
  ALIAS_LOOKUP.set(def.id, def.aliases || [])
}

function normalizeVi(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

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

function calc52wPos(item: CommoditySnapshotItem): number | null {
  if (item.low52w == null || item.high52w == null || item.price == null || item.high52w <= item.low52w) {
    return null
  }
  return Math.max(0, Math.min(100, Math.round(((item.price - item.low52w) / (item.high52w - item.low52w)) * 100)))
}

function prevPriceFromPct(price: number | null, pct: number | null): number | null {
  if (price == null || pct == null || !Number.isFinite(price) || !Number.isFinite(pct)) return null
  const denom = 1 + pct / 100
  if (denom <= 0.01) return null
  return price / denom
}

function MiniSparkline({
  points,
  isWeekly,
}: {
  points: Array<{ ymd: string; p: number }>
  isWeekly?: boolean
}) {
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
    <div
      className="flex flex-col items-center gap-0.5"
      title={isWeekly ? 'Biến động 26 tuần gần nhất (chuỗi tuần)' : 'Biến động 30 phiên gần nhất'}
    >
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
      {isWeekly && <span className="text-[8.5px] font-semibold text-cyan-400/80">26 tuần</span>}
    </div>
  )
}

function Range52WBar({ low, high, current }: { low: number | null; high: number | null; current: number | null }) {
  if (low == null || high == null || current == null || high <= low) {
    return <span className="text-[10px] text-[#64748b]">—</span>
  }
  const pct = Math.max(0, Math.min(100, Math.round(((current - low) / (high - low)) * 100)))
  return (
    <div className="w-24 space-y-1" title={`Đang ở vị trí ${pct}% trong biên độ 52 tuần (${fmtPrice(low)} – ${fmtPrice(high)})`}>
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

function SortIcon({ active, desc }: { active: boolean; desc: boolean }) {
  if (!active) return <ArrowUpDown className="size-3 opacity-60" />
  return desc ? <ArrowDown className="size-3 text-amber-400" /> : <ArrowUp className="size-3 text-amber-400" />
}

export function CommoditiesHubClient({ initialSnapshot }: CommoditiesHubClientProps) {
  const items = initialSnapshot.items || []
  const [selectedCategory, setSelectedCategory] = useState<'all' | CommodityCategory>('all')
  const [signalFilter, setSignalFilter] = useState<SignalFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortField, setSortField] = useState<SortField>('default')
  const [sortDesc, setSortDesc] = useState(true)
  const [viewMode, setViewMode] = useState<'table' | 'sector'>('table')
  const [activeModalItem, setActiveModalItem] = useState<CommoditySnapshotItem | null>(null)
  // SSR chỉ render 16 dòng đầu (đủ phủ kín màn hình đầu tiên + SEO), sau khi hydrate hiện đầy đủ 52+ hàng hóa tức thì
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    setIsHydrated(true)

    // Hỗ trợ deep-link từ các tab ngành (/hang-hoa?commodity=natgas, ?symbol=BZ=F, ?q=HPG)
    try {
      const sp = new URLSearchParams(window.location.search)
      const qParam = sp.get('q')?.trim()
      if (qParam) setSearchQuery(qParam)

      const targetParam = (sp.get('commodity') || sp.get('symbol') || '').trim()
      if (targetParam && items.length > 0) {
        const def = resolveCommodityDef(targetParam)
        const matched =
          items.find(
            (x) =>
              x.id.toLowerCase() === targetParam.toLowerCase() ||
              x.symbol.toLowerCase() === targetParam.toLowerCase() ||
              (def && x.id === def.id)
          ) || null
        if (matched) {
          setActiveModalItem(matched)
        }
      }
    } catch {
      // ignore URL parse error
    }
  }, [items])

  const itemById = useMemo(() => {
    const map = new Map<string, CommoditySnapshotItem>()
    for (const it of items) map.set(it.id, it)
    return map
  }, [items])

  const summaryKpis = useMemo(() => {
    const with1d = items.filter((i) => i.pct1d != null)
    const upCount = with1d.filter((i) => (i.pct1d ?? 0) > 0).length
    const downCount = with1d.filter((i) => (i.pct1d ?? 0) < 0).length

    const with1m = items.filter((i) => i.pct1m != null)
    const sorted1m = [...with1m].sort((a, b) => (b.pct1m ?? -999) - (a.pct1m ?? -999))
    const topGainer1m = sorted1m[0] || null
    const topLoser1m = sorted1m[sorted1m.length - 1] || null

    return {
      dailyCount: with1d.length,
      upCount,
      downCount,
      flatCount: with1d.length - upCount - downCount,
      topGainer1m,
      topLoser1m,
    }
  }, [items])

  // 4 Chỉ báo Biên Lợi Nhuận Chu Kỳ (Key Spreads) tính trực tiếp từ 52 hàng hóa live
  const cycleSpreads = useMemo(() => {
    const list: Array<{
      id: string
      title: string
      valueText: string
      delta1mText: string | null
      isImproving: boolean | null
      stocks: string[]
      formulaNote: string
      targetItemId: string
    }> = []

    // 1. Crack Spread 3:2:1 (Lọc dầu BSR)
    const brent = itemById.get('brent')
    const gas = itemById.get('gasoline')
    const diesel = itemById.get('heating_oil')
    if (brent?.price && gas?.price && diesel?.price) {
      const crackNow = ((2 * gas.price + diesel.price) / 3) * 42 - brent.price
      const b1m = prevPriceFromPct(brent.price, brent.pct1m)
      const g1m = prevPriceFromPct(gas.price, gas.pct1m)
      const d1m = prevPriceFromPct(diesel.price, diesel.pct1m)
      let delta: number | null = null
      if (b1m && g1m && d1m) {
        const crack1m = ((2 * g1m + d1m) / 3) * 42 - b1m
        delta = crackNow - crack1m
      }
      list.push({
        id: 'crack_spread',
        title: 'Crack Spread 3:2:1 (Lọc dầu)',
        valueText: `$${crackNow.toFixed(1)}/thùng`,
        delta1mText: delta != null ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}$ (1M)` : null,
        isImproving: delta != null ? delta >= 0 : null,
        stocks: ['BSR', 'PLX', 'OIL'],
        formulaNote: '(2×Xăng + 1×Diesel)/3 × 42 − Brent',
        targetItemId: 'gasoline',
      })
    }

    // 2. Biên Thép Lò Cao TQ (HPG)
    const hrcCn = itemById.get('hrc_cn')
    const ironDce = itemById.get('iron_ore_dce')
    const coalDce = itemById.get('coking_coal')
    if (hrcCn?.price && ironDce?.price && coalDce?.price) {
      const spreadNow = hrcCn.price - (1.6 * ironDce.price + 0.6 * coalDce.price)
      const h1m = prevPriceFromPct(hrcCn.price, hrcCn.pct1m)
      const i1m = prevPriceFromPct(ironDce.price, ironDce.pct1m)
      const c1m = prevPriceFromPct(coalDce.price, coalDce.pct1m)
      let delta: number | null = null
      if (h1m && i1m && c1m) {
        const spread1m = h1m - (1.6 * i1m + 0.6 * c1m)
        delta = spreadNow - spread1m
      }
      list.push({
        id: 'steel_spread',
        title: 'Biên Thép Lò Cao (HRC − Quặng − Than)',
        valueText: `${Math.round(spreadNow).toLocaleString('en-US')} CNY/T`,
        delta1mText: delta != null ? `${delta >= 0 ? '+' : ''}${Math.round(delta)} CNY (1M)` : null,
        isImproving: delta != null ? delta >= 0 : null,
        stocks: ['HPG', 'HSG', 'NKG'],
        formulaNote: 'HRC TQ − (1.6×Quặng DCE + 0.6×Than cốc)',
        targetItemId: 'hrc_cn',
      })
    }

    // 3. Biên Sợi Polyester (STK)
    const poly = itemById.get('polyester_staple')
    const pta = itemById.get('pta_czce')
    if (poly?.price && pta?.price) {
      const spreadNow = poly.price - 0.855 * pta.price
      const p1m = prevPriceFromPct(poly.price, poly.pct1m)
      const t1m = prevPriceFromPct(pta.price, pta.pct1m)
      let delta: number | null = null
      if (p1m && t1m) {
        const spread1m = p1m - 0.855 * t1m
        delta = spreadNow - spread1m
      }
      list.push({
        id: 'poly_spread',
        title: 'Biên Sợi Polyester (PF − PTA)',
        valueText: `${Math.round(spreadNow).toLocaleString('en-US')} CNY/T`,
        delta1mText: delta != null ? `${delta >= 0 ? '+' : ''}${Math.round(delta)} CNY (1M)` : null,
        isImproving: delta != null ? delta >= 0 : null,
        stocks: ['STK', 'VGT'],
        formulaNote: 'Sợi Polyester − 0.855 × PTA (CZCE)',
        targetItemId: 'polyester_staple',
      })
    }

    // 4. Động lực Biên Chăn nuôi Heo vs Cám (DBC, BAF)
    const hogCn = itemById.get('hog_dce')
    const corn = itemById.get('corn')
    const meal = itemById.get('soybean_meal')
    if (hogCn?.pct1m != null && corn?.pct1m != null && meal?.pct1m != null) {
      const feedPct1m = (corn.pct1m + meal.pct1m) / 2
      const net1m = hogCn.pct1m - feedPct1m
      list.push({
        id: 'hog_feed_spread',
        title: 'Xung lực Biên Chăn Nuôi (Heo vs Cám)',
        valueText: `${net1m >= 0 ? '+' : ''}${net1m.toFixed(1)} đ%`,
        delta1mText: `Heo ${fmtPct(hogCn.pct1m)} · Cám ${fmtPct(feedPct1m)}`,
        isImproving: net1m >= 0,
        stocks: ['DBC', 'BAF', 'HAG'],
        formulaNote: 'Chênh %1M Heo hơi DCE trừ TB(Ngô + Khô đậu)',
        targetItemId: 'hog_dce',
      })
    }

    return list
  }, [itemById])

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: items.length }
    for (const it of items) {
      map[it.category] = (map[it.category] || 0) + 1
    }
    return map
  }, [items])

  const signalCounts = useMemo(() => {
    let movers = 0
    let nearLow = 0
    let nearHigh = 0
    for (const it of items) {
      if (it.pct1m != null && Math.abs(it.pct1m) >= 8) movers++
      const pos = calc52wPos(it)
      if (pos != null && pos <= 20) nearLow++
      if (pos != null && pos >= 80) nearHigh++
    }
    return { movers, nearLow, nearHigh }
  }, [items])

  // Nhận diện nếu người dùng đang tìm đích danh 1 mã cổ phiếu VN (VD: HPG, VNM, DBC, BSR)
  const matchedTickerSummary = useMemo(() => {
    const clean = searchQuery.trim().toUpperCase()
    if (!/^[A-Z0-9]{2,5}$/.test(clean)) return null
    const outputItems = items.filter((it) => it.beneficiaryStocks.includes(clean))
    const inputItems = items.filter((it) => it.costPressureStocks.includes(clean))
    if (outputItems.length === 0 && inputItems.length === 0) return null
    return { ticker: clean, outputItems, inputItems }
  }, [items, searchQuery])

  const filteredItems = useMemo(() => {
    const qNorm = normalizeVi(searchQuery.trim())
    const qUpper = searchQuery.trim().toUpperCase()

    let list = items.filter((it) => {
      if (selectedCategory !== 'all' && it.category !== selectedCategory) return false

      if (signalFilter === 'movers_1m') {
        if (it.pct1m == null || Math.abs(it.pct1m) < 8) return false
      } else if (signalFilter === 'near_low52w') {
        const pos = calc52wPos(it)
        if (pos == null || pos > 20) return false
      } else if (signalFilter === 'near_high52w') {
        const pos = calc52wPos(it)
        if (pos == null || pos < 80) return false
      }

      if (!qNorm) return true
      const aliases = ALIAS_LOOKUP.get(it.id) || []
      return (
        normalizeVi(it.nameVi).includes(qNorm) ||
        normalizeVi(it.nameEn).includes(qNorm) ||
        normalizeVi(it.symbol).includes(qNorm) ||
        normalizeVi(it.exchange).includes(qNorm) ||
        normalizeVi(it.impactNote).includes(qNorm) ||
        aliases.some((al) => normalizeVi(al).includes(qNorm)) ||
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
  }, [items, selectedCategory, signalFilter, searchQuery, sortField, sortDesc])

  // Bấm lần 1: Giảm dần -> Lần 2: Tăng dần -> Lần 3: Quay về thứ tự mặc định theo nhóm ngành
  const handleSort = (field: SortField) => {
    if (sortField !== field) {
      setSortField(field)
      setSortDesc(true)
    } else if (sortDesc) {
      setSortDesc(false)
    } else {
      setSortField('default')
      setSortDesc(true)
    }
  }

  return (
    <div className="space-y-5">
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
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">Độ rộng phiên ngày gần nhất</div>
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-2xl font-black text-emerald-400">{summaryKpis.upCount} tăng</span>
              <span className="text-white/20">/</span>
              <span className="font-mono text-2xl font-black text-rose-400">{summaryKpis.downCount} giảm</span>
            </div>
            <div className="text-[11px] text-[#9EACB9]">
              {summaryKpis.dailyCount} hàng hóa ngày · {items.length - summaryKpis.dailyCount} cước biển tuần
            </div>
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
                  {summaryKpis.topGainer1m.beneficiaryStocks.length > 0
                    ? `Hưởng lợi: ${summaryKpis.topGainer1m.beneficiaryStocks.slice(0, 4).join(', ')}`
                    : `Áp lực đầu vào: ${summaryKpis.topGainer1m.costPressureStocks.slice(0, 4).join(', ') || '—'}`}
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
              <span>Chồng tương quan &amp; Hệ số r</span>
            </div>
            <p className="text-xs text-[#cbd5e1] leading-relaxed">
              Click bất kỳ hàng hóa nào để soi biểu đồ <strong>10 năm</strong>, chồng cổ phiếu VN, đo <strong>tương quan Pearson r</strong> &amp; độ trễ <strong>1–3 tháng</strong>.
            </p>
          </div>
        </div>

        {/* 4 Key Cycle Spreads Strip */}
        {cycleSpreads.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-[#151922] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="size-4 text-amber-400" />
                <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white">
                  Biên Lợi Nhuận Chu Kỳ Nổi Bật (Key Spreads)
                </h2>
              </div>
              <span className="text-[11px] text-[#8B98A5]">
                Tính trực tiếp từ giá hàng hóa đầu ra trừ đầu vào · Click để soi biểu đồ
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {cycleSpreads.map((sp) => {
                const targetItem = itemById.get(sp.targetItemId)
                return (
                  <div
                    key={sp.id}
                    onClick={() => targetItem && setActiveModalItem(targetItem)}
                    className="group rounded-xl border border-white/8 bg-[#10131a] p-3 hover:border-amber-500/40 transition-all cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#cbd5e1] group-hover:text-amber-300 transition-colors truncate">
                        {sp.title}
                      </span>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {sp.stocks.slice(0, 3).map((sym) => (
                          <StockLink
                            key={sym}
                            href={`/stock/${sym}`}
                            className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0 font-mono text-[9.5px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                          >
                            {sym}
                          </StockLink>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 font-mono">
                      <span className="text-base font-black text-white">{sp.valueText}</span>
                      {sp.delta1mText && (
                        <span
                          className={cn(
                            'text-[10.5px] font-bold',
                            sp.isImproving ? 'text-emerald-400' : 'text-rose-400'
                          )}
                        >
                          {sp.delta1mText}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#7b8794] truncate" title={sp.formulaNote}>
                      {sp.formulaNote}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Filter Bar: Search + Signal Pills + Category Pills + View Mode */}
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#151922] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Box */}
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8B98A5]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm hàng hóa (có/không dấu) hoặc mã CP (HPG, STK, DPM, BMP, VNM, DBC)..."
                className="w-full rounded-xl border border-white/10 bg-[#10131a] py-2 pl-9 pr-8 text-xs text-white placeholder-[#64748b] focus:border-amber-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8B98A5] hover:text-white cursor-pointer"
                  aria-label="Xóa tìm kiếm"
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

          {/* Quick Signal Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#8B98A5] font-semibold mr-1">
                <Filter className="size-3" />
                <span>Lọc tín hiệu:</span>
              </span>
              <button
                type="button"
                onClick={() => setSignalFilter('all')}
                className={cn(
                  'rounded-lg border px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                  signalFilter === 'all'
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-white/8 bg-transparent text-[#8B98A5] hover:text-white'
                )}
              >
                Mọi trạng thái
              </button>
              <button
                type="button"
                onClick={() => setSignalFilter(signalFilter === 'movers_1m' ? 'all' : 'movers_1m')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                  signalFilter === 'movers_1m'
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-white/8 bg-transparent text-[#9EACB9] hover:text-white'
                )}
              >
                <Zap className="size-3 text-amber-400" />
                <span>Biến động mạnh 1M ≥±8% ({signalCounts.movers})</span>
              </button>
              <button
                type="button"
                onClick={() => setSignalFilter(signalFilter === 'near_low52w' ? 'all' : 'near_low52w')}
                className={cn(
                  'rounded-lg border px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                  signalFilter === 'near_low52w'
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/8 bg-transparent text-[#9EACB9] hover:text-white'
                )}
              >
                Gần đáy 52W ≤20% ({signalCounts.nearLow})
              </button>
              <button
                type="button"
                onClick={() => setSignalFilter(signalFilter === 'near_high52w' ? 'all' : 'near_high52w')}
                className={cn(
                  'rounded-lg border px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                  signalFilter === 'near_high52w'
                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                    : 'border-white/8 bg-transparent text-[#9EACB9] hover:text-white'
                )}
              >
                Gần đỉnh 52W ≥80% ({signalCounts.nearHigh})
              </button>
            </div>

            <div className="text-[11px] text-[#8B98A5] font-mono">
              Đang hiện <strong className="text-white">{filteredItems.length}</strong> / {items.length} mặt hàng
            </div>
          </div>
        </div>

        {/* Ticker Impact Summary Banner khi tìm kiếm theo 1 mã CP VN */}
        {matchedTickerSummary && (
          <div className="rounded-2xl border border-sky-500/30 bg-sky-500/[0.06] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-sky-500 px-2 py-0.5 font-mono text-xs font-black text-black">
                  {matchedTickerSummary.ticker}
                </span>
                <span className="text-xs sm:text-sm font-bold text-white">
                  Chịu tác động trực tiếp từ {matchedTickerSummary.outputItems.length + matchedTickerSummary.inputItems.length} hàng hóa
                </span>
                <StockLink
                  href={`/stock/${matchedTickerSummary.ticker}`}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-sky-400 hover:underline"
                >
                  <span>Mở trang phân tích {matchedTickerSummary.ticker}</span>
                  <ArrowUpRight className="size-3.5" />
                </StockLink>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
                {matchedTickerSummary.outputItems.length > 0 && (
                  <span className="text-emerald-300">
                    <strong>↑ Đầu ra ({matchedTickerSummary.outputItems.length}):</strong>{' '}
                    {matchedTickerSummary.outputItems
                      .map((x) => `${x.nameVi} (${fmtPct(x.pct1m)} 1M)`)
                      .join(' · ')}
                  </span>
                )}
                {matchedTickerSummary.inputItems.length > 0 && (
                  <span className="text-amber-300">
                    <strong>↓ Đầu vào ({matchedTickerSummary.inputItems.length}):</strong>{' '}
                    {matchedTickerSummary.inputItems
                      .map((x) => `${x.nameVi} (${fmtPct(x.pct1m)} 1M)`)
                      .join(' · ')}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MAIN CONTENT: TABLE OR SECTOR CARDS */}
        {viewMode === 'table' ? (
          <div className="rounded-2xl border border-white/10 bg-[#151922] shadow-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-[#11151d] text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
                    <th className="sticky left-0 z-20 bg-[#11151d] py-3 pl-4 pr-2 min-w-[215px] shadow-[2px_0_8px_rgba(0,0,0,0.25)]">
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-white cursor-pointer',
                          sortField === 'name' && 'text-amber-400'
                        )}
                      >
                        <span>Hàng hóa</span>
                        <SortIcon active={sortField === 'name'} desc={sortDesc} />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">Giá mới nhất</th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1d')}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-white cursor-pointer',
                          sortField === 'pct1d' && 'text-amber-400'
                        )}
                      >
                        <span>1D</span>
                        <SortIcon active={sortField === 'pct1d'} desc={sortDesc} />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1w')}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-white cursor-pointer',
                          sortField === 'pct1w' && 'text-amber-400'
                        )}
                      >
                        <span>1W</span>
                        <SortIcon active={sortField === 'pct1w'} desc={sortDesc} />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1m')}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-white cursor-pointer',
                          sortField === 'pct1m' && 'text-amber-400'
                        )}
                      >
                        <span>1M</span>
                        <SortIcon active={sortField === 'pct1m'} desc={sortDesc} />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pctYtd')}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-white cursor-pointer',
                          sortField === 'pctYtd' && 'text-amber-400'
                        )}
                      >
                        <span>YTD</span>
                        <SortIcon active={sortField === 'pctYtd'} desc={sortDesc} />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('pct1y')}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-white cursor-pointer',
                          sortField === 'pct1y' && 'text-amber-400'
                        )}
                      >
                        <span>1Y</span>
                        <SortIcon active={sortField === 'pct1y'} desc={sortDesc} />
                      </button>
                    </th>
                    <th className="py-3 px-2 text-center whitespace-nowrap">Xu hướng</th>
                    <th className="py-3 px-2 whitespace-nowrap">Vùng 52 tuần</th>
                    <th className="py-3 px-2 min-w-[230px]">Cổ phiếu VN chịu tác động</th>
                    <th className="py-3 pr-4 pl-2 text-right whitespace-nowrap">Biểu đồ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-sm text-[#8B98A5]">
                        Không tìm thấy mặt hàng hoặc mã cổ phiếu phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    (isHydrated ? filteredItems : filteredItems.slice(0, 16)).map((item) => {
                      const catMeta = COMMODITY_CATEGORIES.find((c) => c.id === item.category)
                      const isWeekly = item.frequency === 'weekly' || item.sourceType === 'freight'
                      const unitTip = UNIT_EXPLAIN[item.unit]
                      const usdApprox =
                        item.unit === 'CNY/Tấn' && item.price != null
                          ? Math.round(item.price / CNY_PER_USD_REF)
                          : null

                      return (
                        <tr
                          key={item.id}
                          onClick={() => setActiveModalItem(item)}
                          className="group hover:bg-amber-500/[0.06] transition-colors cursor-pointer"
                        >
                          <td className="sticky left-0 z-10 bg-[#151922] group-hover:bg-[#1d1e24] py-3 pl-4 pr-2 transition-colors shadow-[2px_0_8px_rgba(0,0,0,0.2)]">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white group-hover:text-amber-300 transition-colors">
                                  {item.nameVi}
                                </span>
                                <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#9EACB9]">
                                  {item.symbol}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#8B98A5]">
                                <span className={cn('rounded border px-1.5 py-0 text-[9.5px] font-semibold', catMeta?.accentClass)}>
                                  {catMeta?.shortLabel}
                                </span>
                                <span>· {item.exchange}</span>
                                <span
                                  className={cn(unitTip && 'underline decoration-dotted decoration-white/30 cursor-help')}
                                  title={unitTip}
                                >
                                  · {item.unit}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-2 text-right font-mono">
                            <div className="font-extrabold text-white text-[13px]">{fmtPrice(item.price)}</div>
                            <div className="text-[10px] text-[#8B98A5]">
                              {usdApprox != null ? (
                                <span title={`Quy đổi tham chiếu theo tỷ giá ~${CNY_PER_USD_REF} CNY/USD`}>
                                  ~${usdApprox.toLocaleString('en-US')}/T ·{' '}
                                </span>
                              ) : null}
                              {item.latestDate ? item.latestDate.slice(5).split('-').reverse().join('/') : '—'}
                            </div>
                          </td>

                          <td className={cn('py-3 px-2 text-right font-mono font-bold', pctColor(item.pct1d))}>
                            {isWeekly && item.pct1d == null ? (
                              <span
                                className="inline-block rounded border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-cyan-300"
                                title="Chỉ số cước vận tải biển công bố định kỳ theo tuần — xem biến động tại cột 1W"
                              >
                                Tuần
                              </span>
                            ) : (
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
                            )}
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
                              <MiniSparkline points={item.sparkline30d} isWeekly={isWeekly} />
                            </div>
                          </td>

                          <td className="py-3 px-2">
                            <Range52WBar low={item.low52w} high={item.high52w} current={item.price} />
                          </td>

                          <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap gap-1">
                              {item.beneficiaryStocks.slice(0, 4).map((sym) => {
                                const isHighlighted = matchedTickerSummary?.ticker === sym
                                return (
                                  <StockLink
                                    key={`b-${sym}`}
                                    href={`/stock/${sym}`}
                                    className={cn(
                                      'rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors',
                                      isHighlighted
                                        ? 'border-emerald-300 bg-emerald-400 text-black'
                                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/25'
                                    )}
                                    title={`${sym}: Hưởng lợi đầu ra khi giá ${item.nameVi} tăng`}
                                  >
                                    ↑ {sym}
                                  </StockLink>
                                )
                              })}
                              {item.costPressureStocks.slice(0, 3).map((sym) => {
                                const isHighlighted = matchedTickerSummary?.ticker === sym
                                return (
                                  <StockLink
                                    key={`c-${sym}`}
                                    href={`/stock/${sym}`}
                                    className={cn(
                                      'rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors',
                                      isHighlighted
                                        ? 'border-amber-300 bg-amber-400 text-black'
                                        : 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/25'
                                    )}
                                    title={`${sym}: Chi phí đầu vào — hưởng lợi khi giá ${item.nameVi} giảm`}
                                  >
                                    ↓ {sym}
                                  </StockLink>
                                )
                              })}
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
                    {groupItems.map((item) => {
                      const isWeekly = item.frequency === 'weekly' || item.sourceType === 'freight'
                      const usdApprox =
                        item.unit === 'CNY/Tấn' && item.price != null
                          ? Math.round(item.price / CNY_PER_USD_REF)
                          : null

                      return (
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
                                {usdApprox != null ? ` (~$${usdApprox.toLocaleString('en-US')}/T)` : ''}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-mono text-base font-black text-white">{fmtPrice(item.price)}</div>
                              <div
                                className={cn(
                                  'font-mono text-xs font-bold',
                                  pctColor(isWeekly ? item.pct1w : item.pct1d)
                                )}
                              >
                                {isWeekly ? `${fmtPct(item.pct1w)} (1W)` : `${fmtPct(item.pct1d)} (1D)`}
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
                            <MiniSparkline points={item.sparkline30d} isWeekly={isWeekly} />
                          </div>

                          <p className="text-[11.5px] leading-relaxed text-[#9EACB9]">{item.impactNote}</p>

                          <div
                            className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8"
                            onClick={(e) => e.stopPropagation()}
                          >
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
                      )
                    })}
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
