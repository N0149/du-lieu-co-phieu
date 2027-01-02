'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  Newspaper,
  Bell,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  RotateCcw,
  FileText,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface FeedDisclosure {
  id: string
  symbol: string
  exchange?: string
  title: string
  doc_type?: string
  doc_type_label?: string
  published_at: string
  file_url?: string
  source?: string
  is_important?: number
}

interface FeedNews {
  id: string
  title: string
  link: string
  pubDate: string
  source: string
  ticker: string | null
  tickers: string[]
  category?: string
  summary?: string
}

type UnifiedEvent = {
  id: string
  kind: 'cbtt' | 'news'
  ticker: string
  tickers: string[]
  title: string
  source: string
  badge: string
  isImportant: boolean
  dateStr: string
  sortMs: number
  url: string
}

function parseTs(str?: string): number {
  if (!str) return 0
  const trimmed = str.trim()
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const ms = Date.parse(trimmed.replace(' ', 'T') + '+07:00')
    if (!Number.isNaN(ms)) return ms
  }
  const vnMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/)
  if (vnMatch) {
    const [, dd, mm, yyyy, hh = '00', min = '00'] = vnMatch
    const ms = Date.parse(`${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${hh.padStart(2, '0')}:${min.padStart(2, '0')}:00+07:00`)
    if (!Number.isNaN(ms)) return ms
  }
  const ms = Date.parse(trimmed)
  return Number.isNaN(ms) ? 0 : ms
}

function formatVnDateTime(ms: number, fallback: string): string {
  if (!ms) return fallback || '—'
  try {
    return new Date(ms).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return fallback || '—'
  }
}

