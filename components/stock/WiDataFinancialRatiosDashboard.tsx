'use client'

import React, { useState, useEffect, useRef } from 'react'
import { Copy, Check, Info, Loader2, BarChart2, FileSpreadsheet, RotateCcw } from 'lucide-react'
import type { WiDataFinancialRatiosPayload, RatioCardGroup, RatioItem } from '@/lib/financial-ratios-service'

interface WiDataFinancialRatiosDashboardProps {
  ticker: string
  isLoggedIn?: boolean
}

function MetricRow({ item }: { item: RatioItem }) {
  let valColor = 'text-foreground'
  if (item.isPositive) {
    valColor = 'text-emerald-600 dark:text-emerald-400'
  } else if (item.isNegative) {
    valColor = 'text-rose-600 dark:text-rose-400'
  } else if (item.isPercent) {
    valColor = 'text-muted-foreground'
  }
  if (item.value === '—') valColor = 'text-muted-foreground/60'

  return (
    <div className="flex items-center justify-between py-1 px-1.5 rounded hover:bg-muted/50 transition-colors text-[11.5px] leading-tight">
      <span className="text-muted-foreground pr-2 select-text">{item.label}</span>
      <span className={`font-mono font-medium whitespace-nowrap select-text ${valColor}`}>
        {item.value}
      </span>
    </div>
  )
}

function DashboardCard({ card, ticker }: { card: RatioCardGroup; ticker: string }) {
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleCopy = () => {
    const text = card.items.map((it) => `${it.label}: ${it.value}`).join('\n')
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(true)
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
        copyTimerRef.current = setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => {})
  }

  const handleExportCsv = () => {
    const esc = (v: string) => {
      const raw = String(v ?? '')
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
      return `"${safe.replace(/"/g, '""')}"`
    }
    const headers = ['"Chỉ tiêu"', '"Giá trị"']
    const rows = card.items.map((it) => [esc(it.label), esc(it.value)])
    const csvBody = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${ticker}_${card.title.replace(/\s+/g, '_')}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-3.5 shadow-xs transition-all hover:border-primary/35 flex flex-col justify-between">
      {/* Card Header */}
      <div className="flex items-center justify-between border-b border-border/70 pb-2 mb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-foreground">
          {card.title}
        </span>
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <button
            type="button"
            onClick={handleExportCsv}
            className="hover:text-foreground transition-colors p-0.5 rounded cursor-pointer"
            title="Xuất nhóm này ra Excel CSV"
          >
            <FileSpreadsheet className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="hover:text-foreground transition-colors p-0.5 rounded cursor-pointer"
            title="Sao chép số liệu nhóm này"
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Card Items */}
      <div className="space-y-0.5 divide-y divide-border/40">
        {card.items.map((it, idx) => (
          <MetricRow key={idx} item={it} />
        ))}
      </div>
    </div>
  )
}

export function WiDataFinancialRatiosDashboard({ ticker, isLoggedIn }: WiDataFinancialRatiosDashboardProps) {
  const [data, setData] = useState<WiDataFinancialRatiosPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    fetch(`/api/stock/${encodeURIComponent(ticker)}/ratios`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Chưa thể tải chỉ số tài chính')
        return res.json()
      })
      .then((d) => {
        if (controller.signal.aborted) return
        setData(d)
        setLoading(false)
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        setError(err?.message || 'Lỗi không xác định khi tải chỉ số tài chính')
        setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [ticker, isLoggedIn, retryTick])

  if (loading) {
    return (
      <div className="py-20 text-center text-muted-foreground text-sm flex flex-col items-center justify-center gap-3">
        <Loader2 className="size-7 animate-spin text-emerald-500" />
        <p>Đang tổng hợp chỉ số tài chính & TTM cho {ticker}...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
        <Info className="mx-auto mb-2 size-8 text-muted-foreground/40" />
        <p className="font-semibold text-foreground">
          {error ? `Không thể tải chỉ số tài chính cho ${ticker}` : `Không có dữ liệu chỉ số tài chính cho ${ticker}`}
        </p>
        <p className="text-xs mt-1">
          {error || 'Dữ liệu BCTC đang được cập nhật hoặc mã cổ phiếu chưa công bố.'}
        </p>
        <button
          type="button"
          onClick={() => setRetryTick((t) => t + 1)}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer"
        >
          <RotateCcw className="size-3.5" />
          Thử lại
        </button>
      </div>
    )
  }

  const { cards, updatedAtPeriod } = data

  return (
    <div className="space-y-4 pt-1 pb-4 animate-in fade-in-50 duration-200">
      {/* Dashboard Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <BarChart2 className="size-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
              Thống kê chính {data.symbol}
            </h2>
            <p className="text-xs text-muted-foreground line-clamp-1">{data.companyName}</p>
          </div>
        </div>

        {updatedAtPeriod && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono bg-muted/50 px-2.5 py-1 rounded-md border border-border/70">
            <span>* Dữ liệu cập nhật đến:</span>
            <span className="text-foreground font-semibold">{updatedAtPeriod}</span>
          </div>
        )}
      </div>

      {/* 3-Column Layout (1 col Mobile / cân đối 2 col Tablet md / 3 col Desktop lg) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 items-start">
        {/* CỘT 1: Giá & Báo cáo TTM */}
        <div className="space-y-3.5">
          <DashboardCard card={cards.pricePerformance} ticker={data.symbol} />
          <DashboardCard card={cards.balanceSheetTTM} ticker={data.symbol} />
          <DashboardCard card={cards.incomeStatementTTM} ticker={data.symbol} />
          <DashboardCard card={cards.cashFlowTTM} ticker={data.symbol} />
        </div>

        {/* CỘT 2: Tăng trưởng YoY & Kế hoạch */}
        <div className="space-y-3.5">
          <DashboardCard card={cards.growthYear} ticker={data.symbol} />
          <DashboardCard card={cards.growthQuarter} ticker={data.symbol} />
          <DashboardCard card={cards.planExecution} ticker={data.symbol} />
        </div>

        {/* CỘT 3: Định giá, Sức khỏe & Hiệu quả (trên Tablet md dàn đều 2 cột không để khoảng trống phải) */}
        <div className="md:col-span-2 lg:col-span-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3.5 items-start">
          <DashboardCard card={cards.valuation} ticker={data.symbol} />
          <DashboardCard card={cards.financialHealth} ticker={data.symbol} />
          <DashboardCard card={cards.operatingEfficiency} ticker={data.symbol} />
        </div>
      </div>
    </div>
  )
}
