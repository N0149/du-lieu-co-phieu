'use client'

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Download, X, Scale, Filter, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ValuationHistoryPayload } from '@/lib/valuation-history-service'

interface StockPePbValuationChartsProps {
  symbol: string
  initialData?: ValuationHistoryPayload | null
  livePe?: number | null
  livePb?: number | null
  liveDateIso?: string | null
}

type PresetPeriod = 'ytd' | '6m' | '1y' | '3y' | '5y' | '10y' | 'max'

interface MetricPoint {
  ymd: string // YYYY-MM-DD
  dmy: string // DD-MM-YYYY
  ts: number
  value: number
}

interface MetricStats {
  mean: number
  median: number
  std: number
  std1Pos: number
  std2Pos: number
  std1Neg: number
  std2Neg: number
  diffMedianPct: number | null
  diffMeanPct: number | null
  cheaperThanPct: number | null
  current: number
}

interface AdjustedLabel {
  key: string
  text: string
  lineY: number
  textY: number
  color: string
  dash: number[]
  width: number
  isBold?: boolean
}

const PRESETS: Array<{ key: PresetPeriod; label: string }> = [
  { key: 'ytd', label: 'YTD' },
  { key: '6m', label: '6M' },
  { key: '1y', label: '1Y' },
  { key: '3y', label: '3Y' },
  { key: '5y', label: '5Y' },
  { key: '10y', label: '10Y' },
  { key: 'max', label: 'Max' },
]

function secToYmd(sec: number): string {
  const d = new Date(sec * 1000)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function ymdToDmy(ymd: string): string {
  const [y, m, d] = ymd.split('-')
  if (!y || !m || !d) return ymd
  return `${d}-${m}-${y}`
}

function subtractMonthsYmd(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const totalMonths = y * 12 + (m - 1) - months
  const newYear = Math.floor(totalMonths / 12)
  const newMonth = ((totalMonths % 12) + 12) % 12 + 1
  const maxDay = new Date(newYear, newMonth, 0).getDate()
  const newDay = Math.min(d, maxDay)
  return `${newYear}-${String(newMonth).padStart(2, '0')}-${String(newDay).padStart(2, '0')}`
}

function computeMetricStats(points: MetricPoint[]): MetricStats | null {
  if (!points.length) return null
  const values = points.map((p) => p.value)
  const n = values.length
  const sum = values.reduce((acc, v) => acc + v, 0)
  const mean = sum / n

  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(n / 2)
  const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]

  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n
  const std = Math.sqrt(variance)

  const current = values[n - 1]
  const diffMedianPct = median > 0 ? ((current - median) / median) * 100 : null
  const diffMeanPct = mean > 0 ? ((current - mean) / mean) * 100 : null
  const higherCount = values.filter((v) => v > current).length
  const cheaperThanPct = n >= 10 ? Math.round((higherCount / n) * 100) : null

  return {
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    std: Number(std.toFixed(2)),
    std1Pos: Number((mean + std).toFixed(2)),
    std2Pos: Number((mean + 2 * std).toFixed(2)),
    std1Neg: Number(Math.max(0, mean - std).toFixed(2)),
    std2Neg: Number(Math.max(0, mean - 2 * std).toFixed(2)),
    diffMedianPct: diffMedianPct != null ? Number(diffMedianPct.toFixed(1)) : null,
    diffMeanPct: diffMeanPct != null ? Number(diffMeanPct.toFixed(1)) : null,
    cheaperThanPct,
    current: Number(current.toFixed(2)),
  }
}

function buildHeadlineSummary(stats: MetricStats | null): { text: string; isCheap: boolean } {
  if (!stats) return { text: '', isCheap: true }
  const parts: string[] = [`${stats.current.toFixed(2)} LẦN`]
  if (stats.diffMedianPct != null) {
    const absMed = Math.round(Math.abs(stats.diffMedianPct))
    parts.push(
      stats.diffMedianPct <= 0
        ? `THẤP HƠN TRUNG VỊ ${absMed}%`
        : `CAO HƠN TRUNG VỊ ${absMed}%`
    )
  }
  if (stats.cheaperThanPct != null) {
    if (stats.cheaperThanPct >= 55) {
      parts.push(`RẺ HƠN ${stats.cheaperThanPct}% LỊCH SỬ`)
    } else if (stats.cheaperThanPct <= 45) {
      parts.push(`ĐẮT HƠN ${100 - stats.cheaperThanPct}% LỊCH SỬ`)
    }
  }
  const isCheap = stats.diffMedianPct != null ? stats.diffMedianPct <= 0 : true
  return { text: parts.join(' · '), isCheap }
}

function exportChartWithHeader(
  canvas: HTMLCanvasElement | null,
  title: string,
  subtitle: string,
  isCheap: boolean,
  fileName: string
) {
  if (!canvas) return
  try {
    const dpr = Math.max(1, window.devicePixelRatio || 2)
    const headerH = Math.round(62 * dpr)
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height + headerH
    const ctx = out.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#161a23'
    ctx.fillRect(0, 0, out.width, out.height)

    ctx.save()
    ctx.scale(dpr, dpr)
    const logicalW = canvas.width / dpr
    ctx.fillStyle = '#f0f3f6'
    ctx.font = 'bold 13px Inter, system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(title, 18, 24)

    ctx.fillStyle = isCheap ? '#10b981' : '#f43f5e'
    ctx.font = 'bold 12px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(subtitle, logicalW / 2, 46)
    ctx.restore()

    ctx.drawImage(canvas, 0, headerH)

    const link = document.createElement('a')
    link.href = out.toDataURL('image/png')
    link.download = `${fileName}.png`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } catch (err) {
    console.error('[StockPePbValuationCharts] Export PNG error:', err)
  }
}

