'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceDot,
} from 'recharts'
import {
  Calendar,
  Maximize2,
  Settings,
  ChevronDown,
  RotateCcw,
  ArrowRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ChartModal } from './ChartModal'
import type { InsiderTradeItem } from '@/lib/company-profile-types'
import type { ValuationEpsPayload, ValuationEpsPoint } from '@/lib/valuation-eps-service'
import type { ConsensusTargetPayload, TargetPriceTimelinePoint } from '@/lib/consensus-target-price-service'
import type { StockPriceHistoryPayload, DailyPricePoint, CandleDataPoint } from '@/lib/stock-price-history-service'

interface WiDataStandardRowProps {
  symbol: string
  insiderTrades?: InsiderTradeItem[]
}

function fmtPrice(n: number | null | undefined): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN') + ' đ'
}

function fmtNum(n: number | null | undefined): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN')
}

function parseDateStrToSec(dStr: string): number {
  if (!dStr) return 0
  const parts = dStr.split('/')
  if (parts.length === 3) {
    return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10)).getTime() / 1000
  }
  if (dStr.includes('-')) {
    const p = dStr.split('-')
    if (p.length === 3) {
      return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)).getTime() / 1000
    }
  }
  return 0
}

/* ════════════════════════════════════════════════════════════════
   CARD 1: ĐỊNH GIÁ (CHUẨN WIDATA 100%)
   ════════════════════════════════════════════════════════════════ */
