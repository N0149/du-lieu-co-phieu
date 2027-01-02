'use client'

import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  BarChart3,
  TrendingUp,
  RefreshCw,
  CheckCircle2,
  Download,
  AlertTriangle,
  Award,
  Scale,
  X,
  Layers,
  Wallet,
  LineChart as LineChartIcon,
} from 'lucide-react'
import { FundSummaryCards } from '@/components/funds/fund-summary-cards'
import { FundFilters, type FundPresetKey } from '@/components/funds/fund-filters'
import { FundTable } from '@/components/funds/fund-table'
import { FundDetailModal } from '@/components/funds/fund-detail-modal'
import { FundNavChart } from '@/components/funds/fund-nav-chart'
import { useAuth } from '@/lib/use-auth'
import { fmtNum, fmtPct } from '@/lib/format'
import type {
  FundCategory,
  Fund,
  FundHolding,
  StockHoldingStats,
  IndustryHoldingStats,
  FundSnapshotData,
} from '@/lib/funds-types'

interface FundDashboardProps {
  initialData?: FundSnapshotData
}

const VALID_CATEGORIES = new Set<string>(['all', 'equity', 'bond', 'balanced'])

function escapeCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value)
  return `"${s.replace(/"/g, '""')}"`
}

function isStockHolding(h: FundHolding): boolean {
  if (h.assetType === 'bond') return false
  if (h.assetType === 'stock') return true
  const sym = (h.symbol || '').trim().toUpperCase()
  return /^[A-Z]{3}$/.test(sym) && h.industry !== 'Trái phiếu'
}

function returnColorClass(
  val: number | null | undefined,
  positiveClass = 'text-emerald-400',
): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'text-[#8B949E]'
  return val >= 0 ? positiveClass : 'text-rose-400'
}

function avgMetric(list: Fund[], field: 'ytdReturn' | 'return1Y' | 'return3Y'): number | null {
  const vals = list
    .map((f) => f[field])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (vals.length === 0) return null
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
}

