'use client'

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'
import type { FinancialChartPayload } from '@/lib/financial-charts-service'
import type { RawBusinessPlanPayload } from '@/lib/business-plan-db'
import type { ProfitStructurePayload } from '@/lib/profit-structure-service'
import type { CostBreakdownPayload } from '@/lib/cost-breakdown-service'
import type { DetailedBalanceSheetPayload } from '@/lib/balance-sheet-cashflow-service'
import type { CapexFinancialPayload } from '@/lib/capex-financial-service'
import type { DebtDupontPayload } from '@/lib/debt-dupont-service'
import {
  TrendingUp,
  Calendar,
  Layers,
  Briefcase,
  DollarSign,
  Target,
  Sparkles,
  PieChart,
  Receipt,
  Percent,
  Wallet,
  Activity,
  Maximize2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ChartModal } from './ChartModal'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'
import { WiDataStandardRow } from './WiDataStandardRow'
import { MWGSegmentCharts } from './MWGSegmentCharts'

interface GeneralDetailedFinancialChartsProps {
  symbol: string
  quarterData: FinancialChartPayload | null
  annualData: FinancialChartPayload | null
  businessPlanData?: RawBusinessPlanPayload | null
  profitStructureQuarter?: ProfitStructurePayload | null
  profitStructureAnnual?: ProfitStructurePayload | null
  costBreakdownQuarter?: CostBreakdownPayload | null
  costBreakdownAnnual?: CostBreakdownPayload | null
  balanceSheetQuarter?: DetailedBalanceSheetPayload | null
  balanceSheetAnnual?: DetailedBalanceSheetPayload | null
  capexFinancialQuarter?: CapexFinancialPayload | null
  capexFinancialAnnual?: CapexFinancialPayload | null
  debtDupontQuarter?: DebtDupontPayload | null
  debtDupontAnnual?: DebtDupontPayload | null
}

function fmtNum(n: number | null | undefined, dec = 0): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })
}

function fmtPeriod(dateStr: string, isQuarter: boolean): string {
  if (!dateStr) return ''
  if (!isQuarter) {
    return dateStr.slice(0, 4)
  }
  const parts = dateStr.split('-')
  if (parts.length < 2) return dateStr
  const y = parts[0].slice(2)
  const m = parseInt(parts[1], 10)
  const q = Math.ceil(m / 3)
  return `Q${q}/${y}`
}

function getQuarter(item: any): number | null {
  if (!item) return null
  if (typeof item.quarterNum === 'number') return item.quarterNum
  if (typeof item.quarter === 'number') return item.quarter
  if (typeof item.displayDate === 'string') {
    const m = item.displayDate.match(/Q([1-4])/i)
    if (m) return parseInt(m[1], 10)
  }
  if (typeof item.date === 'string') {
    const parts = item.date.split('-')
    if (parts.length >= 2) {
      const m = parseInt(parts[1], 10)
      if (!isNaN(m)) return Math.ceil(m / 3)
    }
  }
  return null
}

const customTooltipStyle: React.CSSProperties = {
  backgroundColor: 'rgba(15, 23, 42, 0.96)',
  borderColor: '#334155',
  borderRadius: '12px',
  fontSize: '11px',
  color: '#f8fafc',
  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
  backdropFilter: 'blur(8px)',
  pointerEvents: 'none',
}

// Tooltip hiển thị chi tiết số liệu (Gọn gàng theo khoản mục được chọn, 0 delay)
export const CustomChartTooltip = React.memo(function CustomChartTooltip({
  active,
  payload,
  label,
  activeItem,
  valueUnit = 'tỷ',
}: any) {
  if (!active || !payload || payload.length === 0) return null
  const qNum = getQuarter(payload[0]?.payload)

  // Khử trùng lặp khi nhiều series dùng chung 1 dataKey (VD: Area + Bar)
  const seenKeys = new Set<string>()
  const dedupedPayload = payload.filter((item: any) => {
    if (item?.tooltipType === 'none') return false
    const key = String(item?.dataKey ?? item?.name ?? '')
    if (!key) return true
    if (seenKeys.has(key)) return false
    seenKeys.add(key)
    return true
  })

  // Nếu người dùng đang hover vào một khoản mục cụ thể (activeItem):
  // Chỉ hiển thị đúng khoản mục đó để gọn gàng, không che đi biểu đồ
  let displayPayload = dedupedPayload
  if (activeItem) {
    const matched = dedupedPayload.filter(
      (item: any) => item.dataKey === activeItem || item.name === activeItem
    )
    if (matched.length > 0) {
      displayPayload = matched
    }
  }

  const rowData = payload[0]?.payload || {}

  return (
    <div
      style={customTooltipStyle}
      className="p-2 sm:p-2.5 shadow-2xl border border-slate-700/80 rounded-xl min-w-[140px] max-w-[280px]"
    >
      <div className="font-mono font-bold text-xs text-sky-400 border-b border-slate-700/60 pb-1 mb-1.5 flex items-center justify-between gap-2">
        <span>{label}</span>
        {qNum && (
          <span className="text-[10px] text-amber-300 font-extrabold bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/40 shrink-0">
            Quý {qNum}
          </span>
        )}
      </div>
      <div className="space-y-1 text-[11px]">
        {displayPayload.map((item: any, idx: number) => {
          if (item.value == null) return null
          const isPct = String(item.name).includes('%') || String(item.name).includes('YoY')
          const isRatio = String(item.name).includes('lần') || String(item.name).includes('Vòng')

          // Tính % trên tổng tài sản / tổng nguồn vốn / tổng doanh thu / tổng vay nếu đang hiển thị 1 mục:
          let itemPct: number | null = null
          if (activeItem && !isPct && !isRatio && typeof item.value === 'number') {
            const total =
              rowData.tongTS ||
              rowData.tongNV ||
              rowData.tongVay ||
              rowData.doanhThuThuan ||
              rowData.doanhThu ||
              (rowData.lntt ? Math.abs(rowData.lntt) : null)
            if (total && typeof total === 'number' && Math.abs(total) > 0) {
              itemPct = (Math.abs(item.value) / Math.abs(total)) * 100
            }
          }

          return (
            <div key={idx} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color || item.fill || '#38bdf8' }}
                />
                <span className="truncate max-w-[150px]">{item.name}:</span>
              </span>
              <span className="font-mono font-bold text-white shrink-0">
                {isPct
                  ? `${Number(item.value).toFixed(1)}%`
                  : isRatio
                  ? `${Number(item.value).toFixed(2)} lần`
                  : `${fmtNum(item.value)} ${valueUnit}${itemPct != null ? ` (${itemPct.toFixed(1)}%)` : ''}`}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
})

// Hook quản lý highlight khoản mục (Series / Bar Highlight chuẩn WiData)
export function useSeriesHighlight() {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

  const handleMouseEnter = useCallback((key: string) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    setHoveredKey(key)
  }, [])

  const handleMouseLeave = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      setHoveredKey(null)
    }, 150)
  }, [])

  const handleChartMouseLeave = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    setHoveredKey(null)
  }, [])

  const handleLegendEnter = useCallback((entry: any) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    if (entry?.dataKey) {
      setHoveredKey(String(entry.dataKey))
    }
  }, [])

  const handleLegendLeave = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setHoveredKey(null)
  }, [])

  const getBarProps = useCallback(
    (key: string) => ({
      fillOpacity: hoveredKey ? (hoveredKey === key ? 1 : 0.15) : 1,
      onMouseEnter: () => handleMouseEnter(key),
      onMouseLeave: handleMouseLeave,
    }),
    [hoveredKey, handleMouseEnter, handleMouseLeave]
  )

  const getLineProps = useCallback(
    (key: string) => ({
      strokeOpacity: hoveredKey ? (hoveredKey === key ? 1 : 0.2) : 1,
      strokeWidth: hoveredKey === key ? 3.5 : 2,
      onMouseEnter: () => handleMouseEnter(key),
      onMouseLeave: handleMouseLeave,
    }),
    [hoveredKey, handleMouseEnter, handleMouseLeave]
  )

  const getAreaProps = useCallback(
    (key: string, baseFillOpacity = 0.22) => ({
      strokeOpacity: hoveredKey ? (hoveredKey === key ? 1 : 0.2) : 1,
      fillOpacity: hoveredKey ? (hoveredKey === key ? Math.min(0.5, baseFillOpacity * 1.5) : 0.05) : baseFillOpacity,
      strokeWidth: hoveredKey === key ? 3 : 2,
      onMouseEnter: () => handleMouseEnter(key),
      onMouseLeave: handleMouseLeave,
    }),
    [hoveredKey, handleMouseEnter, handleMouseLeave]
  )

  return {
    hoveredKey,
    handleMouseEnter,
    handleMouseLeave,
    handleChartMouseLeave,
    handleLegendEnter,
    handleLegendLeave,
    getBarProps,
    getLineProps,
    getAreaProps,
  }
}