function WiDataValuationCard({ symbol }: { symbol: string }) {
  const [data, setData] = useState<ValuationEpsPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [mounted, setMounted] = useState(false)
  const [mode, setMode] = useState<'day' | 'quarter'>('day')
  const [isExpanded, setIsExpanded] = useState(false)

  useEffect(() => {
    setMounted(true)
    let cancelled = false
    fetch(`/api/stock/${encodeURIComponent(symbol)}/valuation-eps?years=3`)
      .then((res) => res.json())
      .then((d) => {
        if (!cancelled) {
          setData(d)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [symbol])

  const chartPoints = useMemo(() => {
    if (!data?.timeline || data.timeline.length === 0) return []
    const pts = data.timeline
    if (pts.length <= 120) return pts
    const step = Math.ceil(pts.length / 120)
    return pts.filter((_, idx) => idx % step === 0 || idx === pts.length - 1)
  }, [data])

  const renderValuationChart = (chartHeight: number | `${number}%` = 240) => {
    if (!mounted || loading) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-500 animate-pulse">
          Đang tải dữ liệu Định giá...
        </div>
      )
    }
    if (chartPoints.length === 0) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-500">
          Không có dữ liệu định giá
        </div>
      )
    }
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <ComposedChart data={chartPoints} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}>
          <defs>
            <linearGradient id="wdValuationFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#475569" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#1e293b" stopOpacity={0.15} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" opacity={0.4} />
          <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#64748b' }} minTickGap={25} />
          <YAxis
            tick={{ fontSize: 9, fill: '#64748b' }}
            domain={['auto', 'auto']}
            tickFormatter={(val) => `${Math.round(val / 1000)}K`}
          />
          <Tooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null
              const pt = payload[0]?.payload as ValuationEpsPoint
              if (!pt) return null
              return (
                <div className="rounded-lg border border-[#2d3d5a] bg-[#0c1017] p-2 shadow-xl text-[11px] font-mono space-y-1 text-slate-200">
                  <div className="text-slate-400 border-b border-slate-800 pb-0.5">{pt.date}</div>
                  <div className="flex justify-between gap-3 text-indigo-400 font-bold">
                    <span>Giá đóng cửa:</span>
                    <span>{fmtPrice(pt.price)}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-slate-300">
                    <span>Định giá P/E:</span>
                    <span>{fmtPrice(pt.fairPricePe)}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-emerald-400">
                    <span>EPS (TTM):</span>
                    <span>{fmtPrice(pt.eps)}</span>
                  </div>
                </div>
              )
            }}
          />
          <Area
            type="stepAfter"
            dataKey="fairPricePe"
            name="EPS"
            stroke="#94a3b8"
            strokeWidth={1.8}
            fill="url(#wdValuationFill)"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="price"
            name="P/E"
            stroke="#3b82f6"
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    )
  }

  return (
    <>
      <div className="flex flex-col rounded-xl border border-[#1f293d] bg-[#0c1017] p-3 sm:p-4 shadow-sm transition-all hover:border-[#2d3d5a]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1b2334] pb-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              ĐỊNH GIÁ
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <div className="flex items-center gap-1 rounded bg-[#161f30] px-2 py-0.5 text-[11px] font-medium text-slate-300 border border-[#223048]">
              <span>{mode === 'day' ? 'Ngày' : 'Quý'}</span>
              <ChevronDown className="size-3 text-slate-400" />
            </div>
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="hover:text-slate-200 cursor-pointer p-0.5 text-sky-400"
              title="Phóng to / Mở rộng"
            >
              <Maximize2 className="size-3.5" />
            </button>
            <button type="button" className="hover:text-slate-200 cursor-pointer p-0.5" title="Cài đặt">
              <Settings className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Body Chart */}
        <div
          className="h-[240px] w-full relative cursor-pointer group"
          onClick={() => setIsExpanded(true)}
          title="Bấm vào để phóng lớn biểu đồ"
        >
          {renderValuationChart(240)}
          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900/80 text-sky-400 text-[10px] px-1.5 py-0.5 rounded border border-slate-700 pointer-events-none flex items-center gap-1 shadow">
            <Maximize2 className="size-2.5" />
            <span>Mở rộng</span>
          </div>
        </div>

        {/* Footer Legend */}
        <div className="flex items-center justify-start gap-5 pt-2 border-t border-[#1b2334] text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-slate-600 border border-slate-400 rounded-xs inline-block" />
            <span className="font-medium text-slate-300">EPS</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#3b82f6] rounded inline-block" />
            <span className="font-medium text-slate-300">P/E</span>
          </div>
        </div>
      </div>

      {isExpanded && (
        <ChartModal
          isOpen={isExpanded}
          onClose={() => setIsExpanded(false)}
          title="ĐỊNH GIÁ DOANH NGHIỆP"
          subtitle={`${symbol} · Dữ Liệu Đầu Tư`}
          badge={
            <span className="text-[11px] font-mono text-slate-400">
              {chartPoints.length} điểm dữ liệu
            </span>
          }
          footerExtra={
            <div className="flex items-center justify-start gap-5 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-2.5 bg-slate-600 border border-slate-400 rounded-xs inline-block" />
                <span className="font-medium text-slate-300">EPS (Định giá)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-[#3b82f6] rounded inline-block" />
                <span className="font-medium text-slate-300">P/E (Thị giá)</span>
              </div>
            </div>
          }
        >
          <div className="h-[520px] w-full">
            {renderValuationChart(520)}
          </div>
        </ChartModal>
      )}
    </>
  )
}

/* ════════════════════════════════════════════════════════════════
   CARD 2: GIÁ KHUYẾN NGHỊ (CHUẨN WIDATA 100%)
   ════════════════════════════════════════════════════════════════ */
