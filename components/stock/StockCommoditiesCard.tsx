'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  Flame,
  TrendingUp,
  TrendingDown,
  Minus,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  GitCompare,
  ArrowUpCircle,
  ArrowDownCircle,
  Info,
} from 'lucide-react'
import type {
  CommodityImpactTone,
  CommoditySparkPoint,
  StockCommoditiesPayload,
  StockCommodityExposureItem,
} from '@/lib/commodities-config'
import { cn } from '@/lib/utils'

const CommodityCorrelationModal = dynamic(
  () =>
    import('@/components/commodities/CommodityCorrelationModal').then(
      (m) => m.CommodityCorrelationModal
    ),
  { ssr: false }
)

interface StockCommoditiesCardProps {
  exposure: StockCommoditiesPayload
  companyName?: string
}

function fmtPrice(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—'
  if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 1 })
  if (Math.abs(v) >= 10) return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return v.toLocaleString('en-US', { maximumFractionDigits: 3 })
}

function fmtSignedPct(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const sign = v > 0 ? '+' : ''
  return `${sign}${v.toFixed(1)}%`
}

function fmtDateShort(ymd: string | null): string {
  if (!ymd) return ''
  const parts = ymd.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : ymd
}

function getToneTheme(tone: CommodityImpactTone) {
  switch (tone) {
    case 'positive':
      return {
        badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        text: 'text-emerald-700 dark:text-emerald-300',
        Icon: TrendingUp,
        label: 'Hỗ trợ biên LN',
      }
    case 'negative':
      return {
        badge: 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
        text: 'text-rose-700 dark:text-rose-300',
        Icon: TrendingDown,
        label: 'Áp lực biên LN',
      }
    default:
      return {
        badge: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        text: 'text-amber-700 dark:text-amber-300',
        Icon: Minus,
        label: 'Ổn định',
      }
  }
}

function MiniSparkline({
  points,
  tone,
}: {
  points: CommoditySparkPoint[]
  tone: CommodityImpactTone
}) {
  if (!points || points.length < 2) return null
  const vals = points.map((p) => p.p).filter((n) => Number.isFinite(n))
  if (vals.length < 2) return null
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const w = 84
  const h = 26
  const pad = 2

  const coords = vals.map((v, i) => {
    const x = pad + (i / (vals.length - 1)) * (w - pad * 2)
    const y = h - pad - ((v - min) / span) * (h - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })

  const strokeClass =
    tone === 'positive'
      ? 'stroke-emerald-500'
      : tone === 'negative'
      ? 'stroke-rose-500'
      : 'stroke-amber-500'

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={strokeClass}
        points={coords.join(' ')}
      />
    </svg>
  )
}

