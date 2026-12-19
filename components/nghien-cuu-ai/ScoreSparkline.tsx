'use client'

import { useId, useMemo } from 'react'
import type { DailyScorePoint } from '@/lib/nghien-cuu-ai-scoring'

interface ScoreSparklineProps {
  points?: DailyScorePoint[]
  width?: number
  height?: number
  showRefLine?: boolean
  className?: string
}

export function ScoreSparkline({
  points,
  width = 112,
  height = 34,
  showRefLine = true,
  className = '',
}: ScoreSparklineProps) {
  const reactId = useId()
  const computed = useMemo(() => {
    const slice = (points || []).slice(-35)
    if (slice.length < 2) return null

    const scores = slice.map((p) => p.score)
    const minVal = Math.min(...scores)
    const maxVal = Math.max(...scores)
    const padRange = Math.max(4, (maxVal - minVal) * 0.15)
    const lo = minVal - padRange
    const hi = maxVal + padRange
    const span = hi - lo || 1

    const padX = 2
    const padY = 3
    const innerW = width - padX * 2
    const innerH = height - padY * 2

    const coords = slice.map((p, i) => {
      const x = padX + (i / (slice.length - 1)) * innerW
      const y = padY + innerH - ((p.score - lo) / span) * innerH
      return { x, y, p }
    })

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ')

    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(height - padY).toFixed(1)} L${coords[0].x.toFixed(1)},${(height - padY).toFixed(1)} Z`

    const firstScore = slice[0].score
    const lastScore = slice[slice.length - 1].score
    const diff = Math.round((lastScore - firstScore) * 10) / 10
    const isUp = diff >= 0

    // Đường tham chiếu 200đ hoặc 150đ nếu nằm trong khung nhìn
    let refY: number | null = null
    let refVal: number | null = null
    if (showRefLine) {
      if (200 >= lo && 200 <= hi) {
        refVal = 200
        refY = padY + innerH - ((200 - lo) / span) * innerH
      } else if (150 >= lo && 150 <= hi) {
        refVal = 150
        refY = padY + innerH - ((150 - lo) / span) * innerH
      }
    }

    return {
      coords,
      linePath,
      areaPath,
      isUp,
      diff,
      first: slice[0],
      last: slice[slice.length - 1],
      refY,
      refVal,
    }
  }, [points, width, height, showRefLine])

  if (!computed) {
    return (
      <div
        className={`inline-flex items-center justify-center text-[10px] text-[#64748B] font-mono ${className}`}
        style={{ width, height }}
      >
        —
      </div>
    )
  }

  const strokeColor = computed.isUp ? '#10b981' : '#f59e0b'
  const fillId = `spark-${reactId.replace(/:/g, '')}`

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      title={`Xu hướng điểm ${computed.coords.length} phiên: ${computed.first.score.toFixed(1)}đ (${computed.first.dateLabel}) → ${computed.last.score.toFixed(1)}đ (${computed.last.dateLabel}) | ${computed.diff >= 0 ? '+' : ''}${computed.diff.toFixed(1)}đ`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible shrink-0"
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {computed.refY != null && (
          <line
            x1={2}
            x2={width - 2}
            y1={computed.refY}
            y2={computed.refY}
            stroke={computed.refVal === 200 ? 'rgba(16,185,129,0.35)' : 'rgba(59,130,246,0.35)'}
            strokeDasharray="2,2"
            strokeWidth="1"
          />
        )}

        <path d={computed.areaPath} fill={`url(#${fillId})`} />
        <path
          d={computed.linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={computed.coords[computed.coords.length - 1].x}
          cy={computed.coords[computed.coords.length - 1].y}
          r="2.4"
          fill={strokeColor}
        />
      </svg>
    </div>
  )
}
