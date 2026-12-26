'use client'

import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import {
  X,
  Download,
  TrendingUp,
  TrendingDown,
  Layers,
  GitCompare,
  ArrowUpRight,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CommodityHistoryPayload } from '@/lib/commodities-config'

interface CommodityCorrelationModalProps {
  symbol: string | null
  initialName?: string
  unit?: string
  beneficiaryStocks?: string[]
  costPressureStocks?: string[]
  impactNote?: string
  onClose: () => void
}

const RANGES = [
  { key: '1m', label: '1T' },
  { key: '3m', label: '3T' },
  { key: '6m', label: '6T' },
  { key: '1y', label: '1N' },
  { key: '3y', label: '3N' },
  { key: '5y', label: '5N' },
  { key: '10y', label: '10N' },
]

function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return '—'
  if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 1 })
  if (Math.abs(v) >= 10) return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return v.toLocaleString('en-US', { maximumFractionDigits: 3 })
}

export function CommodityCorrelationModal({
  symbol,
  initialName,
  unit,
  beneficiaryStocks = [],
  costPressureStocks = [],
  impactNote,
  onClose,
}: CommodityCorrelationModalProps) {
  const [range, setRange] = useState<string>('1y')
  const [overlayTicker, setOverlayTicker] = useState<string | null>(null)
  const [data, setData] = useState<CommodityHistoryPayload | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [mounted, setMounted] = useState(false)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [size, setSize] = useState({ width: 840, height: 370 })

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', handleKey)
    }
  }, [onClose])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth || 840
      setSize({ width: w, height: w < 520 ? 290 : 370 })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!symbol) return
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setHoverIdx(null)

    const params = new URLSearchParams({ symbol, range })
    if (overlayTicker) params.set('overlay', overlayTicker)

    fetch(`/api/market/commodity-history?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return
        if (json.success && json.data) {
          setData(json.data)
        } else {
          setError(json.error || 'Chưa có lịch sử giá cho mặt hàng này.')
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setError('Lỗi kết nối khi tải lịch sử giá hàng hóa.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [symbol, range, overlayTicker])

  const effectiveBeneficiaries = data?.beneficiaryStocks?.length ? data.beneficiaryStocks : beneficiaryStocks
  const effectivePressures = data?.costPressureStocks?.length ? data.costPressureStocks : costPressureStocks
  const effectiveNote = data?.impactNote || impactNote
  const allRelatedStocks = useMemo(
    () => Array.from(new Set([...effectiveBeneficiaries, ...effectivePressures])),
    [effectiveBeneficiaries, effectivePressures]
  )

  const points = data?.points || []
  const overlay = data?.overlay || null
  const isOverlayMode = Boolean(overlay && overlay.points.length >= 2 && points.length >= 2)

  // Khớp chuỗi overlay theo từng ngày của hàng hóa (last-known value)
  const alignedData = useMemo(() => {
    if (!points.length) return null
    const baseP = points[0].price || 1
    const overlayPts = overlay?.points || []
    let oIdx = 0
    const rows = points.map((pt) => {
      const comPct = Number((((pt.price - baseP) / baseP) * 100).toFixed(2))
      let ovPct: number | null = null
      let ovPrice: number | null = null
      if (overlayPts.length >= 2) {
        while (oIdx + 1 < overlayPts.length && overlayPts[oIdx + 1].ymd <= pt.ymd) {
          oIdx++
        }
        if (overlayPts[oIdx] && overlayPts[oIdx].ymd <= pt.ymd) {
          ovPct = overlayPts[oIdx].pctFromStart
          ovPrice = overlayPts[oIdx].price
        }
      }
      return {
        ...pt,
        comPct,
        ovPct,
        ovPrice,
      }
    })
    return rows
  }, [points, overlay])

  const padL = 56
  const padR = 54
  const padT = 24
  const padB = 34
  const plotW = Math.max(20, size.width - padL - padR)
  const plotH = Math.max(20, size.height - padT - padB)

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !alignedData || alignedData.length === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.max(1, window.devicePixelRatio || 2)
    canvas.width = size.width * dpr
    canvas.height = size.height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    ctx.fillStyle = '#11151d'
    ctx.fillRect(0, 0, size.width, size.height)

    const values: number[] = []
    for (const r of alignedData) {
      if (isOverlayMode) {
        values.push(r.comPct)
        if (r.ovPct != null) values.push(r.ovPct)
      } else {
        values.push(r.price)
      }
    }

    const rawMin = Math.min(...values)
    const rawMax = Math.max(...values)
    const span = Math.max(0.01, rawMax - rawMin)
    const yMin = isOverlayMode ? rawMin - span * 0.1 : Math.max(0, rawMin - span * 0.1)
    const yMax = rawMax + span * 0.1

    const getX = (i: number) =>
      alignedData.length <= 1 ? padL + plotW / 2 : padL + (i / (alignedData.length - 1)) * plotW
    const getY = (val: number) => padT + plotH - ((val - yMin) / Math.max(0.001, yMax - yMin)) * plotH

    // Grid ngang
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 1
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace'
    ctx.fillStyle = '#7b8794'
    ctx.textAlign = 'right'

    for (let i = 0; i <= 5; i++) {
      const val = yMin + ((yMax - yMin) / 5) * i
      const y = getY(val)
      ctx.beginPath()
      ctx.moveTo(padL, y)
      ctx.lineTo(size.width - padR, y)
      ctx.stroke()
      const label = isOverlayMode ? `${val > 0 ? '+' : ''}${val.toFixed(0)}%` : fmtPrice(val)
      ctx.fillText(label, padL - 8, y + 3.5)
    }

    // Đường tham chiếu 0% (Overlay) hoặc đường Trung bình (Raw)
    if (isOverlayMode && yMin < 0 && yMax > 0) {
      const y0 = getY(0)
      ctx.save()
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(padL, y0)
      ctx.lineTo(size.width - padR, y0)
      ctx.stroke()
      ctx.restore()
    } else if (!isOverlayMode && data?.avgPrice != null) {
      const yAvg = getY(data.avgPrice)
      ctx.save()
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)'
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(padL, yAvg)
      ctx.lineTo(size.width - padR, yAvg)
      ctx.stroke()
      ctx.fillStyle = '#f59e0b'
      ctx.textAlign = 'left'
      ctx.fillText(`TB ${fmtPrice(data.avgPrice)}`, size.width - padR + 6, yAvg + 3.5)
      ctx.restore()
    }

    // Trục X
    ctx.fillStyle = '#7b8794'
    ctx.textAlign = 'center'
    const xTicks = Math.min(6, alignedData.length)
    for (let i = 0; i < xTicks; i++) {
      const idx = xTicks <= 1 ? 0 : Math.round((i / (xTicks - 1)) * (alignedData.length - 1))
      const pt = alignedData[idx]
      const x = getX(idx)
      const lbl = range === '3y' || range === '5y' || range === '10y' ? pt.date.slice(3) : pt.date.slice(0, 5)
      ctx.fillText(lbl, x, size.height - 12)
    }

    // Đường chính: Hàng hóa (Vàng hổ phách)
    const isUp = (data?.changePercent ?? 0) >= 0
    const mainColor = isOverlayMode ? '#f59e0b' : isUp ? '#10b981' : '#f43f5e'

    if (!isOverlayMode && alignedData.length > 1) {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH)
      grad.addColorStop(0, isUp ? 'rgba(16,185,129,0.26)' : 'rgba(244,63,94,0.24)')
      grad.addColorStop(1, 'rgba(17,21,29,0.01)')
      ctx.beginPath()
      ctx.moveTo(getX(0), padT + plotH)
      for (let i = 0; i < alignedData.length; i++) {
        ctx.lineTo(getX(i), getY(alignedData[i].price))
      }
      ctx.lineTo(getX(alignedData.length - 1), padT + plotH)
      ctx.closePath()
      ctx.fillStyle = grad
      ctx.fill()
    }

    ctx.beginPath()
    for (let i = 0; i < alignedData.length; i++) {
      const x = getX(i)
      const y = getY(isOverlayMode ? alignedData[i].comPct : alignedData[i].price)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = mainColor
    ctx.lineWidth = 2.2
    ctx.lineJoin = 'round'
    ctx.stroke()

    // Đường phụ: Cổ phiếu VN Overlay (Xanh Cyan)
    if (isOverlayMode) {
      ctx.beginPath()
      let started = false
      for (let i = 0; i < alignedData.length; i++) {
        const v = alignedData[i].ovPct
        if (v == null) continue
        const x = getX(i)
        const y = getY(v)
        if (!started) {
          ctx.moveTo(x, y)
          started = true
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 2.2
      ctx.lineJoin = 'round'
      ctx.stroke()
    }

    // Hover crosshair
    if (hoverIdx != null && alignedData[hoverIdx]) {
      const row = alignedData[hoverIdx]
      const hx = getX(hoverIdx)
      const hy = getY(isOverlayMode ? row.comPct : row.price)
      ctx.save()
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(hx, padT)
      ctx.lineTo(hx, padT + plotH)
      ctx.stroke()
      ctx.restore()

      ctx.beginPath()
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2)
      ctx.fillStyle = mainColor
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.5
      ctx.stroke()

      if (isOverlayMode && row.ovPct != null) {
        const oy = getY(row.ovPct)
        ctx.beginPath()
        ctx.arc(hx, oy, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#38bdf8'
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }

    // Watermark nhẹ
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.font = 'bold 10px Inter, system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('dulieudautu.com', size.width - padR - 4, padT + plotH - 8)
  }, [alignedData, data, hoverIdx, isOverlayMode, plotH, plotW, range, size.height, size.width])

  useEffect(() => {
    drawChart()
  }, [drawChart])

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!alignedData || alignedData.length === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    if (x < padL || x > size.width - padR) {
      setHoverIdx(null)
      return
    }
    const ratio = (x - padL) / plotW
    const idx = Math.max(0, Math.min(alignedData.length - 1, Math.round(ratio * (alignedData.length - 1))))
    setHoverIdx(idx)
  }

  const handleExportPng = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = `hang-hoa-${(symbol || 'chart').replace(/[^a-zA-Z0-9_-]/g, '_')}${overlayTicker ? `-vs-${overlayTicker}` : ''}.png`
    link.click()
  }

  const activeRow = hoverIdx != null && alignedData ? alignedData[hoverIdx] : null

  if (!symbol || !mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-5xl flex-col rounded-2xl border border-white/15 bg-[#151922] shadow-2xl max-h-[93vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 p-4 sm:px-6">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
                <Layers className="size-4" />
              </span>
              <h3 className="text-base sm:text-lg font-extrabold text-white truncate">
                {data?.name || initialName || symbol}
              </h3>
              <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                {data?.ticker || symbol}
              </span>
              {(data?.unit || unit) && (
                <span className="text-xs text-[#9EACB9]">· Đơn vị: {data?.unit || unit}</span>
              )}
            </div>
            {effectiveNote && (
              <p className="text-xs text-[#9EACB9] leading-relaxed max-w-3xl">{effectiveNote}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPng}
              disabled={!alignedData?.length}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#F0F3F6] hover:bg-white/15 disabled:opacity-40 cursor-pointer"
            >
              <Download className="size-3.5" />
              <span className="hidden sm:inline">Tải PNG</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex size-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#9EACB9] hover:bg-white/15 hover:text-white cursor-pointer"
              aria-label="Đóng"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Controls: Range + VN Stock Overlay */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#12151d] px-4 py-3 sm:px-6">
          {/* Range Pills */}
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#181d28] p-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer',
                  range === r.key
                    ? 'bg-amber-500 text-black shadow-xs'
                    : 'text-[#9EACB9] hover:text-white'
                )}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* VN Stock Correlation Overlay Pills */}
          {allRelatedStocks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 mr-1">
                <GitCompare className="size-3.5" />
                <span>Chồng giá CP VN:</span>
              </span>
              {overlayTicker && (
                <button
                  type="button"
                  onClick={() => setOverlayTicker(null)}
                  className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-[#9EACB9] hover:text-white cursor-pointer"
                >
                  Tắt chồng
                </button>
              )}
              {allRelatedStocks.slice(0, 8).map((sym) => {
                const isBeneficiary = effectiveBeneficiaries.includes(sym)
                const active = overlayTicker === sym
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setOverlayTicker(active ? null : sym)}
                    className={cn(
                      'rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold transition-all cursor-pointer',
                      active
                        ? 'border-sky-400 bg-sky-500 text-black shadow-xs'
                        : isBeneficiary
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    )}
                    title={
                      isBeneficiary
                        ? `${sym}: Hưởng lợi khi giá hàng hóa tăng (bấm để chồng tương quan %)`
                        : `${sym}: Chi phí đầu vào nhạy với hàng hóa này (bấm để chồng tương quan %)`
                    }
                  >
                    {sym}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Summary KPI Bar */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 px-4 pt-4 sm:px-6">
            <div className="rounded-xl border border-white/8 bg-[#11151d] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8B98A5]">Giá gần nhất</div>
              <div className="mt-0.5 font-mono text-sm font-black text-white">
                {fmtPrice(data.currentPrice)}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#11151d] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8B98A5]">Biến động kỳ</div>
              <div
                className={cn(
                  'mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-black',
                  data.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                )}
              >
                {data.changePercent >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                <span>
                  {data.changePercent > 0 ? '+' : ''}
                  {data.changePercent.toFixed(2)}%
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#11151d] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8B98A5]">Thấp – Cao kỳ</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-[#F0F3F6]">
                {fmtPrice(data.minPrice)} – {fmtPrice(data.maxPrice)}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#11151d] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8B98A5]">Trung bình / Phân vị</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-amber-300">
                {fmtPrice(data.avgPrice)}
                {data.percentile != null ? ` · P${data.percentile}` : ''}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#11151d] px-3 py-2 col-span-2 sm:col-span-1">
              <div className="text-[10px] uppercase tracking-wider text-[#8B98A5]">
                {overlay ? `Cổ phiếu ${overlay.ticker}` : 'Khoảng ngày'}
              </div>
              {overlay ? (
                <div className="mt-0.5 flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'font-mono text-sm font-black',
                      overlay.changePercent >= 0 ? 'text-sky-400' : 'text-rose-400'
                    )}
                  >
                    {overlay.changePercent > 0 ? '+' : ''}
                    {overlay.changePercent.toFixed(1)}%
                  </span>
                  <Link
                    href={`/stock/${overlay.ticker}`}
                    className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-sky-400 hover:underline"
                  >
                    <span>Xem mã</span>
                    <ArrowUpRight className="size-3" />
                  </Link>
                </div>
              ) : (
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#9EACB9]">
                  {data.firstDate} → {data.lastDate}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Canvas Chart */}
        <div className="p-4 sm:px-6 sm:pb-6">
          <div
            ref={containerRef}
            className="relative rounded-xl border border-white/10 bg-[#11151d] overflow-hidden min-h-[290px] sm:min-h-[370px]"
          >
            {loading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#11151d]/85 text-xs text-[#9EACB9]">
                <Loader2 className="size-5 animate-spin text-amber-400" />
                <span>Đang tải lịch sử giá {symbol}...</span>
              </div>
            )}

            {error && !loading ? (
              <div className="flex h-[320px] flex-col items-center justify-center gap-2 p-6 text-center text-xs text-amber-300">
                <AlertCircle className="size-6 text-amber-400" />
                <p>{error}</p>
              </div>
            ) : (
              <>
                <canvas
                  ref={canvasRef}
                  style={{ width: size.width, height: size.height }}
                  onMouseMove={handleMouseMove}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="block cursor-crosshair"
                />

                {/* Legend khi bật chế độ Overlay */}
                {isOverlayMode && overlay && (
                  <div className="pointer-events-none absolute left-16 top-3 flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#151922]/90 px-2.5 py-1 text-[11px] font-semibold">
                    <span className="flex items-center gap-1.5 text-amber-300">
                      <span className="h-0.5 w-3 bg-amber-400" />
                      {data?.ticker} (% đổi)
                    </span>
                    <span className="flex items-center gap-1.5 text-sky-300">
                      <span className="h-0.5 w-3 bg-sky-400" />
                      {overlay.ticker} (% đổi)
                    </span>
                  </div>
                )}

                {/* Hover Tooltip */}
                {activeRow && (
                  <div className="pointer-events-none absolute right-4 top-3 rounded-xl border border-white/15 bg-[#151922]/95 px-3 py-2 text-[11px] shadow-xl space-y-1">
                    <div className="font-mono font-bold text-[#9EACB9]">{activeRow.date}</div>
                    <div className="flex items-center justify-between gap-4 font-mono">
                      <span className="text-amber-300 font-semibold">{data?.ticker}:</span>
                      <span className="text-white font-bold">
                        {fmtPrice(activeRow.price)} {isOverlayMode ? `(${activeRow.comPct > 0 ? '+' : ''}${activeRow.comPct}%)` : ''}
                      </span>
                    </div>
                    {isOverlayMode && activeRow.ovPct != null && overlay && (
                      <div className="flex items-center justify-between gap-4 font-mono">
                        <span className="text-sky-300 font-semibold">{overlay.ticker}:</span>
                        <span className="text-white font-bold">
                          {activeRow.ovPrice != null ? `${fmtPrice(activeRow.ovPrice)} k₫ ` : ''}
                          ({activeRow.ovPct > 0 ? '+' : ''}
                          {activeRow.ovPct}%)
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
