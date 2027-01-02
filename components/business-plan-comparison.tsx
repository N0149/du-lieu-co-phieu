'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { TrendingUp, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/use-auth'
import { AuthGate } from '@/components/auth/AuthGate'
import type { BusinessPlanYearData, RawBusinessPlanPayload } from '@/lib/business-plan-db'

export interface BusinessPlanYear {
  year: number
  isYtd?: boolean
  ytdLabel?: string | null
  ytdQuarters?: number | null
  targetRevenue: number | null
  actualRevenue: number | null
  revenueAchievement: number | null
  targetPbt: number | null
  actualPbt: number | null
  pbtAchievement: number | null
  targetPat: number | null
  actualPat: number | null
  patAchievement: number | null
}

interface BusinessPlanComparisonProps {
  ticker: string
  plans?: BusinessPlanYear[]
  isLoggedIn?: boolean
}

function fmt(n: number | null | undefined, treatZeroAsDash = false): string {
  if (n == null || isNaN(Number(n))) return '—'
  const val = Number(n)
  if (val === 0) return treatZeroAsDash ? '—' : '0'
  return val.toLocaleString('vi-VN', {
    minimumFractionDigits: Math.abs(val) < 10 && Math.abs(val) > 0 ? 1 : 0,
    maximumFractionDigits: 1,
  })
}

type AchievementTone = 'success' | 'neutral' | 'danger'

interface AchievementDisplay {
  text: string
  tone: AchievementTone
}

/**
 * Định dạng tỷ lệ hoàn thành kế hoạch an toàn với cả 3 tình huống:
 * 1) Kế hoạch = 0 (VD: Doanh thu Ngân hàng) -> '—' (không tô đỏ 0,00%)
 * 2) Kế hoạch lỗ (target < 0, VD: HVN, NVL) -> nhãn định tính chính xác (không ngược dấu xanh/đỏ)
 * 3) Năm đang chạy (YTD) -> đánh giá theo tiến độ tỷ lệ số quý thay vì gán đỏ < 100%
 */
function formatAchievement(
  target: number | null | undefined,
  actual: number | null | undefined,
  precomputedPct: number | null | undefined,
  isYtd: boolean,
  ytdQuarters: number | null | undefined
): AchievementDisplay {
  if (target == null || !Number.isFinite(target) || target === 0) {
    return { text: '—', tone: 'neutral' }
  }
  if (actual == null || !Number.isFinite(actual)) {
    return { text: '—', tone: 'neutral' }
  }

  // Trường hợp kế hoạch lỗ (target < 0)
  if (target < 0) {
    if (actual >= 0) return { text: 'Có lãi', tone: 'success' }
    if (actual > target) return { text: 'Giảm lỗ', tone: 'success' }
    return { text: 'Lỗ vượt KH', tone: 'danger' }
  }

  // Trường hợp kế hoạch dương (target > 0)
  const pct =
    Number.isFinite(actual / target)
      ? (actual / target) * 100
      : precomputedPct != null && Number.isFinite(precomputedPct)
      ? precomputedPct
      : null

  if (pct == null || !Number.isFinite(pct)) return { text: '—', tone: 'neutral' }

  const text = `${pct.toLocaleString('vi-VN', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`

  if (isYtd) {
    const q = ytdQuarters && ytdQuarters >= 1 && ytdQuarters <= 4 ? ytdQuarters : 3
    const expectedPace = (q / 4) * 100
    if (pct >= expectedPace) return { text, tone: 'success' }
    if (pct >= expectedPace * 0.7) return { text, tone: 'neutral' }
    return { text, tone: 'danger' }
  }

  return {
    text,
    tone: pct >= 100 ? 'success' : 'danger',
  }
}

