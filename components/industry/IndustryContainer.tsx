'use client'

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Layers, BarChart3, LineChart, FileText, Clock } from 'lucide-react'
import { IndustryOverviewCards } from './IndustryOverviewCards'
import dynamic from 'next/dynamic'

const IndustryPieCharts = dynamic(
  () => import('./IndustryPieCharts').then((m) => m.IndustryPieCharts),
  {
    ssr: false,
    loading: () => <div className="h-72 w-full rounded-2xl bg-white/5 animate-pulse" />,
  }
)
import { IndustryTable } from './IndustryTable'
import { IndustryValuationTable } from './IndustryValuationTable'
import { IndustryExclusionBar } from './IndustryExclusionBar'
import {
  calculateFilteredIndustryData,
  type IndustryFullData,
  type CompactStockMetric,
  type StockSearchItem,
  type StockValuationDetail,
} from '@/lib/industry-types'
import { cn } from '@/lib/utils'

interface IndustryMetaPayload {
  allStocks: StockSearchItem[]
  stockMetrics: Record<string, CompactStockMetric>
  valuationStockDetails: Record<string, StockValuationDetail[]>
}

interface IndustryContainerProps {
  data: IndustryFullData
}

function formatGeneratedDateVN(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d)
  } catch {
    return iso.slice(0, 10)
  }
}

