'use client'

import React, { useMemo } from 'react'
import Link from 'next/link'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Building2, ExternalLink, ArrowUpRight, BarChart3, Globe, Globe2, ShieldAlert, Sparkles, FileText, CheckCircle, TrendingUp, TrendingDown } from 'lucide-react'
import { CustomsDriverProfile } from '@/lib/customs-profiles'
import type { CustomsTradeRow } from './customs-commodity-matrix'
import { fmtNum } from '@/lib/format'
import { sanitizeHtml } from '@/lib/sanitize-html'
import { cn } from '@/lib/utils'

interface CustomsStockProfileProps {
  ticker: string
  profile: CustomsDriverProfile
  customsRows?: CustomsTradeRow[]
  primaryCommodity?: string
  tradeDirection?: 'EXPORT' | 'IMPORT' | 'BOTH'
  onSelectCommodity?: (commodityQuery: string) => void
  onOpenMarkets?: (commodityName: string, tradeType: 'EXPORT' | 'IMPORT') => void
  showFullPageLink?: boolean
  className?: string
}

export function CustomsStockProfile({
  ticker,
  profile,
  customsRows = [],
  primaryCommodity,
  tradeDirection,
  onSelectCommodity,
  onOpenMarkets,
  showFullPageLink = true,
  className,
}: CustomsStockProfileProps) {

  const resolveCommodityQuery = (pillText: string): string | null => {
    const raw = (pillText || '').trim()
    if (!raw) return null
    const lower = raw.toLowerCase()
    const nonCommodityHints = [
      'ngoài chuỗi',
      'không qua chuỗi',
      'không có chuỗi',
      'nội bộ',
      'nội địa',
      'bất động sản',
      'cho thuê',
      'cốt lõi',
      'phụ trợ',
      'dịch vụ',
      'tài chính',
    ]
    if (nonCommodityHints.some((h) => lower.includes(h))) return null

    const baseRaw = raw.split('×')[0].split('-')[0].trim()
    const baseLower = baseRaw.toLowerCase()

    const aliasMap: Record<string, string> = {
      'hàng thủy sản': 'Thủy sản',
      'thủy sản': 'Thủy sản',
      'sản phẩm sắt thép': 'Sản phẩm từ sắt thép',
      'sắt thép': 'Sắt thép',
      'xơ, sợi': 'Xơ, sợi dệt các loại',
      'nhựa nguyên liệu': 'Chất dẻo nguyên liệu',
      'hạt nhựa': 'Chất dẻo nguyên liệu',
      'sản phẩm nhựa': 'Sản phẩm từ chất dẻo',
      'đồ gỗ': 'Gỗ và sản phẩm gỗ',
      'gỗ': 'Gỗ và sản phẩm gỗ',
      'dệt may': 'Hàng dệt, may',
      'gốm sứ': 'Sản phẩm gốm, sứ',
      'xi măng': 'Clanhke và xi măng',
      'dây cáp điện': 'Dây điện và dây cáp điện',
    }
    return aliasMap[baseLower] ?? baseRaw
  }

  const handleCommodityClick = (pillText: string) => {
    if (!onSelectCommodity) return
    const query = resolveCommodityQuery(pillText)
    if (!query) return
    onSelectCommodity(query)
  }

  // Mini-chart 12 tháng gần nhất của mặt hàng TCHQ chính gắn với doanh nghiệp
  const liveMiniSignal = useMemo(() => {
    if (!profile || !customsRows || customsRows.length === 0) return null

    let query = primaryCommodity?.trim() || null
    if (!query) {
      for (const seg of profile.segments || []) {
        const q = resolveCommodityQuery(seg.pill)
        if (q) {
          query = q
          break
        }
      }
    }
    if (!query) return null

    const qLow = query.toLowerCase()
    const monthlyMain = customsRows.filter(
      (r) =>
        r.period_type === 'THANG' &&
        (r.dataset_category ?? 'main') === 'main' &&
        (!r.dim_kind || r.dim_kind === 'commodity') &&
        r.value_usd != null,
    )

    // Ưu tiên khớp chính xác tên mặt hàng, fallback khớp chuỗi con
    let matchedName: string | null = null
    for (const r of monthlyMain) {
      if (r.name.toLowerCase() === qLow) {
        matchedName = r.name
        break
      }
    }
    if (!matchedName) {
      for (const r of monthlyMain) {
        const nLow = r.name.toLowerCase()
        if (nLow.includes(qLow) || qLow.includes(nLow)) {
          matchedName = r.name
          break
        }
      }
    }
    if (!matchedName) return null

    const preferredFlow: 'EXPORT' | 'IMPORT' = tradeDirection === 'IMPORT' ? 'IMPORT' : 'EXPORT'
    let seriesRows = monthlyMain.filter(
      (r) => r.name === matchedName && r.trade_type === preferredFlow,
    )
    let activeFlow: 'EXPORT' | 'IMPORT' = preferredFlow
    if (seriesRows.length === 0) {
      activeFlow = preferredFlow === 'EXPORT' ? 'IMPORT' : 'EXPORT'
      seriesRows = monthlyMain.filter(
        (r) => r.name === matchedName && r.trade_type === activeFlow,
      )
    }
    if (seriesRows.length === 0) return null

    // Deduplicate theo tháng (giữ value lớn nhất) & sort tăng dần
    const byDate = new Map<string, CustomsTradeRow>()
    for (const r of seriesRows) {
      const prev = byDate.get(r.period_date)
      if (!prev || (r.value_usd ?? 0) > (prev.value_usd ?? 0)) {
        byDate.set(r.period_date, r)
      }
    }
    const sorted = Array.from(byDate.values()).sort((a, b) =>
      a.period_date.localeCompare(b.period_date),
    )
    const latest = sorted[sorted.length - 1]
    const prevMonth = sorted.length >= 2 ? sorted[sorted.length - 2] : null
    const [ly, lm] = latest.period_date.split('-')
    const yoyRow = byDate.get(`${Number(ly) - 1}-${lm}-01`) ?? null

    const momPct =
      prevMonth && prevMonth.value_usd && latest.value_usd != null
        ? Number((((latest.value_usd - prevMonth.value_usd) / prevMonth.value_usd) * 100).toFixed(1))
        : null
    const yoyPct =
      yoyRow && yoyRow.value_usd && latest.value_usd != null
        ? Number((((latest.value_usd - yoyRow.value_usd) / yoyRow.value_usd) * 100).toFixed(1))
        : null
    const unitPrice =
      latest.value_usd != null && latest.quantity != null && latest.quantity > 0
        ? latest.value_usd / latest.quantity
        : null

    const points = sorted.slice(-12).map((r) => {
      const [y, m] = r.period_date.split('-')
      return {
        label: `${m}/${y.slice(2)}`,
        fullLabel: `Tháng ${m}/${y}`,
        valMil: Number(((r.value_usd ?? 0) / 1e6).toFixed(1)),
      }
    })

    return {
      commodityName: matchedName,
      flow: activeFlow,
      latestLabel: `Tháng ${lm}/${ly}`,
      latestMil: (latest.value_usd ?? 0) / 1e6,
      momPct,
      yoyPct,
      unitPrice,
      unit: latest.unit ?? null,
      points,
    }
  }, [profile, customsRows, primaryCommodity, tradeDirection])

  if (!profile) return null

  return (
    <div className={cn('rounded-2xl border border-border/80 bg-card/80 p-5 sm:p-7 shadow-xl space-y-6', className)}>
      {/* 1. Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div className="flex items-start gap-3.5">
          {/* Logo / Ticker badge */}
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/20 to-teal-500/5 text-teal-400 border border-teal-500/30 font-mono font-bold text-lg shadow-sm">
            {ticker}
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-bold text-foreground">{ticker}</span>
              <span className="text-muted-foreground font-medium">·</span>
              <h3 className="text-base sm:text-lg font-bold text-foreground">{profile.name}</h3>
              {profile.nganh && (
                <span className="rounded-full bg-secondary/80 border border-border px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                  {profile.nganh}
                </span>
              )}
            </div>

            {profile.sub_head && (
              <p className="text-xs text-muted-foreground font-medium leading-relaxed">
                {profile.sub_head}
              </p>
            )}
          </div>
        </div>

        {/* Main market tag */}
        {profile.main_market && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3.5 py-2 text-xs font-semibold text-teal-300 self-start lg:self-auto">
            <Globe className="size-3.5 text-teal-400 shrink-0" />
            <span>Thị trường chính: {profile.main_market}</span>
          </div>
        )}
      </div>

      {/* 1.5 Live 12M Customs Signal Mini-Chart */}
      {liveMiniSignal && liveMiniSignal.points.length >= 2 && (
        <div className="rounded-xl border border-teal-500/25 bg-gradient-to-br from-teal-500/[0.06] via-background/60 to-sky-500/[0.04] p-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-400">
                  <BarChart3 className="size-3" />
                  Tín hiệu Hải quan thực tế (12T)
                </span>
                <span className="text-xs font-bold text-foreground">
                  {liveMiniSignal.flow === 'EXPORT' ? 'Xuất khẩu' : 'Nhập khẩu'}{' '}
                  {liveMiniSignal.commodityName}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5 text-xs">
                <span className="font-mono text-lg font-black text-foreground">
                  ${fmtNum(liveMiniSignal.latestMil, 1)} tr USD
                </span>
                <span className="text-[11px] text-muted-foreground">
                  ({liveMiniSignal.latestLabel})
                </span>
                {liveMiniSignal.yoyPct != null && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold',
                      liveMiniSignal.yoyPct >= 0
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400',
                    )}
                  >
                    {liveMiniSignal.yoyPct >= 0 ? (
                      <TrendingUp className="size-3" />
                    ) : (
                      <TrendingDown className="size-3" />
                    )}
                    {liveMiniSignal.yoyPct >= 0 ? '+' : ''}
                    {liveMiniSignal.yoyPct}% YoY
                  </span>
                )}
                {liveMiniSignal.momPct != null && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {liveMiniSignal.momPct >= 0 ? '+' : ''}
                    {liveMiniSignal.momPct}% MoM
                  </span>
                )}
                {liveMiniSignal.unitPrice != null && (
                  <span className="rounded bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
                    Đơn giá BQ: ${fmtNum(liveMiniSignal.unitPrice, liveMiniSignal.unitPrice >= 100 ? 0 : 1)}/{liveMiniSignal.unit || 'ĐVT'}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {onOpenMarkets && (
                <button
                  type="button"
                  onClick={() => onOpenMarkets(liveMiniSignal.commodityName, liveMiniSignal.flow)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-400 hover:bg-sky-500/20 transition-colors cursor-pointer"
                >
                  <Globe2 className="size-3" />
                  <span>Xem Thị trường</span>
                </button>
              )}
              {onSelectCommodity && (
                <button
                  type="button"
                  onClick={() => onSelectCommodity(liveMiniSignal.commodityName)}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-[11px] font-semibold text-teal-300 hover:bg-teal-500/20 transition-colors cursor-pointer"
                >
                  <BarChart3 className="size-3" />
                  <span>Mở Ma trận</span>
                </button>
              )}
            </div>
          </div>

          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={liveMiniSignal.points} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id={`miniCustomsGrad-${ticker}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10, fill: '#9EACB9' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tick={{ fontSize: 10, fill: '#9EACB9' }}
                  tickFormatter={(v) => `${fmtNum(Number(v), 0)}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1A1D26',
                    borderColor: 'rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                  formatter={(val) => [`${fmtNum(Number(val), 1)} triệu USD`, 'Kim ngạch']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel ?? ''}
                />
                <Area
                  type="monotone"
                  dataKey="valMil"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  fill={`url(#miniCustomsGrad-${ticker})`}
                  dot={{ r: 2, fill: '#14b8a6' }}
                  activeDot={{ r: 4, fill: '#14b8a6', stroke: '#fff', strokeWidth: 1.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 2. Reservation / Alert warning if any */}
      {profile.reservation && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-300 leading-relaxed">
          <ShieldAlert className="size-4 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <b>Bảo lưu tín hiệu (đọc trước khi dùng):</b> {profile.reservation}
          </div>
        </div>
      )}

      {/* 3. Mảng kinh doanh cốt lõi (Core Business Segments Table) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex size-5 items-center justify-center rounded-md bg-teal-500/10 text-teal-400">
            <FileText className="size-3.5" />
          </span>
          <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Mảng Kinh Doanh Cốt Lõi
          </h4>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/70 bg-background/50">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-muted/60 text-muted-foreground border-b border-border/80 uppercase text-[10px] tracking-wider font-semibold">
                <th className="py-3 px-4 w-[50%]">Mảng sản phẩm</th>
                <th className="py-3 px-4 w-[22%]">Vai trò</th>
                <th className="py-3 px-4 w-[28%] text-right sm:text-left">Chuỗi data hải quan theo dõi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-sans">
              {profile.segments?.map((seg, idx) => (
                <tr key={idx} className="hover:bg-muted/20 transition-colors">
                  <td className="py-3 px-4 align-top">
                    <div className="font-semibold text-foreground text-xs sm:text-sm leading-snug">
                      {seg.ten}
                    </div>
                    {seg.chitiet && (
                      <div className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                        {seg.chitiet}
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-4 align-top">
                    <span className="inline-flex rounded-md bg-secondary/80 border border-border px-2 py-0.5 text-[11px] font-medium text-foreground">
                      {seg.vaitro}
                    </span>
                  </td>

                  <td className="py-3 px-4 align-top text-right sm:text-left">
                    {seg.pill ? (
                      (() => {
                        const resolvedQuery = resolveCommodityQuery(seg.pill)
                        if (!resolvedQuery) {
                          return (
                            <span
                              className="inline-flex items-center gap-1 rounded-md bg-secondary/70 border border-border/80 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                              title="Mảng này không có chuỗi mặt hàng tương ứng trực tiếp trong bảng Hải quan"
                            >
                              {seg.pill}
                            </span>
                          )
                        }
                        if (onSelectCommodity) {
                          return (
                            <button
                              type="button"
                              onClick={() => handleCommodityClick(seg.pill)}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 px-2.5 py-1 text-[11px] font-bold text-teal-300 hover:text-teal-200 transition-all cursor-pointer group"
                              title={`Bấm để xem chuỗi số liệu Hải quan: ${resolvedQuery}`}
                            >
                              <BarChart3 className="size-3 text-teal-400 group-hover:scale-110 transition-transform" />
                              <span>{seg.pill}</span>
                            </button>
                          )
                        }
                        return (
                          <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 border border-teal-500/30 px-2.5 py-1 text-[11px] font-bold text-teal-300">
                            {seg.pill}
                          </span>
                        )
                      })()
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Hai Cột Chuyên Sâu: Thị trường đầu ra & Động lực ảnh hưởng */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        {/* Cột 1: Thị trường đầu ra */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-foreground">
            <span>🎯</span>
            <span>Thị trường đầu ra</span>
          </div>

          <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground list-disc pl-4 marker:text-teal-400">
            {profile.markets?.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: sanitizeHtml(item) }} />
            ))}
          </ul>
        </div>

        {/* Cột 2: Động lực ảnh hưởng */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-foreground">
            <span>⚙️</span>
            <span>Động lực ảnh hưởng</span>
          </div>

          <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground list-disc pl-4 marker:text-sky-400">
            {profile.drivers?.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: sanitizeHtml(item) }} />
            ))}
          </ul>
        </div>
      </div>

      {/* 5. Cột không có data (No data caveat if any) */}
      {profile.no_data && (
        <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground leading-relaxed flex items-start gap-2">
          <span className="text-base leading-none">ℹ️</span>
          <div>
            <b>Đặc thù số liệu Hải quan:</b> {profile.no_data}
          </div>
        </div>
      )}

      {/* 6. Footer Citation & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border/60 pt-4 text-xs text-muted-foreground">
        <div className="italic leading-relaxed">
          {profile.cite ? `Nguồn: ${profile.cite}` : 'Nguồn: Báo cáo thường niên & Công bố thông tin chính thức của doanh nghiệp.'}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showFullPageLink && (
            <Link
              href={`/stock/${ticker}`}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
            >
              <span>Xem trang cổ phiếu {ticker}</span>
              <ArrowUpRight className="size-3" />
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
