'use client'

import { useEffect, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Globe2,
  Loader2,
  TrendingDown,
  TrendingUp,
  X,
  AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtNum } from '@/lib/format'

interface MarketItem {
  country: string
  isoCode: string | null
  latestUsd: number
  sharePct: number
  momPct: number | null
  yoyPct: number | null
  ytdUsd: number | null
  ytdSharePct: number | null
}

interface MarketBreakdownResponse {
  commodity: string
  tradeType: 'EXPORT' | 'IMPORT'
  availableTradeTypes: ('EXPORT' | 'IMPORT')[]
  latestMonth: string
  latestLabel: string
  totalLatestUsd: number
  totalMomPct: number | null
  totalYoyPct: number | null
  totalYtdUsd: number
  top5SharePct: number
  topMarkets: MarketItem[]
  top5Names: string[]
  trendSeries: Array<Record<string, string | number | null>>
}

const MARKET_COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#f43f5e', '#8b5cf6']

function fmtMilUsd(usd: number | null | undefined): string {
  if (usd == null || !Number.isFinite(usd)) return '—'
  const mil = usd / 1e6
  if (Math.abs(mil) >= 1000) return `$${fmtNum(mil / 1000, 2)} tỷ`
  if (Math.abs(mil) >= 1) return `$${fmtNum(mil, 1)} tr`
  return `$${fmtNum(usd / 1e3, 0)} nghìn`
}

