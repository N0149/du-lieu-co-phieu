'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StockOrderBookPayload } from '@/lib/intraday-eod-service'

interface StockOrderBookCardProps {
  symbol: string
  className?: string
}

// Cache phía client theo phiên truy cập để chuyển tab / quay lại mã cũ hiển thị 0ms
const clientOrderBookCache = new Map<string, { data: StockOrderBookPayload; fetchedAt: number }>()
const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000

function fmtVol(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return '—'
  return Math.round(v).toLocaleString('vi-VN')
}

function fmtCompactVol(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return '0'
  if (v >= 1_000_000) {
    return `${(v / 1_000_000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M`
  }
  if (v >= 10_000) {
    return `${(v / 1_000).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} K`
  }
  return Math.round(v).toLocaleString('vi-VN')
}

function fmtPrice(p: number | null | undefined): string {
  if (p == null || !Number.isFinite(p) || p <= 0) return '—'
  return p.toFixed(2)
}

function fmtChange(c: number): string {
  if (!Number.isFinite(c)) return '0.00'
  if (c > 0) return `+${c.toFixed(2)}`
  return c.toFixed(2)
}

function getPriceColorClass(
  price: number | null | undefined,
  refPrice: number | null | undefined,
  ceilingPrice: number | null | undefined,
  floorPrice: number | null | undefined
): string {
  if (price == null || !Number.isFinite(price) || price <= 0) return 'text-[#787b86]'
  if (ceilingPrice != null && Math.abs(price - ceilingPrice) < 0.005) return 'text-[#d946ef]'
  if (floorPrice != null && Math.abs(price - floorPrice) < 0.005) return 'text-[#38bdf8]'
  if (refPrice == null || !Number.isFinite(refPrice) || refPrice <= 0) return 'text-[#d1d4dc]'
  if (Math.abs(price - refPrice) < 0.005) return 'text-[#f5c842]'
  return price > refPrice ? 'text-[#26a69a]' : 'text-[#ef5350]'
}

