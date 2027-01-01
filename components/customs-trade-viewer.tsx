'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  Search,
  Loader2,
  Inbox,
  LayoutGrid,
  ListFilter,
  Building2,
  RefreshCw,
  Download,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react'
import { fmtInt } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/use-auth'
import { TIER_A_STOCKS } from '@/lib/tier-a-stocks'
import { CustomsCommodityMatrix, type CustomsTradeRow } from './customs-commodity-matrix'
import { TierAStocksViewer } from './tier-a-stocks-viewer'
import { TradeBalanceChart, type TradeBalancePoint } from './TradeBalanceChart'

const PERIOD_LABEL: Record<string, string> = {
  THANG: 'Tháng',
  KY_1: 'Kỳ 1',
  KY_2: 'Kỳ 2',
  QUY: 'Quý',
}

const CATEGORY_LABEL: Record<string, string> = {
  main: 'Tổng thể (mặt hàng)',
  fdi: 'Khối FDI',
  province: 'Theo Tỉnh/Thành',
  transport: 'Phương thức vận tải',
}

const PAGE_SIZE = 50

type ViewMode = 'matrix' | 'tier_a' | 'list'

function parseViewMode(tabParam: string | null, tickerParam: string | null, fallback: ViewMode): ViewMode {
  if (tickerParam) return 'tier_a'
  if (tabParam === 'tier-a' || tabParam === 'tier_a') return 'tier_a'
  if (tabParam === 'list') return 'list'
  if (tabParam === 'matrix') return 'matrix'
  return fallback
}

function fmtPeriod(r: CustomsTradeRow): string {
  const [y, m] = r.period_date.split('-')
  if (r.period_type === 'QUY') {
    const q = Math.floor((Number(m) - 1) / 3) + 1
    return `Quý ${q}/${y}`
  }
  return `${PERIOD_LABEL[r.period_type] ?? r.period_type} ${m}/${y}`
}

function fmtNum(v: number | null): string {
  return v == null ? '—' : fmtInt(v)
}

function escapeCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value)
  return `"${s.replace(/"/g, '""')}"`
}

// Module-level in-memory cache để chuyển tab trong SPA không bao giờ phải tải lại
let cachedCustomsRows: CustomsTradeRow[] | null = null
let cachedTradeBalance: TradeBalancePoint[] | null = null

