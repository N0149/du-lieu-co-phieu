'use client'

import { useState, useEffect } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { TrendingUp, Activity, AlertCircle } from 'lucide-react'
import { fmtNum, fmtPct } from '@/lib/format'

export type NavRange = '6M' | '1Y' | '3Y' | '5Y'

interface HistoryPoint {
  date: string
  f1: number | null
  f1Nav?: number | null
  f2?: number | null
  f2Nav?: number | null
  vnindex: number | null
}

interface HistorySummary {
  startDate: string
  endDate: string
  f1Return: number | null
  f2Return: number | null
  vnindexReturn: number | null
  f1Alpha: number | null
  f2Alpha: number | null
  f1MaxDrawdown: number | null
  f2MaxDrawdown: number | null
  vnindexMaxDrawdown: number | null
}

interface FundNavChartProps {
  fund1: { fmarketId?: number; code: string }
  fund2?: { fmarketId?: number; code: string } | null
  defaultRange?: NavRange
  height?: number
  compact?: boolean
}

const RANGES: { key: NavRange; label: string }[] = [
  { key: '6M', label: '6T' },
  { key: '1Y', label: '1 Năm' },
  { key: '3Y', label: '3 Năm' },
  { key: '5Y', label: '5 Năm' },
]

function formatShortDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`
}

function formatFullDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function FundNavChart({
  fund1,
  fund2,
  defaultRange = '1Y',
  height = 240,
  compact = false,
}: FundNavChartProps) {
  const [range, setRange] = useState<NavRange>(defaultRange)
  const [showVnIndex, setShowVnIndex] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [points, setPoints] = useState<HistoryPoint[]>([])
  const [summary, setSummary] = useState<HistorySummary | null>(null)

  const id1 = fund1.fmarketId
  const id2 = fund2 && fund2.fmarketId !== id1 ? fund2.fmarketId : undefined
  const hasFund2 = Boolean(id2 && fund2)

  useEffect(() => {
    if (!id1) {
      setLoading(false)
      setPoints([])
      setSummary(null)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const idsParam = id2 ? `${id1},${id2}` : `${id1}`
    fetch(`/api/funds/history?ids=${idsParam}&range=${range}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Lỗi tải biểu đồ (${res.status})`)
        }
        setPoints(Array.isArray(json.data?.points) ? json.data.points : [])
        setSummary(json.data?.summary ?? null)
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Không thể tải lịch sử NAV.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [id1, id2, range])

  if (!id1) {
    return (
      <div className="rounded-xl border border-white/8 bg-[#141720] p-5 text-center text-xs text-[#8B949E]">
        Chưa có mã liên kết Fmarket để tải biểu đồ lịch sử NAV cho quỹ này.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#F0F3F6]">
            <TrendingUp className="size-3.5 text-emerald-400" />
            <span>Tăng trưởng NAV (%)</span>
          </span>
          {summary?.startDate && summary?.endDate && (
            <span className="text-[11px] text-[#8B949E]">
              {formatFullDate(summary.startDate)} – {formatFullDate(summary.endDate)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowVnIndex((v) => !v)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
              showVnIndex
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-white/10 bg-white/[0.03] text-[#8B949E] hover:text-white'
            }`}
            title="Bật/tắt đường so sánh chỉ số VN-Index"
          >
            VN-Index
          </button>

          <div className="inline-flex rounded-lg border border-white/8 bg-[#111319] p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  range === r.key
                    ? 'bg-blue-600 text-white'
                    : 'text-[#9EACB9] hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Metrics summary pills */}
      {summary && !loading && !error && (
        <div className={`grid gap-2 ${hasFund2 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'}`}>
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3 py-2">
            <div className="text-[10px] text-[#9EACB9]">{fund1.code} ({range})</div>
            <div
              className={`font-mono text-sm font-bold ${
                summary.f1Return == null
                  ? 'text-[#8B949E]'
                  : summary.f1Return >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
              }`}
            >
              {fmtPct(summary.f1Return, 2)}
            </div>
            {summary.f1MaxDrawdown != null && !compact && (
              <div className="text-[10px] text-[#8B949E] font-mono">
                Max DD: <span className="text-rose-300">{fmtPct(summary.f1MaxDrawdown, 1)}</span>
              </div>
            )}
          </div>

          {hasFund2 && fund2 ? (
            <div className="rounded-lg border border-blue-500/20 bg-blue-500/[0.05] px-3 py-2">
              <div className="text-[10px] text-[#9EACB9]">{fund2.code} ({range})</div>
              <div
                className={`font-mono text-sm font-bold ${
                  summary.f2Return == null
                    ? 'text-[#8B949E]'
                    : summary.f2Return >= 0
                      ? 'text-blue-400'
                      : 'text-rose-400'
                }`}
              >
                {fmtPct(summary.f2Return, 2)}
              </div>
              {summary.f2MaxDrawdown != null && !compact && (
                <div className="text-[10px] text-[#8B949E] font-mono">
                  Max DD: <span className="text-rose-300">{fmtPct(summary.f2MaxDrawdown, 1)}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2">
              <div className="text-[10px] text-[#9EACB9]">Sụt giảm tối đa (Max DD)</div>
              <div className="font-mono text-sm font-bold text-rose-400">
                {fmtPct(summary.f1MaxDrawdown, 2)}
              </div>
              {summary.vnindexMaxDrawdown != null && (
                <div className="text-[10px] text-[#8B949E] font-mono">
                  VN-Index: {fmtPct(summary.vnindexMaxDrawdown, 1)}
                </div>
              )}
            </div>
          )}

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] px-3 py-2">
            <div className="text-[10px] text-[#9EACB9]">VN-Index ({range})</div>
            <div
              className={`font-mono text-sm font-bold ${
                summary.vnindexReturn == null
                  ? 'text-[#8B949E]'
                  : summary.vnindexReturn >= 0
                    ? 'text-amber-300'
                    : 'text-rose-400'
              }`}
            >
              {fmtPct(summary.vnindexReturn, 2)}
            </div>
            {!compact && (
              <div className="text-[10px] text-[#8B949E]">Chuẩn so sánh thị trường</div>
            )}
          </div>

          <div className="rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2">
            <div className="text-[10px] text-[#9EACB9]">
              {hasFund2 ? `Alpha ${fund1.code} vs VNI` : 'Alpha vượt VN-Index'}
            </div>
            <div
              className={`font-mono text-sm font-bold ${
                summary.f1Alpha == null
                  ? 'text-[#8B949E]'
                  : summary.f1Alpha >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
              }`}
            >
              {fmtPct(summary.f1Alpha, 2)}
            </div>
            {hasFund2 && fund2 && summary.f2Alpha != null ? (
              <div className="text-[10px] text-[#8B949E] font-mono">
                {fund2.code}:{' '}
                <span className={summary.f2Alpha >= 0 ? 'text-blue-300' : 'text-rose-300'}>
                  {fmtPct(summary.f2Alpha, 1)}
                </span>
              </div>
            ) : (
              <div className="text-[10px] text-[#8B949E]">
                {summary.f1Alpha != null
                  ? summary.f1Alpha >= 0
                    ? 'Vượt trội thị trường'
                    : 'Kém hơn VN-Index'
                  : '—'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Chart body */}
      <div
        className="rounded-xl border border-white/8 bg-[#111319] p-3"
        style={{ minHeight: height + 24 }}
      >
        {loading ? (
          <div
            className="flex flex-col items-center justify-center gap-2 text-xs text-[#8B949E]"
            style={{ height }}
          >
            <Activity className="size-5 animate-pulse text-blue-400" />
            <span>Đang tải lịch sử NAV &amp; VN-Index...</span>
          </div>
        ) : error ? (
          <div
            className="flex flex-col items-center justify-center gap-2 text-xs text-rose-300"
            style={{ height }}
          >
            <AlertCircle className="size-5 text-rose-400" />
            <span>{error}</span>
          </div>
        ) : points.length < 2 ? (
          <div
            className="flex items-center justify-center text-xs text-[#8B949E]"
            style={{ height }}
          >
            Quỹ mới thành lập, chưa đủ dữ liệu lịch sử NAV cho khung {range}.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={height}>
            <LineChart data={points} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                tick={{ fill: '#8B949E', fontSize: 10 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
                minTickGap={32}
              />
              <YAxis
                tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`}
                tick={{ fill: '#8B949E', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={48}
              />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.18)" strokeDasharray="4 4" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#181C26',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '11px',
                  color: '#F0F3F6',
                }}
                labelFormatter={(label) => `Ngày ${formatFullDate(String(label))}`}
                formatter={(value, name, item) => {
                  const num = typeof value === 'number' ? value : null
                  if (name === 'f1') {
                    const navVal = item?.payload?.f1Nav
                    const navTxt = navVal ? ` (NAV ${fmtNum(navVal, 0)}đ)` : ''
                    return [`${fmtPct(num, 2)}${navTxt}`, fund1.code]
                  }
                  if (name === 'f2' && fund2) {
                    const navVal = item?.payload?.f2Nav
                    const navTxt = navVal ? ` (NAV ${fmtNum(navVal, 0)}đ)` : ''
                    return [`${fmtPct(num, 2)}${navTxt}`, fund2.code]
                  }
                  return [fmtPct(num, 2), 'VN-Index']
                }}
              />
              <Line
                type="monotone"
                dataKey="f1"
                name="f1"
                stroke="#34d399"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: '#34d399' }}
                connectNulls
              />
              {hasFund2 && (
                <Line
                  type="monotone"
                  dataKey="f2"
                  name="f2"
                  stroke="#60a5fa"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: '#60a5fa' }}
                  connectNulls
                />
              )}
              {showVnIndex && (
                <Line
                  type="monotone"
                  dataKey="vnindex"
                  name="vnindex"
                  stroke="#f59e0b"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  dot={false}
                  activeDot={{ r: 3.5, fill: '#f59e0b' }}
                  connectNulls
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
