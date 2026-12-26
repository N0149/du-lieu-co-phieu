'use client'

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
  GitCompareArrows,
  Plus,
  X,
  Search,
  Download,
  Share2,
  Check,
  TrendingUp,
  BarChart3,
  Radar as RadarIcon,
  AlertCircle,
  RotateCcw,
  Trophy,
  Sparkles,
  ExternalLink,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts'
import { StockLink } from '@/components/stock-link'
import { removeVietnameseAccents, type LiteStockItem } from '@/lib/stock-utils'
import { cn } from '@/lib/utils'
import type {
  ComparePeriod,
  CompareRange,
  CompareStockItem,
  StockComparePayload,
} from '@/lib/stock-compare-service'

interface StockCompareClientProps {
  initialPayload: StockComparePayload
}

const SLOT_COLORS = [
  { hex: '#10b981', badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300', dot: 'bg-emerald-400' },
  { hex: '#38bdf8', badge: 'border-sky-500/40 bg-sky-500/15 text-sky-300', dot: 'bg-sky-400' },
  { hex: '#f59e0b', badge: 'border-amber-500/40 bg-amber-500/15 text-amber-300', dot: 'bg-amber-400' },
  { hex: '#a78bfa', badge: 'border-violet-500/40 bg-violet-500/15 text-violet-300', dot: 'bg-violet-400' },
]

const PRESET_GROUPS: Array<{ label: string; symbols: string[] }> = [
  { label: 'Thép', symbols: ['HPG', 'HSG', 'NKG'] },
  { label: 'Ngân hàng', symbols: ['VCB', 'ACB', 'MBB', 'CTG'] },
  { label: 'Bán lẻ', symbols: ['MWG', 'FRT', 'DGW', 'PNJ'] },
  { label: 'Cảng biển', symbols: ['GMD', 'HAH', 'VSC', 'PHP'] },
  { label: 'Công nghệ', symbols: ['FPT', 'CMG', 'CTR', 'FOX'] },
  { label: 'Thủy sản', symbols: ['VHC', 'ANV', 'FMC', 'IDI'] },
]

const RANGE_OPTIONS: Array<{ id: CompareRange; label: string }> = [
  { id: '3m', label: '3T' },
  { id: '6m', label: '6T' },
  { id: '1y', label: '1N' },
  { id: '3y', label: '3N' },
  { id: '5y', label: '5N' },
]

type FinancialMetricKey = 'revenue' | 'netProfit' | 'roe' | 'grossMargin' | 'netMargin'

const FINANCIAL_METRICS: Array<{ key: FinancialMetricKey; label: string; unit: string; chart: 'bar' | 'line' }> = [
  { key: 'revenue', label: 'Doanh thu', unit: 'tỷ', chart: 'bar' },
  { key: 'netProfit', label: 'Lãi ròng', unit: 'tỷ', chart: 'bar' },
  { key: 'roe', label: 'ROE', unit: '%', chart: 'line' },
  { key: 'grossMargin', label: 'Biên LN gộp', unit: '%', chart: 'line' },
  { key: 'netMargin', label: 'Biên LN ròng', unit: '%', chart: 'line' },
]

function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('vi-VN', {
    minimumFractionDigits: digits > 0 ? 0 : 0,
    maximumFractionDigits: digits,
  })
}

