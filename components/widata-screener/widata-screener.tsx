'use client'

import { useState, useMemo, useEffect, useRef, useCallback, useDeferredValue } from 'react'
import Link from 'next/link'
import { Crown, X, Loader2, AlertTriangle, RefreshCw } from 'lucide-react'
import type { ScreenerStockItem } from '@/lib/screener-data-service'
import { useAuth } from '@/lib/use-auth'
import { ScreenerTopBar } from './screener-top-bar'
import { ScreenerSavedFiltersPanel } from './screener-saved-filters-panel'
import { ScreenerCriteriaTree } from './screener-criteria-tree'
import { ScreenerConditionsBuilder } from './screener-conditions-builder'
import { ScreenerResultsTable } from './screener-results-table'
import { CustomRatioModal } from './custom-ratio-modal'
import {
  type ActiveCondition,
  type PresetFilter,
  type ScreenerCriterion,
  type CustomRatioConfig,
  CRITERIA_MAP,
  calcCustomRatioValue,
  matchesSectorFilter,
} from './screener-constants'

interface WiDataScreenerProps {
  initialStocks: ScreenerStockItem[]
  initialTotalCount?: number
}

const STORAGE_KEY = 'widata_screener_custom_presets'

function computeInitialRange(
  stocks: ScreenerStockItem[],
  getter: (s: ScreenerStockItem) => number | null,
  fallbackMin: number,
  fallbackMax: number,
  clampToMeta: boolean,
): { min: number; max: number } {
  const vals: number[] = []
  for (const s of stocks) {
    const v = getter(s)
    if (v != null && Number.isFinite(v)) vals.push(v)
  }
  if (vals.length === 0) return { min: fallbackMin, max: fallbackMax }
  vals.sort((a, b) => a - b)

  let low: number
  let high: number
  if (vals.length >= 20) {
    const p2 = vals[Math.floor(vals.length * 0.02)]
    const p98 = vals[Math.min(vals.length - 1, Math.ceil(vals.length * 0.98))]
    low = clampToMeta ? Math.max(fallbackMin, p2) : p2
    high = clampToMeta ? Math.min(fallbackMax, p98) : p98
    if (low >= high) {
      low = vals[0]
      high = vals[vals.length - 1]
    }
  } else {
    low = vals[0]
    high = vals[vals.length - 1]
  }
  return {
    min: Math.floor(low * 100) / 100,
    max: Math.ceil(high * 100) / 100,
  }
}