export function IndustryContainer({ data }: IndustryContainerProps) {
  const searchParams = useSearchParams()

  const initialTab: 'co-cau' | 'dinh-gia' =
    searchParams.get('tab') === 'dinh-gia' ? 'dinh-gia' : 'co-cau'

  const initialExcluded = useMemo(() => {
    const raw = searchParams.get('exclude')
    if (!raw) return []
    return Array.from(
      new Set(
        raw
          .split(',')
          .map((s) => s.toUpperCase().trim())
          .filter((s) => /^[A-Z0-9]{2,8}$/.test(s))
      )
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [activeTab, setActiveTab] = useState<'co-cau' | 'dinh-gia'>(initialTab)
  const [excludedSymbols, setExcludedSymbols] = useState<string[]>(initialExcluded)
  const [focusedSector, setFocusedSector] = useState<{ code: string; seq: number } | null>(null)
  const [metaData, setMetaData] = useState<IndustryMetaPayload | null>(() =>
    data.allStocks && data.stockMetrics
      ? {
          allStocks: data.allStocks,
          stockMetrics: data.stockMetrics,
          valuationStockDetails: {},
        }
      : null
  )
  const [isLoadingMeta, setIsLoadingMeta] = useState(false)
  const metaLoadingRef = useRef(false)
  const metaAbortRef = useRef<AbortController | null>(null)

  const ensureIndustryMeta = useCallback(async () => {
    if (metaData || metaLoadingRef.current) return
    metaLoadingRef.current = true
    setIsLoadingMeta(true)
    metaAbortRef.current?.abort()
    const controller = new AbortController()
    metaAbortRef.current = controller
    try {
      const res = await fetch('/api/industry/meta', { signal: controller.signal })
      if (res.ok) {
        const json = await res.json()
        if (json.success) {
          setMetaData({
            allStocks: Array.isArray(json.allStocks) ? json.allStocks : [],
            stockMetrics: json.stockMetrics || {},
            valuationStockDetails: json.valuationStockDetails || {},
          })
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.warn('[IndustryContainer] Failed to load /api/industry/meta:', err)
      }
    } finally {
      metaLoadingRef.current = false
      setIsLoadingMeta(false)
    }
  }, [metaData])

  useEffect(() => {
    return () => {
      metaAbortRef.current?.abort()
    }
  }, [])

  // Tự động nạp meta khi URL có sẵn ?exclude=... hoặc đang ở tab Định giá
  useEffect(() => {
    if (excludedSymbols.length > 0 || activeTab === 'dinh-gia') {
      ensureIndustryMeta()
    }
  }, [excludedSymbols.length, activeTab, ensureIndustryMeta])

  // Đồng bộ tab nếu query URL thay đổi từ bên ngoài
  useEffect(() => {
    const tabParam = searchParams.get('tab')
    setActiveTab(tabParam === 'dinh-gia' ? 'dinh-gia' : 'co-cau')
  }, [searchParams])

  const syncUrlParams = (nextTab: 'co-cau' | 'dinh-gia', nextExcluded: string[]) => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (nextTab === 'dinh-gia') {
      url.searchParams.set('tab', 'dinh-gia')
    } else {
      url.searchParams.delete('tab')
    }
    if (nextExcluded.length > 0) {
      url.searchParams.set('exclude', nextExcluded.join(','))
    } else {
      url.searchParams.delete('exclude')
    }
    window.history.replaceState({}, '', url.toString())
  }

  const handleTabChange = (tab: 'co-cau' | 'dinh-gia') => {
    if (tab === activeTab) return
    setActiveTab(tab)
    if (tab === 'dinh-gia') ensureIndustryMeta()
    syncUrlParams(tab, excludedSymbols)
  }

  const handleExcludedChange = (symbols: string[]) => {
    if (symbols.length > 0) ensureIndustryMeta()
    setExcludedSymbols(symbols)
    syncUrlParams(activeTab, symbols)
  }

  const handleToggleExcludeStock = useCallback(
    (symbol: string) => {
      const upper = symbol.toUpperCase().trim()
      if (!upper) return
      ensureIndustryMeta()
      setExcludedSymbols((prev) => {
        const next = prev.includes(upper)
          ? prev.filter((s) => s !== upper)
          : [...prev, upper]
        syncUrlParams(activeTab, next)
        return next
      })
    },
    [activeTab, ensureIndustryMeta]
  )

  const handlePieSelectSector = useCallback((sectorCode: string) => {
    setFocusedSector((prev) => ({ code: sectorCode, seq: (prev?.seq ?? 0) + 1 }))
  }, [])

  // Gộp dữ liệu SSR + meta nạp lười (allStocks, stockMetrics, valuationStockDetails)
  const enrichedData = useMemo<IndustryFullData>(() => {
    if (!metaData) return data
    return {
      ...data,
      allStocks: metaData.allStocks,
      stockMetrics: metaData.stockMetrics,
      valuationOverview: data.valuationOverview.map((sec) => {
        const details = metaData.valuationStockDetails[sec.key]
        return details ? { ...sec, stockDetails: details } : sec
      }),
    }
  }, [data, metaData])

  // Tính toán lại dữ liệu thời gian thực khi có mã bị loại trừ
  const activeData = useMemo(() => {
    return calculateFilteredIndustryData(enrichedData, excludedSymbols)
  }, [enrichedData, excludedSymbols])

  const isExcluded = excludedSymbols.length > 0
  const updatedDateStr = formatGeneratedDateVN(data.generatedAt)
  const maxQuarterCount = useMemo(
    () => data.sectors.reduce((max, s) => Math.max(max, s.quarters?.length || 0), 0),
    [data.sectors]
  )

  // Tab Định giá không áp dụng loại trừ → thẻ tổng quan hiển thị số liệu gốc toàn thị trường để tránh lệch ngữ cảnh
  const overviewSummary = activeTab === 'co-cau' ? activeData.summary : data.summary
  const overviewIsExcluded = activeTab === 'co-cau' && isExcluded

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="-mx-3 border-b border-white/8 bg-[#14171f]/90 px-3 py-4 sm:-mx-6 sm:px-6 backdrop-blur-md sticky top-14 z-20">
        <div className="mx-auto max-w-[1720px] flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-400">
              <Layers className="size-3.5" />
              <span>PHÂN TÍCH & BỨC TRANH TOÀN CẢNH NGÀNH (ICB)</span>
              {updatedDateStr && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-[#9EACB9]">
                  <Clock className="size-2.5 text-emerald-400" />
                  <span>Cập nhật: {updatedDateStr}</span>
                </span>
              )}
              {data.summary.partialQuarter && (
                <span
                  title={`Kỳ ${data.summary.partialQuarter} mới có một số ít doanh nghiệp công bố sớm nên hệ thống giữ mốc ${data.summary.latestQuarter} để so sánh đồng nhất toàn bộ 19 ngành.`}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300"
                >
                  Kỳ đầy đủ: {data.summary.latestQuarter} · {data.summary.partialQuarter} đang nộp BCTC
                </span>
              )}
            </div>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl text-[#F0F3F6]">
              {activeTab === 'co-cau'
                ? 'Cơ Cấu Vốn Hóa & Lợi Nhuận Theo Ngành'
                : 'Định Giá P/E, P/B & Biên An Toàn Toàn Ngành'}
            </h1>
            <p className="mt-0.5 text-xs text-[#8B98A5]">
              Dữ liệu chuẩn hóa {data.sectors.length} nhóm ngành ICB cấp 2, chuỗi kết quả kinh doanh {maxQuarterCount || 35} quý và định giá lịch sử 10 năm
            </p>
          </div>

          {/* Tab Selector & Navigation */}
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-xl border border-white/10 bg-[#161a23] p-1 shadow-sm">
              <button
                type="button"
                onClick={() => handleTabChange('co-cau')}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer',
                  activeTab === 'co-cau'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-[#9EACB9] hover:text-[#F0F3F6]'
                )}
              >
                <BarChart3 className="size-3.5" />
                <span>Cơ cấu ngành ICB</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange('dinh-gia')}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer',
                  activeTab === 'dinh-gia'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-[#9EACB9] hover:text-[#F0F3F6]'
                )}
              >
                <LineChart className="size-3.5" />
                <span>Định giá theo ngành</span>
              </button>
            </div>

            {/* Quick Link to /bao-cao */}
            <Link
              href="/bao-cao"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#161a23] px-3 py-2 text-xs font-medium text-[#9EACB9] hover:border-emerald-500/40 hover:text-[#F0F3F6] transition-all"
            >
              <FileText className="size-3.5 text-emerald-400" />
              <span>Báo cáo phân tích ngành</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Thanh lựa chọn loại trừ cổ phiếu (chỉ xuất hiện ở tab Cơ cấu ngành ICB) */}
      <div className={activeTab !== 'co-cau' ? 'hidden' : undefined}>
        <IndustryExclusionBar
          excludedSymbols={excludedSymbols}
          onChange={handleExcludedChange}
          allStocks={enrichedData.allStocks}
          onNeedMeta={ensureIndustryMeta}
          isLoadingMeta={isLoadingMeta}
        />
      </div>

      {/* 1. Thanh chỉ số tổng quan thị trường */}
      <IndustryOverviewCards
        summary={overviewSummary}
        baseSummary={data.summary}
        isExcluded={overviewIsExcluded}
      />

      {/* 2. Nội dung Tab (giữ mounted để chuyển tab 0ms tức thì) */}
      <div className={cn('space-y-6 animate-in fade-in duration-200', activeTab !== 'co-cau' && 'hidden')}>
        {/* Hai biểu đồ tròn (tự động cập nhật theo loại trừ · click lát cắt để nhảy xuống ngành) */}
        <IndustryPieCharts
          marketCapPie={activeData.marketCapPie}
          lnstPie={activeData.lnstPie}
          quarterLabel={activeData.summary.latestQuarter}
          onSelectSector={handlePieSelectSector}
        />

        {/* Bảng dữ liệu 19 ngành L2 (tự động cập nhật theo loại trừ + biểu đồ KQKD + bảng chỉ số mini) */}
        <IndustryTable
          sectors={activeData.sectors}
          quarterLabel={activeData.summary.latestQuarter}
          excludedSymbols={excludedSymbols}
          focusedSector={focusedSector}
          stockMetrics={enrichedData.stockMetrics}
          allStocks={enrichedData.allStocks}
          onNeedMeta={ensureIndustryMeta}
          isLoadingMeta={isLoadingMeta}
          onToggleExcludeStock={handleToggleExcludeStock}
        />
      </div>

      <div className={cn('space-y-6 animate-in fade-in duration-200', activeTab !== 'dinh-gia' && 'hidden')}>
        <IndustryValuationTable
          valuationList={enrichedData.valuationOverview}
          isLoadingDetails={isLoadingMeta}
        />
      </div>
    </div>
  )
}