export function BusinessPlanComparison({
  ticker,
  plans = [],
  isLoggedIn: isLoggedInProp,
}: BusinessPlanComparisonProps) {
  const { isLoggedIn: clientIsLoggedIn, loading: authLoading } = useAuth()
  const effectiveIsLoggedIn = isLoggedInProp ?? clientIsLoggedIn

  const [selectedRange, setSelectedRange] = useState<'1' | '3' | '5' | '10'>('5')
  const [planData, setPlanData] = useState<BusinessPlanYearData[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(false)
  const [retryTick, setRetryTick] = useState(0)

  // Chờ authLoading hoàn tất để tránh gọi đúp API (guest fetch -> abort -> auth fetch)
  useEffect(() => {
    if (authLoading && isLoggedInProp === undefined) return
    const controller = new AbortController()
    setPlanData(null)
    setFetchError(false)
    setLoading(true)

    fetch(`/api/business-plan/${encodeURIComponent(ticker)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data: RawBusinessPlanPayload | null) => {
        if (controller.signal.aborted) return
        if (data && Array.isArray(data.data) && data.data.length > 0) {
          const sorted = [...data.data].sort((a, b) => b.year - a.year)
          setPlanData(sorted)
        } else {
          setPlanData([])
        }
        setLoading(false)
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return
        console.error('Lỗi tải kế hoạch kinh doanh:', err)
        setPlanData(null)
        setFetchError(true)
        setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [ticker, effectiveIsLoggedIn, authLoading, isLoggedInProp, retryTick])

  const items: BusinessPlanYear[] = useMemo(() => {
    if (planData && planData.length > 0) {
      return planData.map((d) => {
        const q0 = d.quarter?.find((q) => q.quarter === 0) || null
        const q5 = d.quarter?.find((q) => q.quarter === 5) || null
        const isYtd = !q0 && Boolean(q5)
        const src = q0 || q5

        // Xác định số quý lũy kế cho năm đang chạy (VD: 3 -> 9T)
        let ytdQuarters: number | null = null
        let ytdLabel: string | null = null
        if (isYtd) {
          if (d.ytdQuarterCount && d.ytdQuarterCount >= 1 && d.ytdQuarterCount <= 4) {
            ytdQuarters = d.ytdQuarterCount
          } else if (Array.isArray(d.quarter)) {
            const reportedQs = d.quarter
              .filter(
                (q) =>
                  q.quarter >= 1 &&
                  q.quarter <= 4 &&
                  ((q.isa3_report ?? 0) !== 0 ||
                    (q.isa16_report ?? 0) !== 0 ||
                    (q.isa22_report ?? 0) !== 0)
              )
              .map((q) => q.quarter)
            if (reportedQs.length > 0) ytdQuarters = Math.max(...reportedQs)
          }
          ytdLabel =
            ytdQuarters === 4
              ? '12T'
              : ytdQuarters === 3
              ? '9T'
              : ytdQuarters === 2
              ? '6T'
              : ytdQuarters === 1
              ? 'Q1'
              : 'Lũy kế'
        }

        const hasNonZeroActual = (val: number | null | undefined): number | null => {
          if (val == null || !Number.isFinite(val)) return null
          // Với năm YTD chưa công bố BCTC (tất cả = 0), hiển thị '—' thay vì 0 giả
          if (
            isYtd &&
            (src?.isa3_report ?? 0) === 0 &&
            (src?.isa16_report ?? 0) === 0 &&
            (src?.isa22_report ?? 0) === 0
          ) {
            return null
          }
          return val
        }

        const targetRevenue = d.isa3 != null && d.isa3 !== 0 ? d.isa3 : null
        const actualRevenue = hasNonZeroActual(src?.isa3_report)
        const targetPbt = d.isa16 != null && d.isa16 !== 0 ? d.isa16 : null
        const actualPbt = hasNonZeroActual(src?.isa16_report)
        const targetPat = d.isa22 != null && d.isa22 !== 0 ? d.isa22 : null
        const actualPat = hasNonZeroActual(src?.isa22_report)

        return {
          year: d.year,
          isYtd,
          ytdLabel,
          ytdQuarters,
          targetRevenue,
          actualRevenue,
          revenueAchievement:
            targetRevenue && targetRevenue > 0 && actualRevenue != null
              ? (actualRevenue / targetRevenue) * 100
              : null,
          targetPbt,
          actualPbt,
          pbtAchievement:
            targetPbt && targetPbt > 0 && actualPbt != null ? (actualPbt / targetPbt) * 100 : null,
          targetPat,
          actualPat,
          patAchievement:
            targetPat && targetPat > 0 && actualPat != null ? (actualPat / targetPat) * 100 : null,
        }
      })
    }

    if (plans && plans.length > 0) {
      return [...plans].sort((a, b) => b.year - a.year)
    }

    return []
  }, [planData, plans])

  // Thống kê uy tín ban lãnh đạo (số năm hoàn thành KH LNST & bình quân) trên các năm đã chốt sổ
  const reliabilityStats = useMemo(() => {
    const closed = items.filter(
      (it) => !it.isYtd && it.targetPat != null && it.targetPat > 0 && it.patAchievement != null
    )
    if (closed.length === 0) return null
    const beatCount = closed.filter((it) => (it.patAchievement ?? 0) >= 100).length
    const avgPct =
      closed.reduce((acc, it) => acc + Math.min(300, Math.max(-100, it.patAchievement ?? 0)), 0) /
      closed.length
    return {
      totalYears: closed.length,
      beatCount,
      avgPct,
    }
  }, [items])

  // Khi mã không có dữ liệu kế hoạch -> return null (KHÔNG dựng tường AuthGate 400px trên khoảng trống!)
  if (!loading && !fetchError && items.length === 0) return null

  const count =
    selectedRange === '1' ? 1 : selectedRange === '3' ? 3 : selectedRange === '5' ? 5 : 10
  const displayedItems = items.slice(0, count)

  const content = (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <TrendingUp className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-foreground">Kế Hoạch Kinh Doanh</h3>
              <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                {ticker}
              </span>
              {reliabilityStats && effectiveIsLoggedIn && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                  Đạt KH LNST: {reliabilityStats.beatCount}/{reliabilityStats.totalYears} năm · TB{' '}
                  {reliabilityStats.avgPct.toLocaleString('vi-VN', { maximumFractionDigits: 0 })}%
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              So sánh chỉ tiêu ĐHĐCĐ giao vs Kết quả thực hiện thực tế (Đơn vị: Tỷ VNĐ)
            </p>
          </div>
        </div>

        {/* Range Selector */}
        <div className="flex items-center gap-1 self-start sm:self-auto rounded-xl border border-border bg-background p-0.5 text-xs font-semibold shadow-2xs shrink-0">
          {(['1', '3', '5', '10'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setSelectedRange(r)}
              className={cn(
                'rounded-lg px-2.5 sm:px-3 py-1.5 transition-colors cursor-pointer',
                selectedRange === r
                  ? 'bg-primary text-primary-foreground font-bold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {r === '10' && items.length > 0 && items.length < 10 ? `Tất cả (${items.length}N)` : `${r} năm`}
            </button>
          ))}
        </div>
      </div>

      {/* Table Matrix */}
      {loading ? (
        <div className="py-10 text-center text-xs text-muted-foreground">
          <div className="inline-block size-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-1.5" />
          <p>Đang tải kế hoạch kinh doanh...</p>
        </div>
      ) : fetchError ? (
        <div className="py-8 px-4 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
          <span>Không thể tải dữ liệu kế hoạch kinh doanh cho {ticker}.</span>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 hover:bg-muted px-3 py-1.5 font-semibold text-foreground cursor-pointer"
          >
            <RotateCcw className="size-3.5" /> Thử lại
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full min-w-max text-left text-xs border-separate border-spacing-0 tabular-nums">
            <thead>
              {/* Header Level 1: Years */}
              <tr className="bg-muted/60 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                <th
                  rowSpan={2}
                  className="py-3 px-3.5 sm:px-4 sticky left-0 bg-card border-b border-r border-border/70 z-20 min-w-[125px] sm:min-w-[150px] font-sans font-bold text-foreground shadow-[2px_0_5px_rgba(0,0,0,0.06)]"
                >
                  Chỉ tiêu (Tỷ đ)
                </th>
                {displayedItems.map((p) => (
                  <th
                    key={p.year}
                    colSpan={3}
                    className="py-2.5 px-2 text-center border-b border-l border-border/60 bg-muted/30"
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <span className="font-bold text-foreground text-xs">{p.year}</span>
                      {p.isYtd && p.ytdLabel && (
                        <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.2 text-[9.5px] font-bold text-amber-600 dark:text-amber-400">
                          {p.ytdLabel}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>

              {/* Header Level 2: Target / Actual / % Done */}
              <tr className="bg-muted/40 text-[10.5px] uppercase font-semibold text-muted-foreground">
                {displayedItems.map((p) => (
                  <React.Fragment key={`sub-${p.year}`}>
                    <th className="py-2 px-2.5 text-right border-b border-l border-border/60 min-w-[74px] whitespace-nowrap text-muted-foreground font-medium">
                      Kế hoạch
                    </th>
                    <th className="py-2 px-2.5 text-right border-b border-l border-border/30 min-w-[74px] whitespace-nowrap text-foreground font-semibold">
                      Thực hiện
                    </th>
                    <th className="py-2 px-2.5 text-right border-b border-l border-border/30 min-w-[72px] whitespace-nowrap text-muted-foreground font-medium">
                      Đạt được
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>

            <tbody className="font-mono">
              {[
                {
                  key: 'rev',
                  label: 'Doanh thu',
                  getTarget: (p: BusinessPlanYear) => p.targetRevenue,
                  getActual: (p: BusinessPlanYear) => p.actualRevenue,
                  getPct: (p: BusinessPlanYear) => p.revenueAchievement,
                },
                {
                  key: 'pbt',
                  label: 'LN trước thuế',
                  getTarget: (p: BusinessPlanYear) => p.targetPbt,
                  getActual: (p: BusinessPlanYear) => p.actualPbt,
                  getPct: (p: BusinessPlanYear) => p.pbtAchievement,
                },
                {
                  key: 'pat',
                  label: 'LN sau thuế',
                  getTarget: (p: BusinessPlanYear) => p.targetPat,
                  getActual: (p: BusinessPlanYear) => p.actualPat,
                  getPct: (p: BusinessPlanYear) => p.patAchievement,
                },
              ].map((row, rIdx) => (
                <tr key={row.key} className="hover:bg-muted/20 transition-colors">
                  <td
                    className={cn(
                      'py-3 px-3.5 sm:px-4 font-sans font-bold text-foreground sticky left-0 bg-card border-r border-border/70 z-10 shadow-[2px_0_5px_rgba(0,0,0,0.06)] whitespace-nowrap min-w-[125px] sm:min-w-[150px]',
                      rIdx < 2 && 'border-b border-border/60'
                    )}
                  >
                    {row.label}
                  </td>
                  {displayedItems.map((p) => {
                    const target = row.getTarget(p)
                    const actual = row.getActual(p)
                    const ach = formatAchievement(
                      target,
                      actual,
                      row.getPct(p),
                      Boolean(p.isYtd),
                      p.ytdQuarters
                    )
                    return (
                      <React.Fragment key={`${row.key}-${p.year}`}>
                        <td
                          className={cn(
                            'py-3 px-2.5 text-right border-l border-border/60 text-muted-foreground whitespace-nowrap min-w-[74px]',
                            rIdx < 2 && 'border-b border-border/60'
                          )}
                        >
                          {fmt(target, true)}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-2.5 text-right border-l border-border/30 font-bold text-foreground whitespace-nowrap min-w-[74px]',
                            rIdx < 2 && 'border-b border-border/60'
                          )}
                        >
                          {fmt(actual)}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-2.5 text-right border-l border-border/30 font-bold whitespace-nowrap min-w-[72px]',
                            rIdx < 2 && 'border-b border-border/60',
                            ach.tone === 'success' && 'text-emerald-600 dark:text-emerald-400',
                            ach.tone === 'danger' && 'text-rose-600 dark:text-rose-400',
                            ach.tone === 'neutral' && 'text-muted-foreground'
                          )}
                        >
                          {ach.text}
                        </td>
                      </React.Fragment>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  if (loading || fetchError) return content

  return (
    <AuthGate
      isLoggedIn={effectiveIsLoggedIn}
      requiredTier="member"
      variant="blur"
      blurHeight={130}
      title="Đăng nhập để xem Kế Hoạch Kinh Doanh ĐHĐCĐ"
      subtitle="Đăng nhập tài khoản miễn phí để đối chiếu chi tiết chỉ tiêu ĐHĐCĐ giao và kết quả thực hiện thực tế qua các năm."
      features={[
        'So sánh doanh thu, LNST kế hoạch vs thực hiện nhiều năm liên tục',
        'Đánh giá uy tín và tỷ lệ hoàn thành trung bình của Ban lãnh đạo',
        'Cập nhật tiến độ lũy kế theo BCTC quý mới nhất',
      ]}
      ctaText="Đăng nhập để xem Kế hoạch kinh doanh"
    >
      {content}
    </AuthGate>
  )
}