// ══════════════════════════════════════════════════════════════════
// CÁC COMPONENT BIỂU ĐỒ ĐỘC LẬP
// ══════════════════════════════════════════════════════════════════

export interface ExpandableChartCardProps {
  title: string
  icon: React.ComponentType<{ className?: string }>
  iconColor?: string
  hoverBorderColor?: string
  isQuarter?: boolean
  latestBadge?: React.ReactNode
  modalTitle?: string
  modalSubtitle?: string
  cardHeight?: number
  children: (height: number) => React.ReactNode
}

export const ExpandableChartCard = React.memo(function ExpandableChartCard({
  title,
  icon: Icon,
  iconColor = 'text-sky-400',
  hoverBorderColor = 'hover:border-sky-500/40',
  latestBadge,
  modalTitle,
  modalSubtitle,
  cardHeight,
  children,
}: ExpandableChartCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const chartAreaRef = useRef<HTMLDivElement>(null)
  const modalChartAreaRef = useRef<HTMLDivElement>(null)
  const effectiveHeight = cardHeight || 280

  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-border/70 bg-card/90 p-4 sm:p-5 shadow-xs transition-colors',
        hoverBorderColor
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3 mb-3">
        <div className="flex items-center gap-2 text-xs font-black uppercase text-foreground min-w-0">
          <Icon className={cn('size-4 shrink-0', iconColor)} />
          <span className="truncate">{title}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {latestBadge}
          <ChartDownloadButton
            targetRef={chartAreaRef}
            title={modalTitle || title}
            subtitle={modalSubtitle}
            fileName={modalTitle || title}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setIsExpanded(true)
            }}
            className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground bg-muted/60 hover:bg-muted px-2 py-0.5 rounded-md border border-border/50 transition-colors cursor-pointer"
            title="Phóng to / Mở rộng biểu đồ"
          >
            <Maximize2 className="size-3 text-sky-400" />
            <span className="hidden sm:inline">Mở rộng</span>
          </button>
        </div>
      </div>

      <div
        ref={chartAreaRef}
        className="w-full cursor-pointer group relative"
        style={{ height: effectiveHeight, minHeight: effectiveHeight }}
        onClick={() => setIsExpanded(true)}
        title="Bấm vào để phóng lớn biểu đồ"
      >
        <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
        {children(effectiveHeight)}
      </div>

      {isExpanded && (
        <ChartModal
          isOpen={isExpanded}
          onClose={() => setIsExpanded(false)}
          title={modalTitle || title}
          subtitle={modalSubtitle}
          badge={latestBadge}
          headerExtra={
            <ChartDownloadButton
              targetRef={modalChartAreaRef}
              title={modalTitle || title}
              subtitle={modalSubtitle}
              fileName={modalTitle || title}
              size="sm"
            />
          }
        >
          <div ref={modalChartAreaRef} className="relative h-[480px] sm:h-[540px] w-full pt-2">
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
            {children(520)}
          </div>
        </ChartModal>
      )}
    </div>
  )
})

