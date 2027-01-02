'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  Anchor,
  Zap,
  Fish,
  Package,
  Radio,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  Download,
  Check,
  Info,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react'
import type { StockNowcastSignal, NowcastDomain, NowcastVerdict } from '@/lib/nowcast-service'
import { cn } from '@/lib/utils'

interface StockNowcastCardProps {
  signal: StockNowcastSignal
  companyName?: string
}

function getDomainTheme(domain: NowcastDomain) {
  switch (domain) {
    case 'maritime':
      return {
        Icon: Anchor,
        accentBadge: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
        borderTint: 'border-sky-500/30',
        bgTint: 'from-sky-500/[0.06] via-card to-card',
        hexAccent: '#0ea5e9',
      }
    case 'power':
      return {
        Icon: Zap,
        accentBadge: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        borderTint: 'border-amber-500/30',
        bgTint: 'from-amber-500/[0.06] via-card to-card',
        hexAccent: '#f59e0b',
      }
    case 'seafood':
      return {
        Icon: Fish,
        accentBadge: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
        borderTint: 'border-cyan-500/30',
        bgTint: 'from-cyan-500/[0.06] via-card to-card',
        hexAccent: '#06b6d4',
      }
    case 'customs':
    default:
      return {
        Icon: Package,
        accentBadge: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
        borderTint: 'border-violet-500/30',
        bgTint: 'from-violet-500/[0.06] via-card to-card',
        hexAccent: '#8b5cf6',
      }
  }
}

function getVerdictTheme(verdict: NowcastVerdict) {
  switch (verdict) {
    case 'positive':
      return {
        badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        text: 'text-emerald-700 dark:text-emerald-300',
        Icon: TrendingUp,
        hex: '#10b981',
        hexBgDark: 'rgba(16, 185, 129, 0.14)',
        hexBgLight: 'rgba(16, 185, 129, 0.10)',
      }
    case 'caution':
      return {
        badge: 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
        text: 'text-rose-700 dark:text-rose-300',
        Icon: TrendingDown,
        hex: '#f43f5e',
        hexBgDark: 'rgba(244, 63, 94, 0.14)',
        hexBgLight: 'rgba(244, 63, 94, 0.10)',
      }
    default:
      return {
        badge: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        text: 'text-amber-700 dark:text-amber-300',
        Icon: Minus,
        hex: '#f59e0b',
        hexBgDark: 'rgba(245, 158, 11, 0.14)',
        hexBgLight: 'rgba(245, 158, 11, 0.10)',
      }
  }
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

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let cur = ''
  let truncated = false
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const test = cur ? `${cur} ${w}` : w
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test
    } else if (lines.length < maxLines - 1) {
      if (cur) lines.push(cur)
      cur = w
    } else {
      truncated = true
      if (!cur) cur = w
      break
    }
  }
  if (cur && lines.length < maxLines) {
    let t = cur
    const suffix = truncated ? '…' : ''
    while (t.length > 3 && ctx.measureText(t + suffix).width > maxWidth) {
      t = t.slice(0, -1)
    }
    lines.push(truncated || t !== cur ? `${t.replace(/[.,;:\s]+$/, '')}…` : t)
  }
  return lines
}

