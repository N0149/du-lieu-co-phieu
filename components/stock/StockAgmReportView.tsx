"use client"

import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import Link from "next/link"
import { sanitizeHtml } from "@/lib/sanitize-html"
import {
  FileText,
  Calendar,
  CheckCircle2,
  XCircle,
  HelpCircle,
  TrendingUp,
  Coins,
  Sparkles,
  Search,
  Table as TableIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Layers,
  ArrowUpRight,
  Loader2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { AgmReportData } from "@/lib/agm-service"
import { ProtectedReportContent } from "@/components/security/ProtectedReportContent"
import { useAuth } from "@/lib/use-auth"

interface StockAgmReportViewProps {
  agmData: AgmReportData | null
  ticker: string
  companyName?: string
  availableTickers?: string[]
}

export function StockAgmReportView({
  agmData,
  ticker,
  companyName,
  availableTickers = [],
}: StockAgmReportViewProps) {
  const { isLoggedIn } = useAuth()
  const [data, setData] = useState<AgmReportData | null>(agmData)
  const [tickers, setTickers] = useState<string[]>(availableTickers)
  const [isLoading, setIsLoading] = useState<boolean>(!agmData)
  const [fetchError, setFetchError] = useState<{ type: 'quota' | 'network'; message: string } | null>(null)
  const [retryTick, setRetryTick] = useState(0)

  useEffect(() => {
    if (agmData) {
      setData(agmData)
      setTickers(availableTickers)
      setFetchError(null)
      setIsLoading(false)
      return
    }

    let isMounted = true
    setIsLoading(true)
    setFetchError(null)
    fetch(`/api/stock/${encodeURIComponent(ticker)}/agm`)
      .then(async (res) => {
        if (res.status === 429) {
          const errJson = await res.json().catch(() => ({}))
          throw Object.assign(
            new Error(errJson?.message || 'Bạn đã đạt giới hạn lượt xem tài liệu ĐHĐCĐ trong ngày. Nâng cấp Hội viên VIP để mở rộng lên 80 mã/ngày.'),
            { isQuota: true }
          )
        }
        if (!res.ok) throw new Error("Không thể tải dữ liệu ĐHĐCĐ lúc này. Vui lòng thử lại.")
        return res.json()
      })
      .then((res) => {
        if (!isMounted) return
        setData(res.agmData || null)
        if (res.availableTickers && Array.isArray(res.availableTickers)) {
          setTickers(res.availableTickers)
        }
      })
      .catch((err: any) => {
        if (!isMounted) return
        console.error("Lỗi tải ĐHĐCĐ:", err)
        setFetchError({
          type: err?.isQuota ? 'quota' : 'network',
          message: err?.message || 'Lỗi kết nối khi tải dữ liệu ĐHĐCĐ.',
        })
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [agmData, availableTickers, ticker, retryTick, isLoggedIn])

  const [selectedSectionId, setSelectedSectionId] = useState<string>("all")
  const [searchKeyword, setSearchKeyword] = useState<string>("")
  const [tickerSearch, setTickerSearch] = useState<string>("")

  const filteredTickers = useMemo(() => {
    if (!tickerSearch.trim()) return tickers
    const query = tickerSearch.toUpperCase().trim()
    return tickers.filter((sym) => sym.includes(query))
  }, [tickers, tickerSearch])

  // Quản lý thanh điều hướng tab phần: hỗ trợ cuộn mượt và nút mũi tên
  const tabsContainerRef = useRef<HTMLDivElement>(null)
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const checkTabScroll = useCallback(() => {
    const el = tabsContainerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    setCanScrollLeft(scrollLeft > 6)
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6)
  }, [])

  useEffect(() => {
    const el = tabsContainerRef.current
    if (!el) return
    checkTabScroll()
    el.addEventListener('scroll', checkTabScroll, { passive: true })
    window.addEventListener('resize', checkTabScroll)
    return () => {
      el.removeEventListener('scroll', checkTabScroll)
      window.removeEventListener('resize', checkTabScroll)
    }
  }, [checkTabScroll])

  useEffect(() => {
    const btn = tabButtonRefs.current[selectedSectionId]
    if (btn && tabsContainerRef.current) {
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }
    const t = setTimeout(checkTabScroll, 120)
    return () => clearTimeout(t)
  }, [selectedSectionId, checkTabScroll])

  const scrollTabs = (direction: 'left' | 'right') => {
    const el = tabsContainerRef.current
    if (!el) return
    const scrollAmount = Math.max(200, el.clientWidth * 0.45)
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    })
  }

  const handleTabsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = tabsContainerRef.current
    if (!el) return
    if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > 0) {
      el.scrollLeft += e.deltaY * 0.85
    }
  }

  const sections = data?.sections || []

  // Lọc section theo tab chọn (Luôn gọi Hook trước mọi early return theo Rules of Hooks)
  const visibleSections = useMemo(() => {
    if (selectedSectionId === "all") return sections
    return sections.filter((s) => s.id === selectedSectionId)
  }, [sections, selectedSectionId])

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-3 rounded-2xl border border-border/70 bg-card/60">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground font-mono">Đang tải Báo cáo ĐHĐCĐ {ticker}...</p>
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-card/80 p-6 sm:p-10 text-center space-y-4">
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-base sm:text-lg font-bold text-foreground">
            {fetchError.type === 'quota' ? 'Đã đạt hạn mức tra cứu tài liệu hôm nay' : 'Không thể tải Báo cáo ĐHĐCĐ'}
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {fetchError.message}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {fetchError.type === 'quota' ? (
            <Link
              href="/nang-cap"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs sm:text-sm font-black text-black shadow-sm hover:brightness-110 transition-all"
            >
              <span>👑 Nâng cấp Hội viên VIP (80 mã/ngày)</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setRetryTick((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-xs sm:text-sm font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <span>Thử tải lại</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  // Empty state khi mã chưa có dữ liệu ĐHĐCĐ
  if (!data || !data.hasReport) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card/60 p-6 sm:p-10 text-center space-y-6">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
          <FileText className="size-8" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-foreground">
            Chưa có Báo cáo ĐHĐCĐ 2026 cho {ticker}
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Dữ liệu tài liệu đại hội đồng cổ đông của {companyName || ticker} đang được cập nhật hoặc doanh nghiệp chưa công bố tài liệu họp thường niên.
          </p>
        </div>

        {tickers.length > 0 && (
          <div className="pt-4 border-t border-border/50 max-w-2xl mx-auto text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Các mã đã có Báo cáo ĐHĐCĐ 2026 ({tickers.length} mã):
              </p>
              <div className="relative">
                <Search className="size-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Lọc nhanh..."
                  value={tickerSearch}
                  onChange={(e) => setTickerSearch(e.target.value)}
                  className="h-6 w-28 rounded-md border border-border bg-background/80 pl-6 pr-1.5 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-primary"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
              {filteredTickers.length === 0 ? (
                <span className="text-xs text-muted-foreground py-1">Không tìm thấy mã &quot;{tickerSearch}&quot;</span>
              ) : (
                filteredTickers.map((sym) => (
                  <Link
                    key={sym}
                    href={`/stock/${sym}?tab=agm`}
                    prefetch={false}
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-colors",
                      sym === ticker
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/80 text-foreground/80 hover:bg-primary/20 hover:text-primary"
                    )}
                  >
                    <span>{sym}</span>
                    <ArrowUpRight className="size-3 opacity-60" />
                  </Link>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  const { title, subtitle, year, stats } = data

  const getSectionIcon = (number: number) => {
    switch (number) {
      case 1:
        return <TrendingUp className="size-4 text-sky-400 shrink-0" />
      case 2:
        return <Coins className="size-4 text-amber-400 shrink-0" />
      case 3:
        return <HelpCircle className="size-4 text-emerald-400 shrink-0" />
      case 4:
        return <Sparkles className="size-4 text-purple-400 shrink-0" />
      default:
        return <FileText className="size-4 text-primary shrink-0" />
    }
  }

  return (
    <div className="space-y-6">
      {/* ── 1. HEADER HERO CARD ── */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-gradient-to-br from-card via-card/90 to-muted/20 p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-400 border border-sky-500/30">
                <Calendar className="size-3" />
                ĐHĐCĐ THƯỜNG NIÊN {year}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400 border border-emerald-500/30">
                <CheckCircle2 className="size-3" />
                Đã biểu quyết thông qua
              </span>
              {stats.tableCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-border">
                  <TableIcon className="size-3" />
                  {stats.tableCount} bảng số liệu
                </span>
              )}
            </div>

            <h1 className="text-lg sm:text-2xl font-black tracking-tight text-foreground">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm font-medium text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>

          {/* Quick Action: Kết nối MCP */}
          <div className="flex items-center gap-2 self-start md:self-center shrink-0">
            <Link
              href="/ket-noi-mcp"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-400 transition-colors hover:bg-sky-500/20 shadow-2xs"
              title="Kết nối MCP để phân tích toàn bộ tài liệu ĐHĐCĐ bằng AI (Claude, ChatGPT, Gemini)"
            >
              <Sparkles className="size-3.5" />
              <span>Phân tích qua MCP</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── 2. SECTION TABS BAR (TƯƠNG THÍCH MỌI MÀN HÌNH TỪ LAPTOP ĐẾN DESKTOP) ── */}


      <div className="sticky top-14 sm:top-16 z-20 relative group">
        {/* Nút lướt sang trái khi nội dung bị tràn trên màn hình nhỏ */}
        {canScrollLeft && (
          <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pr-3 pl-1 bg-gradient-to-r from-card via-card/95 to-transparent rounded-l-2xl">
            <button
              type="button"
              onClick={() => scrollTabs("left")}
              className="flex size-7 sm:size-8 items-center justify-center rounded-xl bg-background/90 text-foreground shadow-md border border-border/80 hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer touch-manipulation"
              title="Xem các mục trước"
              aria-label="Xem các mục trước"
            >
              <ChevronLeft className="size-4" />
            </button>
          </div>
        )}

        {/* Danh sách tab co giãn thông minh và hỗ trợ con lăn chuột */}
        <div
          ref={tabsContainerRef}
          onWheel={handleTabsWheel}
          className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card/95 p-1 sm:p-1.5 backdrop-blur-md shadow-xs scrollbar-none scroll-smooth touch-pan-x"
        >
          <button
            ref={(el) => {
              tabButtonRefs.current["all"] = el
            }}
            type="button"
            onClick={() => setSelectedSectionId("all")}
            className={cn(
              "flex items-center gap-1.5 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2 text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[38px] touch-manipulation active:scale-95",
              selectedSectionId === "all"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            )}
          >
            <Layers className="size-3.5" />
            <span>Toàn bộ báo cáo</span>
          </button>

          {sections.map((sec) => {
            const isSelected = selectedSectionId === sec.id
            return (
              <button
                key={sec.id}
                ref={(el) => {
                  tabButtonRefs.current[sec.id] = el
                }}
                type="button"
                onClick={() => setSelectedSectionId(sec.id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2 text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[38px] touch-manipulation active:scale-95",
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                {getSectionIcon(sec.number)}
                <span>{sec.shortTitle}</span>
                {sec.isQa && !stats.hasQa && (
                  <span className="rounded-sm bg-muted px-1.5 py-0.2 text-[9px] font-normal text-muted-foreground">
                    Trống
                  </span>
                )}
                {sec.isCapitalIncrease && !stats.hasCapitalIncrease && (
                  <span className="rounded-sm bg-muted px-1.5 py-0.2 text-[9px] font-normal text-muted-foreground">
                    Không có
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Nút lướt sang phải khi màn hình nhỏ bị tràn */}
        {canScrollRight && (
          <div className="absolute right-0 top-0 bottom-0 z-10 flex items-center pl-3 pr-1 bg-gradient-to-l from-card via-card/95 to-transparent rounded-r-2xl">
            <button
              type="button"
              onClick={() => scrollTabs("right")}
              className="flex size-7 sm:size-8 items-center justify-center rounded-xl bg-background/90 text-foreground shadow-md border border-border/80 hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer"
              title="Xem thêm mục tiếp theo"
              aria-label="Xem thêm mục tiếp theo"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>

      {/* ── 3. SECTIONS CONTENT ── */}
      <ProtectedReportContent documentLabel="tài liệu ĐHĐCĐ" className="space-y-6">
        {visibleSections.map((sec) => {
          return (
            <div
              key={sec.id}
              id={sec.id}
              className="rounded-2xl border border-border/70 bg-card/60 p-5 sm:p-7 shadow-xs backdrop-blur-xs transition-all hover:border-border"
            >
              {/* Section Header */}
              <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-4 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-xl bg-background/80 border border-border">
                    {getSectionIcon(sec.number)}
                  </div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                    {sec.title}
                  </h2>
                </div>

                {sec.isQa && !stats.hasQa && (
                  <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                    Không có chất vấn
                  </span>
                )}
                {sec.isCapitalIncrease && !stats.hasCapitalIncrease && (
                  <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                    Không có tờ trình
                  </span>
                )}
              </div>

              {/* Section Body (HTML Rendered via Marked) */}
              <div
                className="agm-markdown-content text-foreground/90 space-y-3"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(sec.contentHtml) }}
              />
            </div>
          )
        })}
      </ProtectedReportContent>
    </div>
  )
}
