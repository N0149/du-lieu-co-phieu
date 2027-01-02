'use client'

import React, { useState, useMemo, useEffect, useRef } from 'react'
import { LivePortCall, formatMaritimeSource } from '@/lib/maritime-types'
import { useAuth } from '@/lib/use-auth'
import {
  Ship,
  Search,
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  ExternalLink,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react'
import Link from 'next/link'

interface Props {
  calls: LivePortCall[]
  trackedTickers?: string[]
  totalCount?: number
  availableTickers?: string[]
  serverPaginated?: boolean
  todayIso?: string
}

const PAGE_SIZE = 25

export function LivePortCallsTable({
  calls,
  trackedTickers = [],
  totalCount,
  availableTickers,
  serverPaginated: serverPaginatedProp = false,
  todayIso,
}: Props) {
  const { isLoggedIn } = useAuth()
  const serverPaginated = serverPaginatedProp || isLoggedIn
  const needsInitialPageHydration =
    serverPaginated && calls.length < Math.min(PAGE_SIZE, totalCount ?? PAGE_SIZE)

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filterDirection, setFilterDirection] = useState<string>('all')
  const [filterTicker, setFilterTicker] = useState<string>('all')
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')
  const [currentPage, setCurrentPage] = useState(1)

  // State cho chế độ phân trang server-side (/api/maritime/port-calls)
  const [remoteCalls, setRemoteCalls] = useState<LivePortCall[]>(calls)
  const [remoteTotal, setRemoteTotal] = useState<number>(totalCount ?? calls.length)
  const [loadingRemote, setLoadingRemote] = useState(false)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const isFirstRender = useRef(true)

  const effectiveTodayIso = useMemo(
    () => todayIso || new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10),
    [todayIso]
  )

  const trackedSet = useMemo(
    () => new Set(trackedTickers.map((t) => t.toUpperCase())),
    [trackedTickers],
  )

  // Debounce từ khóa tìm kiếm 250ms khi dùng API server
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), serverPaginated ? 250 : 0)
    return () => clearTimeout(t)
  }, [searchTerm, serverPaginated])

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, filterDirection, filterTicker, sortOrder])

  // Tải trang dữ liệu từ API 0ms trên VPS khi user chuyển trang / lọc / tìm kiếm hoặc hydrate đủ 25 dòng trang 1 từ ISR preview 8 dòng
  useEffect(() => {
    if (!serverPaginated) return
    const isDefaultInitialState =
      currentPage === 1 &&
      !debouncedSearch &&
      filterDirection === 'all' &&
      filterTicker === 'all' &&
      sortOrder === 'desc'

    if (isFirstRender.current) {
      isFirstRender.current = false
      if (isDefaultInitialState && !needsInitialPageHydration) return
    }

    if (isDefaultInitialState && !needsInitialPageHydration) {
      setRemoteCalls(calls)
      setRemoteTotal(totalCount ?? calls.length)
      setRemoteError(null)
      return
    }

    const controller = new AbortController()
    setLoadingRemote(true)
    setRemoteError(null)

    const qs = new URLSearchParams({
      page: String(currentPage),
      pageSize: String(PAGE_SIZE),
      sort: sortOrder,
    })
    if (debouncedSearch) qs.set('q', debouncedSearch)
    if (filterDirection !== 'all') qs.set('direction', filterDirection)
    if (filterTicker !== 'all') qs.set('ticker', filterTicker)

    fetch(`/api/maritime/port-calls?${qs.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const b = await res.json().catch(() => null)
          throw new Error(b?.error || `HTTP ${res.status}`)
        }
        return res.json()
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setRemoteCalls(Array.isArray(data.items) ? data.items : [])
        setRemoteTotal(typeof data.total === 'number' ? data.total : 0)
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setRemoteError(err instanceof Error ? err.message : 'Lỗi tải danh sách chuyến tàu')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRemote(false)
      })

    return () => controller.abort()
  }, [serverPaginated, needsInitialPageHydration, currentPage, debouncedSearch, filterDirection, filterTicker, sortOrder, calls, totalCount])

  const uniqueTickers = useMemo(() => {
    if (availableTickers && availableTickers.length > 0) return availableTickers
    const set = new Set<string>()
    calls.forEach((c) => {
      if (c.stock_ticker) set.add(c.stock_ticker)
    })
    return Array.from(set).sort()
  }, [calls, availableTickers])

  const localFilteredCalls = useMemo(() => {
    if (serverPaginated) return []
    return calls
      .filter((c) => {
        const matchSearch =
          !debouncedSearch ||
          c.vessel_name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
          (c.berth_name && c.berth_name.toLowerCase().includes(debouncedSearch.toLowerCase()))

        const matchDir =
          filterDirection === 'all' ||
          (filterDirection === 'in' && c.call_direction === 'in') ||
          (filterDirection === 'out' && c.call_direction === 'out') ||
          (filterDirection === 'shift' && c.call_direction !== 'in' && c.call_direction !== 'out')

        const matchTicker =
          filterTicker === 'all' ||
          (filterTicker === 'mapped' && c.stock_ticker) ||
          c.stock_ticker === filterTicker

        return matchSearch && matchDir && matchTicker
      })
      .sort((a, b) => {
        const timeA = a.scheduled_time || a.call_date || ''
        const timeB = b.scheduled_time || b.call_date || ''
        const cmp = timeB.localeCompare(timeA)
        if (cmp !== 0) {
          return sortOrder === 'desc' ? cmp : -cmp
        }
        return sortOrder === 'desc' ? (b.id || 0) - (a.id || 0) : (a.id || 0) - (b.id || 0)
      })
  }, [serverPaginated, calls, debouncedSearch, filterDirection, filterTicker, sortOrder])

  const effectiveTotal = serverPaginated ? remoteTotal : localFilteredCalls.length
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedCalls = serverPaginated
    ? remoteCalls
    : localFilteredCalls.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <div className="rounded-xl border border-white/8 bg-[#212631] p-5 sm:p-6 shadow-[0_4px_20px_rgba(0,0,0,0.25)] space-y-4">
      {/* Table Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/8 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm">
              <RefreshCw className="size-4 animate-spin-slow" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#F0F3F6] tracking-tight flex items-center gap-2">
                <span>Nhật Ký Tàu Cập Cảng Gần Nhất (Dữ Liệu Thật)</span>
                <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20 inline-flex items-center gap-1.5">
                  {loadingRemote && <Loader2 className="size-3 animate-spin" />}
                  {effectiveTotal.toLocaleString('vi-VN')} chuyến
                </span>
              </h3>
              <p className="text-xs text-[#9EACB9] mt-0.5">
                Cập nhật tự động từ CSDL Cảng vụ Hải Phòng &amp; Hoa tiêu Miền Nam
              </p>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Box */}
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3 top-2.5 size-3.5 text-[#9EACB9]" />
            <input
              type="text"
              placeholder="Tìm tên tàu, bến cảng..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#1A1D26] py-2 pl-9 pr-3 text-xs text-[#F0F3F6] placeholder:text-[#64748B] focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 focus:outline-none transition-all"
            />
          </div>

          {/* Direction Filter */}
          <select
            value={filterDirection}
            onChange={(e) => setFilterDirection(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#1A1D26] py-2 px-3 text-xs text-[#F0F3F6] focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 focus:outline-none transition-all cursor-pointer"
          >
            <option value="all">Mọi hướng (Vào / Ra)</option>
            <option value="in">🚢 Tàu Vào Cảng</option>
            <option value="out">⚓ Tàu Rời Cảng</option>
            <option value="shift">🔄 Dời Bến</option>
          </select>

          {/* Stock Ticker Filter */}
          <select
            value={filterTicker}
            onChange={(e) => setFilterTicker(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#1A1D26] py-2 px-3 text-xs text-[#F0F3F6] focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 focus:outline-none transition-all cursor-pointer"
          >
            <option value="all">Tất cả mã cảng</option>
            <option value="mapped">Chỉ mã có gắn bến</option>
            {uniqueTickers.map((t) => (
              <option key={t} value={t}>
                Mã {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto rounded-lg border border-white/8 bg-[#1A1D26]/40">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#1A1D26] text-[#9EACB9] border-b border-white/8 uppercase text-[11px] tracking-wider font-semibold">
              <th
                className="py-3 px-3.5 cursor-pointer select-none hover:text-[#F0F3F6] transition-colors group"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                title={sortOrder === 'desc' ? 'Đang xếp: Mới nhất → Cũ nhất (Nhấn để đổi)' : 'Đang xếp: Cũ nhất → Mới nhất (Nhấn để đổi)'}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <span>Thời gian</span>
                  <span className="text-emerald-400">
                    {sortOrder === 'desc' ? (
                      <ArrowDown className="size-3" />
                    ) : (
                      <ArrowUp className="size-3" />
                    )}
                  </span>
                </div>
              </th>
              <th className="py-3 px-3.5 font-bold">Tên tàu</th>
              <th className="py-3 px-3.5 font-bold">Hướng</th>
              <th className="py-3 px-3.5 font-bold">Trọng tải (DWT)</th>
              <th className="py-3 px-3.5 font-bold">Kích thước (LOA/Mớn)</th>
              <th className="py-3 px-3.5 font-bold">Cầu bến cập</th>
              <th className="py-3 px-3.5 font-bold">Mã Cổ Phiếu</th>
              <th className="py-3 px-3.5 font-bold">Nguồn</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono">
            {remoteError ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-amber-300 font-sans text-xs">
                  Lỗi tải dữ liệu chuyến tàu ({remoteError}). Vui lòng thử lại.
                </td>
              </tr>
            ) : paginatedCalls.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-[#9EACB9] font-sans">
                  Không tìm thấy chuyến tàu nào phù hợp với bộ lọc tìm kiếm.
                </td>
              </tr>
            ) : (
              paginatedCalls.map((c, idx) => {
                const isIn = c.call_direction === 'in'
                const isOut = c.call_direction === 'out'
                const isScheduledFuture = Boolean(c.call_date && String(c.call_date).slice(0, 10) > effectiveTodayIso)
                const tickerUpper = c.stock_ticker ? c.stock_ticker.toUpperCase() : null
                const tickerHref = tickerUpper
                  ? trackedSet.has(tickerUpper)
                    ? `/cang/${tickerUpper.toLowerCase()}`
                    : `/stock/${tickerUpper}`
                  : null

                return (
                  <tr key={c.id || idx} className="hover:bg-white/[0.03] transition-colors font-sans group">
                    <td className="py-3 px-3.5 whitespace-nowrap text-[#9EACB9] font-mono text-xs">
                      <div className="inline-flex items-center gap-1.5">
                        <span>{c.scheduled_time ? c.scheduled_time.slice(5, 16) : c.call_date}</span>
                        {isScheduledFuture && (
                          <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-sans font-bold text-amber-300">
                            Dự kiến
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3.5 font-bold text-[#F0F3F6] whitespace-nowrap group-hover:text-emerald-400 transition-colors">
                      <div className="flex items-center gap-2">
                        <Ship className="size-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate max-w-[190px]">{c.vessel_name}</span>
                      </div>
                    </td>

                    <td className="py-3 px-3.5 whitespace-nowrap">
                      {isIn && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-400 px-2.5 py-0.5 text-[10px] font-medium border border-emerald-500/20">
                          <ArrowDownRight className="size-3" />
                          Vào cảng
                        </span>
                      )}
                      {isOut && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 text-blue-400 px-2.5 py-0.5 text-[10px] font-medium border border-blue-500/20">
                          <ArrowUpRight className="size-3" />
                          Rời cảng
                        </span>
                      )}
                      {!isIn && !isOut && (
                        <span className="inline-flex items-center rounded-full bg-amber-500/10 text-amber-400 px-2.5 py-0.5 text-[10px] font-medium border border-amber-500/20">
                          Dời bến
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3.5 whitespace-nowrap font-bold text-emerald-400 font-mono">
                      {c.dwt && c.dwt > 0 ? c.dwt.toLocaleString('vi-VN') + ' DWT' : '—'}
                    </td>

                    <td className="py-3 px-3.5 whitespace-nowrap text-xs text-[#9EACB9] font-mono">
                      {c.loa ? `${c.loa}m` : '—'} / {c.draft ? `${c.draft}m` : '—'}
                    </td>

                    <td className="py-3 px-3.5 font-medium text-[#F0F3F6] whitespace-nowrap max-w-[170px] truncate" title={c.berth_name || ''}>
                      {c.berth_name || '—'}
                    </td>

                    <td className="py-3 px-3.5 whitespace-nowrap">
                      {tickerUpper && tickerHref ? (
                        <Link
                          href={tickerHref}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-400 hover:bg-emerald-500 hover:text-white transition-all shadow-xs"
                        >
                          <span>{tickerUpper}</span>
                          <ExternalLink className="size-3" />
                        </Link>
                      ) : (
                        <span className="text-[#64748B] text-xs">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3.5 whitespace-nowrap text-[11px] text-[#9EACB9]">
                      {formatMaritimeSource(c.source, c.authority_id)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {effectiveTotal > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#9EACB9]">
          <span>
            Hiển thị <strong className="text-[#F0F3F6]">{(safePage - 1) * PAGE_SIZE + 1}</strong> –{' '}
            <strong className="text-[#F0F3F6]">{Math.min(safePage * PAGE_SIZE, effectiveTotal)}</strong> trong tổng số{' '}
            <strong className="text-emerald-400">{effectiveTotal.toLocaleString('vi-VN')}</strong> chuyến
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#1A1D26] text-[#F0F3F6] hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <span className="px-2 font-mono text-xs text-[#F0F3F6]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#1A1D26] text-[#F0F3F6] hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
