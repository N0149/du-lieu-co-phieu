'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  Radar,
  TrendingUp,
  TrendingDown,
  Minus,
  Building2,
  Landmark,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Download,
  Check,
  ArrowUpRight,
  Info,
} from 'lucide-react'
import type { SmartMoneyRadarResult, SmartMoneyTone } from '@/lib/smart-money-radar'
import { cn } from '@/lib/utils'

interface StockSmartMoneyRadarProps {
  radar: SmartMoneyRadarResult
}

function getToneTheme(tone: SmartMoneyTone) {
  switch (tone) {
    case 'bullish':
      return {
        pill: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        cardBorder: 'border-emerald-500/30 bg-emerald-500/[0.03]',
        text: 'text-emerald-700 dark:text-emerald-300',
        badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        label: 'Tích cực',
        Icon: TrendingUp,
        hex: '#10b981',
        hexBgDark: 'rgba(16,185,129,0.12)',
        hexBgLight: 'rgba(16,185,129,0.08)',
        hexBd: 'rgba(16,185,129,0.40)',
      }
    case 'bearish':
      return {
        pill: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
        cardBorder: 'border-rose-500/30 bg-rose-500/[0.04]',
        text: 'text-rose-700 dark:text-rose-300',
        badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
        label: 'Thận trọng',
        Icon: TrendingDown,
        hex: '#f43f5e',
        hexBgDark: 'rgba(244,63,94,0.12)',
        hexBgLight: 'rgba(244,63,94,0.08)',
        hexBd: 'rgba(244,63,94,0.42)',
      }
    case 'neutral':
      return {
        pill: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
        cardBorder: 'border-amber-500/25 bg-amber-500/[0.03]',
        text: 'text-amber-700 dark:text-amber-300',
        badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        label: 'Trung tính',
        Icon: Minus,
        hex: '#f59e0b',
        hexBgDark: 'rgba(245,158,11,0.11)',
        hexBgLight: 'rgba(245,158,11,0.08)',
        hexBd: 'rgba(245,158,11,0.38)',
      }
    default:
      return {
        pill: 'border-border bg-muted/50 text-muted-foreground',
        cardBorder: 'border-border/70 bg-muted/15',
        text: 'text-muted-foreground',
        badge: 'bg-muted text-muted-foreground',
        label: 'Chưa có DL',
        Icon: Minus,
        hex: '#94a3b8',
        hexBgDark: 'rgba(148,163,184,0.08)',
        hexBgLight: 'rgba(100,116,139,0.07)',
        hexBd: 'rgba(148,163,184,0.25)',
      }
  }
}

function fmtVndK(vnd: number): string {
  const k = vnd / 1000
  return `${k.toLocaleString('vi-VN', { minimumFractionDigits: k < 100 ? 1 : 0, maximumFractionDigits: 1 })}k`
}

function fmtShares(n: number): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}tr`
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000).toLocaleString('vi-VN')}k`
  }
  return `${sign}${Math.round(abs).toLocaleString('vi-VN')}`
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

