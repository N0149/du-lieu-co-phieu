'use client'

import React, { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Check,
  Info,
} from 'lucide-react'
import type { RedFlagScanResult, RedFlagStatus, RedFlagCheckItem } from '@/lib/red-flag-scanner'
import { cn } from '@/lib/utils'

interface StockRedFlagScannerProps {
  result: RedFlagScanResult
  isVip?: boolean
  ktplRate?: number | null
}

function getStatusStyles(status: RedFlagStatus) {
  switch (status) {
    case 'pass':
      return {
        pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        cardBorder: 'border-emerald-500/25 bg-emerald-500/[0.03]',
        badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        metricText: 'text-emerald-700 dark:text-emerald-300',
        label: 'Đạt',
        hexAccent: '#10b981',
        hexBgDark: 'rgba(16, 185, 129, 0.10)',
        hexBorderDark: 'rgba(16, 185, 129, 0.35)',
        hexBgLight: 'rgba(16, 185, 129, 0.08)',
        hexBorderLight: 'rgba(16, 185, 129, 0.30)',
        symbol: '✓',
      }
    case 'warn':
      return {
        pill: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
        cardBorder: 'border-amber-500/30 bg-amber-500/[0.04]',
        badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        metricText: 'text-amber-700 dark:text-amber-300',
        label: 'Lưu ý',
        hexAccent: '#f59e0b',
        hexBgDark: 'rgba(245, 158, 11, 0.11)',
        hexBorderDark: 'rgba(245, 158, 11, 0.40)',
        hexBgLight: 'rgba(245, 158, 11, 0.09)',
        hexBorderLight: 'rgba(245, 158, 11, 0.35)',
        symbol: '!',
      }
    case 'fail':
      return {
        pill: 'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
        cardBorder: 'border-rose-500/35 bg-rose-500/[0.05]',
        badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
        metricText: 'text-rose-700 dark:text-rose-300',
        label: 'Cảnh báo',
        hexAccent: '#f43f5e',
        hexBgDark: 'rgba(244, 63, 94, 0.12)',
        hexBorderDark: 'rgba(244, 63, 94, 0.45)',
        hexBgLight: 'rgba(244, 63, 94, 0.08)',
        hexBorderLight: 'rgba(244, 63, 94, 0.35)',
        symbol: '✕',
      }
    default:
      return {
        pill: 'border-border bg-muted/50 text-muted-foreground',
        cardBorder: 'border-border/70 bg-muted/20',
        badge: 'bg-muted text-muted-foreground',
        metricText: 'text-muted-foreground',
        label: 'Thiếu DL',
        hexAccent: '#94a3b8',
        hexBgDark: 'rgba(148, 163, 184, 0.08)',
        hexBorderDark: 'rgba(148, 163, 184, 0.25)',
        hexBgLight: 'rgba(100, 116, 139, 0.07)',
        hexBorderLight: 'rgba(100, 116, 139, 0.25)',
        symbol: '–',
      }
  }
}