/** View dữ liệu thống kê XNK — fetch /api/customs-trade, hỗ trợ Ma trận so sánh, 57 mã Tier A & Danh sách chi tiết. */
export function CustomsTradeViewer({
  tradeBalanceData: initialTradeBalance = [],
  defaultViewMode = 'matrix',
  initialTicker = null,
  initialRows = null,
}: {
  tradeBalanceData?: TradeBalancePoint[]
  defaultViewMode?: ViewMode
  initialTicker?: string | null
  initialRows?: CustomsTradeRow[] | null
}) {
  const searchParams = useSearchParams()
  const { isLoggedIn } = useAuth()

  const urlTab = searchParams.get('tab')
  const urlTicker = searchParams.get('ticker') ?? initialTicker

  const [rows, setRows] = useState<CustomsTradeRow[] | null>(() => {
    if (initialRows && initialRows.length > 0) {
      cachedCustomsRows = initialRows
      return initialRows
    }
    return cachedCustomsRows
  })
  const [tradeBalance, setTradeBalance] = useState<TradeBalancePoint[]>(() => {
    if (initialTradeBalance && initialTradeBalance.length > 0) {
      cachedTradeBalance = initialTradeBalance
      return initialTradeBalance
    }
    return cachedTradeBalance ?? []
  })
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fullLoadError, setFullLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadingFull, setLoadingFull] = useState(false)

  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    parseViewMode(urlTab, urlTicker, defaultViewMode),
  )
  const [selectedCommodityFilter, setSelectedCommodityFilter] = useState<string | null>(null)
  const [tierASearchFilter, setTierASearchFilter] = useState<string | null>(null)
  const preferFullOnReloadRef = useRef(false)

  // State cho chế độ Flat List — mặc định phân loại 'main' để tránh cộng đúp FDI/Tỉnh
  const [tradeType, setTradeType] = useState<'ALL' | 'EXPORT' | 'IMPORT'>('ALL')
  const [category, setCategory] = useState('main')
  const [period, setPeriod] = useState('AUTO_LATEST')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  // Đồng bộ nếu URL thay đổi từ điều hướng ngoài (ví dụ bấm link ?ticker=VHC)
  useEffect(() => {
    const next = parseViewMode(urlTab, urlTicker, defaultViewMode)
    setViewMode(next)
  }, [urlTab, urlTicker, defaultViewMode])

  const handleSwitchViewMode = useCallback((nextMode: ViewMode) => {
    setViewMode(nextMode)
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (nextMode === 'matrix') {
      url.searchParams.delete('tab')
      url.searchParams.delete('ticker')
    } else if (nextMode === 'tier_a') {
      url.searchParams.set('tab', 'tier-a')
    } else {
      url.searchParams.set('tab', 'list')
      url.searchParams.delete('ticker')
    }
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [])

  useEffect(() => {
    if (!isLoggedIn) return
    if (rows && rows.length > 0 && tradeBalance.length > 0 && reloadToken === 0) {
      cachedCustomsRows = rows
      cachedTradeBalance = tradeBalance
      return
    }
    if (cachedCustomsRows && cachedCustomsRows.length > 0 && reloadToken === 0) {
      setRows(cachedCustomsRows)
      if (cachedTradeBalance && cachedTradeBalance.length > 0) {
        setTradeBalance(cachedTradeBalance)
      }
      return
    }

    let cancelled = false
    setLoadError(null)
    if (reloadToken > 0) setIsRefreshing(true)

    const endpoint =
      reloadToken > 0 && preferFullOnReloadRef.current
        ? '/api/customs-trade?full=1'
        : '/api/customs-trade'

    fetch(endpoint, { cache: reloadToken > 0 ? 'no-store' : 'default' })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 401 ? 'AUTH_REQUIRED' : `HTTP_${res.status}`)
        }
        return res.json()
      })
      .then(
        (
          data:
            | { rows?: CustomsTradeRow[]; trade_balance?: TradeBalancePoint[] }
            | CustomsTradeRow[]
            | null,
        ) => {
          if (cancelled) return
          const list = Array.isArray(data) ? data : data?.rows ?? []
          cachedCustomsRows = list
          setRows(list)
          if (!Array.isArray(data) && Array.isArray(data?.trade_balance)) {
            cachedTradeBalance = data.trade_balance
            setTradeBalance(data.trade_balance)
          }
        },
      )
      .catch((err) => {
        if (cancelled) return
        setLoadError(
          err?.message === 'AUTH_REQUIRED'
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để xem dữ liệu hải quan.'
            : 'Không thể tải dữ liệu thống kê xuất nhập khẩu. Vui lòng thử lại.',
        )
        setRows((prev) => prev ?? [])
      })
      .finally(() => {
        if (!cancelled) setIsRefreshing(false)
      })
    return () => {
      cancelled = true
    }
  }, [isLoggedIn, reloadToken])

  const loadFullSnapshot = useCallback(() => {
    setFullLoadError(null)
    setLoadingFull(true)
    fetch('/api/customs-trade?full=1')
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP_${res.status}`)
        }
        return res.json()
      })
      .then(
        (
          data:
            | { rows?: CustomsTradeRow[]; trade_balance?: TradeBalancePoint[] }
            | CustomsTradeRow[]
            | null,
        ) => {
          const list = Array.isArray(data) ? data : data?.rows ?? []
          if (list.length > 0) {
            cachedCustomsRows = list
            setRows(list)
          }
          if (!Array.isArray(data) && Array.isArray(data?.trade_balance) && data.trade_balance.length > 0) {
            cachedTradeBalance = data.trade_balance
            setTradeBalance(data.trade_balance)
          }
        },
      )
      .catch(() => {
        setFullLoadError(
          'Không thể tải gói dữ liệu mở rộng (Tỉnh/Thành & Vận tải). Vui lòng bấm Thử lại.',
        )
      })
      .finally(() => {
        setLoadingFull(false)
      })
  }, [])

  // Lazy-load snapshot đầy đủ khi người dùng chủ động chọn danh mục Tỉnh/Thành hoặc Vận tải ở tab Danh sách
  useEffect(() => {
    if (!isLoggedIn) return
    if ((category === 'province' || category === 'transport') && rows) {
      const hasCategory = rows.some((r) => r.dataset_category === category)
      if (!hasCategory && !loadingFull && !fullLoadError) {
        loadFullSnapshot()
      }
    }
  }, [isLoggedIn, category, rows, loadingFull, fullLoadError, loadFullSnapshot])

  const periodOptions = useMemo(() => {
    if (!rows) return [] as string[]
    const scoped =
      category === 'ALL'
        ? rows
        : rows.filter((r) => (r.dataset_category ?? 'main') === category)
    const keys = Array.from(new Set(scoped.map((r) => `${r.period_date.slice(0, 7)}|${r.period_type}`)))
    return keys.sort().reverse()
  }, [rows, category])

  const latestMonthlyKey = useMemo(() => {
    return (
      periodOptions.find((k) => k.endsWith('|THANG')) ??
      periodOptions.find((k) => k.endsWith('|QUY')) ??
      periodOptions[0] ??
      'ALL'
    )
  }, [periodOptions])

  const resolvedPeriod =
    period === 'AUTO_LATEST' || (period !== 'ALL' && !periodOptions.includes(period))
      ? latestMonthlyKey
      : period

  const filtered = useMemo(() => {
    if (!rows) return []
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (tradeType !== 'ALL' && r.trade_type !== tradeType) return false
      if (category !== 'ALL' && (r.dataset_category ?? 'main') !== category) return false
      if (resolvedPeriod !== 'ALL' && `${r.period_date.slice(0, 7)}|${r.period_type}` !== resolvedPeriod) return false
      if (q && !r.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [rows, tradeType, category, resolvedPeriod, search])

  useEffect(() => {
    setPage(1)
  }, [rows, tradeType, category, resolvedPeriod, search])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const visible = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  )

  // Chỉ tính tổng XK / NK khi người dùng chọn đúng 1 kỳ báo cáo & 1 phân loại duy nhất (tránh cộng đúp KY_1 + KY_2 + THANG + FDI)
  const canSumTotals = resolvedPeriod !== 'ALL' && category !== 'ALL'

  const totals = useMemo(() => {
    if (!canSumTotals) {
      return { xk: null as number | null, nk: null as number | null, count: filtered.length }
    }
    // Deduplicate trước khi cộng (xử lý các dòng trùng tên như Gỗ và sản phẩm gỗ)
    const dedup = new Map<string, CustomsTradeRow>()
    for (const r of filtered) {
      const k = `${r.trade_type}|${r.name?.trim() ?? ''}`
      const existing = dedup.get(k)
      if (!existing) {
        dedup.set(k, r)
      } else {
        const curOfficial = r.status === 'CHINH_THUC'
        const prevOfficial = existing.status === 'CHINH_THUC'
        if (curOfficial && !prevOfficial) {
          dedup.set(k, r)
        } else if (curOfficial === prevOfficial && (r.value_usd ?? 0) > (existing.value_usd ?? 0)) {
          dedup.set(k, r)
        }
      }
    }
    let xk = 0
    let nk = 0
    for (const r of dedup.values()) {
      if (!r.value_usd) continue
      if (r.trade_type === 'EXPORT') xk += r.value_usd
      else nk += r.value_usd
    }
    return { xk, nk, count: filtered.length }
  }, [filtered, canSumTotals])

  const exportFlatListCsv = useCallback(() => {
    if (filtered.length === 0) return
    const headers = [
      'Kỳ báo cáo',
      'Loại',
      'Phân loại',
      'Tên mặt hàng / Chỉ tiêu',
      'ĐVT',
      'Lượng kỳ',
      'Trị giá kỳ (USD)',
      'Trị giá lũy kế (USD)',
      'Trạng thái',
    ]
    const csvRows = filtered.map((r) => [
      fmtPeriod(r),
      r.trade_type === 'EXPORT' ? 'Xuất khẩu' : 'Nhập khẩu',
      CATEGORY_LABEL[r.dataset_category ?? 'main'] ?? (r.dataset_category ?? 'main'),
      r.name,
      r.unit ?? '',
      r.quantity ?? '',
      r.value_usd ?? '',
      r.value_acc ?? '',
      r.status === 'CHINH_THUC' ? 'Chính thức' : 'Sơ bộ',
    ])
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...csvRows.map((row) => row.map(escapeCsvCell).join(',')),
    ]
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hai-quan-xnk-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, [filtered])

  const handleResetFlatList = useCallback(() => {
    setTradeType('ALL')
    setCategory('main')
    setPeriod('AUTO_LATEST')
    setSearch('')
    setFullLoadError(null)
  }, [])

  const selectCls =
    'h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/40'

  const handleSelectCommodityFromTierA = (commodityName: string) => {
    setSelectedCommodityFilter(commodityName)
    handleSwitchViewMode('matrix')
  }

  const handleSwitchToTierA = useCallback(
    (commodityName?: string) => {
      setTierASearchFilter(commodityName?.trim() || null)
      handleSwitchViewMode('tier_a')
    },
    [handleSwitchViewMode],
  )

  if (!rows) {
    if (viewMode === 'matrix' && tradeBalance.length > 0) {
      return (
        <div className="space-y-4">
          <TradeBalanceChart data={tradeBalance} />
          <div className="flex h-36 items-center justify-center rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin text-primary" />
            <span>Đang tải ma trận chi tiết 92 mặt hàng hải quan…</span>
          </div>
        </div>
      )
    }
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin text-primary" />
        <span>Đang tải dữ liệu thống kê xuất nhập khẩu…</span>
      </div>
    )
  }

  if (loadError && rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-10 text-center">
        <p className="text-sm text-muted-foreground">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            cachedCustomsRows = null
            cachedTradeBalance = null
            setRows(null)
            setReloadToken((t) => t + 1)
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
        >
          <RefreshCw className="size-3.5" />
          <span>Tải lại dữ liệu</span>
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* ── CHUYỂN ĐỔI CHẾ ĐỘ XEM (VIEW MODE SWITCHER) ──────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => handleSwitchViewMode('matrix')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
              viewMode === 'matrix'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <LayoutGrid className="size-3.5" />
            <span>Ma trận XNK (TCHQ)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTierASearchFilter(null)
              handleSwitchViewMode('tier_a')
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
              viewMode === 'tier_a'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Building2 className="size-3.5" />
            <span>{TIER_A_STOCKS.length} Mã Niêm Yết Theo Ngành XNK</span>
            <span className="rounded bg-primary/20 px-1.5 py-0.2 text-[10px] font-bold text-primary dark:bg-white/20 dark:text-white">
              {TIER_A_STOCKS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchViewMode('list')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
              viewMode === 'list'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <ListFilter className="size-3.5" />
            <span>Bảng dữ liệu chi tiết (Flat List)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-muted-foreground">
            Nguồn: Tổng cục Hải quan Việt Nam
          </span>
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => {
              preferFullOnReloadRef.current =
                category === 'province' ||
                category === 'transport' ||
                Boolean(rows?.some((r) => r.dataset_category === 'province' || r.dataset_category === 'transport'))
              cachedCustomsRows = null
              cachedTradeBalance = null
              setReloadToken((t) => t + 1)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors disabled:opacity-50 cursor-pointer"
            title="Tải lại dữ liệu hải quan mới nhất từ máy chủ"
          >
            <RefreshCw className={cn('size-3.5 text-primary', isRefreshing && 'animate-spin')} />
            <span>{isRefreshing ? 'Đang tải...' : 'Làm mới'}</span>
          </button>
        </div>
      </div>

      {/* ── CHẾ ĐỘ 1: MA TRẬN THEO THÁNG & BIỂU ĐỒ SO SÁNH (MẶC ĐỊNH) ────────── */}
      {viewMode === 'matrix' && (
        <CustomsCommodityMatrix
          rows={rows}
          tradeBalanceData={tradeBalance}
          initialSearch={selectedCommodityFilter ?? undefined}
          onSwitchToTierA={handleSwitchToTierA}
        />
      )}

      {/* ── CHẾ ĐỘ 2: MÃ NIÊM YẾT THEO NGÀNH XNK (TIER A) ─────────────────────── */}
      {viewMode === 'tier_a' && (
        <TierAStocksViewer
          onSelectCommodity={handleSelectCommodityFromTierA}
          initialTicker={urlTicker}
          initialSearch={tierASearchFilter}
          customsRows={rows}
        />
      )}

      {/* ── CHẾ ĐỘ 3: BẢNG DỮ LIỆU CHI TIẾT (FLAT LIST) ───────────────────────── */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          {fullLoadError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0 text-rose-400" />
                <span>{fullLoadError}</span>
              </div>
              <button
                type="button"
                onClick={loadFullSnapshot}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 font-semibold text-rose-100 hover:bg-rose-500/30 cursor-pointer"
              >
                <RefreshCw className="size-3" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {/* Bộ lọc */}
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-xs lg:flex-row lg:items-center lg:gap-2.5">
            <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mặt hàng…"
                className="h-9 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={tradeType}
                onChange={(e) => setTradeType(e.target.value as typeof tradeType)}
                className={selectCls}
              >
                <option value="ALL">Tất cả loại</option>
                <option value="EXPORT">Xuất khẩu</option>
                <option value="IMPORT">Nhập khẩu</option>
              </select>
              <select
                value={category}
                onChange={(e) => {
                  setFullLoadError(null)
                  setCategory(e.target.value)
                  setPeriod('AUTO_LATEST')
                }}
                className={selectCls}
              >
                <option value="ALL">Tất cả phân loại</option>
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={resolvedPeriod}
                onChange={(e) => setPeriod(e.target.value)}
                className={selectCls}
              >
                <option value="ALL">Tất cả kỳ</option>
                {periodOptions.map((p) => {
                  const [ym, pt] = p.split('|')
                  const [y, m] = ym.split('-')
                  const lbl =
                    pt === 'QUY'
                      ? `Quý ${Math.floor((Number(m) - 1) / 3) + 1}/${y}`
                      : `${PERIOD_LABEL[pt] ?? pt} ${m}/${y}`
                  return (
                    <option key={p} value={p}>
                      {lbl}
                    </option>
                  )
                })}
              </select>

              <button
                type="button"
                onClick={handleResetFlatList}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
                title="Đặt lại bộ lọc về kỳ tháng mới nhất"
              >
                <RotateCcw className="size-3.5" />
                <span>Đặt lại</span>
              </button>

              <button
                type="button"
                onClick={exportFlatListCsv}
                disabled={filtered.length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted/40 transition-colors disabled:opacity-40 cursor-pointer"
                title="Xuất dữ liệu đang lọc ra file CSV"
              >
                <Download className="size-3.5 text-emerald-500" />
                <span>Xuất CSV</span>
              </button>
            </div>
          </div>

          {/* KPI tóm tắt */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-3 shadow-xs">
              <div className="text-xs text-muted-foreground">Tổng XK (kỳ đang chọn)</div>
              <div className="mt-1 font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400">
                {totals.xk != null ? `$${fmtNum(totals.xk)}` : 'Chọn 1 kỳ & 1 phân loại'}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3 shadow-xs">
              <div className="text-xs text-muted-foreground">Tổng NK (kỳ đang chọn)</div>
              <div className="mt-1 font-mono text-base font-semibold text-blue-600 dark:text-blue-400">
                {totals.nk != null ? `$${fmtNum(totals.nk)}` : 'Chọn 1 kỳ & 1 phân loại'}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3 shadow-xs">
              <div className="text-xs text-muted-foreground">Số dòng dữ liệu</div>
              <div className="mt-1 font-mono text-base font-semibold text-foreground">
                {fmtInt(totals.count)} dòng
              </div>
            </div>
          </div>

          {/* Bảng dữ liệu Flat List */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Kỳ báo cáo</th>
                    <th className="px-3 py-2.5">Loại</th>
                    <th className="px-3 py-2.5">Tên chỉ tiêu / Mặt hàng</th>
                    <th className="px-3 py-2.5 text-center">ĐVT</th>
                    <th className="px-3 py-2.5 text-right">Lượng kỳ</th>
                    <th className="px-3 py-2.5 text-right">Trị giá kỳ (USD)</th>
                    <th className="px-3 py-2.5 text-right">Trị giá LK (USD)</th>
                    <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingFull && visible.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        <Loader2 className="mx-auto mb-2 size-5 animate-spin text-primary" />
                        Đang nạp dữ liệu chi tiết theo Tỉnh/Thành và Vận tải…
                      </td>
                    </tr>
                  ) : visible.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        <Inbox className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                        Không có dữ liệu phù hợp với bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    visible.map((r, i) => {
                      const isXk = r.trade_type === 'EXPORT'
                      return (
                        <tr
                          key={`${r.period_date}-${r.period_type}-${r.trade_type}-${r.name}-${i}`}
                          className="hover:bg-muted/40"
                        >
                          <td className="px-3 py-2 font-mono whitespace-nowrap text-foreground">
                            {fmtPeriod(r)}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                                isXk
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
                              )}
                            >
                              {isXk ? 'Xuất khẩu' : 'Nhập khẩu'}
                            </span>
                          </td>
                          <td className="max-w-[260px] truncate px-3 py-2 font-medium text-foreground">
                            {r.name}
                          </td>
                          <td className="px-3 py-2 text-center text-muted-foreground">
                            {r.unit ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-foreground">
                            {fmtNum(r.quantity ?? null)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-medium text-foreground">
                            {fmtNum(r.value_usd ?? null)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                            {fmtNum(r.value_acc ?? null)}
                          </td>

                          <td className="px-3 py-2 text-center">
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 text-[10px]',
                                r.status === 'CHINH_THUC'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                              )}
                            >
                              {r.status === 'CHINH_THUC' ? 'Chính thức' : 'Sơ bộ'}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Phân trang */}
            {pageCount > 1 && (
              <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs">
                <span className="text-muted-foreground">
                  Trang {safePage} / {pageCount} ({fmtInt(filtered.length)} dòng)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-border px-2 py-1 disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= pageCount}
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    className="rounded border border-border px-2 py-1 disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
