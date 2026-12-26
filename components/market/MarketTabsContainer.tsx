'use client'

import { useState, useEffect, useRef, startTransition } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { WorldMarketSection } from './WorldMarketSection'
import { ValuationChartsSection } from './ValuationChartsSection'
import { MarketReportsSection } from './MarketReportsSection'
import { CtckStatisticsSection } from './CtckStatisticsSection'
import { AuthGate } from '@/components/auth/AuthGate'
import { Activity, LineChart, FileText, BarChart3, Layers, Loader2, Flame, Globe2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { WorldMarketData } from '@/lib/market-service'
import type { ValuationFilterResult } from '@/lib/pe-pb-service'
import type { MarketReportsResult } from '@/lib/reports-service'
import type { CtckFullData } from '@/lib/ctck-types'
import type { ForeignFlowSnapshot } from '@/lib/foreign-flow-service'
import type { VnIndexItem, VnMarketBreadth } from './VnMarketLiquidityStrip'

const VnMarketLiquidityStrip = dynamic(
  () => import('./VnMarketLiquidityStrip').then((m) => m.VnMarketLiquidityStrip),
  {
    ssr: false,
    loading: () => <div className="h-64 w-full animate-pulse rounded-2xl bg-white/5" />,
  }
)

const ForeignFlowSection = dynamic(
  () => import('./ForeignFlowSection').then((m) => m.ForeignFlowSection),
  {
    ssr: false,
    loading: () => <div className="h-96 w-full animate-pulse rounded-2xl bg-white/5" />,
  }
)

type MarketTabId = 'dinhgia' | 'foreign' | 'reports' | 'ctck'

function resolveMarketTab(tabParam: string | null): MarketTabId {
  if (tabParam === 'foreign' || tabParam === 'khoi-ngoai') return 'foreign'
  if (tabParam === 'reports') return 'reports'
  if (tabParam === 'ctck') return 'ctck'
  return 'dinhgia'
}

interface MarketTabsContainerProps {
  initialWorldData?: WorldMarketData | null
  initialValuation?: ValuationFilterResult | null
  initialReports?: MarketReportsResult | null
  initialCtckData?: CtckFullData | null
  initialForeignFlow?: ForeignFlowSnapshot | null
  initialIndices?: VnIndexItem[]
  initialBreadth?: VnMarketBreadth | null
  initialAsof?: string | null
}

export function MarketTabsContainer({
  initialWorldData,
  initialValuation,
  initialReports,
  initialCtckData,
  initialForeignFlow,
  initialIndices = [],
  initialBreadth = null,
  initialAsof = null,
}: MarketTabsContainerProps) {
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const initialTab = resolveMarketTab(tabParam)

  const [activeTab, setActiveTab] = useState<MarketTabId>(initialTab)
  const [mountedTabs, setMountedTabs] = useState<Set<string>>(() => new Set([initialTab]))
  const [loadingTab, setLoadingTab] = useState<string | null>(null)
  const switchTimerRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    const nextTab = resolveMarketTab(tabParam)
    setActiveTab(nextTab)
    setMountedTabs((prev) => new Set(prev).add(nextTab))
  }, [tabParam])

  useEffect(() => {
    return () => {
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current)
    }
  }, [])

  const handleTabChange = (tab: MarketTabId) => {
    if (tab === activeTab) return

    setActiveTab(tab)

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (tab === 'dinhgia') {
        url.searchParams.delete('tab')
      } else {
        url.searchParams.set('tab', tab)
      }
      window.history.replaceState({}, '', url.toString())
    }

    if (switchTimerRef.current) {
      clearTimeout(switchTimerRef.current)
      switchTimerRef.current = null
    }

    if (mountedTabs.has(tab)) {
      setLoadingTab(null)
      return
    }

    setLoadingTab(tab)
    switchTimerRef.current = setTimeout(() => {
      startTransition(() => {
        setMountedTabs((prev) => new Set(prev).add(tab))
        setLoadingTab(null)
      })
    }, 20)
  }

  const reportsTotal = initialReports?.total ?? 0
  const hoseNet1d = initialForeignFlow?.summary?.hoseNet1d ?? null

  return (
    <div className="space-y-6">
      {/* Top Banner / Breadcrumb & Tab Selector */}
      <div className="-mx-4 -mt-6 border-b border-white/8 bg-[#14171f]/90 px-4 py-4 sm:-mx-6 sm:px-6 backdrop-blur-md sticky top-14 z-20">
        <div className="mx-auto max-w-[1720px] flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <Activity className="size-3.5" />
              <span>DỮ LIỆU THỊ TRƯỜNG TOÀN CẦU &amp; VIỆT NAM</span>
            </div>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl text-[#F0F3F6]">
              {activeTab === 'foreign'
                ? 'Giao Dịch Khối Ngoại 3 Sàn & Top Cổ Phiếu'
                : activeTab === 'reports'
                ? 'Báo Cáo Phân Tích Thị Trường'
                : activeTab === 'ctck'
                ? 'Thống Kê Dư Nợ Margin & Thị Phần CTCK'
                : 'Tổng Quan Thị Trường & Định Giá VN-INDEX'}
            </h1>
          </div>

          {/* Main Feature Tabs (hỗ trợ cuộn ngang mượt trên mobile) */}
          <div className="flex items-center gap-0.5 overflow-x-auto max-w-full rounded-xl border border-white/10 bg-[#161a23] p-1 shadow-sm scrollbar-none">
            {/* Tab 1: Tổng quan & Định giá */}
            <button
              type="button"
              onClick={() => handleTabChange('dinhgia')}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer',
                activeTab === 'dinhgia'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-[#9EACB9] hover:text-[#F0F3F6]'
              )}
            >
              <LineChart className="size-3.5" />
              <span>Tổng quan &amp; Định giá</span>
            </button>

            {/* Tab 2: Khối ngoại */}
            <button
              type="button"
              onClick={() => handleTabChange('foreign')}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer',
                activeTab === 'foreign'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-[#9EACB9] hover:text-[#F0F3F6]'
              )}
            >
              <Globe2 className="size-3.5" />
              <span>Khối ngoại</span>
              {hoseNet1d != null && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold border',
                    activeTab === 'foreign'
                      ? 'bg-white/15 text-white border-white/25'
                      : hoseNet1d >= 0
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  )}
                >
                  {hoseNet1d > 0 ? '+' : ''}
                  {Math.round(hoseNet1d)} tỷ
                </span>
              )}
            </button>

            {/* Tab 3: Báo cáo thị trường */}
            <button
              type="button"
              onClick={() => handleTabChange('reports')}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer relative',
                activeTab === 'reports'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-[#9EACB9] hover:text-[#F0F3F6]'
              )}
            >
              <FileText className="size-3.5" />
              <span>Báo cáo thị trường</span>
              {reportsTotal > 0 && (
                <span
                  className={cn(
                    'rounded-full border px-1.5 py-0.2 text-[10px] font-mono font-bold',
                    activeTab === 'reports'
                      ? 'bg-white/15 text-white border-white/25'
                      : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                  )}
                >
                  {reportsTotal > 999 ? '1k+' : reportsTotal}
                </span>
              )}
            </button>

            {/* Tab 4: Thống kê CTCK */}
            <button
              type="button"
              onClick={() => handleTabChange('ctck')}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer',
                activeTab === 'ctck'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-[#9EACB9] hover:text-[#F0F3F6]'
              )}
            >
              <BarChart3 className="size-3.5" />
              <span>Thống kê CTCK</span>
            </button>

            {/* Quick Link: Trung tâm Hàng hóa (Trang riêng) */}
            <Link
              href="/hang-hoa"
              className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap text-amber-300 hover:text-amber-200 hover:bg-amber-500/10 transition-all cursor-pointer"
            >
              <Flame className="size-3.5 text-amber-400" />
              <span>Hàng hóa (50+)</span>
            </Link>

            {/* Quick Link: Đánh giá Ngành ICB */}
            <Link
              href="/nganh"
              className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap text-[#9EACB9] hover:text-[#F0F3F6] hover:bg-white/5 transition-all cursor-pointer"
            >
              <Layers className="size-3.5 text-emerald-400" />
              <span>Ngành ICB</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Nội dung Tab */}
      <div className="mx-auto max-w-[1720px] pt-2">
        {loadingTab === activeTab && (
          <div className="space-y-6 animate-in fade-in-50 duration-150 py-4">
            <div className="rounded-2xl border border-white/8 bg-[#14171f] p-8 flex flex-col items-center justify-center gap-3 min-h-[300px] animate-pulse">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400">
                <Loader2 className="size-6 animate-spin" />
              </div>
              <p className="text-sm font-semibold text-[#F0F3F6]">Đang tải trang...</p>
              <p className="text-xs text-[#9EACB9]">Tab đã chuyển thành công, dữ liệu đang nạp</p>
            </div>
          </div>
        )}

        {/* TAB 1: TỔNG QUAN VIỆT NAM, THẾ GIỚI & ĐỊNH GIÁ VN-INDEX */}
        {mountedTabs.has('dinhgia') && (
          <div
            className={cn(
              'space-y-6 animate-in fade-in duration-200',
              (activeTab !== 'dinhgia' || loadingTab === 'dinhgia') && 'hidden'
            )}
          >
            {/* Hàng 1: Tổng quan chỉ số VN, Độ rộng, Khối ngoại nhanh & Biểu đồ Thanh khoản */}
            <VnMarketLiquidityStrip
              indices={initialIndices}
              breadth={initialBreadth}
              asof={initialAsof}
              liquidity={initialForeignFlow?.liquidity || []}
              foreignSummary={initialForeignFlow?.summary || null}
              foreignAsOf={initialForeignFlow?.asOf || null}
              onOpenForeignTab={() => handleTabChange('foreign')}
            />

            {/* Hàng 2: Biến động thị trường thế giới, Tỷ giá & US10Y, Giá vàng SJC */}
            <section className="rounded-2xl border border-white/8 bg-[#14171f] p-4 shadow-lg sm:p-6">
              <WorldMarketSection initialData={initialWorldData} />
            </section>

            {/* Hàng 3: Định giá VN-Index P/E & P/B Lịch sử */}
            <section className="rounded-2xl border border-white/8 bg-[#14171f] p-4 shadow-lg sm:p-6">
              <div className="mb-4">
                <h2 className="text-base font-bold text-[#F0F3F6] tracking-tight flex items-center gap-2">
                  <LineChart className="size-4 text-emerald-400" />
                  Định Giá VN-INDEX Lịch Sử (P/E &amp; P/B)
                </h2>
                <p className="text-xs text-[#9EACB9] mt-0.5">
                  Đo lường mức định giá thị trường chứng khoán Việt Nam qua các dải phân vị chuẩn (+1SD, +2SD, Trung vị, Trung bình, -1SD, -2SD)
                </p>
              </div>

              <ValuationChartsSection initialValuation={initialValuation} />
            </section>
          </div>
        )}

        {/* TAB 2: GIAO DỊCH KHỐI NGOẠI 3 SÀN */}
        {mountedTabs.has('foreign') && (
          <div
            className={cn(
              'animate-in fade-in duration-200',
              (activeTab !== 'foreign' || loadingTab === 'foreign') && 'hidden'
            )}
          >
            <ForeignFlowSection initialData={initialForeignFlow} />
          </div>
        )}

        {/* TAB 3: BÁO CÁO PHÂN TÍCH THỊ TRƯỜNG */}
        {mountedTabs.has('reports') && (
          <div
            className={cn(
              'animate-in fade-in duration-200',
              (activeTab !== 'reports' || loadingTab === 'reports') && 'hidden'
            )}
          >
            <MarketReportsSection initialReports={initialReports} />
          </div>
        )}

        {/* TAB 4: THỐNG KÊ CTCK (DƯ NỢ MARGIN & THỊ PHẦN HOSE) */}
        {mountedTabs.has('ctck') && (
          <div
            className={cn(
              'animate-in fade-in duration-200',
              (activeTab !== 'ctck' || loadingTab === 'ctck') && 'hidden'
            )}
          >
            <AuthGate
              variant="blur"
              blurHeight={380}
              title="Mở khóa Thống Kê Dư Nợ Margin & Thị Phần 41 CTCK"
              subtitle="Đăng nhập tài khoản miễn phí để tra cứu đầy đủ số liệu dư nợ Margin, cho vay ký quỹ và thị phần môi giới của 41 công ty chứng khoán."
              features={[
                'Toàn bộ bảng xếp hạng dư nợ cho vay Margin 41 công ty chứng khoán',
                'Số liệu thị phần môi giới cổ phiếu HOSE, HNX và UPCoM qua các quý',
                'Biểu đồ tăng trưởng tín dụng và dòng tiền vay đòn bẩy thị trường',
              ]}
              ctaText="Đăng nhập để xem toàn bộ số liệu CTCK"
            >
              <CtckStatisticsSection initialData={initialCtckData} />
            </AuthGate>
          </div>
        )}
      </div>
    </div>
  )
}
