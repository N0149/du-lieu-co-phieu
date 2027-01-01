"use client"

import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import Link from "next/link"
import { sanitizeHtml } from "@/lib/sanitize-html"
import {
  BookOpen,
  Building2,
  TrendingUp,
  Briefcase,
  ShieldCheck,
  Landmark,
  Leaf,
  FileSpreadsheet,
  FileText,
  Search,
  Table as TableIcon,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Layers,
  ArrowUpRight,
  Loader2,
  Sparkles,
  Clock,
  Minimize2,
  Maximize2,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { BctnReportData, BctnSectionCategory } from "@/lib/bctn-service"
import { ProtectedReportContent } from "@/components/security/ProtectedReportContent"
import { useAuth } from "@/lib/use-auth"

interface StockBctnReportViewProps {
  bctnData?: BctnReportData | null
  ticker: string
  companyName?: string
  availableTickers?: string[]
}

const STRATEGIC_QUICK_CHIPS = [
  "Kế hoạch 2026",
  "Thị phần",
  "Rủi ro",
  "Dự án",
  "Thù lao",
  "ESG",
] as const

const VI_CHAR_MAP: Record<string, string> = {
  a: "[aàáảãạăằắẳẵặâầấẩẫậ]",
  e: "[eèéẻẽẹêềếểễệ]",
  i: "[iìíỉĩị]",
  o: "[oòóỏõọôồốổỗộơờớởỡợ]",
  u: "[uùúủũụưừứửữự]",
  y: "[yỳýỷỹỵ]",
  d: "[dđ]",
}

function buildVietnameseSearchRegex(query: string): RegExp | null {
  const trimmed = query.trim()
  if (trimmed.length < 2) return null
  const base = trimmed
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()

  let pattern = ""
  for (const ch of base) {
    if (VI_CHAR_MAP[ch]) {
      pattern += VI_CHAR_MAP[ch]
    } else if (/\s/.test(ch)) {
      pattern += "\\s+"
    } else {
      pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    }
  }
  try {
    return new RegExp(pattern, "gi")
  } catch {
    return null
  }
}

function highlightSafeHtml(safeHtml: string, regex: RegExp | null): { html: string; count: number } {
  if (!regex || !safeHtml) return { html: safeHtml, count: 0 }
  let count = 0
  const parts = safeHtml.split(/(<[^>]+>)/g)
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i]) continue
    regex.lastIndex = 0
    parts[i] = parts[i].replace(regex, (match) => {
      count++
      return `<mark class="agm-search-mark">${match}</mark>`
    })
  }
  return { html: parts.join(""), count }
}

