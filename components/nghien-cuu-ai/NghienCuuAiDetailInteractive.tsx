'use client'

import { useState, useMemo } from 'react'
import { Sliders, LineChart, RotateCcw, List } from 'lucide-react'
import {
  computeThreeEngineScore,
  type ScoringModelParams,
  type DailyScorePoint,
} from '@/lib/nghien-cuu-ai-scoring'
import { cn } from '@/lib/utils'

export interface DetailTocItem {
  id: string
  level: 2 | 3
  text: string
}

interface NghienCuuAiDetailInteractiveProps {
  ticker: string | null
  currentPrice: number | null
  basePrice: number | null
  scoringParams: ScoringModelParams | null
  recentScoreHistory?: DailyScorePoint[]
}

export function NghienCuuAiDetailInteractive({
  ticker,
  currentPrice,
  basePrice,
  scoringParams,
  recentScoreHistory = [],
}: NghienCuuAiDetailInteractiveProps) {
  const defaultPx = currentPrice ?? basePrice ?? scoringParams?.basePrice ?? 10
  const [simPrice, setSimPrice] = useState<number>(defaultPx)
  const [simGScore, setSimGScore] = useState<number>(scoringParams?.gScore ?? 1.0)
  const [showSimulator, setShowSimulator] = useState(false)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const isV3 = scoringParams?.modelVersion === 'v3'
  const isExitModel =
    isV3 || scoringParams?.modelVersion === 'v2.5' || scoringParams?.modelVersion === 'v2'

  const simBreakdown = useMemo(() => {
    if (!scoringParams || simPrice <= 0) return null
    return computeThreeEngineScore(scoringParams, simPrice, {
      overrideGScore: simGScore,
    })
  }, [scoringParams, simPrice, simGScore])

  const isModified =
    scoringParams != null &&
    (Math.abs(simPrice - defaultPx) > 0.01 ||
      Math.abs(simGScore - (scoringParams.gScore ?? 1.0)) > 0.005)

  // Chuẩn bị biểu đồ SVG 60 phiên gần nhất
  const chart = useMemo(() => {
    const pts = (recentScoreHistory || []).slice(-60)
    if (pts.length < 2) return null

    const scores = pts.map((p) => p.score)
    const defs = pts.map((p) => p.defensiveScore)
    const rawMin = Math.min(...scores, ...defs, 100)
    const rawMax = Math.max(...scores, 200)
    const minY = Math.max(0, Math.floor((rawMin - 12) / 10) * 10)
    const maxY = Math.ceil((rawMax + 12) / 10) * 10
    const span = maxY - minY || 1

    const W = 820
    const H = 220
    const PAD = { top: 16, right: 56, bottom: 26, left: 42 }
    const plotW = W - PAD.left - PAD.right
    const plotH = H - PAD.top - PAD.bottom

    const xOf = (i: number) => PAD.left + (i / (pts.length - 1)) * plotW
    const yOf = (v: number) => PAD.top + plotH - ((v - minY) / span) * plotH

    const mainPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.score).toFixed(1)}`)
      .join(' ')
    const defPath = pts
      .map(
        (p, i) =>
          `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.defensiveScore).toFixed(1)}`
      )
      .join(' ')
    const areaPath = `${mainPath} L${xOf(pts.length - 1).toFixed(1)},${(PAD.top + plotH).toFixed(1)} L${xOf(0).toFixed(1)},${(PAD.top + plotH).toFixed(1)} Z`

    return { pts, minY, maxY, W, H, PAD, plotW, plotH, xOf, yOf, mainPath, defPath, areaPath }
  }, [recentScoreHistory])

  if (!scoringParams && !chart) return null

  const activeIdx = chart ? (hoverIdx ?? chart.pts.length - 1) : 0
  const activePt = chart ? chart.pts[activeIdx] : null
  const targetRefVal = simBreakdown?.fv5PerShare ?? scoringParams?.sotpPerShare ?? defaultPx

  return (
    <div className="space-y-4">
      {/* ── 1. THANH GIẢ LẬP WHAT-IF (THỊ GIÁ & G-SCORE — CHUẨN V1 3 ĐỘNG CƠ) ── */}
      {scoringParams && simBreakdown && (
        <section className="rounded-2xl border border-emerald-500/25 bg-[#141925] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowSimulator((v) => !v)}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              <Sliders className="size-4" />
              <span>
                Giả lập Kịch bản (What-If) — Tự kéo Thị giá &amp; G-Score
                {!isExitModel ? ' (3 Động cơ V1)' : ''}
              </span>
              <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] text-emerald-200">
                {showSimulator ? 'Thu gọn' : 'Mở thanh kéo'}
              </span>
            </button>

            {isModified && (
              <button
                type="button"
                onClick={() => {
                  setSimPrice(defaultPx)
                  setSimGScore(scoringParams.gScore ?? 1.0)
                }}
                className="inline-flex items-center gap-1 text-[11px] text-[#9EACB9] hover:text-white cursor-pointer"
              >
                <RotateCcw className="size-3" />
                <span>Về giá hôm nay ({defaultPx.toFixed(2)}k)</span>
              </button>
            )}
          </div>

          {showSimulator && (
            <div className="space-y-4 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9EACB9]">Thị giá giả lập (k₫/cp):</span>
                    <span className="font-mono font-black text-emerald-400">
                      {simPrice.toFixed(2)}k
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(1, Math.round(defaultPx * 0.5 * 10) / 10)}
                    max={Math.round(Math.max(defaultPx * 1.8, targetRefVal * 1.15) * 10) / 10}
                    step={0.1}
                    value={simPrice}
                    onChange={(e) => setSimPrice(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#64748B]">
                    <span>Giá mua ≥200đ: {simBreakdown.buyPrice200 ? `≤ ${simBreakdown.buyPrice200.toFixed(1)}k` : '—'}</span>
                    <span>Giá mua ≥150đ: {simBreakdown.buyPrice150 ? `≤ ${simBreakdown.buyPrice150.toFixed(1)}k` : '—'}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9EACB9]">Hệ số Quản trị G-Score:</span>
                    <span className="font-mono font-black text-purple-300">
                      ×{simGScore.toFixed(2)}{' '}
                      <span className="text-[10px] font-normal text-[#64748B]">
                        (gốc: {scoringParams.gScore})
                      </span>
                    </span>
                  </div>
                  <input
                    type="range"
                    min={isV3 ? 0 : 0.5}
                    max={isV3 ? 1.0 : 1.2}
                    step={0.01}
                    value={simGScore}
                    onChange={(e) => setSimGScore(parseFloat(e.target.value))}
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                  <div className="flex items-center justify-end gap-1">
                    {(isV3 ? [0, 0.7, 0.85, 1.0] : [0.7, 0.85, 1.0, 1.15]).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setSimGScore(tier)}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer transition-colors',
                          Math.abs(simGScore - tier) < 0.005
                            ? 'bg-purple-500/30 border-purple-400 text-white font-bold'
                            : 'bg-white/5 border-white/10 text-[#9EACB9] hover:text-white'
                        )}
                      >
                        {tier.toFixed(2)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5">
                  <div className="text-[10px] text-emerald-300">Điểm Cấp 2</div>
                  <div className="font-mono text-lg font-black text-emerald-400">
                    {simBreakdown.score.toFixed(1)}đ
                  </div>
                  <div className="text-[9.5px] text-[#9EACB9]">{simBreakdown.classification}</div>
                </div>
                <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/25 p-2.5">
                  <div className="text-[10px] text-cyan-300">Phòng Thủ C1</div>
                  <div className="font-mono text-lg font-black text-cyan-300">
                    {simBreakdown.defensiveScore.toFixed(1)}đ
                  </div>
                  <div className="text-[9.5px] text-[#9EACB9]">0đ SOTP</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-2.5">
                  <div className="text-[10px] text-[#9EACB9]">Cổ tức Y_div</div>
                  <div className="font-mono text-base font-bold text-white">
                    {simBreakdown.yDivPct.toFixed(2)}%
                  </div>
                  <div className="text-[9.5px] text-[#64748B]">
                    {(scoringParams.dividendPerShare ?? 0).toFixed(2)}k/cp
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-2.5">
                  <div className="text-[10px] text-[#9EACB9]">Tái ĐT (×K)</div>
                  <div className="font-mono text-base font-bold text-sky-300">
                    {simBreakdown.reinvestPct.toFixed(2)}%
                  </div>
                  <div className="text-[9.5px] text-[#64748B]">
                    K={scoringParams.kRoic} · P/E {simBreakdown.ownerPe ?? '—'}x
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-2.5">
                  <div className="text-[10px] text-[#9EACB9]">
                    {isExitModel ? 'Mục tiêu 5N' : 'Thưởng SOTP'}
                  </div>
                  <div className="font-mono text-base font-bold text-amber-300">
                    +{simBreakdown.rSotpPct.toFixed(2)}%
                  </div>
                  <div className="text-[9.5px] text-[#64748B]">
                    {targetRefVal.toFixed(1)}k (
                    {simBreakdown.sotpUpsidePct != null
                      ? `${simBreakdown.sotpUpsidePct > 0 ? '+' : ''}${simBreakdown.sotpUpsidePct}%`
                      : '—'}
                    )
                  </div>
                </div>
                <div className="rounded-xl bg-purple-500/10 border border-purple-500/25 p-2.5">
                  <div className="text-[10px] text-purple-300">100tr → 5 năm</div>
                  <div className="font-mono text-base font-bold text-purple-200">
                    {simBreakdown.compound100m5Y.toFixed(0)}tr
                  </div>
                  <div className="text-[9.5px] text-[#9EACB9]">
                    1N: {simBreakdown.compound100m1Y.toFixed(0)}tr · 3N:{' '}
                    {simBreakdown.compound100m3Y.toFixed(0)}tr
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── 2. BIỂU ĐỒ BIẾN ĐỘNG ĐIỂM & GIÁ 60 PHIÊN GẦN NHẤT ── */}
      {chart && activePt && (
        <section className="rounded-2xl border border-white/10 bg-[#171b26] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <LineChart className="size-4 text-emerald-400" />
              <span>Diễn biến Điểm định giá {ticker || ''} ({chart.pts.length} phiên gần nhất)</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
              <span className="text-[#9EACB9]">
                Ngày: <b className="text-white">{activePt.dateLabel}</b>
              </span>
              <span className="text-[#9EACB9]">
                Giá: <b className="text-white">{activePt.price.toFixed(2)}k</b>
              </span>
              <span className="text-emerald-400 font-bold">
                C2: {activePt.score.toFixed(1)}đ
              </span>
              <span className="text-cyan-300">
                C1: {activePt.defensiveScore.toFixed(1)}đ
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chart.W} ${chart.H}`}
              className="w-full h-auto min-w-[520px] select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="detailScoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[100, 150, 200]
                .filter((v) => v >= chart.minY && v <= chart.maxY)
                .map((v) => {
                  const y = chart.yOf(v)
                  const stroke =
                    v === 200
                      ? 'rgba(16,185,129,0.45)'
                      : v === 150
                        ? 'rgba(59,130,246,0.35)'
                        : 'rgba(245,158,11,0.4)'
                  const label = v === 200 ? '200đ' : v === 150 ? '150đ' : '100đ'
                  const textFill = v === 200 ? '#34d399' : v === 150 ? '#60a5fa' : '#fbbf24'
                  return (
                    <g key={v}>
                      <line
                        x1={chart.PAD.left}
                        x2={chart.W - chart.PAD.right}
                        y1={y}
                        y2={y}
                        stroke={stroke}
                        strokeDasharray="4,4"
                        strokeWidth="1"
                      />
                      <text
                        x={chart.PAD.left - 6}
                        y={y + 3}
                        textAnchor="end"
                        fill={textFill}
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {v}
                      </text>
                      <text x={chart.W - chart.PAD.right + 6} y={y + 3} fill={textFill} fontSize="9.5">
                        {label}
                      </text>
                    </g>
                  )
                })}

              {/* X Axis Labels */}
              {chart.pts.map((p, i) => {
                const step = Math.max(1, Math.floor(chart.pts.length / 6))
                if (i !== 0 && i !== chart.pts.length - 1 && i % step !== 0) return null
                return (
                  <text
                    key={p.date}
                    x={chart.xOf(i)}
                    y={chart.H - 6}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    {p.dateLabel}
                  </text>
                )
              })}

              <path d={chart.areaPath} fill="url(#detailScoreGrad)" />
              <path
                d={chart.defPath}
                fill="none"
                stroke="#22d3ee"
                strokeWidth="1.4"
                strokeDasharray="3,3"
                opacity="0.75"
              />
              <path
                d={chart.mainPath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Active point crosshair */}
              <line
                x1={chart.xOf(activeIdx)}
                x2={chart.xOf(activeIdx)}
                y1={chart.PAD.top}
                y2={chart.H - chart.PAD.bottom}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="2,2"
              />
              <circle
                cx={chart.xOf(activeIdx)}
                cy={chart.yOf(activePt.score)}
                r="4"
                fill="#10b981"
                stroke="#11141c"
                strokeWidth="1.5"
              />

              {chart.pts.map((p, i) => {
                const sliceW = chart.plotW / Math.max(1, chart.pts.length - 1)
                const cx = chart.xOf(i)
                return (
                  <rect
                    key={`hit-${p.date}`}
                    x={Math.max(chart.PAD.left, cx - sliceW / 2)}
                    y={chart.PAD.top}
                    width={sliceW}
                    height={chart.plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoverIdx(i)}
                  />
                )
              })}
            </svg>
          </div>
        </section>
      )}
    </div>
  )
}

export function DetailTocBox({ items }: { items: DetailTocItem[] }) {
  const [open, setOpen] = useState(false)
  if (items.length < 3) return null

  return (
    <nav className="rounded-xl border border-white/10 bg-[#161a24] p-4 space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-400 cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <List className="size-4" />
          <span>Mục lục bài phân tích ({items.length} mục)</span>
        </span>
        <span className="text-[11px] text-[#9EACB9] font-normal">
          {open ? 'Thu gọn' : 'Mở rộng'}
        </span>
      </button>

      {open && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-2 border-t border-white/8 text-xs">
          {items.map((item) => (
            <li key={item.id} className={item.level === 3 ? 'pl-3' : ''}>
              <a
                href={`#${item.id}`}
                className={cn(
                  'block truncate hover:text-emerald-400 transition-colors',
                  item.level === 2 ? 'font-semibold text-slate-200' : 'text-[#9EACB9]'
                )}
              >
                {item.text}
              </a>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
