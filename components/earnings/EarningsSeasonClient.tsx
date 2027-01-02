'use client'

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import {
  Search,
  Download,
  RefreshCw,
  RotateCcw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileText,
  FileCheck2,
  Radio,
  Trophy,
  TrendingUp,
  Flame,
  Star,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  ExternalLink,
  CalendarClock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  Scale,
  BarChart3,
  Check,
} from 'lucide-react'
import { StockLink } from '@/components/stock-link'
import { useAuth } from '@/lib/use-auth'
import { addGuestTicker, getGuestWatchlist, removeGuestTicker } from '@/lib/guest-watchlist'
import {
  addTickerToWatchlist,
  getUserWatchlist,
  removeTickerFromWatchlist,
} from '@/lib/watchlist-service'
import { cn } from '@/lib/utils'
import type {
  EarningsSeasonPayload,
  EarningsSectorStat,
  EarningsStockRow,
  ProfitTrendTag,
} from '@/lib/earnings-season-service'

interface EarningsSeasonClientProps {
  initialData: EarningsSeasonPayload
  initialIsPartial?: boolean
}

type SortKey =
  | 'reportDate'
  | 'ticker'
  | 'icbL4'
  | 'smg'
  | 'marketCap'
  | 'price'
  | 'avgVol20dK'
  | 'pe'
  | 'revQ'
  | 'revYoY'
  | 'revYtd'
  | 'revYtdYoY'
  | 'revPlanPct'
  | 'npQ'
  | 'npYoY'
  | 'npYtd'
  | 'npYtdYoY'
  | 'npPlanPct'
  | 'npQoQ'
  | 'grossMarginQ'
  | 'cfoToNpTtm'
  | 'score360'

type QuickFilter =
  | 'all'
  | 'watchlist'
  | 'strong_growth'
  | 'beat_plan'
  | 'turnaround'
  | 'high_smg'
  | 'large_cap'
  | 'vn30'
  | 'has_doc'