function StatusIcon({ status, className }: { status: RedFlagStatus; className?: string }) {
  if (status === 'pass') return <CheckCircle2 className={cn('text-emerald-500', className)} />
  if (status === 'warn') return <AlertTriangle className={cn('text-amber-500', className)} />
  if (status === 'fail') return <XCircle className={cn('text-rose-500', className)} />
  return <MinusCircle className={cn('text-muted-foreground', className)} />
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = ''
  let truncated = false

  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else if (lines.length < maxLines - 1) {
      if (current) lines.push(current)
      current = word
    } else {
      truncated = true
      if (!current) current = word
      break
    }
  }
  if (current && lines.length < maxLines) {
    let trimmed = current
    const suffix = truncated ? '…' : ''
    while (trimmed.length > 3 && ctx.measureText(trimmed + suffix).width > maxWidth) {
      trimmed = trimmed.slice(0, -1)
    }
    lines.push(truncated || trimmed !== current ? `${trimmed.replace(/[.,;:\s]+$/, '')}…` : trimmed)
  }
  return lines
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function exportRedFlagCardPng(result: RedFlagScanResult) {
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')

  const W = 1200
  const H = 740
  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)

  const fontSans = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

  // Background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H)
  if (isDark) {
    bgGrad.addColorStop(0, '#0b1120')
    bgGrad.addColorStop(1, '#111827')
  } else {
    bgGrad.addColorStop(0, '#f8fafc')
    bgGrad.addColorStop(1, '#eef2f7')
  }
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  // Outer card frame
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 24)
  ctx.fillStyle = isDark ? '#0f172a' : '#ffffff'
  ctx.fill()
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.20)' : 'rgba(15, 23, 42, 0.10)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const textPrimary = isDark ? '#f8fafc' : '#0f172a'
  const textSecondary = isDark ? '#94a3b8' : '#475569'
  const textMuted = isDark ? '#64748b' : '#64748b'

  // Header brand tag
  drawRoundedRect(ctx, 64, 58, 180, 28, 14)
  ctx.fillStyle = isDark ? 'rgba(59, 130, 246, 0.16)' : 'rgba(37, 99, 235, 0.10)'
  ctx.fill()
  ctx.font = `700 12px ${fontSans}`
  ctx.fillStyle = isDark ? '#60a5fa' : '#2563eb'
  ctx.fillText('DULIEUDAUTU.COM', 82, 76)

  // Subtitle right of brand
  ctx.font = `600 13px ${fontSans}`
  ctx.fillStyle = textSecondary
  const typeLabel =
    result.companyType === 'bank'
      ? 'Chuẩn kiểm tra Ngân hàng'
      : result.companyType === 'securities'
      ? 'Chuẩn kiểm tra Chứng khoán'
      : result.companyType === 'insurance'
      ? 'Chuẩn kiểm tra Bảo hiểm'
      : 'Kiểm tra 6 Cờ Rủi ro Cổ đông (BCTC)'
  ctx.fillText(`•  ${typeLabel}`, 256, 76)

  // Ticker + Company name
  ctx.font = `800 40px ${fontSans}`
  ctx.fillStyle = textPrimary
  ctx.fillText(result.ticker, 64, 134)

  const tickerWidth = ctx.measureText(result.ticker).width
  ctx.font = `600 19px ${fontSans}`
  ctx.fillStyle = textSecondary
  const companyTrunc =
    result.companyName.length > 46
      ? `${result.companyName.slice(0, 45)}…`
      : result.companyName
  ctx.fillText(companyTrunc, 64 + tickerWidth + 18, 128)

  ctx.font = `500 13px ${fontSans}`
  ctx.fillStyle = textMuted
  const metaLine = [
    result.sector || null,
    result.periodLabel ? `Dữ liệu BCTC mới nhất: ${result.periodLabel}` : null,
  ]
    .filter(Boolean)
    .join('  •  ')
  ctx.fillText(metaLine, 64, 158)

  // Overall status badge (top right)
  const overallColor =
    result.overallLevel === 'safe'
      ? { fg: '#10b981', bg: isDark ? 'rgba(16,185,129,0.16)' : 'rgba(16,185,129,0.12)', bd: 'rgba(16,185,129,0.45)' }
      : result.overallLevel === 'caution'
      ? { fg: '#f59e0b', bg: isDark ? 'rgba(245,158,11,0.16)' : 'rgba(245,158,11,0.12)', bd: 'rgba(245,158,11,0.45)' }
      : { fg: '#f43f5e', bg: isDark ? 'rgba(244,63,94,0.16)' : 'rgba(244,63,94,0.12)', bd: 'rgba(244,63,94,0.45)' }

  ctx.font = `800 16px ${fontSans}`
  const badgeText = result.overallLabel.toUpperCase()
  const badgeW = Math.max(220, ctx.measureText(badgeText).width + 44)
  const badgeX = W - 64 - badgeW
  drawRoundedRect(ctx, badgeX, 66, badgeW, 44, 14)
  ctx.fillStyle = overallColor.bg
  ctx.fill()
  ctx.strokeStyle = overallColor.bd
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.fillStyle = overallColor.fg
  ctx.textAlign = 'center'
  ctx.fillText(badgeText, badgeX + badgeW / 2, 94)
  ctx.textAlign = 'left'

  // Mini summary counts under badge
  ctx.font = `600 12.5px ${fontSans}`
  ctx.fillStyle = textSecondary
  ctx.textAlign = 'right'
  ctx.fillText(
    `✓ ${result.passCount} Đạt   •   ! ${result.warnCount} Lưu ý   •   ✕ ${result.failCount} Cảnh báo`,
    W - 64,
    132
  )
  ctx.textAlign = 'left'

  // Divider
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.08)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(64, 180)
  ctx.lineTo(W - 64, 180)
  ctx.stroke()

  // 2x3 Grid of 6 check cards
  const cols = 3
  const gapX = 20
  const gapY = 20
  const startX = 64
  const startY = 202
  const cardW = (W - 128 - gapX * (cols - 1)) / cols
  const cardH = 212

  result.checks.slice(0, 6).forEach((chk: RedFlagCheckItem, idx: number) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const x = startX + col * (cardW + gapX)
    const y = startY + row * (cardH + gapY)
    const st = getStatusStyles(chk.status)

    drawRoundedRect(ctx, x, y, cardW, cardH, 16)
    ctx.fillStyle = isDark ? st.hexBgDark : st.hexBgLight
    ctx.fill()
    ctx.strokeStyle = isDark ? st.hexBorderDark : st.hexBorderLight
    ctx.lineWidth = 1.25
    ctx.stroke()

    // Status icon circle
    ctx.beginPath()
    ctx.arc(x + 26, y + 28, 12, 0, Math.PI * 2)
    ctx.fillStyle = st.hexAccent
    ctx.fill()
    ctx.font = `800 13px ${fontSans}`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.fillText(st.symbol, x + 26, y + 32.5)
    ctx.textAlign = 'left'

    // Status label pill top-right
    ctx.font = `700 11px ${fontSans}`
    const stLabel = st.label.toUpperCase()
    const stW = ctx.measureText(stLabel).width + 18
    drawRoundedRect(ctx, x + cardW - 16 - stW, y + 17, stW, 22, 8)
    ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.6)' : 'rgba(255, 255, 255, 0.85)'
    ctx.fill()
    ctx.fillStyle = st.hexAccent
    ctx.fillText(stLabel, x + cardW - 16 - stW + 9, y + 32)

    // Title
    ctx.font = `700 14.5px ${fontSans}`
    ctx.fillStyle = textPrimary
    const titleLines = wrapCanvasText(ctx, chk.title, cardW - 36, 2)
    titleLines.forEach((line, li) => {
      ctx.fillText(line, x + 18, y + 66 + li * 19)
    })

    // Metric display
    const metricY = y + (titleLines.length > 1 ? 114 : 98)
    ctx.font = `800 20px ${fontMono}`
    ctx.fillStyle = st.hexAccent
    ctx.fillText(chk.metricDisplay, x + 18, metricY)

    // Summary wrapped
    ctx.font = `500 12.5px ${fontSans}`
    ctx.fillStyle = textSecondary
    const sumLines = wrapCanvasText(ctx, chk.summary, cardW - 36, 3)
    sumLines.forEach((line, li) => {
      ctx.fillText(line, x + 18, metricY + 26 + li * 18)
    })
  })

  // Footer
  const today = new Date().toLocaleDateString('vi-VN')
  ctx.font = `500 12px ${fontSans}`
  ctx.fillStyle = textMuted
  ctx.fillText(
    `Kiểm tra tự động từ BCTC định kỳ (${today}) • Thông tin tham khảo, không phải khuyến nghị đầu tư`,
    64,
    H - 52
  )

  ctx.font = `700 13px ${fontMono}`
  ctx.fillStyle = isDark ? '#60a5fa' : '#2563eb'
  ctx.textAlign = 'right'
  ctx.fillText(`dulieudautu.com/stock/${result.ticker}`, W - 64, H - 52)
  ctx.textAlign = 'left'

  const link = document.createElement('a')
  link.download = `kiem-tra-rui-ro-${result.ticker.toLowerCase()}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function StockRedFlagScanner({
  result,
  isVip = false,
  ktplRate = null,
}: StockRedFlagScannerProps) {
  const [expanded, setExpanded] = useState(false)
  const [exported, setExported] = useState(false)

  const handleExport = (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      exportRedFlagCardPng(result)
      setExported(true)
      setTimeout(() => setExported(false), 2200)
    } catch (err) {
      console.error('Lỗi xuất ảnh thẻ kiểm tra rủi ro:', err)
    }
  }

  const headerBadgeClasses =
    result.overallLevel === 'safe'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : result.overallLevel === 'caution'
      ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300'
      : 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300'

  const OverallIcon =
    result.overallLevel === 'safe'
      ? ShieldCheck
      : result.overallLevel === 'caution'
      ? AlertTriangle
      : ShieldAlert

  const companyTypeText =
    result.companyType === 'bank'
      ? 'Bộ chuẩn Ngân hàng'
      : result.companyType === 'securities'
      ? 'Bộ chuẩn Chứng khoán'
      : result.companyType === 'insurance'
      ? 'Bộ chuẩn Bảo hiểm'
      : 'Bộ chuẩn BCTC'

  return (
    <div className="w-full rounded-2xl border border-border bg-card/95 shadow-xs overflow-hidden transition-all">
      {/* ── THANH TÓM TẮT SIÊU GỌN (1 DÒNG TRÊN DESKTOP) ── */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setExpanded((v) => !v)
          }
        }}
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 cursor-pointer hover:bg-muted/30 transition-colors select-none"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Nhãn tổng quan */}
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0',
              headerBadgeClasses
            )}
          >
            <OverallIcon className="size-3.5 shrink-0" />
            <span>Sức khỏe cổ đông: {result.overallLabel}</span>
          </span>

          {/* 6 pill mini cho biết nhanh tiêu chí nào Đạt / Lưu ý / Cờ đỏ */}
          <div className="flex flex-wrap items-center gap-1.5">
            {result.checks.map((chk) => {
              const st = getStatusStyles(chk.status)
              return (
                <span
                  key={chk.id}
                  title={`${chk.title}: ${chk.metricDisplay} — ${chk.summary}`}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight',
                    st.pill
                  )}
                >
                  <StatusIcon status={chk.status} className="size-3 shrink-0" />
                  <span>{chk.shortLabel}</span>
                </span>
              )
            })}
          </div>
        </div>

        {/* Cụm nút bên phải: Tải thẻ ảnh chia sẻ + Mở rộng / Thu gọn */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 px-2.5 py-1 text-[11.5px] font-semibold text-primary transition-colors cursor-pointer"
            title="Tải ảnh thẻ kiểm tra 6 cờ rủi ro (PNG độ nét cao) để lưu hoặc chia sẻ"
          >
            {exported ? (
              <>
                <Check className="size-3.5 text-emerald-500" />
                <span>Đã tải PNG</span>
              </>
            ) : (
              <>
                <Download className="size-3.5" />
                <span className="hidden sm:inline">Tải thẻ ảnh</span>
                <span className="sm:hidden">Ảnh</span>
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-[11.5px] font-semibold text-muted-foreground">
            <span>{expanded ? 'Thu gọn' : 'Soi 6 cờ'}</span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </span>
        </div>
      </div>

      {/* ── NỘI DUNG CHI TIẾT 6 TIÊU CHÍ (KHI BUNG RA) ── */}
      {expanded && (
        <div className="border-t border-border/60 px-3 py-3 sm:px-4 sm:py-4 space-y-3 bg-muted/[0.12] animate-in fade-in-50 duration-150">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">
                Kiểm tra 6 cờ rủi ro cổ đông — {result.ticker}
              </span>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium">
                {companyTypeText}
              </span>
              {result.periodLabel && (
                <span className="text-[11px]">Kỳ BCTC: {result.periodLabel}</span>
              )}
            </div>

            {isVip && ktplRate != null && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                  ktplRate > 15
                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                    : ktplRate > 8
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                )}
              >
                <span>VIP · Trích ngoài CĐ (ĐHĐCĐ): {ktplRate}% LNST</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {result.checks.map((chk) => {
              const st = getStatusStyles(chk.status)
              return (
                <div
                  key={chk.id}
                  className={cn(
                    'rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors',
                    st.cardBorder
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <StatusIcon status={chk.status} className="size-4 shrink-0" />
                        <h4 className="text-xs font-bold text-foreground leading-snug">
                          {chk.title}
                        </h4>
                      </div>
                      <span
                        className={cn(
                          'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shrink-0',
                          st.badge
                        )}
                      >
                        {st.label}
                      </span>
                    </div>

                    <div className={cn('font-mono text-base font-extrabold tracking-tight', st.metricText)}>
                      {chk.metricDisplay}
                    </div>

                    <p className="text-xs text-foreground/90 leading-relaxed">{chk.summary}</p>
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-snug border-t border-border/40 pt-1.5">
                    {chk.detail}
                  </p>
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Info className="size-3.5 shrink-0" />
              Hệ thống quét định lượng tự động từ BCTC định kỳ để phát hiện sớm rủi ro cổ đông; không thay thế phân tích chuyên sâu.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
