'use client'

import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { BarChart3, TrendingUp, RefreshCw, CheckCircle2, Download } from 'lucide-react'
import { FundSummaryCards } from '@/components/funds/fund-summary-cards'
import { FundFilters } from '@/components/funds/fund-filters'
import { FundTable } from '@/components/funds/fund-table'
import { FundDetailModal } from '@/components/funds/fund-detail-modal'
import { useAuth } from '@/lib/use-auth'
import type {
  FundCategory,
  Fund,
  StockHoldingStats,
  IndustryHoldingStats,
  FundSnapshotData,
} from '@/lib/funds-types'

interface FundDashboardProps {
  initialData: FundSnapshotData
}

const VALID_CATEGORIES = new Set<string>(['all', 'equity', 'bond', 'balanced'])

function escapeCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value)
  return `"${s.replace(/"/g, '""')}"`
}

export function FundDashboard({ initialData }: FundDashboardProps) {
  const { isAdmin } = useAuth()
  const searchParams = useSearchParams()
  const tableSectionRef = useRef<HTMLElement>(null)

  const [funds, setFunds] = useState<Fund[]>(initialData?.funds ?? [])
  const [topStocks, setTopStocks] = useState<StockHoldingStats[]>(initialData?.topStocks ?? [])
  const [topIndustries, setTopIndustries] = useState<IndustryHoldingStats[]>(
    initialData?.topIndustries ?? [],
  )
  const [issuers, setIssuers] = useState<string[]>(initialData?.issuers ?? ['Tất cả tổ chức'])
  const [formattedDate, setFormattedDate] = useState<string>(
    initialData?.formattedDate ?? (initialData?.funds?.[0]?.navDate || ''),
  )

  const urlCat = searchParams.get('category') || 'all'
  const urlQ = searchParams.get('q') || ''

  const [selectedCategory, setSelectedCategory] = useState<FundCategory | 'all'>(() =>
    VALID_CATEGORIES.has(urlCat) ? (urlCat as FundCategory | 'all') : 'all',
  )
  const [selectedIssuer, setSelectedIssuer] = useState<string>('Tất cả tổ chức')
  const [searchQuery, setSearchQuery] = useState<string>(urlQ)
  const [activeFund, setActiveFund] = useState<Fund | null>(null)

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [refreshSuccess, setRefreshSuccess] = useState(false)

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
    try {
      // Chỉ gọi POST /api/sync-funds khi là Admin để tránh lỗi 401 console với người dùng thường
      if (isAdmin) {
        const res = await fetch('/api/sync-funds', { method: 'POST' })
        if (res.ok) {
          const json = await res.json()
          const d = (json.snapshot || json.data) as FundSnapshotData
          if (d && Array.isArray(d.funds) && d.funds.length > 0) {
            setFunds(d.funds)
            setTopStocks(d.topStocks)
            setTopIndustries(d.topIndustries)
            setIssuers(d.issuers)
            setFormattedDate(d.formattedDate)
            setRefreshSuccess(true)
            setTimeout(() => setRefreshSuccess(false), 4000)
            return
          }
        }
      }

      const getRes = await fetch('/api/funds', { cache: 'no-store' })
      if (getRes.ok) {
        const getJson = await getRes.json()
        if (getJson.data) {
          const data = getJson.data as FundSnapshotData
          setFunds(data.funds)
          setTopStocks(data.topStocks)
          setTopIndustries(data.topIndustries)
          setIssuers(data.issuers)
          setFormattedDate(data.formattedDate)
          setRefreshSuccess(true)
          setTimeout(() => setRefreshSuccess(false), 4000)
        }
      }
    } catch (err) {
      console.error('[FundDashboard] Refresh error:', err)
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleFilterByStock = useCallback((symbol: string) => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSearchQuery(symbol)
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleResetFilters = useCallback(() => {
    setSelectedCategory('all')
    setSelectedIssuer('Tất cả tổ chức')
    setSearchQuery('')
  }, [])

  const filteredFunds = useMemo(() => {
    return funds.filter((fund) => {
      if (selectedCategory !== 'all' && fund.category !== selectedCategory) return false
      if (selectedIssuer !== 'Tất cả tổ chức' && fund.issuer !== selectedIssuer) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchCode = fund.code.toLowerCase().includes(q)
        const matchName = fund.name.toLowerCase().includes(q)
        const matchIssuer = fund.issuer.toLowerCase().includes(q)
        const matchHolding = fund.holdings.some(
          (h) => h.symbol.toLowerCase().includes(q) || h.name.toLowerCase().includes(q),
        )
        if (!matchCode && !matchName && !matchIssuer && !matchHolding) return false
      }
      return true
    })
  }, [funds, selectedCategory, selectedIssuer, searchQuery])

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
    selectedCategory !== 'all' || selectedIssuer !== 'Tất cả tổ chức' || Boolean(searchQuery.trim())

  return (
    <div className="space-y-8">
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

      {/* Top 10 Cổ Phiếu & Top 10 Ngành */}
      <section>
        <FundSummaryCards
          topStocks={topStocks}
          topIndustries={topIndustries}
          onFilterSymbol={handleFilterByStock}
        />
      </section>

      {/* Bảng Xếp Hạng Quỹ Mở */}
      <section ref={tableSectionRef} className="space-y-4 scroll-mt-6">
        <div>
          <h2 className="text-lg font-bold text-[#F0F3F6]">
            Danh Sách &amp; Hiệu Suất Sinh Lời Các Quỹ Mở
          </h2>
          <p className="text-xs text-[#9EACB9]">
            So sánh giá NAV, lợi nhuận YTD, 1 năm và 3 năm của {funds.length} quỹ mở trên thị trường. Click vào dòng để xem danh mục đầu tư chi tiết.
          </p>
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