export function StockBctnReportView({
  bctnData,
  ticker,
  companyName,
  availableTickers = [],
}: StockBctnReportViewProps) {
  const { isLoggedIn } = useAuth()
  const [data, setData] = useState<BctnReportData | null>(bctnData || null)
  const [selectedYear, setSelectedYear] = useState<number | null>(bctnData?.year ?? null)
  const [tickers, setTickers] = useState<string[]>(availableTickers)
  const [isLoading, setIsLoading] = useState<boolean>(!bctnData)
  const [fetchError, setFetchError] = useState<{ type: "quota" | "network"; message: string } | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const yearCacheRef = useRef<Record<string, BctnReportData>>({})

  const [selectedSectionId, setSelectedSectionId] = useState<string>("all")
  const [searchKeyword, setSearchKeyword] = useState<string>("")
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0)
  const [tickerSearch, setTickerSearch] = useState<string>("")
  const [isCompactLayout, setIsCompactLayout] = useState<boolean>(true)
  const contentContainerRef = useRef<HTMLDivElement>(null)

  // Reset trạng thái sạch khi đổi mã cổ phiếu
  useEffect(() => {
    setSelectedYear(bctnData?.year ?? null)
    setSelectedSectionId("all")
    setSearchKeyword("")
    setActiveMatchIdx(0)
    setTickerSearch("")
    setTickers(availableTickers)
    setRetryTick(0)
  }, [ticker, bctnData?.year, availableTickers])

  // Xóa cache preview khi trạng thái đăng nhập thay đổi
  useEffect(() => {
    yearCacheRef.current = {}
  }, [isLoggedIn])

  // Một luồng fetch duy nhất có AbortController cho nạp đầu, chuyển năm & Thử tải lại
  useEffect(() => {
    const initialHasUnlocked =
      !isLoggedIn ||
      Boolean(bctnData?.sections?.some((s) => s.hasContent && s.contentHtml && s.contentHtml.length > 400))
    if (retryTick === 0 && initialHasUnlocked && bctnData && (selectedYear === null || bctnData.year === selectedYear)) {
      yearCacheRef.current[`${ticker}:${bctnData.year}`] = bctnData
      setData(bctnData)
      setTickers(availableTickers)
      setFetchError(null)
      setIsLoading(false)
      return
    }

    const cacheKey = selectedYear !== null ? `${ticker}:${selectedYear}` : ""
    if (retryTick === 0 && cacheKey && yearCacheRef.current[cacheKey]) {
      setData(yearCacheRef.current[cacheKey])
      setFetchError(null)
      setIsLoading(false)
      return
    }

    const controller = new AbortController()
    setIsLoading(true)
    setFetchError(null)

    const yearQuery = selectedYear !== null ? `?year=${encodeURIComponent(String(selectedYear))}` : ""
    fetch(`/api/stock/${encodeURIComponent(ticker)}/bctn${yearQuery}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 429) {
          const errJson = await res.json().catch(() => ({}))
          throw Object.assign(
            new Error(
              errJson?.message ||
                "Bạn đã đạt giới hạn lượt xem Báo cáo thường niên trong ngày. Nâng cấp Hội viên VIP để mở rộng lên 80 mã/ngày."
            ),
            { isQuota: true }
          )
        }
        if (!res.ok) throw new Error("Không thể tải dữ liệu Báo Cáo Thường Niên lúc này. Vui lòng thử lại.")
        return res.json()
      })
      .then((res) => {
        if (controller.signal.aborted) return
        if (res.bctnData && !res.isLockedPreview) {
          yearCacheRef.current[`${ticker}:${res.bctnData.year}`] = res.bctnData
        }
        setData(res.bctnData || null)
        if (res.availableTickers && Array.isArray(res.availableTickers)) {
          setTickers(res.availableTickers)
        }
      })
      .catch((err: any) => {
        if (err?.name === "AbortError" || controller.signal.aborted) return
        console.error("Lỗi tải BCTN:", err)
        setFetchError({
          type: err?.isQuota ? "quota" : "network",
          message: err?.message || "Lỗi kết nối khi tải Báo cáo thường niên.",
        })
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [bctnData, availableTickers, ticker, selectedYear, retryTick, isLoggedIn])

  const handleYearChange = (targetYear: number) => {
    if (data?.year === targetYear && !isLoading) return
    setSelectedYear(targetYear)
    setSelectedSectionId("all")
    setSearchKeyword("")
    setActiveMatchIdx(0)
    setFetchError(null)
    setRetryTick(0)
  }

  const filteredTickers = useMemo(() => {
    if (!tickerSearch.trim()) return tickers
    const query = tickerSearch.toUpperCase().trim()
    return tickers.filter((sym) => sym.includes(query))
  }, [tickers, tickerSearch])

  const sections = data?.sections || []

  useEffect(() => {
    if (selectedSectionId !== "all" && sections.length > 0 && !sections.some((s) => s.id === selectedSectionId)) {
      setSelectedSectionId("all")
    }
  }, [sections, selectedSectionId])

  // Điều hướng thanh cuộn Sub-tabs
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

  // Gắn lại listener cuộn mỗi khi dữ liệu tải xong hoặc đổi năm/mã
  useEffect(() => {
    if (isLoading || sections.length === 0) return
    const el = tabsContainerRef.current
    if (!el) return
    checkTabScroll()
    const raf = requestAnimationFrame(checkTabScroll)
    el.addEventListener("scroll", checkTabScroll, { passive: true })
    window.addEventListener("resize", checkTabScroll)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener("scroll", checkTabScroll)
      window.removeEventListener("resize", checkTabScroll)
    }
  }, [checkTabScroll, isLoading, data?.ticker, data?.year, sections.length])

  useEffect(() => {
    const btn = tabButtonRefs.current[selectedSectionId]
    if (btn && tabsContainerRef.current) {
      btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" })
    }
    const t = setTimeout(checkTabScroll, 120)
    return () => clearTimeout(t)
  }, [selectedSectionId, checkTabScroll])

  const scrollTabs = (direction: "left" | "right") => {
    const el = tabsContainerRef.current
    if (!el) return
    const scrollAmount = Math.max(220, el.clientWidth * 0.45)
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    })
  }

  const handleTabsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = tabsContainerRef.current
    if (!el) return
    if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > 0) {
      el.scrollLeft += e.deltaY * 0.85
    }
  }

  // Kính hiển vi tìm kiếm không dấu & Highlight
  const searchRegex = useMemo(() => buildVietnameseSearchRegex(searchKeyword), [searchKeyword])
  const isSearchActive = searchRegex !== null

  const processedSections = useMemo(() => {
    return sections.map((sec) => {
      const cleanHtml = sanitizeHtml(sec.contentHtml)
      if (!searchRegex) {
        return { ...sec, renderedHtml: cleanHtml, matchCount: 0 }
      }
      const { html, count } = highlightSafeHtml(cleanHtml, searchRegex)
      return { ...sec, renderedHtml: html, matchCount: count }
    })
  }, [sections, searchRegex])

  const totalSearchMatches = useMemo(
    () => processedSections.reduce((sum, s) => sum + s.matchCount, 0),
    [processedSections]
  )

  const visibleSections = useMemo(() => {
    const byTab =
      selectedSectionId === "all"
        ? processedSections
        : processedSections.filter((s) => s.id === selectedSectionId)
    if (!isSearchActive) return byTab
    return byTab.filter((s) => s.matchCount > 0)
  }, [processedSections, selectedSectionId, isSearchActive])

  const visibleMatchCount = useMemo(
    () => visibleSections.reduce((sum, s) => sum + s.matchCount, 0),
    [visibleSections]
  )

  useEffect(() => {
    setActiveMatchIdx(0)
  }, [searchKeyword, selectedSectionId, data?.year])

  const focusMatchByIndex = useCallback((idx: number, shouldScroll: boolean) => {
    const root = contentContainerRef.current
    if (!root) return
    const marks = root.querySelectorAll<HTMLElement>("mark.agm-search-mark")
    if (marks.length === 0) return
    const normalized = ((idx % marks.length) + marks.length) % marks.length
    marks.forEach((el, i) => {
      if (i === normalized) el.classList.add("agm-search-mark-active")
      else el.classList.remove("agm-search-mark-active")
    })
    if (shouldScroll) {
      marks[normalized]?.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [])

  useEffect(() => {
    if (!isSearchActive || visibleMatchCount === 0) return
    const raf = requestAnimationFrame(() => focusMatchByIndex(activeMatchIdx, false))
    return () => cancelAnimationFrame(raf)
  }, [isSearchActive, visibleMatchCount, activeMatchIdx, focusMatchByIndex])

  const navigateMatch = (delta: 1 | -1) => {
    if (visibleMatchCount === 0) return
    const next = (activeMatchIdx + delta + visibleMatchCount) % visibleMatchCount
    setActiveMatchIdx(next)
    requestAnimationFrame(() => focusMatchByIndex(next, true))
  }

  const getSectionIcon = (category: BctnSectionCategory) => {
    switch (category) {
      case "intro":
        return <Building2 className="size-4 text-sky-400 shrink-0" />
      case "operations":
        return <TrendingUp className="size-4 text-emerald-400 shrink-0" />
      case "management":
        return <Briefcase className="size-4 text-amber-400 shrink-0" />
      case "bod":
        return <ShieldCheck className="size-4 text-indigo-400 shrink-0" />
      case "governance":
        return <Landmark className="size-4 text-purple-400 shrink-0" />
      case "esg":
        return <Leaf className="size-4 text-teal-400 shrink-0" />
      case "financials":
        return <FileSpreadsheet className="size-4 text-blue-400 shrink-0" />
      default:
        return <FileText className="size-4 text-primary shrink-0" />
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-3 rounded-2xl border border-border/70 bg-card/60">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground font-mono">Đang nạp dữ liệu Báo Cáo Thường Niên {ticker}...</p>
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-card/80 p-6 sm:p-10 text-center space-y-4">
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-base sm:text-lg font-bold text-foreground">
            {fetchError.type === "quota" ? "Đã đạt hạn mức tra cứu tài liệu hôm nay" : "Không thể tải Báo Cáo Thường Niên"}
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{fetchError.message}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {fetchError.type === "quota" ? (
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

  // Khi mã chưa có dữ liệu BCTN
  if (!data || !data.hasReport) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card/60 p-6 sm:p-10 text-center space-y-6">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
          <BookOpen className="size-8" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-foreground">Chưa có Báo Cáo Thường Niên cho {ticker}</h3>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Dữ liệu báo cáo thường niên của {companyName || ticker} đang được xử lý trích xuất hoặc doanh nghiệp chưa công bố tài liệu báo cáo thường niên.
          </p>
        </div>

        {tickers.length > 0 && (
          <div className="pt-4 border-t border-border/50 max-w-2xl mx-auto text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Các mã đã có Báo Cáo Thường Niên ({filteredTickers.length}/{tickers.length} mã):
              </p>
              <div className="relative">
                <Search className="size-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Lọc mã..."
                  value={tickerSearch}
                  onChange={(e) => setTickerSearch(e.target.value)}
                  className="h-7 w-32 rounded-md border border-border bg-background/80 pl-6 pr-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-primary"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto pr-1">
              {filteredTickers.length === 0 ? (
                <span className="text-xs text-muted-foreground py-1">Không tìm thấy mã &quot;{tickerSearch}&quot;</span>
              ) : (
                filteredTickers.map((sym) => (
                  <Link
                    key={sym}
                    href={`/stock/${sym}?tab=bctn`}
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
  const estReadingMinutes = Math.max(1, Math.round((stats.charCount || 0) / 1400))

  return (
    <div className="space-y-5">
      {/* ── 1. HERO HEADER CARD ── */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-gradient-to-br from-card via-card/90 to-indigo-950/15 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                <BookOpen className="size-3" />
                BÁO CÁO THƯỜNG NIÊN {year}
              </span>
              {data.availableYears && data.availableYears.length > 1 && (
                <div className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 border border-border/70">
                  {data.availableYears.map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => handleYearChange(y)}
                      className={cn(
                        "px-2 py-0.5 rounded-md font-mono text-[11px] font-bold transition-all cursor-pointer",
                        y === year ? "bg-indigo-500 text-white shadow-2xs" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              )}
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                <Sparkles className="size-3" />
                {stats.sectionCount} chương / phần
              </span>
              {stats.tableCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-border">
                  <TableIcon className="size-3" />
                  {stats.tableCount} bảng số liệu
                </span>
              )}
              {stats.charCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-border/70">
                  <Clock className="size-3" />
                  ~{estReadingMinutes} phút đọc
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-foreground">{title}</h2>
            {subtitle && <p className="text-xs sm:text-sm font-medium text-muted-foreground">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
            <button
              type="button"
              onClick={() => setIsCompactLayout(!isCompactLayout)}
              className={cn(
                "hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                isCompactLayout
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25"
                  : "border-border bg-background/80 hover:bg-muted text-foreground"
              )}
              title={isCompactLayout ? "Chuyển sang xem bố cục rộng toàn màn hình" : "Chuyển sang bố cục gọn gàng (đỡ đảo mắt)"}
            >
              {isCompactLayout ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              <span>{isCompactLayout ? "Bố cục: Gọn" : "Bố cục: Rộng"}</span>
            </button>

            <Link
              href="/ket-noi-mcp"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-600 dark:text-sky-400 transition-colors hover:bg-sky-500/20 shadow-2xs"
              title="Kết nối MCP để phân tích toàn bộ Báo Cáo Thường Niên này bằng AI (Claude, ChatGPT, Gemini)"
            >
              <Sparkles className="size-3.5" />
              <span>Phân tích qua MCP</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── 2. KÍNH HIỂN VI TÌM KIẾM KHÔNG DẤU + HIGHLIGHT + CHIP CHIẾN LƯỢC ── */}
      <div className="rounded-2xl border border-border/80 bg-card/70 p-3.5 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder={`Tìm nhanh trong BCTN ${ticker} không dấu (ke hoach 2026, thi phan, rui ro, du an, ESG...)`}
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && visibleMatchCount > 0) {
                  e.preventDefault()
                  navigateMatch(e.shiftKey ? -1 : 1)
                }
              }}
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-9 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-primary transition-colors"
            />
            {searchKeyword && (
              <button
                type="button"
                onClick={() => setSearchKeyword("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Xóa tìm kiếm"
                aria-label="Xóa tìm kiếm"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {isSearchActive && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                {visibleMatchCount > 0 ? (
                  <>
                    Khớp{" "}
                    <strong className="font-mono font-bold text-amber-500 dark:text-amber-400">
                      {Math.min(activeMatchIdx + 1, visibleMatchCount)} / {visibleMatchCount}
                    </strong>
                  </>
                ) : (
                  <strong className="text-rose-400">0 kết quả</strong>
                )}
              </span>
              {visibleMatchCount > 0 && (
                <div className="inline-flex items-center rounded-lg border border-border bg-background overflow-hidden">
                  <button
                    type="button"
                    onClick={() => navigateMatch(-1)}
                    className="p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    title="Kết quả trước (Shift + Enter)"
                    aria-label="Kết quả trước"
                  >
                    <ChevronUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateMatch(1)}
                    className="p-1.5 border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    title="Kết quả tiếp theo (Enter)"
                    aria-label="Kết quả tiếp theo"
                  >
                    <ChevronDown className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-0.5">Soi nhanh:</span>
          {STRATEGIC_QUICK_CHIPS.map((chip) => {
            const active = searchKeyword.trim().toLowerCase() === chip.toLowerCase()
            return (
              <button
                key={chip}
                type="button"
                onClick={() => setSearchKeyword(active ? "" : chip)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                  active
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "border-border/70 bg-background/70 text-muted-foreground hover:border-border hover:text-foreground"
                )}
              >
                {chip}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── 3. SECTION TABS BAR (SUB-TABS) ── */}
      <div className="sticky top-14 sm:top-16 z-20 group">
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
            {isSearchActive && (
              <span className="rounded-md bg-amber-500/20 px-1.5 py-0.2 font-mono text-[10px] font-bold text-amber-500 dark:text-amber-300">
                {totalSearchMatches}
              </span>
            )}
          </button>

          {processedSections.map((sec) => {
            const isSelected = selectedSectionId === sec.id
            return (
              <button
                key={sec.id}
                ref={(el) => {
                  tabButtonRefs.current[sec.id] = el
                }}
                type="button"
                onClick={() => setSelectedSectionId(sec.id)}
                title={sec.title}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2 text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[38px] touch-manipulation active:scale-95",
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  isSearchActive && sec.matchCount === 0 && !isSelected && "opacity-45"
                )}
              >
                {getSectionIcon(sec.category)}
                <span>{sec.shortTitle}</span>
                {isSearchActive && sec.matchCount > 0 ? (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-mono font-bold text-amber-500 dark:text-amber-300">
                    {sec.matchCount}
                  </span>
                ) : (
                  sec.tableCount > 0 && (
                    <span className="rounded-full bg-muted/80 px-1.5 py-0.2 text-[9px] font-mono text-muted-foreground">
                      {sec.tableCount}
                    </span>
                  )
                )}
              </button>
            )
          })}
        </div>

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

      {/* ── 4. SECTIONS CONTENT ── */}
      {visibleSections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-foreground">
            Không tìm thấy mục nào khớp với &ldquo;{searchKeyword}&rdquo;
            {selectedSectionId !== "all" ? " trong chương đang chọn" : ""}.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {selectedSectionId !== "all" && totalSearchMatches > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSectionId("all")}
                className="rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 cursor-pointer"
              >
                Xem {totalSearchMatches} vị trí khớp trên toàn bộ BCTN
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchKeyword("")}
              className="rounded-xl border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              Xóa tìm kiếm
            </button>
          </div>
        </div>
      ) : (
        <div ref={contentContainerRef}>
          <ProtectedReportContent documentLabel="Báo Cáo Thường Niên" className="space-y-6">
            {visibleSections.map((sec) => (
              <div
                key={sec.id}
                id={sec.id}
                className="rounded-2xl border border-border/70 bg-card/60 p-5 sm:p-7 shadow-xs backdrop-blur-xs transition-all hover:border-border"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4 mb-5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-xl bg-background/80 border border-border">
                      {getSectionIcon(sec.category)}
                    </div>
                    <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground">{sec.title}</h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {isSearchActive && sec.matchCount > 0 && (
                      <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                        {sec.matchCount} khớp
                      </span>
                    )}
                    {sec.tableCount > 0 && (
                      <span className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                        <TableIcon className="size-3" />
                        {sec.tableCount} bảng
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className={cn(
                    "agm-markdown-content bctn-markdown-content text-foreground/90 space-y-3",
                    isCompactLayout ? "agm-compact-layout" : "agm-wide-layout"
                  )}
                  dangerouslySetInnerHTML={{ __html: sec.renderedHtml }}
                />
              </div>
            ))}
          </ProtectedReportContent>
        </div>
      )}

      {/* ── 5. QUICK STOCK SWITCHER (CHUYỂN NHANH GIỮA CÁC MÃ CÓ BCTN) ── */}
      {tickers.length > 1 && (
        <div className="rounded-2xl border border-border/60 bg-card/40 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground uppercase tracking-wider">
              <BookOpen className="size-3.5 text-indigo-400" />
              <span>
                Khám phá Báo Cáo Thường Niên của các doanh nghiệp khác ({filteredTickers.length}/{tickers.length} mã):
              </span>
            </div>
            <div className="relative">
              <Search className="size-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                placeholder="Lọc mã..."
                value={tickerSearch}
                onChange={(e) => setTickerSearch(e.target.value)}
                className="h-7 w-32 rounded-md border border-border bg-background/80 pl-6 pr-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-primary"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
            {filteredTickers.length === 0 ? (
              <span className="text-xs text-muted-foreground py-1">Không tìm thấy mã &quot;{tickerSearch}&quot;</span>
            ) : (
              filteredTickers.map((sym) => (
                <Link
                  key={sym}
                  href={`/stock/${sym}?tab=bctn`}
                  prefetch={false}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-colors",
                    sym === ticker
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "bg-muted/70 text-foreground/80 hover:bg-primary/20 hover:text-primary"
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
