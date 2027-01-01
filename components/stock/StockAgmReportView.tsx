"use client"

import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import Link from "next/link"
import { sanitizeHtml } from "@/lib/sanitize-html"
import {
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  TrendingUp,
  Coins,
  Sparkles,
  Search,
  Table as TableIcon,
  ChevronLeft,
  ChevronRight,
  Layers,
  ArrowUpRight,
  Loader2,
  Crown,
  ShieldCheck,
  AlertTriangle,
  X,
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

const QUICK_SEARCH_CHIPS = [
  "Cổ tức",
  "Kế hoạch 2026",
  "ESOP",
  "Quỹ KTPL",
  "Thù lao",
  "Dự án",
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
  // Chỉ thay thế bên ngoài thẻ HTML (các phần tử ở chỉ số chẵn)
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

function formatKtplVnd(vnd: number | null | undefined): string | null {
  if (vnd == null || !Number.isFinite(vnd) || vnd <= 0) return null
  const ty = vnd / 1e9
  if (ty >= 1) {
    return `~${ty.toLocaleString("vi-VN", { maximumFractionDigits: ty >= 100 ? 0 : 1 })} tỷ đ`
  }
  const trieu = vnd / 1e6
  return `~${trieu.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} triệu đ`
}

export function StockAgmReportView({
  agmData,
  ticker,
  companyName,
  availableTickers = [],
}: StockAgmReportViewProps) {
  const { isLoggedIn, isVip } = useAuth()
  const [data, setData] = useState<AgmReportData | null>(agmData)
  const [tickers, setTickers] = useState<string[]>(availableTickers)
  const [selectedYear, setSelectedYear] = useState<number>(agmData?.year ?? 2026)
  const [isLoading, setIsLoading] = useState<boolean>(!agmData)
  const [fetchError, setFetchError] = useState<{ type: "quota" | "network"; message: string } | null>(null)
  const [retryTick, setRetryTick] = useState(0)

  const [selectedSectionId, setSelectedSectionId] = useState<string>("all")
  const [searchKeyword, setSearchKeyword] = useState<string>("")
  const [tickerSearch, setTickerSearch] = useState<string>("")

  // Reset trạng thái sạch khi đổi mã cổ phiếu
  useEffect(() => {
    setSelectedSectionId("all")
    setSearchKeyword("")
    setTickerSearch("")
    setSelectedYear(agmData?.year ?? 2026)
  }, [ticker, agmData?.year])

  useEffect(() => {
    const initialMatchesAuth =
      (!isLoggedIn || Boolean(agmData?.sections?.some((s) => s.hasContent && s.contentHtml && s.contentHtml.length > 400))) &&
      (!isVip || agmData?.ktplRate !== undefined)
    if (retryTick === 0 && agmData && agmData.year === selectedYear && initialMatchesAuth) {
      setData(agmData)
      setTickers(availableTickers)
      setFetchError(null)
      setIsLoading(false)
      return
    }

    const controller = new AbortController()
    setIsLoading(true)
    setFetchError(null)

    const yearParam = selectedYear ? `?year=${encodeURIComponent(String(selectedYear))}` : ""
    fetch(`/api/stock/${encodeURIComponent(ticker)}/agm${yearParam}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 429) {
          const errJson = await res.json().catch(() => ({}))
          throw Object.assign(
            new Error(
              errJson?.message ||
                "Bạn đã đạt giới hạn lượt xem tài liệu ĐHĐCĐ trong ngày. Nâng cấp Hội viên VIP để mở rộng lên 80 mã/ngày."
            ),
            { isQuota: true }
          )
        }
        if (!res.ok) throw new Error("Không thể tải dữ liệu ĐHĐCĐ lúc này. Vui lòng thử lại.")
        return res.json()
      })
      .then((res) => {
        if (controller.signal.aborted) return
        setData(res.agmData || null)
        if (res.availableTickers && Array.isArray(res.availableTickers)) {
          setTickers(res.availableTickers)
        }
      })
      .catch((err: any) => {
        if (err?.name === "AbortError" || controller.signal.aborted) return
        console.error("Lỗi tải ĐHĐCĐ:", err)
        setFetchError({
          type: err?.isQuota ? "quota" : "network",
          message: err?.message || "Lỗi kết nối khi tải dữ liệu ĐHĐCĐ.",
        })
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [agmData, availableTickers, ticker, selectedYear, retryTick, isLoggedIn, isVip])

  const filteredTickers = useMemo(() => {
    if (!tickerSearch.trim()) return tickers
    const query = tickerSearch.toUpperCase().trim()
    return tickers.filter((sym) => sym.includes(query))
  }, [tickers, tickerSearch])

  const sections = data?.sections || []

  // Đảm bảo selectedSectionId luôn hợp lệ khi đổi mã / đổi năm
  useEffect(() => {
    if (selectedSectionId !== "all" && sections.length > 0 && !sections.some((s) => s.id === selectedSectionId)) {
      setSelectedSectionId("all")
    }
  }, [sections, selectedSectionId])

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

  // Gắn listener lại khi dữ liệu tải xong và thanh section tab thực sự xuất hiện trong DOM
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
  }, [checkTabScroll, isLoading, data?.ticker, sections.length])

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
    const scrollAmount = Math.max(200, el.clientWidth * 0.45)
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

  // Tiền xử lý sanitize + tìm kiếm không dấu & tô sáng từ khóa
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

  const jumpToSection = (sectionId: string) => {
    if (!sections.some((s) => s.id === sectionId)) return
    setSelectedSectionId(sectionId)
    setSearchKeyword("")
  }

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
            {fetchError.type === "quota" ? "Đã đạt hạn mức tra cứu tài liệu hôm nay" : "Không thể tải Báo cáo ĐHĐCĐ"}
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

  // Empty state khi mã chưa có dữ liệu ĐHĐCĐ
  if (!data || !data.hasReport) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card/60 p-6 sm:p-10 text-center space-y-6">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
          <FileText className="size-8" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-foreground">Chưa có Báo cáo ĐHĐCĐ {selectedYear} cho {ticker}</h3>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Dữ liệu tài liệu đại hội đồng cổ đông của {companyName || ticker} đang được cập nhật hoặc doanh nghiệp chưa công bố tài liệu họp thường niên.
          </p>
        </div>

        {tickers.length > 0 && (
          <div className="pt-4 border-t border-border/50 max-w-2xl mx-auto text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Các mã đã có Báo cáo ĐHĐCĐ {selectedYear} ({filteredTickers.length}/{tickers.length} mã):
              </p>
              <div className="relative">
                <Search className="size-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Lọc nhanh..."
                  value={tickerSearch}
                  onChange={(e) => setTickerSearch(e.target.value)}
                  className="h-7 w-32 rounded-md border border-border bg-background/80 pl-6 pr-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-primary"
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

  const { title, subtitle, year, stats, availableYears = [] } = data
  const isResolution = data.isResolution !== false
  const ktplVndText = formatKtplVnd(data.ktplVnd)
  const hasKtplInfo = Boolean(data.hasKtplInfo || data.ktplRate != null)
  const ktplRating =
    data.ktplRate == null
      ? null
      : data.ktplRate <= 3
        ? { label: "Thân thiện cổ đông", cls: "text-emerald-400 bg-emerald-500/15 border-emerald-500/30" }
        : data.ktplRate <= 6
          ? { label: "Mức trung bình", cls: "text-amber-400 bg-amber-500/15 border-amber-500/30" }
          : { label: "Cần lưu ý", cls: "text-rose-400 bg-rose-500/15 border-rose-500/30" }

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
    <div className="space-y-5">
      {/* ── 1. HEADER HERO CARD ── */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-gradient-to-br from-card via-card/90 to-muted/20 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-500 dark:text-sky-400 border border-sky-500/30">
                <Calendar className="size-3" />
                ĐHĐCĐ THƯỜNG NIÊN {year}
              </span>
              {isResolution ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  <CheckCircle2 className="size-3" />
                  Nghị quyết & Biên bản
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  <Clock className="size-3" />
                  Tài liệu trình ĐHĐCĐ
                </span>
              )}
              {stats.tableCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-border">
                  <TableIcon className="size-3" />
                  {stats.tableCount} bảng số liệu
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-foreground">{title}</h2>
            {subtitle && <p className="text-xs sm:text-sm font-medium text-muted-foreground">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
            {/* Bộ chuyển năm (tự hiện khi có từ 2 năm ĐHĐCĐ trở lên) */}
            {availableYears.length > 1 && (
              <div className="inline-flex items-center rounded-xl border border-border bg-background/80 p-0.5">
                {availableYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setSelectedYear(y)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer",
                      y === year
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            <Link
              href="/ket-noi-mcp"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-600 dark:text-sky-400 transition-colors hover:bg-sky-500/20 shadow-2xs"
              title="Kết nối MCP để phân tích toàn bộ tài liệu ĐHĐCĐ bằng AI (Claude, ChatGPT, Gemini)"
            >
              <Sparkles className="size-3.5" />
              <span>Phân tích qua MCP</span>
            </Link>
          </div>
        </div>

        {/* ── 1B. THANH 4 THẺ ĐIỂM NHẤN ĐHĐCĐ ── */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {/* Thẻ 1: Kế hoạch & Số liệu */}
          <button
            type="button"
            onClick={() => jumpToSection("muc-1")}
            className="flex flex-col justify-between gap-1.5 rounded-xl border border-border/70 bg-background/70 p-3 text-left transition-colors hover:border-sky-500/40 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span>Kế hoạch & KQKD {year}</span>
              <TrendingUp className="size-3.5 text-sky-400" />
            </div>
            <div className="text-sm font-bold text-foreground">
              {sections.length} mục · {stats.tableCount} bảng số liệu
            </div>
            <span className="text-[11px] text-sky-500 dark:text-sky-400 font-medium">Xem chỉ tiêu SXKD →</span>
          </button>

          {/* Thẻ 2: Quỹ KTPL ngoài cổ đông */}
          <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-border/70 bg-background/70 p-3 text-left">
            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span>Trích Quỹ KTPL (Ngoài CĐ)</span>
              <Coins className="size-3.5 text-amber-400" />
            </div>
            {isVip ? (
              data.ktplRate != null ? (
                <>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-sm font-extrabold text-foreground">
                      {data.ktplRate.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}% LNST
                    </span>
                    {ktplVndText && <span className="text-[11px] text-muted-foreground">({ktplVndText})</span>}
                  </div>
                  {ktplRating && (
                    <span className={cn("inline-flex w-fit items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold", ktplRating.cls)}>
                      {ktplRating.label}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <div className="text-sm font-bold text-muted-foreground">Không ghi nhận trích</div>
                  <button
                    type="button"
                    onClick={() => jumpToSection("muc-2")}
                    className="w-fit text-[11px] text-amber-500 dark:text-amber-400 font-medium hover:underline cursor-pointer"
                  >
                    Xem Mục phân phối LN →
                  </button>
                </>
              )
            ) : hasKtplInfo ? (
              <>
                <div className="flex items-center gap-1.5 text-sm font-bold text-amber-500 dark:text-amber-400">
                  <Crown className="size-3.5" />
                  <span>🔒 Đặc quyền VIP</span>
                </div>
                <Link
                  href="/nang-cap"
                  className="w-fit text-[11px] font-semibold text-amber-500 dark:text-amber-400 hover:underline"
                >
                  Mở khóa tỷ lệ trích & P/E thực →
                </Link>
              </>
            ) : (
              <>
                <div className="text-sm font-bold text-muted-foreground">Không ghi nhận</div>
                <button
                  type="button"
                  onClick={() => jumpToSection("muc-2")}
                  className="w-fit text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Xem phân phối LN →
                </button>
              </>
            )}
          </div>

          {/* Thẻ 3: Thảo luận & Q&A */}
          <button
            type="button"
            onClick={() => jumpToSection("muc-3")}
            className="flex flex-col justify-between gap-1.5 rounded-xl border border-border/70 bg-background/70 p-3 text-left transition-colors hover:border-emerald-500/40 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span>Thảo luận & Q&A Cổ đông</span>
              <HelpCircle className="size-3.5 text-emerald-400" />
            </div>
            <div
              className={cn(
                "text-sm font-bold",
                stats.hasQa ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
              )}
            >
              {stats.hasQa ? "Có biên bản chất vấn" : "Không ghi nhận Q&A"}
            </div>
            <span className="text-[11px] text-muted-foreground">
              {stats.hasQa ? "Đọc giải đáp Ban lãnh đạo →" : "Đại hội thông qua theo tờ trình"}
            </span>
          </button>

          {/* Thẻ 4: Tăng vốn & ESOP */}
          <button
            type="button"
            onClick={() => jumpToSection("muc-4")}
            className={cn(
              "flex flex-col justify-between gap-1.5 rounded-xl border p-3 text-left transition-colors cursor-pointer",
              stats.hasCapitalIncrease
                ? "border-purple-500/35 bg-purple-500/[0.06] hover:border-purple-500/60"
                : "border-border/70 bg-background/70 hover:border-border"
            )}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span>Tăng vốn & ESOP</span>
              {stats.hasCapitalIncrease ? (
                <AlertTriangle className="size-3.5 text-purple-400" />
              ) : (
                <ShieldCheck className="size-3.5 text-emerald-400" />
              )}
            </div>
            <div
              className={cn(
                "text-sm font-bold",
                stats.hasCapitalIncrease ? "text-purple-600 dark:text-purple-300" : "text-foreground"
              )}
            >
              {stats.hasCapitalIncrease ? "Có phương án phát hành" : "Không có kế hoạch pha loãng"}
            </div>
            <span className="text-[11px] text-muted-foreground">
              {stats.hasCapitalIncrease ? "Kiểm tra tỷ lệ & giá phát hành →" : "Giữ nguyên vốn điều lệ"}
            </span>
          </button>
        </div>
      </div>

      {/* ── 2. THANH TÌM KIẾM TỪ KHÓA TRONG VĂN BẢN ĐHĐCĐ + CHIP NHANH ── */}
      <div className="rounded-2xl border border-border/80 bg-card/70 p-3.5 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder={`Tìm nhanh trong ĐHĐCĐ ${ticker} (hỗ trợ không dấu: co tuc, esop, thu lao, du an...)`}
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-9 text-xs sm:text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:ring-2 focus:ring-primary/15"
            />
            {searchKeyword && (
              <button
                type="button"
                onClick={() => setSearchKeyword("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Xóa từ khóa tìm kiếm"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {isSearchActive && (
            <div className="shrink-0 text-xs font-medium text-muted-foreground">
              Tìm thấy{" "}
              <strong className={cn("font-mono font-bold", totalSearchMatches > 0 ? "text-amber-500 dark:text-amber-400" : "text-rose-400")}>
                {totalSearchMatches}
              </strong>{" "}
              vị trí khớp
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-0.5">Tra nhanh:</span>
          {QUICK_SEARCH_CHIPS.map((chip) => {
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

      {/* ── 3. SECTION TABS BAR (TƯƠNG THÍCH MỌI MÀN HÌNH TỪ LAPTOP ĐẾN DESKTOP) ── */}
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
              <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-500 dark:text-amber-300">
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
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2 text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[38px] touch-manipulation active:scale-95",
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  isSearchActive && sec.matchCount === 0 && !isSelected && "opacity-45"
                )}
              >
                {getSectionIcon(sec.number)}
                <span>{sec.shortTitle}</span>
                {isSearchActive && sec.matchCount > 0 && (
                  <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-500 dark:text-amber-300">
                    {sec.matchCount}
                  </span>
                )}
                {!isSearchActive && sec.isQa && !stats.hasQa && (
                  <span className="rounded-sm bg-muted px-1.5 py-0.2 text-[9px] font-normal text-muted-foreground">
                    Trống
                  </span>
                )}
                {!isSearchActive && sec.isCapitalIncrease && !stats.hasCapitalIncrease && (
                  <span className="rounded-sm bg-muted px-1.5 py-0.2 text-[9px] font-normal text-muted-foreground">
                    Không có
                  </span>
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
        <div className="rounded-2xl border border-dashed border-border bg-card/40 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-foreground">
            Không tìm thấy từ khóa &quot;{searchKeyword}&quot; trong {selectedSectionId === "all" ? "tài liệu ĐHĐCĐ này" : "mục đang chọn"}.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {selectedSectionId !== "all" && totalSearchMatches > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSectionId("all")}
                className="rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 cursor-pointer"
              >
                Xem {totalSearchMatches} kết quả trên toàn bộ báo cáo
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
        <ProtectedReportContent documentLabel="tài liệu ĐHĐCĐ" className="space-y-6">
          {visibleSections.map((sec) => (
            <div
              key={sec.id}
              id={sec.id}
              className="rounded-2xl border border-border/70 bg-card/60 p-5 sm:p-7 shadow-xs backdrop-blur-xs transition-all hover:border-border"
            >
              {/* Section Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-xl bg-background/80 border border-border">
                    {getSectionIcon(sec.number)}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground">{sec.title}</h3>
                </div>

                <div className="flex items-center gap-2">
                  {isSearchActive && sec.matchCount > 0 && (
                    <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                      {sec.matchCount} khớp
                    </span>
                  )}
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
              </div>

              {/* Section Body (HTML Rendered via Marked + Highlight) */}
              <div
                className="agm-markdown-content text-foreground/90 space-y-3"
                dangerouslySetInnerHTML={{ __html: sec.renderedHtml }}
              />
            </div>
          ))}
        </ProtectedReportContent>
      )}
    </div>
  )
}