export function CustomsMarketDrawer({
  commodity,
  initialTradeType = 'EXPORT',
  onClose,
}: {
  commodity: string | null
  initialTradeType?: 'EXPORT' | 'IMPORT'
  onClose: () => void
}) {
  const [tradeType, setTradeType] = useState<'EXPORT' | 'IMPORT'>(initialTradeType)
  const [data, setData] = useState<MarketBreakdownResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setTradeType(initialTradeType)
  }, [commodity, initialTradeType])

  // ESC + body scroll lock
  useEffect(() => {
    if (!commodity) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [commodity, onClose])

  useEffect(() => {
    if (!commodity) {
      setData(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(
      `/api/customs-trade/markets?commodity=${encodeURIComponent(commodity)}&trade_type=${tradeType}&months=12`,
    )
      .then(async (res) => {
        const body = await res.json().catch(() => null)
        if (!res.ok) {
          throw new Error(body?.error || `HTTP_${res.status}`)
        }
        return body as MarketBreakdownResponse
      })
      .then((resData) => {
        if (cancelled) return
        setData(resData)
        if (resData.tradeType !== tradeType) {
          setTradeType(resData.tradeType)
        }
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Không thể tải dữ liệu phân bổ thị trường.')
        setData(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [commodity, tradeType])

  if (!commodity) return null

  const maxMarketUsd = data?.topMarkets?.[0]?.latestUsd || 1

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm animate-in fade-in"
    >
      <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border/80 bg-card p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-border/60 pb-4 pr-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-400">
              <Globe2 className="size-3.5" />
              <span>Phân bổ Thị trường / Quốc gia (TCHQ)</span>
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-foreground sm:text-xl">
              {data?.commodity ?? commodity}
            </h3>
            {data && (
              <p className="text-xs text-muted-foreground">
                Kỳ mới nhất: <b className="text-foreground">{data.latestLabel}</b> · Top thị trường trọng điểm (Mỹ, EU, Trung Quốc, Nhật Bản, Hàn Quốc...)
              </p>
            )}
          </div>

          {/* Toggle Xuất / Nhập */}
          <div className="flex items-center gap-1 self-start rounded-lg border border-border bg-muted/40 p-1 text-xs sm:self-auto">
            <button
              type="button"
              disabled={data != null && !data.availableTradeTypes.includes('EXPORT')}
              onClick={() => setTradeType('EXPORT')}
              className={cn(
                'rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                tradeType === 'EXPORT'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Xuất khẩu
            </button>
            <button
              type="button"
              disabled={data != null && !data.availableTradeTypes.includes('IMPORT')}
              onClick={() => setTradeType('IMPORT')}
              className={cn(
                'rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                tradeType === 'IMPORT'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Nhập khẩu
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          title="Đóng (ESC)"
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
        >
          <X className="size-4" />
        </button>

        {loading ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-5 animate-spin text-sky-400" />
            <span>Đang tải phân bổ thị trường theo quốc gia…</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            <AlertCircle className="size-6 text-amber-400" />
            <p>{error}</p>
          </div>
        ) : data ? (
          <div className="space-y-5">
            {/* 3 Summary KPIs */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border/70 bg-background/60 p-3.5">
                <div className="text-[11px] text-muted-foreground">
                  Tổng Top thị trường ({data.latestLabel})
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-foreground">
                  {fmtMilUsd(data.totalLatestUsd)}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px]">
                  {data.totalYoyPct != null && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-0.5 font-semibold',
                        data.totalYoyPct >= 0 ? 'text-emerald-400' : 'text-rose-400',
                      )}
                    >
                      {data.totalYoyPct >= 0 ? (
                        <TrendingUp className="size-3" />
                      ) : (
                        <TrendingDown className="size-3" />
                      )}
                      {data.totalYoyPct >= 0 ? '+' : ''}
                      {data.totalYoyPct}% YoY
                    </span>
                  )}
                  {data.totalMomPct != null && (
                    <span className="text-muted-foreground">
                      · {data.totalMomPct >= 0 ? '+' : ''}
                      {data.totalMomPct}% MoM
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3.5">
                <div className="text-[11px] text-muted-foreground">Tỷ trọng Top 5 thị trường</div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-400">
                  {data.top5SharePct}%
                </div>
                <div className="mt-1 truncate text-[11px] text-muted-foreground" title={data.top5Names.join(', ')}>
                  {data.top5Names.slice(0, 3).join(', ')}…
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3.5">
                <div className="text-[11px] text-muted-foreground">Lũy kế năm (YTD)</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
                  {fmtMilUsd(data.totalYtdUsd)}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {data.topMarkets.length} thị trường đối tác lớn
                </div>
              </div>
            </div>

            {/* 12M Trend Chart for Top 5 Markets */}
            {data.trendSeries.length > 1 && data.top5Names.length > 0 && (
              <div className="rounded-xl border border-border/70 bg-background/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Xu hướng 12 tháng — Top 5 thị trường {tradeType === 'EXPORT' ? 'xuất khẩu' : 'nhập khẩu'} (Triệu USD)
                  </h4>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {data.top5Names.map((name, idx) => (
                      <span key={name} className="inline-flex items-center gap-1 text-muted-foreground">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: MARKET_COLORS[idx % MARKET_COLORS.length] }}
                        />
                        <span>{name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.trendSeries} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={{ stroke: '#ffffff', opacity: 0.1 }}
                        tick={{ fontSize: 11, fill: '#9EACB9' }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        tick={{ fontSize: 11, fill: '#9EACB9' }}
                        tickFormatter={(v) => `${fmtNum(Number(v), 0)}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1A1D26',
                          borderColor: 'rgba(255,255,255,0.12)',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                        formatter={(val) => [`${fmtNum(Number(val), 1)} triệu USD`]}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel ?? ''}
                      />
                      {data.top5Names.map((name, idx) => (
                        <Line
                          key={name}
                          type="monotone"
                          dataKey={name}
                          name={name}
                          stroke={MARKET_COLORS[idx % MARKET_COLORS.length]}
                          strokeWidth={2.2}
                          dot={{ r: 2.5 }}
                          activeDot={{ r: 5 }}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Top Markets Table with Share Bars */}
            <div className="overflow-hidden rounded-xl border border-border/70 bg-background/40">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5 w-8 text-center">#</th>
                      <th className="px-3 py-2.5">Thị trường / Quốc gia</th>
                      <th className="px-3 py-2.5 text-right">{data.latestLabel}</th>
                      <th className="px-3 py-2.5 w-36">Tỷ trọng</th>
                      <th className="px-3 py-2.5 text-right">YoY %</th>
                      <th className="px-3 py-2.5 text-right">MoM %</th>
                      <th className="px-3 py-2.5 text-right">Lũy kế YTD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {data.topMarkets.map((m, i) => {
                      const barPct = Math.max(3, Math.round((m.latestUsd / maxMarketUsd) * 100))
                      return (
                        <tr key={m.country} className="hover:bg-muted/30 transition-colors">
                          <td className="px-3 py-2 text-center font-mono text-muted-foreground">
                            {i + 1}
                          </td>
                          <td className="px-3 py-2 font-semibold text-foreground">
                            <div className="flex items-center gap-1.5">
                              {i < 5 && (
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: MARKET_COLORS[i] }}
                                />
                              )}
                              <span>{m.country}</span>
                              {m.isoCode && (
                                <span className="rounded bg-secondary px-1 py-0.2 font-mono text-[9px] text-muted-foreground">
                                  {m.isoCode}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">
                            {fmtMilUsd(m.latestUsd)}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${barPct}%`,
                                    backgroundColor: i < 5 ? MARKET_COLORS[i] : '#64748b',
                                  }}
                                />
                              </div>
                              <span className="w-10 text-right font-mono text-[11px] text-muted-foreground">
                                {m.sharePct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {m.yoyPct == null ? (
                              <span className="text-muted-foreground/50">—</span>
                            ) : (
                              <span
                                className={cn(
                                  'rounded px-1.5 py-0.5 text-[11px] font-semibold',
                                  m.yoyPct >= 0
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : 'bg-rose-500/10 text-rose-400',
                                )}
                              >
                                {m.yoyPct >= 0 ? '+' : ''}
                                {m.yoyPct}%
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-[11px]">
                            {m.momPct == null ? (
                              <span className="text-muted-foreground/50">—</span>
                            ) : (
                              <span className={m.momPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {m.momPct >= 0 ? '+' : ''}
                                {m.momPct}%
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                            {fmtMilUsd(m.ytdUsd)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