export function StockOrderBookCard({ symbol, className }: StockOrderBookCardProps) {
  const sym = symbol.toUpperCase().trim()
  const [data, setData] = useState<StockOrderBookPayload | null>(() => {
    const cached = clientOrderBookCache.get(sym)
    return cached && Date.now() - cached.fetchedAt < CLIENT_CACHE_TTL_MS ? cached.data : null
  })
  const [loading, setLoading] = useState<boolean>(() => !data)
  const [error, setError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const lastSymRef = React.useRef(sym)

  useEffect(() => {
    const controller = new AbortController()
    const isSymbolChanged = lastSymRef.current !== sym
    if (isSymbolChanged) {
      lastSymRef.current = sym
      if (reloadTick !== 0) {
        setReloadTick(0)
      }
    }

    const cached = clientOrderBookCache.get(sym)
    const allowCache = isSymbolChanged || reloadTick === 0
    if (allowCache && cached && Date.now() - cached.fetchedAt < CLIENT_CACHE_TTL_MS) {
      setData(cached.data)
      setLoading(false)
      setError(null)
      return () => controller.abort()
    }

    if (isSymbolChanged) {
      setData(null)
    }

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const isManualRefresh = !allowCache
        const url = isManualRefresh
          ? `/api/stock/${encodeURIComponent(sym)}/orderbook?refresh=1`
          : `/api/stock/${encodeURIComponent(sym)}/orderbook`
        const res = await fetch(url, {
          signal: controller.signal,
          ...(isManualRefresh ? { cache: 'no-store' as const } : {}),
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const json = (await res.json()) as StockOrderBookPayload
        if (controller.signal.aborted) return
        clientOrderBookCache.set(sym, { data: json, fetchedAt: Date.now() })
        setData(json)
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return
        setError('Chưa tải được dữ liệu sổ lệnh & khớp lệnh')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    load()
    return () => {
      controller.abort()
    }
  }, [sym, reloadTick])

  const orderBookMetrics = useMemo(() => {
    const bids = data?.orderBook?.bids ?? []
    const asks = data?.orderBook?.asks ?? []
    const maxLevelVol = Math.max(
      1,
      ...bids.map((b) => b.volume),
      ...asks.map((a) => a.volume)
    )
    const totalBid = data?.orderBook?.totalBidVol ?? 0
    const totalAsk = data?.orderBook?.totalAskVol ?? 0
    const totalBook = totalBid + totalAsk
    const bidRatioPct = totalBook > 0 ? Math.round((totalBid / totalBook) * 100) : 50

    const bestBid = bids[0]?.priceK ?? null
    const bestAsk = asks[0]?.priceK ?? null
    let spreadVal: number | null = null
    let spreadPct: number | null = null
    if (bestBid != null && bestAsk != null && bestBid > 0 && bestAsk >= bestBid) {
      spreadVal = Math.round((bestAsk - bestBid) * 100) / 100
      spreadPct = Math.round((spreadVal / bestBid) * 10000) / 100
    }

    let balanceLabel = 'Cung cầu cân bằng'
    let balanceColor = 'text-[#9ca3af]'
    if (totalBook === 0) {
      balanceLabel = 'Chưa có lệnh kê'
    } else if (totalAsk === 0 && totalBid > 0) {
      balanceLabel = 'Trắng bên bán'
      balanceColor = 'text-[#26a69a]'
    } else if (totalBid === 0 && totalAsk > 0) {
      balanceLabel = 'Trắng bên mua'
      balanceColor = 'text-[#ef5350]'
    } else if (bidRatioPct >= 62) {
      balanceLabel = 'Cầu áp đảo'
      balanceColor = 'text-[#26a69a]'
    } else if (bidRatioPct <= 38) {
      balanceLabel = 'Cung áp đảo'
      balanceColor = 'text-[#ef5350]'
    }

    return {
      bids,
      asks,
      maxLevelVol,
      totalBid,
      totalAsk,
      totalBook,
      bidRatioPct,
      spreadVal,
      spreadPct,
      balanceLabel,
      balanceColor,
    }
  }, [data])

  const refPrice = data?.refPrice ?? null
  const ceilingPrice = data?.ceilingPrice ?? null
  const floorPrice = data?.floorPrice ?? null
  const matches = data?.matches ?? []
  const stats = data?.stats

  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl border border-[#2B2B43] bg-[#131722] text-[#d1d4dc] shadow-lg overflow-hidden',
        className
      )}
    >
      {/* ── 1. HEADER BAR ── */}
      <div className="flex items-center justify-between gap-2 border-b border-[#2A2E39] bg-[#1E222D]/95 px-3.5 py-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold tracking-wide text-white truncate">
            Sổ lệnh &amp; Khớp lệnh
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="rounded-md border border-[#2B2B43]/70 bg-[#131722] px-1.5 py-0.5 font-mono text-[10px] text-[#787b86]">
            đơn vị: k₫
          </span>
          {data?.tradingDate && (
            <span className="rounded-md border border-[#2B2B43] bg-[#131722] px-2 py-0.5 font-mono text-[10.5px] text-[#9ca3af]">
              Chốt {data.tradingDate}
            </span>
          )}
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            disabled={loading}
            title="Tải lại dữ liệu"
            className="flex size-6 items-center justify-center rounded-md border border-transparent text-[#8b949e] hover:border-[#2B2B43] hover:bg-[#131722] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* ── BODY ── */}
      {loading && !data ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2.5 p-6 text-[#8b949e]">
          <Loader2 className="size-5 animate-spin text-[#26a69a]" />
          <span className="text-xs">Đang tải sổ lệnh &amp; khớp lệnh {sym}...</span>
        </div>
      ) : error && !data ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2.5 p-6 text-center">
          <p className="text-xs text-[#9ca3af]">{error}</p>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="rounded-lg border border-[#2B2B43] bg-[#1E222D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2A2E39] transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          {/* ── 2. SỔ LỆNH 3 BƯỚC GIÁ ĐÓNG CỬA ── */}
          <div className="px-3 pt-2.5 pb-2.5 border-b border-[#2A2E39] shrink-0">
            {/* Cột tiêu đề */}
            <div className="grid grid-cols-4 text-[10px] font-semibold uppercase tracking-wider text-[#787b86] pb-1.5">
              <div className="text-left">KL MUA</div>
              <div className="text-right pr-2">GIÁ MUA</div>
              <div className="text-left pl-2">GIÁ BÁN</div>
              <div className="text-right">KL BÁN</div>
            </div>

            {/* 3 hàng bước giá */}
            <div className="space-y-1 font-mono tabular-nums text-[12px]">
              {[0, 1, 2].map((idx) => {
                const bid = orderBookMetrics.bids[idx]
                const ask = orderBookMetrics.asks[idx]
                const bidBarPct = bid && bid.volume > 0
                  ? Math.max(8, Math.round((bid.volume / orderBookMetrics.maxLevelVol) * 100))
                  : 0
                const askBarPct = ask && ask.volume > 0
                  ? Math.max(8, Math.round((ask.volume / orderBookMetrics.maxLevelVol) * 100))
                  : 0

                return (
                  <div key={idx} className="grid grid-cols-2 gap-1">
                    {/* Nửa Trái: MUA */}
                    <div className="relative flex items-center justify-between h-6 rounded-[4px] px-1.5 overflow-hidden bg-[#181C27]">
                      {bid && (
                        <div
                          className="absolute inset-y-0 right-0 bg-[#26a69a]/18 pointer-events-none transition-all"
                          style={{ width: `${bidBarPct}%` }}
                        />
                      )}
                      <span className="relative z-10 font-semibold text-[#e2e8f0]">
                        {bid ? fmtVol(bid.volume) : '—'}
                      </span>
                      <span
                        className={cn(
                          'relative z-10 font-bold',
                          getPriceColorClass(bid?.priceK, refPrice, ceilingPrice, floorPrice)
                        )}
                      >
                        {bid ? fmtPrice(bid.priceK) : '—'}
                      </span>
                    </div>

                    {/* Nửa Phải: BÁN */}
                    <div className="relative flex items-center justify-between h-6 rounded-[4px] px-1.5 overflow-hidden bg-[#181C27]">
                      {ask && (
                        <div
                          className="absolute inset-y-0 left-0 bg-[#ef5350]/18 pointer-events-none transition-all"
                          style={{ width: `${askBarPct}%` }}
                        />
                      )}
                      <span
                        className={cn(
                          'relative z-10 font-bold',
                          getPriceColorClass(ask?.priceK, refPrice, ceilingPrice, floorPrice)
                        )}
                      >
                        {ask ? fmtPrice(ask.priceK) : '—'}
                      </span>
                      <span className="relative z-10 font-semibold text-[#e2e8f0]">
                        {ask ? fmtVol(ask.volume) : '—'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Thanh Dư mua / Dư bán (3 bước giá đóng cửa) */}
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center gap-2 text-[11px]">
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[#8b949e]">Dư mua</span>
                  <span className="font-mono font-bold text-[#26a69a]">
                    {fmtCompactVol(orderBookMetrics.totalBid)}
                  </span>
                </div>

                <div className="flex-1 h-1.5 rounded-full bg-[#2A2E39] overflow-hidden flex">
                  {orderBookMetrics.totalBook > 0 && (
                    <>
                      <div
                        className="h-full bg-[#26a69a] transition-all"
                        style={{ width: `${orderBookMetrics.bidRatioPct}%` }}
                      />
                      <div
                        className="h-full bg-[#ef5350] transition-all"
                        style={{ width: `${100 - orderBookMetrics.bidRatioPct}%` }}
                      />
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono font-bold text-[#ef5350]">
                    {fmtCompactVol(orderBookMetrics.totalAsk)}
                  </span>
                  <span className="text-[#8b949e]">Dư bán</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10.5px] text-[#8b949e]">
                <span className="font-mono">
                  {orderBookMetrics.spreadVal != null && orderBookMetrics.spreadPct != null
                    ? `Chênh lệch ${orderBookMetrics.spreadVal.toFixed(2)} · ${orderBookMetrics.spreadPct.toFixed(2)}%`
                    : 'Sổ lệnh kê cuối phiên'}
                </span>
                <span className={cn('font-medium', orderBookMetrics.balanceColor)}>
                  {orderBookMetrics.balanceLabel}
                </span>
              </div>
            </div>
          </div>

          {/* ── 3. TIÊU ĐỀ KHỚP LỆNH & THỐNG KÊ ĐỦ LỆNH ── */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#181C27]/80 border-b border-[#2A2E39] shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#d1d4dc]">
              KHỚP LỆNH
            </span>
            {stats && stats.totalOrders > 0 ? (
              <span className="font-mono text-[11px] text-[#9ca3af]">
                {stats.isPartial
                  ? `${stats.totalOrders} lệnh mới nhất · TB ${fmtVol(stats.avgVolumePerOrder)}/lệnh`
                  : `${stats.totalOrders.toLocaleString('en-US')} lệnh · TB ${fmtVol(stats.avgVolumePerOrder)}/lệnh`}
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[#787b86]">0 lệnh</span>
            )}
          </div>

          {/* ── 4. BẢNG LỊCH SỬ KHỚP LỆNH ── */}
          {matches.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-medium text-[#9ca3af]">
                Chưa có giao dịch khớp lệnh trong phiên
              </p>
              <p className="mt-1 text-[11px] text-[#6b7280]">
                Các lệnh kê mua/kê bán cuối phiên vẫn hiển thị phía trên nếu có.
              </p>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
              <table className="w-full border-collapse font-mono tabular-nums text-[11.5px]">
                <thead className="sticky top-0 z-10 bg-[#131722] border-b border-[#2A2E39]/80 text-[10px] font-sans font-semibold text-[#787b86]">
                  <tr>
                    <th className="py-1.5 pl-3 pr-1 text-left font-semibold">Giờ</th>
                    <th className="py-1.5 px-1 text-right font-semibold">Giá</th>
                    <th className="py-1.5 px-1 text-right font-semibold">+/-</th>
                    <th className="py-1.5 px-1 text-right font-semibold">KL</th>
                    <th className="py-1.5 pl-1 pr-3 text-center font-semibold w-8">M/B</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A2E39]/40">
                  {matches.map((item, idx) => {
                    const priceCls = getPriceColorClass(
                      item.p,
                      refPrice,
                      ceilingPrice,
                      floorPrice
                    )
                    const chgCls =
                      item.c > 0
                        ? 'text-[#26a69a]'
                        : item.c < 0
                        ? 'text-[#ef5350]'
                        : 'text-[#f5c842]'

                    return (
                      <tr
                        key={`${item.t}-${idx}`}
                        className="hover:bg-[#1E222D]/80 transition-colors"
                      >
                        <td className="py-1 pl-3 pr-1 text-left text-[#9ca3af] whitespace-nowrap">
                          {item.t}
                        </td>
                        <td className={cn('py-1 px-1 text-right font-bold whitespace-nowrap', priceCls)}>
                          {fmtPrice(item.p)}
                        </td>
                        <td className={cn('py-1 px-1 text-right whitespace-nowrap', chgCls)}>
                          {fmtChange(item.c)}
                        </td>
                        <td className="py-1 px-1 text-right font-semibold text-[#e2e8f0] whitespace-nowrap">
                          {fmtVol(item.v)}
                        </td>
                        <td className="py-1 pl-1 pr-3 text-center font-bold whitespace-nowrap">
                          {item.s === 'M' ? (
                            <span className="text-[#26a69a]">M</span>
                          ) : item.s === 'B' ? (
                            <span className="text-[#ef5350]">B</span>
                          ) : (
                            <span className="text-[#6b7280]">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* ── 5. FOOTER TỔNG KẾT MUA / BÁN CHỦ ĐỘNG TRONG PHIÊN ── */}
          {stats && stats.activeBuyVol + stats.activeSellVol > 0 && (
            <div className="border-t border-[#2A2E39] bg-[#181C27]/90 px-3 py-2 shrink-0">
              <div className="flex items-center justify-between text-[10.5px] font-mono mb-1">
                <span className="text-[#26a69a] font-semibold">
                  Mua CĐ {stats.buyPct.toFixed(0)}% ({fmtCompactVol(stats.activeBuyVol)})
                </span>
                <span className="text-[#ef5350] font-semibold">
                  Bán CĐ {stats.sellPct.toFixed(0)}% ({fmtCompactVol(stats.activeSellVol)})
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#2A2E39] overflow-hidden flex">
                <div
                  className="h-full bg-[#26a69a] transition-all"
                  style={{ width: `${stats.buyPct}%` }}
                />
                <div
                  className="h-full bg-[#ef5350] transition-all"
                  style={{ width: `${stats.sellPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
