'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Search, Clock, TrendingUp, X, Loader2 } from 'lucide-react'
import { getRecentSearches } from '@/lib/recent-searches'
import { removeVietnameseAccents } from '@/lib/stock-utils'
import { cn } from '@/lib/utils'

interface LiteItem {
  t: string
  n: string
  nNorm?: string
  e?: string
  s?: string
}

const POPULAR_TICKERS = ['MWG', 'FPT', 'HPG', 'VCB', 'TCB', 'MBB', 'SSI', 'GMD', 'REE', 'VHC']

let cachedLitePool: LiteItem[] | null = null
let inflightLiteFetch: Promise<LiteItem[]> | null = null

async function loadLitePool(): Promise<LiteItem[]> {
  if (cachedLitePool && cachedLitePool.length > 0) return cachedLitePool
  if (inflightLiteFetch) return inflightLiteFetch
  inflightLiteFetch = fetch('/api/stocks/lite')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const raw = Array.isArray(d?.items) ? (d.items as LiteItem[]) : []
      const items = raw.map((it) => ({
        ...it,
        nNorm: removeVietnameseAccents(it.n || '').toLowerCase(),
      }))
      // Chỉ cache khi thực sự tải được danh sách (tránh cache mảng rỗng vĩnh viễn khi lỗi mạng tạm thời)
      if (items.length > 0) {
        cachedLitePool = items
      }
      return items
    })
    .catch(() => [])
    .finally(() => {
      inflightLiteFetch = null
    })
  return inflightLiteFetch
}

export function QuickTickerSwitcher({ currentTicker }: { currentTicker: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [pool, setPool] = useState<LiteItem[]>(() => cachedLitePool || [])
  const [loadingPool, setLoadingPool] = useState(false)
  const [recentTickers, setRecentTickers] = useState<Array<{ ticker: string; name: string }>>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const upperCurrent = currentTicker.toUpperCase()

  useEffect(() => {
    if (!open) return
    const recents = getRecentSearches()
      .filter((r) => r.category === 'stock' && r.ticker && r.ticker.toUpperCase() !== upperCurrent)
      .slice(0, 6)
      .map((r) => ({
        ticker: r.ticker!.toUpperCase(),
        name: r.title.replace(new RegExp(`^${r.ticker}\\s*-\\s*`, 'i'), ''),
      }))
    setRecentTickers(recents)
    setActiveIdx(0)

    let cancelled = false
    if (!cachedLitePool || cachedLitePool.length === 0) {
      setLoadingPool(true)
      loadLitePool()
        .then((items) => {
          if (!cancelled && items.length > 0) setPool(items)
        })
        .finally(() => {
          if (!cancelled) setLoadingPool(false)
        })
    } else {
      setPool(cachedLitePool)
    }

    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20)
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      cancelled = true
      clearTimeout(focusTimer)
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open, upperCurrent])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const qUpper = q.toUpperCase()
    const qNorm = removeVietnameseAccents(q)
    const exact: LiteItem[] = []
    const starts: LiteItem[] = []
    const contains: LiteItem[] = []

    for (const item of pool) {
      const sym = item.t.toUpperCase()
      const nameNorm = item.nNorm ?? removeVietnameseAccents(item.n || '').toLowerCase()
      if (sym === qUpper) exact.push(item)
      else if (sym.startsWith(qUpper)) starts.push(item)
      else if (sym.includes(qUpper) || item.n.toLowerCase().includes(q) || nameNorm.includes(qNorm)) {
        contains.push(item)
      }
      if (exact.length + starts.length + contains.length >= 24) break
    }
    return [...exact, ...starts, ...contains].slice(0, 10)
  }, [query, pool])

  useEffect(() => {
    setActiveIdx(0)
  }, [query])

  const navigateTo = (sym: string) => {
    const clean = sym.toUpperCase().trim()
    if (!clean) return
    setOpen(false)
    setQuery('')
    if (clean !== upperCurrent) {
      // Giữ nguyên ?tab= hiện tại khi đổi mã (VD: đang xem BCTC MWG -> sang thẳng BCTC FPT)
      let tabSuffix = ''
      if (typeof window !== 'undefined') {
        const curTab = new URLSearchParams(window.location.search).get('tab')?.trim()
        if (curTab && curTab.toLowerCase() !== 'overview') {
          tabSuffix = `?tab=${encodeURIComponent(curTab)}`
        }
      }
      router.push(`/stock/${encodeURIComponent(clean)}${tabSuffix}`)
    }
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (filtered.length > 0) setActiveIdx((prev) => (prev + 1) % filtered.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (filtered.length > 0) setActiveIdx((prev) => (prev - 1 + filtered.length) % filtered.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered.length > 0 && filtered[activeIdx]) {
        navigateTo(filtered[activeIdx].t)
      } else {
        const clean = query.toUpperCase().replace(/[^A-Z0-9]/g, '')
        if (clean.length >= 2 && clean.length <= 5) {
          navigateTo(clean)
        }
      }
    }
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer select-none',
          open
            ? 'border-primary bg-primary/15 text-primary'
            : 'border-border/80 bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground hover:bg-muted/60'
        )}
        title="Chuyển nhanh sang mã cổ phiếu khác"
        aria-label="Chuyển nhanh sang mã cổ phiếu khác"
      >
        <Search className="size-3" />
        <span>Đổi mã</span>
        <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card shadow-xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-100">
          <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2 bg-muted/30">
            <Search className="size-3.5 text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Gõ mã CK (VD: FPT, HPG, VCB)..."
              className="w-full bg-transparent text-xs font-medium text-foreground placeholder:text-muted-foreground outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto p-2 space-y-2">
            {query.trim() ? (
              filtered.length > 0 ? (
                <div className="space-y-0.5">
                  {filtered.map((item, idx) => (
                    <button
                      key={item.t}
                      type="button"
                      onClick={() => navigateTo(item.t)}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                        idx === activeIdx ? 'bg-primary/15 text-foreground' : 'hover:bg-muted/60 text-foreground'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-black text-primary">{item.t}</span>
                          {item.e && (
                            <span className="rounded bg-secondary px-1 py-0.5 font-mono text-[9px] font-bold text-muted-foreground">
                              {item.e}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-muted-foreground">{item.n}</div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : loadingPool ? (
                <div className="py-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                  <span>Đang tải danh sách mã cổ phiếu...</span>
                </div>
              ) : (
                <div className="py-5 text-center text-xs text-muted-foreground">
                  Không tìm thấy mã phù hợp với “{query.trim()}”
                </div>
              )
            ) : (
              <>
                {recentTickers.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1 px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <Clock className="size-3" />
                      <span>Vừa xem gần đây</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {recentTickers.map((r) => (
                        <button
                          key={r.ticker}
                          type="button"
                          onClick={() => navigateTo(r.ticker)}
                          title={r.name}
                          className="rounded-lg border border-border/70 bg-background/70 px-2 py-1.5 text-center font-mono text-xs font-bold text-foreground hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                        >
                          {r.ticker}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-1 px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <TrendingUp className="size-3" />
                    <span>Mã phổ biến</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {POPULAR_TICKERS.filter((sym) => sym !== upperCurrent).map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => navigateTo(sym)}
                        className="rounded-lg border border-border/60 bg-muted/30 px-1.5 py-1.5 text-center font-mono text-[11px] font-bold text-foreground hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
