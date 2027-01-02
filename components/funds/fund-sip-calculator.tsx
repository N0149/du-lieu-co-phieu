'use client'

import { useState, useEffect, useMemo } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { Calculator, Activity, AlertCircle } from 'lucide-react'
import type { Fund } from '@/lib/funds-types'
import { fmtNum, fmtPct } from '@/lib/format'

interface RawNavPoint {
  date: string
  nav: number
}

interface FundSipCalculatorProps {
  fund: Fund
}

const AMOUNT_PRESETS = [
  { label: '2 triệu', value: 2_000_000 },
  { label: '5 triệu', value: 5_000_000 },
  { label: '10 triệu', value: 10_000_000 },
  { label: '20 triệu', value: 20_000_000 },
]

const YEAR_PRESETS = [
  { label: '1 năm', range: '1Y' as const, years: 1 },
  { label: '3 năm', range: '3Y' as const, years: 3 },
  { label: '5 năm', range: '5Y' as const, years: 5 },
]

function fmtMillionVnd(vnd: number): string {
  const mil = vnd / 1_000_000
  if (Math.abs(mil) >= 1000) {
    return `${fmtNum(mil / 1000, 2)} tỷ`
  }
  return `${fmtNum(mil, 1)} tr`
}

export function FundSipCalculator({ fund }: FundSipCalculatorProps) {
  const [monthlyAmount, setMonthlyAmount] = useState<number>(5_000_000)
  const [selectedRange, setSelectedRange] = useState<'1Y' | '3Y' | '5Y'>('3Y')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [rawNavs, setRawNavs] = useState<RawNavPoint[]>([])

  useEffect(() => {
    if (!fund.fmarketId) {
      setLoading(false)
      setRawNavs([])
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    fetch(`/api/funds/history?ids=${fund.fmarketId}&range=${selectedRange}&raw=1`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Lỗi tải dữ liệu NAV (${res.status})`)
        }
        setRawNavs(Array.isArray(json.data?.rawNavs) ? json.data.rawNavs : [])
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Không thể tải lịch sử NAV.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [fund.fmarketId, selectedRange])

  const simulation = useMemo(() => {
    if (rawNavs.length < 2 || monthlyAmount <= 0) return null

    // Mua định kỳ vào phiên giao dịch đầu tiên của mỗi tháng (YYYY-MM)
    const seenMonths = new Set<string>()
    let totalInvested = 0
    let totalUnits = 0
    const timeline: Array<{
      month: string
      invested: number
      value: number
      profitPct: number
    }> = []

    for (const pt of rawNavs) {
      const ym = pt.date.slice(0, 7)
      if (!seenMonths.has(ym)) {
        seenMonths.add(ym)
        totalInvested += monthlyAmount
        totalUnits += monthlyAmount / pt.nav
        const currentValue = totalUnits * pt.nav
        timeline.push({
          month: `${ym.slice(5, 7)}/${ym.slice(2, 4)}`,
          invested: Math.round(totalInvested),
          value: Math.round(currentValue),
          profitPct: Number((((currentValue - totalInvested) / totalInvested) * 100).toFixed(2)),
        })
      }
    }

    if (timeline.length < 2) return null

    // Đánh giá lại tại ngày NAV cuối cùng
    const lastPt = rawNavs[rawNavs.length - 1]
    const finalValue = Math.round(totalUnits * lastPt.nav)
    const profitVnd = finalValue - totalInvested
    const profitPct = totalInvested > 0 ? Number(((profitVnd / totalInvested) * 100).toFixed(2)) : 0

    // Cập nhật điểm cuối theo NAV gần nhất
    timeline[timeline.length - 1] = {
      ...timeline[timeline.length - 1],
      value: finalValue,
      profitPct,
    }

    const monthsCount = timeline.length
    // Lãi suất năm hóa xấp xỉ theo vốn bình quân (Simple Annualized Money-Weighted Approximation)
    const yearsElapsed = Math.max(monthsCount / 12, 1 / 12)
    const avgCapital = totalInvested / 2
    const annualizedApprox =
      avgCapital > 0 ? Number((((profitVnd / avgCapital) / yearsElapsed) * 100).toFixed(1)) : 0

    return {
      monthsCount,
      startDate: rawNavs[0].date,
      endDate: lastPt.date,
      totalInvested,
      finalValue,
      profitVnd,
      profitPct,
      annualizedApprox,
      totalUnits: Number(totalUnits.toFixed(2)),
      avgCostNav: Math.round(totalInvested / totalUnits),
      latestNav: lastPt.nav,
      timeline,
    }
  }, [rawNavs, monthlyAmount])

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="rounded-xl border border-white/8 bg-[#141720] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#F0F3F6]">
          <Calculator className="size-4 text-emerald-400" />
          <span>Giả lập Đầu tư Định kỳ Hàng tháng (SIP) theo NAV thực tế của {fund.code}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] text-[#9EACB9] block">Số tiền góp mỗi tháng (VNĐ)</label>
            <div className="flex flex-wrap gap-1.5">
              {AMOUNT_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setMonthlyAmount(p.value)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    monthlyAmount === p.value
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'border border-white/8 bg-[#181C26] text-[#9EACB9] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={100000}
              max={1000000000}
              step={500000}
              value={monthlyAmount}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v) && v >= 0) setMonthlyAmount(v)
              }}
              className="w-full rounded-lg border border-white/10 bg-[#111319] px-3 py-1.5 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] text-[#9EACB9] block">Thời gian mô phỏng quá khứ</label>
            <div className="flex gap-1.5">
              {YEAR_PRESETS.map((y) => (
                <button
                  key={y.range}
                  type="button"
                  onClick={() => setSelectedRange(y.range)}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selectedRange === y.range
                      ? 'bg-blue-600 text-white'
                      : 'border border-white/8 bg-[#181C26] text-[#9EACB9] hover:text-white'
                  }`}
                >
                  {y.label}
                </button>
              ))}
            </div>
            <p className="text-[10.5px] text-[#8B949E]">
              Giả định giải ngân đều đặn vào phiên giao dịch đầu mỗi tháng, chưa trừ phí mua/bán.
            </p>
          </div>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/8 bg-[#111319] py-12 text-xs text-[#8B949E]">
          <Activity className="size-5 animate-pulse text-emerald-400" />
          <span>Đang tính toán mô phỏng SIP từ lịch sử NAV...</span>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/8 bg-[#111319] py-10 text-xs text-rose-300">
          <AlertCircle className="size-5 text-rose-400" />
          <span>{error}</span>
        </div>
      ) : !simulation ? (
        <div className="rounded-xl border border-white/8 bg-[#111319] p-6 text-center text-xs text-[#8B949E]">
          Quỹ chưa có đủ dữ liệu NAV tối thiểu 2 tháng để chạy mô phỏng SIP.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3">
              <div className="text-[10px] text-[#9EACB9]">Tổng vốn góp ({simulation.monthsCount} kỳ)</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#F0F3F6]">
                {fmtMillionVnd(simulation.totalInvested)}
              </div>
              <div className="text-[10px] text-[#8B949E] font-mono">
                {fmtNum(simulation.totalInvested, 0)} đ
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
              <div className="text-[10px] text-emerald-300">Giá trị danh mục hiện tại</div>
              <div className="mt-1 font-mono text-sm font-black text-emerald-400">
                {fmtMillionVnd(simulation.finalValue)}
              </div>
              <div className="text-[10px] text-[#9EACB9] font-mono">
                {fmtNum(simulation.finalValue, 0)} đ
              </div>
            </div>

            <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3">
              <div className="text-[10px] text-[#9EACB9]">Lãi / Lỗ thực tế</div>
              <div
                className={`mt-1 font-mono text-sm font-bold ${
                  simulation.profitVnd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {simulation.profitVnd >= 0 ? '+' : ''}
                {fmtMillionVnd(simulation.profitVnd)}
              </div>
              <div
                className={`text-[10px] font-mono font-semibold ${
                  simulation.profitPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {fmtPct(simulation.profitPct, 2)} tổng vốn
              </div>
            </div>

            <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3">
              <div className="text-[10px] text-[#9EACB9]">Giá vốn TB / NAV hiện tại</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#F0F3F6]">
                {fmtNum(simulation.avgCostNav, 0)} đ
              </div>
              <div className="text-[10px] text-[#8B949E] font-mono">
                NAV: {fmtNum(simulation.latestNav, 0)} đ ({fmtNum(simulation.totalUnits, 1)} CCQ)
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#111319] p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#9EACB9]">
              <span>So sánh Giá trị danh mục SIP vs Tổng vốn góp tích lũy</span>
              <span className="font-mono text-[#8B949E]">
                Ước tính {simulation.annualizedApprox >= 0 ? '+' : ''}
                {simulation.annualizedApprox}%/năm trên vốn TB
              </span>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={simulation.timeline} margin={{ top: 8, right: 10, left: -4, bottom: 0 }}>
                <defs>
                  <linearGradient id="sipValueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#8B949E', fontSize: 10 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tickFormatter={(v) => fmtMillionVnd(Number(v))}
                  tick={{ fill: '#8B949E', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#181C26',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '10px',
                    fontSize: '11px',
                    color: '#F0F3F6',
                  }}
                  formatter={(value, name) => [
                    `${fmtNum(Number(value), 0)} đ`,
                    name === 'value' ? `Giá trị ${fund.code}` : 'Tổng vốn góp',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="value"
                  stroke="#34d399"
                  strokeWidth={2}
                  fill="url(#sipValueGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="invested"
                  name="invested"
                  stroke="#94a3b8"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
