'use client'

import { useState, useMemo } from 'react'
import {
  TrendingUp,
  RotateCcw,
  Sliders,
  BookOpen,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import type { NghienCuuAiReport } from '@/lib/nghien-cuu-ai-service'
import {
  computeThreeEngineScore,
  computeDailyScoreSeries,
  type DynamicScoreBreakdown,
} from '@/lib/nghien-cuu-ai-scoring'
import { cn } from '@/lib/utils'

interface DailyScoreComparePanelProps {
  reports: NghienCuuAiReport[]
  selectedSlugs: string[]
  onToggleSlug: (slug: string) => void
  onSetSlugs: (slugs: string[]) => void
  onOpenReport: (slug: string) => void
}

const LINE_COLORS = [
  '#10b981', // Emerald
  '#38bdf8', // Sky
  '#f59e0b', // Amber
  '#c084fc', // Purple
  '#fb7185', // Rose
  '#2dd4bf', // Teal
]

type RangeSessions = 15 | 30 | 60

export function DailyScoreComparePanel({
  reports,
  selectedSlugs,
  onToggleSlug,
  onSetSlugs,
  onOpenReport,
}: DailyScoreComparePanelProps) {
  const [rangeSessions, setRangeSessions] = useState<RangeSessions>(30)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [customGScores, setCustomGScores] = useState<Record<string, number>>({})
  const [showGSimulator, setShowGSimulator] = useState(false)
  const [scoreLevel, setScoreLevel] = useState<'level2' | 'level1'>('level2')
  const [chipSearch, setChipSearch] = useState('')
  const [onlyV1Chips, setOnlyV1Chips] = useState(false)
  const [expandAllChips, setExpandAllChips] = useState(false)

  // Danh sách các mã chính thức có điểm để chọn so sánh
  const primaryScored = useMemo(
    () =>
      reports
        .filter((r) => r.isPrimaryForTicker && (r.currentScore ?? r.score) != null)
        .sort((a, b) => (b.currentScore ?? b.score ?? 0) - (a.currentScore ?? a.score ?? 0)),
    [reports]
  )

  const filteredChipList = useMemo(() => {
    let list = primaryScored
    if (onlyV1Chips) {
      list = list.filter((r) => {
        const mv = r.modelVersion ?? r.currentBreakdown?.modelVersion ?? r.scoringParams?.modelVersion
        return !mv || mv === 'v1'
      })
    }
    const q = chipSearch.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (r) =>
          (r.ticker && r.ticker.toLowerCase().includes(q)) ||
          r.title.toLowerCase().includes(q)
      )
    }
    return list
  }, [primaryScored, onlyV1Chips, chipSearch])

  // Các mã đang được chọn (nếu rỗng thì mặc định Top 5 điểm cao nhất hôm nay)
  const activeReports = useMemo(() => {
    if (selectedSlugs.length > 0) {
      const bySlug = new Map(reports.map((r) => [r.slug, r]))
      const list = selectedSlugs
        .map((s) => bySlug.get(s))
        .filter((r): r is NghienCuuAiReport => Boolean(r))
      if (list.length > 0) return list.slice(0, 6)
    }
    return primaryScored.slice(0, 5)
  }, [selectedSlugs, reports, primaryScored])

  // Tính breakdown hiện tại có áp dụng G-Score tuỳ chỉnh (nếu user kéo thanh G-Score)
  const activeComputed = useMemo(() => {
    return activeReports.map((r, idx) => {
      const color = LINE_COLORS[idx % LINE_COLORS.length]
      const gOverride = customGScores[r.slug]
      const px = r.currentPrice ?? r.price ?? 0

      let breakdown: DynamicScoreBreakdown | null = r.currentBreakdown
      if (r.scoringParams && px > 0 && gOverride != null) {
        breakdown = computeThreeEngineScore(r.scoringParams, px, {
          overrideGScore: gOverride,
        })
      }

      // Tính lại chuỗi điểm lịch sử theo G-Score tuỳ chỉnh nếu có
      let series = r.recentScoreHistory || []
      if (r.scoringParams && gOverride != null && series.length > 0) {
        series = computeDailyScoreSeries(
          r.scoringParams,
          r.score,
          r.price,
          series.map((pt) => ({ date: pt.date, close: pt.price })),
          { overrideGScore: gOverride, updateHistory: r.updateHistory }
        )
      }

      return {
        report: r,
        color,
        breakdown,
        series,
        gScoreUsed: gOverride ?? r.scoringParams?.gScore ?? 1.0,
      }
    })
  }, [activeReports, customGScores])

  // Hợp nhất trục ngày (Union các ngày giao dịch gần nhất) cho biểu đồ đa mã
  const chartModel = useMemo(() => {
    const allDateSet = new Set<string>()
    for (const item of activeComputed) {
      for (const pt of item.series) {
        allDateSet.add(pt.date)
      }
    }
    const sortedDates = Array.from(allDateSet).sort().slice(-rangeSessions)
    if (sortedDates.length < 2) return null

    // Forward-fill giá/điểm cho mã ít thanh khoản (những ngày không khớp lệnh vẫn giữ giá phiên trước)
    const lines = activeComputed.map((item) => {
      const byDate = new Map(item.series.map((pt) => [pt.date, pt]))
      let lastKnown: { price: number; score: number; defensiveScore: number } | null = null

      // Tìm điểm gần nhất trước ngày bắt đầu của cửa sổ rangeSessions
      for (const pt of item.series) {
        if (pt.date < sortedDates[0]) {
          lastKnown = {
            price: pt.price,
            score: pt.score,
            defensiveScore: pt.defensiveScore,
          }
        }
      }

      const points = sortedDates.map((d) => {
        const hit = byDate.get(d)
        if (hit) {
          lastKnown = {
            price: hit.price,
            score: hit.score,
            defensiveScore: hit.defensiveScore,
          }
        }
        const val = lastKnown
          ? scoreLevel === 'level2'
            ? lastKnown.score
            : lastKnown.defensiveScore
          : null
        return {
          date: d,
          dateLabel: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
          price: lastKnown?.price ?? null,
          value: val,
          event: hit?.event ?? null,
        }
      })

      return {
        slug: item.report.slug,
        ticker: item.report.ticker || item.report.title,
        color: item.color,
        points,
      }
    })

    const allVals: number[] = []
    for (const l of lines) {
      for (const p of l.points) {
        if (p.value != null) allVals.push(p.value)
      }
    }
    if (allVals.length === 0) return null

    const rawMin = Math.min(...allVals, 100)
    const rawMax = Math.max(...allVals, 210)
    const minY = Math.max(0, Math.floor((rawMin - 15) / 10) * 10)
    const maxY = Math.ceil((rawMax + 15) / 10) * 10

    return {
      dates: sortedDates,
      lines,
      minY,
      maxY,
    }
  }, [activeComputed, rangeSessions, scoreLevel])

  // Các preset so sánh nhanh (tập trung các tiêu chí V1 3 động cơ)
  const applyPreset = (preset: 'top5' | 'v1top5' | 'defensive5' | 'ydiv5' | 'gainers1m') => {
    if (preset === 'top5') {
      onSetSlugs(primaryScored.slice(0, 5).map((r) => r.slug))
    } else if (preset === 'v1top5') {
      const v1Only = primaryScored.filter((r) => {
        const mv = r.modelVersion ?? r.currentBreakdown?.modelVersion ?? r.scoringParams?.modelVersion
        return !mv || mv === 'v1'
      })
      onSetSlugs(v1Only.slice(0, 5).map((r) => r.slug))
    } else if (preset === 'defensive5') {
      const sorted = [...primaryScored].sort(
        (a, b) =>
          (b.currentBreakdown?.defensiveScore ?? 0) - (a.currentBreakdown?.defensiveScore ?? 0)
      )
      onSetSlugs(sorted.slice(0, 5).map((r) => r.slug))
    } else if (preset === 'ydiv5') {
      const sorted = [...primaryScored].sort(
        (a, b) => (b.currentBreakdown?.yDivPct ?? 0) - (a.currentBreakdown?.yDivPct ?? 0)
      )
      onSetSlugs(sorted.slice(0, 5).map((r) => r.slug))
    } else if (preset === 'gainers1m') {
      const sorted = [...primaryScored].sort(
        (a, b) => (b.scoreDelta1M ?? -999) - (a.scoreDelta1M ?? -999)
      )
      onSetSlugs(sorted.slice(0, 5).map((r) => r.slug))
    }
  }

  // Kích thước SVG biểu đồ responsive (dùng viewBox)
  const W = 960
  const H = 320
  const PAD = { top: 20, right: 64, bottom: 32, left: 48 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const xOf = (idx: number, total: number) =>
    PAD.left + (total > 1 ? (idx / (total - 1)) * plotW : plotW / 2)
  const yOf = (val: number, minY: number, maxY: number) =>
    PAD.top + plotH - ((val - minY) / (maxY - minY || 1)) * plotH

  const hasCustomG = Object.keys(customGScores).length > 0

  return (
    <div className="space-y-6">
      {/* ═══ BỘ CHỌN MÃ SO SÁNH & PRESETS ═══ */}
      <div className="rounded-2xl border border-white/10 bg-[#1a1f2c] p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <TrendingUp className="size-5 text-emerald-400" />
              <span>Biểu Đồ Biến Động Điểm Theo Ngày &amp; Ma Trận So Sánh Ngang Hàng</span>
            </h2>
            <p className="text-xs text-[#9EACB9] mt-0.5">
              Chọn tối đa 6 cổ phiếu để so sánh trực tiếp đường đi của Điểm định giá theo từng phiên giao dịch. Giá giảm → Điểm tăng (cơ hội tích lũy lớn hơn).
            </p>
          </div>

          {/* Preset nhanh */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('v1top5')}
              className="rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 transition-colors cursor-pointer"
            >
              📘 Top 5 Chuẩn V1
            </button>
            <button
              type="button"
              onClick={() => applyPreset('top5')}
              className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition-colors cursor-pointer"
            >
              ⭐ Top 5 Tổng
            </button>
            <button
              type="button"
              onClick={() => applyPreset('defensive5')}
              className="rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-300 transition-colors cursor-pointer"
            >
              🛡️ Top 5 Phòng Thủ
            </button>
            <button
              type="button"
              onClick={() => applyPreset('ydiv5')}
              className="rounded-lg bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300 transition-colors cursor-pointer"
            >
              💵 Top 5 Cổ Tức Y_div
            </button>
            <button
              type="button"
              onClick={() => applyPreset('gainers1m')}
              className="rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 transition-colors cursor-pointer"
            >
              📈 Tăng Mạnh 1T
            </button>
          </div>
        </div>

        {/* Thanh tìm mã nhanh + lọc V1 cho dải chip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[#9EACB9] font-semibold">
              Chọn mã ({activeReports.length}/6):
            </span>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-[#64748B]" />
              <input
                type="text"
                value={chipSearch}
                onChange={(e) => setChipSearch(e.target.value)}
                placeholder="Tìm mã so sánh..."
                className="w-40 rounded-lg border border-white/10 bg-[#121620] pl-8 pr-2.5 py-1 text-xs text-white placeholder-[#64748B] focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyV1Chips((v) => !v)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                onlyV1Chips
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'bg-white/5 border-white/10 text-[#9EACB9] hover:text-white'
              )}
            >
              Chỉ hiện V1
            </button>
          </div>

          {!chipSearch.trim() && filteredChipList.length > 24 && (
            <button
              type="button"
              onClick={() => setExpandAllChips((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
            >
              {expandAllChips ? (
                <>
                  <ChevronUp className="size-3.5" />
                  <span>Thu gọn danh sách</span>
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" />
                  <span>Xem đủ {filteredChipList.length} mã</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Chip chọn mã (hiển thị gọn top 24 + các mã đang chọn, hoặc mở rộng/tìm kiếm toàn bộ) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(() => {
            const visibleChips =
              expandAllChips || chipSearch.trim()
                ? filteredChipList
                : Array.from(
                    new Map(
                      [...activeReports, ...filteredChipList.slice(0, 24)].map((r) => [r.slug, r])
                    ).values()
                  )
            if (visibleChips.length === 0) {
              return (
                <span className="text-xs text-[#64748B]">
                  Không tìm thấy mã phù hợp với &ldquo;{chipSearch}&rdquo;.
                </span>
              )
            }
            return visibleChips.map((r) => {
              const activeIdx = activeReports.findIndex((a) => a.slug === r.slug)
              const isSelected = activeIdx !== -1
              const color = isSelected ? LINE_COLORS[activeIdx % LINE_COLORS.length] : undefined
              return (
                <button
                  key={r.slug}
                  type="button"
                  onClick={() => {
                    if (selectedSlugs.length === 0) {
                      const currentDefaults = activeReports.map((a) => a.slug)
                      if (currentDefaults.includes(r.slug)) {
                        if (currentDefaults.length > 1) {
                          onSetSlugs(currentDefaults.filter((s) => s !== r.slug))
                        }
                      } else {
                        onSetSlugs([...currentDefaults.slice(0, 5), r.slug])
                      }
                    } else {
                      onToggleSlug(r.slug)
                    }
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-mono font-bold transition-all cursor-pointer border',
                    isSelected
                      ? 'bg-white/10 text-white border-white/25 shadow-xs'
                      : 'bg-white/[0.03] text-[#9EACB9] border-white/5 hover:bg-white/10 hover:text-white'
                  )}
                >
                  {isSelected && (
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                  )}
                  <span>{r.ticker}</span>
                  <span className="text-[10px] font-normal opacity-75">
                    {(r.currentScore ?? r.score)?.toFixed(0)}
                  </span>
                </button>
              )
            })
          })()}
        </div>
      </div>

      {/* ═══ BIỂU ĐỒ ĐƯỜNG ĐIỂM THEO NGÀY (MULTI-STOCK SVG) ═══ */}
      <div className="rounded-2xl border border-white/10 bg-[#181c27] p-4 sm:p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/10 bg-[#121620] p-0.5">
              <button
                type="button"
                onClick={() => setScoreLevel('level2')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                  scoreLevel === 'level2'
                    ? 'bg-emerald-600 text-white'
                    : 'text-[#9EACB9] hover:text-white'
                )}
              >
                Điểm Chuẩn Hóa (Cấp 2)
              </button>
              <button
                type="button"
                onClick={() => setScoreLevel('level1')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                  scoreLevel === 'level1'
                    ? 'bg-cyan-600 text-white'
                    : 'text-[#9EACB9] hover:text-white'
                )}
              >
                Điểm Phòng Thủ (Cấp 1)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/10 bg-[#121620] p-0.5">
              {([15, 30, 60] as RangeSessions[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setRangeSessions(n)
                    setHoverIdx(null)
                  }}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-mono font-semibold transition-colors cursor-pointer',
                    rangeSessions === n
                      ? 'bg-white/15 text-white'
                      : 'text-[#9EACB9] hover:text-white'
                  )}
                >
                  {n} phiên
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowGSimulator((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                showGSimulator || hasCustomG
                  ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                  : 'bg-white/5 border-white/10 text-[#9EACB9] hover:text-white'
              )}
            >
              <Sliders className="size-3.5" />
              <span>Tùy chỉnh G-Score</span>
            </button>
          </div>
        </div>

        {/* Thanh trượt tùy chỉnh G-Score cá nhân (nếu mở) */}
        {showGSimulator && (
          <div className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-300">
                Giả lập Hệ số Quản trị G-Score theo nhận định cá nhân (0.00 – 1.20 · hỗ trợ V3.0)
              </span>
              {hasCustomG && (
                <button
                  type="button"
                  onClick={() => setCustomGScores({})}
                  className="inline-flex items-center gap-1 text-[11px] text-purple-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="size-3" />
                  <span>Khôi phục mặc định báo cáo</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeComputed.map(({ report, color, gScoreUsed }) => {
                const origG = report.scoringParams?.gScore ?? 1.0
                const isV3 = report.scoringParams?.modelVersion === 'v3'
                return (
                  <div
                    key={report.slug}
                    className="flex flex-col gap-1.5 rounded-lg bg-[#141824] px-3 py-2 border border-white/5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="font-mono text-xs font-bold text-white w-10">{report.ticker}</span>
                      <input
                        type="range"
                        min={isV3 ? 0 : 0.5}
                        max={isV3 ? 1.0 : 1.2}
                        step={0.01}
                        value={gScoreUsed}
                        onChange={(e) =>
                          setCustomGScores((prev) => ({
                            ...prev,
                            [report.slug]: parseFloat(e.target.value),
                          }))
                        }
                        className="flex-1 accent-purple-500 cursor-pointer"
                      />
                      <span className="font-mono text-xs font-bold text-purple-300 w-10 text-right">
                        {gScoreUsed.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-[#64748B] font-mono">({origG})</span>
                    </div>
                    {isV3 && (
                      <div className="flex items-center justify-end gap-1">
                        {[0, 0.7, 0.85, 1.0].map((tier) => (
                          <button
                            key={tier}
                            type="button"
                            onClick={() =>
                              setCustomGScores((prev) => ({
                                ...prev,
                                [report.slug]: tier,
                              }))
                            }
                            className={cn(
                              'rounded px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer transition-colors',
                              Math.abs(gScoreUsed - tier) < 0.005
                                ? 'bg-purple-500/30 border-purple-400 text-white font-bold'
                                : 'bg-white/5 border-white/10 text-[#9EACB9] hover:text-white'
                            )}
                          >
                            {tier.toFixed(2)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Chú giải Legend động (cập nhật giá trị theo ngày đang hover) */}
        {chartModel && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {chartModel.lines.map((line) => {
                const idx = hoverIdx ?? line.points.length - 1
                const pt = line.points[idx]
                return (
                  <div
                    key={line.slug}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] border border-white/5 px-2.5 py-1"
                  >
                    <span
                      className="size-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: line.color }}
                    />
                    <span className="font-mono font-bold text-white">{line.ticker}</span>
                    <span className="font-mono font-bold" style={{ color: line.color }}>
                      {pt?.value != null ? `${pt.value.toFixed(1)}đ` : '—'}
                    </span>
                    {pt?.price != null && (
                      <span className="text-[10px] font-mono text-[#9EACB9]">
                        ({pt.price.toFixed(1)}k)
                      </span>
                    )}
                    {pt?.event && (
                      <span
                        className="rounded bg-purple-500/25 border border-purple-400/40 px-1.5 py-0.2 text-[10px] font-semibold text-purple-200"
                        title={`${pt.event.date}: ${pt.event.title}`}
                      >
                        ⚡ {pt.event.fundamentalDelta > 0 ? '+' : ''}
                        {pt.event.fundamentalDelta.toFixed(1)}đ · {pt.event.title}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="text-[11px] font-mono text-[#9EACB9]">
              Ngày:{' '}
              <b className="text-white">
                {(() => {
                  const d = chartModel.dates[hoverIdx ?? chartModel.dates.length - 1]
                  return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—'
                })()}
              </b>
            </div>
          </div>
        )}

        {/* SVG Chart */}
        {chartModel ? (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto min-w-[620px] select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Horizontal Grid + Y Axis Labels */}
              {(() => {
                const ticks: number[] = []
                const step = chartModel.maxY - chartModel.minY > 180 ? 50 : 25
                const start = Math.ceil(chartModel.minY / step) * step
                for (let v = start; v <= chartModel.maxY; v += step) ticks.push(v)
                return ticks.map((v) => {
                  const y = yOf(v, chartModel.minY, chartModel.maxY)
                  const is200 = v === 200
                  const is150 = v === 150
                  const is100 = v === 100
                  return (
                    <g key={v}>
                      <line
                        x1={PAD.left}
                        x2={W - PAD.right}
                        y1={y}
                        y2={y}
                        stroke={
                          is200
                            ? 'rgba(16,185,129,0.45)'
                            : is150
                              ? 'rgba(59,130,246,0.35)'
                              : is100
                                ? 'rgba(245,158,11,0.4)'
                                : 'rgba(255,255,255,0.06)'
                        }
                        strokeDasharray={is200 || is150 || is100 ? '5,4' : undefined}
                        strokeWidth={is200 || is100 ? 1.2 : 1}
                      />
                      <text
                        x={PAD.left - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fill={
                          is200
                            ? '#34d399'
                            : is150
                              ? '#60a5fa'
                              : is100
                                ? '#fbbf24'
                                : '#64748B'
                        }
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight={is200 || is100 ? 'bold' : 'normal'}
                      >
                        {v}
                      </text>
                      {is200 && (
                        <text
                          x={W - PAD.right + 6}
                          y={y + 3.5}
                          fill="#34d399"
                          fontSize="9.5"
                          fontWeight="bold"
                        >
                          Siêu HD
                        </text>
                      )}
                      {is150 && (
                        <text x={W - PAD.right + 6} y={y + 3.5} fill="#60a5fa" fontSize="9.5">
                          Khả quan
                        </text>
                      )}
                      {is100 && (
                        <text x={W - PAD.right + 6} y={y + 3.5} fill="#fbbf24" fontSize="9.5">
                          Tiết kiệm
                        </text>
                      )}
                    </g>
                  )
                })
              })()}

              {/* X Axis Date Labels */}
              {chartModel.dates.map((d, idx) => {
                const total = chartModel.dates.length
                const interval = Math.max(1, Math.floor(total / 7))
                if (idx !== 0 && idx !== total - 1 && idx % interval !== 0) return null
                const x = xOf(idx, total)
                return (
                  <text
                    key={d}
                    x={x}
                    y={H - 8}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {`${d.slice(8, 10)}/${d.slice(5, 7)}`}
                  </text>
                )
              })}

              {/* Data Lines */}
              {chartModel.lines.map((line) => {
                const segs: string[] = []
                let started = false
                line.points.forEach((pt, idx) => {
                  if (pt.value == null) {
                    started = false
                    return
                  }
                  const x = xOf(idx, chartModel.dates.length)
                  const y = yOf(pt.value, chartModel.minY, chartModel.maxY)
                  segs.push(`${started ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
                  started = true
                })

                const activePtIdx = hoverIdx ?? line.points.length - 1
                const activePt = line.points[activePtIdx]

                return (
                  <g key={line.slug}>
                    <path
                      d={segs.join(' ')}
                      fill="none"
                      stroke={line.color}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Chấm đánh dấu các ngày có sự kiện cập nhật điểm nội tại (Step-change markers) */}
                    {line.points.map((pt, pIdx) => {
                      if (!pt.event || pt.value == null) return null
                      const ex = xOf(pIdx, chartModel.dates.length)
                      const ey = yOf(pt.value, chartModel.minY, chartModel.maxY)
                      return (
                        <g key={`ev-${line.slug}-${pt.date}`}>
                          <circle
                            cx={ex}
                            cy={ey}
                            r="6.5"
                            fill="rgba(168, 85, 247, 0.25)"
                            stroke="#c084fc"
                            strokeWidth="1.4"
                          />
                          <circle cx={ex} cy={ey} r="3" fill="#e9d5ff" />
                          <title>
                            {`${line.ticker} (${pt.event.date}): ${pt.event.title} (${pt.event.fundamentalDelta > 0 ? '+' : ''}${pt.event.fundamentalDelta.toFixed(1)}đ)`}
                          </title>
                        </g>
                      )
                    })}
                    {activePt?.value != null && (
                      <circle
                        cx={xOf(activePtIdx, chartModel.dates.length)}
                        cy={yOf(activePt.value, chartModel.minY, chartModel.maxY)}
                        r="4"
                        fill={line.color}
                        stroke="#11141c"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                )
              })}

              {/* Hover Crosshair */}
              {hoverIdx != null && (
                <line
                  x1={xOf(hoverIdx, chartModel.dates.length)}
                  x2={xOf(hoverIdx, chartModel.dates.length)}
                  y1={PAD.top}
                  y2={H - PAD.bottom}
                  stroke="rgba(255,255,255,0.22)"
                  strokeDasharray="3,3"
                  strokeWidth="1"
                />
              )}

              {/* Invisible interactive vertical slices for smooth hover */}
              {chartModel.dates.map((d, idx) => {
                const sliceW = plotW / Math.max(1, chartModel.dates.length - 1)
                const cx = xOf(idx, chartModel.dates.length)
                return (
                  <rect
                    key={`hit-${d}`}
                    x={Math.max(PAD.left, cx - sliceW / 2)}
                    y={PAD.top}
                    width={sliceW}
                    height={plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoverIdx(idx)}
                  />
                )
              })}
            </svg>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-[#9EACB9]">
            Chưa có đủ dữ liệu lịch sử phiên cho các mã đang chọn.
          </div>
        )}
      </div>

      {/* ═══ MA TRẬN SO SÁNH NGANG HÀNG (PHẦN 4 QUY TRÌNH) ═══ */}
      <div className="rounded-2xl border border-white/10 bg-[#1a1f2c] overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-white">
              Ma Trận So Sánh Ngang Hàng — Phân Bổ Vốn Theo Giá Hôm Nay
            </h3>
            <p className="text-[11px] text-[#9EACB9]">
              Đối chiếu trực diện 3 động cơ lãi kép, biên an toàn SOTP, ngưỡng giá mua ≥200đ và mô phỏng 100 triệu đồng sau 5 năm.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#141822] border-b border-white/10">
                <th className="px-4 py-3 text-left text-[11px] font-semibold text-[#9EACB9] uppercase w-52 sticky left-0 bg-[#141822] z-10">
                  Tiêu Chí Đối Chiếu
                </th>
                {activeComputed.map(({ report, color }) => (
                  <th
                    key={report.slug}
                    className="px-4 py-3 text-center min-w-[140px] border-l border-white/5"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-mono text-sm font-black text-white">
                        {report.ticker}
                      </span>
                      {report.reportPeriod && (
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-[#9EACB9] font-normal">
                          {report.reportPeriod}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReport(report.slug)}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:underline font-medium cursor-pointer"
                    >
                      <BookOpen className="size-2.5" />
                      <span>Đọc báo cáo</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {/* Điểm Chuẩn Hóa Hôm Nay (Cấp 2) */}
              <tr className="bg-emerald-500/[0.04]">
                <td className="px-4 py-3 font-bold text-white sticky left-0 bg-[#182227] z-10">
                  ⭐ Điểm Hôm Nay (Cấp 2)
                </td>
                {activeComputed.map(({ report, breakdown }) => {
                  const sc = breakdown?.score ?? report.currentScore ?? report.score
                  const best = Math.max(
                    ...activeComputed.map(
                      (x) => x.breakdown?.score ?? x.report.currentScore ?? x.report.score ?? 0
                    )
                  )
                  const isBest = sc != null && sc === best
                  return (
                    <td
                      key={report.slug}
                      className="px-4 py-3 text-center border-l border-white/5 font-mono"
                    >
                      <div
                        className={cn(
                          'text-base font-black',
                          sc != null && sc >= 200
                            ? 'text-emerald-400'
                            : sc != null && sc >= 150
                              ? 'text-blue-400'
                              : sc != null && sc >= 100
                                ? 'text-amber-400'
                                : 'text-rose-400'
                        )}
                      >
                        {sc != null ? `${sc.toFixed(1)}đ` : '—'}
                        {isBest && (
                          <span className="ml-1 text-[10px] rounded bg-emerald-500/20 px-1 py-0.5 text-emerald-300">
                            #1
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#9EACB9]">
                        {breakdown ? `CAGR ${breakdown.cagrPct.toFixed(1)}%/năm` : ''}
                      </div>
                    </td>
                  )
                })}
              </tr>

              {/* Biến động điểm 1 ngày / 1 tháng / từ lúc NC */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Đổi điểm: 1P / 1T / Từ NC
                </td>
                {activeComputed.map(({ report }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono text-[11px]"
                  >
                    <span
                      className={cn(
                        'font-bold',
                        (report.dailyScoreDelta ?? 0) > 0
                          ? 'text-emerald-400'
                          : (report.dailyScoreDelta ?? 0) < 0
                            ? 'text-amber-400'
                            : 'text-[#64748B]'
                      )}
                    >
                      {report.dailyScoreDelta != null
                        ? `${report.dailyScoreDelta > 0 ? '+' : ''}${report.dailyScoreDelta.toFixed(1)}`
                        : '0.0'}
                    </span>
                    <span className="text-[#475569] mx-1">/</span>
                    <span
                      className={cn(
                        (report.scoreDelta1M ?? 0) > 0
                          ? 'text-emerald-300'
                          : (report.scoreDelta1M ?? 0) < 0
                            ? 'text-amber-300'
                            : 'text-[#64748B]'
                      )}
                    >
                      {report.scoreDelta1M != null
                        ? `${report.scoreDelta1M > 0 ? '+' : ''}${report.scoreDelta1M.toFixed(1)}`
                        : '—'}
                    </span>
                    <span className="text-[#475569] mx-1">/</span>
                    <span
                      className={cn(
                        (report.scoreDelta ?? 0) > 0
                          ? 'text-emerald-400'
                          : (report.scoreDelta ?? 0) < 0
                            ? 'text-amber-400'
                            : 'text-[#64748B]'
                      )}
                    >
                      {report.scoreDelta != null
                        ? `${report.scoreDelta > 0 ? '+' : ''}${report.scoreDelta.toFixed(1)}`
                        : '—'}
                    </span>
                  </td>
                ))}
              </tr>

              {/* Điểm Phòng Thủ (Cấp 1) */}
              <tr>
                <td className="px-4 py-2.5 font-semibold text-cyan-300 sticky left-0 bg-[#1a1f2c] z-10">
                  🛡️ Điểm Phòng Thủ (Cấp 1)
                </td>
                {activeComputed.map(({ report, breakdown }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono font-bold text-cyan-300"
                  >
                    {breakdown ? `${breakdown.defensiveScore.toFixed(1)}đ` : '—'}
                  </td>
                ))}
              </tr>

              {/* Thị giá hôm nay */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Thị giá hôm nay (% 1 phiên)
                </td>
                {activeComputed.map(({ report }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono"
                  >
                    <span className="font-bold text-white">
                      {report.currentPrice ? `${report.currentPrice.toFixed(2)}k` : '—'}
                    </span>
                    {report.priceChangePct1D != null && (
                      <span
                        className={cn(
                          'ml-1.5 text-[10px] font-bold',
                          report.priceChangePct1D > 0
                            ? 'text-emerald-400'
                            : report.priceChangePct1D < 0
                              ? 'text-rose-400'
                              : 'text-[#64748B]'
                        )}
                      >
                        {report.priceChangePct1D > 0 ? '+' : ''}
                        {report.priceChangePct1D.toFixed(2)}%
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Giá lúc NC */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Giá lúc NC (Điểm gốc)
                </td>
                {activeComputed.map(({ report }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono text-[#9EACB9]"
                  >
                    {report.price ? `${report.price.toFixed(1)}k` : '—'}{' '}
                    {report.score != null && (
                      <span className="text-[10px] text-[#64748B]">({report.score.toFixed(1)}đ)</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Động cơ 1: Cổ tức tiền mặt */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Động cơ 1 · Cổ tức Y_div
                </td>
                {activeComputed.map(({ report, breakdown }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono text-emerald-300 font-semibold"
                  >
                    {breakdown ? `${breakdown.yDivPct.toFixed(2)}%` : '—'}
                  </td>
                ))}
              </tr>

              {/* Động cơ 2: Tái đầu tư */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Động cơ 2 · Y_ret × K_ROIC
                </td>
                {activeComputed.map(({ report, breakdown }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono text-sky-300 font-semibold"
                  >
                    {breakdown ? `${breakdown.reinvestPct.toFixed(2)}%` : '—'}
                    {report.scoringParams && (
                      <span className="block text-[9.5px] text-[#64748B]">
                        K={report.scoringParams.kRoic} · P/E={breakdown?.ownerPe ?? '—'}x
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Động cơ 3: SOTP / Mục tiêu 5N (FV5) */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Động cơ 3 · SOTP / FV5 (Upside)
                </td>
                {activeComputed.map(({ report, breakdown }) => {
                  const isExitModel =
                    breakdown?.modelVersion === 'v3' ||
                    breakdown?.modelVersion === 'v2.5' ||
                    breakdown?.modelVersion === 'v2'
                  const refVal = breakdown?.fv5PerShare ?? report.scoringParams?.sotpPerShare ?? null
                  return (
                    <td
                      key={report.slug}
                      className="px-4 py-2.5 text-center border-l border-white/5 font-mono text-amber-300 font-semibold"
                    >
                      {breakdown ? `+${breakdown.rSotpPct.toFixed(2)}%` : '—'}
                      {refVal != null && breakdown?.sotpUpsidePct != null && (
                        <span className="block text-[9.5px] text-[#9EACB9]">
                          {isExitModel ? 'FV5' : 'SOTP'} {refVal.toFixed(1)}k (
                          {breakdown.sotpUpsidePct > 0 ? '+' : ''}
                          {breakdown.sotpUpsidePct.toFixed(0)}%)
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>

              {/* Hệ số G-Score */}
              <tr>
                <td className="px-4 py-2.5 text-[#9EACB9] sticky left-0 bg-[#1a1f2c] z-10">
                  Hệ số Quản trị (G-Score)
                </td>
                {activeComputed.map(({ report, gScoreUsed }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-2.5 text-center border-l border-white/5 font-mono text-purple-300 font-bold"
                  >
                    ×{gScoreUsed.toFixed(2)}
                  </td>
                ))}
              </tr>

              {/* Giá mua mục tiêu ≥200đ */}
              <tr className="bg-purple-500/[0.04]">
                <td className="px-4 py-2.5 font-semibold text-purple-300 sticky left-0 bg-[#1d1c2e] z-10">
                  🎯 Giá Mua Siêu HD (≥200đ)
                </td>
                {activeComputed.map(({ report, breakdown }) => {
                  const buy200 = breakdown?.buyPrice200
                  const px = report.currentPrice
                  const marginPct =
                    buy200 && px && px > 0 ? Math.round(((buy200 - px) / buy200) * 1000) / 10 : null
                  return (
                    <td
                      key={report.slug}
                      className="px-4 py-2.5 text-center border-l border-white/5 font-mono"
                    >
                      <div className="font-bold text-white">
                        {buy200 ? `≤ ${buy200.toFixed(1)}k` : '—'}
                      </div>
                      {marginPct != null && (
                        <div
                          className={cn(
                            'text-[10px] font-semibold',
                            marginPct >= 0 ? 'text-emerald-400' : 'text-amber-400'
                          )}
                        >
                          {marginPct >= 0
                            ? `Rẻ hơn ${marginPct.toFixed(1)}%`
                            : `Cao hơn ${Math.abs(marginPct).toFixed(1)}%`}
                        </div>
                      )}
                    </td>
                  )
                })}
              </tr>

              {/* Mô phỏng 100 triệu sau 5 năm */}
              <tr className="bg-white/[0.02]">
                <td className="px-4 py-3 font-semibold text-white sticky left-0 bg-[#1c212e] z-10">
                  💰 100 triệu → 5 năm
                  <span className="block text-[10px] font-normal text-[#64748B]">
                    (Tiết kiệm 10%: 161.1 tr)
                  </span>
                </td>
                {activeComputed.map(({ report, breakdown }) => (
                  <td
                    key={report.slug}
                    className="px-4 py-3 text-center border-l border-white/5 font-mono"
                  >
                    <div className="text-sm font-black text-emerald-400">
                      {breakdown ? `${breakdown.compound100m5Y.toFixed(1)} tr` : '—'}
                    </div>
                    {breakdown && (
                      <div className="text-[10px] text-[#9EACB9]">
                        Gấp {(breakdown.compound100m5Y / 161.1).toFixed(2)}x tiết kiệm
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