function exportNowcastPng(signal: StockNowcastSignal, companyName?: string) {
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  const domTheme = getDomainTheme(signal.domain)
  const verTheme = getVerdictTheme(signal.verdict)

  const W = 1200
  const H = 620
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
    bgGrad.addColorStop(0, '#090e1a')
    bgGrad.addColorStop(1, '#111827')
  } else {
    bgGrad.addColorStop(0, '#f8fafc')
    bgGrad.addColorStop(1, '#eef2f7')
  }
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  // Outer card
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 24)
  ctx.fillStyle = isDark ? '#0f172a' : '#ffffff'
  ctx.fill()
  ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.10)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const textPrimary = isDark ? '#f8fafc' : '#0f172a'
  const textSecondary = isDark ? '#cbd5e1' : '#334155'
  const textMuted = isDark ? '#94a3b8' : '#64748b'

  // Brand pill + Nowcast label
  drawRoundedRect(ctx, 64, 58, 212, 30, 15)
  ctx.fillStyle = isDark ? 'rgba(14,165,233,0.16)' : 'rgba(14,165,233,0.10)'
  ctx.fill()
  ctx.font = `800 12px ${fontSans}`
  ctx.fillStyle = domTheme.hexAccent
  ctx.fillText('● NOWCAST TRƯỚC BCTC', 82, 77)

  ctx.font = `600 13px ${fontSans}`
  ctx.fillStyle = textMuted
  ctx.fillText(`${signal.domainLabel}  •  ${signal.periodLabel}`, 292, 77)

  // Verdict badge top-right
  ctx.font = `800 15px ${fontSans}`
  const vText = signal.verdictLabel.toUpperCase()
  const vW = Math.max(200, ctx.measureText(vText).width + 44)
  const vX = W - 64 - vW
  drawRoundedRect(ctx, vX, 56, vW, 42, 13)
  ctx.fillStyle = isDark ? verTheme.hexBgDark : verTheme.hexBgLight
  ctx.fill()
  ctx.strokeStyle = verTheme.hex
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = verTheme.hex
  ctx.textAlign = 'center'
  ctx.fillText(vText, vX + vW / 2, 82)
  ctx.textAlign = 'left'

  // Ticker + company name
  ctx.font = `800 42px ${fontSans}`
  ctx.fillStyle = textPrimary
  ctx.fillText(signal.ticker, 64, 142)

  if (companyName) {
    const tw = ctx.measureText(signal.ticker).width
    ctx.font = `600 20px ${fontSans}`
    ctx.fillStyle = textMuted
    const trunc = companyName.length > 48 ? `${companyName.slice(0, 47)}…` : companyName
    ctx.fillText(trunc, 64 + tw + 18, 136)
  }

  // Headline box
  drawRoundedRect(ctx, 64, 168, W - 128, 128, 18)
  ctx.fillStyle = isDark ? 'rgba(30,41,59,0.65)' : 'rgba(241,245,249,0.9)'
  ctx.fill()
  ctx.strokeStyle = domTheme.hexAccent
  ctx.lineWidth = 1.25
  ctx.stroke()

  ctx.font = `700 22px ${fontSans}`
  ctx.fillStyle = textPrimary
  const headLines = wrapText(ctx, signal.headline, W - 180, 2)
  headLines.forEach((line, i) => {
    ctx.fillText(line, 90, 208 + i * 30)
  })

  ctx.font = `500 14.5px ${fontSans}`
  ctx.fillStyle = textSecondary
  const subLines = wrapText(ctx, signal.subline, W - 180, 2)
  const subStartY = headLines.length > 1 ? 260 : 242
  subLines.forEach((line, i) => {
    ctx.fillText(line, 90, subStartY + i * 21)
  })

  // Metric cards row
  const mItems = signal.metrics.slice(0, 4)
  const gap = 18
  const cardW = (W - 128 - gap * (mItems.length - 1)) / Math.max(1, mItems.length)
  const cardY = 324
  const cardH = 174

  mItems.forEach((m, idx) => {
    const x = 64 + idx * (cardW + gap)
    const mTheme = getVerdictTheme(m.tone || 'neutral')
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 16)
    ctx.fillStyle = isDark ? 'rgba(15,23,42,0.9)' : '#f8fafc'
    ctx.fill()
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.20)' : 'rgba(15,23,42,0.10)'
    ctx.lineWidth = 1.2
    ctx.stroke()

    ctx.font = `600 13px ${fontSans}`
    ctx.fillStyle = textMuted
    const lblLines = wrapText(ctx, m.label, cardW - 36, 2)
    lblLines.forEach((l, li) => ctx.fillText(l, x + 18, cardY + 34 + li * 18))

    ctx.font = `800 26px ${fontMono}`
    ctx.fillStyle = m.tone && m.tone !== 'neutral' ? mTheme.hex : textPrimary
    ctx.fillText(m.value, x + 18, cardY + 98)

    if (m.sub) {
      ctx.font = `500 13px ${fontSans}`
      ctx.fillStyle = textSecondary
      const sLines = wrapText(ctx, m.sub, cardW - 36, 2)
      sLines.forEach((l, li) => ctx.fillText(l, x + 18, cardY + 132 + li * 18))
    }
  })

  // Footer
  ctx.font = `500 12.5px ${fontSans}`
  ctx.fillStyle = textMuted
  ctx.fillText(
    `Nguồn thực địa: ${signal.sourceLabel}${signal.updatedLabel ? ` (${signal.updatedLabel})` : ''} • Thông tin tham khảo`,
    64,
    H - 52
  )

  ctx.font = `700 13.5px ${fontMono}`
  ctx.fillStyle = domTheme.hexAccent
  ctx.textAlign = 'right'
  ctx.fillText(`dulieudautu.com/stock/${signal.ticker}`, W - 64, H - 52)
  ctx.textAlign = 'left'

  const link = document.createElement('a')
  link.download = `nowcast-${signal.ticker.toLowerCase()}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function StockNowcastCard({ signal, companyName }: StockNowcastCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [exported, setExported] = useState(false)

  const dom = getDomainTheme(signal.domain)
  const ver = getVerdictTheme(signal.verdict)
  const DomainIcon = dom.Icon
  const VerdictIcon = ver.Icon

  const handleExport = (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      exportNowcastPng(signal, companyName)
      setExported(true)
      setTimeout(() => setExported(false), 2200)
    } catch (err) {
      console.error('Lỗi xuất ảnh Nowcast:', err)
    }
  }

  return (
    <div
      className={cn(
        'w-full rounded-2xl border bg-gradient-to-r shadow-xs overflow-hidden transition-all',
        dom.borderTint,
        dom.bgTint
      )}
    >
      {/* ── THANH TÍN HIỆU SỚM 1 DÒNG SIÊU NỔI BẬT ── */}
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
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 cursor-pointer hover:bg-muted/25 transition-colors select-none"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          {/* Pill ngành thực địa */}
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold shrink-0',
              dom.accentBadge
            )}
          >
            <Radio className="size-3 animate-pulse shrink-0" />
            <DomainIcon className="size-3 shrink-0" />
            <span>Tín hiệu Sớm · {signal.domainLabel}</span>
          </span>

          {/* Pill Verdict */}
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0',
              ver.badge
            )}
          >
            <VerdictIcon className="size-3 shrink-0" />
            <span>{signal.verdictLabel}</span>
          </span>

          {/* Headline 1 dòng chốt số liệu thực địa */}
          <p className="text-xs sm:text-[13px] font-semibold text-foreground leading-snug line-clamp-2 sm:line-clamp-1">
            {signal.headline}
          </p>
        </div>

        {/* Nút phải: Tải ảnh PNG + Chi tiết */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 px-2.5 py-1 text-[11.5px] font-semibold text-primary transition-colors cursor-pointer"
            title="Tải ảnh thẻ Tín hiệu Sớm Trước BCTC (PNG độ nét cao) để chia sẻ"
          >
            {exported ? (
              <>
                <Check className="size-3.5 text-emerald-500" />
                <span>Đã tải PNG</span>
              </>
            ) : (
              <>
                <Download className="size-3.5" />
                <span className="hidden sm:inline">Tải thẻ Nowcast</span>
                <span className="sm:hidden">Ảnh</span>
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-[11.5px] font-semibold text-muted-foreground">
            <span>{expanded ? 'Thu gọn' : 'Chi tiết'}</span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </span>
        </div>
      </div>

      {/* ── CHI TIẾT CHỈ SỐ THỰC ĐỊA TRƯỚC BCTC ── */}
      {expanded && (
        <div className="border-t border-border/60 px-3 py-3 sm:px-4 sm:py-3.5 space-y-3 bg-background/50 animate-in fade-in-50 duration-150">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground leading-relaxed">{signal.subline}</p>
            <Link
              href={signal.hubHref}
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card hover:bg-muted px-2.5 py-1 text-[11.5px] font-semibold text-foreground transition-colors shrink-0"
            >
              <DomainIcon className="size-3.5 text-primary" />
              <span>{signal.hubLabel}</span>
              <ArrowUpRight className="size-3.5 text-muted-foreground" />
            </Link>
          </div>

          <div
            className={cn(
              'grid grid-cols-1 sm:grid-cols-2 gap-2.5',
              signal.metrics.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            )}
          >
            {signal.metrics.map((m, idx) => {
              const mt = getVerdictTheme(m.tone || 'neutral')
              return (
                <div
                  key={`${m.label}-${idx}`}
                  className="rounded-xl border border-border/70 bg-card/80 px-3 py-2.5 flex flex-col justify-between gap-1"
                >
                  <span className="text-[11px] font-semibold text-muted-foreground">{m.label}</span>
                  <div
                    className={cn(
                      'font-mono text-base font-extrabold tracking-tight',
                      m.tone && m.tone !== 'neutral' ? mt.text : 'text-foreground'
                    )}
                  >
                    {m.value}
                  </div>
                  {m.sub && <span className="text-[11px] text-muted-foreground">{m.sub}</span>}
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-0.5">
            <span className="inline-flex items-center gap-1">
              <Info className="size-3.5 shrink-0" />
              {signal.caveat ||
                `Nguồn thực địa: ${signal.sourceLabel}${signal.updatedLabel ? ` (${signal.updatedLabel})` : ''}.`}
            </span>
            {signal.caveat && (
              <span className="font-medium">
                {signal.sourceLabel} {signal.updatedLabel ? `· ${signal.updatedLabel}` : ''}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