interface SingleValuationBandCardProps {
  symbol: string
  type: 'PE' | 'PB'
  points: MetricPoint[]
  stats: MetricStats | null
  hasOutliers?: boolean
  filterOutliers?: boolean
  onToggleFilterOutliers?: () => void
  onMaximize?: () => void
  isModal?: boolean
  periodLabel: string
}

function SingleValuationBandCard({
  symbol,
  type,
  points,
  stats,
  hasOutliers = false,
  filterOutliers = false,
  onToggleFilterOutliers,
  onMaximize,
  isModal = false,
  periodLabel,
}: SingleValuationBandCardProps) {
  const isPE = type === 'PE'
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [dimensions, setDimensions] = useState({ width: 640, height: isModal ? 420 : 320 })

  useEffect(() => {
    const el = canvasWrapperRef.current
    if (!el) return
    const updateSize = () => {
      const w = Math.floor(el.clientWidth)
      if (w > 0) {
        setDimensions({ width: w, height: isModal ? 420 : 320 })
      }
    }
    updateSize()
    const ro = new ResizeObserver(updateSize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isModal])

  // Reset hover khi thay đổi tập điểm
  useEffect(() => {
    setHoverIndex(null)
  }, [points])

  const padLeft = 42
  const padRight = 92
  const padTop = 18
  const padBottom = 34
  const plotWidth = Math.max(10, dimensions.width - padLeft - padRight)
  const plotHeight = Math.max(10, dimensions.height - padTop - padBottom)

  // Giảm mật độ nhẹ nếu > 900 điểm để render nhanh mà vẫn giữ đỉnh/đáy
  const chartPoints = useMemo(() => {
    if (points.length <= 900) return points
    const step = Math.ceil(points.length / 900)
    return points.filter((_, idx) => idx % step === 0 || idx === points.length - 1)
  }, [points])

  const calc = useMemo(() => {
    if (!chartPoints.length) {
      return {
        yMin: 0,
        yMax: 10,
        yTicks: [] as number[],
        xTicks: [] as Array<{ x: number; label: string }>,
        coords: [] as Array<{ x: number; y: number; pt: MetricPoint }>,
        labels: [] as AdjustedLabel[],
        getY: (_v: number) => 0,
      }
    }

    const vals = chartPoints.map((p) => p.value)
    let minData = Infinity
    let maxData = -Infinity
    for (const v of vals) {
      if (v < minData) minData = v
      if (v > maxData) maxData = v
    }

    const lowRef = stats && stats.std2Neg > 0 ? Math.min(minData, stats.std2Neg) : stats && stats.std1Neg > 0 ? Math.min(minData, stats.std1Neg) : minData
    const highRef = stats ? Math.max(maxData, stats.std2Pos) : maxData

    const span = Math.max(0.1, highRef - lowRef)
    const rawYMin = Math.max(0, lowRef - span * 0.1)
    const rawYMax = highRef + span * 0.1

    const calcYMin = isPE
      ? Math.max(0, Math.floor(rawYMin))
      : Number(Math.max(0, Math.floor(rawYMin * 10) / 10).toFixed(2))
    const calcYMax = isPE
      ? Math.ceil(rawYMax)
      : Number((Math.ceil(rawYMax * 10) / 10).toFixed(2))

    const tickCount = 5
    const yTicks: number[] = []
    for (let i = 0; i <= tickCount; i++) {
      const val = calcYMin + ((calcYMax - calcYMin) / tickCount) * i
      yTicks.push(isPE ? Number(val.toFixed(1)) : Number(val.toFixed(2)))
    }

    const getY = (val: number) => {
      const ratio = (val - calcYMin) / Math.max(0.0001, calcYMax - calcYMin)
      return padTop + plotHeight - ratio * plotHeight
    }

    const getX = (idx: number) => {
      if (chartPoints.length <= 1) return padLeft + plotWidth / 2
      return padLeft + (idx / (chartPoints.length - 1)) * plotWidth
    }

    const coords = chartPoints.map((pt, idx) => ({
      x: getX(idx),
      y: getY(pt.value),
      pt,
    }))

    // 5-6 mốc thời gian trục X
    const targetTicks = dimensions.width < 460 ? 4 : 6
    const xTicks: Array<{ x: number; label: string }> = []
    if (chartPoints.length > 1) {
      const indices = new Set<number>()
      for (let i = 0; i < targetTicks; i++) {
        indices.add(Math.round((i / (targetTicks - 1)) * (chartPoints.length - 1)))
      }
      Array.from(indices).forEach((idx) => {
        const pt = chartPoints[idx]
        const [y, m, d] = pt.ymd.split('-')
        xTicks.push({
          x: getX(idx),
          label: `${d}/${m}/${y.slice(-2)}`,
        })
      })
    } else if (chartPoints.length === 1) {
      const pt = chartPoints[0]
      xTicks.push({ x: getX(0), label: pt.dmy })
    }

    // 6 đường tham chiếu bên phải (tự động chống chồng chữ)
    const rawLabels: AdjustedLabel[] = []
    if (stats) {
      rawLabels.push(
        {
          key: 'std2Pos',
          text: `+2σ (${stats.std2Pos.toFixed(2)})`,
          lineY: getY(stats.std2Pos),
          textY: getY(stats.std2Pos),
          color: '#ef4444',
          dash: [4, 3],
          width: 1.2,
        },
        {
          key: 'std1Pos',
          text: `+1σ (${stats.std1Pos.toFixed(2)})`,
          lineY: getY(stats.std1Pos),
          textY: getY(stats.std1Pos),
          color: '#f97316',
          dash: [4, 3],
          width: 1.2,
        },
        {
          key: 'mean',
          text: `TB (${stats.mean.toFixed(2)})`,
          lineY: getY(stats.mean),
          textY: getY(stats.mean),
          color: '#38bdf8',
          dash: [3, 3],
          width: 1.3,
        },
        {
          key: 'median',
          text: `TV (${stats.median.toFixed(2)})`,
          lineY: getY(stats.median),
          textY: getY(stats.median),
          color: '#10b981',
          dash: [2, 2],
          width: 1.7,
          isBold: true,
        }
      )

      if (stats.std1Neg > 0 && stats.std1Neg >= calcYMin) {
        rawLabels.push({
          key: 'std1Neg',
          text: `-1σ (${stats.std1Neg.toFixed(2)})`,
          lineY: getY(stats.std1Neg),
          textY: getY(stats.std1Neg),
          color: '#34d399',
          dash: [4, 3],
          width: 1.2,
        })
      }

      if (stats.std2Neg > 0 && stats.std2Neg >= calcYMin) {
        rawLabels.push({
          key: 'std2Neg',
          text: `-2σ (${stats.std2Neg.toFixed(2)})`,
          lineY: getY(stats.std2Neg),
          textY: getY(stats.std2Neg),
          color: '#a855f7',
          dash: [4, 3],
          width: 1.2,
        })
      }

      rawLabels.sort((a, b) => a.textY - b.textY)
      const minGap = 13
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 1; i < rawLabels.length; i++) {
          const prev = rawLabels[i - 1]
          const curr = rawLabels[i]
          const gap = curr.textY - prev.textY
          if (gap < minGap) {
            const shift = (minGap - gap) / 2
            prev.textY -= shift
            curr.textY += shift
          }
        }
      }
      // Giữ nhãn trong phạm vi canvas
      rawLabels.forEach((lbl) => {
        lbl.textY = Math.max(padTop + 6, Math.min(padTop + plotHeight - 4, lbl.textY))
      })
    }

    return {
      yMin: calcYMin,
      yMax: calcYMax,
      yTicks,
      xTicks,
      coords,
      labels: rawLabels,
      getY,
    }
  }, [chartPoints, stats, isPE, padLeft, padTop, plotHeight, plotWidth, dimensions.width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 2) : 2
    const w = dimensions.width
    const h = dimensions.height

    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)

    ctx.save()
    ctx.scale(dpr, dpr)

    // Nền biểu đồ dark theme chuẩn hệ thống
    ctx.fillStyle = '#161a23'
    ctx.fillRect(0, 0, w, h)

    const { yTicks, xTicks, coords, labels, getY } = calc

    if (coords.length > 0) {
      // 1. Vùng tô màu 2 miền so với Trung vị (giống biểu đồ chuẩn)
      if (stats && stats.median > 0) {
        const medY = Math.max(padTop, Math.min(padTop + plotHeight, getY(stats.median)))
        // Trên trung vị -> vùng đắt (đỏ hồng mờ)
        if (medY > padTop) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.085)'
          ctx.fillRect(padLeft, padTop, plotWidth, medY - padTop)
        }
        // Dưới trung vị -> vùng rẻ / hấp dẫn (xanh lá mờ)
        if (medY < padTop + plotHeight) {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.085)'
          ctx.fillRect(padLeft, medY, plotWidth, padTop + plotHeight - medY)
        }
      }

      // 2. Watermark chìm giữa biểu đồ
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
      ctx.font = 'bold 16px Inter, system-ui, sans-serif'
      ctx.fillText('Dulieudautu.com', padLeft + plotWidth / 2, padTop + 26)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)'
      ctx.font = 'italic 9.5px Inter, system-ui, sans-serif'
      ctx.fillText(`${symbol} · Định giá ${isPE ? 'P/E' : 'P/B'} lịch sử`, padLeft + plotWidth / 2, padTop + 40)

      // 3. Lưới ngang & Nhãn trục Y
      ctx.textAlign = 'right'
      ctx.font = '10px Inter, system-ui, sans-serif'
      yTicks.forEach((tick) => {
        const y = getY(tick)
        ctx.beginPath()
        ctx.setLineDash([2, 3])
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
        ctx.lineWidth = 1
        ctx.moveTo(padLeft, y)
        ctx.lineTo(padLeft + plotWidth, y)
        ctx.stroke()

        ctx.fillStyle = '#64748b'
        const labelStr = isPE
          ? Number.isInteger(tick)
            ? String(tick)
            : tick.toFixed(1)
          : tick.toFixed(2)
        ctx.fillText(labelStr, padLeft - 8, y + 3.5)
      })

      // 4. Nhãn trục X (Ngày tháng)
      ctx.fillStyle = '#64748b'
      ctx.font = '9.5px Inter, system-ui, sans-serif'
      xTicks.forEach((tick, i) => {
        ctx.textAlign =
          xTicks.length === 1
            ? 'center'
            : i === 0
            ? 'left'
            : i === xTicks.length - 1
            ? 'right'
            : 'center'
        ctx.fillText(tick.label, tick.x, padTop + plotHeight + 19)
      })

      // 5. Các đường thống kê (+2σ, +1σ, TB, Trung vị, -1σ, -2σ)
      labels.forEach((item) => {
        if (item.lineY >= padTop - 1 && item.lineY <= padTop + plotHeight + 1) {
          ctx.beginPath()
          ctx.setLineDash(item.dash)
          ctx.strokeStyle = item.color
          ctx.lineWidth = item.width
          ctx.moveTo(padLeft, item.lineY)
          ctx.lineTo(padLeft + plotWidth, item.lineY)
          ctx.stroke()
        }

        ctx.textAlign = 'left'
        ctx.fillStyle = item.color
        ctx.font = item.isBold
          ? 'bold 9.5px Inter, system-ui, sans-serif'
          : '500 9.5px Inter, system-ui, sans-serif'
        ctx.fillText(item.text, padLeft + plotWidth + 6, item.textY + 3.5)
      })

      // 6. Đường dữ liệu chính P/E hoặc P/B (gradient tím-chàm sắc nét)
      const grad = ctx.createLinearGradient(padLeft, 0, padLeft + plotWidth, 0)
      grad.addColorStop(0, '#a855f7')
      grad.addColorStop(0.55, '#818cf8')
      grad.addColorStop(1, '#38bdf8')

      ctx.beginPath()
      ctx.setLineDash([])
      ctx.strokeStyle = grad
      ctx.lineWidth = 1.9
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      coords.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y)
        else ctx.lineTo(pt.x, pt.y)
      })
      ctx.stroke()

      // Chấm sáng điểm cuối cùng
      const lastPt = coords[coords.length - 1]
      if (lastPt) {
        ctx.beginPath()
        ctx.arc(lastPt.x, lastPt.y, 3.2, 0, Math.PI * 2)
        ctx.fillStyle = '#38bdf8'
        ctx.fill()
      }
    }

    ctx.restore()
  }, [calc, dimensions, isPE, padLeft, padTop, plotWidth, plotHeight, stats, symbol])

  // Tách riêng lớp canvas overlay cho crosshair (không cấp phát lại / không vẽ lại 900 điểm mỗi pixel di chuột)
  useEffect(() => {
    const overlay = overlayCanvasRef.current
    if (!overlay) return
    const dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 2) : 2
    overlay.width = Math.round(dimensions.width * dpr)
    overlay.height = Math.round(dimensions.height * dpr)
  }, [dimensions])

  useEffect(() => {
    const overlay = overlayCanvasRef.current
    if (!overlay) return
    const ctx = overlay.getContext('2d')
    if (!ctx) return

    const dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 2) : 2
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, overlay.width, overlay.height)

    if (hoverIndex === null || !calc.coords[hoverIndex]) return

    const active = calc.coords[hoverIndex]
    ctx.save()
    ctx.scale(dpr, dpr)

    ctx.beginPath()
    ctx.setLineDash([3, 3])
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)'
    ctx.lineWidth = 1
    ctx.moveTo(active.x, padTop)
    ctx.lineTo(active.x, padTop + plotHeight)
    ctx.stroke()

    ctx.beginPath()
    ctx.setLineDash([])
    ctx.arc(active.x, active.y, 6.5, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(129, 140, 248, 0.32)'
    ctx.fill()

    ctx.beginPath()
    ctx.arc(active.x, active.y, 3.5, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = '#818cf8'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.restore()
  }, [calc.coords, dimensions, hoverIndex, padTop, plotHeight])

  const updateHoverFromClientX = useCallback(
    (clientX: number) => {
      const target = overlayCanvasRef.current || canvasRef.current
      const coords = calc.coords
      if (!target || !coords.length) return
      const rect = target.getBoundingClientRect()
      const mouseX = clientX - rect.left
      if (mouseX < padLeft || mouseX > padLeft + plotWidth) {
        setHoverIndex(null)
        return
      }
      const ratio = (mouseX - padLeft) / plotWidth
      const idx = Math.max(0, Math.min(coords.length - 1, Math.round(ratio * (coords.length - 1))))
      setHoverIndex((prev) => (prev === idx ? prev : idx))
    },
    [calc.coords, padLeft, plotWidth]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      updateHoverFromClientX(e.clientX)
    },
    [updateHoverFromClientX]
  )

  const handleTouchInteract = useCallback(
    (e: React.TouchEvent<HTMLCanvasElement>) => {
      const touch = e.touches[0]
      if (!touch) return
      updateHoverFromClientX(touch.clientX)
    },
    [updateHoverFromClientX]
  )

  const activePt = hoverIndex !== null ? calc.coords[hoverIndex] : null
  const headline = useMemo(() => buildHeadlineSummary(stats), [stats])

  const hoverDiffMed =
    activePt && stats && stats.median > 0
      ? ((activePt.pt.value - stats.median) / stats.median) * 100
      : null

  const headlineParts = useMemo(() => {
    if (!stats) return [] as string[]
    const parts: string[] = [`${stats.current.toFixed(2)} LẦN`]
    if (stats.diffMedianPct != null) {
      const absMed = Math.round(Math.abs(stats.diffMedianPct))
      parts.push(
        stats.diffMedianPct <= 0
          ? `THẤP HƠN TRUNG VỊ ${absMed}%`
          : `CAO HƠN TRUNG VỊ ${absMed}%`
      )
    }
    if (stats.diffMeanPct != null) {
      const absMean = Math.round(Math.abs(stats.diffMeanPct))
      parts.push(
        stats.diffMeanPct <= 0
          ? `THẤP HƠN TRUNG BÌNH ${absMean}%`
          : `CAO HƠN TRUNG BÌNH ${absMean}%`
      )
    }
    return parts
  }, [stats])

  const handleDownload = () => {
    exportChartWithHeader(
      canvasRef.current,
      `ĐỊNH GIÁ ${isPE ? 'P/E' : 'P/B'} · ${symbol} (${periodLabel})`,
      headline.text,
      headline.isCheap,
      `${symbol}_DINH_GIA_${type}_${periodLabel}`
    )
  }

  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl bg-[#161a23] transition-all duration-200',
        !isModal && 'border border-white/10 p-4 sm:p-5 shadow-xs hover:border-white/15'
      )}
    >
      {/* Hàng 1: Nhãn tiêu đề + Nút lọc đột biến (nếu có) + Phóng to / Tải về */}
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
            ĐỊNH GIÁ {isPE ? 'P/E' : 'P/B'}
          </span>
          {hasOutliers && onToggleFilterOutliers && (
            <button
              type="button"
              onClick={onToggleFilterOutliers}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                filterOutliers
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-white/5 text-[#9EACB9] hover:text-white'
              )}
              title="Loại bỏ các phiên P/E đột biến > 100 lần do lợi nhuận tạm thời suy giảm"
            >
              <Filter className="size-2.5" />
              <span>{filterOutliers ? 'Đã lọc >100x' : 'Lọc đột biến >100x'}</span>
            </button>
          )}
        </div>

        {!isModal && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onMaximize && points.length > 0 && (
              <button
                type="button"
                onClick={onMaximize}
                className="flex size-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#9EACB9] transition-all hover:bg-white/15 hover:text-white cursor-pointer"
                title="Phóng to biểu đồ"
                aria-label="Phóng to biểu đồ"
              >
                <Maximize2 className="size-3.5" />
              </button>
            )}
            {points.length > 0 && (
              <button
                type="button"
                onClick={handleDownload}
                className="flex size-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#9EACB9] transition-all hover:bg-white/15 hover:text-white cursor-pointer"
                title="Tải ảnh PNG"
                aria-label="Tải ảnh PNG"
              >
                <Download className="size-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Hàng 2: Dòng kết luận so sánh Trung vị & Trung bình nổi bật ở giữa */}
      {stats ? (
        <div
          className={cn(
            'mb-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-xl border px-3 py-1.5 text-center text-[11.5px] sm:text-xs font-extrabold tracking-tight font-mono',
            headline.isCheap
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
              : 'border-rose-500/25 bg-rose-500/10 text-rose-400'
          )}
        >
          {headlineParts.map((part, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="opacity-50">·</span>}
              <span className="whitespace-nowrap">{part}</span>
            </React.Fragment>
          ))}
        </div>
      ) : (
        <div className="mb-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-1.5 text-center text-xs font-medium text-[#8B98A5]">
          Không có dữ liệu {isPE ? 'P/E' : 'P/B'} dương trong khoảng thời gian đã chọn
        </div>
      )}

      {/* Khu vực Canvas (2 lớp: nền tĩnh + overlay crosshair nhẹ + hỗ trợ chạm Mobile) */}
      {points.length > 0 ? (
        <div ref={canvasWrapperRef} className="relative w-full overflow-hidden select-none">
          <canvas
            ref={canvasRef}
            style={{ width: `${dimensions.width}px`, height: `${dimensions.height}px` }}
            className="block w-full h-auto"
          />
          <canvas
            ref={overlayCanvasRef}
            style={{ width: `${dimensions.width}px`, height: `${dimensions.height}px` }}
            className="absolute inset-0 block w-full h-auto cursor-crosshair touch-pan-y"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIndex(null)}
            onTouchStart={handleTouchInteract}
            onTouchMove={handleTouchInteract}
            onTouchEnd={() => setHoverIndex(null)}
            onTouchCancel={() => setHoverIndex(null)}
          />

          {/* Tooltip tương tác chi tiết — kẹp mép an toàn trên màn < 360px */}
          {activePt && (() => {
            const tooltipWidth = dimensions.width < 400 ? 172 : 192
            const preferLeft = activePt.x > padLeft + plotWidth * 0.55
            const rawLeft = preferLeft ? activePt.x - tooltipWidth - 14 : activePt.x + 14
            const clampedLeft = Math.max(
              6,
              Math.min(Math.max(6, dimensions.width - tooltipWidth - 6), rawLeft)
            )
            return (
            <div
              className="pointer-events-none absolute top-3 z-30 rounded-xl border border-white/15 bg-[#181c26]/95 p-2.5 sm:p-3 text-xs shadow-2xl backdrop-blur-md transition-[left] duration-75"
              style={{
                width: `${tooltipWidth}px`,
                left: `${clampedLeft}px`,
              }}
            >
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="font-mono text-xs font-bold text-[#F0F3F6]">
                  {activePt.pt.dmy}
                </span>
                {hoverDiffMed != null && (
                  <span
                    className={cn(
                      'font-mono text-[10px] font-bold',
                      hoverDiffMed <= 0 ? 'text-emerald-400' : 'text-rose-400'
                    )}
                  >
                    {hoverDiffMed > 0 ? '+' : ''}
                    {hoverDiffMed.toFixed(1)}% vs TV
                  </span>
                )}
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 font-bold text-indigo-400">
                    <span className="size-2 rounded-xs bg-indigo-400" />
                    {isPE ? 'P/E' : 'P/B'}:
                  </span>
                  <span className="font-mono text-xs font-bold text-[#F0F3F6]">
                    {activePt.pt.value.toFixed(2)}x
                  </span>
                </div>

                {stats && (
                  <>
                    <div className="flex items-center justify-between gap-3 text-[#9EACB9]">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-xs bg-[#ef4444]" />
                        +2σ:
                      </span>
                      <span className="font-mono font-medium text-[#ef4444]">
                        {stats.std2Pos.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[#9EACB9]">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-xs bg-[#f97316]" />
                        +1σ:
                      </span>
                      <span className="font-mono font-medium text-[#f97316]">
                        {stats.std1Pos.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[#9EACB9]">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-xs bg-[#38bdf8]" />
                        Trung bình:
                      </span>
                      <span className="font-mono font-medium text-[#38bdf8]">
                        {stats.mean.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[#9EACB9]">
                      <span className="flex items-center gap-1.5 font-semibold text-[#F0F3F6]">
                        <span className="size-2 rounded-xs bg-[#10b981]" />
                        Trung vị:
                      </span>
                      <span className="font-mono font-bold text-[#10b981]">
                        {stats.median.toFixed(2)}
                      </span>
                    </div>
                    {stats.std1Neg > 0 && (
                      <div className="flex items-center justify-between gap-3 text-[#9EACB9]">
                        <span className="flex items-center gap-1.5">
                          <span className="size-2 rounded-xs bg-[#34d399]" />
                          -1σ:
                        </span>
                        <span className="font-mono font-medium text-[#34d399]">
                          {stats.std1Neg.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {stats.std2Neg > 0 && (
                      <div className="flex items-center justify-between gap-3 text-[#9EACB9]">
                        <span className="flex items-center gap-1.5">
                          <span className="size-2 rounded-xs bg-[#a855f7]" />
                          -2σ:
                        </span>
                        <span className="font-mono font-medium text-[#a855f7]">
                          {stats.std2Neg.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
            )
          })()}
        </div>
      ) : (
        <div className="flex h-[260px] items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-[#8B98A5] text-center px-4">
          {isPE
            ? 'Doanh nghiệp có EPS âm hoặc chưa đủ dữ liệu P/E dương trong giai đoạn này.'
            : 'Chưa đủ dữ liệu P/B dương trong giai đoạn này.'}
        </div>
      )}

      {/* Chú giải (Legend) */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-white/8 pt-3 text-[11px] font-medium text-[#9EACB9]">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-indigo-400" />
          <span className="font-semibold text-[#F0F3F6]">{isPE ? 'PE' : 'PB'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#ef4444]" />
          <span>+2σ</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#f97316]" />
          <span>+1σ</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#38bdf8]" />
          <span>Trung bình</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#10b981]" />
          <span className="font-semibold text-emerald-400">Trung vị</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#34d399]" />
          <span>-1σ</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#a855f7]" />
          <span>-2σ</span>
        </div>
      </div>
    </div>
  )
}

export function StockPePbValuationCharts({
  symbol,
  initialData = null,
  livePe = null,
  livePb = null,
  liveDateIso = null,
}: StockPePbValuationChartsProps) {
  const [data, setData] = useState<ValuationHistoryPayload | null>(initialData)
  const [loading, setLoading] = useState(!initialData)
  const [fetchError, setFetchError] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const [period, setPeriod] = useState<PresetPeriod | 'custom'>('5y')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [filterPeOutliers, setFilterPeOutliers] = useState(false)
  const [modalChart, setModalChart] = useState<'PE' | 'PB' | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Tự động tải lịch sử định giá P/E & P/B theo mã cổ phiếu
  useEffect(() => {
    if (
      retryTick === 0 &&
      initialData &&
      initialData.symbol?.toUpperCase() === symbol.toUpperCase() &&
      initialData.dates?.length
    ) {
      setData(initialData)
      setFetchError(false)
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setFetchError(false)
    setFilterPeOutliers(false)

    fetch(`/api/stock/${encodeURIComponent(symbol)}/valuation-history`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((json) => {
        if (!cancelled) {
          setData(json?.data || null)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null)
          setFetchError(true)
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [symbol, initialData, retryTick])

  // Chuyển mảng gốc sang dạng có ngày YYYY-MM-DD (chỉ tính 1 lần khi data đổi)
  const parsedRows = useMemo(() => {
    if (!data?.dates || data.dates.length === 0) return []
    const dates = data.dates
    const peArr = data.pe || []
    const pbArr = data.pb || []
    const rows: Array<{ ts: number; ymd: string; dmy: string; pe: number | null; pb: number | null }> = []

    for (let i = 0; i < dates.length; i++) {
      const ts = dates[i]
      if (!ts || isNaN(ts)) continue
      const ymd = secToYmd(ts)
      const peVal = peArr[i]
      const pbVal = pbArr[i]
      rows.push({
        ts,
        ymd,
        dmy: ymdToDmy(ymd),
        pe: peVal != null && !isNaN(peVal) && peVal > 0 ? Number(peVal) : null,
        pb: pbVal != null && !isNaN(pbVal) && pbVal > 0 ? Number(pbVal) : null,
      })
    }
    // Đồng bộ điểm mới nhất với P/E & P/B live ở đầu trang để không bị lệch pha trong phiên
    const validLivePe = livePe != null && Number.isFinite(livePe) && livePe > 0 && livePe <= 1000 ? Number(livePe.toFixed(2)) : null
    const validLivePb = livePb != null && Number.isFinite(livePb) && livePb > 0 && livePb <= 100 ? Number(livePb.toFixed(2)) : null
    if (rows.length > 0 && (validLivePe != null || validLivePb != null)) {
      const last = rows[rows.length - 1]
      const rawDate = (liveDateIso || '').trim()
      const mDmy = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
      const normalizedIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : mDmy
          ? `${mDmy[3]}-${mDmy[2].padStart(2, '0')}-${mDmy[1].padStart(2, '0')}`
          : null

      if (normalizedIso && normalizedIso > last.ymd) {
        const parsedMs = Date.parse(`${normalizedIso}T08:00:00Z`)
        rows.push({
          ts: Number.isFinite(parsedMs) ? Math.floor(parsedMs / 1000) : last.ts + 86400,
          ymd: normalizedIso,
          dmy: ymdToDmy(normalizedIso),
          // Tuyệt đối không kéo P/E dương cũ sang ngày hôm nay nếu doanh nghiệp đã chuyển sang lỗ (validLivePe === null)
          pe: validLivePe,
          pb: validLivePb,
        })
      } else if (normalizedIso && normalizedIso === last.ymd) {
        rows[rows.length - 1] = {
          ...last,
          pe: validLivePe,
          pb: validLivePb ?? last.pb,
        }
      }
    }

    return rows
  }, [data, livePe, livePb, liveDateIso])

  const earliestYmd = parsedRows.length > 0 ? parsedRows[0].ymd : ''
  const latestYmd = parsedRows.length > 0 ? parsedRows[parsedRows.length - 1].ymd : ''

  // Đồng bộ ô ngày Từ/Đến khi đổi preset hoặc đổi mã cổ phiếu
  useEffect(() => {
    if (!latestYmd || !earliestYmd || period === 'custom') return

    let start = earliestYmd
    switch (period) {
      case 'ytd':
        start = `${latestYmd.slice(0, 4)}-01-01`
        break
      case '6m':
        start = subtractMonthsYmd(latestYmd, 6)
        break
      case '1y':
        start = subtractMonthsYmd(latestYmd, 12)
        break
      case '3y':
        start = subtractMonthsYmd(latestYmd, 36)
        break
      case '5y':
        start = subtractMonthsYmd(latestYmd, 60)
        break
      case '10y':
        start = subtractMonthsYmd(latestYmd, 120)
        break
      case 'max':
      default:
        start = earliestYmd
        break
    }

    if (start < earliestYmd) start = earliestYmd
    setFromDate(start)
    setToDate(latestYmd)
  }, [period, earliestYmd, latestYmd])

  // Phím Esc đóng Modal & khóa cuộn nền
  useEffect(() => {
    if (!modalChart) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalChart(null)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [modalChart])

  // Lọc điểm theo khoảng ngày
  const { pePoints, pbPoints, hasPeOutliers } = useMemo(() => {
    if (!parsedRows.length) {
      return { pePoints: [] as MetricPoint[], pbPoints: [] as MetricPoint[], hasPeOutliers: false }
    }
    const start = fromDate || earliestYmd
    const end = toDate || latestYmd
    const rawPe: MetricPoint[] = []
    const pb: MetricPoint[] = []
    let outlierDetected = false

    for (const row of parsedRows) {
      if (row.ymd < start || row.ymd > end) continue
      if (row.pe != null && row.pe > 0) {
        if (row.pe > 100) outlierDetected = true
        if (!filterPeOutliers || row.pe <= 100) {
          rawPe.push({ ymd: row.ymd, dmy: row.dmy, ts: row.ts, value: row.pe })
        }
      }
      if (row.pb != null && row.pb > 0) {
        pb.push({ ymd: row.ymd, dmy: row.dmy, ts: row.ts, value: row.pb })
      }
    }

    return { pePoints: rawPe, pbPoints: pb, hasPeOutliers: outlierDetected }
  }, [parsedRows, fromDate, toDate, earliestYmd, latestYmd, filterPeOutliers])

  const peStats = useMemo(() => computeMetricStats(pePoints), [pePoints])
  const pbStats = useMemo(() => computeMetricStats(pbPoints), [pbPoints])

  const peHeadline = useMemo(() => buildHeadlineSummary(peStats), [peStats])
  const pbHeadline = useMemo(() => buildHeadlineSummary(pbStats), [pbStats])

  const periodLabel = period === 'custom' ? `${fromDate}_${toDate}` : period.toUpperCase()

  const handleModalDownload = () => {
    if (!modalChart) return
    const modalCanvas = document.querySelector(
      '#stock-pepb-modal-container canvas'
    ) as HTMLCanvasElement | null
    const isPE = modalChart === 'PE'
    const hl = isPE ? peHeadline : pbHeadline
    exportChartWithHeader(
      modalCanvas,
      `ĐỊNH GIÁ ${isPE ? 'P/E' : 'P/B'} · ${symbol} (${periodLabel})`,
      hl.text,
      hl.isCheap,
      `${symbol}_DINH_GIA_${modalChart}_${periodLabel}`
    )
  }

  if (loading) {
    return (
      <div className="space-y-3 pt-1 fast-section">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <span className="size-2 rounded-full bg-indigo-400" />
            <span>Định Giá Lịch Sử P/E &amp; P/B So Sánh Với Trung Vị</span>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">Đang tải dữ liệu...</span>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-[420px] rounded-2xl border border-white/10 bg-[#161a23] p-5 animate-pulse flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="h-4 w-32 rounded bg-white/10" />
                <div className="h-7 w-full rounded-xl bg-white/5" />
              </div>
              <div className="h-[280px] w-full rounded-xl bg-white/[0.03]" />
              <div className="h-4 w-64 mx-auto rounded bg-white/5" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="rounded-2xl border border-border bg-card/80 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <Scale className="size-4 text-indigo-400 shrink-0" />
          <span>Không thể tải dữ liệu biểu đồ định giá lịch sử P/E &amp; P/B cho {symbol}.</span>
        </div>
        <button
          type="button"
          onClick={() => setRetryTick((t) => t + 1)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 hover:bg-muted px-3 py-1.5 text-xs font-semibold text-foreground transition-colors cursor-pointer"
        >
          <RefreshCw className="size-3.5" />
          <span>Thử lại</span>
        </button>
      </div>
    )
  }

  if (!data || parsedRows.length === 0) return null

  return (
    <div className="space-y-3 pt-1 fast-section">
      {/* Tiêu đề khu vực */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span className="flex size-5 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-400">
            <Scale className="size-3.5" />
          </span>
          <span>Định Giá Lịch Sử P/E &amp; P/B So Sánh Với Trung Vị ({symbol})</span>
        </div>
        {latestYmd && (
          <span className="text-[11px] text-muted-foreground">
            Dữ liệu cập nhật đến ngày:{' '}
            <strong className="font-mono text-foreground">{ymdToDmy(latestYmd)}</strong>
          </span>
        )}
      </div>

      {/* Thanh bộ lọc khung thời gian & chọn ngày Từ - Đến */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#161a23] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#11151d] p-1">
          {PRESETS.map((p) => {
            const active = period === p.key
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={cn(
                  'rounded-lg px-2.5 sm:px-3 py-1 text-xs font-bold transition-all cursor-pointer',
                  active
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-[#9EACB9] hover:bg-white/5 hover:text-[#F0F3F6]'
                )}
              >
                {p.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#8B98A5]">Từ</span>
          <input
            type="date"
            value={fromDate}
            min={earliestYmd}
            max={toDate || latestYmd}
            onChange={(e) => {
              setFromDate(e.target.value)
              setPeriod('custom')
            }}
            className="rounded-lg border border-white/10 bg-[#11151d] px-2 py-1 text-xs font-mono text-[#F0F3F6] focus:border-emerald-500 focus:outline-none"
          />
          <span className="text-[#8B98A5]">đến</span>
          <input
            type="date"
            value={toDate}
            min={fromDate || earliestYmd}
            max={latestYmd}
            onChange={(e) => {
              setToDate(e.target.value)
              setPeriod('custom')
            }}
            className="rounded-lg border border-white/10 bg-[#11151d] px-2 py-1 text-xs font-mono text-[#F0F3F6] focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Lưới 2 biểu đồ P/E & P/B */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
        <SingleValuationBandCard
          symbol={symbol}
          type="PE"
          points={pePoints}
          stats={peStats}
          hasOutliers={hasPeOutliers}
          filterOutliers={filterPeOutliers}
          onToggleFilterOutliers={() => setFilterPeOutliers((prev) => !prev)}
          onMaximize={() => setModalChart('PE')}
          periodLabel={periodLabel}
        />
        <SingleValuationBandCard
          symbol={symbol}
          type="PB"
          points={pbPoints}
          stats={pbStats}
          onMaximize={() => setModalChart('PB')}
          periodLabel={periodLabel}
        />
      </div>

      {/* Modal phóng to toàn màn hình */}
      {modalChart &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setModalChart(null)}
          >
            <div
              id="stock-pepb-modal-container"
              className="relative flex w-full max-w-5xl flex-col rounded-3xl border border-white/20 bg-[#161a23] p-5 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                    <Maximize2 className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[#F0F3F6]">
                      {modalChart === 'PE'
                        ? `Định Giá P/E Lịch Sử - ${symbol}`
                        : `Định Giá P/B Lịch Sử - ${symbol}`}
                    </h3>
                    <p className="text-xs text-[#9EACB9]">
                      Giai đoạn: {fromDate ? ymdToDmy(fromDate) : ''} →{' '}
                      {toDate ? ymdToDmy(toDate) : ''} ({periodLabel})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleModalDownload}
                    className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#F0F3F6] hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    <span className="hidden sm:inline">Tải về PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalChart(null)}
                    className="flex size-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#9EACB9] hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                    title="Đóng (Esc)"
                    aria-label="Đóng"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>

              <SingleValuationBandCard
                symbol={symbol}
                type={modalChart}
                points={modalChart === 'PE' ? pePoints : pbPoints}
                stats={modalChart === 'PE' ? peStats : pbStats}
                hasOutliers={modalChart === 'PE' ? hasPeOutliers : false}
                filterOutliers={modalChart === 'PE' ? filterPeOutliers : false}
                onToggleFilterOutliers={
                  modalChart === 'PE'
                    ? () => setFilterPeOutliers((prev) => !prev)
                    : undefined
                }
                isModal={true}
                periodLabel={periodLabel}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