export function StockCommoditiesCard({ exposure, companyName }: StockCommoditiesCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [selectedItem, setSelectedItem] = useState<StockCommodityExposureItem | null>(null)

  const overall = getToneTheme(exposure.overallTone)
  const OverallIcon = overall.Icon

  const previewItems = exposure.items.slice(0, 3)
  const hiddenCount = Math.max(0, exposure.items.length - previewItems.length)
  const latestDateLabel =
    exposure.items.find((it) => it.latestDate)?.latestDate
      ? fmtDateShort(exposure.items.find((it) => it.latestDate)?.latestDate || null)
      : null

  return (
    <>
      <div className="w-full rounded-2xl border border-orange-500/30 bg-gradient-to-r from-orange-500/[0.06] via-card to-card shadow-xs overflow-hidden transition-all">
        {/* ── THANH TÓM TẮT 1 DÒNG HÀNG HÓA TÁC ĐỘNG ── */}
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
            {/* Pill nhận diện Hàng hóa */}
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/12 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:text-orange-300 shrink-0">
              <Flame className="size-3 shrink-0" />
              <span>Hàng Hóa Tác Động · {exposure.items.length}</span>
            </span>

            {/* Pill đánh giá tổng thể */}
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0',
                overall.badge
              )}
            >
              <OverallIcon className="size-3 shrink-0" />
              <span>{exposure.overallLabel}</span>
            </span>

            {/* Quick pills các mặt hàng chính (click mở ngay đồ thị tương quan) */}
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {previewItems.map((item) => {
                const isBenef = item.role === 'beneficiary'
                const pctColor =
                  item.driverPct == null
                    ? 'text-muted-foreground'
                    : item.driverPct > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : item.driverPct < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-muted-foreground'

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedItem(item)
                    }}
                    title={`Nhấn để xem tương quan ${item.nameVi} với ${exposure.ticker}`}
                    className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-card/90 hover:border-orange-500/45 hover:bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                  >
                    <span
                      className={cn(
                        'text-[10px] font-bold',
                        isBenef
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      {isBenef ? 'Đầu ra' : 'Đầu vào'}
                    </span>
                    <span className="text-muted-foreground/50">·</span>
                    <span className="font-semibold truncate max-w-[140px]">{item.nameVi}</span>
                    {item.driverPct != null && item.driverLabel && (
                      <span className={cn('font-mono font-bold', pctColor)}>
                        {item.driverLabel} {fmtSignedPct(item.driverPct)}
                      </span>
                    )}
                  </button>
                )
              })}
              {hiddenCount > 0 && (
                <span className="text-[11px] font-semibold text-muted-foreground px-1">
                  +{hiddenCount} khác
                </span>
              )}
            </div>
          </div>

          {/* Nút phải */}
          <div className="flex items-center gap-1.5 ml-auto shrink-0">
            <Link
              href="/hang-hoa"
              prefetch={false}
              onClick={(e) => e.stopPropagation()}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-border/70 bg-card/80 hover:bg-muted px-2.5 py-1 text-[11.5px] font-semibold text-foreground transition-colors"
            >
              <span>50+ Hàng hóa</span>
              <ArrowUpRight className="size-3.5 text-muted-foreground" />
            </Link>

            <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-[11.5px] font-semibold text-muted-foreground">
              <span>{expanded ? 'Thu gọn' : 'Chi tiết'}</span>
              {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </span>
          </div>
        </div>

        {/* ── CHI TIẾT CÁC MẶT HÀNG TÁC ĐỘNG ĐẾN CỔ PHIẾU ── */}
        {expanded && (
          <div className="border-t border-border/60 px-3 py-3 sm:px-4 sm:py-3.5 space-y-3 bg-background/50 animate-in fade-in-50 duration-150">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Biến động giá hàng hóa liên quan trực tiếp đến{' '}
                <strong className="text-foreground">
                  {exposure.ticker}
                  {companyName ? ` (${companyName})` : ''}
                </strong>
                :{' '}
                {exposure.beneficiaryCount > 0 && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {exposure.beneficiaryCount} đầu ra hưởng lợi khi giá tăng
                  </span>
                )}
                {exposure.beneficiaryCount > 0 && exposure.costPressureCount > 0 && ' · '}
                {exposure.costPressureCount > 0 && (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                    {exposure.costPressureCount} đầu vào gây áp lực chi phí khi giá tăng
                  </span>
                )}
                . Nhấn vào từng mặt hàng để chồng đồ thị tương quan trực tiếp với {exposure.ticker}.
              </p>

              <Link
                href="/hang-hoa"
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card hover:bg-muted px-2.5 py-1 text-[11.5px] font-semibold text-foreground transition-colors shrink-0"
              >
                <Flame className="size-3.5 text-orange-500" />
                <span>Trung tâm Hàng Hóa</span>
                <ArrowUpRight className="size-3.5 text-muted-foreground" />
              </Link>
            </div>

            <div
              className={cn(
                'grid grid-cols-1 gap-2.5',
                exposure.items.length === 1
                  ? 'md:grid-cols-1'
                  : exposure.items.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 xl:grid-cols-3'
              )}
            >
              {exposure.items.map((item) => {
                const isBenef = item.role === 'beneficiary'
                const itemTone = getToneTheme(item.shortTermTone)
                const ItemToneIcon = itemTone.Icon

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-border/75 bg-card/85 hover:border-orange-500/40 p-3 flex flex-col justify-between gap-2.5 transition-colors"
                  >
                    {/* Header: Role + Verdict */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold',
                            isBenef
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          )}
                        >
                          {isBenef ? (
                            <ArrowUpCircle className="size-3 shrink-0" />
                          ) : (
                            <ArrowDownCircle className="size-3 shrink-0" />
                          )}
                          <span>{isBenef ? 'Đầu ra · Hưởng lợi' : 'Đầu vào · Chi phí'}</span>
                        </span>

                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold',
                            itemTone.badge
                          )}
                        >
                          <ItemToneIcon className="size-3 shrink-0" />
                          <span>{itemTone.label}</span>
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-[13px] font-bold text-foreground leading-snug truncate">
                            {item.nameVi}
                          </h4>
                          <p className="text-[10.5px] text-muted-foreground truncate">
                            {item.exchange} · {item.unit}
                            {item.latestDate ? ` · ${fmtDateShort(item.latestDate)}` : ''}
                          </p>
                        </div>
                        <MiniSparkline points={item.sparkline30d} tone={item.shortTermTone} />
                      </div>
                    </div>

                    {/* Giá hiện tại + % biến động 4 kỳ */}
                    <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-border/60 bg-muted/25 px-2.5 py-2">
                      <div className="font-mono text-base font-extrabold text-foreground tracking-tight">
                        {fmtPrice(item.price)}
                      </div>
                      <div className="flex items-center gap-2 text-[10.5px] font-mono">
                        {[
                          { label: '1D', val: item.pct1d },
                          { label: '1W', val: item.pct1w },
                          { label: '1T', val: item.pct1m },
                          { label: 'YTD', val: item.pctYtd },
                        ].map((m) => (
                          <div key={m.label} className="flex flex-col items-end leading-tight">
                            <span className="text-[9.5px] text-muted-foreground font-sans">
                              {m.label}
                            </span>
                            <span
                              className={cn(
                                'font-bold',
                                m.val == null
                                  ? 'text-muted-foreground'
                                  : m.val > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : m.val < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-muted-foreground'
                              )}
                            >
                              {fmtSignedPct(m.val)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Ghi chú cơ chế tác động + nút mở tương quan */}
                    <div className="space-y-2">
                      <p
                        className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2"
                        title={item.impactNote}
                      >
                        {item.impactNote}
                      </p>

                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 hover:bg-orange-500/20 px-2.5 py-1.5 text-[11.5px] font-semibold text-orange-700 dark:text-orange-300 transition-colors cursor-pointer"
                      >
                        <GitCompare className="size-3.5 shrink-0" />
                        <span>Đồ thị tương quan vs {exposure.ticker} (Pearson r)</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-0.5">
              <span className="inline-flex items-center gap-1">
                <Info className="size-3.5 shrink-0" />
                Đánh giá ngắn hạn tính theo biến động giá 1 tháng (ngưỡng ±2%): Đầu ra tăng giá là thuận lợi; Đầu vào tăng giá là áp lực chi phí.
              </span>
              {latestDateLabel && (
                <span className="font-mono font-medium">Dữ liệu giá đến {latestDateLabel}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal chồng đồ thị tương quan giá hàng hóa với đúng mã cổ phiếu đang xem */}
      {selectedItem && (
        <CommodityCorrelationModal
          symbol={selectedItem.symbol}
          initialName={selectedItem.nameVi}
          unit={selectedItem.unit}
          beneficiaryStocks={selectedItem.beneficiaryStocks}
          costPressureStocks={selectedItem.costPressureStocks}
          impactNote={selectedItem.impactNote}
          initialOverlayTicker={exposure.ticker}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </>
  )
}