export function WiDataConsensusCard({ symbol }: { symbol: string }) {
  const [data, setData] = useState<ConsensusTargetPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const [mounted, setMounted] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  useEffect(() => {
    setMounted(true)
    const controller = new AbortController()
    setData(null)
    setLoading(true)
    setFetchError(null)
    fetch(`/api/stock/${encodeURIComponent(symbol)}/consensus`, { signal: controller.signal })
      .then((res) => {
        if (res.status === 404) return null
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((d) => {
        if (!controller.signal.aborted) {
          setData(d)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return
        setFetchError('Không tải được dữ liệu khuyến nghị CTCK')
        setLoading(false)
      })
    return () => {
      controller.abort()
    }
  }, [symbol, retryTick])

  const chartPoints = useMemo(() => {
    if (!data?.timeline || data.timeline.length === 0) return []
    const pts = data.timeline
    if (pts.length <= 120) return pts
    const step = Math.ceil(pts.length / 120)
    return pts.filter((_, idx) => idx % step === 0 || idx === pts.length - 1)
  }, [data])

  const hasBrokerTargets = useMemo(() => {
    if (!data) return false
    if (data.totalReportsCount > 0) return true
    return chartPoints.some((pt) => pt.targetPrice != null && pt.targetPrice > 0)
  }, [data, chartPoints])

  const renderConsensusChart = (chartHeight: number | `${number}%` = 240) => {
    if (!mounted || loading) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-500 animate-pulse">
          Đang tải giá mục tiêu CTCK...
        </div>
      )
    }
    if (fetchError) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-rose-300">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setRetryTick((t) => t + 1)
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
          >
            <RotateCcw className="size-3" /> Thử lại
          </button>
        </div>
      )
    }
    if (chartPoints.length === 0 || !hasBrokerTargets) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-1.5 px-4 text-center">
          <span className="text-xs font-semibold text-slate-300">
            Chưa có báo cáo định giá CTCK cho {symbol}
          </span>
          <span className="text-[11px] text-slate-500 max-w-[300px]">
            Hiện chưa ghi nhận báo cáo phân tích kèm giá mục tiêu từ các công ty chứng khoán trong hệ thống.
          </span>
        </div>
      )
    }
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <ComposedChart data={chartPoints} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}>
          <defs>
            <linearGradient id="wdTargetGreenArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" opacity={0.4} />
          <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#64748b' }} minTickGap={25} />
          <YAxis
            tick={{ fontSize: 9, fill: '#64748b' }}
            domain={['auto', 'auto']}
            tickFormatter={(val) => `${Math.round(val / 1000)}K`}
          />
          <Tooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null
              const pt = payload[0]?.payload as TargetPriceTimelinePoint
              if (!pt) return null
              return (
                <div className="rounded-lg border border-[#2d3d5a] bg-[#0c1017] p-2 shadow-xl text-[11px] font-mono space-y-1 text-slate-200">
                  <div className="text-slate-400 border-b border-slate-800 pb-0.5">{pt.date}</div>
                  <div className="flex justify-between gap-3 text-amber-500 font-bold">
                    <span>Giá mục tiêu TB:</span>
                    <span>{fmtPrice(pt.targetPrice)}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-emerald-400 font-bold">
                    <span>Giá hiện tại:</span>
                    <span>{fmtPrice(pt.marketPrice)}</span>
                  </div>
                  {pt.upsidePercent != null && (
                    <div className="text-[10px] text-slate-300">
                      Dư địa: {pt.upsidePercent > 0 ? '+' : ''}
                      {pt.upsidePercent}%
                    </div>
                  )}
                </div>
              )
            }}
          />
          <Area
            type="monotone"
            dataKey="marketPrice"
            name="Giá hiện tại"
            stroke="#10b981"
            strokeWidth={1.8}
            fill="url(#wdTargetGreenArea)"
            isAnimationActive={false}
          />
          <Line
            type="stepAfter"
            dataKey="targetPrice"
            name="Giá mục tiêu trung bình"
            stroke="#f97316"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    )
  }

  return (
    <>
      <div className="flex flex-col rounded-xl border border-[#1f293d] bg-[#0c1017] p-3 sm:p-4 shadow-sm transition-all hover:border-[#2d3d5a]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1b2334] pb-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              GIÁ KHUYẾN NGHỊ
            </span>
            {data?.upsidePercent != null && (
              <span
                className={cn(
                  'text-[10px] font-mono font-bold px-1.5 py-0.2 rounded',
                  data.upsidePercent >= 0
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-rose-500/20 text-rose-400'
                )}
              >
                {data.upsidePercent > 0 ? '+' : ''}
                {data.upsidePercent}%
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="hover:text-slate-200 cursor-pointer p-0.5 text-sky-400"
              title="Phóng to / Mở rộng"
            >
              <Maximize2 className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Dải chỉ số tóm tắt từ CTCK (Giá mục tiêu TB, Biên độ, Số CTCK & Khuyến nghị) */}
        {hasBrokerTargets && data && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg border border-[#1f293d] bg-[#111827]/70 px-2.5 py-1.5 mb-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {data.consensusTargetPrice != null && (
                <span>
                  <span className="text-slate-400">MT TB: </span>
                  <strong className="font-mono text-amber-400">{fmtPrice(data.consensusTargetPrice)}</strong>
                </span>
              )}
              {data.lowestTarget != null && data.highestTarget != null && (
                <span className="text-slate-400 font-mono text-[10.5px]">
                  ({Math.round(data.lowestTarget / 1000).toLocaleString('vi-VN')}k–{Math.round(data.highestTarget / 1000).toLocaleString('vi-VN')}k)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono text-[10.5px]">
              {data.activeBrokersCount > 0 && (
                <span className="text-slate-300">{data.activeBrokersCount} CTCK</span>
              )}
              {data.recommendationSummary &&
                (data.recommendationSummary.buy > 0 ||
                  data.recommendationSummary.hold > 0 ||
                  data.recommendationSummary.sell > 0) && (
                  <span className="inline-flex items-center gap-1" title="Khuyến nghị 12 tháng: Mua / Giữ / Bán">
                    <span className="text-emerald-400 font-bold">{data.recommendationSummary.buy}M</span>
                    <span className="text-slate-600">/</span>
                    <span className="text-amber-300 font-bold">{data.recommendationSummary.hold}G</span>
                    <span className="text-slate-600">/</span>
                    <span className="text-rose-400 font-bold">{data.recommendationSummary.sell}B</span>
                  </span>
                )}
            </div>
          </div>
        )}

        {/* Body Chart — bỏ onClick toàn khung để chạm xem tooltip trên Mobile không bị bật modal */}
        <div className="h-[240px] w-full relative">
          {renderConsensusChart(240)}
        </div>

        {/* Footer Legend */}
        <div className="flex items-center justify-start gap-5 pt-2 border-t border-[#1b2334] text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#f97316]" />
            <span className="font-medium text-slate-300">Giá mục tiêu trung bình</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#10b981]" />
            <span className="font-medium text-slate-300">Giá hiện tại</span>
          </div>
        </div>
      </div>

      {isExpanded && (
        <ChartModal
          isOpen={isExpanded}
          onClose={() => setIsExpanded(false)}
          title="GIÁ KHUYẾN NGHỊ MỤC TIÊU CTCK"
          subtitle={`${symbol} · Dữ Liệu Đầu Tư`}
          badge={
            data?.upsidePercent != null ? (
              <span
                className={cn(
                  'text-xs font-mono font-bold px-2 py-0.5 rounded',
                  data.upsidePercent >= 0
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                )}
              >
                Dư địa: {data.upsidePercent > 0 ? '+' : ''}{data.upsidePercent}%
              </span>
            ) : undefined
          }
          footerExtra={
            <div className="flex items-center justify-start gap-5 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#f97316]" />
                <span className="font-medium text-slate-300">Giá mục tiêu CTCK trung bình</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#10b981]" />
                <span className="font-medium text-slate-300">Thị giá hiện tại</span>
              </div>
            </div>
          }
        >
          <div className="h-[520px] w-full">
            {renderConsensusChart(520)}
          </div>
        </ChartModal>
      )}
    </>
  )
}