function fmtPct(v: number | null | undefined, showSign = false): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const sign = showSign && v > 0 ? '+' : ''
  return `${sign}${v.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
}

type BetterMode = 'higher' | 'lower_positive' | 'lower_nonneg' | 'none'

interface MetricRowDef {
  id: string
  label: string
  hint?: string
  better: BetterMode
  getValue: (s: CompareStockItem) => number | null
  format: (v: number | null, s: CompareStockItem) => string
  colorBySign?: boolean
}

const METRIC_GROUPS: Array<{ title: string; rows: MetricRowDef[] }> = [
  {
    title: 'Định giá & Quy mô',
    rows: [
      {
        id: 'price',
        label: 'Thị giá (k VNĐ)',
        better: 'none',
        getValue: (s) => s.price,
        format: (v) => (v != null ? `${fmtNum(v, v < 100 ? 2 : 1)} k₫` : '—'),
      },
      {
        id: 'marketCap',
        label: 'Vốn hóa (Tỷ VNĐ)',
        better: 'higher',
        getValue: (s) => s.marketCap,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'pe',
        label: 'P/E niêm yết (lần)',
        better: 'lower_positive',
        getValue: (s) => s.pe,
        format: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : v != null && v < 0 ? 'Âm' : '—'),
      },
      {
        id: 'peAdjusted',
        label: 'P/E Thực (sau Quỹ KTPL)',
        hint: 'P/E điều chỉnh sau khi trừ phần lợi nhuận trích Quỹ Khen thưởng Phúc lợi ngoài cổ đông',
        better: 'lower_positive',
        getValue: (s) => s.peAdjusted ?? s.pe,
        format: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'ktplRate',
        label: 'Tỷ lệ trích Quỹ KTPL (%)',
        hint: 'Tỷ lệ LNST trích Quỹ KTPL & thưởng BĐH — càng thấp càng có lợi cho cổ đông thiểu số',
        better: 'lower_nonneg',
        getValue: (s) => s.ktplRate,
        format: (v) => (v != null ? fmtPct(v) : '—'),
      },
      {
        id: 'pb',
        label: 'P/B (lần)',
        better: 'lower_positive',
        getValue: (s) => s.pb,
        format: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'eps',
        label: 'EPS (VNĐ)',
        better: 'higher',
        getValue: (s) => s.eps,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'bvps',
        label: 'BVPS (VNĐ)',
        better: 'higher',
        getValue: (s) => s.bvps,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
    ],
  },
  {
    title: 'Hiệu quả Sinh lời & Biên lợi nhuận',
    rows: [
      {
        id: 'roe',
        label: 'ROE (%)',
        better: 'higher',
        getValue: (s) => s.roe,
        format: (v) => fmtPct(v),
        colorBySign: true,
      },
      {
        id: 'roa',
        label: 'ROA (%)',
        better: 'higher',
        getValue: (s) => s.roa,
        format: (v) => fmtPct(v),
        colorBySign: true,
      },
      {
        id: 'grossMargin',
        label: 'Biên lợi nhuận gộp (%)',
        better: 'higher',
        getValue: (s) => s.grossMargin,
        format: (v) => fmtPct(v),
      },
      {
        id: 'netMargin',
        label: 'Biên lợi nhuận ròng (%)',
        better: 'higher',
        getValue: (s) => s.netMargin,
        format: (v) => fmtPct(v),
        colorBySign: true,
      },
    ],
  },
  {
    title: 'Kết quả Kinh doanh & Tăng trưởng',
    rows: [
      {
        id: 'revenue',
        label: 'Doanh thu thuần (Tỷ)',
        better: 'higher',
        getValue: (s) => s.revenue,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'netProfit',
        label: 'Lợi nhuận sau thuế CĐ mẹ (Tỷ)',
        better: 'higher',
        getValue: (s) => s.netProfit,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        colorBySign: true,
      },
      {
        id: 'revenueGrowthYoY',
        label: 'Tăng trưởng Doanh thu YoY (%)',
        better: 'higher',
        getValue: (s) => s.revenueGrowthYoY,
        format: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'netProfitGrowthYoY',
        label: 'Tăng trưởng Lãi ròng YoY (%)',
        better: 'higher',
        getValue: (s) => s.netProfitGrowthYoY,
        format: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'planProfitGrowthY',
        label: 'Kế hoạch tăng trưởng LN năm (%)',
        better: 'higher',
        getValue: (s) => s.planProfitGrowthY,
        format: (v) => fmtPct(v, true),
        colorBySign: true,
      },
    ],
  },
  {
    title: 'Sức khỏe Tài chính & Bảng Cân đối',
    rows: [
      {
        id: 'assets',
        label: 'Tổng tài sản (Tỷ)',
        better: 'higher',
        getValue: (s) => s.assets,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'equity',
        label: 'Vốn chủ sở hữu (Tỷ)',
        better: 'higher',
        getValue: (s) => s.equity,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'debtToEquity',
        label: 'Nợ phải trả / VCSH (lần)',
        better: 'lower_nonneg',
        getValue: (s) => s.debtToEquity,
        format: (v) => (v != null ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'equityToAssets',
        label: 'Tỷ lệ VCSH / Tổng tài sản (%)',
        better: 'higher',
        getValue: (s) => s.equityToAssets,
        format: (v) => fmtPct(v),
      },
      {
        id: 'inventory',
        label: 'Hàng tồn kho (Tỷ)',
        better: 'none',
        getValue: (s) => s.inventory,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'receivables',
        label: 'Khoản phải thu (Tỷ)',
        better: 'none',
        getValue: (s) => s.receivables,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
    ],
  },
  {
    title: 'Cổ tức & Hiệu suất Giá',
    rows: [
      {
        id: 'div',
        label: 'Cổ tức tiền mặt (VNĐ/cp)',
        better: 'higher',
        getValue: (s) => s.div,
        format: (v) => (v != null && v > 0 ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'dy',
        label: 'Tỷ suất cổ tức hiện tại (%)',
        better: 'higher',
        getValue: (s) => s.dy,
        format: (v) => fmtPct(v),
      },
      {
        id: 'dy3yAvg',
        label: 'Tỷ suất cổ tức TB 3 năm (%)',
        better: 'higher',
        getValue: (s) => s.dy3yAvg,
        format: (v) => fmtPct(v),
      },
      {
        id: 'changeYtd',
        label: 'Biến động YTD (%)',
        better: 'higher',
        getValue: (s) => s.changeYtd,
        format: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'change1y',
        label: 'Biến động 1 năm (%)',
        better: 'higher',
        getValue: (s) => s.change1y,
        format: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'change3y',
        label: 'Biến động 3 năm (%)',
        better: 'higher',
        getValue: (s) => s.change3y,
        format: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'rsi14',
        label: 'RSI (14 phiên)',
        better: 'none',
        getValue: (s) => s.rsi14,
        format: (v) => (v != null ? fmtNum(v, 1) : '—'),
      },
      {
        id: 'volume20d',
        label: 'KLGD TB 20 phiên (cp)',
        better: 'higher',
        getValue: (s) => s.volume20d,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
    ],
  },
]

function findBestTickerForRow(stocks: CompareStockItem[], row: MetricRowDef): string | null {
  if (row.better === 'none' || stocks.length < 2) return null
  const candidates: Array<{ ticker: string; val: number }> = []
  for (const s of stocks) {
    const val = row.getValue(s)
    if (val == null || !Number.isFinite(val)) continue
    if (row.better === 'lower_positive' && val <= 0) continue
    if (row.better === 'lower_nonneg' && val < 0) continue
    candidates.push({ ticker: s.ticker, val })
  }
  if (candidates.length < 2) return null
  candidates.sort((a, b) => (row.better === 'higher' ? b.val - a.val : a.val - b.val))
  if (candidates[0].val === candidates[1].val) return null
  return candidates[0].ticker
}

export function StockCompareClient({ initialPayload }: StockCompareClientProps) {
  const [payload, setPayload] = useState<StockComparePayload>(initialPayload)
  const [symbols, setSymbols] = useState<string[]>(initialPayload.symbols)
  const [period, setPeriod] = useState<ComparePeriod>(initialPayload.period)
  const [range, setRange] = useState<CompareRange>(initialPayload.range)
  const [finMetric, setFinMetric] = useState<FinancialMetricKey>('revenue')

  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  // Search autocomplete backed by cached /api/stocks/lite
  const [allStocksLite, setAllStocksLite] = useState<LiteStockItem[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const searchBoxRef = useRef<HTMLDivElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/stocks/lite')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setAllStocksLite(data.items)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const fetchCompareData = useCallback(
    async (nextSymbols: string[], nextPeriod: ComparePeriod, nextRange: CompareRange) => {
      if (nextSymbols.length === 0) return
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setLoading(true)
      setFetchError(null)

      try {
        const params = new URLSearchParams({
          symbols: nextSymbols.join(','),
          period: nextPeriod,
          range: nextRange,
        })
        const res = await fetch(`/api/compare?${params.toString()}`, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        if (!json?.success) {
          throw new Error(json?.error || 'Không thể tải dữ liệu so sánh')
        }
        setPayload(json)
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href)
          url.searchParams.set('ma', nextSymbols.join(','))
          window.history.replaceState({}, '', url.pathname + url.search)
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        console.error('[StockCompare] Fetch error:', err)
        setFetchError('Không thể tải dữ liệu so sánh cổ phiếu. Vui lòng thử lại.')
      } finally {
        if (abortRef.current === controller) {
          setLoading(false)
        }
      }
    },
    []
  )

  const handleUpdateSymbols = useCallback(
    (nextSymbols: string[]) => {
      const cleaned = Array.from(new Set(nextSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean))).slice(0, 4)
      if (cleaned.length === 0) return
      setSymbols(cleaned)
      fetchCompareData(cleaned, period, range)
    },
    [fetchCompareData, period, range]
  )

  const handleAddSymbol = useCallback(
    (ticker: string) => {
      const sym = ticker.trim().toUpperCase()
      if (!/^[A-Z0-9]{2,6}$/.test(sym)) return
      if (symbols.includes(sym) || symbols.length >= 4) {
        setSearchInput('')
        setDropdownOpen(false)
        return
      }
      setSearchInput('')
      setDropdownOpen(false)
      handleUpdateSymbols([...symbols, sym])
    },
    [symbols, handleUpdateSymbols]
  )

  const handleRemoveSymbol = useCallback(
    (ticker: string) => {
      if (symbols.length <= 1) return
      handleUpdateSymbols(symbols.filter((s) => s !== ticker))
    },
    [symbols, handleUpdateSymbols]
  )

  const handleChangePeriod = useCallback(
    (nextPeriod: ComparePeriod) => {
      if (nextPeriod === period) return
      setPeriod(nextPeriod)
      fetchCompareData(symbols, nextPeriod, range)
    },
    [fetchCompareData, symbols, period, range]
  )

  const handleChangeRange = useCallback(
    (nextRange: CompareRange) => {
      if (nextRange === range) return
      setRange(nextRange)
      fetchCompareData(symbols, period, nextRange)
    },
    [fetchCompareData, symbols, period, range]
  )

  const suggestions = useMemo(() => {
    const q = removeVietnameseAccents(searchInput.trim().toLowerCase())
    if (!q || allStocksLite.length === 0) return []
    const exactStarts: LiteStockItem[] = []
    const others: LiteStockItem[] = []
    for (const s of allStocksLite) {
      if (symbols.includes(s.t.toUpperCase())) continue
      const tLow = s.t.toLowerCase()
      if (tLow.startsWith(q)) {
        exactStarts.push(s)
      } else {
        const hay = removeVietnameseAccents(`${s.t} ${s.n} ${s.s2 || s.s || ''}`.toLowerCase())
        if (hay.includes(q)) others.push(s)
      }
      if (exactStarts.length + others.length >= 24) break
    }
    return [...exactStarts, ...others].slice(0, 8)
  }, [searchInput, allStocksLite, symbols])

  const stocks = payload.stocks || []
  const colorMap = useMemo(() => {
    const m = new Map<string, (typeof SLOT_COLORS)[number]>()
    stocks.forEach((s, idx) => {
      m.set(s.ticker, SLOT_COLORS[idx % SLOT_COLORS.length])
    })
    return m
  }, [stocks])

  // Price chart data flattened for Recharts
  const priceChartData = useMemo(() => {
    return (payload.priceSeries || []).map((pt) => ({
      date: pt.date,
      shortDate: pt.date.slice(0, 5),
      ...pt.values,
      _raw: pt.rawPrices,
    }))
  }, [payload.priceSeries])

  // Radar chart data (5 dimensions)
  const radarChartData = useMemo(() => {
    const dims: Array<{ subject: string; key: keyof CompareStockItem['radar'] }> = [
      { subject: 'Định giá', key: 'valuation' },
      { subject: 'Sinh lời', key: 'profitability' },
      { subject: 'Tăng trưởng', key: 'growth' },
      { subject: 'Tài chính', key: 'health' },
      { subject: 'Cổ tức & Giá', key: 'dividend' },
    ]
    return dims.map((d) => {
      const row: Record<string, string | number> = { subject: d.subject }
      for (const s of stocks) {
        row[s.ticker] = s.radar[d.key]
      }
      return row
    })
  }, [stocks])

  // Multi-period financial comparison chart data
  const financialChartData = useMemo(() => {
    const labelOrder: string[] = []
    const labelSet = new Set<string>()
    const perStockByLabel = new Map<string, Map<string, number | null>>()

    for (const s of stocks) {
      const m = new Map<string, number | null>()
      for (const h of s.history || []) {
        if (!labelSet.has(h.label)) {
          labelSet.add(h.label)
          labelOrder.push(h.label)
        }
        m.set(h.label, h[finMetric])
      }
      perStockByLabel.set(s.ticker, m)
    }

    // Keep last 8 periods for crisp bars/lines
    const recentLabels = labelOrder.slice(-8)
    return recentLabels.map((label) => {
      const row: Record<string, string | number | null> = { label }
      for (const s of stocks) {
        row[s.ticker] = perStockByLabel.get(s.ticker)?.get(label) ?? null
      }
      return row
    })
  }, [stocks, finMetric])

  const activeFinMeta = FINANCIAL_METRICS.find((m) => m.key === finMetric) || FINANCIAL_METRICS[0]

  const handleCopyShareLink = useCallback(() => {
    if (typeof window === 'undefined') return
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => {
        setCopiedLink(true)
        setTimeout(() => setCopiedLink(false), 2000)
      })
      .catch(() => {})
  }, [])

  const handleExportCsv = useCallback(() => {
    if (stocks.length === 0) return
    const escapeCell = (v: unknown) => {
      const str = v == null ? '' : String(v)
      return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
    }
    const header = ['Nhom chi tieu', 'Chi tieu', ...stocks.map((s) => s.ticker)]
    const lines = [header.map(escapeCell).join(',')]

    for (const grp of METRIC_GROUPS) {
      for (const r of grp.rows) {
        const vals = stocks.map((s) => r.format(r.getValue(s), s))
        lines.push([grp.title, r.label, ...vals].map(escapeCell).join(','))
      }
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `SoSanh_${stocks.map((s) => s.ticker).join('_')}_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [stocks])

  const leaderStock = useMemo(() => {
    if (stocks.length < 2) return null
    return [...stocks].sort((a, b) => b.radar.overall - a.radar.overall)[0]
  }, [stocks])

  return (
    <div className="mx-auto max-w-[1600px] px-3 sm:px-5 py-5 space-y-5">
      {/* 1. Header + Action Buttons */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <GitCompareArrows className="size-4.5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F0F3F6]">
              So Sánh Cổ Phiếu Trực Tiếp
            </h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              2–4 mã song song · P/E Thực KTPL
            </span>
          </div>
          <p className="mt-1 text-xs text-[#8B98A5]">
            Đặt lên bàn cân định giá, P/E thực sau Quỹ KTPL, hiệu quả sinh lời, tăng trưởng BCTC nhiều kỳ và hiệu suất giá tương đối của 2 đến 4 doanh nghiệp cùng lúc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#161a23] px-3 py-2 text-xs font-semibold text-[#D5DDE5] hover:border-emerald-500/40 hover:text-emerald-300 transition-colors cursor-pointer"
          >
            {copiedLink ? <Check className="size-3.5 text-emerald-400" /> : <Share2 className="size-3.5" />}
            <span>{copiedLink ? 'Đã copy link' : 'Chia sẻ link'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={stocks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#161a23] px-3 py-2 text-xs font-semibold text-[#D5DDE5] hover:border-emerald-500/40 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="size-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Selector Panel + Presets */}
      <div className="rounded-2xl border border-white/10 bg-[#131720] p-4 space-y-3.5 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Selected ticker pills */}
          <div className="flex flex-wrap items-center gap-2">
            {symbols.map((sym, idx) => {
              const color = SLOT_COLORS[idx % SLOT_COLORS.length]
              return (
                <div
                  key={sym}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold',
                    color.badge
                  )}
                >
                  <span className={cn('size-2 rounded-full', color.dot)} />
                  <span className="font-mono tracking-wide">{sym}</span>
                  {symbols.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSymbol(sym)}
                      title={`Bỏ mã ${sym}`}
                      className="rounded-full p-0.5 hover:bg-white/15 transition-colors cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              )
            })}

            {/* Add Ticker Search Box */}
            {symbols.length < 4 && (
              <div ref={searchBoxRef} className="relative min-w-[230px] sm:min-w-[270px]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#8B98A5]" />
                  <input
                    type="text"
                    value={searchInput}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setSearchInput(e.target.value)
                      setDropdownOpen(true)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (suggestions.length > 0) {
                          handleAddSymbol(suggestions[0].t)
                        } else if (searchInput.trim()) {
                          handleAddSymbol(searchInput.trim())
                        }
                      }
                    }}
                    placeholder={`Thêm mã thứ ${symbols.length + 1} (vd: VNM, SSI, DGC)...`}
                    className="h-9 w-full rounded-xl border border-white/15 bg-[#0d1118] pl-8 pr-8 text-xs text-[#F0F3F6] placeholder:text-[#64748b] focus:border-emerald-500/60 focus:outline-none"
                  />
                  {searchInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddSymbol(suggestions[0]?.t || searchInput)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-emerald-500/20 p-1 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                      title="Thêm mã"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  )}
                </div>

                {dropdownOpen && suggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-10 z-40 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-[#161b26] p-1 shadow-2xl">
                    {suggestions.map((item) => (
                      <button
                        key={item.t}
                        type="button"
                        onClick={() => handleAddSymbol(item.t)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white/8 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-emerald-400">{item.t}</span>
                            <span className="rounded bg-white/8 px-1 py-0.2 font-mono text-[9.5px] text-[#9EACB9]">
                              {item.e}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-[#9EACB9]">{item.n}</div>
                        </div>
                        <span className="shrink-0 text-[10px] text-[#64748b]">{item.s2 || item.s}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Period Toggle */}
          <div className="flex items-center gap-2 self-start lg:self-auto">
            <span className="text-[11px] text-[#8B98A5]">Kỳ BCTC:</span>
            <div className="inline-flex rounded-xl border border-white/10 bg-[#0d1118] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleChangePeriod('annual')}
                className={cn(
                  'rounded-lg px-3 py-1 font-semibold transition-colors cursor-pointer',
                  period === 'annual' ? 'bg-emerald-500 text-black' : 'text-[#8B98A5] hover:text-white'
                )}
              >
                Theo Năm
              </button>
              <button
                type="button"
                onClick={() => handleChangePeriod('quarter')}
                className={cn(
                  'rounded-lg px-3 py-1 font-semibold transition-colors cursor-pointer',
                  period === 'quarter' ? 'bg-emerald-500 text-black' : 'text-[#8B98A5] hover:text-white'
                )}
              >
                Theo Quý
              </button>
            </div>
          </div>
        </div>

        {/* Preset comparisons */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-3 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B98A5] mr-1">
            <Sparkles className="size-3 text-amber-400" />
            Cặp ngành nổi bật:
          </span>
          {PRESET_GROUPS.map((preset) => {
            const isActive = preset.symbols.join(',') === symbols.join(',')
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleUpdateSymbols(preset.symbols)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                  isActive
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-white/[0.03] text-[#9EACB9] hover:border-white/25 hover:text-white'
                )}
              >
                <span className="font-semibold">{preset.label}:</span>{' '}
                <span className="font-mono text-[10.5px] opacity-85">{preset.symbols.join(' · ')}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-rose-400" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchCompareData(symbols, period, range)}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-semibold text-rose-100 hover:bg-rose-500/30 cursor-pointer"
          >
            <RotateCcw className="size-3" /> Thử lại
          </button>
        </div>
      )}

      {/* 3. Summary Cards Row */}
      <div
        className={cn(
          'grid grid-cols-1 sm:grid-cols-2 gap-3 transition-opacity',
          stocks.length >= 4 ? 'lg:grid-cols-4' : stocks.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2',
          loading && 'opacity-65'
        )}
      >
        {stocks.map((s) => {
          const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
          const isLeader = leaderStock?.ticker === s.ticker
          const peReal = s.peAdjusted ?? s.pe
          return (
            <div
              key={s.ticker}
              className="rounded-2xl border border-white/10 bg-[#131720] p-4 flex flex-col justify-between gap-3 relative overflow-hidden"
            >
              <div
                className="absolute inset-x-0 top-0 h-1"
                style={{ backgroundColor: color.hex }}
              />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StockLink
                      href={`/stock/${s.ticker}`}
                      ticker={s.ticker}
                      className="font-mono text-lg font-extrabold text-white hover:text-emerald-400 transition-colors inline-flex items-center gap-1"
                    >
                      <span>{s.ticker}</span>
                      <ExternalLink className="size-3 opacity-60" />
                    </StockLink>
                    <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-[#9EACB9]">
                      {s.exchange}
                    </span>
                    {isLeader && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Trophy className="size-2.5" /> Điểm cao nhất
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#9EACB9]" title={s.name}>
                    {s.name}
                  </p>
                  <p className="text-[10.5px] text-[#64748b] truncate">
                    {s.icbL2} · {s.sector}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] uppercase tracking-wider text-[#8B98A5]">Điểm tổng</div>
                  <div
                    className="font-mono text-xl font-extrabold"
                    style={{ color: color.hex }}
                  >
                    {s.radar.overall}
                    <span className="text-[11px] font-normal text-[#64748b]">/100</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#0d1118] border border-white/6 p-2.5 text-center">
                <div>
                  <div className="text-[10px] text-[#8B98A5]">Giá (k₫)</div>
                  <div className="font-mono text-xs font-bold text-white">
                    {s.price != null ? fmtNum(s.price, s.price < 100 ? 2 : 1) : '—'}
                  </div>
                  <div
                    className={cn(
                      'font-mono text-[10px]',
                      (s.change1y ?? 0) > 0
                        ? 'text-emerald-400'
                        : (s.change1y ?? 0) < 0
                          ? 'text-rose-400'
                          : 'text-[#64748b]'
                    )}
                  >
                    1Y: {fmtPct(s.change1y, true)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8B98A5]">P/E Thực</div>
                  <div className="font-mono text-xs font-bold text-white">
                    {peReal != null && peReal > 0 ? `${fmtNum(peReal, 1)}x` : '—'}
                  </div>
                  <div className="font-mono text-[10px] text-[#64748b]">
                    KTPL: {s.ktplRate != null ? `${fmtNum(s.ktplRate, 1)}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8B98A5]">ROE / Cổ tức</div>
                  <div className="font-mono text-xs font-bold text-emerald-400">
                    {fmtPct(s.roe)}
                  </div>
                  <div className="font-mono text-[10px] text-amber-300">
                    DY: {fmtPct(s.dy)}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 4. Relative Price Performance Chart (% Rebased to 0%) */}
      <div className="rounded-2xl border border-white/10 bg-[#131720] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F3F6]">
              <TrendingUp className="size-4 text-emerald-400" />
              <span>Hiệu Suất Giá Tương Đối (% quy chuẩn về 0% đầu kỳ)</span>
            </h2>
            <p className="text-[11px] text-[#8B98A5]">
              So sánh trực tiếp tỷ suất sinh lời tích lũy giữa các mã trong cùng khoảng thời gian.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-white/10 bg-[#0d1118] p-0.5 text-xs">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleChangeRange(opt.id)}
                className={cn(
                  'rounded-lg px-2.5 py-1 font-mono font-semibold transition-colors cursor-pointer',
                  range === opt.id ? 'bg-emerald-500 text-black' : 'text-[#8B98A5] hover:text-white'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[290px] w-full">
          {priceChartData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={priceChartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#8B98A5', fontSize: 11 }}
                  minTickGap={34}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                />
                <YAxis
                  tick={{ fill: '#8B98A5', fontSize: 11 }}
                  tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`}
                  width={54}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.25)" strokeDasharray="4 4" />
                <Tooltip
                  content={({ active, payload: tp }) => {
                    if (!active || !tp || tp.length === 0) return null
                    const row = tp[0]?.payload as any
                    return (
                      <div className="rounded-xl border border-white/15 bg-[#0f131b]/95 p-2.5 text-xs shadow-xl backdrop-blur">
                        <div className="mb-1.5 font-mono text-[11px] font-semibold text-[#9EACB9]">
                          Ngày {row?.date}
                        </div>
                        <div className="space-y-1">
                          {tp.map((entry: any) => {
                            const sym = String(entry.dataKey)
                            const pctVal = typeof entry.value === 'number' ? entry.value : null
                            const rawPx = row?._raw?.[sym]
                            return (
                              <div key={sym} className="flex items-center justify-between gap-4">
                                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-white">
                                  <span
                                    className="size-2 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  {sym}
                                </span>
                                <span className="font-mono text-right">
                                  <span
                                    className={cn(
                                      'font-bold',
                                      (pctVal ?? 0) > 0
                                        ? 'text-emerald-400'
                                        : (pctVal ?? 0) < 0
                                          ? 'text-rose-400'
                                          : 'text-[#cbd5e1]'
                                    )}
                                  >
                                    {pctVal != null ? `${pctVal > 0 ? '+' : ''}${pctVal.toFixed(1)}%` : '—'}
                                  </span>
                                  {rawPx != null && (
                                    <span className="ml-1.5 text-[10.5px] text-[#8B98A5]">
                                      ({fmtNum(rawPx, 1)}k)
                                    </span>
                                  )}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  }}
                />
                {stocks.map((s) => {
                  const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                  return (
                    <Line
                      key={s.ticker}
                      type="monotone"
                      dataKey={s.ticker}
                      stroke={color.hex}
                      strokeWidth={2.2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      connectNulls
                    />
                  )
                })}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-[#8B98A5]">
              Chưa có đủ dữ liệu lịch sử giá để vẽ biểu đồ so sánh.
            </div>
          )}
        </div>
      </div>

      {/* 5. Radar + Multi-period Financial Trend Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: 5-Axis Radar Chart */}
        <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#131720] p-4 flex flex-col justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F3F6]">
              <RadarIcon className="size-4 text-sky-400" />
              <span>Bản Đồ Sức Mạnh 5 Trục (Thang 0–100)</span>
            </h2>
            <p className="text-[11px] text-[#8B98A5]">
              Chấm điểm minh bạch từ P/E thực KTPL, P/B, ROE, tăng trưởng BCTC, an toàn nợ &amp; cổ tức.
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarChartData}>
                <PolarGrid stroke="rgba(255,255,255,0.12)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, 100]}
                  tick={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f131b',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                {stocks.map((s) => {
                  const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                  return (
                    <Radar
                      key={s.ticker}
                      name={s.ticker}
                      dataKey={s.ticker}
                      stroke={color.hex}
                      fill={color.hex}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  )
                })}
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-white/8 pt-2.5">
            {stocks.map((s) => {
              const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
              return (
                <span
                  key={s.ticker}
                  className={cn('inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-mono font-bold', color.badge)}
                >
                  <span className={cn('size-2 rounded-full', color.dot)} />
                  {s.ticker}: {s.radar.overall}/100
                </span>
              )
            })}
          </div>
        </div>

        {/* Right: Multi-period Financial Trend */}
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#131720] p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F3F6]">
                <BarChart3 className="size-4 text-amber-400" />
                <span>
                  Xu Hướng {activeFinMeta.label} ({period === 'annual' ? 'Theo Năm' : 'Theo Quý'})
                </span>
              </h2>
              <p className="text-[11px] text-[#8B98A5]">
                Đơn vị: {activeFinMeta.unit === 'tỷ' ? 'Tỷ VNĐ' : '%'} · Tự động đồng bộ từ kho BCTC 16 năm.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#0d1118] p-0.5 text-[11px]">
              {FINANCIAL_METRICS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setFinMetric(m.key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                    finMetric === m.key ? 'bg-amber-500 text-black' : 'text-[#8B98A5] hover:text-white'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[280px] w-full">
            {financialChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                {activeFinMeta.chart === 'bar' ? (
                  <BarChart data={financialChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" tick={{ fill: '#8B98A5', fontSize: 11 }} />
                    <YAxis
                      tick={{ fill: '#8B98A5', fontSize: 11 }}
                      tickFormatter={(v) =>
                        Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                      }
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f131b',
                        borderColor: 'rgba(255,255,255,0.15)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val: any) =>
                        val != null ? `${fmtNum(Number(val), 0)} tỷ` : '—'
                      }
                    />
                    {stocks.map((s) => {
                      const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                      return (
                        <Bar
                          key={s.ticker}
                          dataKey={s.ticker}
                          name={s.ticker}
                          fill={color.hex}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={32}
                        />
                      )
                    })}
                  </BarChart>
                ) : (
                  <LineChart data={financialChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" tick={{ fill: '#8B98A5', fontSize: 11 }} />
                    <YAxis
                      tick={{ fill: '#8B98A5', fontSize: 11 }}
                      tickFormatter={(v) => `${v}%`}
                      width={48}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f131b',
                        borderColor: 'rgba(255,255,255,0.15)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val: any) =>
                        val != null ? `${fmtNum(Number(val), 1)}%` : '—'
                      }
                    />
                    {stocks.map((s) => {
                      const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                      return (
                        <Line
                          key={s.ticker}
                          type="monotone"
                          dataKey={s.ticker}
                          name={s.ticker}
                          stroke={color.hex}
                          strokeWidth={2.2}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                      )
                    })}
                  </LineChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#8B98A5]">
                Chưa có đủ dữ liệu BCTC nhiều kỳ cho các mã đang chọn.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 6. Comprehensive Side-by-Side Comparison Table */}
      <div className="rounded-2xl border border-white/10 bg-[#131720] overflow-hidden shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#10141d] px-4 py-3">
          <div>
            <h2 className="text-sm font-bold text-[#F0F3F6]">
              Bảng Đối Chiếu Chi Tiết 28 Chỉ Tiêu Tài Chính &amp; Định Giá
            </h2>
            <p className="text-[11px] text-[#8B98A5]">
              Ô viền xanh lá đánh dấu doanh nghiệp dẫn đầu từng tiêu chí trong nhóm đang so sánh.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#64748b]">
            Kỳ BCTC: {period === 'annual' ? 'Năm gần nhất' : 'Quý gần nhất'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-[#0d1118] text-[11px] uppercase tracking-wider text-[#8B98A5]">
                <th className="sticky left-0 z-10 bg-[#0d1118] py-3 pl-4 pr-3 min-w-[230px]">
                  Chỉ tiêu
                </th>
                {stocks.map((s) => {
                  const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                  return (
                    <th key={s.ticker} className="py-3 px-4 text-right min-w-[140px]">
                      <div className="inline-flex items-center justify-end gap-1.5 font-mono text-sm font-bold text-white">
                        <span className={cn('size-2 rounded-full', color.dot)} />
                        <StockLink href={`/stock/${s.ticker}`} ticker={s.ticker} className="hover:text-emerald-400">
                          {s.ticker}
                        </StockLink>
                      </div>
                      <div className="text-[10px] font-normal normal-case text-[#64748b]">
                        {s.periodLabel}
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {METRIC_GROUPS.map((group) => (
                <React.Fragment key={group.title}>
                  <tr className="bg-white/[0.03]">
                    <td
                      colSpan={stocks.length + 1}
                      className="py-2 pl-4 pr-3 text-[11px] font-bold uppercase tracking-wider text-emerald-400/90"
                    >
                      {group.title}
                    </td>
                  </tr>
                  {group.rows.map((row) => {
                    const bestTicker = findBestTickerForRow(stocks, row)
                    return (
                      <tr key={row.id} className="hover:bg-white/[0.025] transition-colors">
                        <td
                          className="sticky left-0 z-10 bg-[#131720] py-2.5 pl-4 pr-3 font-medium text-[#cbd5e1]"
                          title={row.hint}
                        >
                          <span>{row.label}</span>
                        </td>
                        {stocks.map((s) => {
                          const rawVal = row.getValue(s)
                          const isBest = bestTicker === s.ticker
                          const text = row.format(rawVal, s)
                          return (
                            <td key={s.ticker} className="py-2.5 px-4 text-right font-mono tabular-nums">
                              <span
                                className={cn(
                                  'inline-block rounded-md px-2 py-0.5',
                                  isBest
                                    ? 'border border-emerald-500/35 bg-emerald-500/12 font-bold text-emerald-300'
                                    : row.colorBySign && rawVal != null
                                      ? rawVal > 0
                                        ? 'text-emerald-400/90'
                                        : rawVal < 0
                                          ? 'text-rose-400'
                                          : 'text-[#cbd5e1]'
                                      : 'text-[#e2e8f0]'
                                )}
                              >
                                {text}
                              </span>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