function normalizeSearchText(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatShortDate(raw: string | null): string {
  if (!raw) return '—'
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return raw.slice(0, 10)
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`
}

function formatDateTimeShort(raw: string | null | undefined): string | null {
  if (!raw) return null
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/)
  if (!m) return null
  const datePart = `${m[3]}/${m[2]}/${m[1].slice(2)}`
  return m[4] && m[5] ? `${datePart} ${m[4]}:${m[5]}` : datePart
}

const VALID_QUICK_FILTERS = new Set<QuickFilter>([
  'all',
  'watchlist',
  'strong_growth',
  'beat_plan',
  'turnaround',
  'high_smg',
  'large_cap',
  'vn30',
  'has_doc',
])
const VALID_EXCHANGES = new Set(['ALL', 'HOSE', 'HNX', 'UPCOM'])

function formatNum(val: number | null | undefined, digits = 1): string {
  if (val == null || !Number.isFinite(val)) return '—'
  return val.toLocaleString('vi-VN', {
    minimumFractionDigits: digits === 0 ? 0 : 0,
    maximumFractionDigits: digits,
  })
}

function formatBillionCompact(val: number): string {
  const abs = Math.abs(val)
  if (abs >= 1000) {
    return `${(val / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} nghìn tỷ`
  }
  return `${val.toLocaleString('vi-VN', { maximumFractionDigits: 0 })} tỷ`
}

function formatPct(val: number | null | undefined, showPlus = false): string {
  if (val == null || !Number.isFinite(val)) return '—'
  const sign = showPlus && val > 0 ? '+' : ''
  return `${sign}${val.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
}

function formatCompactPct(val: number | null | undefined, showPlus = false): { text: string; full: string } {
  if (val == null || !Number.isFinite(val)) return { text: '—', full: '' }
  const full = formatPct(val, showPlus)
  if (val >= 1000) return { text: '>999%', full }
  if (val <= -1000) return { text: '<-999%', full }
  return { text: full, full }
}

function getExchangeDotClass(exchange: string): string {
  if (exchange === 'HOSE') return 'bg-rose-500'
  if (exchange === 'HNX') return 'bg-sky-500 dark:bg-sky-400'
  return 'bg-purple-500 dark:bg-purple-400'
}

function getSmgRingClass(smg: number | null): string {
  if (smg == null) return 'border-slate-300 dark:border-white/15 text-muted-foreground'
  if (smg >= 80) return 'border-emerald-500/70 dark:border-emerald-400 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
  if (smg >= 55) return 'border-sky-500/70 dark:border-sky-400/80 text-sky-700 dark:text-sky-300 bg-sky-500/10'
  if (smg >= 35) return 'border-amber-500/70 dark:border-amber-400/80 text-amber-700 dark:text-amber-300 bg-amber-500/10'
  return 'border-rose-500/70 dark:border-rose-400/80 text-rose-700 dark:text-rose-300 bg-rose-500/10'
}

function renderProfitYoYCell(pct: number | null, trend: ProfitTrendTag, showPlus = false) {
  if (trend === 'turnaround') {
    return (
      <span className="inline-flex items-center rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
        Lỗ → Lãi
      </span>
    )
  }
  if (trend === 'to_loss') {
    return (
      <span className="inline-flex items-center rounded bg-rose-500/15 border border-rose-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap">
        Lãi → Lỗ
      </span>
    )
  }
  if (trend === 'narrow_loss') {
    return (
      <span className="inline-flex items-center rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap">
        Giảm lỗ
      </span>
    )
  }
  if (trend === 'widen_loss') {
    return (
      <span className="inline-flex items-center rounded bg-rose-500/12 border border-rose-500/30 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
        Tăng lỗ
      </span>
    )
  }
  if (pct == null) return <span className="text-muted-foreground/60">—</span>
  const color =
    pct > 0
      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
      : pct < 0
        ? 'text-rose-600 dark:text-rose-400 font-medium'
        : 'text-muted-foreground'
  const { text, full } = formatCompactPct(pct, showPlus)
  return (
    <span className={color} title={text !== full ? `Chính xác: ${full}` : undefined}>
      {text}
    </span>
  )
}

function renderPlanPctCell(
  pct: number | null,
  basis?: 'lnst' | 'lntt' | null,
  actualYtd?: number | null,
  planVal?: number | null
) {
  if (pct == null) return <span className="text-muted-foreground/60">—</span>
  const basisLabel = basis === 'lntt' ? 'KH LNTT' : basis === 'lnst' ? 'KH LNST' : 'KH năm'
  const detailSuffix =
    actualYtd != null && planVal != null
      ? ` (Thực hiện ${formatNum(actualYtd, 1)} / ${basisLabel} ${formatNum(planVal, 1)} tỷ)`
      : ` (${basisLabel})`

  if (pct < 0) {
    return (
      <span
        title={`Chưa đạt kế hoạch do lỗ lũy kế${detailSuffix}`}
        className="text-[10px] font-medium text-rose-600 dark:text-rose-400/85"
      >
        Lỗ
      </span>
    )
  }

  const isBeat = pct >= 100
  const isNear = pct >= 75 && pct < 100
  const { text, full } = formatCompactPct(pct, false)
  return (
    <span
      title={`${full}${detailSuffix}`}
      className={cn(
        'inline-flex items-center gap-0.5 tabular-nums',
        isBeat
          ? 'text-emerald-700 dark:text-emerald-300 font-bold'
          : isNear
            ? 'text-sky-700 dark:text-sky-300 font-medium'
            : 'text-muted-foreground'
      )}
    >
      {isBeat && <Trophy className="size-3 text-amber-500 dark:text-amber-400 shrink-0" />}
      {text}
    </span>
  )
}

function formatTrendCsv(pct: number | null, trend?: ProfitTrendTag): string | number {
  if (trend === 'turnaround') return 'Lo -> Lai'
  if (trend === 'to_loss') return 'Lai -> Lo'
  if (trend === 'narrow_loss') return 'Giam lo'
  if (trend === 'widen_loss') return 'Tang lo'
  return pct ?? ''
}

export function EarningsSeasonClient({
  initialData,
  initialIsPartial = false,
}: EarningsSeasonClientProps) {
  const { user } = useAuth()
  const [data, setData] = useState<EarningsSeasonPayload>(initialData)
  const [selectedPeriod, setSelectedPeriod] = useState<string>(initialData.period.id)
  const [loadingPeriodId, setLoadingPeriodId] = useState<string | null>(null)
  const [isLoadingPeriod, setIsLoadingPeriod] = useState(false)
  const [isHydratingFull, setIsHydratingFull] = useState(initialIsPartial)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const requestSeqRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)
  const isPartialRef = useRef(initialIsPartial)
  const urlInitializedRef = useRef(false)
  const [showRadarFeed, setShowRadarFeed] = useState(
    initialData.period.id === '2026-Q4' || initialData.q4RadarStatus.radarOnlyCount > 0
  )
  const [showAllRadarFeed, setShowAllRadarFeed] = useState(false)

  // Sector Earnings Map controls
  const [showSectorStrip, setShowSectorStrip] = useState(true)
  const [sectorSortMode, setSectorSortMode] = useState<'growth' | 'profit'>('growth')
  const [showAllSectors, setShowAllSectors] = useState(false)

  // Quick Compare Selection (2..4 mã -> /so-sanh)
  const [compareTickers, setCompareTickers] = useState<string[]>([])

  // Filters & controls
  const [searchQuery, setSearchQuery] = useState('')
  const [exchangeFilter, setExchangeFilter] = useState<string>('ALL')
  const [sectorFilter, setSectorFilter] = useState<string>('ALL')
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all')
  const [onlyLiquid, setOnlyLiquid] = useState(false)
  const [showExtraCols, setShowExtraCols] = useState(false)

  // Sort & Pagination
  const [sortKey, setSortKey] = useState<SortKey>('reportDate')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(100)

  // Watchlist
  const [watchlistSet, setWatchlistSet] = useState<Set<string>>(new Set())

  useEffect(() => {
    let cancelled = false
    async function loadWl() {
      try {
        if (user?.id) {
          const wl = await getUserWatchlist()
          if (!cancelled && wl?.items) {
            setWatchlistSet(new Set(wl.items.map((item) => item.ticker.toUpperCase())))
          }
        } else {
          const gwl = getGuestWatchlist()
          if (!cancelled) setWatchlistSet(new Set(gwl.map((s) => s.toUpperCase())))
        }
      } catch {}
    }
    loadWl()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  // Đọc bộ lọc từ URL query params khi mở link chia sẻ / F5 (chỉ chạy client sau mount để tránh hydration mismatch)
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search)
      const periodParam = sp.get('period')?.trim()
      const qParam = sp.get('q')
      const exParam = sp.get('exchange')?.toUpperCase()
      const secParam = sp.get('sector')
      const filterParam = sp.get('filter') as QuickFilter | null
      const liqParam = sp.get('liquid')
      if (periodParam && periodParam !== initialData.period.id) {
        setSelectedPeriod(periodParam)
      }
      if (qParam) setSearchQuery(qParam)
      if (exParam && VALID_EXCHANGES.has(exParam)) setExchangeFilter(exParam)
      if (secParam && secParam !== 'ALL') setSectorFilter(secParam)
      if (filterParam && VALID_QUICK_FILTERS.has(filterParam)) setQuickFilter(filterParam)
      if (liqParam === '1') setOnlyLiquid(true)
    } catch {}
    urlInitializedRef.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Đồng bộ bộ lọc & kỳ lên URL (không tạo history entry thừa) để F5 hoặc chia sẻ link giữ nguyên góc nhìn
  useEffect(() => {
    if (!urlInitializedRef.current) return
    try {
      const nextUrl = new URL(window.location.href)
      nextUrl.searchParams.set('period', selectedPeriod)
      if (searchQuery.trim()) nextUrl.searchParams.set('q', searchQuery.trim())
      else nextUrl.searchParams.delete('q')
      if (exchangeFilter !== 'ALL') nextUrl.searchParams.set('exchange', exchangeFilter)
      else nextUrl.searchParams.delete('exchange')
      if (sectorFilter !== 'ALL') nextUrl.searchParams.set('sector', sectorFilter)
      else nextUrl.searchParams.delete('sector')
      if (quickFilter !== 'all') nextUrl.searchParams.set('filter', quickFilter)
      else nextUrl.searchParams.delete('filter')
      if (onlyLiquid) nextUrl.searchParams.set('liquid', '1')
      else nextUrl.searchParams.delete('liquid')
      window.history.replaceState(null, '', nextUrl.toString())
    } catch {}
  }, [selectedPeriod, searchQuery, exchangeFilter, sectorFilter, quickFilter, onlyLiquid])

  const fetchPeriod = useCallback(
    async (periodId: string, opts?: { forceRefresh?: boolean; silent?: boolean }) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      const controller = new AbortController()
      abortControllerRef.current = controller

      const seq = ++requestSeqRef.current
      if (opts?.forceRefresh) setIsRefreshing(true)
      else if (!opts?.silent) {
        setLoadingPeriodId(periodId)
        setIsLoadingPeriod(true)
      }
      if (!opts?.silent) setFetchError(null)

      try {
        const url = `/api/ket-qua-kinh-doanh?period=${encodeURIComponent(periodId)}${opts?.forceRefresh ? '&refresh=1' : ''}`
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        if (seq !== requestSeqRef.current) return
        if (json?.success) {
          setData(json)
          setSelectedPeriod(json.period.id)
          isPartialRef.current = false
          setIsHydratingFull(false)
          setFetchError(null)
          if (!opts?.silent) {
            setPage(1)
          }
        } else if (!opts?.silent || isPartialRef.current) {
          setFetchError('Không thể tải đầy đủ dữ liệu kết quả kinh doanh. Vui lòng bấm Thử lại.')
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return
        console.error('[EarningsSeason] Fetch error:', err)
        if (seq === requestSeqRef.current && (!opts?.silent || isPartialRef.current)) {
          setFetchError(
            isPartialRef.current
              ? 'Không thể nạp trọn bộ danh sách toàn thị trường (đang tạm hiển thị 100 mã đầu). Bấm Thử lại để tải đủ.'
              : 'Mất kết nối khi tải dữ liệu kết quả kinh doanh. Vui lòng thử lại.'
          )
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoadingPeriod(false)
          setLoadingPeriodId(null)
          setIsRefreshing(false)
          setIsHydratingFull(false)
        }
      }
    },
    []
  )

  // Tự động hydrate đầy đủ toàn bộ mã + live alerts (hoặc đúng kỳ ?period= trên URL) ở background ngay sau khi mount
  useEffect(() => {
    let requestedPeriod: string | null = null
    try {
      requestedPeriod = new URLSearchParams(window.location.search).get('period')?.trim() || null
    } catch {}
    const targetPeriod = requestedPeriod || initialData.period.id
    const isDifferentPeriod = Boolean(requestedPeriod && requestedPeriod !== initialData.period.id)
    const timer = setTimeout(() => {
      fetchPeriod(targetPeriod, { silent: !isDifferentPeriod })
    }, isDifferentPeriod ? 0 : initialIsPartial ? 50 : 600)
    return () => {
      clearTimeout(timer)
      abortControllerRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleCompareTicker = useCallback((ticker: string) => {
    const sym = ticker.toUpperCase()
    setCompareTickers((prev) => {
      if (prev.includes(sym)) return prev.filter((t) => t !== sym)
      if (prev.length >= 4) return prev
      return [...prev, sym]
    })
  }, [])

  const toggleWatchlist = useCallback(
    async (ticker: string) => {
      const sym = ticker.toUpperCase()
      let wasWatched = false
      setWatchlistSet((prev) => {
        wasWatched = prev.has(sym)
        const next = new Set(prev)
        if (wasWatched) next.delete(sym)
        else next.add(sym)
        return next
      })
      try {
        if (user?.id) {
          if (wasWatched) await removeTickerFromWatchlist(sym)
          else await addTickerToWatchlist(sym)
        } else {
          if (wasWatched) removeGuestTicker(sym)
          else addGuestTicker(sym)
        }
      } catch (err) {
        console.error('[EarningsSeason] Watchlist toggle failed:', err)
        // Rollback nếu lưu Watchlist thất bại
        setWatchlistSet((prev) => {
          const next = new Set(prev)
          if (wasWatched) next.add(sym)
          else next.delete(sym)
          return next
        })
      }
    },
    [user?.id]
  )

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))
      } else {
        setSortKey(key)
        setSortDir(key === 'ticker' || key === 'icbL4' ? 'asc' : 'desc')
      }
      setPage(1)
    },
    [sortKey]
  )

  const resetFilters = useCallback(() => {
    setSearchQuery('')
    setExchangeFilter('ALL')
    setSectorFilter('ALL')
    setQuickFilter('all')
    setOnlyLiquid(false)
    setSortKey('reportDate')
    setSortDir('desc')
    setPage(1)
  }, [])

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    exchangeFilter !== 'ALL' ||
    sectorFilter !== 'ALL' ||
    quickFilter !== 'all' ||
    onlyLiquid

  const reportedTickerSet = useMemo(
    () => new Set(data.rows.map((r) => r.ticker.toUpperCase())),
    [data.rows]
  )

  const watchlistMatchCount = useMemo(() => {
    if (watchlistSet.size === 0) return 0
    let c = 0
    for (const sym of watchlistSet) {
      if (reportedTickerSet.has(sym)) c++
    }
    return c
  }, [reportedTickerSet, watchlistSet])

  const unreportedWatchlistTickers = useMemo(() => {
    if (watchlistSet.size === 0) return [] as string[]
    return Array.from(watchlistSet)
      .filter((sym) => !reportedTickerSet.has(sym))
      .sort()
  }, [reportedTickerSet, watchlistSet])

  const vn30ReportedCount = useMemo(
    () => data.rows.filter((r) => r.isVN30).length,
    [data.rows]
  )

  const loadingPeriodLabel = useMemo(() => {
    if (!loadingPeriodId) return data.period.shortLabel
    const found = data.availablePeriods.find((p) => p.id === loadingPeriodId)
    return found ? found.shortLabel : loadingPeriodId
  }, [loadingPeriodId, data.availablePeriods, data.period.shortLabel])

  const latestDiscLabel = useMemo(
    () => formatDateTimeShort(data.disclosuresUpdatedAt),
    [data.disclosuresUpdatedAt]
  )
  const latestFsLabel = useMemo(
    () => formatDateTimeShort(data.fsUpdatedAt),
    [data.fsUpdatedAt]
  )

  const sortedSectors = useMemo<EarningsSectorStat[]>(() => {
    const list = data.sectorBreakdown || []
    if (sectorSortMode === 'profit') {
      return [...list].sort((a, b) => b.totalNpCur - a.totalNpCur)
    }
    return list
  }, [data.sectorBreakdown, sectorSortMode])

  const filteredAndSortedRows = useMemo(() => {
    const q = normalizeSearchText(searchQuery)
    const list = data.rows.filter((row) => {
      if (exchangeFilter !== 'ALL' && row.exchange !== exchangeFilter) return false
      if (sectorFilter !== 'ALL' && row.icbL2 !== sectorFilter) return false
      if (onlyLiquid && (row.avgVol20dK == null || row.avgVol20dK < 50)) return false

      if (quickFilter === 'watchlist' && !watchlistSet.has(row.ticker)) return false
      if (
        quickFilter === 'strong_growth' &&
        !(row.revYoY != null && row.revYoY >= 15 && row.npYoY != null && row.npYoY >= 25)
      ) {
        return false
      }
      if (quickFilter === 'beat_plan' && !(row.npPlanPct != null && row.npPlanPct >= 100)) return false
      if (quickFilter === 'turnaround' && row.npTrend !== 'turnaround') return false
      if (quickFilter === 'high_smg' && !(row.smg != null && row.smg >= 80)) return false
      if (quickFilter === 'large_cap' && !(row.marketCap != null && row.marketCap >= 1000)) return false
      if (quickFilter === 'vn30' && !row.isVN30) return false
      if (quickFilter === 'has_doc' && !(row.bctcDocUrl || row.explanationUrl || row.status === 'radar_only')) {
        return false
      }

      if (q) {
        const match =
          row.ticker.toLowerCase().includes(q) ||
          normalizeSearchText(row.companyName).includes(q) ||
          row.exchange.toLowerCase().includes(q) ||
          normalizeSearchText(row.icbL4).includes(q) ||
          normalizeSearchText(row.icbL2).includes(q)
        if (!match) return false
      }

      return true
    })

    const dirMul = sortDir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      if (sortKey === 'reportDate') {
        const aReal = a.reportDateSource === 'disclosure' || a.reportDateSource === 'alert' ? 1 : 0
        const bReal = b.reportDateSource === 'disclosure' || b.reportDateSource === 'alert' ? 1 : 0
        if (sortDir === 'desc' && aReal !== bReal) return bReal - aReal
        const dA = a.reportDate || ''
        const dB = b.reportDate || ''
        if (dA !== dB) return dA.localeCompare(dB) * dirMul
        return (b.marketCap ?? -1) - (a.marketCap ?? -1)
      }
      if (sortKey === 'ticker') return a.ticker.localeCompare(b.ticker) * dirMul
      if (sortKey === 'icbL4') return a.icbL4.localeCompare(b.icbL4, 'vi') * dirMul

      // Cho cột npYoY / npYtdYoY / npQoQ: đẩy Turnaround lên top khi sort giảm dần
      if (sortKey === 'npYoY' || sortKey === 'npYtdYoY' || sortKey === 'npQoQ') {
        const trendA =
          sortKey === 'npYoY' ? a.npTrend : sortKey === 'npYtdYoY' ? a.npYtdTrend : a.npQoQTrend
        const trendB =
          sortKey === 'npYoY' ? b.npTrend : sortKey === 'npYtdYoY' ? b.npYtdTrend : b.npQoQTrend
        const vA = sortKey === 'npYoY' ? a.npYoY : sortKey === 'npYtdYoY' ? a.npYtdYoY : a.npQoQ
        const vB = sortKey === 'npYoY' ? b.npYoY : sortKey === 'npYtdYoY' ? b.npYtdYoY : b.npQoQ
        const scoreA = vA ?? (trendA === 'turnaround' ? 999999 : trendA === 'to_loss' ? -999999 : null)
        const scoreB = vB ?? (trendB === 'turnaround' ? 999999 : trendB === 'to_loss' ? -999999 : null)
        if (scoreA == null && scoreB == null) return 0
        if (scoreA == null) return 1
        if (scoreB == null) return -1
        return (scoreA - scoreB) * dirMul
      }

      const valA = a[sortKey]
      const valB = b[sortKey]
      if (valA == null && valB == null) return 0
      if (valA == null) return 1
      if (valB == null) return -1
      return (Number(valA) - Number(valB)) * dirMul
    })
  }, [data.rows, searchQuery, exchangeFilter, sectorFilter, onlyLiquid, quickFilter, watchlistSet, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredAndSortedRows.slice(start, start + pageSize)
  }, [filteredAndSortedRows, safePage, pageSize])

  const handleExportCsv = useCallback(() => {
    const isFY = data.period.isFullYear
    const ytdLabel = isFY ? 'Ca nam' : 'Luy ke YTD'
    const headers = [
      'Ngay',
      'Ma CK',
      'San',
      'Ten doanh nghiep',
      'Nganh ICB cap 2',
      'Nganh cap 4',
      'SMG',
      'Von hoa (Ty VND)',
      'Gia (VND)',
      'KLGD TB 20p (Nghin cp)',
      'PE (Lan)',
      'Doanh thu quy (Ty)',
      'DT YoY (%)',
      `Doanh thu ${ytdLabel} (Ty)`,
      `DT ${ytdLabel} YoY (%)`,
      'DT % Ke hoach',
      'Lai rong quy (Ty)',
      'LN YoY (%)',
      'LN QoQ (%)',
      `Lai rong ${ytdLabel} (Ty)`,
      `LN ${ytdLabel} YoY (%)`,
      'LN % Ke hoach',
      'Bien LN gop (%)',
      'CFO/LNST TTM',
      'Diem AI 360',
      'Link BCTC',
    ]

    const escapeCsv = (v: unknown) => {
      const str = v == null ? '' : String(v)
      if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`
      return str
    }

    const lines = [headers.join(',')]
    for (const r of filteredAndSortedRows) {
      lines.push(
        [
          formatShortDate(r.reportDate),
          r.ticker,
          r.exchange,
          r.companyName,
          r.icbL2,
          r.icbL4,
          r.smg ?? '',
          r.marketCap ?? '',
          r.price ?? '',
          r.avgVol20dK ?? '',
          r.pe ?? '',
          r.revQ ?? '',
          r.revYoY ?? '',
          r.revYtd ?? '',
          r.revYtdYoY ?? '',
          r.revPlanPct ?? '',
          r.npQ ?? '',
          formatTrendCsv(r.npYoY, r.npTrend),
          formatTrendCsv(r.npQoQ, r.npQoQTrend),
          r.npYtd ?? '',
          formatTrendCsv(r.npYtdYoY, r.npYtdTrend),
          r.npPlanPct != null ? (r.npPlanPct < 0 ? 'Lo' : r.npPlanPct) : '',
          r.grossMarginQ ?? '',
          r.cfoToNpTtm ?? '',
          r.score360 ?? '',
          r.bctcDocUrl ?? '',
        ]
          .map(escapeCsv)
          .join(',')
      )
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `KQKD_${data.period.id}_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [data.period, filteredAndSortedRows])

  const SortHeader = ({
    label,
    colKey,
    align = 'right',
    className,
    title,
  }: {
    label: React.ReactNode
    colKey: SortKey
    align?: 'left' | 'center' | 'right'
    className?: string
    title?: string
  }) => {
    const active = sortKey === colKey
    return (
      <th
        title={title}
        onClick={() => handleSort(colKey)}
        className={cn(
          'px-1.5 py-2 text-[11px] leading-tight font-semibold select-none cursor-pointer transition-colors hover:brightness-125 align-bottom',
          align === 'right' && 'text-right',
          align === 'center' && 'text-center',
          align === 'left' && 'text-left',
          className
        )}
      >
        <span
          className={cn(
            'inline-flex items-center gap-0.5',
            align === 'right' && 'justify-end',
            align === 'center' && 'justify-center'
          )}
        >
          <span>{label}</span>
          {active ? (
            sortDir === 'desc' ? (
              <ArrowDown className="size-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <ArrowUp className="size-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )
          ) : (
            <ArrowUpDown className="size-2.5 opacity-30 shrink-0" />
          )}
        </span>
      </th>
    )
  }

  const isFullYear = data.period.isFullYear
  const ytdColLabel = isFullYear ? (
    <>
      Cả năm
      <br />
      {data.period.year} (Tỷ)
    </>
  ) : (
    <>
      Lũy kế
      <br />
      YTD (Tỷ)
    </>
  )

  const visibleSectors = showAllSectors ? sortedSectors : sortedSectors.slice(0, 8)
  const maxAbsSectorGrowth = useMemo(() => {
    let m = 25
    for (const s of sortedSectors) {
      if (s.npYoY != null && Number.isFinite(s.npYoY)) {
        m = Math.max(m, Math.min(200, Math.abs(s.npYoY)))
      }
    }
    return m
  }, [sortedSectors])

  return (
    <div className="w-full px-3 sm:px-4 py-3.5 space-y-3 pb-20">
      {/* Top Header + Period Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F0F3F6]">
              Cập nhật kết quả kinh doanh {data.period.label}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
              Radar BCTC Live
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8B98A5]">
            Theo dõi realtime doanh thu, lãi ròng, tiến độ kế hoạch năm, sức mạnh giá (SMG) &amp; văn bản BCTC gốc toàn thị trường.
          </p>
          {(latestDiscLabel || latestFsLabel) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-[#7E8C9A] tabular-nums">
              {latestDiscLabel && (
                <span>
                  CBTT mới nhất:{' '}
                  <strong className="font-semibold text-slate-700 dark:text-[#C5CFD9]">{latestDiscLabel}</strong>
                </span>
              )}
              {latestFsLabel && (
                <span>
                  BCTC chuẩn hóa:{' '}
                  <strong className="font-semibold text-slate-700 dark:text-[#C5CFD9]">{latestFsLabel}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Period Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161a23] p-1 shadow-xs dark:shadow-none">
            {data.availablePeriods.map((p) => {
              const active = selectedPeriod === p.id
              const isQ4 = p.id === '2026-Q4'
              const q4Total = data.q4RadarStatus.reportedCount + data.q4RadarStatus.radarOnlyCount
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={isLoadingPeriod}
                  onClick={() => fetchPeriod(p.id)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    active
                      ? isQ4
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                        : 'bg-slate-900 text-white dark:bg-white/12 dark:text-[#F0F3F6]'
                      : 'text-slate-600 dark:text-[#8B98A5] hover:text-slate-900 dark:hover:text-[#F0F3F6] hover:bg-slate-100 dark:hover:bg-white/5'
                  )}
                >
                  {isQ4 && (
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        active ? 'bg-white animate-pulse' : 'bg-emerald-500 dark:bg-emerald-400 animate-pulse'
                      )}
                    />
                  )}
                  <span>{p.shortLabel}</span>
                  {isQ4 && (
                    <span
                      className={cn(
                        'rounded px-1 py-0.2 text-[10px] font-bold',
                        active
                          ? 'bg-black/20 text-white'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      )}
                    >
                      {q4Total > 0 ? `${q4Total}` : 'Mùa mới'}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => fetchPeriod(selectedPeriod, { forceRefresh: true })}
            disabled={isRefreshing || isLoadingPeriod}
            title="Quét lại Radar BCTC mới nhất"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161a23] px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#D5DDE5] hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50 shadow-xs dark:shadow-none"
          >
            <RefreshCw className={cn('size-3.5', (isRefreshing || isLoadingPeriod) && 'animate-spin')} />
            <span className="hidden sm:inline">Cập nhật</span>
          </button>
        </div>
      </div>

      {fetchError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchPeriod(selectedPeriod, { forceRefresh: true })}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 dark:bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:text-rose-100 hover:bg-rose-500/25 transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3" />
            Thử lại
          </button>
        </div>
      )}

      {/* Radar Q4/2026 Live Strip */}
      <div className="rounded-xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/[0.08] via-white to-sky-500/[0.06] dark:via-[#161a23] px-3.5 py-2.5 shadow-xs dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-2 py-1 font-bold text-emerald-700 dark:text-emerald-300">
              <Radio className="size-3.5 animate-pulse" />
              Radar Mùa BCTC Quý 4/2026
            </span>
            <span className="text-slate-700 dark:text-[#D5DDE5]">
              Đã chuẩn hóa:{' '}
              <strong className="text-emerald-700 dark:text-emerald-300 tabular-nums">{data.q4RadarStatus.reportedCount}</strong> mã
              <span className="mx-1.5 text-slate-300 dark:text-white/20">·</span>
              Công bố sớm / CBTT:{' '}
              <strong className="text-sky-700 dark:text-sky-300 tabular-nums">{data.q4RadarStatus.radarOnlyCount}</strong> mã
            </span>
            {data.q4RadarStatus.reportedCount + data.q4RadarStatus.radarOnlyCount < 10 && (
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300/90">
                <CalendarClock className="size-3.5" />
                Cao điểm Q4/2026 dự kiến từ 10/01 – 30/01/2027 (Tự động bắt tin &amp; đẩy lên đầu bảng)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {data.q4RadarStatus.recentDisclosures.length > 0 && (
              <button
                type="button"
                onClick={() => setShowRadarFeed((v) => !v)}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-[#D5DDE5] hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                {showRadarFeed ? 'Ẩn luồng CBTT Q4' : `Xem ${data.q4RadarStatus.recentDisclosures.length} tin Q4 mới`}
              </button>
            )}
            {selectedPeriod !== '2026-Q4' ? (
              <button
                type="button"
                onClick={() => fetchPeriod('2026-Q4')}
                className="rounded-lg bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
              >
                Mở bảng Q4/2026 →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fetchPeriod('2026-Q3')}
                className="rounded-lg bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-[#D5DDE5] hover:bg-slate-200 dark:hover:bg-white/12 transition-colors cursor-pointer"
              >
                Xem dữ liệu đầy đủ Q3/2026
              </button>
            )}
          </div>
        </div>

        {/* Luồng Radar Q4 mới nhất */}
        {showRadarFeed && data.q4RadarStatus.recentDisclosures.length > 0 && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-white/8 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(showAllRadarFeed
                ? data.q4RadarStatus.recentDisclosures
                : data.q4RadarStatus.recentDisclosures.slice(0, 6)
              ).map((item, idx) => (
                <div
                  key={`${item.ticker}-${idx}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/8 bg-white/90 dark:bg-[#121620]/80 px-2.5 py-2 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <StockLink
                        href={`/stock/${item.ticker}`}
                        ticker={item.ticker}
                        className="font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
                      >
                        {item.ticker}
                      </StockLink>
                      <span className="rounded bg-slate-100 dark:bg-white/8 px-1 py-0.2 text-[9px] text-slate-600 dark:text-[#9EACB9]">
                        {item.exchange}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-[#8B98A5] tabular-nums">
                        {formatShortDate(item.publishedAt)}
                      </span>
                      {item.netProfitText && (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                          LN: {item.netProfitText}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-slate-700 dark:text-[#D5DDE5]" title={item.title}>
                      {item.title}
                    </p>
                  </div>
                  {item.fileUrl && (
                    <a
                      href={item.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Mở tài liệu gốc"
                      className="shrink-0 rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-1 text-slate-500 dark:text-[#9EACB9] hover:text-emerald-600 dark:hover:text-emerald-300 hover:border-emerald-500/40"
                    >
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
            {data.q4RadarStatus.recentDisclosures.length > 6 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRadarFeed((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-[#9EACB9] hover:text-slate-900 dark:hover:text-[#F0F3F6] cursor-pointer"
                >
                  {showAllRadarFeed
                    ? 'Thu gọn danh sách tin'
                    : `Xem thêm ${data.q4RadarStatus.recentDisclosures.length - 6} tin mới khác`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {/* Card 1: Tiến độ công bố */}
        <div className="rounded-xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#161a23] p-3 shadow-xs dark:shadow-none">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#8B98A5]">
            <span>Tiến độ công bố {data.period.shortLabel}</span>
            <CheckCircle2 className="size-3.5 text-emerald-500 dark:text-emerald-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-slate-900 dark:text-[#F0F3F6] tabular-nums">
              {data.summary.reportedCount.toLocaleString('vi-VN')}
            </span>
            <span className="text-xs text-slate-500 dark:text-[#8B98A5]">
              / {data.summary.totalMarketCount.toLocaleString('vi-VN')} mã
            </span>
            {data.summary.radarOnlyCount > 0 && (
              <span className="ml-auto rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                +{data.summary.radarOnlyCount} radar
              </span>
            )}
          </div>
          <div className="mt-2">
            <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#8B98A5] mb-1">
              <span>Tỷ trọng vốn hóa đã công bố</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {data.summary.reportedMarketCapPct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/8">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, data.summary.reportedMarketCapPct))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Tổng Doanh thu */}
        <div
          className="rounded-xl border border-amber-500/25 dark:border-amber-500/15 bg-white dark:bg-[#161a23] p-3 shadow-xs dark:shadow-none"
          title="Tổng doanh thu quý cộng dồn trên nhóm doanh nghiệp có đủ dữ liệu cả kỳ này & cùng kỳ năm trước để so sánh YoY chuẩn xác"
        >
          <div className="flex items-center justify-between text-[11px] text-amber-700 dark:text-amber-200/80">
            <span>Tổng Doanh thu {data.period.shortLabel}</span>
            <TrendingUp className="size-3.5 text-amber-500 dark:text-amber-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-bold text-slate-900 dark:text-[#F0F3F6] tabular-nums">
              {data.summary.comparableRevCount > 0 && data.summary.totalRevQ !== 0
                ? formatBillionCompact(data.summary.totalRevQ)
                : '—'}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-[#8B98A5]">Cùng kỳ YoY:</span>
              <span
                className={cn(
                  'font-bold tabular-nums',
                  data.summary.totalRevYoY == null
                    ? 'text-slate-500 dark:text-[#8B98A5]'
                    : data.summary.totalRevYoY >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {formatPct(data.summary.totalRevYoY, true)}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-[#6E7C8A] tabular-nums">
              {data.summary.comparableRevCount > 0
                ? `Trên ${data.summary.comparableRevCount.toLocaleString('vi-VN')} mã đủ 2 kỳ`
                : 'Cộng dồn BCTC'}
            </span>
          </div>
        </div>

        {/* Card 3: Tổng Lãi ròng */}
        <div
          className="rounded-xl border border-sky-500/25 dark:border-sky-500/15 bg-white dark:bg-[#161a23] p-3 shadow-xs dark:shadow-none"
          title="Tổng lãi ròng quý cộng dồn trên nhóm doanh nghiệp có đủ dữ liệu cả kỳ này & cùng kỳ năm trước để so sánh YoY chuẩn xác"
        >
          <div className="flex items-center justify-between text-[11px] text-sky-700 dark:text-sky-200/80">
            <span>Tổng Lãi ròng {data.period.shortLabel}</span>
            <Sparkles className="size-3.5 text-sky-500 dark:text-sky-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-bold text-slate-900 dark:text-[#F0F3F6] tabular-nums">
              {data.summary.comparableNpCount > 0
                ? formatBillionCompact(data.summary.totalNpQ)
                : '—'}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-[#8B98A5]">Cùng kỳ YoY:</span>
              <span
                className={cn(
                  'font-bold tabular-nums',
                  data.summary.totalNpYoY == null
                    ? 'text-slate-500 dark:text-[#8B98A5]'
                    : data.summary.totalNpYoY >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {formatPct(data.summary.totalNpYoY, true)}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-[#6E7C8A] tabular-nums">
              {data.summary.comparableNpCount > 0
                ? `Trên ${data.summary.comparableNpCount.toLocaleString('vi-VN')} mã đủ 2 kỳ`
                : 'Cộng dồn BCTC'}
            </span>
          </div>
        </div>

        {/* Card 4: Điểm nóng mùa BCTC (click lọc nhanh!) */}
        <div className="rounded-xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#161a23] p-3 shadow-xs dark:shadow-none">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#8B98A5] mb-1.5">
            <span>Điểm nóng (bấm để lọc)</span>
            <Flame className="size-3.5 text-amber-500 dark:text-amber-400" />
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <button
              type="button"
              onClick={() => {
                setQuickFilter(quickFilter === 'strong_growth' ? 'all' : 'strong_growth')
                setPage(1)
              }}
              className={cn(
                'rounded-lg border px-1.5 py-1.5 transition-colors cursor-pointer',
                quickFilter === 'strong_growth'
                  ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-500/15 dark:bg-emerald-500/20'
                  : 'border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.07]'
              )}
            >
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {data.summary.strongGrowthCount}
              </div>
              <div className="text-[10px] text-slate-600 dark:text-[#9EACB9] truncate">TT kép</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setQuickFilter(quickFilter === 'beat_plan' ? 'all' : 'beat_plan')
                setPage(1)
              }}
              className={cn(
                'rounded-lg border px-1.5 py-1.5 transition-colors cursor-pointer',
                quickFilter === 'beat_plan'
                  ? 'border-amber-500 dark:border-amber-400 bg-amber-500/15 dark:bg-amber-500/20'
                  : 'border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.07]'
              )}
            >
              <div className="text-sm font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                {data.summary.beatPlanCount}
              </div>
              <div className="text-[10px] text-slate-600 dark:text-[#9EACB9] truncate">Vượt KH</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setQuickFilter(quickFilter === 'turnaround' ? 'all' : 'turnaround')
                setPage(1)
              }}
              className={cn(
                'rounded-lg border px-1.5 py-1.5 transition-colors cursor-pointer',
                quickFilter === 'turnaround'
                  ? 'border-sky-500 dark:border-sky-400 bg-sky-500/15 dark:bg-sky-500/20'
                  : 'border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.07]'
              )}
            >
              <div className="text-sm font-bold text-sky-600 dark:text-sky-300 tabular-nums">
                {data.summary.turnaroundCount}
              </div>
              <div className="text-[10px] text-slate-600 dark:text-[#9EACB9] truncate">Lỗ → Lãi</div>
            </button>
          </div>
        </div>
      </div>

      {/* Bản đồ Tăng trưởng LNST theo Ngành ICB (Bấm 1 chạm để lọc bảng) */}
      {sortedSectors.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#161a23] px-3.5 py-2.5 shadow-xs dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-[#F0F3F6]">
                <BarChart3 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                Bản đồ Tăng trưởng LNST theo Ngành ICB ({data.period.shortLabel})
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-[#8B98A5]">
                Bấm vào ngành để lọc nhanh bảng bên dưới
              </span>
              {sectorFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setSectorFilter('ALL')
                    setPage(1)
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                >
                  Đang lọc: {sectorFilter}
                  <X className="size-2.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {showSectorStrip && (
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#10141c] p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setSectorSortMode('growth')}
                    className={cn(
                      'rounded-md px-2 py-0.5 transition-colors cursor-pointer',
                      sectorSortMode === 'growth'
                        ? 'bg-white dark:bg-white/12 text-slate-900 dark:text-[#F0F3F6] shadow-xs dark:shadow-none'
                        : 'text-slate-500 dark:text-[#8B98A5] hover:text-slate-800 dark:hover:text-[#F0F3F6]'
                    )}
                  >
                    Tăng trưởng YoY
                  </button>
                  <button
                    type="button"
                    onClick={() => setSectorSortMode('profit')}
                    className={cn(
                      'rounded-md px-2 py-0.5 transition-colors cursor-pointer',
                      sectorSortMode === 'profit'
                        ? 'bg-white dark:bg-white/12 text-slate-900 dark:text-[#F0F3F6] shadow-xs dark:shadow-none'
                        : 'text-slate-500 dark:text-[#8B98A5] hover:text-slate-800 dark:hover:text-[#F0F3F6]'
                    )}
                  >
                    Quy mô LNST
                  </button>
                </div>
              )}

              {showSectorStrip && sortedSectors.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllSectors((v) => !v)}
                  className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-600 dark:text-[#9EACB9] hover:text-slate-900 dark:hover:text-[#F0F3F6] cursor-pointer"
                >
                  {showAllSectors ? 'Thu gọn' : `Tất cả (${sortedSectors.length})`}
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSectorStrip((v) => !v)}
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-600 dark:text-[#9EACB9] hover:text-slate-900 dark:hover:text-[#F0F3F6] cursor-pointer"
              >
                {showSectorStrip ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                <span>{showSectorStrip ? 'Ẩn' : 'Mở'}</span>
              </button>
            </div>
          </div>

          {showSectorStrip && (
            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-2">
              {visibleSectors.map((sec) => {
                const isSelected = sectorFilter === sec.sector
                const isPos =
                  sec.npTrend === 'turnaround' || (sec.npYoY != null && sec.npYoY >= 0)
                const isNeg =
                  sec.npTrend === 'to_loss' || sec.npTrend === 'widen_loss' || (sec.npYoY != null && sec.npYoY < 0)
                const barPct =
                  sec.npTrend === 'turnaround' || sec.npTrend === 'to_loss'
                    ? 100
                    : sec.npYoY != null
                      ? Math.max(8, Math.min(100, (Math.abs(sec.npYoY) / maxAbsSectorGrowth) * 100))
                      : 0

                const yoyLabel =
                  sec.npTrend === 'turnaround'
                    ? 'Lỗ → Lãi'
                    : sec.npTrend === 'to_loss'
                      ? 'Lãi → Lỗ'
                      : sec.npTrend === 'narrow_loss'
                        ? 'Giảm lỗ'
                        : sec.npTrend === 'widen_loss'
                          ? 'Tăng lỗ'
                          : formatCompactPct(sec.npYoY, true).text

                return (
                  <button
                    key={sec.sector}
                    type="button"
                    onClick={() => {
                      setSectorFilter(isSelected ? 'ALL' : sec.sector)
                      setPage(1)
                    }}
                    title={`${sec.sector}: Tổng LNST ${formatBillionCompact(sec.totalNpCur)} (${yoyLabel} YoY trên ${sec.comparableCount}/${sec.reportedCount} mã) · ${sec.strongGrowthCount} mã TT kép · ${sec.beatPlanCount} mã vượt KH`}
                    className={cn(
                      'group flex flex-col justify-between rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer',
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/12 ring-1 ring-emerald-500/40'
                        : 'border-slate-200 dark:border-white/8 bg-slate-50/70 dark:bg-[#11151e] hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-100/70 dark:hover:bg-white/[0.04]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-800 dark:text-[#E6EDF3] line-clamp-1">
                        {sec.sector}
                      </span>
                      <span className="shrink-0 text-[9px] text-slate-400 dark:text-[#6E7C8A] tabular-nums">
                        {sec.reportedCount}m
                      </span>
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-1">
                      <span
                        className={cn(
                          'text-xs font-bold tabular-nums',
                          isPos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isNeg
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-[#8B98A5]'
                        )}
                      >
                        {yoyLabel}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-[#8B98A5] tabular-nums truncate">
                        {formatBillionCompact(sec.totalNpCur)}
                      </span>
                    </div>

                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/8">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isPos
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : isNeg
                              ? 'bg-rose-500 dark:bg-rose-400'
                              : 'bg-slate-400'
                        )}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#161a23] p-3 space-y-2.5 shadow-xs dark:shadow-none">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input (không dấu tiếng Việt + nút X xóa nhanh) */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400 dark:text-[#8B98A5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm không dấu (VD: HPG, ngan hang, thep, hoa phat)..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#10141c] pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-[#F0F3F6] placeholder:text-slate-400 dark:placeholder:text-[#6E7C8A] focus:border-emerald-500/60 focus:bg-white dark:focus:bg-[#10141c] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setPage(1)
                }}
                title="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-[#F0F3F6] cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Exchange Select */}
          <select
            value={exchangeFilter}
            onChange={(e) => {
              setExchangeFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#10141c] px-2.5 py-1.5 text-xs text-slate-800 dark:text-[#D5DDE5] focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="ALL">Tất cả sàn</option>
            <option value="HOSE">HOSE</option>
            <option value="HNX">HNX</option>
            <option value="UPCOM">UPCOM</option>
          </select>

          {/* Sector Select */}
          <select
            value={sectorFilter}
            onChange={(e) => {
              setSectorFilter(e.target.value)
              setPage(1)
            }}
            className="max-w-[200px] rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#10141c] px-2.5 py-1.5 text-xs text-slate-800 dark:text-[#D5DDE5] focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="ALL">Tất cả ngành ({data.sectors.length})</option>
            {data.sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {/* Toggle thanh khoản nhanh */}
          <button
            type="button"
            onClick={() => {
              setOnlyLiquid((v) => !v)
              setPage(1)
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              onlyLiquid
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#10141c] text-slate-600 dark:text-[#9EACB9] hover:text-slate-900 dark:hover:text-[#F0F3F6]'
            )}
          >
            Lọc rác thanh khoản (KLGD ≥ 50k)
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {/* Toggle cột chuyên sâu */}
            <button
              type="button"
              onClick={() => setShowExtraCols((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                showExtraCols
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#10141c] text-slate-600 dark:text-[#9EACB9] hover:text-slate-900 dark:hover:text-[#F0F3F6]'
              )}
            >
              <SlidersHorizontal className="size-3.5" />
              <span>{showExtraCols ? 'Ẩn cột chuyên sâu' : '+ QoQ, Biên gộp & AI'}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-[#D5DDE5] hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="size-3" />
                Xóa bộ lọc
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredAndSortedRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#F0F3F6] px-3 py-1.5 text-xs font-bold text-white dark:text-[#10141c] hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer disabled:opacity-40"
            >
              <Download className="size-3.5" />
              Xuất CSV
            </button>
          </div>
        </div>

        {/* Quick Filter Chips (Mobile cuộn ngang 1 hàng gọn gàng, Desktop wrap tự nhiên) */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 pt-0.5">
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 -mx-1 px-1 sm:mx-0 sm:px-0">
            {(
              [
                {
                  id: 'all',
                  label: `Tất cả (${(data.summary.reportedCount + data.summary.radarOnlyCount).toLocaleString('vi-VN')})`,
                },
                {
                  id: 'watchlist',
                  label: `Watchlist${watchlistSet.size > 0 ? ` (${watchlistMatchCount}/${watchlistSet.size})` : ''}`,
                  icon: Star,
                },
                { id: 'strong_growth', label: 'Tăng trưởng kép (DT≥15% & LN≥25%)' },
                { id: 'beat_plan', label: `Vượt KH ${data.period.year} (≥100%)` },
                { id: 'turnaround', label: 'Lỗ → Lãi (Turnaround)' },
                { id: 'high_smg', label: 'SMG mạnh (≥80)' },
                { id: 'large_cap', label: 'Vốn hóa ≥ 1.000 tỷ' },
                { id: 'vn30', label: `VN30 (${vn30ReportedCount}/30)` },
                { id: 'has_doc', label: 'Có PDF BCTC / Giải trình' },
              ] as Array<{ id: QuickFilter; label: string; icon?: React.ComponentType<{ className?: string }> }>
            ).map((chip) => {
              const active = quickFilter === chip.id
              const Icon = chip.icon
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setQuickFilter(chip.id)
                    setPage(1)
                  }}
                  className={cn(
                    'inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/15 dark:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-white/[0.03] text-slate-600 dark:text-[#9EACB9] hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-900 dark:hover:text-[#F0F3F6]'
                  )}
                >
                  {Icon && <Icon className={cn('size-3', active ? 'text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400' : 'text-amber-500/70 dark:text-amber-400/70')} />}
                  {chip.label}
                </button>
              )
            })}
          </div>

          <span className="sm:ml-auto text-[11px] text-slate-500 dark:text-[#8B98A5] tabular-nums shrink-0">
            {isHydratingFull ? (
              <span className="text-emerald-700 dark:text-emerald-300/80">Đang nạp đủ {(data.summary.reportedCount + data.summary.radarOnlyCount).toLocaleString('vi-VN')} mã...</span>
            ) : (
              <>
                Hiển thị <strong className="text-slate-900 dark:text-[#F0F3F6]">{filteredAndSortedRows.length.toLocaleString('vi-VN')}</strong> mã
              </>
            )}
          </span>
        </div>
      </div>

      {/* Trạng thái Watchlist chưa công bố (hữu ích đặc biệt đầu mùa BCTC Q4/2026) */}
      {quickFilter === 'watchlist' && !isHydratingFull && watchlistSet.size > 0 && unreportedWatchlistTickers.length > 0 && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/[0.07] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300 shrink-0">
              <CalendarClock className="size-3.5" />
              Watchlist chưa công bố {data.period.shortLabel} ({unreportedWatchlistTickers.length}/{watchlistSet.size} mã):
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {unreportedWatchlistTickers.slice(0, 20).map((sym) => (
                <StockLink
                  key={sym}
                  href={`/stock/${sym}`}
                  ticker={sym}
                  className="rounded-md border border-amber-500/30 bg-white dark:bg-[#161a23] px-1.5 py-0.5 text-[11px] font-bold text-slate-800 dark:text-[#E6EDF3] hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                >
                  {sym}
                </StockLink>
              ))}
              {unreportedWatchlistTickers.length > 20 && (
                <span className="text-[11px] text-amber-700 dark:text-amber-300/80">
                  +{unreportedWatchlistTickers.length - 20} mã khác
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Data Table */}
      <div className="relative rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141821] overflow-hidden shadow-sm dark:shadow-xl">
        {isLoadingPeriod && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/75 dark:bg-[#0f1218]/70 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161a23] px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 shadow-lg">
              <RefreshCw className="size-4 animate-spin" />
              Đang tải dữ liệu {loadingPeriodLabel}...
            </div>
          </div>
        )}

        <div className="overflow-auto max-h-[76vh]">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 shadow-[0_1px_0_0_rgba(148,163,184,0.3)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.1)]">
              {/* Group Banner Row (màu nền đặc 100% để không bị xuyên chữ khi sticky cuộn dọc) */}
              <tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider font-bold">
                <th
                  colSpan={8}
                  className="bg-slate-100 dark:bg-[#181d27] px-3 py-1.5 text-left text-slate-600 dark:text-[#9EACB9] border-r border-slate-200 dark:border-white/10"
                >
                  Thông tin doanh nghiệp &amp; Định giá thị trường
                </th>
                <th
                  colSpan={5}
                  className="bg-amber-100 dark:bg-[#2a2214] px-3 py-1.5 text-center text-amber-800 dark:text-amber-300 border-r border-slate-200 dark:border-white/10"
                >
                  Doanh thu ({data.period.shortLabel} &amp; {isFullYear ? `Cả năm ${data.period.year}` : 'Lũy kế YTD'})
                </th>
                <th
                  colSpan={5}
                  className="bg-sky-100 dark:bg-[#132433] px-3 py-1.5 text-center text-sky-800 dark:text-sky-300 border-r border-slate-200 dark:border-white/10"
                >
                  Lãi ròng / LNST ({data.period.shortLabel} &amp; {isFullYear ? `Cả năm ${data.period.year}` : 'Lũy kế YTD'})
                </th>
                {showExtraCols && (
                  <th
                    colSpan={4}
                    className="bg-emerald-100 dark:bg-[#122621] px-3 py-1.5 text-center text-emerald-800 dark:text-emerald-300 border-r border-slate-200 dark:border-white/10"
                  >
                    Chất lượng &amp; AI
                  </th>
                )}
                <th className="bg-slate-100 dark:bg-[#181d27] px-2.5 py-1.5 text-center text-slate-600 dark:text-[#9EACB9]">
                  Tài liệu
                </th>
              </tr>

              {/* Column Headers */}
              <tr className="border-b border-slate-200 dark:border-white/10">
                <SortHeader
                  label="Ngày"
                  colKey="reportDate"
                  align="left"
                  className="sm:sticky sm:left-0 sm:z-30 bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] w-[74px] min-w-[74px]"
                  title="Ngày công bố BCTC / cập nhật mới nhất"
                />
                <SortHeader
                  label="Mã CK"
                  colKey="ticker"
                  align="left"
                  className="sticky left-0 sm:left-[74px] z-30 bg-slate-100 dark:bg-[#181d27] text-slate-900 dark:text-[#F0F3F6] w-[98px] min-w-[98px] border-r border-slate-200 dark:border-white/8 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] sm:shadow-none"
                />
                <SortHeader
                  label="Ngành cấp 4"
                  colKey="icbL4"
                  align="left"
                  className="bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] min-w-[120px] max-w-[148px]"
                />
                <SortHeader
                  label="SMG"
                  colKey="smg"
                  align="center"
                  className="bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] w-[44px]"
                  title="Sức mạnh giá tương đối (1–99) so với toàn thị trường"
                />
                <SortHeader
                  label={
                    <>
                      Vốn hóa
                      <br />
                      (Tỷ)
                    </>
                  }
                  colKey="marketCap"
                  className="bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] min-w-[66px]"
                />
                <SortHeader
                  label={
                    <>
                      Giá
                      <br />
                      (VND)
                    </>
                  }
                  colKey="price"
                  className="bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] min-w-[62px]"
                />
                <SortHeader
                  label={
                    <>
                      KLGD TB
                      <br />
                      (Nghìn)
                    </>
                  }
                  colKey="avgVol20dK"
                  className="bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] min-w-[66px]"
                  title="Khối lượng giao dịch trung bình 20 phiên (Nghìn cổ phiếu)"
                />
                <SortHeader
                  label="P/E"
                  colKey="pe"
                  className="bg-slate-100 dark:bg-[#181d27] text-slate-700 dark:text-[#C5CFD9] min-w-[48px] border-r border-slate-200 dark:border-white/10"
                />

                {/* Cụm Doanh thu (Opaque Amber tint) */}
                <SortHeader
                  label={
                    <>
                      Doanh thu
                      <br />
                      (Tỷ)
                    </>
                  }
                  colKey="revQ"
                  className="bg-amber-50 dark:bg-[#221d14] text-amber-900 dark:text-amber-100 min-w-[70px]"
                />
                <SortHeader
                  label="% YoY"
                  colKey="revYoY"
                  className="bg-amber-50 dark:bg-[#221d14] text-amber-900 dark:text-amber-100 min-w-[58px]"
                />
                <SortHeader
                  label={ytdColLabel}
                  colKey="revYtd"
                  className="bg-amber-50 dark:bg-[#221d14] text-amber-900 dark:text-amber-100 min-w-[74px]"
                />
                <SortHeader
                  label={
                    <>
                      % YoY
                      <br />
                      LK
                    </>
                  }
                  colKey="revYtdYoY"
                  className="bg-amber-50 dark:bg-[#221d14] text-amber-900 dark:text-amber-100 min-w-[58px]"
                />
                <SortHeader
                  label={
                    <>
                      % Kế
                      <br />
                      hoạch
                    </>
                  }
                  colKey="revPlanPct"
                  className="bg-amber-50 dark:bg-[#221d14] text-amber-900 dark:text-amber-100 min-w-[60px] border-r border-slate-200 dark:border-white/10"
                />

                {/* Cụm Lãi ròng (Opaque Sky tint) */}
                <SortHeader
                  label={
                    <>
                      Lãi ròng
                      <br />
                      (Tỷ)
                    </>
                  }
                  colKey="npQ"
                  className="bg-sky-50 dark:bg-[#131e2a] text-sky-900 dark:text-sky-100 min-w-[68px]"
                />
                <SortHeader
                  label="% YoY"
                  colKey="npYoY"
                  className="bg-sky-50 dark:bg-[#131e2a] text-sky-900 dark:text-sky-100 min-w-[68px]"
                />
                <SortHeader
                  label={ytdColLabel}
                  colKey="npYtd"
                  className="bg-sky-50 dark:bg-[#131e2a] text-sky-900 dark:text-sky-100 min-w-[72px]"
                />
                <SortHeader
                  label={
                    <>
                      % YoY
                      <br />
                      LK
                    </>
                  }
                  colKey="npYtdYoY"
                  className="bg-sky-50 dark:bg-[#131e2a] text-sky-900 dark:text-sky-100 min-w-[68px]"
                />
                <SortHeader
                  label={
                    <>
                      % Kế
                      <br />
                      hoạch
                    </>
                  }
                  colKey="npPlanPct"
                  className="bg-sky-50 dark:bg-[#131e2a] text-sky-900 dark:text-sky-100 min-w-[66px] border-r border-slate-200 dark:border-white/10"
                />

                {/* Cụm Mở rộng chuyên sâu */}
                {showExtraCols && (
                  <>
                    <SortHeader
                      label={
                        <>
                          LN %
                          <br />
                          QoQ
                        </>
                      }
                      colKey="npQoQ"
                      className="bg-emerald-50 dark:bg-[#12201d] text-emerald-900 dark:text-emerald-100 min-w-[68px]"
                    />
                    <SortHeader
                      label={
                        <>
                          Biên gộp
                          <br />
                          (ΔYoY)
                        </>
                      }
                      colKey="grossMarginQ"
                      className="bg-emerald-50 dark:bg-[#12201d] text-emerald-900 dark:text-emerald-100 min-w-[82px]"
                    />
                    <SortHeader
                      label={
                        <>
                          CFO /
                          <br />
                          LNST
                        </>
                      }
                      colKey="cfoToNpTtm"
                      className="bg-emerald-50 dark:bg-[#12201d] text-emerald-900 dark:text-emerald-100 min-w-[62px]"
                      title="Dòng tiền kinh doanh / LNST 4 quý gần nhất (Phi tài chính)"
                    />
                    <SortHeader
                      label="AI 360°"
                      colKey="score360"
                      className="bg-emerald-50 dark:bg-[#12201d] text-emerald-900 dark:text-emerald-100 min-w-[54px] border-r border-slate-200 dark:border-white/10"
                    />
                  </>
                )}

                <th className="bg-slate-100 dark:bg-[#181d27] px-1.5 py-2 text-center text-[11px] leading-tight font-semibold text-slate-700 dark:text-[#C5CFD9] min-w-[68px] align-bottom">
                  BCTC /
                  <br />
                  GT
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={showExtraCols ? 23 : 19} className="px-6 py-14 text-center">
                    <div className="mx-auto max-w-md space-y-2.5">
                      {isHydratingFull ? (
                        <>
                          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <RefreshCw className="size-5 animate-spin" />
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-[#F0F3F6]">
                            Đang nạp đủ danh sách toàn thị trường...
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#8B98A5]">
                            Hệ thống đang đồng bộ trọn bộ {(data.summary.reportedCount + data.summary.radarOnlyCount).toLocaleString('vi-VN')} mã {data.period.shortLabel}, kết quả lọc sẽ hiện ngay trong giây lát.
                          </p>
                        </>
                      ) : selectedPeriod === '2026-Q4' && data.rows.length === 0 ? (
                        <>
                          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-[#8B98A5]">
                            <CalendarClock className="size-5" />
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-[#F0F3F6]">
                            Mùa BCTC Quý 4/2026 sắp khởi động!
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#8B98A5] leading-relaxed">
                            Chưa có doanh nghiệp nào công bố BCTC Quý 4/2026 chính thức. Ngay khi doanh nghiệp đầu tiên nộp báo cáo (dự kiến từ giữa tháng 01/2027), hệ thống Radar sẽ tự động đẩy lên đầu bảng kèm file PDF gốc.
                          </p>
                          <div className="pt-2 flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => fetchPeriod('2026-Q3')}
                              className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:hover:bg-emerald-600 cursor-pointer"
                            >
                              Xem đầy đủ Quý 3/2026
                            </button>
                            <button
                              type="button"
                              onClick={() => fetchPeriod('2025-Q4')}
                              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-[#D5DDE5] hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                            >
                              Xem nền cùng kỳ Q4/2025
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-[#8B98A5]">
                            <CalendarClock className="size-5" />
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-[#F0F3F6]">
                            Không có cổ phiếu nào khớp bộ lọc hiện tại
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#8B98A5]">
                            Thử nới lỏng điều kiện lọc hoặc bấm Xóa bộ lọc để xem toàn bộ danh sách.
                          </p>
                          {hasActiveFilters && (
                            <button
                              type="button"
                              onClick={resetFilters}
                              className="mt-1 inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-[#F0F3F6] hover:bg-slate-300 dark:hover:bg-white/15 cursor-pointer"
                            >
                              <RotateCcw className="size-3" />
                              Xóa toàn bộ bộ lọc
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const isRadarOnly = row.status === 'radar_only'
                  const isCompared = compareTickers.includes(row.ticker)
                  const compareFull = compareTickers.length >= 4 && !isCompared
                  const rowBg = isCompared
                    ? 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.1] hover:bg-emerald-500/[0.12]'
                    : isRadarOnly
                      ? 'bg-emerald-50/70 dark:bg-emerald-500/[0.06] hover:bg-emerald-100/70 dark:hover:bg-emerald-500/[0.11]'
                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.035]'
                  const stickyBg = isCompared
                    ? 'bg-emerald-50 dark:bg-[#142522]'
                    : isRadarOnly
                      ? 'bg-emerald-50/90 dark:bg-[#142221]'
                      : 'bg-white dark:bg-[#141821]'

                  return (
                    <tr key={row.ticker} className={cn('transition-colors group', rowBg)}>
                      {/* Ngày (chỉ sticky từ sm+ để nhường diện tích trên mobile) */}
                      <td
                        className={cn(
                          'sm:sticky sm:left-0 sm:z-10 px-1.5 py-1.5 text-[11px] tabular-nums whitespace-nowrap group-hover:bg-slate-100/90 dark:group-hover:bg-[#1c222e]',
                          stickyBg
                        )}
                        title={
                          row.reportDateSource === 'disclosure'
                            ? `Ngày công bố CBTT: ${row.reportDate}`
                            : row.reportDateSource === 'alert'
                              ? `Phát hiện bởi Radar BCTC: ${row.reportDate}`
                              : `Ngày đồng bộ BCTC: ${row.reportDate || '—'}`
                        }
                      >
                        <div className="flex items-center gap-1">
                          <span
                            className={cn(
                              'size-1.5 rounded-full shrink-0',
                              isRadarOnly
                                ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse'
                                : row.reportDateSource === 'disclosure' || row.reportDateSource === 'alert'
                                  ? 'bg-emerald-500 dark:bg-emerald-400'
                                  : 'bg-slate-300 dark:bg-white/20'
                            )}
                          />
                          <span
                            className={
                              row.reportDateSource === 'db'
                                ? 'text-slate-400 dark:text-[#7F8C99]'
                                : 'text-slate-700 dark:text-[#D5DDE5] font-medium'
                            }
                          >
                            {formatShortDate(row.reportDate)}
                          </span>
                        </div>
                      </td>

                      {/* Mã CK + checkbox so sánh + sao watchlist + chấm sàn */}
                      <td
                        className={cn(
                          'sticky left-0 sm:left-[74px] z-10 px-1.5 py-1.5 border-r border-slate-200 dark:border-white/8 whitespace-nowrap group-hover:bg-slate-100/90 dark:group-hover:bg-[#1c222e] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)] sm:shadow-none',
                          stickyBg
                        )}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleCompareTicker(row.ticker)}
                            disabled={compareFull}
                            title={
                              isCompared
                                ? `Bỏ ${row.ticker} khỏi danh sách so sánh`
                                : compareFull
                                  ? 'Đã chọn tối đa 4 mã để so sánh'
                                  : `Chọn ${row.ticker} để so sánh cùng lúc (tối đa 4 mã)`
                            }
                            className={cn(
                              'inline-flex size-3.5 items-center justify-center rounded border transition-colors shrink-0',
                              isCompared
                                ? 'border-emerald-500 bg-emerald-500 text-white cursor-pointer'
                                : compareFull
                                  ? 'border-slate-200 dark:border-white/10 opacity-35 cursor-not-allowed'
                                  : 'border-slate-300 dark:border-white/20 hover:border-emerald-500 cursor-pointer'
                            )}
                          >
                            {isCompared && <Check className="size-2.5 stroke-[3]" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleWatchlist(row.ticker)}
                            title={watchlistSet.has(row.ticker) ? 'Bỏ khỏi Watchlist' : 'Thêm vào Watchlist'}
                            className="p-0.5 text-slate-400 dark:text-[#6E7C8A] hover:text-amber-500 dark:hover:text-amber-400 transition-colors cursor-pointer shrink-0"
                          >
                            <Star
                              className={cn(
                                'size-3',
                                watchlistSet.has(row.ticker)
                                  ? 'text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400'
                                  : 'text-slate-400 dark:text-[#6E7C8A]'
                              )}
                            />
                          </button>
                          <StockLink
                            href={`/stock/${row.ticker}`}
                            ticker={row.ticker}
                            className="font-bold text-slate-900 dark:text-[#F0F3F6] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                            title={`${row.ticker} - ${row.companyName} (${row.exchange})`}
                          >
                            {row.ticker}
                          </StockLink>
                          <span
                            className={cn('size-1.5 rounded-full shrink-0', getExchangeDotClass(row.exchange))}
                            title={`Sàn ${row.exchange}`}
                          />
                        </div>
                      </td>

                      {/* Ngành cấp 4 */}
                      <td className="px-1.5 py-1.5 text-[11px] text-slate-600 dark:text-[#B8C4D0] max-w-[145px] truncate" title={`${row.icbL4} (${row.icbL2})`}>
                        {row.icbL4}
                      </td>

                      {/* SMG */}
                      <td className="px-1 py-1 text-center">
                        <span
                          className={cn(
                            'inline-flex size-6 items-center justify-center rounded-full border text-[10px] font-bold tabular-nums',
                            getSmgRingClass(row.smg)
                          )}
                          title={row.smg != null ? `Sức mạnh giá: ${row.smg}/99` : 'Chưa đủ dữ liệu giá'}
                        >
                          {row.smg ?? '—'}
                        </span>
                      </td>

                      {/* Vốn hóa */}
                      <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] text-slate-700 dark:text-[#D5DDE5] whitespace-nowrap">
                        {formatNum(row.marketCap, 1)}
                      </td>

                      {/* Giá */}
                      <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] text-slate-700 dark:text-[#D5DDE5] whitespace-nowrap">
                        {row.price != null ? row.price.toLocaleString('vi-VN') : '—'}
                      </td>

                      {/* KLGD TB */}
                      <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] text-slate-500 dark:text-[#9EACB9] whitespace-nowrap">
                        {formatNum(row.avgVol20dK, 1)}
                      </td>

                      {/* P/E (chỉ hiện tooltip P/E sau Quỹ KTPL khi API trả peAdjusted cho Hội viên VIP) */}
                      <td
                        className="px-1.5 py-1.5 text-right tabular-nums text-[11px] text-slate-700 dark:text-[#D5DDE5] border-r border-slate-200 dark:border-white/8 whitespace-nowrap"
                        title={
                          row.peAdjusted != null && row.pe != null && Math.abs(row.peAdjusted - row.pe) >= 0.2
                            ? `P/E sau Quỹ KTPL (VIP): ${row.peAdjusted.toFixed(1)} lần`
                            : undefined
                        }
                      >
                        {formatNum(row.pe, 1)}
                      </td>

                      {/* Cụm Doanh thu + Lãi ròng */}
                      {isRadarOnly ? (
                        <td
                          colSpan={10}
                          className="px-3 py-1.5 text-[11px] bg-emerald-500/[0.04] border-r border-slate-200 dark:border-white/8"
                        >
                          <div className="flex items-center justify-between gap-3 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                                <Radio className="size-2.5" />
                                Radar CBTT
                              </span>
                              <span
                                className="text-slate-700 dark:text-[#D5DDE5] truncate"
                                title={row.bctcDocTitle || row.explanationTitle || ''}
                              >
                                {row.bctcDocTitle || row.explanationTitle || 'Vừa công bố BCTC · Chờ đồng bộ số liệu vào DB'}
                              </span>
                            </div>
                            {row.alertNetProfitText ? (
                              <span className="shrink-0 rounded bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                LNST sơ bộ: {row.alertNetProfitText}
                                {row.alertGrowthText ? ` (${row.alertGrowthText})` : ''}
                              </span>
                            ) : (
                              <span className="shrink-0 text-[10px] text-slate-500 dark:text-[#8B98A5]">
                                Chờ đồng bộ số vào DB
                              </span>
                            )}
                          </div>
                        </td>
                      ) : (
                        <>
                          {/* Doanh thu */}
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] font-medium text-slate-900 dark:text-[#F0F3F6] bg-amber-50/40 dark:bg-amber-500/[0.02] whitespace-nowrap">
                            {formatNum(row.revQ, 1)}
                          </td>
                          {(() => {
                            const rv = formatCompactPct(row.revYoY, false)
                            return (
                              <td
                                title={rv.text !== rv.full ? `Chính xác: ${rv.full}` : undefined}
                                className={cn(
                                  'px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-amber-50/40 dark:bg-amber-500/[0.02] whitespace-nowrap',
                                  row.revYoY == null
                                    ? 'text-muted-foreground/60'
                                    : row.revYoY > 0
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : row.revYoY < 0
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : 'text-slate-500 dark:text-[#9EACB9]'
                                )}
                              >
                                {rv.text}
                              </td>
                            )
                          })()}
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] text-slate-700 dark:text-[#D5DDE5] bg-amber-50/40 dark:bg-amber-500/[0.02] whitespace-nowrap">
                            {formatNum(row.revYtd, 1)}
                          </td>
                          {(() => {
                            const rvy = formatCompactPct(row.revYtdYoY, false)
                            return (
                              <td
                                title={rvy.text !== rvy.full ? `Chính xác: ${rvy.full}` : undefined}
                                className={cn(
                                  'px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-amber-50/40 dark:bg-amber-500/[0.02] whitespace-nowrap',
                                  row.revYtdYoY == null
                                    ? 'text-muted-foreground/60'
                                    : row.revYtdYoY > 0
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : row.revYtdYoY < 0
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : 'text-slate-500 dark:text-[#9EACB9]'
                                )}
                              >
                                {rvy.text}
                              </td>
                            )
                          })()}
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-amber-50/40 dark:bg-amber-500/[0.02] border-r border-slate-200 dark:border-white/8 whitespace-nowrap">
                            {renderPlanPctCell(row.revPlanPct, null, row.revYtd, row.revPlan)}
                          </td>

                          {/* Lãi ròng */}
                          <td
                            className={cn(
                              'px-1.5 py-1.5 text-right tabular-nums text-[11px] font-semibold bg-sky-50/40 dark:bg-sky-500/[0.02] whitespace-nowrap',
                              row.npQ != null && row.npQ < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-[#F0F3F6]'
                            )}
                          >
                            {formatNum(row.npQ, 1)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-sky-50/40 dark:bg-sky-500/[0.02] whitespace-nowrap">
                            {renderProfitYoYCell(row.npYoY, row.npTrend)}
                          </td>
                          <td
                            className={cn(
                              'px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-sky-50/40 dark:bg-sky-500/[0.02] whitespace-nowrap',
                              row.npYtd != null && row.npYtd < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-700 dark:text-[#D5DDE5]'
                            )}
                          >
                            {formatNum(row.npYtd, 1)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-sky-50/40 dark:bg-sky-500/[0.02] whitespace-nowrap">
                            {renderProfitYoYCell(row.npYtdYoY, row.npYtdTrend)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-sky-50/40 dark:bg-sky-500/[0.02] border-r border-slate-200 dark:border-white/8 whitespace-nowrap">
                            {renderPlanPctCell(row.npPlanPct, row.npPlanBasis, row.npPlanActual ?? row.npYtd, row.npPlan)}
                          </td>
                        </>
                      )}

                      {/* Cụm Chuyên sâu */}
                      {showExtraCols && (
                        <>
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-emerald-50/40 dark:bg-emerald-500/[0.02] whitespace-nowrap">
                            {renderProfitYoYCell(row.npQoQ, row.npQoQTrend, true)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-emerald-50/40 dark:bg-emerald-500/[0.02] whitespace-nowrap">
                            {row.grossMarginQ != null ? (
                              <span>
                                <span className="text-slate-800 dark:text-[#D5DDE5]">{row.grossMarginQ.toFixed(1)}%</span>
                                {row.grossMarginDeltaPct != null && (
                                  <span
                                    className={cn(
                                      'ml-1 text-[10px]',
                                      row.grossMarginDeltaPct > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : row.grossMarginDeltaPct < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-slate-500 dark:text-[#8B98A5]'
                                    )}
                                  >
                                    ({row.grossMarginDeltaPct > 0 ? '+' : ''}
                                    {row.grossMarginDeltaPct.toFixed(1)})
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-muted-foreground/60">—</span>
                            )}
                          </td>
                          <td
                            className={cn(
                              'px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-emerald-50/40 dark:bg-emerald-500/[0.02] whitespace-nowrap',
                              row.cfoToNpTtm == null
                                ? 'text-muted-foreground/60'
                                : row.cfoToNpTtm >= 1
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : row.cfoToNpTtm < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-300'
                            )}
                          >
                            {row.cfoToNpTtm != null ? `${row.cfoToNpTtm.toFixed(2)}x` : '—'}
                          </td>
                          <td className="px-1.5 py-1.5 text-right tabular-nums text-[11px] bg-emerald-50/40 dark:bg-emerald-500/[0.02] border-r border-slate-200 dark:border-white/8 whitespace-nowrap">
                            {row.score360 != null ? (
                              <span
                                className={cn(
                                  'font-bold',
                                  row.score360 >= 7.5
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : row.score360 >= 6
                                      ? 'text-sky-600 dark:text-sky-300'
                                      : 'text-amber-600 dark:text-amber-300'
                                )}
                              >
                                {row.score360.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground/60">—</span>
                            )}
                          </td>
                        </>
                      )}

                      {/* Tài liệu gốc (BCTC & Giải trình) */}
                      <td className="px-1.5 py-1.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1">
                          {row.bctcDocUrl ? (
                            <a
                              href={row.bctcDocUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={row.bctcDocTitle || 'Mở file BCTC'}
                              className="inline-flex items-center gap-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                            >
                              <FileText className="size-3" />
                              BCTC
                            </a>
                          ) : null}
                          {row.explanationUrl ? (
                            <a
                              href={row.explanationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={row.explanationTitle || 'Mở công văn giải trình KQKD'}
                              className="inline-flex items-center gap-0.5 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                            >
                              <FileCheck2 className="size-3" />
                              GT
                            </a>
                          ) : null}
                          {!row.bctcDocUrl && !row.explanationUrl && (
                            <span className="text-muted-foreground/40 text-[11px]">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#161a23] px-3.5 py-2.5 text-xs text-slate-600 dark:text-[#9EACB9]">
          <div className="flex flex-wrap items-center gap-2">
            <span>Số dòng / trang:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141c] px-2 py-1 text-xs text-slate-900 dark:text-[#F0F3F6] focus:outline-none"
            >
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
            <span className="hidden sm:inline text-slate-500 dark:text-[#6E7C8A]">
              · Chú thích sàn: <span className="text-rose-500 dark:text-rose-400">●</span> HOSE{' '}
              <span className="text-sky-500 dark:text-sky-400">●</span> HNX{' '}
              <span className="text-purple-500 dark:text-purple-400">●</span> UPCoM
              {' · '}Tick ô vuông cạnh mã để so sánh nhanh 2–4 mã
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="tabular-nums">
              Trang <strong className="text-slate-900 dark:text-[#F0F3F6]">{safePage}</strong> / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141c] p-1 text-slate-700 dark:text-[#D5DDE5] hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141c] p-1 text-slate-700 dark:text-[#D5DDE5] hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Thanh nổi chọn nhanh 2-4 mã -> nhảy thẳng sang /so-sanh */}
      {compareTickers.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 max-w-[95vw]">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-500/40 bg-white/95 dark:bg-[#161b26]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#D5DDE5]">
              <Scale className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">So sánh ({compareTickers.length}/4):</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {compareTickers.map((sym) => (
                <span
                  key={sym}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300"
                >
                  {sym}
                  <button
                    type="button"
                    onClick={() => toggleCompareTicker(sym)}
                    title={`Bỏ ${sym}`}
                    className="rounded hover:bg-emerald-500/20 p-0.5 cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setCompareTickers([])}
                className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-[#8B98A5] hover:text-slate-900 dark:hover:text-[#F0F3F6] cursor-pointer"
              >
                Xóa
              </button>

              {compareTickers.length >= 2 ? (
                <Link
                  href={`/so-sanh?ma=${encodeURIComponent(compareTickers.join(','))}&period=quarter`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 dark:hover:bg-emerald-600 shadow-sm shadow-emerald-500/25 transition-colors whitespace-nowrap"
                >
                  <Scale className="size-3.5" />
                  So sánh {compareTickers.length} mã →
                </Link>
              ) : (
                <span className="rounded-xl bg-slate-100 dark:bg-white/8 px-3 py-1.5 text-[11px] font-medium text-slate-500 dark:text-[#8B98A5] whitespace-nowrap">
                  Chọn thêm 1 mã nữa
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