// ── 1. Biểu đồ Doanh Thu Thuần ──
export const RevenueChartCard = React.memo(function RevenueChartCard({
  data,
  isQuarter,
  latest,
  cardHeight,
  title = 'Doanh Thu Thuần (Tỷ Đồng)',
}: {
  data: any[]
  isQuarter: boolean
  latest: any
  cardHeight?: number
  title?: string
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      cardHeight={cardHeight}
      title={title}
      icon={TrendingUp}
      iconColor="text-sky-400"
      hoverBorderColor="hover:border-sky-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded-md">
          {fmtNum(latest?.doanhThu)} tỷ {latest?.tangTruongDT != null ? `(${latest.tangTruongDT > 0 ? '+' : ''}${latest.tangTruongDT.toFixed(1)}%)` : ''}
        </span>
      }
      modalTitle={`${title} & Tăng Trưởng YoY`}
      modalSubtitle={`Dữ liệu tài chính chuỗi thời gian (${data.length} kỳ) · Theo ${isQuarter ? 'Quý' : 'Năm'}`}
    >
      {(height) => (
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart
            data={data}
            margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
            onMouseLeave={handleChartMouseLeave}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
            <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
            <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#888' }} unit="%" />
            <Tooltip
              content={<CustomChartTooltip activeItem={hoveredKey} />}
              isAnimationActive={false}
              animationDuration={0}
              cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
            />
            <Legend
              wrapperStyle={{ fontSize: '10.5px', paddingTop: '4px' }}
              onMouseEnter={handleLegendEnter}
              onMouseLeave={handleLegendLeave}
            />
            <Bar yAxisId="left" dataKey="doanhThu" name="Doanh thu thuần" fill="#38bdf8" radius={[3, 3, 0, 0]} {...getBarProps('doanhThu')} isAnimationActive={false} />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="tangTruongDT"
              name="Tăng trưởng YoY (%)"
              stroke="#f97316"
              dot={{ r: 2.5, fill: '#f97316' }}
              activeDot={{ r: 5 }}
              {...getLineProps('tangTruongDT')}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </ExpandableChartCard>
  )
})

// ── 2. Biểu đồ LNST Công Ty Mẹ ──
export const ProfitChartCard = React.memo(function ProfitChartCard({
  data,
  isQuarter,
  latest,
  cardHeight,
}: {
  data: any[]
  isQuarter: boolean
  latest: any
  cardHeight?: number
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      cardHeight={cardHeight}
      title="Lợi Nhuận Sau Thuế Công Ty Mẹ"
      icon={TrendingUp}
      iconColor="text-emerald-400"
      hoverBorderColor="hover:border-emerald-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
          {fmtNum(latest?.lnst)} tỷ {latest?.tangTruongLNST != null ? `(${latest.tangTruongLNST > 0 ? '+' : ''}${latest.tangTruongLNST.toFixed(1)}%)` : ''}
        </span>
      }
      modalTitle="Lợi Nhuận Sau Thuế Công Ty Mẹ & Tăng Trưởng YoY"
      modalSubtitle={`Dữ liệu tài chính chuỗi thời gian (${data.length} kỳ) · Theo ${isQuarter ? 'Quý' : 'Năm'}`}
    >
      {(height) => (
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart
            data={data}
            margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
            onMouseLeave={handleChartMouseLeave}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
            <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
            <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#888' }} unit="%" />
            <Tooltip
              content={<CustomChartTooltip activeItem={hoveredKey} />}
              isAnimationActive={false}
              animationDuration={0}
              cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
            />
            <Legend
              wrapperStyle={{ fontSize: '10.5px', paddingTop: '4px' }}
              onMouseEnter={handleLegendEnter}
              onMouseLeave={handleLegendLeave}
            />
            <Bar yAxisId="left" dataKey="lnst" name="LNST cổ đông mẹ" fill="#2dd4bf" radius={[3, 3, 0, 0]} {...getBarProps('lnst')} isAnimationActive={false} />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="tangTruongLNST"
              name="Tăng trưởng YoY (%)"
              stroke="#eab308"
              dot={{ r: 2.5, fill: '#eab308' }}
              activeDot={{ r: 5 }}
              {...getLineProps('tangTruongLNST')}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </ExpandableChartCard>
  )
})

// ── 3. Biểu đồ Kế Hoạch & Thực Hiện (Theo Năm) ──
const PlanChartCard = React.memo(function PlanChartCard({
  planChartPoints,
  latestPlan,
}: {
  planChartPoints: any[]
  latestPlan: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="KQKD Kế Hoạch & Thực Hiện (Năm)"
      icon={Target}
      iconColor="text-amber-400"
      hoverBorderColor="hover:border-amber-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md">
          {latestPlan?.pctDatLNST != null ? `Đạt ${latestPlan.pctDatLNST.toFixed(0)}% KH` : 'Dự phóng'}
        </span>
      }
      modalTitle="Kết Quả Kinh Doanh Kế Hoạch & Thực Hiện (Năm)"
      modalSubtitle="So sánh Doanh thu, Lợi nhuận thực hiện với Nghị quyết ĐHĐCĐ qua các năm"
    >
      {(height) =>
        planChartPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={planChartPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#888' }} unit="%" />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
              />
              <Legend
                wrapperStyle={{ fontSize: '10px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Bar yAxisId="left" dataKey="keHoachDT" name="DT Kế hoạch" fill="#6366f1" radius={[2, 2, 0, 0]} {...getBarProps('keHoachDT')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="thucHienDT" name="DT Thực hiện" fill="#0ea5e9" radius={[2, 2, 0, 0]} {...getBarProps('thucHienDT')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="keHoachLNST" name="LNST Kế hoạch" fill="#f59e0b" radius={[2, 2, 0, 0]} {...getBarProps('keHoachLNST')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="thucHienLNST" name="LNST Thực hiện" fill="#10b981" radius={[2, 2, 0, 0]} {...getBarProps('thucHienLNST')} isAnimationActive={false} />
              <Line yAxisId="right" type="monotone" dataKey="pctDatLNST" name="% Đạt LNST" stroke="#fbbf24" dot={{ r: 3.5, fill: '#fbbf24' }} {...getLineProps('pctDatLNST')} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật số liệu kế hoạch kinh doanh
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 4. Biểu đồ Cơ Cấu Lợi Nhuận Trước Thuế ──
const ProfitStructureChartCard = React.memo(function ProfitStructureChartCard({
  profitPoints,
  latestProfit,
}: {
  profitPoints: any[]
  isQuarter?: boolean
  latestProfit: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="Cơ Cấu Lợi Nhuận Trước Thuế"
      icon={PieChart}
      iconColor="text-indigo-400"
      hoverBorderColor="hover:border-indigo-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-md">
          LNTT: {latestProfit?.lntt != null ? `${fmtNum(latestProfit.lntt)} tỷ` : '—'}
        </span>
      }
      modalTitle="Cơ Cấu Lợi Nhuận Trước Thuế (Chuẩn WiData)"
      modalSubtitle={`Bóc tách Lợi nhuận HĐKD chính, Lợi nhuận tài chính & Lợi nhuận khác (${profitPoints.length} kỳ)`}
    >
      {(height) =>
        profitPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={profitPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9.5px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Bar yAxisId="left" dataKey="lnKDChinh" name="Lợi nhuận thuần từ HĐKD chính" stackId="pbt" fill="#4f46e5" {...getBarProps('lnKDChinh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="lnLDLK" name="Lãi lỗ từ công ty LDLK" stackId="pbt" fill="#14b8a6" {...getBarProps('lnLDLK')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="lnTaiChinh" name="Lợi nhuận tài chính" stackId="pbt" fill="#facc15" {...getBarProps('lnTaiChinh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="lnKhac" name="Lợi nhuận khác (*)" stackId="pbt" fill="#d946ef" radius={[2, 2, 0, 0]} {...getBarProps('lnKhac')} isAnimationActive={false} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="lntt"
                name="Lợi nhuận trước thuế (LNTT)"
                stroke="#f97316"
                dot={{ r: 2.5, fill: '#f97316' }}
                activeDot={{ r: 5 }}
                {...getLineProps('lntt')}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật chi tiết cơ cấu lợi nhuận
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 5. Biểu đồ TÀI SẢN (Bóc Tách Chi Tiết Chuẩn 100% WiData) ──
export const DetailedAssetChartCard = React.memo(function DetailedAssetChartCard({
  balancePoints,
  isQuarter,
  latestPoint,
  cardHeight,
}: {
  balancePoints: any[]
  isQuarter?: boolean
  latestPoint: any
  cardHeight?: number
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      cardHeight={cardHeight}
      title="TÀI SẢN (Tỷ Đồng)"
      icon={Wallet}
      iconColor="text-sky-400"
      hoverBorderColor="hover:border-sky-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded-md">
          Tổng TS: {latestPoint?.tongTS != null ? `${fmtNum(latestPoint.tongTS)} tỷ` : '—'}
        </span>
      }
      modalTitle="Cơ Cấu Tài Sản (Bóc Tách Chi Tiết Chuẩn WiData)"
      modalSubtitle={`Tiền mặt, Đầu tư ngắn hạn, Phải thu, Tồn kho, TSCĐ (${balancePoints.length} kỳ)`}
    >
      {(height) =>
        balancePoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={balancePoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              {/* Stacked Bars chuẩn 100% hình ảnh WiData: TS khác -> ĐTTC dài hạn -> TSCĐ -> Tồn kho -> Phải thu -> ĐTTC ngắn hạn -> Tiền */}
              <Bar yAxisId="left" dataKey="tsKhac" name="Tài sản khác" stackId="ts" fill="#64748b" {...getBarProps('tsKhac')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="dtdh" name="Đầu tư tài chính dài hạn" stackId="ts" fill="#334155" {...getBarProps('dtdh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="tscd" name="Tài sản cố định" stackId="ts" fill="#f43f5e" {...getBarProps('tscd')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="tk" name="Hàng tồn kho" stackId="ts" fill="#f59e0b" {...getBarProps('tk')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="pt" name="Các khoản phải thu" stackId="ts" fill="#c084fc" {...getBarProps('pt')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="dtnh" name="Đầu tư tài chính ngắn hạn" stackId="ts" fill="#2dd4bf" {...getBarProps('dtnh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="tien" name="Tiền và tương đương tiền" stackId="ts" fill="#38bdf8" radius={[2, 2, 0, 0]} {...getBarProps('tien')} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật số liệu bảng cân đối tài sản
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 6. Biểu đồ NGUỒN VỐN (Bóc Tách Chi Tiết Chuẩn 100% WiData) ──
export const DetailedCapitalChartCard = React.memo(function DetailedCapitalChartCard({
  balancePoints,
  isQuarter,
  latestPoint,
  cardHeight,
}: {
  balancePoints: any[]
  isQuarter?: boolean
  latestPoint: any
  cardHeight?: number
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      cardHeight={cardHeight}
      title="NGUỒN VỐN (Tỷ Đồng)"
      icon={Layers}
      iconColor="text-emerald-400"
      hoverBorderColor="hover:border-emerald-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
          Tổng NV: {latestPoint?.tongNV != null ? `${fmtNum(latestPoint.tongNV)} tỷ` : '—'}
        </span>
      }
      modalTitle="Cơ Cấu Nguồn Vốn (Bóc Tách Chi Tiết Chuẩn WiData)"
      modalSubtitle={`Vốn chủ sở hữu, Vay ngắn hạn, Vay dài hạn, Phải trả người bán (${balancePoints.length} kỳ)`}
    >
      {(height) =>
        balancePoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={balancePoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              {/* Stacked Bars chuẩn 100% WiData: VCSH -> Người mua trả trước -> Phải trả người bán -> Nguồn vốn khác -> Vay dài hạn -> Vay ngắn hạn */}
              <Bar yAxisId="left" dataKey="vcsh" name="Vốn chủ sở hữu" stackId="nv" fill="#3b82f6" {...getBarProps('vcsh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="nmtt" name="Người mua trả trước" stackId="nv" fill="#f97316" {...getBarProps('nmtt')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="ptnb" name="Phải trả người bán" stackId="nv" fill="#a855f7" {...getBarProps('ptnb')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="nvKhac" name="Nguồn vốn khác" stackId="nv" fill="#64748b" {...getBarProps('nvKhac')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="vdh" name="Vay và thuê tài chính dài hạn" stackId="nv" fill="#facc15" {...getBarProps('vdh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="vnh" name="Vay và thuê tài chính ngắn hạn" stackId="nv" fill="#f43f5e" radius={[2, 2, 0, 0]} {...getBarProps('vnh')} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật số liệu bảng cân đối nguồn vốn
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 7. Biểu đồ LƯU CHUYỂN TIỀN (Chuẩn 100% WiData) ──
export const DetailedCashFlowChartCard = React.memo(function DetailedCashFlowChartCard({
  balancePoints,
  isQuarter,
  latestPoint,
  cardHeight,
}: {
  balancePoints: any[]
  isQuarter?: boolean
  latestPoint: any
  cardHeight?: number
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      cardHeight={cardHeight}
      title="LƯU CHUYỂN TIỀN (Tỷ Đồng)"
      icon={Activity}
      iconColor="text-amber-400"
      hoverBorderColor="hover:border-amber-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md">
          OCF: {latestPoint?.ocf != null ? `${fmtNum(latestPoint.ocf)} tỷ` : '—'}
        </span>
      }
      modalTitle="Lưu Chuyển Tiền Tệ Thuần (OCF, ICF, CFF)"
      modalSubtitle={`Dòng tiền từ HĐKD, HĐ đầu tư & HĐ tài chính (${balancePoints.length} kỳ)`}
    >
      {(height) =>
        balancePoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={balancePoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              {/* Stacked Bars với stackId="cf": Recharts tự động xếp các giá trị dương lên trên 0, giá trị âm xuống dưới 0 chuẩn 100% WiData */}
              <Bar yAxisId="left" dataKey="cff" name="LCTT từ hoạt động tài chính" stackId="cf" fill="#facc15" {...getBarProps('cff')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="icf" name="LCTT từ hoạt động đầu tư" stackId="cf" fill="#14b8a6" {...getBarProps('icf')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="ocf" name="LCTT từ hoạt động kinh doanh" stackId="cf" fill="#6366f1" {...getBarProps('ocf')} isAnimationActive={false} />
              {/* Line Lưu chuyển tiền thuần trong kỳ (Đường đỏ hồng uốn lượn) */}
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="netCash"
                name="Lưu chuyển tiền thuần trong kỳ"
                stroke="#f43f5e"
                dot={{ r: 2.5, fill: '#f43f5e' }}
                activeDot={{ r: 5 }}
                {...getLineProps('netCash')}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật số liệu báo cáo lưu chuyển tiền tệ
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 7B. Biểu đồ CAPEX VÀ KHẤU HAO (Chuẩn 100% WiData) ──
const DetailedCapexDepreciationCard = React.memo(function DetailedCapexDepreciationCard({
  capexPoints,
  latestPoint,
}: {
  capexPoints: any[]
  isQuarter?: boolean
  latestPoint: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="CAPEX VÀ KHẤU HAO"
      icon={TrendingUp}
      iconColor="text-amber-400"
      hoverBorderColor="hover:border-amber-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md">
          Capex: {latestPoint?.capex != null ? `${fmtNum(latestPoint.capex)} tỷ` : '—'}
        </span>
      }
      modalTitle="Chi Đầu Tư TSCĐ (Capex) & Khấu Hao"
      modalSubtitle={`Chi tiêu mua sắm TSCĐ và Chi phí khấu hao tài sản (${capexPoints.length} kỳ)`}
    >
      {(height) =>
        capexPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={capexPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              {/* Cột Chi mua sắm xây dựng TSCĐ (Dương) */}
              <Bar yAxisId="left" dataKey="capex" name="Tiền chi mua sắm xây dựng TSCĐ" fill="#0d9488" {...getBarProps('capex')} isAnimationActive={false} />
              {/* Cột Khấu hao tài sản cố định (Âm dưới 0 như chuẩn WiData) */}
              <Bar yAxisId="left" dataKey="khauHao" name="Khấu hao tài sản cố định" fill="#eab308" {...getBarProps('khauHao')} isAnimationActive={false} />
              {/* Đường Line Area CAPEX màu cam/nâu bao đỉnh */}
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="capex"
                name="CAPEX"
                stroke="#f97316"
                strokeWidth={2}
                fill="rgba(249, 115, 22, 0.15)"
                fillOpacity={hoveredKey ? (hoveredKey === 'capex' ? 0.35 : 0.05) : 0.15}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Chưa có dữ liệu Capex & Khấu hao
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 7C. Biểu đồ DỰ PHÒNG (Chuẩn 100% WiData) ──
const DetailedProvisionCard = React.memo(function DetailedProvisionCard({
  provisionPoints,
  latestPoint,
}: {
  provisionPoints: any[]
  isQuarter?: boolean
  latestPoint: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="DỰ PHÒNG"
      icon={Briefcase}
      iconColor="text-purple-400"
      hoverBorderColor="hover:border-purple-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-md">
          Tổng DP: {latestPoint?.tongDuPhong != null ? `${fmtNum(latestPoint.tongDuPhong)} tỷ` : '—'}
        </span>
      }
      modalTitle="Chi Phí Dự Phòng (WiData Standard)"
      modalSubtitle={`Dự phòng giảm giá hàng tồn kho, nợ khó đòi & đầu tư tài chính (${provisionPoints.length} kỳ)`}
    >
      {(height) =>
        provisionPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={provisionPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Bar yAxisId="left" dataKey="dpPhaiThuDH" name="Dự phòng phải thu dài hạn" stackId="dp" fill="#dc2626" {...getBarProps('dpPhaiThuDH')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="dpDauTuTC" name="Dự phòng tổn thất đầu tư vào đơn vị khác" stackId="dp" fill="#ec4899" {...getBarProps('dpDauTuTC')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="dpHangTonKho" name="Dự phòng hàng tồn kho" stackId="dp" fill="#eab308" {...getBarProps('dpHangTonKho')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="dpPhaiThuNH" name="Dự phòng phải thu ngắn hạn khó đòi" stackId="dp" fill="#6366f1" {...getBarProps('dpPhaiThuNH')} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Chưa có dữ liệu Dự phòng
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 7D. Biểu đồ DOANH THU & CHI PHÍ TÀI CHÍNH (Chuẩn 100% WiData) ──
const DetailedFinancialRevenueExpenseCard = React.memo(function DetailedFinancialRevenueExpenseCard({
  financialPoints,
  latestPoint,
}: {
  financialPoints: any[]
  isQuarter?: boolean
  latestPoint: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="DOANH THU & CHI PHÍ TÀI CHÍNH"
      icon={DollarSign}
      iconColor="text-sky-400"
      hoverBorderColor="hover:border-sky-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded-md">
          DT TC: {latestPoint?.dtTaiChinh != null ? `${fmtNum(latestPoint.dtTaiChinh)} tỷ` : '—'}
        </span>
      }
      modalTitle="Doanh Thu Tài Chính & Chi Phí Tài Chính"
      modalSubtitle={`Doanh thu tài chính, Chi phí tài chính và riêng Chi phí lãi vay (${financialPoints.length} kỳ)`}
    >
      {(height) =>
        financialPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={financialPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Bar yAxisId="left" dataKey="cpTaiChinhKhac" name="Chi phí tài chính khác" stackId="cptc" fill="#8b5cf6" {...getBarProps('cpTaiChinhKhac')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="cpLaiVay" name="Chi phí lãi vay" stackId="cptc" fill="#eab308" {...getBarProps('cpLaiVay')} isAnimationActive={false} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="dtTaiChinh"
                name="Doanh thu tài chính"
                stroke="#38bdf8"
                dot={{ r: 2.5, fill: '#38bdf8' }}
                activeDot={{ r: 5 }}
                {...getLineProps('dtTaiChinh')}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Chưa có dữ liệu Doanh thu & Chi phí tài chính
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 7E. Biểu đồ VAY VÀ NỢ THUÊ TÀI CHÍNH (Chuẩn 100% WiData) ──
const DetailedDebtStructureCard = React.memo(function DetailedDebtStructureCard({
  debtPoints,
  latestPoint,
}: {
  debtPoints: any[]
  isQuarter?: boolean
  latestPoint: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="VAY VÀ NỢ THUÊ TÀI CHÍNH"
      icon={Percent}
      iconColor="text-rose-400"
      hoverBorderColor="hover:border-rose-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-md">
          Tổng vay: {latestPoint?.tongVay != null ? `${fmtNum(latestPoint.tongVay)} tỷ` : '—'}
        </span>
      }
      modalTitle="Cơ Cấu Vay & Nợ Thuê Tài Chính (Ngắn Hạn & Dài Hạn)"
      modalSubtitle={`Dư nợ vay ngắn hạn, dài hạn và Tỷ lệ Vay / VCSH (D/E) (${debtPoints.length} kỳ)`}
    >
      {(height) =>
        debtPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={debtPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Bar yAxisId="left" dataKey="vayNganHan" name="Vay và thuê TC ngắn hạn" stackId="debt" fill="#f43f5e" {...getBarProps('vayNganHan')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="vayDaiHan" name="Vay và thuê TC dài hạn" stackId="debt" fill="#f97316" {...getBarProps('vayDaiHan')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="thueTaiChinh" name="Thuê tài chính" stackId="debt" fill="#10b981" {...getBarProps('thueTaiChinh')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="traiPhieu" name="Trái phiếu phát hành" stackId="debt" fill="#eab308" {...getBarProps('traiPhieu')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="noDHKhac" name="Nợ dài hạn khác" stackId="debt" fill="#8b5cf6" radius={[2, 2, 0, 0]} {...getBarProps('noDHKhac')} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Chưa có dữ liệu Vay & Nợ thuê tài chính
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 7F. Biểu đồ MÔ HÌNH DUPONT (Chuẩn 100% WiData) ──
const DetailedDupontCard = React.memo(function DetailedDupontCard({
  dupontPoints,
  latestPoint,
}: {
  dupontPoints: any[]
  isQuarter?: boolean
  latestPoint: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="MÔ HÌNH DUPONT (PHÂN TÍCH ROE)"
      icon={Activity}
      iconColor="text-teal-400"
      hoverBorderColor="hover:border-teal-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-teal-400 bg-teal-500/10 border border-teal-500/20 px-2 py-0.5 rounded-md">
          ROE: {latestPoint?.roe != null ? `${latestPoint.roe.toFixed(1)}%` : '—'}
        </span>
      }
      modalTitle="Phân Tích Lợi Nhuận Mô Hình DuPont 3 Thành Phần"
      modalSubtitle={`Biên ròng × Vòng quay tài sản × Đòn bẩy tài chính (${dupontPoints.length} kỳ)`}
    >
      {(height) =>
        dupontPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={dupontPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              {/* Trục trái: Tỷ lệ % (ROE và Biên lãi ròng) */}
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}%`} />
              {/* Trục phải: Hệ số lần/vòng (Đòn bẩy tài chính và Vòng quay tài sản) */}
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Number(v).toFixed(1)}x`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              {/* Cột ROE (%) */}
              <Bar yAxisId="left" dataKey="roe" name="ROE (%)" fill="#14b8a6" radius={[2, 2, 0, 0]} {...getBarProps('roe')} isAnimationActive={false} />
              {/* Line: Đòn bẩy tài chính (Tổng tài sản / Vốn chủ sở hữu) */}
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="equityMultiplier"
                name="Tổng tài sản/Vốn chủ sở hữu (Đòn bẩy)"
                stroke="#f43f5e"
                dot={{ r: 3, fill: '#f43f5e' }}
                {...getLineProps('equityMultiplier')}
                isAnimationActive={false}
              />
              {/* Line: Vòng quay tài sản */}
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="assetTurnover"
                name="Vòng quay tài sản (lần)"
                stroke="#eab308"
                strokeDasharray="4 2"
                dot={{ r: 2.5, fill: '#eab308' }}
                {...getLineProps('assetTurnover')}
                isAnimationActive={false}
              />
              {/* Line: Biên lợi nhuận ròng (%) */}
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="netMargin"
                name="Biên lãi ròng (%)"
                stroke="#6366f1"
                dot={{ r: 2.5, fill: '#6366f1' }}
                {...getLineProps('netMargin')}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Chưa có dữ liệu Mô hình DuPont
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 8. Biểu đồ BÓC TÁCH CHI PHÍ KINH DOANH (Chuẩn 100% WiData) ──
const CostBreakdownChartCard = React.memo(function CostBreakdownChartCard({
  costPoints,
  latestCost,
}: {
  costPoints: any[]
  isQuarter?: boolean
  latestCost: any
}) {
  const { hoveredKey, handleChartMouseLeave, handleLegendEnter, handleLegendLeave, getBarProps, getLineProps } =
    useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="Bóc Tách Chi Phí Kinh Doanh"
      icon={Briefcase}
      iconColor="text-rose-400"
      hoverBorderColor="hover:border-rose-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-md">
          CPBH: {latestCost?.cpBanHang != null ? `${fmtNum(latestCost.cpBanHang)} tỷ` : '—'}
        </span>
      }
      modalTitle="Bóc Tách Chi Phí Bán Hàng & Quản Lý Doanh Nghiệp (SG&A)"
      modalSubtitle={`Chi phí bán hàng, Chi phí QLDN và Tổng chi phí SG&A (${costPoints.length} kỳ)`}
    >
      {(height) =>
        costPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={costPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9.5px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Bar yAxisId="left" dataKey="giaVon" name="Chi phí giá vốn" stackId="cost" fill="#f87171" {...getBarProps('giaVon')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="cpBanHang" name="Chi phí bán hàng" stackId="cost" fill="#2dd4bf" {...getBarProps('cpBanHang')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="cpQuanLy" name="Chi phí quản lý" stackId="cost" fill="#818cf8" {...getBarProps('cpQuanLy')} isAnimationActive={false} />
              <Bar yAxisId="left" dataKey="cpLaiVay" name="Chi phí lãi vay" stackId="cost" fill="#facc15" radius={[2, 2, 0, 0]} {...getBarProps('cpLaiVay')} isAnimationActive={false} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="doanhThuThuan"
                name="Doanh thu thuần"
                stroke="#e2e8f0"
                dot={{ r: 2.5, fill: '#e2e8f0' }}
                activeDot={{ r: 5 }}
                {...getLineProps('doanhThuThuan')}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật chi tiết bóc tách chi phí
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ── 9. Biểu đồ TỶ TRỌNG CHI PHÍ (% Trên Doanh Thu - Chuẩn 100% WiData) ──
const CostRatioChartCard = React.memo(function CostRatioChartCard({
  costPoints,
  latestCost,
}: {
  costPoints: any[]
  isQuarter?: boolean
  latestCost: any
}) {
  const {
    hoveredKey,
    handleMouseEnter,
    handleMouseLeave,
    handleChartMouseLeave,
    handleLegendEnter,
    handleLegendLeave,
    getLineProps,
  } = useSeriesHighlight()

  return (
    <ExpandableChartCard
      title="Tỷ Trọng Chi Phí"
      icon={PieChart}
      iconColor="text-emerald-400"
      hoverBorderColor="hover:border-emerald-500/40"
      latestBadge={
        <span className="font-mono text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
          SG&A/DTT: {latestCost?.sgaOverRev != null ? `${latestCost.sgaOverRev.toFixed(1)}%` : '—'}
        </span>
      }
      modalTitle="Tỷ Trọng Chi Phí Hoạt Động Trên Doanh Thu Thuần"
      modalSubtitle={`Tỷ lệ Chi phí bán hàng / DTT, Chi phí QLDN / DTT và SG&A / DTT (%) (${costPoints.length} kỳ)`}
    >
      {(height) =>
        costPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height={height}>
            <ComposedChart
              data={costPoints}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: '#888' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#888' }} unit="%" domain={[0, 'auto']} />
              <Tooltip
                content={<CustomChartTooltip activeItem={hoveredKey} />}
                isAnimationActive={false}
                animationDuration={0}
                cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '3 3' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '9.5px', paddingTop: '4px' }}
                onMouseEnter={handleLegendEnter}
                onMouseLeave={handleLegendLeave}
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="pctGiaVon"
                name="% Chi phí giá vốn"
                stroke="#f87171"
                fill="#f87171"
                strokeOpacity={hoveredKey ? (hoveredKey === 'pctGiaVon' ? 1 : 0.2) : 1}
                fillOpacity={hoveredKey ? (hoveredKey === 'pctGiaVon' ? 0.35 : 0.05) : 0.22}
                strokeWidth={hoveredKey === 'pctGiaVon' ? 3 : 2}
                onMouseEnter={() => handleMouseEnter('pctGiaVon')}
                onMouseLeave={handleMouseLeave}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="pctBanHang"
                name="% Chi phí bán hàng"
                stroke="#2dd4bf"
                dot={{ r: 2.5, fill: '#2dd4bf' }}
                activeDot={{ r: 5 }}
                {...getLineProps('pctBanHang')}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="pctQuanLy"
                name="% Chi phí quản lý"
                stroke="#818cf8"
                dot={{ r: 2.5, fill: '#818cf8' }}
                activeDot={{ r: 5 }}
                {...getLineProps('pctQuanLy')}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="pctLaiVay"
                name="% Chi phí lãi vay"
                stroke="#facc15"
                dot={{ r: 2.5, fill: '#facc15' }}
                activeDot={{ r: 5 }}
                {...getLineProps('pctLaiVay')}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang cập nhật chi tiết tỷ trọng chi phí
          </div>
        )
      }
    </ExpandableChartCard>
  )
})

// ══════════════════════════════════════════════════════════════════
// COMPONENT CHÍNH
// ══════════════════════════════════════════════════════════════════
export function GeneralDetailedFinancialCharts({
  symbol,
  quarterData,
  annualData,
  businessPlanData = null,
  profitStructureQuarter = null,
  profitStructureAnnual = null,
  costBreakdownQuarter = null,
  costBreakdownAnnual = null,
  balanceSheetQuarter = null,
  balanceSheetAnnual = null,
  capexFinancialQuarter = null,
  capexFinancialAnnual = null,
  debtDupontQuarter = null,
  debtDupontAnnual = null,
}: GeneralDetailedFinancialChartsProps) {
  const qDates = quarterData?.newFiscalDateQuarter || []
  const aDates = annualData?.newFiscalDateYear || []
  const hasQuarter = qDates.length > 0
  const hasAnnual = aDates.length > 0

  // Tự động nhận diện doanh nghiệp báo cáo theo năm (ví dụ NAS chỉ có số liệu quý cũ từ 2017, năm cập nhật đến 2025)
  const isAnnualDefault = useMemo(() => {
    if (!hasQuarter && hasAnnual) return true
    if (hasQuarter && hasAnnual) {
      const qLatest = qDates[qDates.length - 1]
      const aLatest = aDates[aDates.length - 1]
      const qYear = parseInt(qLatest?.slice(0, 4) || '0', 10)
      const aYear = parseInt(aLatest?.slice(0, 4) || '0', 10)
      if (aYear > qYear) return true
      if (qDates.length <= 4 && aDates.length >= 4 && aYear >= qYear) return true
    }
    return false
  }, [hasQuarter, hasAnnual, qDates, aDates])

  // Khởi tạo kỳ: nếu là doanh nghiệp chỉ báo cáo năm hoặc số liệu quý đã ngừng thì tự động hiển thị Theo Năm
  const [periodType, setPeriodType] = useState<'quarter' | 'annual'>(() => {
    if (isAnnualDefault) return 'annual'
    if (hasQuarter) return 'quarter'
    if (hasAnnual) return 'annual'
    return 'quarter'
  })

  const userChangedPeriodRef = useRef(false)
  const lastSymbolRef = useRef(symbol)

  useEffect(() => {
    if (lastSymbolRef.current !== symbol) {
      lastSymbolRef.current = symbol
      userChangedPeriodRef.current = false
      setPeriodType(isAnnualDefault ? 'annual' : 'quarter')
    }
  }, [symbol, isAnnualDefault])

  useEffect(() => {
    if (!userChangedPeriodRef.current && isAnnualDefault && periodType !== 'annual') {
      setPeriodType('annual')
    }
  }, [isAnnualDefault, periodType])

  // Tự động chuyển kỳ hiệu lực nếu kỳ đang chọn không có dữ liệu mà kỳ còn lại có dữ liệu
  const effectivePeriodType = useMemo<'quarter' | 'annual'>(() => {
    if (periodType === 'quarter' && !hasQuarter && hasAnnual) return 'annual'
    if (periodType === 'annual' && !hasAnnual && hasQuarter) return 'quarter'
    return periodType
  }, [periodType, hasQuarter, hasAnnual])

  const currentData = effectivePeriodType === 'quarter' ? quarterData : annualData

  // 1. Dữ liệu chuỗi thời gian cho các biểu đồ tài chính cơ bản
  const chartPoints = useMemo(() => {
    if (!currentData) return []
    const dates: string[] =
      effectivePeriodType === 'quarter'
        ? currentData.newFiscalDateQuarter || []
        : currentData.newFiscalDateYear || []

    return dates.map((d, i) => {
      const nguyenGia = currentData.tsNguyenGiaTscdHuuHinh?.[i] || 0
      const khauHao = Math.abs(currentData.tsKhauHaoTscdHuuHinhLuyKe?.[i] || 0)
      const pctKhauHao = nguyenGia > 0 ? (khauHao / nguyenGia) * 100 : null
      const qNum = effectivePeriodType === 'quarter' ? Math.ceil(parseInt(d.split('-')[1], 10) / 3) : null

      return {
        date: d,
        displayDate: fmtPeriod(d, effectivePeriodType === 'quarter'),
        quarterNum: qNum,
        doanhThu: currentData.doanhSoThuan?.[i] || 0,
        tangTruongDT: currentData.tangTruongDoanhSoThuanYoY?.[i] != null ? Number(currentData.tangTruongDoanhSoThuanYoY[i]) : null,
        lnst: currentData.lnst?.[i] || 0,
        tangTruongLNST: currentData.tangTruongLNSTYoY?.[i] != null ? Number(currentData.tangTruongLNSTYoY[i]) : null,
        bienGop: currentData.bienLoiNhuanGop?.[i] != null ? Number(currentData.bienLoiNhuanGop[i]) : null,
        bienRong: currentData.bienLoiNhuanRong?.[i] != null ? Number(currentData.bienLoiNhuanRong[i]) : null,
        roe: currentData.ROECuoiKy?.[i] != null ? Number(currentData.ROECuoiKy[i]) : null,
        roa: currentData.ROACuoiKy?.[i] != null ? Number(currentData.ROACuoiKy[i]) : null,
        nguyenGia,
        khauHao,
        pctKhauHao: pctKhauHao != null ? parseFloat(pctKhauHao.toFixed(1)) : null,
        vongQuayTonKho: currentData.hangTonKhoVongQuay?.[i] != null ? Number(currentData.hangTonKhoVongQuay[i]) : null,
      }
    })
  }, [currentData, effectivePeriodType])

  const displayPoints = useMemo(() => {
    if (effectivePeriodType === 'quarter') {
      return chartPoints.slice(-20)
    }
    return chartPoints
  }, [chartPoints, effectivePeriodType])

  // 2. Dữ liệu Kế hoạch & Dự phóng KQKD
  const planChartPoints = useMemo(() => {
    if (businessPlanData?.data && Array.isArray(businessPlanData.data) && businessPlanData.data.length > 0) {
      const sorted = [...businessPlanData.data].sort((a, b) => a.year - b.year).slice(-5)
      return sorted.map((p) => {
        const fullYear = p.quarter?.find((q: any) => q.quarter === 0)
        return {
          year: `${p.year}`,
          keHoachDT: p.isa3 != null ? Number(p.isa3) : null,
          thucHienDT: fullYear?.isa3_report != null ? Number(fullYear.isa3_report) : null,
          keHoachLNST: p.isa22 != null ? Number(p.isa22) : null,
          thucHienLNST: fullYear?.isa22_report != null ? Number(fullYear.isa22_report) : null,
          pctDatLNST: fullYear?.isa22_percent != null ? Number(fullYear.isa22_percent) : null,
        }
      })
    }

    if (annualData?.newFiscalDateYear && annualData.newFiscalDateYear.length > 0) {
      const years = annualData.newFiscalDateYear.slice(-5)
      return years.map((d) => {
        const idx = annualData.newFiscalDateYear!.indexOf(d)
        return {
          year: d.slice(0, 4),
          keHoachDT: null,
          thucHienDT: annualData.doanhSoThuan?.[idx] || 0,
          keHoachLNST: null,
          thucHienLNST: annualData.lnst?.[idx] || 0,
          pctDatLNST: null,
        }
      })
    }

    return []
  }, [businessPlanData, annualData])

  // 3. Dữ liệu CƠ CẤU LỢI NHUẬN TRƯỚC THUẾ
  const currentProfitStructure =
    effectivePeriodType === 'quarter' ? profitStructureQuarter : profitStructureAnnual

  const profitPoints = useMemo(() => {
    if (!currentProfitStructure?.points || currentProfitStructure.points.length === 0) {
      return []
    }
    const pointsWithQ = currentProfitStructure.points.map((p) => ({
      ...p,
      quarterNum: effectivePeriodType === 'quarter' ? Math.ceil(parseInt(p.date.split('-')[1], 10) / 3) : null,
    }))
    if (effectivePeriodType === 'quarter') {
      return pointsWithQ.slice(-20)
    }
    return pointsWithQ
  }, [currentProfitStructure, effectivePeriodType])

  // 4. Dữ liệu BẢNG CÂN ĐỐI (TÀI SẢN, NGUỒN VỐN & LƯU CHUYỂN TIỀN - Chuẩn 100% WiData)
  const currentBalanceSheet =
    effectivePeriodType === 'quarter' ? balanceSheetQuarter : balanceSheetAnnual

  const balancePoints = useMemo(() => {
    if (!currentBalanceSheet?.points || currentBalanceSheet.points.length === 0) {
      return []
    }
    const pointsWithQ = currentBalanceSheet.points.map((p) => ({
      ...p,
      quarterNum: effectivePeriodType === 'quarter' ? Math.ceil(parseInt(p.date.split('-')[1], 10) / 3) : null,
    }))
    if (effectivePeriodType === 'quarter') {
      return pointsWithQ.slice(-20)
    }
    return pointsWithQ
  }, [currentBalanceSheet, effectivePeriodType])

  // 5. Dữ liệu BÓC TÁCH CHI PHÍ & TỶ TRỌNG CHI PHÍ
  const currentCostBreakdown =
    effectivePeriodType === 'quarter' ? costBreakdownQuarter : costBreakdownAnnual

  const costPoints = useMemo(() => {
    if (!currentCostBreakdown?.points || currentCostBreakdown.points.length === 0) {
      return []
    }
    const pointsWithQ = currentCostBreakdown.points.map((p) => ({
      ...p,
      quarterNum: effectivePeriodType === 'quarter' ? Math.ceil(parseInt(p.date.split('-')[1], 10) / 3) : null,
    }))
    if (effectivePeriodType === 'quarter') {
      return pointsWithQ.slice(-20)
    }
    return pointsWithQ
  }, [currentCostBreakdown, effectivePeriodType])

  // 6. Dữ liệu CAPEX & KHẤU HAO, DỰ PHÒNG, DOANH THU & CP TÀI CHÍNH (Chuẩn WiData)
  const currentCapexFinancial =
    effectivePeriodType === 'quarter' ? capexFinancialQuarter : capexFinancialAnnual

  const capexFinancialPoints = useMemo(() => {
    if (!currentCapexFinancial?.points || currentCapexFinancial.points.length === 0) {
      return []
    }
    const pointsWithQ = currentCapexFinancial.points.map((p) => ({
      ...p,
      quarterNum: effectivePeriodType === 'quarter' ? Math.ceil(parseInt(p.date.split('-')[1], 10) / 3) : null,
    }))
    if (effectivePeriodType === 'quarter') {
      return pointsWithQ.slice(-20)
    }
    return pointsWithQ
  }, [currentCapexFinancial, effectivePeriodType])

  // 7. Dữ liệu VAY & NỢ THUÊ TÀI CHÍNH & MÔ HÌNH DUPONT (Chuẩn WiData)
  const currentDebtDupont =
    effectivePeriodType === 'quarter' ? debtDupontQuarter : debtDupontAnnual

  const debtDupontPoints = useMemo(() => {
    if (!currentDebtDupont?.points || currentDebtDupont.points.length === 0) {
      return []
    }
    const pointsWithQ = currentDebtDupont.points.map((p) => ({
      ...p,
      quarterNum: effectivePeriodType === 'quarter' ? Math.ceil(parseInt(p.date.split('-')[1], 10) / 3) : null,
    }))
    if (effectivePeriodType === 'quarter') {
      return pointsWithQ.slice(-20)
    }
    return pointsWithQ
  }, [currentDebtDupont, effectivePeriodType])

  if ((!hasQuarter && !hasAnnual) || chartPoints.length === 0) return null

  const latest = chartPoints[chartPoints.length - 1]
  const latestPlan = planChartPoints[planChartPoints.length - 1]
  const latestProfit = profitPoints[profitPoints.length - 1]
  const latestBalance = balancePoints[balancePoints.length - 1]
  const latestCost = costPoints[costPoints.length - 1]
  const latestCapex = capexFinancialPoints[capexFinancialPoints.length - 1]
  const latestDebtDupont = debtDupontPoints[debtDupontPoints.length - 1]
  const isQuarter = effectivePeriodType === 'quarter'

  return (
    <div className="w-full space-y-6">
      {/* ══════════════════════════════════════════════════════════ */}
      {/* HEADER: THANH CÔNG CỤ THEO PHONG CÁCH WIDATA               */}
      {/* ══════════════════════════════════════════════════════════ */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/95 p-4 sm:p-5 shadow-xs backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
              <Sparkles className="size-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-foreground">
                  Biểu Đồ Tài Chính Doanh Nghiệp {symbol}
                </h2>
                <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                  {latest?.displayDate}
                </span>

              </div>
              <p className="text-xs text-muted-foreground">
                Chuỗi dữ liệu BCTC kiểm toán ({displayPoints.length} kỳ)
              </p>
            </div>
          </div>

          {/* Bộ chuyển đổi Theo Quý / Theo Năm */}
          <div className="flex items-center rounded-xl border border-border bg-muted/40 p-1 shrink-0">
            <button
              type="button"
              disabled={!hasQuarter}
              onClick={() => {
                if (!hasQuarter) return
                userChangedPeriodRef.current = true
                setPeriodType('quarter')
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all',
                !hasQuarter ? 'opacity-40 cursor-not-allowed text-muted-foreground' : 'cursor-pointer',
                isQuarter
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              title={!hasQuarter ? 'Doanh nghiệp chưa có báo cáo tài chính quý' : undefined}
            >
              <Calendar className="size-3.5" />
              <span>Theo Quý ({quarterData?.newFiscalDateQuarter?.length || 0} kỳ)</span>
            </button>
            <button
              type="button"
              disabled={!hasAnnual}
              onClick={() => {
                if (!hasAnnual) return
                userChangedPeriodRef.current = true
                setPeriodType('annual')
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all',
                !hasAnnual ? 'opacity-40 cursor-not-allowed text-muted-foreground' : 'cursor-pointer',
                !isQuarter
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              title={!hasAnnual ? 'Doanh nghiệp chưa có báo cáo tài chính năm' : undefined}
            >
              <Layers className="size-3.5" />
              <span>Theo Năm ({annualData?.newFiscalDateYear?.length || 0} năm)</span>
            </button>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI 1: HIỆU QUẢ KINH DOANH CỐT LÕI (3 BIỂU ĐỒ)            */}
      {/* ══════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* ── BIỂU ĐỒ 1: DOANH THU THUẦN & TĂNG TRƯỞNG YoY ── */}
        <RevenueChartCard
          data={displayPoints}
          isQuarter={isQuarter}
          latest={latest}
        />

        {/* ── BIỂU ĐỒ 2: LỢI NHUẬN SAU THUẾ CÔNG TY MẸ & TĂNG TRƯỞNG YoY ── */}
        <ProfitChartCard
          data={displayPoints}
          isQuarter={isQuarter}
          latest={latest}
        />

        {/* ── BIỂU ĐỒ 3: KẾT QUẢ KINH DOANH DỰ PHÓNG & KẾ HOẠCH NĂM ── */}
        <PlanChartCard
          planChartPoints={planChartPoints}
          latestPlan={latestPlan}
        />
      </div>

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI 2: CÂN ĐỐI KẾ TOÁN & DÒNG TIỀN (CHUẨN 100% WIDATA)    */}
      {/* [ TÀI SẢN ] [ NGUỒN VỐN ] [ LƯU CHUYỂN TIỀN ]              */}
      {/* ══════════════════════════════════════════════════════════ */}
      <div className="space-y-4 pt-2 border-t border-border/60">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <Wallet className="size-4 text-sky-400" />
          <span>Cân Đối Kế Toán & Dòng Tiền Hoạt Động (Chuẩn Hóa)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* ── BIỂU ĐỒ 5: TÀI SẢN ── */}
          <DetailedAssetChartCard
            balancePoints={balancePoints}
            isQuarter={isQuarter}
            latestPoint={latestBalance}
          />

          {/* ── BIỂU ĐỒ 6: NGUỒN VỐN ── */}
          <DetailedCapitalChartCard
            balancePoints={balancePoints}
            isQuarter={isQuarter}
            latestPoint={latestBalance}
          />

          {/* ── BIỂU ĐỒ 7: LƯU CHUYỂN TIỀN ── */}
          <DetailedCashFlowChartCard
            balancePoints={balancePoints}
            isQuarter={isQuarter}
            latestPoint={latestBalance}
          />
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI 3: CAPEX & KHẤU HAO, DỰ PHÒNG, TÀI CHÍNH (CHUẨN WIDATA) */}
      {/* ══════════════════════════════════════════════════════════ */}
      <div className="space-y-4 pt-2 border-t border-border/60">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <TrendingUp className="size-4 text-amber-400" />
          <span>Đầu Tư TSCĐ, Dự Phòng & Hoạt Động Tài Chính (Chi Tiết)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* Biểu đồ: CAPEX VÀ KHẤU HAO */}
          <DetailedCapexDepreciationCard
            capexPoints={capexFinancialPoints}
            isQuarter={isQuarter}
            latestPoint={latestCapex}
          />

          {/* Biểu đồ: DỰ PHÒNG */}
          <DetailedProvisionCard
            provisionPoints={capexFinancialPoints}
            isQuarter={isQuarter}
            latestPoint={latestCapex}
          />

          {/* Biểu đồ: DOANH THU & CHI PHÍ TÀI CHÍNH */}
          <DetailedFinancialRevenueExpenseCard
            financialPoints={capexFinancialPoints}
            isQuarter={isQuarter}
            latestPoint={latestCapex}
          />
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI: CƠ CẤU NỢ VAY & MÔ HÌNH DUPONT (CHUẨN WIDATA)        */}
      {/* ══════════════════════════════════════════════════════════ */}
      <div className="space-y-4 pt-2 border-t border-border/60">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <Activity className="size-4 text-teal-400" />
          <span>Cơ Cấu Nợ Vay & Phân Tích Lợi Nhuận DuPont (Chuyên Sâu)</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Biểu đồ: VAY VÀ NỢ THUÊ TÀI CHÍNH */}
          <DetailedDebtStructureCard
            debtPoints={debtDupontPoints}
            isQuarter={isQuarter}
            latestPoint={latestDebtDupont}
          />

          {/* Biểu đồ: MÔ HÌNH DUPONT */}
          <DetailedDupontCard
            dupontPoints={debtDupontPoints}
            isQuarter={isQuarter}
            latestPoint={latestDebtDupont}
          />
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI: BỘ 3 BIỂU ĐỒ THỊ TRƯỜNG & ĐỊNH GIÁ (CHUẨN WIDATA)   */}
      {/* [ ĐỊNH GIÁ ] [ GIÁ KHUYẾN NGHỊ ] [ GIAO DỊCH NỘI BỘ ]     */}
      {/* ══════════════════════════════════════════════════════════ */}
      <WiDataStandardRow symbol={symbol} />

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI: BỘ 3 BIỂU ĐỒ BÓC TÁCH DOANH THU & LỢI NHUẬN MẢNG    */}
      {/* (DOANH THU THEO MẢNG / DOANH THU THUẦN / LỢI NHUẬN GỘP)   */}
      {/* ══════════════════════════════════════════════════════════ */}
      <MWGSegmentCharts symbol={symbol} />

      {/* ══════════════════════════════════════════════════════════ */}
      {/* KHỐI: CƠ CẤU LỢI NHUẬN & BÓC TÁCH CHI PHÍ HOẠT ĐỘNG (CHUẨN HÓA) */}
      {/* ══════════════════════════════════════════════════════════ */}
      <div className="space-y-4 pt-2 border-t border-border/60">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <Receipt className="size-4 text-rose-400" />
          <span>Cơ Cấu Lợi Nhuận & Bóc Tách Chi Phí Hoạt Động (Chuẩn Hóa)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* ── BIỂU ĐỒ 1: CƠ CẤU LỢI NHUẬN TRƯỚC THUẾ (CHUẨN 100% WIDATA) ── */}
          <ProfitStructureChartCard
            profitPoints={profitPoints}
            isQuarter={isQuarter}
            latestProfit={latestProfit}
          />

          {/* ── BIỂU ĐỒ 2: BÓC TÁCH CHI PHÍ KINH DOANH ── */}
          <CostBreakdownChartCard
            costPoints={costPoints}
            isQuarter={isQuarter}
            latestCost={latestCost}
          />

          {/* ── BIỂU ĐỒ 3: TỶ TRỌNG CHI PHÍ HOẠT ĐỘNG ── */}
          <CostRatioChartCard
            costPoints={costPoints}
            isQuarter={isQuarter}
            latestCost={latestCost}
          />
        </div>
      </div>
    </div>
  )
}
