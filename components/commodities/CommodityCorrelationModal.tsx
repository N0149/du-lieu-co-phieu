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
  Activity,
  Info,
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
  initialOverlayTicker?: string | null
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

const LAG_OPTIONS = [
  { months: 0, label: 'Cùng kỳ' },
  { months: 1, label: 'CP trễ 1T' },
  { months: 3, label: 'CP trễ 3T' },
]

function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return '—'
  if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 1 })
  if (Math.abs(v) >= 10) return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return v.toLocaleString('en-US', { maximumFractionDigits: 3 })
}

function addDaysYmd(ymd: string, days: number): string {
  if (days === 0) return ymd
  const ms = Date.parse(`${ymd}T00:00:00Z`)
  if (!Number.isFinite(ms)) return ymd
  return new Date(ms + days * 86400 * 1000).toISOString().slice(0, 10)
}

function calcPearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length)
  if (n < 8) return null
  let sumX = 0
  let sumY = 0
  for (let i = 0; i < n; i++) {
    sumX += xs[i]
    sumY += ys[i]
  }
  const meanX = sumX / n
  const meanY = sumY / n
  let num = 0
  let denX = 0
  let denY = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX
    const dy = ys[i] - meanY
    num += dx * dy
    denX += dx * dx
    denY += dy * dy
  }
  const denom = Math.sqrt(denX * denY)
  if (!Number.isFinite(denom) || denom <= 1e-9) return null
  return Math.max(-1, Math.min(1, num / denom))
}

