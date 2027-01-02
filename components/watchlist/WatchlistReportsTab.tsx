'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
  FileText,
  Download,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RotateCcw,
  Search,
  ExternalLink,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  isDirectPdfReportUrl,
  isSafeExternalReportUrl,
} from '@/components/reports/ReportPdfPreviewModal'

interface WatchlistReportItem {
  id: string
  symbol: string
  title: string
  source: string
  date: string
  displayDate: string
  recommendation: string | null
  targetPrice: number | null
  currentPriceVnd?: number | null
  description: string
  downloadUrl: string
}

const REC_STYLE: Record<string, string> = {
  MUA: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'MUA MẠNH': 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40 font-bold',
  BUY: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  OUTPERFORM: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'KHẢ QUAN': 'bg-teal-500/15 text-teal-400 border-teal-500/30',
  'TĂNG TỶ TRỌNG': 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  'TÍCH LŨY': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'NẮM GIỮ': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'TRUNG LẬP': 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  BÁN: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  'GIẢM TỶ TRỌNG': 'bg-rose-500/15 text-rose-400 border-rose-500/30',
}

export function WatchlistReportsTab({ tickers }: { tickers: string[] }) {
  const [reports, setReports] = useState<WatchlistReportItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedRec, setSelectedRec] = useState('all')
  const [selectedSource, setSelectedSource] = useState('all')
  const [availableSources, setAvailableSources] = useState<string[]>([])
  const [availableRecs, setAvailableRecs] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [retryTick, setRetryTick] = useState(0)

  const symbolsKey = useMemo(() => [...tickers].sort().join(','), [tickers])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [symbolsKey])

  useEffect(() => {
    if (!symbolsKey) {
      setReports([])
      setTotal(0)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const params = new URLSearchParams({
      type: 'company',
      symbols: symbolsKey,
      page: String(page),
      limit: '20',
    })
    if (debouncedSearch) params.set('search', debouncedSearch)
    if (selectedRec !== 'all') params.set('recommendation', selectedRec)
    if (selectedSource !== 'all') params.set('source', selectedSource)

    fetch(`/api/analyst-reports?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!data?.success) throw new Error(data?.error || 'Lỗi tải báo cáo CTCK')
        setReports(data.reports || [])
        setTotal(data.total || 0)
        setTotalPages(data.totalPages || 1)
        if (Array.isArray(data.availableSources)) setAvailableSources(data.availableSources)
        if (Array.isArray(data.availableRecommendations)) setAvailableRecs(data.availableRecommendations)
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setError('Không thể tải báo cáo CTCK cho Watchlist. Vui lòng thử lại.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [symbolsKey, page, debouncedSearch, selectedRec, selectedSource, retryTick])

  if (tickers.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-card/40 p-10 text-center text-xs text-[#9EACB9]">
        Hãy thêm cổ phiếu vào danh mục để xem các báo cáo phân tích CTCK mới nhất.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Bộ lọc */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/8 bg-[#14171f] p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[#64748b]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Lọc theo mã CP hoặc từ khóa báo cáo..."
            className="w-full rounded-lg border border-white/10 bg-[#0e1117] py-1.5 pl-8.5 pr-3 text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRec}
            onChange={(e) => {
              setSelectedRec(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-white/10 bg-[#0e1117] px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500/50 cursor-pointer"
          >
            <option value="all">Khuyến nghị: Tất cả</option>
            {availableRecs.map((rec) => (
              <option key={rec} value={rec}>
                {rec}
              </option>
            ))}
          </select>

          <select
            value={selectedSource}
            onChange={(e) => {
              setSelectedSource(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-white/10 bg-[#0e1117] px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500/50 cursor-pointer"
          >
            <option value="all">CTCK: Tất cả</option>
            {availableSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <span className="rounded-lg bg-white/5 px-2.5 py-1 text-xs font-mono text-[#9EACB9] border border-white/8">
            {total.toLocaleString('vi-VN')} báo cáo
          </span>
        </div>
      </div>

      {/* Danh sách báo cáo */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-14 text-xs text-[#9EACB9] gap-3 rounded-xl border border-white/8 bg-[#12161f]">
          <div className="size-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
          <p>Đang tải báo cáo CTCK mới nhất cho {tickers.length} mã...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-12 text-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4">
          <AlertCircle className="size-7 text-rose-400" />
          <p className="text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
          >
            <RotateCcw className="size-3.5" /> Thử lại
          </button>
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#12161f] p-10 text-center text-xs text-[#9EACB9]">
          <FileText className="mx-auto size-8 text-[#64748b] mb-2" />
          <p className="font-semibold text-white">Không có báo cáo phân tích CTCK phù hợp cho danh mục hiện tại</p>
          <p className="mt-1">Các mã vốn hóa nhỏ/UPCoM thường ít được CTCK phát hành báo cáo định kỳ.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#12161f] shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#0e1117] text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">
                  <th className="py-2.5 pl-4 pr-2">Mã CP</th>
                  <th className="py-2.5 px-3 min-w-[260px]">Tiêu đề báo cáo</th>
                  <th className="py-2.5 px-3">CTCK</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Ngày</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Khuyến nghị</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Giá MT / Upside</th>
                  <th className="py-2.5 pr-4 pl-2 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {reports.map((r) => {
                  const recUpper = (r.recommendation || '').trim().toUpperCase()
                  const recCls =
                    REC_STYLE[recUpper] ||
                    (recUpper.startsWith('MUA ')
                      ? REC_STYLE.MUA
                      : 'bg-white/5 text-[#cbd5e1] border-white/10')
                  const upsidePct =
                    r.targetPrice && r.targetPrice > 0 && r.currentPriceVnd && r.currentPriceVnd > 0
                      ? ((r.targetPrice - r.currentPriceVnd) / r.currentPriceVnd) * 100
                      : null
                  const hasValidUrl = isSafeExternalReportUrl(r.downloadUrl)
                  const isDirectPdf = isDirectPdfReportUrl(r.downloadUrl)

                  return (
                    <tr key={r.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-2.5 pl-4 pr-2">
                        <Link
                          href={`/stock/${r.symbol}`}
                          className="inline-block rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-400 hover:bg-emerald-500/20"
                        >
                          {r.symbol}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3">
                        {hasValidUrl ? (
                          <a
                            href={r.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[#F0F3F6] hover:text-emerald-400 transition-colors line-clamp-2"
                          >
                            {r.title}
                          </a>
                        ) : (
                          <span className="font-medium text-[#F0F3F6] line-clamp-2">{r.title}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="rounded bg-white/5 px-2 py-0.5 text-[11px] font-medium text-[#cbd5e1]">
                          {r.source}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-[#8b949e]">
                        {r.displayDate || r.date}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {r.recommendation ? (
                          <span className={cn('inline-block rounded border px-2 py-0.5 text-[10.5px] font-semibold', recCls)}>
                            {r.recommendation}
                          </span>
                        ) : (
                          <span className="text-[#64748b]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono">
                        {r.targetPrice ? (
                          <div className="flex flex-col items-end leading-tight">
                            <span className="font-bold text-emerald-400">
                              {r.targetPrice.toLocaleString('vi-VN')} đ
                            </span>
                            {upsidePct != null && Number.isFinite(upsidePct) && Math.abs(upsidePct) <= 500 && (
                              <span
                                className={cn(
                                  'text-[10px] font-semibold mt-0.5',
                                  upsidePct >= 0 ? 'text-emerald-400/90' : 'text-rose-400'
                                )}
                              >
                                {upsidePct > 0 ? '+' : ''}
                                {upsidePct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#64748b]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 pl-2 text-right whitespace-nowrap">
                        {hasValidUrl ? (
                          <a
                            href={r.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-[#cbd5e1] hover:border-emerald-500/40 hover:text-emerald-400 transition-colors"
                          >
                            {isDirectPdf ? <Download className="size-3" /> : <ExternalLink className="size-3" />}
                            <span>{isDirectPdf ? 'PDF' : 'Đọc bài'}</span>
                          </a>
                        ) : (
                          <span className="text-[#64748b]">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Phân trang */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-[#14171f] text-[#9EACB9] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-xs text-[#9EACB9]">
            Trang <strong className="text-white">{page}</strong> / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-[#14171f] text-[#9EACB9] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}
