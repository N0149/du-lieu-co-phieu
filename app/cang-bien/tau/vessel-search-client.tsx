'use client'

import React, { useState, useMemo, useEffect, useRef } from 'react'
import { Ship, Search, ExternalLink, Navigation, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { formatAuthorityName, type VesselDirectoryItem } from '@/lib/maritime-types'
import { useAuth } from '@/lib/use-auth'

interface Props {
  initialVessels: VesselDirectoryItem[]
  trackedTickers?: string[]
  totalCount?: number
  serverPaginated?: boolean
}

const PAGE_SIZE = 24

export function VesselSearchClient({
  initialVessels,
  trackedTickers = [],
  totalCount,
  serverPaginated: serverPaginatedProp = false,
}: Props) {
  const { isLoggedIn } = useAuth()
  const serverPaginated = serverPaginatedProp || isLoggedIn
  const needsInitialPageHydration =
    serverPaginated && initialVessels.length < Math.min(PAGE_SIZE, totalCount ?? PAGE_SIZE)

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [minDwt, setMinDwt] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState(1)

  const [remoteVessels, setRemoteVessels] = useState<VesselDirectoryItem[]>(initialVessels)
  const [remoteTotal, setRemoteTotal] = useState<number>(totalCount ?? initialVessels.length)
  const [loadingRemote, setLoadingRemote] = useState(false)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const isFirstRender = useRef(true)

  const trackedSet = useMemo(
    () => new Set(trackedTickers.map((t) => t.toUpperCase())),
    [trackedTickers],
  )

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), serverPaginated ? 250 : 0)
    return () => clearTimeout(t)
  }, [searchTerm, serverPaginated])

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, minDwt])

  useEffect(() => {
    if (!serverPaginated) return
    const isDefaultInitialState = currentPage === 1 && !debouncedSearch && minDwt === 0

    if (isFirstRender.current) {
      isFirstRender.current = false
      if (isDefaultInitialState && !needsInitialPageHydration) return
    }

    if (isDefaultInitialState && !needsInitialPageHydration) {
      setRemoteVessels(initialVessels)
      setRemoteTotal(totalCount ?? initialVessels.length)
      setRemoteError(null)
      return
    }

    const controller = new AbortController()
    setLoadingRemote(true)
    setRemoteError(null)

    const qs = new URLSearchParams({
      page: String(currentPage),
      pageSize: String(PAGE_SIZE),
    })
    if (debouncedSearch) qs.set('q', debouncedSearch)
    if (minDwt > 0) qs.set('minDwt', String(minDwt))

    fetch(`/api/maritime/vessels?${qs.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const b = await res.json().catch(() => null)
          throw new Error(b?.error || `HTTP ${res.status}`)
        }
        return res.json()
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setRemoteVessels(Array.isArray(data.items) ? data.items : [])
        setRemoteTotal(typeof data.total === 'number' ? data.total : 0)
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setRemoteError(err instanceof Error ? err.message : 'Lỗi tải danh sách tàu biển')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRemote(false)
      })

    return () => controller.abort()
  }, [serverPaginated, needsInitialPageHydration, currentPage, debouncedSearch, minDwt, initialVessels, totalCount])

  const localFiltered = useMemo(() => {
    if (serverPaginated) return []
    const q = debouncedSearch.toLowerCase()
    return initialVessels.filter((v) => {
      const matchSearch =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.lastBerth.toLowerCase().includes(q) ||
        (v.stockTicker && v.stockTicker.toLowerCase().includes(q)) ||
        formatAuthorityName(v.authority).toLowerCase().includes(q)

      const matchDwt = minDwt === 0 || v.dwt >= minDwt
      return matchSearch && matchDwt
    })
  }, [serverPaginated, initialVessels, debouncedSearch, minDwt])

  const effectiveTotal = serverPaginated ? remoteTotal : localFiltered.length
  const displayTotal =
    !serverPaginated && !debouncedSearch && minDwt === 0 && typeof totalCount === 'number'
      ? totalCount
      : effectiveTotal
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const pageItems = serverPaginated
    ? remoteVessels
    : localFiltered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <div className="space-y-6">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 sm:p-5 shadow-2xl shadow-black/40">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-3 size-4 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm tên tàu, bến cảng, cảng vụ hoặc mã CK..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-[#1e2430] bg-[#12151c] py-2.5 pl-10 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30 focus:outline-none transition-all"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <select
            value={minDwt}
            onChange={(e) => setMinDwt(Number(e.target.value))}
            className="rounded-xl border border-[#1e2430] bg-[#12151c] py-2 px-3 text-xs text-slate-200 focus:border-teal-500 focus:outline-none font-bold cursor-pointer"
          >
            <option value={0}>Mọi cỡ tàu (DWT)</option>
            <option value={5000}>Tàu &gt; 5.000 DWT</option>
            <option value={20000}>Tàu &gt; 20.000 DWT</option>
            <option value={50000}>Siêu tàu &gt; 50.000 DWT</option>
          </select>
          <span className="text-xs text-slate-400 font-semibold whitespace-nowrap inline-flex items-center gap-1.5">
            {loadingRemote && <Loader2 className="size-3.5 animate-spin text-teal-400" />}
            Tìm thấy: <strong className="text-teal-400 font-black">{displayTotal.toLocaleString('vi-VN')}</strong> tàu
          </span>
        </div>
      </div>

      {/* Vessels Grid */}
      {remoteError ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-center text-xs text-amber-200">
          Lỗi tải danh sách tàu biển ({remoteError}). Vui lòng thử lại.
        </div>
      ) : pageItems.length === 0 ? (
        <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-10 text-center text-sm text-slate-400">
          Không tìm thấy con tàu nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {pageItems.map((v) => {
            const tickerUpper = v.stockTicker ? v.stockTicker.toUpperCase() : null
            const tickerHref = tickerUpper
              ? trackedSet.has(tickerUpper)
                ? `/cang/${tickerUpper.toLowerCase()}`
                : `/stock/${tickerUpper}`
              : null
            return (
              <div
                key={`${v.name}-${v.authority}`}
                className="group rounded-2xl border border-[#1e2430] bg-[#161a22] p-5 shadow-xl shadow-black/30 hover:border-teal-500/50 hover:shadow-2xl hover:shadow-teal-500/10 transition-all flex flex-col justify-between space-y-3.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-[#1e2430] pb-3 mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30">
                        <Ship className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-sm text-slate-100 tracking-tight truncate group-hover:text-teal-300 transition-colors" title={v.name}>
                          {v.name}
                        </h3>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {v.callsCount.toLocaleString('vi-VN')} lượt ghi nhận
                        </span>
                      </div>
                    </div>
                    {tickerUpper && tickerHref && (
                      <Link
                        href={tickerHref}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-500/15 border border-teal-500/30 px-2.5 py-0.5 text-[11px] font-black text-teal-300 hover:bg-teal-500 hover:text-slate-950 transition-all shadow-xs"
                      >
                        <span>Mã {tickerUpper}</span>
                        <ExternalLink className="size-2.5" />
                      </Link>
                    )}
                  </div>

                  {/* Specs Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-[#12151c] p-3 rounded-xl border border-[#1e2430] mb-3">
                    <div>
                      <span className="text-[10px] font-sans text-slate-400 block font-medium">Trọng tải DWT:</span>
                      <span className="font-black text-teal-300">
                        {v.dwt > 0 ? v.dwt.toLocaleString('vi-VN') + ' DWT' : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans text-slate-400 block font-medium">Tổng dung tích GT:</span>
                      <span className="font-bold text-slate-300">
                        {v.gt > 0 ? v.gt.toLocaleString('vi-VN') + ' GT' : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans text-slate-400 block font-medium">Chiều dài (LOA):</span>
                      <span className="font-bold text-slate-300">{v.loa > 0 ? `${v.loa}m` : '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans text-slate-400 block font-medium">Mớn nước (Draft):</span>
                      <span className="font-bold text-slate-300">{v.draft > 0 ? `${v.draft}m` : '—'}</span>
                    </div>
                  </div>

                  {/* Last Berth Info */}
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <Navigation className="size-3.5 text-teal-400 shrink-0" />
                    <span className="truncate" title={v.lastBerth}>
                      Bến gần nhất: <strong className="text-slate-200">{v.lastBerth}</strong>
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#1e2430] flex items-center justify-between text-[11px] text-slate-400">
                  <span>{formatAuthorityName(v.authority)}</span>
                  <span className="font-mono text-slate-500">{v.lastDate || '—'}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1e2430] bg-[#161a22] px-4 py-3 text-xs text-slate-400">
          <span>
            Hiển thị <strong className="text-slate-200">{(safePage - 1) * PAGE_SIZE + 1}</strong> –{' '}
            <strong className="text-slate-200">{Math.min(safePage * PAGE_SIZE, effectiveTotal)}</strong> /{' '}
            <strong className="text-teal-400">{effectiveTotal.toLocaleString('vi-VN')}</strong> tàu
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1e2430] bg-[#12151c] text-slate-300 hover:bg-[#1e2430] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-2.5 font-mono text-xs text-slate-200">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1e2430] bg-[#12151c] text-slate-300 hover:bg-[#1e2430] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