function exportSmartMoneyPng(radar: SmartMoneyRadarResult) {
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  const overall = getToneTheme(radar.overallTone)

  const W = 1200
  const H = 680
  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)

  const fontSans = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

  const bgGrad = ctx.createLinearGradient(0, 0, W, H)
  if (isDark) {
    bgGrad.addColorStop(0, '#0a0f1c')
    bgGrad.addColorStop(1, '#111827')
  } else {
    bgGrad.addColorStop(0, '#f8fafc')
    bgGrad.addColorStop(1, '#eef2f7')
  }
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 24)
  ctx.fillStyle = isDark ? '#0f172a' : '#ffffff'
  ctx.fill()
  ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.10)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const textPrimary = isDark ? '#f8fafc' : '#0f172a'
  const textSecondary = isDark ? '#cbd5e1' : '#334155'
  const textMuted = isDark ? '#94a3b8' : '#64748b'

  // Brand tag
  drawRoundedRect(ctx, 64, 56, 256, 30, 15)
  ctx.fillStyle = isDark ? 'rgba(99,102,241,0.18)' : 'rgba(79,70,229,0.10)'
  ctx.fill()
  ctx.font = `800 12px ${fontSans}`
  ctx.fillStyle = isDark ? '#818cf8' : '#4f46e5'
  ctx.fillText('◎ RADAR DÒNG TIỀN THÔNG MINH 90N', 80, 75)

  // Overall badge top-right
  ctx.font = `800 15px ${fontSans}`
  const oText = radar.overallLabel.toUpperCase()
  const oW = Math.max(220, ctx.measureText(oText).width + 44)
  const oX = W - 64 - oW
  drawRoundedRect(ctx, oX, 54, oW, 42, 13)
  ctx.fillStyle = isDark ? overall.hexBgDark : overall.hexBgLight
  ctx.fill()
  ctx.strokeStyle = overall.hexBd
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = overall.hex
  ctx.textAlign = 'center'
  ctx.fillText(oText, oX + oW / 2, 80)
  ctx.textAlign = 'left'

  // Ticker & company
  ctx.font = `800 42px ${fontSans}`
  ctx.fillStyle = textPrimary
  ctx.fillText(radar.ticker, 64, 138)
  const tw = ctx.measureText(radar.ticker).width
  ctx.font = `600 19px ${fontSans}`
  ctx.fillStyle = textMuted
  const compTrunc =
    radar.companyName.length > 46 ? `${radar.companyName.slice(0, 45)}…` : radar.companyName
  ctx.fillText(compTrunc, 64 + tw + 18, 132)

  ctx.font = `500 13px ${fontSans}`
  ctx.fillStyle = textMuted
  ctx.fillText(
    `Tổng hợp 3 trụ: Điều chỉnh giá mục tiêu CTCK (lọc PTKT) • Danh mục ${radar.funds.totalFundsTracked} Quỹ Mở • Giao dịch Nội bộ & CĐL 90 ngày`,
    64,
    162
  )

  // 3 Pillar Cards
  const pillars = [
    {
      title: '1. CTCK Target Revision (90N)',
      tone: radar.broker.tone,
      bigStat:
        radar.broker.avgTarget90d != null
          ? `MT ${fmtVndK(radar.broker.avgTarget90d)}`
          : 'Chưa có BC',
      subStat:
        radar.broker.upsidePct != null
          ? `Upside ${radar.broker.upsidePct >= 0 ? '+' : ''}${radar.broker.upsidePct}%`
          : `${radar.broker.reports90dCount} CTCK`,
      headline: radar.broker.headline,
      bullets: radar.broker.recentEvents.slice(0, 3).map((ev) => {
        const arrow = ev.direction === 'up' ? '↑' : ev.direction === 'down' ? '↓' : '•'
        const deltaStr =
          ev.deltaPct != null ? ` (${ev.deltaPct >= 0 ? '+' : ''}${ev.deltaPct}%)` : ''
        return `${arrow} ${ev.source}: ${fmtVndK(ev.targetPrice)}${deltaStr} · ${ev.date}`
      }),
    },
    {
      title: `2. Vị thế ${radar.funds.totalFundsTracked} Quỹ Mở`,
      tone: radar.funds.tone,
      bigStat: `${radar.funds.fundCount} Quỹ Mở`,
      subStat:
        radar.funds.avgWeightPct != null
          ? `Tỷ trọng TB ${radar.funds.avgWeightPct}%`
          : 'Chưa vào Top Hold',
      headline: radar.funds.headline,
      bullets: radar.funds.topFunds.slice(0, 3).map((f) => `• ${f.code} (${f.issuer}): ${f.weightPct}% NAV`),
    },
    {
      title: '3. Giao dịch Nội bộ (90N)',
      tone: radar.insiders.tone,
      bigStat:
        radar.insiders.netShares !== 0
          ? `${radar.insiders.netShares > 0 ? '+' : ''}${fmtShares(radar.insiders.netShares)} CP`
          : '0 giao dịch',
      subStat: `${radar.insiders.buyCount} Mua / ${radar.insiders.sellCount} Bán`,
      headline: radar.insiders.headline,
      bullets: radar.insiders.recentItems.slice(0, 3).map(
        (it) =>
          `${it.action === 'BUY' ? '▲' : '▼'} ${it.actor.slice(0, 22)}: ${it.isRegistration ? 'ĐK ' : ''}${it.action === 'BUY' ? 'Mua' : 'Bán'} ${fmtShares(it.shares)} (${it.date})`
      ),
    },
  ]

  const gap = 20
  const cardW = (W - 128 - gap * 2) / 3
  const cardY = 186
  const cardH = 408

  pillars.forEach((p, idx) => {
    const x = 64 + idx * (cardW + gap)
    const pt = getToneTheme(p.tone)
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 18)
    ctx.fillStyle = isDark ? pt.hexBgDark : pt.hexBgLight
    ctx.fill()
    ctx.strokeStyle = pt.hexBd
    ctx.lineWidth = 1.3
    ctx.stroke()

    ctx.font = `700 14px ${fontSans}`
    ctx.fillStyle = textPrimary
    ctx.fillText(p.title, x + 20, cardY + 34)

    // Tone pill
    ctx.font = `700 10.5px ${fontSans}`
    const tLbl = pt.label.toUpperCase()
    const tW = ctx.measureText(tLbl).width + 16
    drawRoundedRect(ctx, x + cardW - 18 - tW, cardY + 18, tW, 22, 8)
    ctx.fillStyle = isDark ? 'rgba(15,23,42,0.7)' : 'rgba(255,255,255,0.88)'
    ctx.fill()
    ctx.fillStyle = pt.hex
    ctx.fillText(tLbl, x + cardW - 18 - tW + 8, cardY + 32.5)

    // Big stat
    ctx.font = `800 28px ${fontMono}`
    ctx.fillStyle = pt.hex
    ctx.fillText(p.bigStat, x + 20, cardY + 84)

    ctx.font = `600 13px ${fontSans}`
    ctx.fillStyle = textSecondary
    ctx.fillText(p.subStat, x + 20, cardY + 108)

    // Headline
    ctx.font = `500 13px ${fontSans}`
    ctx.fillStyle = textSecondary
    const hLines = wrapText(ctx, p.headline, cardW - 40, 3)
    hLines.forEach((l, li) => ctx.fillText(l, x + 20, cardY + 144 + li * 19))

    // Divider
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + 20, cardY + 214)
    ctx.lineTo(x + cardW - 20, cardY + 214)
    ctx.stroke()

    // Bullets
    ctx.font = `500 12.5px ${fontSans}`
    ctx.fillStyle = textPrimary
    if (p.bullets.length === 0) {
      ctx.fillStyle = textMuted
      ctx.fillText('Chưa ghi nhận sự kiện gần đây.', x + 20, cardY + 244)
    } else {
      let curY = cardY + 242
      p.bullets.forEach((b) => {
        const bl = wrapText(ctx, b, cardW - 40, 2)
        bl.forEach((line) => {
          ctx.fillText(line, x + 20, curY)
          curY += 18
        })
        curY += 10
      })
    }
  })

  // Footer
  const today = new Date().toLocaleDateString('vi-VN')
  ctx.font = `500 12px ${fontSans}`
  ctx.fillStyle = textMuted
  ctx.fillText(
    `Cập nhật tự động (${today}) • Dữ liệu tổng hợp tham khảo, không phải khuyến nghị mua/bán`,
    64,
    H - 50
  )

  ctx.font = `700 13.5px ${fontMono}`
  ctx.fillStyle = isDark ? '#818cf8' : '#4f46e5'
  ctx.textAlign = 'right'
  ctx.fillText(`dulieudautu.com/stock/${radar.ticker}`, W - 64, H - 50)
  ctx.textAlign = 'left'

  const link = document.createElement('a')
  link.download = `smart-money-${radar.ticker.toLowerCase()}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function StockSmartMoneyRadar({ radar }: StockSmartMoneyRadarProps) {
  const [expanded, setExpanded] = useState(false)
  const [exported, setExported] = useState(false)

  const overallTheme = getToneTheme(radar.overallTone)
  const brokerTheme = getToneTheme(radar.broker.tone)
  const fundsTheme = getToneTheme(radar.funds.tone)
  const insidersTheme = getToneTheme(radar.insiders.tone)

  const handleExport = (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      exportSmartMoneyPng(radar)
      setExported(true)
      setTimeout(() => setExported(false), 2200)
    } catch (err) {
      console.error('Lỗi xuất ảnh Smart Money:', err)
    }
  }

  return (
    <div className="w-full rounded-2xl border border-indigo-500/25 bg-card/95 shadow-xs overflow-hidden transition-all">
      {/* ── THANH TÓM TẮT 1 DÒNG SIÊU GỌN ── */}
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
          {/* Overall badge */}
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0',
              overallTheme.pill
            )}
          >
            <Radar className="size-3.5 shrink-0" />
            <span>Dòng tiền Thông minh 90N: {radar.overallLabel}</span>
          </span>

          {/* 3 mini pills cho 3 trụ */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              title={radar.broker.headline}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight',
                brokerTheme.pill
              )}
            >
              <Building2 className="size-3 shrink-0" />
              <span>{radar.broker.shortPill}</span>
            </span>

            <span
              title={radar.funds.headline}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight',
                fundsTheme.pill
              )}
            >
              <Landmark className="size-3 shrink-0" />
              <span>{radar.funds.shortPill}</span>
            </span>

            <span
              title={radar.insiders.headline}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight',
                insidersTheme.pill
              )}
            >
              <UserCheck className="size-3 shrink-0" />
              <span>{radar.insiders.shortPill}</span>
            </span>
          </div>
        </div>

        {/* Cụm nút phải */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 hover:bg-indigo-500/20 px-2.5 py-1 text-[11.5px] font-semibold text-indigo-600 dark:text-indigo-300 transition-colors cursor-pointer"
            title="Tải ảnh thẻ Radar Dòng tiền Thông minh 90N (PNG độ nét cao)"
          >
            {exported ? (
              <>
                <Check className="size-3.5 text-emerald-500" />
                <span>Đã tải PNG</span>
              </>
            ) : (
              <>
                <Download className="size-3.5" />
                <span className="hidden sm:inline">Tải thẻ Radar</span>
                <span className="sm:hidden">Ảnh</span>
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-[11.5px] font-semibold text-muted-foreground">
            <span>{expanded ? 'Thu gọn' : 'Soi dòng tiền'}</span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </span>
        </div>
      </div>

      {/* ── CHI TIẾT 3 TRỤ DÒNG TIỀN THÔNG MINH ── */}
      {expanded && (
        <div className="border-t border-border/60 px-3 py-3 sm:px-4 sm:py-4 space-y-3 bg-muted/[0.12] animate-in fade-in-50 duration-150">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* TRỤ 1: CTCK TARGET REVISION */}
            <div className={cn('rounded-xl border p-3.5 flex flex-col justify-between gap-2.5', brokerTheme.cardBorder)}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="size-4 text-primary shrink-0" />
                    <h4 className="text-xs font-bold text-foreground">
                      CTCK Target Revision (90 ngày)
                    </h4>
                  </div>
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase', brokerTheme.badge)}>
                    {brokerTheme.label}
                  </span>
                </div>

                {radar.broker.avgTarget90d != null && (
                  <div className="flex items-baseline gap-2">
                    <span className={cn('font-mono text-lg font-extrabold', brokerTheme.text)}>
                      MT {fmtVndK(radar.broker.avgTarget90d)}
                    </span>
                    {radar.broker.upsidePct != null && (
                      <span
                        className={cn(
                          'text-xs font-mono font-bold',
                          radar.broker.upsidePct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        ({radar.broker.upsidePct >= 0 ? '+' : ''}
                        {radar.broker.upsidePct}% so với thị giá)
                      </span>
                    )}
                  </div>
                )}

                <p className="text-xs text-foreground/90 leading-snug">{radar.broker.headline}</p>
                <p className="text-[11px] text-muted-foreground">{radar.broker.detail}</p>

                {radar.broker.recentEvents.length > 0 && (
                  <div className="space-y-1 pt-1.5 border-t border-border/50">
                    {radar.broker.recentEvents.slice(0, 4).map((ev, i) => (
                      <div
                        key={`${ev.source}-${ev.date}-${i}`}
                        className="flex items-center justify-between gap-2 text-[11.5px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={cn(
                              'font-bold shrink-0',
                              ev.direction === 'up'
                                ? 'text-emerald-500'
                                : ev.direction === 'down'
                                ? 'text-rose-500'
                                : 'text-muted-foreground'
                            )}
                          >
                            {ev.direction === 'up' ? '↑' : ev.direction === 'down' ? '↓' : '•'}
                          </span>
                          <span className="font-semibold text-foreground truncate">{ev.source}</span>
                          <span className="text-[10.5px] text-muted-foreground shrink-0">{ev.date}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono shrink-0">
                          <span className="font-bold text-foreground">{fmtVndK(ev.targetPrice)}</span>
                          {ev.deltaPct != null && (
                            <span
                              className={cn(
                                'text-[10.5px] font-bold',
                                ev.deltaPct > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : ev.deltaPct < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-muted-foreground'
                              )}
                            >
                              {ev.deltaPct > 0 ? '+' : ''}
                              {ev.deltaPct}%
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="text-[10.5px] text-muted-foreground pt-1 border-t border-border/40">
                Đã tự lọc bỏ báo cáo phân tích kỹ thuật ngắn hạn (PTKT) để giữ đúng định giá cơ bản.
              </div>
            </div>

            {/* TRỤ 2: 73 QUỸ MỞ */}
            <div className={cn('rounded-xl border p-3.5 flex flex-col justify-between gap-2.5', fundsTheme.cardBorder)}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Landmark className="size-4 text-primary shrink-0" />
                    <h4 className="text-xs font-bold text-foreground">
                      Vị thế {radar.funds.totalFundsTracked} Quỹ Mở
                    </h4>
                  </div>
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase', fundsTheme.badge)}>
                    {fundsTheme.label}
                  </span>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className={cn('font-mono text-lg font-extrabold', fundsTheme.text)}>
                    {radar.funds.fundCount} Quỹ nắm giữ
                  </span>
                  {radar.funds.marketRank != null && radar.funds.marketRank <= 30 && (
                    <span className="rounded-md bg-primary/15 px-1.5 py-0.5 text-[10.5px] font-bold text-primary">
                      Top #{radar.funds.marketRank} toàn sàn
                    </span>
                  )}
                </div>

                <p className="text-xs text-foreground/90 leading-snug">{radar.funds.headline}</p>

                {radar.funds.topFunds.length > 0 && (
                  <div className="space-y-1.5 pt-1.5 border-t border-border/50">
                    {radar.funds.topFunds.map((f) => (
                      <div key={f.code} className="flex items-center justify-between gap-2 text-[11.5px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-bold text-foreground">{f.code}</span>
                          <span className="text-[10.5px] text-muted-foreground truncate">{f.issuer}</span>
                        </div>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          {f.weightPct.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}% NAV
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground pt-1 border-t border-border/40">
                <span>{radar.funds.snapshotDate ? `Kỳ công bố: ${radar.funds.snapshotDate}` : 'Dữ liệu Quỹ Mở VN'}</span>
                <Link
                  href="/quy-mo"
                  prefetch={false}
                  className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
                >
                  <span>Xem {radar.funds.totalFundsTracked} Quỹ Mở</span>
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>

            {/* TRỤ 3: GIAO DỊCH NỘI BỘ 90 NGÀY */}
            <div className={cn('rounded-xl border p-3.5 flex flex-col justify-between gap-2.5', insidersTheme.cardBorder)}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="size-4 text-primary shrink-0" />
                    <h4 className="text-xs font-bold text-foreground">
                      Giao dịch Nội bộ & CĐL (90N)
                    </h4>
                  </div>
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase', insidersTheme.badge)}>
                    {insidersTheme.label}
                  </span>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className={cn('font-mono text-lg font-extrabold', insidersTheme.text)}>
                    {radar.insiders.netShares > 0
                      ? `+${fmtShares(radar.insiders.netShares)} CP`
                      : radar.insiders.netShares < 0
                      ? `${fmtShares(radar.insiders.netShares)} CP`
                      : '0 CP'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    ({radar.insiders.buyCount} mua · {radar.insiders.sellCount} bán)
                  </span>
                </div>

                <p className="text-xs text-foreground/90 leading-snug">{radar.insiders.headline}</p>

                {radar.insiders.recentItems.length > 0 && (
                  <div className="space-y-1.5 pt-1.5 border-t border-border/50">
                    {radar.insiders.recentItems.slice(0, 4).map((it, i) => (
                      <div
                        key={`${it.date}-${it.actor}-${i}`}
                        className="flex items-center justify-between gap-2 text-[11.5px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate">{it.actor}</div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {it.date} · {it.position}
                          </div>
                        </div>
                        <span
                          className={cn(
                            'font-mono text-[11px] font-bold shrink-0 rounded px-1.5 py-0.5',
                            it.action === 'BUY'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          )}
                        >
                          {it.isRegistration ? 'ĐK ' : ''}
                          {it.action === 'BUY' ? 'Mua' : 'Bán'} {fmtShares(it.shares)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="text-[10.5px] text-muted-foreground pt-1 border-t border-border/40">
                Hợp nhất lịch sử giao dịch nội bộ & công bố đăng ký mua/bán mới nhất từ Sở GDCK.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Info className="size-3.5 shrink-0" />
            <span>
              Radar tổng hợp tín hiệu hành động từ dòng tiền chuyên nghiệp trong 90 ngày gần nhất; nên kết hợp cùng định giá nội tại và sức khỏe BCTC.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