function describePearson(r: number): { label: string; cls: string } {
  if (r >= 0.65) return { label: 'Đồng biến mạnh', cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' }
  if (r >= 0.35) return { label: 'Đồng biến vừa', cls: 'border-sky-500/35 bg-sky-500/15 text-sky-300' }
  if (r > -0.35) return { label: 'Ít tương quan', cls: 'border-white/15 bg-white/5 text-[#9EACB9]' }
  if (r > -0.65) return { label: 'Nghịch biến vừa', cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300' }
  return { label: 'Nghịch biến mạnh', cls: 'border-rose-500/35 bg-rose-500/15 text-rose-300' }
}

export function CommodityCorrelationModal({
  symbol,
  initialName,
  unit,
  beneficiaryStocks = [],
  costPressureStocks = [],
  impactNote,
  initialOverlayTicker = null,
  onClose,
}: CommodityCorrelationModalProps) {
  const normalizedInitialOverlay = initialOverlayTicker?.trim().toUpperCase() || null
  const [range, setRange] = useState<string>('1y')
  const [overlayTicker, setOverlayTicker] = useState<string | null>(normalizedInitialOverlay)
  const [customTickerInput, setCustomTickerInput] = useState<string>('')
  const [lagMonths, setLagMonths] = useState<number>(0)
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

  // Reset trạng thái chồng CP khi đổi mặt hàng (giữ initialOverlayTicker nếu mở từ trang cổ phiếu)
  useEffect(() => {
    setOverlayTicker(normalizedInitialOverlay)
    setLagMonths(0)
    setCustomTickerInput('')
  }, [symbol, normalizedInitialOverlay])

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

  // Gắn ResizeObserver sau khi portal đã mount (tránh lỗi containerRef.current === null ở lần render đầu)
  useEffect(() => {
    if (!mounted || !symbol) return
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const w = Math.max(260, el.clientWidth || 840)
      setSize({ width: w, height: w < 520 ? 290 : 370 })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [mounted, symbol])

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

  // Khớp chuỗi overlay theo từng ngày của hàng hóa (hỗ trợ độ trễ 0T/1T/3T, đồng bộ mốc 0% chung & không vẽ ngang quá ngày cuối của CP)
  const { alignedData, pearsonR, commonStartDate, commonOverlayChangePct, isRebasedOverlay } = useMemo(() => {
    if (!points.length) {
      return {
        alignedData: null,
        pearsonR: null as number | null,
        commonStartDate: null as string | null,
        commonOverlayChangePct: null as number | null,
        isRebasedOverlay: false,
      }
    }

    const overlayPts = overlay?.points || []
    const hasOverlay = overlayPts.length >= 2
    const lagDays = hasOverlay ? lagMonths * 30 : 0
    const firstOvYmd = hasOverlay ? overlayPts[0].ymd : ''
    const lastOvYmd = hasOverlay ? overlayPts[overlayPts.length - 1].ymd : ''

    let oIdx = 0
    const rawRows = points.map((pt) => {
      let ovPrice: number | null = null
      let ovDate: string | null = null
      if (hasOverlay) {
        const targetYmd = addDaysYmd(pt.ymd, lagDays)
        // Không kéo ngang dữ liệu nếu vượt quá ngày giao dịch thực cuối cùng của cổ phiếu (+5 ngày dung sai cuối tuần)
        const maxAllowedYmd = addDaysYmd(lastOvYmd, 5)
        if (targetYmd >= firstOvYmd && targetYmd <= maxAllowedYmd) {
          while (oIdx + 1 < overlayPts.length && overlayPts[oIdx + 1].ymd <= targetYmd) {
            oIdx++
          }
          if (overlayPts[oIdx] && overlayPts[oIdx].ymd <= targetYmd) {
            ovPrice = overlayPts[oIdx].price
            ovDate = overlayPts[oIdx].date
          }
        }
      }
      return { ...pt, ovPrice, ovDate }
    })

    // Tìm điểm giao chung đầu tiên để chuẩn hóa mốc 0% công bằng cho cả 2 đường
    const firstCommon = hasOverlay ? rawRows.find((r) => r.ovPrice != null && r.ovPrice > 0) : null
    const baseComPrice = firstCommon ? firstCommon.price : points[0].price || 1
    const baseOvPrice = firstCommon?.ovPrice || 1

    const xs: number[] = []
    const ys: number[] = []
    let lastOvPct: number | null = null

    const rows = rawRows.map((r) => {
      const comPct = Number((((r.price - baseComPrice) / baseComPrice) * 100).toFixed(2))
      const ovPct =
        r.ovPrice != null && baseOvPrice > 0
          ? Number((((r.ovPrice - baseOvPrice) / baseOvPrice) * 100).toFixed(2))
          : null

      if (ovPct != null) {
        xs.push(r.price)
        ys.push(r.ovPrice!)
        lastOvPct = ovPct
      }

      return {
        ...r,
        comPct,
        ovPct,
      }
    })

    const isRebased = Boolean(
      firstCommon &&
        points[0] &&
        Date.parse(`${firstCommon.ymd}T00:00:00Z`) - Date.parse(`${points[0].ymd}T00:00:00Z`) > 30 * 86400 * 1000
    )

    return {
      alignedData: rows,
      pearsonR: hasOverlay ? calcPearson(xs, ys) : null,
      commonStartDate: firstCommon ? firstCommon.date : null,
      commonOverlayChangePct: lastOvPct,
      isRebasedOverlay: isRebased,
    }
  }, [points, overlay, lagMonths])

  const isCompact = size.width < 520
  const padL = isCompact ? 54 : 66
  const padR = isOverlayMode ? (isCompact ? 16 : 24) : isCompact ? 68 : 86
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
    ctx.font = `${isCompact ? '9.5px' : '10.5px'} ui-monospace, SFMono-Regular, monospace`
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
      ctx.fillText(label, padL - 7, y + 3.5)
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
      ctx.fillText(`TB ${fmtPrice(data.avgPrice)}`, size.width - padR + 5, yAvg + 3.5)
      ctx.restore()
    }

    // Trục X
    ctx.fillStyle = '#7b8794'
    ctx.textAlign = 'center'
    const xTicks = Math.min(isCompact ? 4 : 6, alignedData.length)
    for (let i = 0; i < xTicks; i++) {
      const idx = xTicks <= 1 ? 0 : Math.round((i / (xTicks - 1)) * (alignedData.length - 1))
      const pt = alignedData[idx]
      const x = getX(idx)
      const lbl = range === '3y' || range === '5y' || range === '10y' ? pt.date.slice(3) : pt.date.slice(0, 5)
      ctx.fillText(lbl, x, size.height - 12)
    }

    // Đường chính: Hàng hóa (Vàng hổ phách khi overlay, Xanh/Đỏ khi raw)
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
        if (v == null) {
          started = false
          continue
        }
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
  }, [alignedData, data, hoverIdx, isCompact, isOverlayMode, padL, padR, plotH, plotW, range, size.height, size.width])

  useEffect(() => {
    drawChart()
  }, [drawChart])

  const updateHoverByClientX = (clientX: number, rect: DOMRect) => {
    if (!alignedData || alignedData.length === 0) return
    const x = clientX - rect.left
    if (x < padL || x > size.width - padR) {
      setHoverIdx(null)
      return
    }
    const ratio = (x - padL) / plotW
    const idx = Math.max(0, Math.min(alignedData.length - 1, Math.round(ratio * (alignedData.length - 1))))
    setHoverIdx(idx)
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    updateHoverByClientX(e.clientX, e.currentTarget.getBoundingClientRect())
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const touch = e.touches[0]
    if (!touch) return
    updateHoverByClientX(touch.clientX, e.currentTarget.getBoundingClientRect())
  }

  const handleCustomTickerSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = customTickerInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (clean.length >= 2 && clean.length <= 5) {
      setOverlayTicker(clean)
      setCustomTickerInput('')
    }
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
  const pearsonMeta = pearsonR != null ? describePearson(pearsonR) : null

  if (!symbol || !mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-2.5 sm:p-5 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-5xl flex-col rounded-2xl border border-white/15 bg-[#151922] shadow-2xl max-h-[94vh] overflow-y-auto"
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
              {data?.frequency === 'weekly' && (
                <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                  Dữ liệu tuần
                </span>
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

        {/* Controls: Range + VN Stock Overlay + Custom Ticker + Lag */}
        <div className="flex flex-col gap-2.5 border-b border-white/8 bg-[#12151d] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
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

            {/* Pearson Correlation & Lag Controls khi đang bật Overlay */}
            {isOverlayMode && overlay && (
              <div className="flex flex-wrap items-center gap-2">
                {pearsonR != null && pearsonMeta && (
                  <div
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold',
                      pearsonMeta.cls
                    )}
                    title="Hệ số tương quan Pearson (r từ -1 đến +1) đo mức độ đồng biến/nghịch biến giữa giá hàng hóa và cổ phiếu"
                  >
                    <Activity className="size-3.5" />
                    <span className="font-mono">
                      r = {pearsonR > 0 ? '+' : ''}
                      {pearsonR.toFixed(2)}
                    </span>
                    <span>· {pearsonMeta.label}</span>
                  </div>
                )}

                <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#181d28] p-0.5">
                  {LAG_OPTIONS.map((opt) => (
                    <button
                      key={opt.months}
                      type="button"
                      onClick={() => setLagMonths(opt.months)}
                      className={cn(
                        'rounded-md px-2 py-1 text-[10.5px] font-bold transition-colors cursor-pointer',
                        lagMonths === opt.months
                          ? 'bg-sky-500 text-black'
                          : 'text-[#9EACB9] hover:text-white'
                      )}
                      title={
                        opt.months === 0
                          ? 'So sánh giá hàng hóa và cổ phiếu cùng ngày'
                          : `Dịch đường giá cổ phiếu sớm lại ${opt.months} tháng để kiểm tra độ trễ phản ánh vào lợi nhuận/giá CP`
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* VN Stock Correlation Overlay Pills + Custom Ticker */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 mr-0.5">
              <GitCompare className="size-3.5" />
              <span>Chồng giá CP VN:</span>
            </span>
            {overlayTicker && (
              <button
                type="button"
                onClick={() => {
                  setOverlayTicker(null)
                  setLagMonths(0)
                }}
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
            {overlayTicker && !allRelatedStocks.includes(overlayTicker) && (
              <button
                type="button"
                onClick={() => setOverlayTicker(null)}
                className="rounded-md border border-sky-400 bg-sky-500 px-2 py-0.5 font-mono text-[11px] font-bold text-black cursor-pointer"
              >
                {overlayTicker} ×
              </button>
            )}

            <form onSubmit={handleCustomTickerSubmit} className="inline-flex items-center gap-1 ml-1">
              <input
                type="text"
                value={customTickerInput}
                onChange={(e) => setCustomTickerInput(e.target.value.toUpperCase().slice(0, 5))}
                placeholder="+ Mã khác"
                className="w-20 rounded-md border border-white/12 bg-[#10131a] px-2 py-0.5 font-mono text-[11px] text-white placeholder-[#64748b] focus:border-sky-400 focus:outline-none"
              />
              {customTickerInput.trim().length >= 2 && (
                <button
                  type="submit"
                  className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10.5px] font-bold text-sky-300 hover:bg-sky-500 hover:text-black cursor-pointer"
                >
                  Chồng
                </button>
              )}
            </form>
          </div>

          {/* Cảnh báo nếu mã cổ phiếu chọn chồng không có đủ dữ liệu hoặc bị cắt ngắn mốc chung */}
          {overlayTicker && !loading && data?.overlayError && (
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{data.overlayError}</span>
            </div>
          )}
          {isOverlayMode && isRebasedOverlay && commonStartDate && (
            <div className="flex items-center gap-1.5 rounded-lg border border-sky-500/25 bg-sky-500/[0.07] px-3 py-1 text-[11px] text-sky-200/90">
              <Info className="size-3.5 shrink-0 text-sky-400" />
              <span>
                Dữ liệu cổ phiếu {overlay?.ticker} bắt đầu từ <strong>{commonStartDate}</strong> — mốc 0% của cả 2 đường được đồng bộ lại tại ngày này để so sánh chính xác.
              </span>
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
                      (commonOverlayChangePct ?? overlay.changePercent) >= 0 ? 'text-sky-400' : 'text-rose-400'
                    )}
                  >
                    {(commonOverlayChangePct ?? overlay.changePercent) > 0 ? '+' : ''}
                    {(commonOverlayChangePct ?? overlay.changePercent).toFixed(1)}%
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
                  onTouchStart={handleTouchMove}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={() => setHoverIdx(null)}
                  className="block cursor-crosshair touch-pan-y"
                />

                {/* Legend khi bật chế độ Overlay */}
                {isOverlayMode && overlay && (
                  <div className="pointer-events-none absolute left-14 sm:left-16 top-3 flex flex-wrap items-center gap-2.5 rounded-lg border border-white/10 bg-[#151922]/90 px-2.5 py-1 text-[10.5px] sm:text-[11px] font-semibold">
                    <span className="flex items-center gap-1.5 text-amber-300">
                      <span className="h-0.5 w-3 bg-amber-400" />
                      {data?.ticker} (% đổi)
                    </span>
                    <span className="flex items-center gap-1.5 text-sky-300">
                      <span className="h-0.5 w-3 bg-sky-400" />
                      {overlay.ticker} (% đổi{lagMonths > 0 ? ` · +${lagMonths}T` : ''})
                    </span>
                  </div>
                )}

                {/* Hover Tooltip */}
                {activeRow && (
                  <div className="pointer-events-none absolute right-3 top-3 rounded-xl border border-white/15 bg-[#151922]/95 px-3 py-2 text-[11px] shadow-xl space-y-1">
                    <div className="font-mono font-bold text-[#9EACB9]">{activeRow.date}</div>
                    <div className="flex items-center justify-between gap-4 font-mono">
                      <span className="text-amber-300 font-semibold">{data?.ticker}:</span>
                      <span className="text-white font-bold">
                        {fmtPrice(activeRow.price)}{' '}
                        {isOverlayMode ? `(${activeRow.comPct > 0 ? '+' : ''}${activeRow.comPct}%)` : ''}
                      </span>
                    </div>
                    {isOverlayMode && activeRow.ovPct != null && overlay && (
                      <div className="flex items-center justify-between gap-4 font-mono">
                        <span className="text-sky-300 font-semibold">
                          {overlay.ticker}
                          {lagMonths > 0 && activeRow.ovDate ? ` (${activeRow.ovDate.slice(0, 5)})` : ''}:
                        </span>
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