export function FundDashboard({ initialData }: FundDashboardProps) {
  const { isAdmin } = useAuth()
  const searchParams = useSearchParams()
  const tableSectionRef = useRef<HTMLElement>(null)
  const compareSectionRef = useRef<HTMLElement>(null)

  const hasInitial = Boolean(initialData?.funds && initialData.funds.length > 0)

  const [funds, setFunds] = useState<Fund[]>(initialData?.funds ?? [])
  const [topStocks, setTopStocks] = useState<StockHoldingStats[]>(initialData?.topStocks ?? [])
  const [topIndustries, setTopIndustries] = useState<IndustryHoldingStats[]>(
    initialData?.topIndustries ?? [],
  )
  const [issuers, setIssuers] = useState<string[]>(initialData?.issuers ?? ['Tất cả tổ chức'])
  const [formattedDate, setFormattedDate] = useState<string>(
    initialData?.formattedDate ?? (initialData?.funds?.[0]?.navDate || ''),
  )

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(!hasInitial)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshError, setRefreshError] = useState<string | null>(null)

  const urlCat = searchParams.get('category') || 'all'
  const urlQ = searchParams.get('q') || ''
  const urlStock = searchParams.get('stock')?.trim().toUpperCase() || null
  const urlIndustry = searchParams.get('industry')?.trim() || null

  const [selectedCategory, setSelectedCategory] = useState<FundCategory | 'all'>(() =>
    VALID_CATEGORIES.has(urlCat) ? (urlCat as FundCategory | 'all') : 'all',
  )
  const [selectedIssuer, setSelectedIssuer] = useState<string>('Tất cả tổ chức')
  const [selectedIndustry, setSelectedIndustry] = useState<string | null>(urlIndustry)
  const [selectedStock, setSelectedStock] = useState<string | null>(urlStock)
  const [selectedPreset, setSelectedPreset] = useState<FundPresetKey>('none')
  const [searchQuery, setSearchQuery] = useState<string>(urlQ)
  const [activeFund, setActiveFund] = useState<Fund | null>(null)

  // Head-to-head fund comparison state
  const [compareCode1, setCompareCode1] = useState<string>('')
  const [compareCode2, setCompareCode2] = useState<string>('')
  const [showCompareChart, setShowCompareChart] = useState<boolean>(false)
  const nextCompareSlotRef = useRef<1 | 2>(2)

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [refreshSuccess, setRefreshSuccess] = useState(false)
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
    }
  }, [])

  const scheduleHideRefreshSuccess = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
    refreshTimerRef.current = setTimeout(() => setRefreshSuccess(false), 4000)
  }, [])

  // Nhận diện giai đoạn đầu năm mới khi toàn bộ quỹ có YTD = 0% để tự chuyển ưu tiên sang 1 Năm
  const isYtdInactive = useMemo(() => {
    if (funds.length === 0) return false
    const numericYtd = funds.filter(
      (f) => typeof f.ytdReturn === 'number' && Number.isFinite(f.ytdReturn),
    )
    if (numericYtd.length === 0) return true
    return numericYtd.every((f) => Math.abs(f.ytdReturn as number) < 0.005)
  }, [funds])

  const applySnapshot = useCallback((d: FundSnapshotData) => {
    setFunds(d.funds)
    setTopStocks(d.topStocks ?? [])
    setTopIndustries(d.topIndustries ?? [])
    setIssuers(d.issuers ?? ['Tất cả tổ chức'])
    setFormattedDate(d.formattedDate ?? (d.funds?.[0]?.navDate || ''))
  }, [])

  const fetchFundsFromApi = useCallback(async () => {
    setLoadError(null)
    setIsInitialLoading(true)
    try {
      const res = await fetch('/api/funds', { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.success || !json?.data) {
        throw new Error(json?.error || `Máy chủ trả về mã lỗi ${res.status}`)
      }
      applySnapshot(json.data as FundSnapshotData)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải dữ liệu quỹ mở.')
    } finally {
      setIsInitialLoading(false)
    }
  }, [applySnapshot])

  useEffect(() => {
    if (hasInitial) return
    fetchFundsFromApi()
  }, [hasInitial, fetchFundsFromApi])

  // Khởi tạo mặc định 2 quỹ cổ phiếu dẫn đầu (ưu tiên 1Y nếu đầu năm YTD = 0 và ưu tiên quỹ đã có danh mục)
  useEffect(() => {
    if (funds.length < 2 || (compareCode1 && compareCode2)) return
    const rankScore = (f: Fund) => {
      const primary = isYtdInactive ? (f.return1Y ?? f.return3Y ?? -999) : (f.ytdReturn ?? -999)
      const secondary = f.return1Y ?? f.return3Y ?? -999
      return {
        hasHoldings: f.holdings.length > 0 ? 1 : 0,
        primary,
        secondary,
      }
    }
    const equitySorted = [...funds]
      .filter((f) => f.category === 'equity')
      .sort((a, b) => {
        const ra = rankScore(a)
        const rb = rankScore(b)
        return rb.hasHoldings - ra.hasHoldings || rb.primary - ra.primary || rb.secondary - ra.secondary
      })
    const fallbackList = equitySorted.length >= 2 ? equitySorted : funds
    if (!compareCode1 && fallbackList[0]) setCompareCode1(fallbackList[0].code)
    if (!compareCode2 && fallbackList[1]) setCompareCode2(fallbackList[1].code)
  }, [funds, compareCode1, compareCode2, isYtdInactive])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (selectedCategory === 'all') url.searchParams.delete('category')
    else url.searchParams.set('category', selectedCategory)
    if (!searchQuery.trim()) url.searchParams.delete('q')
    else url.searchParams.set('q', searchQuery.trim())
    if (!selectedStock) url.searchParams.delete('stock')
    else url.searchParams.set('stock', selectedStock)
    if (!selectedIndustry) url.searchParams.delete('industry')
    else url.searchParams.set('industry', selectedIndustry)
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [selectedCategory, searchQuery, selectedStock, selectedIndustry])

  const handleRefresh = async () => {
    if (isRefreshing) return
    setIsRefreshing(true)
    setRefreshSuccess(false)
    setRefreshError(null)
    try {
      if (isAdmin) {
        const res = await fetch('/api/sync-funds', { method: 'POST' })
        const json = await res.json().catch(() => ({}))
        if (res.ok) {
          const d = (json.snapshot || json.data) as FundSnapshotData
          if (d && Array.isArray(d.funds) && d.funds.length > 0) {
            applySnapshot(d)
            setLoadError(null)
            setRefreshSuccess(true)
            scheduleHideRefreshSuccess()
            return
          }
        } else {
          setRefreshError(json?.error || `Đồng bộ Fmarket thất bại (mã ${res.status}).`)
          return
        }
      }

      const getRes = await fetch('/api/funds', { cache: 'no-store' })
      const getJson = await getRes.json().catch(() => ({}))
      if (getRes.ok && getJson?.data) {
        applySnapshot(getJson.data as FundSnapshotData)
        setLoadError(null)
        setRefreshSuccess(true)
        scheduleHideRefreshSuccess()
      } else {
        setRefreshError(getJson?.error || `Không thể làm mới dữ liệu quỹ mở (mã ${getRes.status}).`)
      }
    } catch {
      setRefreshError('Mất kết nối tới máy chủ. Vui lòng thử lại sau vài giây.')
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleFilterByStock = useCallback((symbol: string) => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSelectedIndustry(null)
    setSearchQuery('')
    setSelectedStock(symbol.trim().toUpperCase())
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleFilterByIndustry = useCallback((industry: string) => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSelectedStock(null)
    setSearchQuery('')
    setSelectedIndustry(industry)
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleResetFilters = useCallback(() => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSelectedIndustry(null)
    setSelectedStock(null)
    setSelectedPreset('none')
    setSearchQuery('')
  }, [])

  const handlePinCompare = useCallback(
    (fund: Fund) => {
      if (fund.code === compareCode1 || fund.code === compareCode2) {
        compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
      if (nextCompareSlotRef.current === 1) {
        setCompareCode1(fund.code)
        nextCompareSlotRef.current = 2
      } else {
        setCompareCode2(fund.code)
        nextCompareSlotRef.current = 1
      }
      compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    [compareCode1, compareCode2],
  )

  // Category KPI Statistics & Smart Money Cash Ratio
  const categoryStats = useMemo(() => {
    const equity = funds.filter((f) => f.category === 'equity')
    const bond = funds.filter((f) => f.category === 'bond')
    const balanced = funds.filter((f) => f.category === 'balanced')

    const totalAumBillion = Number(
      funds.reduce((sum, f) => sum + (f.aumBillionVnd && f.aumBillionVnd > 0 ? f.aumBillionVnd : 0), 0).toFixed(0),
    )

    const equityWithCash = equity.filter(
      (f) => typeof f.cashPercent === 'number' && Number.isFinite(f.cashPercent),
    )
    const equityAvgCash =
      equityWithCash.length > 0
        ? Number(
            (
              equityWithCash.reduce((s, f) => s + (f.cashPercent as number), 0) /
              equityWithCash.length
            ).toFixed(1),
          )
        : null
    const equityWithStock = equity.filter(
      (f) => typeof f.stockPercent === 'number' && Number.isFinite(f.stockPercent),
    )
    const equityAvgStock =
      equityWithStock.length > 0
        ? Number(
            (
              equityWithStock.reduce((s, f) => s + (f.stockPercent as number), 0) /
              equityWithStock.length
            ).toFixed(1),
          )
        : null
    const highCashEquityCount = equityWithCash.filter((f) => (f.cashPercent as number) >= 15).length

    const topPrimary = isYtdInactive
      ? [...funds]
          .filter((f) => typeof f.return1Y === 'number' && Number.isFinite(f.return1Y))
          .sort(
            (a, b) =>
              (b.return1Y ?? -999) - (a.return1Y ?? -999) ||
              (b.return3Y ?? -999) - (a.return3Y ?? -999),
          )[0] ?? null
      : [...funds]
          .filter((f) => typeof f.ytdReturn === 'number' && Number.isFinite(f.ytdReturn))
          .sort(
            (a, b) =>
              (b.ytdReturn ?? -999) - (a.ytdReturn ?? -999) ||
              (b.return1Y ?? -999) - (a.return1Y ?? -999),
          )[0] ?? null
    const top3Y = [...funds]
      .filter((f) => typeof f.return3Y === 'number' && Number.isFinite(f.return3Y))
      .sort(
        (a, b) =>
          (b.return3Y ?? -999) - (a.return3Y ?? -999) ||
          (b.return1Y ?? -999) - (a.return1Y ?? -999),
      )[0] ?? null

    return {
      equity: { count: equity.length, ytd: avgMetric(equity, 'ytdReturn'), r1y: avgMetric(equity, 'return1Y') },
      bond: { count: bond.length, ytd: avgMetric(bond, 'ytdReturn'), r1y: avgMetric(bond, 'return1Y') },
      balanced: { count: balanced.length, ytd: avgMetric(balanced, 'ytdReturn'), r1y: avgMetric(balanced, 'return1Y') },
      totalAumBillion,
      equityAvgCash,
      equityAvgStock,
      equityCashSampleCount: equityWithCash.length,
      highCashEquityCount,
      topPrimary,
      top3Y,
    }
  }, [funds, isYtdInactive])

  const filteredFunds = useMemo(() => {
    return funds.filter((fund) => {
      if (selectedCategory !== 'all' && fund.category !== selectedCategory) return false
      if (selectedIssuer !== 'Tất cả tổ chức' && fund.issuer !== selectedIssuer) return false
      if (selectedPreset === 'large_aum' && !(fund.aumBillionVnd != null && fund.aumBillionVnd >= 500)) {
        return false
      }
      if (
        selectedPreset === 'low_fee' &&
        !(fund.managementFee != null && fund.managementFee > 0 && fund.managementFee <= 1.5)
      ) {
        return false
      }
      if (selectedPreset === 'high_cash' && !(fund.cashPercent != null && fund.cashPercent >= 15)) {
        return false
      }
      if (selectedPreset === 'outperform_3y' && !(fund.return3Y != null && fund.return3Y >= 30)) {
        return false
      }
      if (selectedStock) {
        const matchExactStock = fund.holdings.some(
          (h) => isStockHolding(h) && h.symbol.trim().toUpperCase() === selectedStock,
        )
        if (!matchExactStock) return false
      }
      if (selectedIndustry) {
        const target = selectedIndustry.toLowerCase().trim()
        const hasIndustriesField = Array.isArray(fund.industries)
        const matchInd = hasIndustriesField
          ? fund.industries!.some((ind) => ind.industry.toLowerCase().trim() === target)
          : fund.holdings.some((h) => (h.industry || '').toLowerCase().trim() === target)
        if (!matchInd) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchCode = fund.code.toLowerCase().includes(q)
        const matchName = fund.name.toLowerCase().includes(q)
        const matchIssuer =
          fund.issuer.toLowerCase().includes(q) ||
          (fund.issuerFullName || '').toLowerCase().includes(q)
        const matchHolding = fund.holdings.some(
          (h) =>
            h.symbol.toLowerCase().includes(q) ||
            h.name.toLowerCase().includes(q) ||
            (h.industry || '').toLowerCase().includes(q),
        )
        if (!matchCode && !matchName && !matchIssuer && !matchHolding) return false
      }
      return true
    })
  }, [funds, selectedCategory, selectedIssuer, selectedPreset, selectedStock, selectedIndustry, searchQuery])

  // Head-to-head comparison objects & common holdings
  const compFund1 = useMemo(
    () => funds.find((f) => f.code === compareCode1) || funds[0] || null,
    [funds, compareCode1],
  )
  const compFund2 = useMemo(
    () => funds.find((f) => f.code === compareCode2) || funds[1] || null,
    [funds, compareCode2],
  )
  const commonHoldings = useMemo(() => {
    if (!compFund1 || !compFund2 || compFund1.code === compFund2.code) return []
    const set2 = new Map(
      compFund2.holdings
        .filter((h) => isStockHolding(h))
        .map((h) => [h.symbol.trim().toUpperCase(), h.weight]),
    )
    return compFund1.holdings
      .filter((h) => isStockHolding(h) && set2.has(h.symbol.trim().toUpperCase()))
      .map((h) => {
        const sym = h.symbol.trim().toUpperCase()
        return { symbol: sym, w1: h.weight, w2: set2.get(sym) ?? 0 }
      })
  }, [compFund1, compFund2])

  const exportCsv = useCallback(() => {
    if (filteredFunds.length === 0) return
    const headers = [
      'Mã quỹ',
      'Tên quỹ',
      'Loại quỹ',
      'Tổ chức quản lý',
      'NAV gần nhất (VNĐ)',
      'Ngày NAV',
      'Quy mô AUM (tỷ VNĐ)',
      'Cổ phiếu (%)',
      'Tiền mặt (%)',
      '1 Tháng (%)',
      '3 Tháng (%)',
      '6 Tháng (%)',
      'YTD (%)',
      '1 Năm (%)',
      '3 Năm (%)',
      'CAGR 3Y (%/năm)',
      '5 Năm (%)',
      'Từ khi lập (%)',
      'Phí quản lý (%/năm)',
      'Mức rủi ro',
      'Top Holdings',
    ]
    const catLabel = (c: FundCategory) =>
      c === 'equity' ? 'Cổ phiếu' : c === 'bond' ? 'Trái phiếu' : 'Cân bằng'

    const rows = filteredFunds.map((f) => [
      f.code,
      f.name,
      catLabel(f.category),
      f.issuer,
      f.nav,
      f.navDate,
      f.aumBillionVnd ?? '',
      f.stockPercent ?? '',
      f.cashPercent ?? '',
      f.return1M ?? '',
      f.return3M ?? '',
      f.return6M ?? '',
      f.ytdReturn ?? '',
      f.return1Y ?? '',
      f.return3Y ?? '',
      f.cagr3Y ?? '',
      f.return5Y ?? '',
      f.returnInception ?? '',
      f.managementFee ?? '',
      f.riskLevel ?? '',
      f.holdings
        .slice(0, 5)
        .map((h) => `${h.symbol}(${h.weight}%)`)
        .join('; '),
    ])
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ]
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `quy-mo-viet-nam-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, [filteredFunds])

  const top1Industry = topIndustries[0] || { industry: 'Ngân hàng', avgWeight: 25 }
  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedIssuer !== 'Tất cả tổ chức' ||
    selectedPreset !== 'none' ||
    Boolean(selectedIndustry) ||
    Boolean(selectedStock) ||
    Boolean(searchQuery.trim())

  if (isInitialLoading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-2xl border border-white/8 bg-[#181C26] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-white/8 bg-[#181C26] animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-2xl border border-white/8 bg-[#181C26] animate-pulse" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {(loadError || refreshError) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-rose-400" />
            <span>
              <strong>Không thể cập nhật dữ liệu Quỹ Mở:</strong> {loadError || refreshError}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadError ? fetchFundsFromApi : handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 border border-rose-400/40 px-3 py-1 font-bold text-rose-100 hover:bg-rose-500/30 transition-colors cursor-pointer"
            >
              <RefreshCw className="size-3" />
              <span>Thử lại</span>
            </button>
            {refreshError && !loadError && (
              <button
                type="button"
                onClick={() => setRefreshError(null)}
                className="rounded px-1.5 py-1 text-rose-300 hover:text-white cursor-pointer"
                aria-label="Đóng thông báo lỗi"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header section */}
      <div className="flex flex-col gap-4 border-b border-white/8 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-400 border border-blue-500/20">
              <BarChart3 className="size-3.5" />
              Smart Money Tracker
            </span>
            <span className="text-xs text-[#8B949E]">
              {funds.length} Quỹ Mở • Dữ liệu cập nhật {formattedDate}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-[#F0F3F6] sm:text-3xl">
            Quỹ Đầu Tư Mở
          </h1>
          <p className="mt-1 text-sm text-[#9EACB9]">
            Bóc tách khẩu vị đầu tư và danh mục nắm giữ của các định chế tài chính &amp; quỹ mở hàng đầu tại Việt Nam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredFunds.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#181C26] px-3.5 py-2 text-xs font-medium text-[#D0D7DE] transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40 cursor-pointer"
            title="Xuất danh sách quỹ mở đang lọc ra file CSV"
          >
            <Download className="size-3.5 text-emerald-400" />
            <span>Xuất CSV</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#181C26] px-3.5 py-2 text-xs font-medium text-[#D0D7DE] transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50 cursor-pointer"
            title={
              isAdmin
                ? 'Đồng bộ dữ liệu NAV và danh mục mới nhất từ Fmarket'
                : 'Tải lại dữ liệu mới nhất từ máy chủ'
            }
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin text-blue-400' : 'text-[#8B949E]'}`} />
            <span>{isRefreshing ? 'Đang cập nhật...' : isAdmin ? 'Đồng bộ Fmarket' : 'Làm mới dữ liệu'}</span>
          </button>

          {refreshSuccess && (
            <div className="flex items-center gap-1 text-xs text-emerald-400 animate-in fade-in duration-200">
              <CheckCircle2 className="size-3.5" />
              <span>Đã cập nhật mới nhất</span>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#181C26] px-3.5 py-2">
            <TrendingUp className="size-4 text-emerald-400" />
            <div className="text-left">
              <div className="text-[10px] uppercase tracking-wider text-[#8B949E]">
                Tỷ trọng {top1Industry.industry}
              </div>
              <div className="font-mono text-sm font-bold text-emerald-400">
                {top1Industry.avgWeight.toFixed(2)}% Top 1
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dải KPI Hiệu Suất Bình Quân Theo Nhóm Quỹ */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'equity' as const,
              label: 'Quỹ Cổ Phiếu',
              stats: categoryStats.equity,
              hoverBorder: 'hover:border-emerald-500/40',
              activeClass: 'border-emerald-500/60 ring-1 ring-emerald-500/30 bg-emerald-500/[0.06]',
              badgeClass: 'bg-emerald-500/15 text-emerald-400',
              positiveClass: 'text-emerald-400',
            },
            {
              key: 'balanced' as const,
              label: 'Quỹ Cân Bằng',
              stats: categoryStats.balanced,
              hoverBorder: 'hover:border-purple-500/40',
              activeClass: 'border-purple-500/60 ring-1 ring-purple-500/30 bg-purple-500/[0.06]',
              badgeClass: 'bg-purple-500/15 text-purple-300',
              positiveClass: 'text-purple-300',
            },
            {
              key: 'bond' as const,
              label: 'Quỹ Trái Phiếu',
              stats: categoryStats.bond,
              hoverBorder: 'hover:border-amber-500/40',
              activeClass: 'border-amber-500/60 ring-1 ring-amber-500/30 bg-amber-500/[0.06]',
              badgeClass: 'bg-amber-500/15 text-amber-300',
              positiveClass: 'text-amber-300',
            },
          ] as const
        ).map((card) => {
          const isSelected = selectedCategory === card.key
          const primaryVal = isYtdInactive ? card.stats.r1y : card.stats.ytd
          const secondaryVal = isYtdInactive ? card.stats.ytd : card.stats.r1y
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setSelectedCategory(isSelected ? 'all' : card.key)}
              aria-pressed={isSelected}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                isSelected
                  ? card.activeClass
                  : `border-white/8 bg-[#181C26] ${card.hoverBorder}`
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EACB9]">
                <span>
                  {card.label} ({card.stats.count})
                </span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] ${card.badgeClass}`}>
                  {isYtdInactive ? 'TB 1 năm' : 'TB YTD'}
                </span>
              </div>
              <div
                className={`mt-1.5 font-mono text-xl font-black ${returnColorClass(
                  primaryVal,
                  card.positiveClass,
                )}`}
              >
                {fmtPct(primaryVal, 2)}
              </div>
              <div className="mt-1 text-[11px] text-[#8B949E] font-mono">
                {isYtdInactive ? 'TB YTD:' : 'TB 1 năm:'}{' '}
                <strong className={returnColorClass(secondaryVal, 'text-[#D0D7DE]')}>
                  {fmtPct(secondaryVal, 2)}
                </strong>
              </div>
            </button>
          )
        })}

        <div className="rounded-xl border border-blue-500/25 bg-blue-500/[0.06] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-blue-300">
            <span className="inline-flex items-center gap-1">
              <Award className="size-3.5 text-amber-400" /> Dẫn Đầu Hiệu Suất
            </span>
            <span className="text-[10px] text-[#9EACB9]">
              {isYtdInactive ? 'Top 1Y / 3Y' : 'Top YTD / 3Y'}
            </span>
          </div>
          {categoryStats.topPrimary ? (
            <button
              type="button"
              onClick={() => setActiveFund(categoryStats.topPrimary)}
              className="mt-1.5 flex items-baseline gap-2 text-left group cursor-pointer"
            >
              <span className="font-mono text-lg font-black text-white group-hover:text-blue-300">
                {categoryStats.topPrimary.code}
              </span>
              <span
                className={`font-mono text-sm font-bold ${returnColorClass(
                  isYtdInactive
                    ? categoryStats.topPrimary.return1Y
                    : categoryStats.topPrimary.ytdReturn,
                )}`}
              >
                {fmtPct(
                  isYtdInactive
                    ? categoryStats.topPrimary.return1Y
                    : categoryStats.topPrimary.ytdReturn,
                  2,
                )}{' '}
                {isYtdInactive ? '1Y' : 'YTD'}
              </span>
            </button>
          ) : (
            <div className="mt-1.5 text-lg font-bold text-[#8B949E]">—</div>
          )}
          {categoryStats.top3Y && (
            <button
              type="button"
              onClick={() => setActiveFund(categoryStats.top3Y)}
              className="mt-1 text-[11px] text-[#9EACB9] hover:text-white font-mono block cursor-pointer"
            >
              Top 3Y: <strong className="text-blue-300">{categoryStats.top3Y.code}</strong>{' '}
              ({fmtPct(categoryStats.top3Y.return3Y, 1)})
            </button>
          )}
        </div>
      </section>

      {/* Dải Chỉ Báo Dòng Tiền & Tiền Mặt Quỹ Mở (Smart Money Cash Ratio) */}
      {(categoryStats.totalAumBillion > 0 || categoryStats.equityAvgCash != null) && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="inline-flex items-center gap-2 font-semibold text-sky-300">
              <Wallet className="size-4 text-sky-400" />
              <span>Chỉ báo Smart Money Quỹ Cổ Phiếu:</span>
            </div>
            {categoryStats.equityAvgCash != null && (
              <div className="text-[#D0D7DE]">
                Tiền mặt TB:{' '}
                <strong className="font-mono text-sky-300">
                  {categoryStats.equityAvgCash.toFixed(1)}%
                </strong>
                {categoryStats.equityAvgStock != null && (
                  <span className="text-[#9EACB9]">
                    {' '}
                    · Cổ phiếu{' '}
                    <strong className="font-mono text-emerald-400">
                      {categoryStats.equityAvgStock.toFixed(1)}%
                    </strong>
                  </span>
                )}
                <span className="text-[11px] text-[#8B949E]">
                  {' '}
                  ({categoryStats.equityCashSampleCount} quỹ công bố)
                </span>
              </div>
            )}
            {categoryStats.totalAumBillion > 0 && (
              <div className="text-[#D0D7DE]">
                Tổng quy mô AUM:{' '}
                <strong className="font-mono text-white">
                  ~{fmtNum(categoryStats.totalAumBillion, 0)} tỷ VNĐ
                </strong>
              </div>
            )}
          </div>

          {categoryStats.highCashEquityCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('equity')
                setSelectedIssuer('Tất cả tổ chức')
                setSelectedIndustry(null)
                setSelectedStock(null)
                setSelectedPreset('high_cash')
                tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/15 px-3 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 hover:text-white transition-colors cursor-pointer"
            >
              <span>Xem {categoryStats.highCashEquityCount} quỹ CP giữ ≥ 15% tiền mặt</span>
            </button>
          )}
        </section>
      )}

      {/* Top 10 Cổ Phiếu & Top 10 Ngành */}
      <section>
        <FundSummaryCards
          topStocks={topStocks}
          topIndustries={topIndustries}
          onFilterSymbol={handleFilterByStock}
          onFilterIndustry={handleFilterByIndustry}
        />
      </section>

      {/* So Sánh Đối Đầu Nhanh 2 Quỹ Mở */}
      {compFund1 && compFund2 && (
        <section
          ref={compareSectionRef}
          className="rounded-xl border border-white/8 bg-[#181C26] p-4 sm:p-5 space-y-4 scroll-mt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <Scale className="size-4 text-blue-400" />
                <h2 className="text-sm font-bold text-[#F0F3F6]">So Sánh Đối Đầu Nhanh 2 Quỹ Mở</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareChart((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                  showCompareChart
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-[#111319] text-[#9EACB9] hover:border-blue-400/40 hover:text-white'
                }`}
              >
                <LineChartIcon className="size-3.5" />
                <span>{showCompareChart ? 'Ẩn biểu đồ NAV' : 'Biểu đồ NAV vs VN-Index'}</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={compFund1.code}
                onChange={(e) => setCompareCode1(e.target.value)}
                className="rounded-lg border border-emerald-500/30 bg-[#111319] px-2.5 py-1.5 font-mono font-bold text-emerald-400 outline-none"
              >
                {funds.map((f) => (
                  <option key={f.id} value={f.code}>
                    {f.code} ({f.issuer})
                  </option>
                ))}
              </select>
              <span className="font-bold text-[#8B949E]">VS</span>
              <select
                value={compFund2.code}
                onChange={(e) => setCompareCode2(e.target.value)}
                className="rounded-lg border border-blue-500/30 bg-[#111319] px-2.5 py-1.5 font-mono font-bold text-blue-400 outline-none"
              >
                {funds.map((f) => (
                  <option key={f.id} value={f.code}>
                    {f.code} ({f.issuer})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {([
              { fund: compFund1, accent: 'emerald' as const },
              { fund: compFund2, accent: 'blue' as const },
            ]).map(({ fund, accent }) => (
              <div
                key={`${accent}-${fund.id}`}
                className={`rounded-xl border bg-[#111319] p-4 space-y-3 ${
                  accent === 'emerald' ? 'border-emerald-500/25' : 'border-blue-500/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => setActiveFund(fund)}
                      className={`font-mono text-sm font-black hover:underline cursor-pointer ${
                        accent === 'emerald' ? 'text-emerald-400' : 'text-blue-400'
                      }`}
                    >
                      {fund.code}
                    </button>
                    <span className="ml-2 text-[11px] text-[#9EACB9]">{fund.issuer}</span>
                    <div className="text-xs text-[#D0D7DE] line-clamp-1">{fund.name}</div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="text-sm font-bold text-white">{fmtNum(fund.nav, 0)} đ</div>
                    <div className="text-[10px] text-[#8B949E]">
                      Phí QL:{' '}
                      {fund.managementFee != null && fund.managementFee > 0
                        ? `${fund.managementFee.toFixed(2).replace(/\.00$/, '')}%`
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs border-y border-white/6 py-2">
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">YTD</div>
                    <div className={`font-bold ${returnColorClass(fund.ytdReturn)}`}>
                      {fmtPct(fund.ytdReturn, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">1 Năm</div>
                    <div className={`font-bold ${returnColorClass(fund.return1Y)}`}>
                      {fmtPct(fund.return1Y, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">3 Năm</div>
                    <div className={`font-bold ${returnColorClass(fund.return3Y)}`}>
                      {fmtPct(fund.return3Y, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">Từ lập</div>
                    <div className={`font-bold ${returnColorClass(fund.returnInception)}`}>
                      {fmtPct(fund.returnInception, 1)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#8B949E]">Top 5 nắm giữ:</div>
                  {fund.holdings.length === 0 ? (
                    <div className="text-[11px] text-[#6E7681]">Chưa công bố danh mục chi tiết</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {fund.holdings.slice(0, 5).map((h, i) => {
                        const sym = h.symbol.trim().toUpperCase()
                        const isStock = isStockHolding(h)
                        return isStock ? (
                          <Link
                            key={`${sym}-${i}`}
                            href={`/stock/${sym}`}
                            prefetch={false}
                            className="rounded bg-white/5 hover:bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] text-[#D0D7DE] hover:text-emerald-300 transition-colors"
                          >
                            {sym} <span className="text-emerald-400">{h.weight.toFixed(1)}%</span>
                          </Link>
                        ) : (
                          <span key={`${sym}-${i}`} className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                            {sym.slice(0, 10)} ({h.weight.toFixed(1)}%)
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {showCompareChart && (
            <div className="pt-1 border-t border-white/8">
              <FundNavChart
                fund1={compFund1}
                fund2={compFund2}
                defaultRange="1Y"
                height={230}
                compact
              />
            </div>
          )}

          {commonHoldings.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3.5 py-2 text-xs">
              <span className="font-semibold text-emerald-300">
                Cổ phiếu nắm giữ chung ({commonHoldings.length} mã):
              </span>
              {commonHoldings.map((c) => (
                <Link
                  key={c.symbol}
                  href={`/stock/${c.symbol}`}
                  prefetch={false}
                  className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  {c.symbol} ({c.w1.toFixed(1)}% vs {c.w2.toFixed(1)}%)
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Bảng Xếp Hạng Quỹ Mở */}
      <section ref={tableSectionRef} className="space-y-4 scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#F0F3F6]">
              Danh Sách &amp; Hiệu Suất Sinh Lời Các Quỹ Mở
            </h2>
            <p className="text-xs text-[#9EACB9]">
              So sánh giá NAV, lợi nhuận YTD, 1 năm, 3 năm, phí quản lý và Top 3 holdings của {funds.length} quỹ mở. Click vào dòng để xem toàn bộ danh mục.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedStock && (
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                <TrendingUp className="size-3.5" />
                <span>Đang lọc quỹ nắm giữ CP: {selectedStock}</span>
                <button
                  type="button"
                  onClick={() => setSelectedStock(null)}
                  className="rounded-full p-0.5 hover:bg-white/10 text-emerald-200 cursor-pointer"
                  aria-label="Bỏ lọc cổ phiếu"
                >
                  <X className="size-3" />
                </button>
              </div>
            )}
            {selectedIndustry && (
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-300">
                <Layers className="size-3.5" />
                <span>Đang lọc ngành: {selectedIndustry}</span>
                <button
                  type="button"
                  onClick={() => setSelectedIndustry(null)}
                  className="rounded-full p-0.5 hover:bg-white/10 text-blue-200 cursor-pointer"
                  aria-label="Bỏ lọc ngành"
                >
                  <X className="size-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        <FundFilters
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          selectedIssuer={selectedIssuer}
          onSelectIssuer={setSelectedIssuer}
          selectedPreset={selectedPreset}
          onSelectPreset={setSelectedPreset}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          issuers={issuers}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
        />

        <FundTable
          funds={filteredFunds}
          defaultSortField={isYtdInactive ? 'return1Y' : 'ytdReturn'}
          compareCodes={[compFund1?.code, compFund2?.code]}
          onPinCompare={handlePinCompare}
          onSelectFund={setActiveFund}
          onResetFilters={hasActiveFilters ? handleResetFilters : undefined}
        />
      </section>

      <FundDetailModal
        fund={activeFund}
        onClose={() => setActiveFund(null)}
        onPinCompare={handlePinCompare}
      />
    </div>
  )
}