/* ════════════════════════════════════════════════════════════════
   CARD 3: GIAO DỊCH NỘI BỘ QUA THỜI GIAN (CHUẨN WIDATA 100%)
   ════════════════════════════════════════════════════════════════ */
export function WiDataInsiderCard({
  symbol,
  trades: propsTrades,
  sharedCandles,
  onOpenInsiderTab,
}: {
  symbol: string
  trades?: InsiderTradeItem[]
  sharedCandles?: CandleDataPoint[]
  onOpenInsiderTab?: () => void
}) {
  const [tradeList, setTradeList] = useState<InsiderTradeItem[]>(propsTrades || [])
  const [pricePayload, setPricePayload] = useState<StockPriceHistoryPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [mounted, setMounted] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  // Đồng bộ danh sách giao dịch nội bộ khi prop từ parent về (kể cả mảng rỗng -> không gọi thừa /insider)
  useEffect(() => {
    setMounted(true)
    if (Array.isArray(propsTrades)) {
      setTradeList(propsTrades)
      return
    }
    const controller = new AbortController()
    setTradeList([])
    fetch(`/api/stock/${encodeURIComponent(symbol)}/insider`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!controller.signal.aborted && Array.isArray(d?.trades)) {
          setTradeList(d.trades)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [symbol, propsTrades])

  // Tái sử dụng sharedCandles từ StockDetailView (cắt bỏ hoàn toàn 1-2 request /prices?years=3 thừa!)
  const sharedPoints = useMemo<DailyPricePoint[]>(() => {
    if (!sharedCandles || sharedCandles.length === 0) return []
    const cutoffSec = Math.floor(Date.now() / 1000) - 3 * 365 * 86400
    const pts: DailyPricePoint[] = []
    for (const c of sharedCandles) {
      if (!c || !c.dateStr || !Number.isFinite(c.close)) continue
      const sec = c.timestamp > 1e12 ? Math.floor(c.timestamp / 1000) : Math.floor(c.timestamp || 0)
      if (sec > 0 && sec < cutoffSec) continue
      pts.push({
        time: sec,
        date: c.dateStr,
        close: Math.round(c.close * 1000),
        volume: c.volume,
      })
    }
    return pts
  }, [sharedCandles])

  useEffect(() => {
    if (sharedPoints.length > 0) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setPricePayload(null)
    setLoading(true)
    fetch(`/api/stock/${encodeURIComponent(symbol)}/prices?years=3`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!controller.signal.aborted) {
          setPricePayload(d)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [symbol, sharedPoints.length])

  // Ghép ngày giao dịch nội bộ lên chuỗi giá ĐẦY ĐỦ trước khi giảm mật độ -> không bao giờ rơi mất mốc giao dịch
  const { filteredPrices, tradesWithPoints, uniqueDotPoints } = useMemo(() => {
    const rawPts = sharedPoints.length > 0 ? sharedPoints : pricePayload?.points || []
    if (rawPts.length === 0) {
      return {
        filteredPrices: [] as DailyPricePoint[],
        tradesWithPoints: [] as Array<{
          trade: InsiderTradeItem
          matchedDate: string
          price: number
          isBuy: boolean
          isRegistration: boolean
        }>,
        uniqueDotPoints: [] as Array<{
          matchedDate: string
          price: number
          isBuy: boolean
          isRegistration: boolean
        }>,
      }
    }

    const validTrades = (tradeList || []).filter((t) => t.action === 'BUY' || t.action === 'SELL')
    const matchedIndices = new Set<number>()
    const results: Array<{
      trade: InsiderTradeItem
      matchedDate: string
      price: number
      isBuy: boolean
      isRegistration: boolean
    }> = []

    for (const trade of validTrades) {
      const tradeSec = parseDateStrToSec(trade.tradeDate)
      if (!tradeSec) continue

      let closestIdx = 0
      let minDiff = Math.abs(rawPts[0].time - tradeSec)
      for (let i = 1; i < rawPts.length; i++) {
        const diff = Math.abs(rawPts[i].time - tradeSec)
        if (diff < minDiff) {
          minDiff = diff
          closestIdx = i
        }
      }

      if (minDiff <= 7 * 86400) {
        matchedIndices.add(closestIdx)
        const closestPt = rawPts[closestIdx]
        const tradedVol = Number(trade.volumeTraded) || 0
        results.push({
          trade,
          matchedDate: closestPt.date,
          price: closestPt.close,
          isBuy: trade.action === 'BUY',
          isRegistration: tradedVol <= 0,
        })
      }
    }

    // Giảm mật độ đường giá nhưng LUÔN giữ nguyên các ngày có giao dịch nội bộ
    let sampled = rawPts
    if (rawPts.length > 120) {
      const step = Math.ceil(rawPts.length / 120)
      sampled = rawPts.filter(
        (_, idx) => idx % step === 0 || idx === rawPts.length - 1 || matchedIndices.has(idx)
      )
    }

    // Khử chồng chéo chấm ReferenceDot trên cùng ngày + cùng chiều mua/bán
    const dotMap = new Map<
      string,
      { matchedDate: string; price: number; isBuy: boolean; isRegistration: boolean }
    >()
    for (const r of results) {
      const key = `${r.matchedDate}|${r.isBuy ? 'B' : 'S'}`
      const existing = dotMap.get(key)
      if (!existing || (existing.isRegistration && !r.isRegistration)) {
        dotMap.set(key, {
          matchedDate: r.matchedDate,
          price: r.price,
          isBuy: r.isBuy,
          isRegistration: r.isRegistration,
        })
      }
    }

    return {
      filteredPrices: sampled,
      tradesWithPoints: results,
      uniqueDotPoints: Array.from(dotMap.values()),
    }
  }, [sharedPoints, pricePayload, tradeList])

  const renderInsiderChart = (chartHeight: number | `${number}%` = 240) => {
    if (!mounted || loading) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-500 animate-pulse">
          Đang tải dữ liệu giao dịch nội bộ...
        </div>
      )
    }
    if (filteredPrices.length === 0) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-500">
          Chưa có dữ liệu giá & giao dịch
        </div>
      )
    }
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <ComposedChart data={filteredPrices} margin={{ top: 15, right: 10, left: -22, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" opacity={0.4} />
          <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#64748b' }} minTickGap={25} />
          <YAxis
            tick={{ fontSize: 9, fill: '#64748b' }}
            domain={['auto', 'auto']}
            tickFormatter={(val) => `${Math.round(val / 1000)}K`}
          />
          <Tooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null
              const pt = payload[0]?.payload as DailyPricePoint
              if (!pt) return null
              const dayTrades = tradesWithPoints.filter((t) => t.matchedDate === pt.date)
              return (
                <div className="rounded-lg border border-[#2d3d5a] bg-[#0c1017] p-2 shadow-xl text-[11px] font-mono space-y-1 text-slate-200 max-w-[280px]">
                  <div className="text-slate-400 border-b border-slate-800 pb-0.5 flex justify-between">
                    <span>{pt.date}</span>
                    <span className="text-cyan-400 font-bold">{fmtPrice(pt.close)}</span>
                  </div>
                  {dayTrades.length > 0 ? (
                    dayTrades.map((item, idx) => (
                      <div key={idx} className="pt-0.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className={cn('font-bold', item.isBuy ? 'text-emerald-400' : 'text-rose-400')}>
                            {item.isBuy ? '● MUA: ' : '● BÁN: '}
                            {fmtNum(item.trade.volumeTraded || item.trade.volumeRegistered)} CP
                          </span>
                          <span
                            className={cn(
                              'rounded px-1 py-0.2 text-[9px] font-semibold',
                              item.isRegistration
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            )}
                          >
                            {item.isRegistration ? 'Đăng ký' : 'Đã khớp'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-300 truncate">{item.trade.traderName}</div>
                      </div>
                    ))
                  ) : (
                    <div className="text-[10px] text-slate-500 italic">Không có GD nội bộ</div>
                  )}
                </div>
              )
            }}
          />
          <Line
            type="monotone"
            dataKey="close"
            name="Giá hiện tại"
            stroke="#0ea5e9"
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
          {uniqueDotPoints.map((item, idx) => (
            <ReferenceDot
              key={idx}
              x={item.matchedDate}
              y={item.price}
              r={item.isRegistration ? 4.5 : 5.5}
              fill={item.isRegistration ? '#0c1017' : item.isBuy ? '#10b981' : '#f97316'}
              stroke={item.isBuy ? '#10b981' : '#f97316'}
              strokeWidth={item.isRegistration ? 2 : 1.5}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    )
  }

  return (
    <>
      <div className="flex flex-col rounded-xl border border-[#1f293d] bg-[#0c1017] p-3 sm:p-4 shadow-sm transition-all hover:border-[#2d3d5a]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1b2334] pb-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              GIAO DỊCH NỘI BỘ QUA THỜI GIAN
            </span>
            {tradesWithPoints.length > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-400 font-bold">
                {tradesWithPoints.length} điểm
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            {onOpenInsiderTab && (
              <button
                type="button"
                onClick={onOpenInsiderTab}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors cursor-pointer"
                title="Mở tab Giao dịch nội bộ & Cổ tức chi tiết"
              >
                <span>Chi tiết</span>
                <ArrowRight className="size-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="hover:text-slate-200 cursor-pointer p-0.5 text-sky-400"
              title="Phóng to / Mở rộng"
            >
              <Maximize2 className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Body Chart — bỏ onClick toàn khung để chạm xem tooltip trên Mobile không bị bật modal */}
        <div className="h-[240px] w-full relative">
          {renderInsiderChart(240)}
        </div>

        {/* Footer Legend */}
        <div className="flex flex-wrap items-center justify-start gap-x-4 gap-y-1 pt-2 border-t border-[#1b2334] text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#10b981]" />
            <span className="font-medium text-slate-300">Đã khớp mua</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#f97316]" />
            <span className="font-medium text-slate-300">Đã khớp bán</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full border-2 border-slate-400 bg-transparent" />
            <span className="font-medium text-slate-300">Đăng ký</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#0ea5e9] rounded inline-block" />
            <span className="font-medium text-slate-300">Giá hiện tại</span>
          </div>
        </div>
      </div>

      {isExpanded && (
        <ChartModal
          isOpen={isExpanded}
          onClose={() => setIsExpanded(false)}
          title="GIAO DỊCH NỘI BỘ QUA THỜI GIAN"
          subtitle={`${symbol} · Dữ Liệu Đầu Tư`}
          badge={
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              {tradesWithPoints.length} giao dịch khớp mốc thời gian
            </span>
          }
          footerExtra={
            <div className="flex items-center justify-start gap-5 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#10b981]" />
                <span className="font-medium text-slate-300">Mua nội bộ</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#f97316]" />
                <span className="font-medium text-slate-300">Bán nội bộ</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-[#0ea5e9] rounded inline-block" />
                <span className="font-medium text-slate-300">Thị giá</span>
              </div>
            </div>
          }
        >
          <div className="h-[520px] w-full">
            {renderInsiderChart(520)}
          </div>
        </ChartModal>
      )}
    </>
  )
}

/* ════════════════════════════════════════════════════════════════
   MASTER COMPONENT: HÀNG 3 BIỂU ĐỒ WIDATA CHUẨN (3 CỘT ĐỀU NHAU)
   ════════════════════════════════════════════════════════════════ */
export function WiDataStandardRow({
  symbol,
  insiderTrades = [],
}: WiDataStandardRowProps) {
  return (
    <div className="space-y-3 pt-3 pb-2 border-t border-border/60">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span className="size-2 rounded-full bg-cyan-400" />
          <span>Định Giá & Giao Dịch Thị Trường (Chuẩn Hóa)</span>
        </div>
        <span className="text-[11px] font-mono text-muted-foreground">3 Biểu đồ đồng bộ</span>
      </div>

      {/* Grid 3 Cột luôn giữ 3 cột trên màn hình desktop (md:grid-cols-3) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
        <WiDataValuationCard symbol={symbol} />
        <WiDataConsensusCard symbol={symbol} />
        <WiDataInsiderCard symbol={symbol} trades={insiderTrades} />
      </div>
    </div>
  )
}
