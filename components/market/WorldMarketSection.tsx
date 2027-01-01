'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import {
  Globe,
  Coins,
  RefreshCw,
  Clock,
  DollarSign,
  AlertCircle,
  Bitcoin,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  Flame,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { MarketItem, WorldMarketData } from '@/lib/market-service'

interface WorldMarketSectionProps {
  initialData?: WorldMarketData | null
}

function formatUpdatedTimeVN(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      hour12: false,
    }).format(d)
  } catch {
    return iso.slice(11, 16)
  }
}

export function WorldMarketSection({ initialData }: WorldMarketSectionProps) {
  const [data, setData] = useState<WorldMarketData | null>(initialData || null)
  const [loading, setLoading] = useState<boolean>(!initialData)
  const [refreshing, setRefreshing] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showCrypto, setShowCrypto] = useState<boolean>(false)

  const [lastUpdated, setLastUpdated] = useState<string>(() =>
    formatUpdatedTimeVN(initialData?.updatedAt)
  )

  const isFetchingRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isFetchingRef.current) return
    isFetchingRef.current = true
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setErrorMsg(null)

    try {
      const url = isRefresh ? '/api/market/world?refresh=1' : '/api/market/world'
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error('Yêu cầu quá nhanh, vui lòng đợi giây lát')
        }
        throw new Error(`Mã lỗi: ${res.status}`)
      }
      const json = await res.json()
      if (!controller.signal.aborted && json.success && json.data) {
        setData(json.data)
        setLastUpdated(formatUpdatedTimeVN(json.data.updatedAt || json.timestamp))
      } else if (!controller.signal.aborted) {
        setErrorMsg(json.error || 'Không thể cập nhật dữ liệu thị trường')
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('[WorldMarket Fetch Error]:', err)
        setErrorMsg(err?.message || 'Lỗi kết nối máy chủ dữ liệu thị trường')
      }
    } finally {
      isFetchingRef.current = false
      if (!controller.signal.aborted) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!initialData) {
      fetchData()
    }

    // Tự động làm mới mỗi 30 phút (tạm dừng khi tab ẩn để nhẹ tải VPS)
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      fetchData(true)
    }, 30 * 60 * 1000)

    return () => {
      clearInterval(interval)
      abortRef.current?.abort()
    }
  }, [fetchData, initialData])

  const renderTable = (
    title: string,
    items: MarketItem[] = [],
    marketHeader = 'Thị trường',
    icon: any,
    accent: 'emerald' | 'amber' | 'sky' | 'orange' = 'emerald',
    onClose?: () => void
  ) => {
    const Icon = icon
    const accentClasses = {
      emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      sky: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
      orange: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    }[accent]

    return (
      <div className="flex flex-col h-full rounded-xl border border-white/10 bg-[#161a23] shadow-md overflow-hidden transition-all duration-200 hover:border-white/20">
        {/* Table Header */}
        <div className="flex items-center justify-between border-b border-white/8 bg-[#1c222e] px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-md border',
                accentClasses
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F0F3F6] truncate">
              {title}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-medium text-[#9EACB9]">
              {items.length} mục
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-[#9EACB9] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                title="Thu gọn bảng này"
              >
                <span>Thu gọn</span>
                <ChevronUp className="size-3" />
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#12151c]">
              <tr className="border-b border-white/5 text-[11px] font-semibold text-[#8B98A5]">
                <th className="py-2.5 pl-3 pr-2 w-[18%]">{marketHeader}</th>
                <th className="py-2.5 px-2 w-[32%]">Tên</th>
                <th className="py-2.5 px-2 text-right w-[20%]">Giá</th>
                <th className="py-2.5 px-2 text-right w-[12%]">+/-</th>
                <th className="py-2.5 px-2 text-right w-[14%]">% Ngày</th>
                <th className="py-2.5 pr-3 pl-2 text-right w-[10%]">Ngày</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {loading && items.length === 0 ? (
                Array.from({ length: 7 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-2.5 px-3">
                      <div className="h-4 w-full bg-white/5 rounded" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#8B98A5]">
                    Chưa có dữ liệu cho mục này.
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const isUp = row.direction === 'up'
                  const isDown = row.direction === 'down'

                  const changeClass = isUp
                    ? 'text-emerald-400'
                    : isDown
                    ? 'text-rose-400'
                    : 'text-amber-300'

                  return (
                    <tr
                      key={row.id}
                      className="group transition-colors hover:bg-white/[0.03]"
                    >
                      <td
                        className="py-2.5 pl-3 pr-2 font-medium text-[#8B98A5] truncate max-w-[80px]"
                        title={row.market}
                      >
                        {row.market}
                      </td>
                      <td
                        className="py-2.5 px-2 font-semibold text-[#F0F3F6] truncate max-w-[130px]"
                        title={row.fullName || row.name}
                      >
                        <span className="truncate">{row.name}</span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold font-mono text-[#F0F3F6]">
                        {row.price}
                      </td>
                      <td className={cn('py-2.5 px-2 text-right font-mono font-medium', changeClass)}>
                        {row.change}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-medium">
                        <span
                          className={cn(
                            'inline-flex items-center justify-end rounded px-1.5 py-0.5 text-[11px] font-semibold',
                            isUp
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : isDown
                              ? 'bg-rose-500/10 text-rose-400'
                              : 'bg-amber-500/10 text-amber-300'
                          )}
                        >
                          {row.percent}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 pl-2 text-right font-mono text-[11px] text-[#8B98A5]">
                        {row.date}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Bar: Title & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm">
            <Globe className="size-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#F0F3F6]">
              Thị Trường Thế Giới, Tỷ Giá &amp; Giá Vàng
            </h2>
            <div className="flex items-center gap-2 text-xs text-[#9EACB9]">
              <Clock className="size-3.5 text-[#8B98A5]" />
              <span>Cập nhật lúc: <strong className="font-mono text-[#F0F3F6]">{lastUpdated}</strong></span>
              <span className="text-white/20">•</span>
              <span>Tự động làm mới mỗi 30 phút</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {errorMsg && (
            <div className="flex items-center gap-1.5 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#161a23] px-3 py-1.5 text-xs font-semibold text-[#F0F3F6] shadow-sm transition-all hover:bg-white/5 hover:text-white disabled:opacity-50 cursor-pointer"
            title="Làm mới dữ liệu ngay"
          >
            <RefreshCw className={cn('size-3.5 text-emerald-400', refreshing && 'animate-spin')} />
            <span>{refreshing ? 'Đang tải...' : 'Làm mới'}</span>
          </button>
        </div>
      </div>

      {/* 3 BẢNG CHÍNH CÂN ĐỐI: CHỨNG KHOÁN THẾ GIỚI - TỶ GIÁ & LÃI SUẤT MỸ - GIÁ VÀNG SJC & THẾ GIỚI */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0">
          {renderTable('Chứng khoán thế giới', data?.worldStock, 'Thị trường', Globe, 'emerald')}
        </div>

        <div className="min-w-0">
          {renderTable('Tỷ giá & Lợi suất Mỹ', data?.changeRate, 'Cặp tiền', DollarSign, 'sky')}
        </div>

        <div className="min-w-0">
          {renderTable('Giá vàng SJC & Thế giới (k = nghìn đ/lượng)', data?.goldPrice, 'Thị trường', Coins, 'amber')}
        </div>
      </div>

      {/* THANH MỞ RỘNG CRYPTO & CHUYỂN NHANH SANG TRUNG TÂM 52 HÀNG HÓA */}
      <div className="rounded-xl border border-white/8 bg-[#161a23]/60 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCrypto((prev) => !prev)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-sm',
                showCrypto
                  ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300 shadow-emerald-500/10'
                  : 'border-white/10 bg-[#212631] text-[#9EACB9] hover:bg-white/10 hover:text-[#F0F3F6]'
              )}
            >
              <Bitcoin className="size-3.5 text-orange-400" />
              <span>Tiền mã hóa (Crypto) {data?.crypto ? `(${data.crypto.length})` : ''}</span>
              {showCrypto ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>
          </div>

          <Link
            href="/hang-hoa"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-all"
          >
            <Flame className="size-3.5 text-amber-400" />
            <span>Theo dõi 52 Hàng hóa, Sợi, Thép, Dầu &amp; Cước vận tải biển</span>
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        {showCrypto && (
          <div className="mt-4 pt-4 border-t border-white/8">
            {renderTable('Tiền mã hóa (Crypto)', data?.crypto, 'Mã', Bitcoin, 'orange', () =>
              setShowCrypto(false)
            )}
          </div>
        )}
      </div>
    </div>
  )
}
