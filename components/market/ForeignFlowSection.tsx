'use client'

import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  Globe2,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Clock,
  ExternalLink,
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Cell,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { cn } from '@/lib/utils'
import type { ForeignFlowSnapshot, ForeignStockItem } from '@/lib/foreign-flow-service'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'

interface ForeignFlowSectionProps {
  initialData?: ForeignFlowSnapshot | null
}

type FloorKey = 'HOSE' | 'HNX' | 'UPCOM'

function formatDateShort(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}` : ymd
}

function formatDateFull(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ymd
}

function formatSignedBn(val: number): string {
  const prefix = val > 0 ? '+' : ''
  return `${prefix}${val.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`
}

function formatPlainBn(val: number): string {
  return `${val.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`
}

function ForeignTopStocksTable({
  title,
  items,
  variant,
  asOf,
}: {
  title: string
  items: ForeignStockItem[]
  variant: 'buy' | 'sell'
  asOf: string
}) {
  const isBuy = variant === 'buy'
  const maxAbs = Math.max(1, ...items.map((it) => Math.abs(it.netValBn)))

  return (
    <div className="rounded-2xl border border-white/10 bg-[#161a23] shadow-md overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/8 bg-[#1c222e] px-4 py-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'flex size-6 items-center justify-center rounded-md border',
              isBuy
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            )}
          >
            {isBuy ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
          </span>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#F0F3F6]">{title}</h3>
            <p className="text-[10.5px] text-[#8B98A5]">Phiên {formatDateFull(asOf)} · Toàn thị trường 3 sàn</p>
          </div>
        </div>
        <span className="text-[11px] font-mono text-[#8B98A5]">{items.length} mã</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/5 bg-[#12151c]/70 text-[11px] font-semibold text-[#8B98A5]">
              <th className="py-2.5 pl-4 pr-2">Mã CK</th>
              <th className="px-2 py-2.5 text-right">Mua (tỷ)</th>
              <th className="px-2 py-2.5 text-right">Bán (tỷ)</th>
              <th className="px-2 py-2.5 text-right">Giá trị ròng</th>
              <th className="py-2.5 pl-2 pr-4 text-right">Room ngoại còn</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#8B98A5]">
                  Chưa có dữ liệu phiên giao dịch này.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const barWidth = Math.max(6, Math.round((Math.abs(item.netValBn) / maxAbs) * 100))
                return (
                  <tr key={item.symbol} className="group transition-colors hover:bg-white/[0.03]">
                    <td className="py-2.5 pl-4 pr-2">
                      <Link
                        href={`/stock/${encodeURIComponent(item.symbol)}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#F0F3F6] hover:text-emerald-400 transition-colors"
                      >
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 border',
                            isBuy
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                          )}
                        >
                          {item.symbol}
                        </span>
                        <span className="text-[9.5px] font-medium text-[#64748b]">{item.floor}</span>
                        <ExternalLink className="size-2.5 opacity-0 group-hover:opacity-80 transition-opacity" />
                      </Link>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#9EACB9]">
                      {item.buyValBn.toFixed(1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[#9EACB9]">
                      {item.sellValBn.toFixed(1)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={cn(
                            'font-mono font-bold',
                            isBuy ? 'text-emerald-400' : 'text-rose-400'
                          )}
                        >
                          {formatSignedBn(item.netValBn)}
                        </span>
                        <div className="h-1 w-20 overflow-hidden rounded-full bg-white/8">
                          <div
                            className={cn('h-full rounded-full', isBuy ? 'bg-emerald-500' : 'bg-rose-500')}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono text-[11px] text-[#9EACB9]">
                      {item.roomRemainPct != null ? (
                        <span
                          className={cn(
                            item.roomRemainPct <= 5
                              ? 'text-amber-400 font-semibold'
                              : 'text-[#9EACB9]'
                          )}
                          title={
                            item.currentRoom != null
                              ? `Còn ${item.currentRoom.toLocaleString('vi-VN')} cổ phiếu`
                              : undefined
                          }
                        >
                          {item.roomRemainPct.toFixed(1)}%
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ForeignFlowSection({ initialData }: ForeignFlowSectionProps) {
  const [data, setData] = useState<ForeignFlowSnapshot | null>(initialData || null)
  const [floor, setFloor] = useState<FloorKey>('HOSE')
  const [windowDays, setWindowDays] = useState<15 | 30 | 60>(30)
  const [loading, setLoading] = useState<boolean>(!initialData)
  const [refreshing, setRefreshing] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const chartBoxRef = useRef<HTMLDivElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const fetchLatest = useCallback(async (isRefresh = false) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setErrorMsg(null)

    try {
      const url = isRefresh ? '/api/market/foreign-flow?refresh=1' : '/api/market/foreign-flow'
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (!controller.signal.aborted && json.success && json.data) {
        setData(json.data)
      } else if (!controller.signal.aborted) {
        setErrorMsg(json.error || 'Không thể tải dữ liệu khối ngoại.')
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('[ForeignFlow] Fetch error:', err)
        setErrorMsg('Lỗi kết nối khi tải dữ liệu giao dịch khối ngoại.')
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!initialData) {
      fetchLatest(false)
    }
    return () => abortRef.current?.abort()
  }, [initialData, fetchLatest])

  const chartData = useMemo(() => {
    const raw = data?.history?.[floor] || []
    const sliced = raw.slice(-windowDays)
    let cumulative = 0
    return sliced.map((pt) => {
      cumulative = Math.round((cumulative + pt.netValBn) * 100) / 100
      return {
        ...pt,
        label: formatDateShort(pt.date),
        cumulativeNetBn: cumulative,
      }
    })
  }, [data, floor, windowDays])

  const periodTotals = useMemo(() => {
    const buy = chartData.reduce((acc, p) => acc + p.buyValBn, 0)
    const sell = chartData.reduce((acc, p) => acc + p.sellValBn, 0)
    const net = chartData.reduce((acc, p) => acc + p.netValBn, 0)
    const buyDays = chartData.filter((p) => p.netValBn > 0).length
    const sellDays = chartData.filter((p) => p.netValBn < 0).length
    return { buy, sell, net, buyDays, sellDays }
  }, [chartData])

  const latestFloorPt = chartData.length > 0 ? chartData[chartData.length - 1] : null
  const isFloorLatestZero =
    floor === 'HNX' &&
    latestFloorPt != null &&
    latestFloorPt.buyValBn === 0 &&
    latestFloorPt.sellValBn === 0 &&
    latestFloorPt.netValBn === 0
  const topStocksDate = data?.topStocksAsOf || data?.asOf || ''
  const isTopStocksFallbackDate = Boolean(data?.topStocksAsOf && data?.asOf && data.topStocksAsOf !== data.asOf)

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-2xl bg-white/5" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 p-6 text-center text-sm text-rose-300 space-y-3">
        <p>{errorMsg || 'Chưa có dữ liệu giao dịch khối ngoại.'}</p>
        <button
          type="button"
          onClick={() => fetchLatest(true)}
          className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500/30 cursor-pointer"
        >
          Thử tải lại
        </button>
      </div>
    )
  }

  const s = data.summary

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchLatest(true)}
            className="underline font-semibold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 1. 5 KPI Cards Tóm tắt Khối ngoại */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-white/10 bg-[#14171f] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
            Mua vào HOSE ({formatDateShort(data.asOf)})
          </div>
          <div className="mt-1.5 font-mono text-lg font-extrabold text-emerald-400">
            {formatPlainBn(s.hoseBuy1d)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748b]">Giá trị khớp &amp; thỏa thuận</div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#14171f] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
            Bán ra HOSE ({formatDateShort(data.asOf)})
          </div>
          <div className="mt-1.5 font-mono text-lg font-extrabold text-rose-400">
            {formatPlainBn(s.hoseSell1d)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748b]">Giá trị khớp &amp; thỏa thuận</div>
        </div>

        <div
          className={cn(
            'rounded-xl border p-3.5',
            s.hoseNet1d >= 0
              ? 'border-emerald-500/30 bg-emerald-500/[0.07]'
              : 'border-rose-500/30 bg-rose-500/[0.07]'
          )}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9EACB9]">
            Ròng phiên {formatDateShort(data.asOf)}
          </div>
          <div
            className={cn(
              'mt-1.5 font-mono text-lg font-extrabold',
              s.hoseNet1d >= 0 ? 'text-emerald-400' : 'text-rose-400'
            )}
          >
            {formatSignedBn(s.hoseNet1d)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#8B98A5]">
            3 sàn: <strong className="font-mono text-[#F0F3F6]">{formatSignedBn(s.total3FloorsNet1d)}</strong>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#14171f] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
            Lũy kế 5 phiên (HOSE)
          </div>
          <div
            className={cn(
              'mt-1.5 font-mono text-lg font-extrabold',
              s.hoseNet5d >= 0 ? 'text-emerald-400' : 'text-rose-400'
            )}
          >
            {formatSignedBn(s.hoseNet5d)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748b]">Xu hướng ngắn hạn 1 tuần</div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#14171f] p-3.5 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B98A5]">
            Lũy kế 20 phiên (HOSE)
          </div>
          <div
            className={cn(
              'mt-1.5 font-mono text-lg font-extrabold',
              s.hoseNet20d >= 0 ? 'text-emerald-400' : 'text-rose-400'
            )}
          >
            {formatSignedBn(s.hoseNet20d)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748b]">
            60P: <span className="font-mono text-[#9EACB9]">{formatSignedBn(s.hoseNet60d)}</span>
          </div>
        </div>
      </div>

      {/* 2. Biểu đồ Diễn biến Mua/Bán ròng Khối ngoại + Lũy kế */}
      <div
        ref={chartBoxRef}
        className="rounded-2xl border border-white/8 bg-[#14171f] p-4 shadow-lg sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30">
              <Globe2 className="size-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#F0F3F6]">
                Diễn Biến Mua / Bán Ròng Khối Ngoại — Sàn {floor}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#9EACB9]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3 text-[#8B98A5]" />
                  <span>Cập nhật phiên: <strong className="font-mono text-[#F0F3F6]">{formatDateFull(data.asOf)}</strong></span>
                </span>
                <span>
                  Tổng {windowDays}P:{' '}
                  <strong
                    className={cn(
                      'font-mono',
                      periodTotals.net >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    )}
                  >
                    {formatSignedBn(periodTotals.net)}
                  </strong>
                </span>
                <span className="text-[#8B98A5]">
                  ({periodTotals.buyDays} phiên mua ròng · {periodTotals.sellDays} phiên bán ròng)
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bộ chọn sàn */}
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#12151c] p-0.5 text-xs">
              {(['HOSE', 'HNX', 'UPCOM'] as FloorKey[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFloor(f)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-bold transition-colors cursor-pointer',
                    floor === f ? 'bg-sky-500 text-white' : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                  )}
                >
                  {f}
                </button>
              ))}
            </div>

            {/* Bộ chọn số phiên */}
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#12151c] p-0.5 text-xs">
              {([15, 30, 60] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setWindowDays(days)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                    windowDays === days
                      ? 'bg-emerald-500 text-white'
                      : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                  )}
                >
                  {days}P
                </button>
              ))}
            </div>

            <ChartDownloadButton
              targetRef={chartBoxRef}
              title={`Giao dịch Khối ngoại sàn ${floor} (${windowDays} phiên)`}
              subtitle={`Mua/Bán ròng theo phiên & Lũy kế (tỷ VND) · dulieudautu.com`}
              fileName={`khoi-ngoai-${floor.toLowerCase()}-${windowDays}p`}
              size="xs"
            />

            <button
              type="button"
              onClick={() => fetchLatest(true)}
              disabled={refreshing}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#161a23] px-2.5 py-1.5 text-xs font-semibold text-[#9EACB9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
              title="Làm mới dữ liệu khối ngoại"
            >
              <RefreshCw className={cn('size-3.5 text-emerald-400', refreshing && 'animate-spin')} />
            </button>
          </div>
        </div>

        {isFloorLatestZero && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
            <AlertCircle className="size-3.5 shrink-0" />
            <span>
              Nguồn dữ liệu khối ngoại sàn HNX đang tạm chưa cập nhật các phiên gần nhất (trả về 0). Số liệu sàn HOSE và UPCoM vẫn đầy đủ.
            </span>
          </div>
        )}

        <div className="relative h-72 sm:h-80 w-full">
          <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#64748b"
                fontSize={10.5}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              />
              <YAxis
                yAxisId="left"
                stroke="#94a3b8"
                fontSize={10.5}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) =>
                  Math.abs(Number(v)) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : String(v)
                }
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#f59e0b"
                fontSize={10.5}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) =>
                  Math.abs(Number(v)) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : String(v)
                }
              />
              <ReferenceLine yAxisId="left" y={0} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.55} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#161a23',
                  borderColor: 'rgba(255,255,255,0.15)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#F0F3F6',
                }}
                formatter={(value: any, name: any) => [
                  formatSignedBn(Number(value)),
                  name === 'netValBn' ? 'Mua/Bán ròng phiên' : `Lũy kế ${windowDays} phiên`,
                ]}
                labelFormatter={(label, payload) => {
                  const pt = payload?.[0]?.payload
                  return pt
                    ? `Phiên ${formatDateFull(pt.date)} · Mua ${formatPlainBn(pt.buyValBn)} / Bán ${formatPlainBn(pt.sellValBn)}`
                    : `Phiên ${label}`
                }}
              />
              <Bar yAxisId="left" dataKey="netValBn" radius={[3, 3, 0, 0]} maxBarSize={24}>
                {chartData.map((pt, i) => (
                  <Cell key={i} fill={pt.netValBn >= 0 ? '#10b981' : '#f43f5e'} fillOpacity={0.85} />
                ))}
              </Bar>
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumulativeNetBn"
                stroke="#f59e0b"
                strokeWidth={2.2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#9EACB9]">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-emerald-500" />
            <span>Mua ròng (tỷ, trục trái)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-rose-500" />
            <span>Bán ròng (tỷ, trục trái)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-amber-400" />
            <span>Lũy kế {windowDays} phiên (tỷ, trục phải)</span>
          </div>
        </div>
      </div>

      {/* 3. Bảng Top 12 Mua ròng & Top 12 Bán ròng mạnh nhất phiên */}
      {isTopStocksFallbackDate && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-300">
          <Clock className="size-3.5 shrink-0" />
          <span>
            Số liệu chi tiết từng mã phiên <strong className="font-mono">{formatDateFull(data.asOf)}</strong> đang chờ sàn chốt cuối ngày — tạm hiển thị Top mua/bán ròng phiên gần nhất đã chốt (<strong className="font-mono">{formatDateFull(topStocksDate)}</strong>).
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ForeignTopStocksTable
          title="Top Khối Ngoại Mua Ròng Mạnh Nhất"
          items={data.topBuy}
          variant="buy"
          asOf={topStocksDate}
        />
        <ForeignTopStocksTable
          title="Top Khối Ngoại Bán Ròng Mạnh Nhất"
          items={data.topSell}
          variant="sell"
          asOf={topStocksDate}
        />
      </div>

      <p className="text-right text-[11px] text-[#64748b]">
        Nguồn: {data.source} · Tự động đồng bộ hàng ngày sau phiên giao dịch
      </p>
    </div>
  )
}