export function WiDataScreener({ initialStocks, initialTotalCount }: WiDataScreenerProps) {
  const { isVip, loading: authLoading } = useAuth()

  // Toàn bộ dữ liệu cổ phiếu (1.560+ mã) — SSR chỉ nhúng 30 mã vốn hóa lớn nhất để trang nhẹ <200KB
  const [stocks, setStocks] = useState<ScreenerStockItem[]>(initialStocks || [])
  const [loading, setLoading] = useState((initialStocks?.length ?? 0) === 0)
  const [fullPoolLoaded, setFullPoolLoaded] = useState<boolean>(
    () =>
      (initialStocks?.length ?? 0) > 0 &&
      (!initialTotalCount || (initialStocks?.length ?? 0) >= initialTotalCount),
  )
  const [hydratingPool, setHydratingPool] = useState<boolean>(false)
  const [poolError, setPoolError] = useState<string | null>(null)
  const [poolRetryCount, setPoolRetryCount] = useState<number>(0)
  const [vipHydrated, setVipHydrated] = useState(false)
  const [vipPromptLabel, setVipPromptLabel] = useState<string | null>(null)

  // Trạng thái thanh Top Bar
  const [selectedExchange, setSelectedExchange] = useState<string>('')
  const [selectedSector, setSelectedSector] = useState<string>('')
  const [selectedTickers, setSelectedTickers] = useState<string[]>([])
  const [onlyLiquid, setOnlyLiquid] = useState<boolean>(false)
  const [isSavedPanelOpen, setIsSavedPanelOpen] = useState<boolean>(true)
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState<boolean>(true)

  // Trạng thái điều kiện lọc
  const [conditions, setConditions] = useState<ActiveCondition[]>([])
  const [activePresetId, setActivePresetId] = useState<string | null>(null)

  // Trạng thái modal thiết kế tỷ lệ tùy chỉnh
  const [isCustomRatioModalOpen, setIsCustomRatioModalOpen] = useState<boolean>(false)
  const [editingCustomRatio, setEditingCustomRatio] = useState<CustomRatioConfig | null>(null)

  // Bộ lọc cá nhân lưu trong LocalStorage
  const [customPresets, setCustomPresets] = useState<PresetFilter[]>([])

  const tableRef = useRef<HTMLDivElement>(null)

  // Tải bộ lọc cá nhân từ LocalStorage, đọc liên kết chia sẻ (?filter=...) & tự động thu gọn panel phụ trên mobile
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        setCustomPresets(JSON.parse(raw))
      }
    } catch {}

    try {
      const params = new URLSearchParams(window.location.search)
      const sharedFilter = params.get('filter')
      if (sharedFilter) {
        const parsed = JSON.parse(sharedFilter)
        const rawConds: ActiveCondition[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.conditions)
            ? parsed.conditions
            : []

        const validConds = rawConds.filter((c) => {
          if (!c || typeof c.criterionId !== 'string' || typeof c.value1 !== 'number') return false
          return Boolean(c.customRatio || CRITERIA_MAP.has(c.criterionId))
        })

        if (validConds.length > 0) {
          setConditions(validConds)
        }
        if (!Array.isArray(parsed) && parsed) {
          if (typeof parsed.exchange === 'string') setSelectedExchange(parsed.exchange)
          if (typeof parsed.sector === 'string') setSelectedSector(parsed.sector)
          if (Array.isArray(parsed.tickers)) {
            const cleanT = parsed.tickers
              .map((t: any) => String(t).toUpperCase().trim())
              .filter((t: string) => /^[A-Z0-9]{2,8}$/.test(t))
            if (cleanT.length > 0) setSelectedTickers(Array.from(new Set(cleanT)))
          }
          if (parsed.onlyLiquid === true) setOnlyLiquid(true)
        }
      } else {
        // Hỗ trợ liên kết ngắn gọn từ tab Ngành ICB (/bo-loc?sector=...&exchange=...&tickers=...)
        const sectorParam = params.get('sector')
        const exchangeParam = params.get('exchange')
        const tickersParam = params.get('tickers')
        if (sectorParam) setSelectedSector(sectorParam)
        if (exchangeParam && ['HOSE', 'HNX', 'UPCOM'].includes(exchangeParam.toUpperCase())) {
          setSelectedExchange(exchangeParam.toUpperCase())
        }
        if (tickersParam) {
          const cleanT = tickersParam
            .split(',')
            .map((t) => t.toUpperCase().trim())
            .filter((t) => /^[A-Z0-9]{2,8}$/.test(t))
          if (cleanT.length > 0) setSelectedTickers(Array.from(new Set(cleanT)))
        }
      }
    } catch {}

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSavedPanelOpen(false)
      setIsFilterPanelOpen(false)
    }
  }, [])

  // Hợp nhất tải đủ 1.560+ mã (và trường đặc quyền VIP nếu đủ quyền) trong 1 request duy nhất sau khi SSR paint
  useEffect(() => {
    if (authLoading) return
    const needsFullPool = !fullPoolLoaded
    const needsVipUpgrade = isVip && !vipHydrated
    if (!needsFullPool && !needsVipUpgrade) return

    const controller = new AbortController()
    setPoolError(null)
    if (needsFullPool) {
      setHydratingPool(true)
    }

    fetch('/api/screener/stocks', {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) {
          const errBody = await r.json().catch(() => null)
          throw new Error(errBody?.error || `Máy chủ phản hồi lỗi HTTP ${r.status}`)
        }
        return r.json()
      })
      .then((d) => {
        if (controller.signal.aborted) return
        if (!d?.success || !Array.isArray(d.data) || d.data.length === 0) {
          throw new Error(d?.error || 'Không nhận được dữ liệu bộ lọc đầy đủ')
        }
        setStocks(d.data)
        setFullPoolLoaded(true)
        setPoolError(null)
        if (d.isVip || needsVipUpgrade) {
          setVipHydrated(true)
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Lỗi tải dữ liệu cổ phiếu:', err)
          setPoolError(
            err instanceof Error
              ? err.message
              : 'Không thể tải đầy đủ danh sách 1.560+ mã cổ phiếu. Vui lòng thử lại.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
          setHydratingPool(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [authLoading, isVip, fullPoolLoaded, vipHydrated, poolRetryCount])

  // Nếu user không phải VIP nhưng mở link chia sẻ có chứa tiêu chí VIP -> lọc bỏ tiêu chí VIP để tránh 0 kết quả
  useEffect(() => {
    if (authLoading || isVip) return
    setConditions((prev) => {
      const hasVip = prev.some((c) => CRITERIA_MAP.get(c.criterionId)?.isVipOnly)
      if (!hasVip) return prev
      return prev.filter((c) => !CRITERIA_MAP.get(c.criterionId)?.isVipOnly)
    })
  }, [authLoading, isVip])

  // Danh sách các ID chỉ tiêu đang được kích hoạt
  const activeCriterionIds = useMemo(() => {
    return new Set(conditions.map((c) => c.criterionId))
  }, [conditions])

  // Toggle chỉ tiêu từ Cột cây chỉ tiêu (Cột 2)
  const handleToggleCriterion = useCallback(
    (criterion: ScreenerCriterion) => {
      if (criterion.isVipOnly && !isVip) {
        setVipPromptLabel(criterion.label)
        return
      }
      setConditions((prev) => {
        const exists = prev.find((c) => c.criterionId === criterion.id)
        if (exists) {
          // Bỏ chọn chỉ tiêu
          return prev.filter((c) => c.criterionId !== criterion.id)
        } else {
          const range = computeInitialRange(
            stocks,
            criterion.getter,
            criterion.min,
            criterion.max,
            true,
          )
          return [
            ...prev,
            {
              criterionId: criterion.id,
              operator: 'between',
              value1: range.min,
              value2: range.max,
            },
          ]
        }
      })
      setActivePresetId(null)
    },
    [stocks, isVip],
  )

  // Cập nhật giá trị hoặc toán tử của điều kiện
  const handleUpdateCondition = useCallback(
    (criterionId: string, updates: Partial<ActiveCondition>) => {
      setConditions((prev) =>
        prev.map((c) => (c.criterionId === criterionId ? { ...c, ...updates } : c)),
      )
      setActivePresetId(null)
    },
    [],
  )

  // Xóa một điều kiện
  const handleRemoveCondition = useCallback((criterionId: string) => {
    setConditions((prev) => prev.filter((c) => c.criterionId !== criterionId))
    setActivePresetId(null)
  }, [])

  // Đặt lại toàn bộ điều kiện
  const handleResetConditions = useCallback(() => {
    setConditions([])
    setSelectedExchange('')
    setSelectedSector('')
    setSelectedTickers([])
    setOnlyLiquid(false)
    setActivePresetId(null)
  }, [])

  // Tạo & sao chép liên kết chia sẻ bộ lọc hiện tại
  const handleShareCurrentFilter = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false
    const payload = {
      conditions,
      exchange: selectedExchange,
      sector: selectedSector,
      ...(selectedTickers.length > 0 ? { tickers: selectedTickers } : {}),
      ...(onlyLiquid ? { onlyLiquid: true } : {}),
    }
    const encoded = encodeURIComponent(JSON.stringify(payload))
    const url = `${window.location.origin}/bo-loc?filter=${encoded}`
    try {
      await navigator.clipboard.writeText(url)
      return true
    } catch {
      return false
    }
  }, [conditions, selectedExchange, selectedSector, selectedTickers, onlyLiquid])

  // Chọn bộ lọc mẫu (Gợi ý, Cá nhân, Cộng đồng) — luôn đồng bộ sạch Sàn/Ngành/Mã CK
  const handleSelectPreset = useCallback(
    (preset: PresetFilter) => {
      const nextConditions = isVip
        ? [...preset.conditions]
        : preset.conditions.filter((c) => !CRITERIA_MAP.get(c.criterionId)?.isVipOnly)

      setConditions(nextConditions)
      setSelectedExchange(preset.exchange || '')
      setSelectedSector(preset.sector || '')
      setSelectedTickers([])
      setActivePresetId(preset.id)
    },
    [isVip],
  )

  // Lưu bộ lọc vào tab Cá nhân
  const handleSavePreset = useCallback(
    (name: string) => {
      const newPreset: PresetFilter = {
        id: `custom-${Date.now()}`,
        name,
        description: `Bộ lọc cá nhân gồm ${conditions.length} điều kiện tùy chỉnh`,
        category: 'ca_nhan',
        icon: '⭐',
        conditions: [...conditions],
        exchange: selectedExchange,
        sector: selectedSector,
      }

      setCustomPresets((prev) => {
        const next = [newPreset, ...prev]
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        } catch {}
        return next
      })

      setActivePresetId(newPreset.id)
    },
    [conditions, selectedExchange, selectedSector],
  )

  // Xóa bộ lọc cá nhân
  const handleDeleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => {
      const next = prev.filter((p) => p.id !== id)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }, [])

  // Lưu hoặc cập nhật tỷ lệ BCTC tự thiết kế
  const handleSaveCustomRatio = useCallback(
    (config: CustomRatioConfig) => {
      const range = computeInitialRange(
        stocks,
        (s) => calcCustomRatioValue(s, config),
        0,
        config.unit === 'Tỷ VND' ? 50000 : 10,
        false,
      )

      setConditions((prev) => {
        const existingIndex = prev.findIndex((c) => c.criterionId === config.id)
        if (existingIndex >= 0) {
          const next = [...prev]
          next[existingIndex] = {
            ...next[existingIndex],
            operator: 'between',
            value1: range.min,
            value2: range.max,
            customRatio: config,
          }
          return next
        }
        return [
          ...prev,
          {
            criterionId: config.id,
            operator: 'between',
            value1: range.min,
            value2: range.max,
            customRatio: config,
          },
        ]
      })
      setActivePresetId(null)
    },
    [stocks],
  )

  // Cuộn tới bảng kết quả khi bấm Lọc dữ liệu
  const handleRunFilter = useCallback(() => {
    if (tableRef.current) {
      tableRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  // Chọn/bỏ chọn mã chứng khoán cụ thể
  const handleToggleTicker = useCallback((ticker: string) => {
    setSelectedTickers((prev) => {
      if (prev.includes(ticker)) return prev.filter((t) => t !== ticker)
      return [...prev, ticker]
    })
  }, [])

  // Bỏ chọn tất cả mã
  const handleClearTickers = useCallback(() => {
    setSelectedTickers([])
  }, [])

  // Dùng Concurrent React useDeferredValue để Main Thread luôn đạt 120 FPS mượt mà khi kéo thanh trượt
  const deferredConditions = useDeferredValue(conditions)
  const deferredExchange = useDeferredValue(selectedExchange)
  const deferredSector = useDeferredValue(selectedSector)
  const deferredTickers = useDeferredValue(selectedTickers)
  const deferredOnlyLiquid = useDeferredValue(onlyLiquid)

  // Thuật toán LỌC DỮ LIỆU siêu tốc (Compiled filter matchers)
  const filteredStocks = useMemo(() => {
    // Fast path: khi không có điều kiện nào kích hoạt, trả về toàn bộ stocks ngay lập tức
    if (
      !deferredExchange &&
      !deferredSector &&
      deferredTickers.length === 0 &&
      !deferredOnlyLiquid &&
      deferredConditions.length === 0
    ) {
      return stocks
    }

    const tickerSet = deferredTickers.length > 0 ? new Set(deferredTickers) : null

    // Pre-compile matchers một lần duy nhất trước khi duyệt 1.500+ cổ phiếu
    const compiledConditions = deferredConditions.map((cond) => {
      const getter = cond.customRatio
        ? ((s: ScreenerStockItem) => calcCustomRatioValue(s, cond.customRatio!))
        : CRITERIA_MAP.get(cond.criterionId)?.getter || null

      const v1 = cond.value1
      const v2 = cond.value2 ?? cond.value1
      const minV = Math.min(v1, v2)
      const maxV = Math.max(v1, v2)

      return {
        getter,
        op: cond.operator,
        v1,
        minV,
        maxV,
      }
    })

    return stocks.filter((stock) => {
      // 1. Sàn
      if (deferredExchange && stock.exchange !== deferredExchange) {
        return false
      }

      // 2. Ngành (khớp chuẩn ICB)
      if (deferredSector && !matchesSectorFilter(stock, deferredSector)) {
        return false
      }

      // 3. Ticker
      if (tickerSet && !tickerSet.has(stock.ticker)) {
        return false
      }

      // 3b. Lọc nhanh thanh khoản >= 50.000 cp/phiên (TB 20 phiên)
      if (deferredOnlyLiquid && (stock.volume20d == null || stock.volume20d < 50_000)) {
        return false
      }

      // 4. Các điều kiện chỉ tiêu đã biên dịch sẵn
      for (let i = 0; i < compiledConditions.length; i++) {
        const c = compiledConditions[i]
        if (!c.getter) continue

        const val = c.getter(stock)
        if (val == null || isNaN(val)) {
          return false
        }

        switch (c.op) {
          case 'gt':
            if (val < c.v1) return false
            break
          case 'lt':
            if (val > c.v1) return false
            break
          case 'between':
            if (val < c.minV || val > c.maxV) return false
            break
          case 'eq':
            if (Math.abs(val - c.v1) > 0.05) return false
            break
        }
      }

      return true
    })
  }, [stocks, deferredExchange, deferredSector, deferredTickers, deferredOnlyLiquid, deferredConditions])

  const allTickerOptions = useMemo(() => {
    return stocks.map((s) => ({ ticker: s.ticker, name: s.name }))
  }, [stocks])

  const hasActiveFilter = Boolean(
    deferredExchange ||
      deferredSector ||
      deferredTickers.length > 0 ||
      deferredOnlyLiquid ||
      deferredConditions.length > 0,
  )
  const effectiveMatchingCount =
    !fullPoolLoaded && !hasActiveFilter && initialTotalCount
      ? initialTotalCount
      : filteredStocks.length

  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-foreground">
      {/* 1. TOP BAR: Lọc Sàn, Ngành, Mã CK, Bật/Tắt Bộ lọc gợi ý & cá nhân, Ẩn/Hiện Bộ lọc */}
      <ScreenerTopBar
        selectedExchange={selectedExchange}
        onChangeExchange={setSelectedExchange}
        selectedSector={selectedSector}
        onChangeSector={setSelectedSector}
        selectedTickers={selectedTickers}
        onToggleTicker={handleToggleTicker}
        onClearTickers={handleClearTickers}
        allTickers={allTickerOptions}
        onlyLiquid={onlyLiquid}
        onToggleOnlyLiquid={() => setOnlyLiquid((prev) => !prev)}
        isSavedPanelOpen={isSavedPanelOpen}
        onToggleSavedPanel={() => setIsSavedPanelOpen((prev) => !prev)}
        savedCount={customPresets.length}
        totalCount={effectiveMatchingCount}
        isFilterPanelOpen={isFilterPanelOpen}
        onToggleFilterPanel={() => setIsFilterPanelOpen((prev) => !prev)}
      />

      {/* 2. KHU VỰC THIẾT LẬP BỘ LỌC (CÂY CHỈ TIÊU TRÁI -> KHUNG ĐIỀU KIỆN GIỮA -> BỘ LỌC MẪU & CÁ NHÂN PHẢI) */}
      {isFilterPanelOpen && (
        <div className="flex flex-col lg:flex-row border-b border-white/10 bg-[#0f1218] shrink-0 h-auto lg:h-[450px]">
          {/* CỘT 1 (BÊN TRÁI): CÂY CHỈ TIÊU LỌC */}
          <aside className="w-full shrink-0 border-b border-white/10 lg:w-[380px] xl:w-[420px] lg:border-b-0 lg:border-r overflow-hidden">
            <ScreenerCriteriaTree
              activeCriterionIds={activeCriterionIds}
              onToggleCriterion={handleToggleCriterion}
              isVip={isVip}
              onRequireVip={(label) => setVipPromptLabel(label)}
              onOpenCustomRatioModal={() => {
                setEditingCustomRatio(null)
                setIsCustomRatioModalOpen(true)
              }}
            />
          </aside>

          {/* CỘT 2 (Ở GIỮA): KHUNG THIẾT LẬP ĐIỀU KIỆN & THANH TRƯỢT */}
          <div className="flex-1 min-w-0 overflow-y-auto p-4 border-b border-white/10 lg:border-b-0 lg:border-r">
            <ScreenerConditionsBuilder
              conditions={conditions}
              stocks={stocks}
              onUpdateCondition={handleUpdateCondition}
              onRemoveCondition={handleRemoveCondition}
              onResetConditions={handleResetConditions}
              onSavePreset={handleSavePreset}
              onShareFilter={handleShareCurrentFilter}
              onRunFilter={handleRunFilter}
              onOpenCustomRatioModal={() => {
                setEditingCustomRatio(null)
                setIsCustomRatioModalOpen(true)
              }}
              onEditCustomRatio={(cfg) => {
                setEditingCustomRatio(cfg)
                setIsCustomRatioModalOpen(true)
              }}
              matchingCount={effectiveMatchingCount}
              hasAnyFilter={Boolean(
                selectedExchange ||
                  selectedSector ||
                  selectedTickers.length > 0 ||
                  onlyLiquid ||
                  conditions.length > 0,
              )}
            />
          </div>

          {/* CỘT 3 (BÊN PHẢI): BỘ LỌC GỢI Ý & CÁ NHÂN */}
          {isSavedPanelOpen && (
            <aside className="w-full shrink-0 lg:w-64 xl:w-72 overflow-y-auto bg-[#141822]">
              <ScreenerSavedFiltersPanel
                customPresets={customPresets}
                activePresetId={activePresetId}
                onSelectPreset={handleSelectPreset}
                onDeleteCustomPreset={handleDeleteCustomPreset}
              />
            </aside>
          )}
        </div>
      )}

      {/* 3. BẢNG KẾT QUẢ LỌC CỔ PHIẾU (RỘNG TOÀN MÀN HÌNH - FULL WIDTH) */}
      <div ref={tableRef} className="w-full p-4 bg-[#0f1218] flex-1 space-y-3">
        {poolError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="size-4 shrink-0 text-amber-400" />
              <span className="truncate">
                Chưa tải đủ toàn bộ danh sách cổ phiếu ({poolError}). Đang hiển thị tạm {stocks.length} mã.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPoolRetryCount((c) => c + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className="size-3.5" />
              <span>Thử tải lại</span>
            </button>
          </div>
        )}
        {loading ? (
          <div className="flex h-64 items-center justify-center gap-2.5 rounded-xl border border-white/10 bg-[#161a23] text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>Đang tải dữ liệu bộ lọc 1.560+ mã cổ phiếu...</span>
          </div>
        ) : (
          <ScreenerResultsTable
            stocks={filteredStocks}
            conditions={conditions}
            isFilterPanelOpen={isFilterPanelOpen}
            onToggleFilterPanel={() => setIsFilterPanelOpen((prev) => !prev)}
            displayTotalCount={!fullPoolLoaded && !hasActiveFilter ? initialTotalCount : undefined}
            isHydratingPool={hydratingPool}
          />
        )}
      </div>

      {/* 4. MODAL THIẾT KẾ TỶ LỆ BCTC TÙY CHỈNH */}
      <CustomRatioModal
        isOpen={isCustomRatioModalOpen}
        onClose={() => setIsCustomRatioModalOpen(false)}
        onSaveRatio={handleSaveCustomRatio}
        editingConfig={editingCustomRatio}
      />

      {/* 5. MODAL THÔNG BÁO ĐẶC QUYỀN VIP CHO CÁC CHỈ TIÊU ĐỘC QUYỀN (KTPL / P/E SAU KTPL / ĐIỂM 360°) */}
      {vipPromptLabel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setVipPromptLabel(null)}
        >
          <div
            className="relative w-full max-w-md rounded-xl border border-amber-500/30 bg-[#161b26] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setVipPromptLabel(null)}
              className="absolute right-3 top-3 rounded-lg p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground"
            >
              <X className="size-4" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 border border-amber-400/30">
                <Crown className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Chỉ tiêu độc quyền Hội viên VIP</h3>
                <p className="text-[11px] text-amber-300 font-medium">{vipPromptLabel}</p>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              Bộ chỉ số <strong>P/E thực tế sau Quỹ KTPL</strong>, <strong>Tỷ lệ trích ngoài cổ đông</strong> và{' '}
              <strong>Điểm đánh giá AI 360°</strong> được tổng hợp từ Nghị quyết ĐHĐCĐ và hệ thống chấm điểm chuyên sâu, dành riêng cho Hội viên VIP.
            </p>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setVipPromptLabel(null)}
                className="h-8 rounded-lg border border-white/10 px-3 text-xs font-medium text-muted-foreground hover:bg-white/10 hover:text-foreground cursor-pointer"
              >
                Để sau
              </button>
              <Link
                href="/nang-cap"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-bold text-black hover:bg-amber-400 transition-colors"
              >
                <Crown className="size-3.5" />
                <span>Nâng cấp VIP</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
