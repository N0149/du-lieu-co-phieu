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
} from 'lucide-react'
import { FundSummaryCards } from '@/components/funds/fund-summary-cards'
import { FundFilters } from '@/components/funds/fund-filters'
import { FundTable } from '@/components/funds/fund-table'
import { FundDetailModal } from '@/components/funds/fund-detail-modal'
import { useAuth } from '@/lib/use-auth'
import { fmtNum, fmtPct } from '@/lib/format'
import type {
  FundCategory,
  Fund,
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

  const [selectedCategory, setSelectedCategory] = useState<FundCategory | 'all'>(() =>
    VALID_CATEGORIES.has(urlCat) ? (urlCat as FundCategory | 'all') : 'all',
  )
  const [selectedIssuer, setSelectedIssuer] = useState<string>('Tất cả tổ chức')
  const [selectedIndustry, setSelectedIndustry] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>(urlQ)
  const [activeFund, setActiveFund] = useState<Fund | null>(null)

  // Head-to-head fund comparison state
  const [compareCode1, setCompareCode1] = useState<string>('')
  const [compareCode2, setCompareCode2] = useState<string>('')

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [refreshSuccess, setRefreshSuccess] = useState(false)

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

  // Khởi tạo mặc định 2 quỹ cổ phiếu dẫn đầu YTD cho khối so sánh đối đầu
  useEffect(() => {
    if (funds.length < 2 || (compareCode1 && compareCode2)) return
    const equitySorted = [...funds]
      .filter((f) => f.category === 'equity')
      .sort((a, b) => (b.ytdReturn ?? -999) - (a.ytdReturn ?? -999))
    const fallbackList = equitySorted.length >= 2 ? equitySorted : funds
    if (!compareCode1 && fallbackList[0]) setCompareCode1(fallbackList[0].code)
    if (!compareCode2 && fallbackList[1]) setCompareCode2(fallbackList[1].code)
  }, [funds, compareCode1, compareCode2])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (selectedCategory === 'all') url.searchParams.delete('category')
    else url.searchParams.set('category', selectedCategory)
    if (!searchQuery.trim()) url.searchParams.delete('q')
    else url.searchParams.set('q', searchQuery.trim())
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [selectedCategory, searchQuery])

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
            setTimeout(() => setRefreshSuccess(false), 4000)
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
        setTimeout(() => setRefreshSuccess(false), 4000)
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
    setSearchQuery(symbol)
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleFilterByIndustry = useCallback((industry: string) => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSearchQuery('')
    setSelectedIndustry(industry)
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleResetFilters = useCallback(() => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSelectedIndustry(null)
    setSearchQuery('')
  }, [])

  // Category KPI Statistics
  const categoryStats = useMemo(() => {
    const equity = funds.filter((f) => f.category === 'equity')
    const bond = funds.filter((f) => f.category === 'bond')
    const balanced = funds.filter((f) => f.category === 'balanced')
    const topYtd = [...funds]
      .filter((f) => typeof f.ytdReturn === 'number')
      .sort((a, b) => (b.ytdReturn ?? -999) - (a.ytdReturn ?? -999))[0] ?? null
    const top3Y = [...funds]
      .filter((f) => typeof f.return3Y === 'number')
      .sort((a, b) => (b.return3Y ?? -999) - (a.return3Y ?? -999))[0] ?? null

    return {
      equity: { count: equity.length, ytd: avgMetric(equity, 'ytdReturn'), r1y: avgMetric(equity, 'return1Y') },
      bond: { count: bond.length, ytd: avgMetric(bond, 'ytdReturn'), r1y: avgMetric(bond, 'return1Y') },
      balanced: { count: balanced.length, ytd: avgMetric(balanced, 'ytdReturn'), r1y: avgMetric(balanced, 'return1Y') },
      topYtd,
      top3Y,
    }
  }, [funds])

  const filteredFunds = useMemo(() => {
    return funds.filter((fund) => {
      if (selectedCategory !== 'all' && fund.category !== selectedCategory) return false
      if (selectedIssuer !== 'Tất cả tổ chức' && fund.issuer !== selectedIssuer) return false
      if (selectedIndustry) {
        const target = selectedIndustry.toLowerCase().trim()
        const matchInd = fund.holdings.some(
          (h) => (h.industry || '').toLowerCase().includes(target),
        )
        if (!matchInd) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchCode = fund.code.toLowerCase().includes(q)
        const matchName = fund.name.toLowerCase().includes(q)
        const matchIssuer = fund.issuer.toLowerCase().includes(q)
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
  }, [funds, selectedCategory, selectedIssuer, selectedIndustry, searchQuery])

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
        .filter((h) => /^[A-Z]{3}$/.test(h.symbol.trim().toUpperCase()) && h.industry !== 'Trái phiếu')
        .map((h) => [h.symbol.trim().toUpperCase(), h.weight]),
    )
    return compFund1.holdings
      .filter((h) => set2.has(h.symbol.trim().toUpperCase()))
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
      'YTD (%)',
      '1 Năm (%)',
      '3 Năm (%)',
      'Từ khi lập (%)',
      'Phí quản lý (%/năm)',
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
      f.ytdReturn ?? '',
      f.return1Y ?? '',
      f.return3Y ?? '',
      f.returnInception ?? '',
      f.managementFee ?? '',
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
    Boolean(selectedIndustry) ||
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
        <button
          type="button"
          onClick={() => setSelectedCategory(selectedCategory === 'equity' ? 'all' : 'equity')}
          className="text-left rounded-xl border border-white/8 bg-[#181C26] p-4 hover:border-emerald-500/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EACB9]">
            <span>Quỹ Cổ Phiếu ({categoryStats.equity.count})</span>
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">TB YTD</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-emerald-400">
            {fmtPct(categoryStats.equity.ytd, 2)}
          </div>
          <div className="mt-1 text-[11px] text-[#8B949E] font-mono">
            TB 1 năm: <strong className="text-[#D0D7DE]">{fmtPct(categoryStats.equity.r1y, 2)}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory(selectedCategory === 'balanced' ? 'all' : 'balanced')}
          className="text-left rounded-xl border border-white/8 bg-[#181C26] p-4 hover:border-purple-500/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EACB9]">
            <span>Quỹ Cân Bằng ({categoryStats.balanced.count})</span>
            <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] text-purple-300">TB YTD</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-purple-300">
            {fmtPct(categoryStats.balanced.ytd, 2)}
          </div>
          <div className="mt-1 text-[11px] text-[#8B949E] font-mono">
            TB 1 năm: <strong className="text-[#D0D7DE]">{fmtPct(categoryStats.balanced.r1y, 2)}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory(selectedCategory === 'bond' ? 'all' : 'bond')}
          className="text-left rounded-xl border border-white/8 bg-[#181C26] p-4 hover:border-amber-500/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EACB9]">
            <span>Quỹ Trái Phiếu ({categoryStats.bond.count})</span>
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">TB YTD</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-amber-300">
            {fmtPct(categoryStats.bond.ytd, 2)}
          </div>
          <div className="mt-1 text-[11px] text-[#8B949E] font-mono">
            TB 1 năm: <strong className="text-[#D0D7DE]">{fmtPct(categoryStats.bond.r1y, 2)}</strong>
          </div>
        </button>

        <div className="rounded-xl border border-blue-500/25 bg-blue-500/[0.06] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-blue-300">
            <span className="inline-flex items-center gap-1">
              <Award className="size-3.5 text-amber-400" /> Dẫn Đầu Hiệu Suất
            </span>
            <span className="text-[10px] text-[#9EACB9]">Top YTD / 3Y</span>
          </div>
          {categoryStats.topYtd ? (
            <button
              type="button"
              onClick={() => setActiveFund(categoryStats.topYtd)}
              className="mt-1.5 flex items-baseline gap-2 text-left group cursor-pointer"
            >
              <span className="font-mono text-lg font-black text-white group-hover:text-blue-300">
                {categoryStats.topYtd.code}
              </span>
              <span className="font-mono text-sm font-bold text-emerald-400">
                {fmtPct(categoryStats.topYtd.ytdReturn, 2)} YTD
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
        <section className="rounded-xl border border-white/8 bg-[#181C26] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scale className="size-4 text-blue-400" />
              <h2 className="text-sm font-bold text-[#F0F3F6]">So Sánh Đối Đầu Nhanh 2 Quỹ Mở</h2>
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
                key={fund.id}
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
                      Phí QL: {fund.managementFee ? `${fund.managementFee}%` : '—'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs border-y border-white/6 py-2">
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">YTD</div>
                    <div className={fund.ytdReturn != null && fund.ytdReturn >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                      {fmtPct(fund.ytdReturn, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">1 Năm</div>
                    <div className={fund.return1Y != null && fund.return1Y >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                      {fmtPct(fund.return1Y, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">3 Năm</div>
                    <div className={fund.return3Y != null && fund.return3Y >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                      {fmtPct(fund.return3Y, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B949E] font-sans">Từ lập</div>
                    <div className="font-bold text-[#F0F3F6]">{fmtPct(fund.returnInception, 1)}</div>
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
                        const isStock = /^[A-Z]{3}$/.test(sym) && h.industry !== 'Trái phiếu'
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

        <FundFilters
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          selectedIssuer={selectedIssuer}
          onSelectIssuer={setSelectedIssuer}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          issuers={issuers}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
        />

        <FundTable
          funds={filteredFunds}
          onSelectFund={setActiveFund}
          onResetFilters={hasActiveFilters ? handleResetFilters : undefined}
        />
      </section>

      <FundDetailModal fund={activeFund} onClose={() => setActiveFund(null)} />
    </div>
  )
}