export function WatchlistNewsFeedTab({ tickers }: { tickers: string[] }) {
  const [days, setDays] = useState<7 | 14 | 30>(14)
  const [kindFilter, setKindFilter] = useState<'all' | 'cbtt' | 'news'>('all')
  const [selectedTicker, setSelectedTicker] = useState<string>('ALL')
  const [disclosures, setDisclosures] = useState<FeedDisclosure[]>([])
  const [news, setNews] = useState<FeedNews[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asOf, setAsOf] = useState<string | null>(null)

  const symbolsKey = useMemo(() => [...tickers].sort().join(','), [tickers])

  const loadFeed = useCallback(
    async (force = false) => {
      if (!symbolsKey) {
        setDisclosures([])
        setNews([])
        setLoading(false)
        return
      }
      if (force) setRefreshing(true)
      else setLoading(true)
      setError(null)

      try {
        const res = await fetch(
          `/api/watchlist/feed?symbols=${encodeURIComponent(symbolsKey)}&days=${days}${force ? '&refresh=1' : ''}`
        )
        if (!res.ok) {
          const data = await res.json().catch(() => null)
          throw new Error(data?.error || `HTTP ${res.status}`)
        }
        const data = await res.json()
        setDisclosures(Array.isArray(data.disclosures) ? data.disclosures : [])
        setNews(Array.isArray(data.news) ? data.news : [])
        setAsOf(data.meta?.asOf || null)
      } catch (err: any) {
        setError(err?.message || 'Không thể tải dòng tin Watchlist. Vui lòng thử lại.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [symbolsKey, days]
  )

  useEffect(() => {
    loadFeed(false)
  }, [loadFeed])

  const events = useMemo<UnifiedEvent[]>(() => {
    const merged: UnifiedEvent[] = []

    for (const d of disclosures) {
      const ts = parseTs(d.published_at)
      const sym = (d.symbol || '').toUpperCase()
      merged.push({
        id: `cbtt-${d.id}`,
        kind: 'cbtt',
        ticker: sym,
        tickers: [sym],
        title: d.title,
        source: d.source || d.exchange || 'Sở GDCK',
        badge: d.doc_type_label || 'Công bố TT',
        isImportant: Boolean(d.is_important),
        dateStr: formatVnDateTime(ts, d.published_at),
        sortMs: ts,
        url: d.file_url || `/stock/${sym}`,
      })
    }

    for (const n of news) {
      const ts = parseTs(n.pubDate)
      const sym = (n.ticker || n.tickers?.[0] || '').toUpperCase()
      merged.push({
        id: `news-${n.id}`,
        kind: 'news',
        ticker: sym,
        tickers: (n.tickers || [sym]).map((x) => x.toUpperCase()),
        title: n.title,
        source: n.source || 'Báo chí',
        badge: 'Tin tức',
        isImportant: false,
        dateStr: formatVnDateTime(ts, n.pubDate),
        sortMs: ts,
        url: n.link || `/stock/${sym}`,
      })
    }

    merged.sort((a, b) => b.sortMs - a.sortMs)
    return merged
  }, [disclosures, news])

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (kindFilter !== 'all' && e.kind !== kindFilter) return false
      if (selectedTicker !== 'ALL' && e.ticker !== selectedTicker && !e.tickers.includes(selectedTicker)) {
        return false
      }
      return true
    })
  }, [events, kindFilter, selectedTicker])

  const activeTickersInFeed = useMemo(() => {
    const counts = new Map<string, number>()
    for (const e of events) {
      if (e.ticker) counts.set(e.ticker, (counts.get(e.ticker) || 0) + 1)
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
  }, [events])

  if (tickers.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-card/40 p-10 text-center text-xs text-[#9EACB9]">
        Hãy thêm cổ phiếu vào danh mục để theo dõi Công bố thông tin &amp; Tin tức mới nhất.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Thanh lọc nhanh */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#14171f] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Tất cả (${events.length})` },
              { id: 'cbtt', label: `Công bố TT (${disclosures.length})` },
              { id: 'news', label: `Tin báo chí (${news.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setKindFilter(t.id)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                kindFilter === t.id
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-white/5 text-[#9EACB9] border border-transparent hover:text-white'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/10 bg-[#0e1117] p-0.5 text-[11px]">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={cn(
                  'rounded-md px-2 py-1 font-semibold transition-colors cursor-pointer',
                  days === d ? 'bg-emerald-500/20 text-emerald-400' : 'text-[#9EACB9] hover:text-white'
                )}
              >
                {d} ngày
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadFeed(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0e1117] px-2.5 py-1.5 text-xs font-semibold text-[#9EACB9] hover:text-white hover:border-white/20 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={cn('size-3.5 text-emerald-400', refreshing && 'animate-spin')} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Lọc theo mã có tin */}
      {activeTickersInFeed.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedTicker('ALL')}
            className={cn(
              'rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer border',
              selectedTicker === 'ALL'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : 'border-white/8 bg-[#14171f] text-[#9EACB9] hover:text-white'
            )}
          >
            Tất cả mã
          </button>
          {activeTickersInFeed.map(([tk, cnt]) => (
            <button
              key={tk}
              type="button"
              onClick={() => setSelectedTicker(selectedTicker === tk ? 'ALL' : tk)}
              className={cn(
                'rounded-lg px-2 py-1 font-mono text-[11px] font-bold whitespace-nowrap cursor-pointer border',
                selectedTicker === tk
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-white/8 bg-[#14171f] text-[#cbd5e1] hover:border-white/20'
              )}
            >
              {tk} <span className="text-[10px] opacity-70">({cnt})</span>
            </button>
          ))}
        </div>
      )}

      {/* Nội dung */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-14 text-xs text-[#9EACB9] gap-3 rounded-xl border border-white/8 bg-[#12161f]">
          <div className="size-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
          <p>Đang tổng hợp Công bố thông tin &amp; Tin tức cho {tickers.length} mã...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-12 text-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4">
          <AlertCircle className="size-7 text-rose-400" />
          <p className="text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => loadFeed(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
          >
            <RotateCcw className="size-3.5" /> Thử lại
          </button>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#12161f] p-10 text-center text-xs text-[#9EACB9]">
          <Newspaper className="mx-auto size-8 text-[#64748b] mb-2" />
          <p className="font-semibold text-white">Chưa có tin tức / công bố thông tin mới trong {days} ngày qua</p>
          <p className="mt-1">Hãy thử mở rộng khoảng thời gian lên 30 ngày hoặc bỏ lọc theo mã.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#12161f] divide-y divide-white/5 overflow-hidden">
          {filteredEvents.slice(0, 80).map((ev) => {
            const isExternal = ev.url.startsWith('http')
            return (
              <div
                key={ev.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 hover:bg-white/[0.03] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/stock/${ev.ticker}`}
                      className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/20"
                    >
                      {ev.ticker}
                    </Link>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold',
                        ev.kind === 'cbtt'
                          ? ev.isImportant
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                          : 'border-purple-500/30 bg-purple-500/10 text-purple-300'
                      )}
                    >
                      {ev.kind === 'cbtt' ? <Bell className="size-2.5" /> : <FileText className="size-2.5" />}
                      {ev.badge}
                    </span>
                    {ev.isImportant && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300">
                        <Sparkles className="size-2.5" /> Quan trọng
                      </span>
                    )}
                    <span className="text-[10.5px] text-[#64748b]">{ev.source}</span>
                  </div>

                  {isExternal ? (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xs sm:text-[13px] font-medium text-[#F0F3F6] hover:text-emerald-400 transition-colors leading-snug"
                    >
                      {ev.title}
                    </a>
                  ) : (
                    <Link
                      href={ev.url}
                      className="block text-xs sm:text-[13px] font-medium text-[#F0F3F6] hover:text-emerald-400 transition-colors leading-snug"
                    >
                      {ev.title}
                    </Link>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 text-[11px] text-[#8b949e]">
                  <span className="font-mono">{ev.dateStr}</span>
                  {isExternal && (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-emerald-500/40 hover:text-emerald-400 transition-colors"
                    >
                      <span>Mở</span>
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              </div>
            )
          })}
          {asOf && (
            <div className="px-4 py-2 text-[10.5px] text-[#64748b] bg-[#0e1117] flex items-center justify-between">
              <span>Hiển thị tối đa 80 sự kiện mới nhất trong {days} ngày gần đây</span>
              <Link href="/" className="text-emerald-400 hover:underline font-medium">
                Xem đầy đủ trên Bảng tin →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
