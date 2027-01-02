"use client"

import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import Link from "next/link"
import { sanitizeHtml } from "@/lib/sanitize-html"
import {
  FileSpreadsheet,
  Search,
  Table as TableIcon,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowUpRight,
  Layers,
  Building2,
  PieChart,
  Users2,
  Landmark,
  ShieldCheck,
  Minimize2,
  Maximize2,
  TrendingUp,
  ScrollText,
  Loader2,
  Calendar,
  Download,
  FolderDown,
  Sparkles,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { BctcReportData, BctcPeriodOption } from "@/lib/bctc-service"
import { BctcDocumentModal } from "./BctcDocumentModal"
import type { BctcCompanyDocumentsPayload } from "@/lib/bctc-document-service"
import { ProtectedReportContent } from "@/components/security/ProtectedReportContent"
import { useAuth } from "@/lib/use-auth"

interface StockBctcReportViewProps {
  bctcDataHopNhat?: BctcReportData | null
  bctcDataCongTyMe?: BctcReportData | null
  ticker: string
  companyName?: string
  availableTickers?: string[]
  bctcDocuments?: BctcCompanyDocumentsPayload | null
  targetPeriod?: "Ban_Nien_2026" | "Quy_3_2026" | "BCTC_2025" | string
  onSwitchPeriod?: (period: any) => void
}

const FORENSIC_QUICK_CHIPS = [
  "Hàng tồn kho",
  "Vay và nợ",
  "Người mua trả trước",
  "Xây dựng cơ bản",
  "Dự phòng",
  "Bên liên quan",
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

function formatPeriodDisplayName(periodId: string): string {
  if (periodId === "BCTC_2026") return "Báo cáo Năm 2026 (KT)"
  if (periodId === "Quy_4_2026") return "Báo cáo Quý 4/2026"
  if (periodId === "Quy_3_2026") return "Báo cáo Quý 3/2026"
  if (periodId === "Ban_Nien_2026") return "Báo cáo Bán niên 2026"
  if (periodId === "BCTC_2025") return "Báo cáo Năm 2025"
  return periodId
}

export function StockBctcReportView({
  bctcDataHopNhat,
  bctcDataCongTyMe,
  ticker,
  companyName,
  availableTickers = [],
  bctcDocuments = null,
  targetPeriod = "Quy_3_2026",
  onSwitchPeriod,
}: StockBctcReportViewProps) {
  const { isLoggedIn } = useAuth()
  const [selectedPeriod, setSelectedPeriod] = useState<string>(targetPeriod)
  const [dataHopNhat, setDataHopNhat] = useState<BctcReportData | null>(() => {
    if (bctcDataHopNhat && (!targetPeriod || bctcDataHopNhat.periodKey === targetPeriod)) return bctcDataHopNhat
    return null
  })
  const [dataCongTyMe, setDataCongTyMe] = useState<BctcReportData | null>(() => {
    if (bctcDataCongTyMe && (!targetPeriod || bctcDataCongTyMe.periodKey === targetPeriod)) return bctcDataCongTyMe
    return null
  })
  const [tickers, setTickers] = useState<string[]>(availableTickers)
  const [docs, setDocs] = useState<BctcCompanyDocumentsPayload | null>(bctcDocuments)
  const [isDocsModalOpen, setIsDocsModalOpen] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    const hasInitial =
      (bctcDataHopNhat && (!targetPeriod || bctcDataHopNhat.periodKey === targetPeriod)) ||
      (bctcDataCongTyMe && (!targetPeriod || bctcDataCongTyMe.periodKey === targetPeriod))
    return !hasInitial
  })
  const [fetchError, setFetchError] = useState<{ type: "quota" | "network"; message: string } | null>(null)
  const [retryTick, setRetryTick] = useState(0)

  const [availablePeriods, setAvailablePeriods] = useState<BctcPeriodOption[]>(
    bctcDataHopNhat?.availablePeriods || bctcDataCongTyMe?.availablePeriods || []
  )
  const periodCache = useRef<
    Record<
      string,
      {
        hopNhat: BctcReportData | null
        congTyMe: BctcReportData | null
        docs?: BctcCompanyDocumentsPayload | null
        availablePeriods?: BctcPeriodOption[]
      }
    >
  >({})

  const [selectedSectionId, setSelectedSectionId] = useState<string>("all")
  const [searchKeyword, setSearchKeyword] = useState<string>("")
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0)
  const [tickerSearch, setTickerSearch] = useState<string>("")
  const [isCompactLayout, setIsCompactLayout] = useState<boolean>(true)
  const contentContainerRef = useRef<HTMLDivElement>(null)

  // Đồng bộ khi đổi mã hoặc đổi targetPeriod từ bên ngoài
  useEffect(() => {
    setSelectedPeriod(targetPeriod)
    setSelectedSectionId("all")
    setSearchKeyword("")
    setActiveMatchIdx(0)
    setTickerSearch("")
    setDocs(bctcDocuments)
    setTickers(availableTickers)
    setAvailablePeriods(bctcDataHopNhat?.availablePeriods || bctcDataCongTyMe?.availablePeriods || [])
  }, [ticker, targetPeriod, bctcDocuments, availableTickers, bctcDataHopNhat?.availablePeriods, bctcDataCongTyMe?.availablePeriods])

  // Lưu cache số liệu nạp ban đầu (key theo ticker:period để không rò rỉ chéo mã)
  useEffect(() => {
    if (bctcDataHopNhat || bctcDataCongTyMe) {
      const pKey = bctcDataHopNhat?.periodKey || bctcDataCongTyMe?.periodKey || targetPeriod
      if (pKey) {
        periodCache.current[`${ticker}:${pKey}`] = {
          hopNhat: bctcDataHopNhat || null,
          congTyMe: bctcDataCongTyMe || null,
          docs: bctcDocuments || docs,
          availablePeriods: bctcDataHopNhat?.availablePeriods || bctcDataCongTyMe?.availablePeriods,
        }
      }
    }
  }, [bctcDataHopNhat, bctcDataCongTyMe, targetPeriod, bctcDocuments, ticker])

  // Xóa cache preview khi trạng thái đăng nhập thay đổi để nạp bản đầy đủ tức thì
  useEffect(() => {
    periodCache.current = {}
  }, [isLoggedIn])

  // Một luồng fetch duy nhất có AbortController cho cả nạp đầu, chuyển kỳ & nút Thử tải lại
  useEffect(() => {
    const initialHasUnlocked =
      !isLoggedIn ||
      Boolean(bctcDataHopNhat?.sections?.some((s) => s.hasContent && s.contentHtml && s.contentHtml.length > 400)) ||
      Boolean(bctcDataCongTyMe?.sections?.some((s) => s.hasContent && s.contentHtml && s.contentHtml.length > 400))
    const matchesInitial =
      retryTick === 0 &&
      initialHasUnlocked &&
      ((bctcDataHopNhat && bctcDataHopNhat.periodKey === selectedPeriod) ||
        (bctcDataCongTyMe && bctcDataCongTyMe.periodKey === selectedPeriod))

    if (matchesInitial) {
      setDataHopNhat(bctcDataHopNhat || null)
      setDataCongTyMe(bctcDataCongTyMe || null)
      setTickers(availableTickers)
      setDocs(bctcDocuments)
      setFetchError(null)
      setIsLoading(false)
      return
    }

    const cacheKey = `${ticker}:${selectedPeriod}`
    if (retryTick === 0 && periodCache.current[cacheKey]) {
      const cached = periodCache.current[cacheKey]
      setDataHopNhat(cached.hopNhat)
      setDataCongTyMe(cached.congTyMe)
      if (cached.docs) setDocs(cached.docs)
      if (cached.availablePeriods && cached.availablePeriods.length > 0) {
        setAvailablePeriods(cached.availablePeriods)
      }
      setFetchError(null)
      setIsLoading(false)
      return
    }

    const controller = new AbortController()
    setIsLoading(true)
    setFetchError(null)

    const url = `/api/stock/${encodeURIComponent(ticker)}/bctc?period=${encodeURIComponent(selectedPeriod)}`
    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 429) {
          const errJson = await res.json().catch(() => ({}))
          throw Object.assign(
            new Error(
              errJson?.message ||
                "Bạn đã đạt giới hạn lượt xem BCTC chi tiết trong ngày. Nâng cấp Hội viên VIP để mở rộng lên 80 mã/ngày."
            ),
            { isQuota: true }
          )
        }
        if (!res.ok) throw new Error(`Không thể tải ${formatPeriodDisplayName(selectedPeriod)} lúc này. Vui lòng thử lại.`)
        return res.json()
      })
      .then((res) => {
        if (controller.signal.aborted) return
        const hopNhat = res.bctcDataHopNhat || null
        const congTyMe = res.bctcDataCongTyMe || null
        setDataHopNhat(hopNhat)
        setDataCongTyMe(congTyMe)
        if (res.availableTickers && Array.isArray(res.availableTickers)) {
          setTickers(res.availableTickers)
        }
        if (res.availablePeriods && Array.isArray(res.availablePeriods)) {
          setAvailablePeriods(res.availablePeriods)
        }
        if (res.bctcDocuments) setDocs(res.bctcDocuments)
        if (!res.isLockedPreview) {
          periodCache.current[cacheKey] = {
            hopNhat,
            congTyMe,
            docs: res.bctcDocuments || bctcDocuments,
            availablePeriods: res.availablePeriods,
          }
        }
      })
      .catch((err: any) => {
        if (err?.name === "AbortError" || controller.signal.aborted) return
        console.error("Lỗi tải BCTC:", err)
        setFetchError({
          type: err?.isQuota ? "quota" : "network",
          message: err?.message || "Lỗi kết nối khi tải Thuyết minh BCTC.",
        })
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [bctcDataHopNhat, bctcDataCongTyMe, availableTickers, bctcDocuments, ticker, selectedPeriod, retryTick, isLoggedIn])

  const hasHopNhat = Boolean(dataHopNhat?.hasReport && dataHopNhat.reportType === "HopNhat")
  const hasCongTyMe = Boolean(dataCongTyMe?.hasReport && dataCongTyMe.reportType === "CongTyMe")

  const [selectedType, setSelectedType] = useState<"HopNhat" | "CongTyMe">(() => {
    if (bctcDataHopNhat?.hasReport && bctcDataHopNhat.reportType === "HopNhat") return "HopNhat"
    if (bctcDataCongTyMe?.hasReport && bctcDataCongTyMe.reportType === "CongTyMe") return "CongTyMe"
    return "HopNhat"
  })

  useEffect(() => {
    if (selectedType === "HopNhat" && !hasHopNhat && hasCongTyMe) {
      setSelectedType("CongTyMe")
    } else if (selectedType === "CongTyMe" && !hasCongTyMe && hasHopNhat) {
      setSelectedType("HopNhat")
    }
    const pers = dataHopNhat?.availablePeriods || dataCongTyMe?.availablePeriods
    if (pers && pers.length > 0) {
      setAvailablePeriods(pers)
    }
  }, [dataHopNhat, dataCongTyMe, hasHopNhat, hasCongTyMe, selectedType])

  const availablePeriodIds = useMemo(
    () => new Set((availablePeriods || []).map((p) => p.id)),
    [availablePeriods]
  )

  // Danh sách các tab con kỳ BCTC (kèm trạng thái hasData để nhận biết tức thì)
  const subTabs = useMemo(() => {
    const has2026 = availablePeriodIds.has("BCTC_2026")
    const hasQ4 = availablePeriodIds.has("Quy_4_2026")
    const list: Array<{ id: string; label: string; shortLabel: string; badge?: string; hasData: boolean }> = [
      {
        id: "Ban_Nien_2026",
        label: "Báo cáo tài chính bán niên",
        shortLabel: "Bán niên",
        badge: "2026",
        hasData: availablePeriodIds.has("Ban_Nien_2026"),
      },
      {
        id: "Quy_3_2026",
        label: "Báo cáo tài chính quý 3",
        shortLabel: "Quý 3",
        badge: has2026 || hasQ4 ? "2026" : "MỚI",
        hasData: availablePeriodIds.has("Quy_3_2026"),
      },
    ]

    if (hasQ4 || selectedPeriod === "Quy_4_2026") {
      list.push({
        id: "Quy_4_2026",
        label: "Báo cáo tài chính quý 4",
        shortLabel: "Quý 4",
        badge: has2026 ? "2026" : "MỚI",
        hasData: hasQ4,
      })
    }

    if (has2026 || selectedPeriod === "BCTC_2026") {
      list.push({
        id: "BCTC_2026",
        label: "Báo cáo tài chính năm 2026 (KT)",
        shortLabel: "Năm 2026",
        badge: "MỚI",
        hasData: has2026,
      })
    }

    if (availablePeriods && availablePeriods.length > 0) {
      availablePeriods.forEach((ap) => {
        if (!list.some((item) => item.id === ap.id)) {
          const item = {
            id: ap.id,
            label: ap.label?.startsWith("Báo cáo") ? ap.label : `Báo cáo tài chính ${ap.shortLabel || ap.label}`,
            shortLabel: ap.shortLabel || ap.label,
            badge: ap.isLatest ? "MỚI" : ap.year ? String(ap.year) : undefined,
            hasData: true,
          }
          if (ap.id === "BCTC_2025") {
            list.unshift(item)
          } else {
            list.push(item)
          }
        }
      })
    }
    return list
  }, [availablePeriods, availablePeriodIds, selectedPeriod])

  // Tìm kỳ thay thế THỰC SỰ có dữ liệu (ưu tiên cho Empty State thay vì cứng Quý 3 ↔ Bán niên)
  const alternativeAvailablePeriod = useMemo(() => {
    const alt = (availablePeriods || []).find((p) => p.id !== selectedPeriod)
    if (alt) return alt
    const fallbackId = selectedPeriod === "Quy_3_2026" ? "Ban_Nien_2026" : "Quy_3_2026"
    return {
      id: fallbackId,
      label: formatPeriodDisplayName(fallbackId),
      shortLabel: fallbackId === "Quy_3_2026" ? "Quý 3/2026" : "Bán niên 2026",
      year: 2026,
    }
  }, [availablePeriods, selectedPeriod])

  const handlePeriodChange = (periodId: string) => {
    if (periodId === selectedPeriod && !isLoading) return
    setSelectedPeriod(periodId)
    setSelectedSectionId("all")
    setSearchKeyword("")
    setActiveMatchIdx(0)
    setFetchError(null)
    setRetryTick(0)

    if (onSwitchPeriod) {
      onSwitchPeriod(periodId)
    }
  }

  const currentData = selectedType === "HopNhat" ? dataHopNhat : dataCongTyMe
  const title = currentData?.title || ""
  const tableCount = currentData?.tableCount ?? 0

  const renderSubTabsBar = () => (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 sm:gap-3 p-1.5 sm:p-2 rounded-2xl border border-border/80 bg-card/90 backdrop-blur-xs shadow-xs">
      <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
        {subTabs.map((tab) => {
          const isActive = selectedPeriod === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handlePeriodChange(tab.id)}
              className={cn(
                "shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer select-none",
                isActive
                  ? "bg-emerald-500 text-slate-950 shadow-sm font-bold"
                  : tab.hasData || availablePeriods.length === 0
                    ? "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
                    : "bg-muted/20 hover:bg-muted/50 text-muted-foreground/60 hover:text-foreground border border-border/30"
              )}
              title={
                tab.hasData
                  ? `${tab.label} (Đã có dữ liệu số hóa)`
                  : availablePeriods.length > 0
                    ? `${tab.label} (Chưa có dữ liệu số hóa cho ${ticker})`
                    : tab.label
              }
            >
              {tab.hasData && !isActive && (
                <span className="size-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <ScrollText className={cn("size-3.5 sm:size-4", isActive ? "text-slate-950" : "text-emerald-400")} />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.badge && (
                <span
                  className={cn(
                    "text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold",
                    isActive
                      ? "bg-slate-950/20 text-slate-950"
                      : "bg-emerald-500/20 text-emerald-500 dark:text-emerald-400 border border-emerald-500/30"
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-muted-foreground px-1 sm:px-2">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-emerald-500 dark:text-emerald-400 font-bold">{ticker}</span>
          {currentData?.hasReport && tableCount > 0 && <span className="text-[11px] sm:text-xs">· {tableCount} bảng</span>}
        </div>
        {docs && (
          <button
            type="button"
            onClick={() => setIsDocsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] sm:text-xs font-bold transition-all cursor-pointer shadow-2xs"
            title={`Xem & tải danh mục ${docs.totalFiles} file scan BCTC gốc có dấu đỏ`}
          >
            <FolderDown className="size-3.5" />
            <span>Tải BCTC gốc</span>
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-mono font-bold">
              {docs.totalFiles}
            </span>
          </button>
        )}
      </div>
    </div>
  )

  const filteredTickers = useMemo(() => {
    if (!tickerSearch.trim()) return tickers
    const query = tickerSearch.toUpperCase().trim()
    return tickers.filter((sym) => sym.includes(query))
  }, [tickers, tickerSearch])

  const sections = currentData?.sections || []

  useEffect(() => {
    if (selectedSectionId !== "all" && sections.length > 0 && !sections.some((s) => s.id === selectedSectionId)) {
      setSelectedSectionId("all")
    }
  }, [sections, selectedSectionId])

  // Quản lý thanh điều hướng tab phần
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

  // Gắn lại listener cuộn mỗi khi dữ liệu tải xong hoặc đổi kỳ / đổi phạm vi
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
  }, [checkTabScroll, isLoading, currentData?.ticker, selectedPeriod, selectedType, sections.length])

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
  }, [searchKeyword, selectedSectionId, selectedPeriod, selectedType])

  // Highlight và cuộn mượt tới đúng kết quả đang chọn (▲ / ▼)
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

  if (isLoading) {
    return (
      <div className="space-y-4">
        {renderSubTabsBar()}
        <div className="flex flex-col items-center justify-center p-12 space-y-3 rounded-2xl border border-border/70 bg-card/60">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground font-mono">
            Đang tải {formatPeriodDisplayName(selectedPeriod)} {ticker}...
          </p>
        </div>
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="space-y-4">
        {renderSubTabsBar()}
        <div className="rounded-2xl border border-amber-500/30 bg-card/80 p-6 sm:p-10 text-center space-y-4">
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-foreground">
              {fetchError.type === "quota"
                ? "Đã đạt hạn mức tra cứu tài liệu hôm nay"
                : `Không thể tải ${formatPeriodDisplayName(selectedPeriod)}`}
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
      </div>
    )
  }

  // Khi chưa có dữ liệu Thuyết minh BCTC ở kỳ đang chọn
  if (!currentData || !currentData.hasReport) {
    return (
      <div className="space-y-6">
        {renderSubTabsBar()}

        <div className="rounded-2xl border border-border/70 bg-card/60 p-6 sm:p-10 text-center space-y-6">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
            <FileSpreadsheet className="size-8 text-primary" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-lg font-bold text-foreground">
              Chưa có dữ liệu {formatPeriodDisplayName(selectedPeriod)} cho {companyName || ticker}
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Dữ liệu số hóa chi tiết của {formatPeriodDisplayName(selectedPeriod)} đang trong tiến trình trích xuất tự động hoặc doanh nghiệp chưa công bố. Bạn có thể bấm nút bên dưới để xem kỳ khác đã có dữ liệu hoặc tải bản scan BCTC gốc!
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {docs && (
              <button
                type="button"
                onClick={() => setIsDocsModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
              >
                <FolderDown className="size-4" />
                <span>Xem & Tải {docs.totalFiles} file BCTC gốc (PDF)</span>
              </button>
            )}
            {alternativeAvailablePeriod && (
              <button
                type="button"
                onClick={() => handlePeriodChange(alternativeAvailablePeriod.id)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-xs hover:bg-primary/90 transition-all cursor-pointer"
              >
                <Calendar className="size-4" />
                <span>Chuyển sang xem {formatPeriodDisplayName(alternativeAvailablePeriod.id)}</span>
                <ArrowUpRight className="size-4" />
              </button>
            )}
          </div>

          {tickers.length > 0 && (
            <div className="pt-4 border-t border-border/50 max-w-2xl mx-auto text-left">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Các mã đã có BCTC số hóa ({filteredTickers.length}/{tickers.length} mã):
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
                      href={`/stock/${sym}?tab=${
                        selectedPeriod === "Quy_3_2026"
                          ? "bctc-q3"
                          : selectedPeriod === "BCTC_2025"
                            ? "bctc-2025"
                            : "bctc-ban-nien"
                      }`}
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

        <BctcDocumentModal
          isOpen={isDocsModalOpen}
          onClose={() => setIsDocsModalOpen(false)}
          documents={docs}
          companyName={companyName}
        />
      </div>
    )
  }

  const getSectionIcon = (num: number, shortTitle = "") => {
    const up = shortTitle.toUpperCase()
    if (up.includes("GIẢI TRÌNH")) return <TrendingUp className="size-4 text-rose-400 shrink-0" />
    if (up.includes("THÔNG TIN") || up.includes("BĐH") || up.includes("KIỂM TOÁN")) {
      return <Building2 className="size-4 text-sky-400 shrink-0" />
    }
    if (up.includes("CĐKT")) return <Landmark className="size-4 text-emerald-400 shrink-0" />
    if (up.includes("KQKD")) return <PieChart className="size-4 text-amber-400 shrink-0" />
    if (up.includes("LCTT") || up.includes("LIÊN QUAN")) return <Users2 className="size-4 text-purple-400 shrink-0" />
    switch (num) {
      case 0:
        return <TrendingUp className="size-4 text-rose-400 shrink-0" />
      case 1:
        return <Building2 className="size-4 text-sky-400 shrink-0" />
      case 2:
        return <Landmark className="size-4 text-emerald-400 shrink-0" />
      case 3:
        return <PieChart className="size-4 text-amber-400 shrink-0" />
      case 4:
        return <Users2 className="size-4 text-purple-400 shrink-0" />
      default:
        return <FileSpreadsheet className="size-4 text-primary shrink-0" />
    }
  }

  const hopNhatLabel = dataHopNhat?.isStandalone ? "BCTC Riêng" : "BCTC Hợp nhất"

  return (
    <div className="space-y-5">
      {/* ── 0. THANH ĐIỀU HƯỚNG CÁC KỲ BCTC ── */}
      {renderSubTabsBar()}

      {/* ── 1. HEADER BÁO CÁO THUYẾT MINH BCTC ── */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-linear-to-br from-card/90 via-card/60 to-background p-3.5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-5">
          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="size-3 sm:size-3.5" />
                <span>{currentData?.periodLabel || "Báo cáo tài chính"}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 border border-sky-500/25 px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-medium text-sky-600 dark:text-sky-400">
                <TableIcon className="size-3" />
                <span>{tableCount} Bảng số liệu</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-purple-500/10 border border-purple-500/25 px-2.5 py-0.5 text-xs font-medium text-purple-600 dark:text-purple-400">
                <span>{currentData?.reportTypeLabel || "BCTC Đầy Đủ"}</span>
              </span>
            </div>

            <h2 className="text-base sm:text-2xl font-bold tracking-tight text-foreground leading-snug">{title}</h2>
            <p className="text-[11.5px] sm:text-sm text-muted-foreground leading-relaxed">
              Trích xuất toàn văn Báo cáo tài chính & Thuyết minh chi tiết từ tài liệu chính thức của {companyName || ticker}. Mọi bảng biểu và chú thích số liệu được bảo toàn nguyên vẹn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(hasHopNhat || hasCongTyMe) && (
              <div className="inline-flex items-center p-0.5 sm:p-1 rounded-xl bg-muted/70 border border-border shadow-2xs">
                <span className="text-[10.5px] sm:text-[11px] font-bold text-muted-foreground px-1.5 sm:px-2">Phạm vi:</span>
                {hasHopNhat && (
                  <button
                    type="button"
                    onClick={() => setSelectedType("HopNhat")}
                    className={cn(
                      "px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer",
                      selectedType === "HopNhat"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {hopNhatLabel}
                  </button>
                )}
                {hasCongTyMe && (
                  <button
                    type="button"
                    onClick={() => setSelectedType("CongTyMe")}
                    className={cn(
                      "px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer",
                      selectedType === "CongTyMe"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    BCTC Công ty mẹ
                  </button>
                )}
              </div>
            )}

            {docs && (
              <button
                type="button"
                onClick={() => setIsDocsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11px] sm:text-xs font-bold text-emerald-600 dark:text-emerald-400 transition-colors cursor-pointer shadow-2xs"
                title={`Xem và tải toàn bộ ${docs.totalFiles} file PDF/ZIP BCTC gốc`}
              >
                <FolderDown className="size-3.5" />
                <span>File gốc ({docs.totalFiles})</span>
              </button>
            )}

            <Link
              href="/ket-noi-mcp"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-[11px] sm:text-xs font-bold text-sky-600 dark:text-sky-400 transition-colors shadow-2xs"
              title="Kết nối MCP để phân tích toàn bộ BCTC này bằng AI (Claude, ChatGPT, Gemini)"
            >
              <Sparkles className="size-3.5" />
              <span>Phân tích qua MCP</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsCompactLayout(!isCompactLayout)}
              className={cn(
                "hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer",
                isCompactLayout
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25"
                  : "border-border bg-background/80 hover:bg-muted text-foreground"
              )}
              title={
                isCompactLayout
                  ? "Chuyển sang xem bố cục rộng toàn màn hình"
                  : "Chuyển sang bố cục gọn gàng (dễ đọc, đỡ đảo mắt)"
              }
            >
              {isCompactLayout ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              <span>{isCompactLayout ? "Bố cục: Gọn (Đỡ đảo mắt)" : "Bố cục: Toàn màn hình"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. KÍNH HIỂN VI TÌM KIẾM KHÔNG DẤU + CHIP SOI FORENSIC + ĐIỀU HƯỚNG KẾT QUẢ ── */}
      <div className="rounded-2xl border border-border/80 bg-card/70 p-3.5 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Soi khoản mục BCTC không dấu (hang ton kho, no vay, BIDV, du phong, ben lien quan...)"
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
          {FORENSIC_QUICK_CHIPS.map((chip) => {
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

      {/* ── 3. THANH ĐIỀU HƯỚNG CÁC PHẦN (SECTIONS TABS) ── */}
      <div className="sticky top-14 sm:top-16 z-20 border-b border-border/80 bg-background/95 backdrop-blur-md py-2">
        <div className="relative flex items-center min-w-0 max-w-full">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabs("left")}
              className="absolute -left-2 z-10 size-7 rounded-full bg-background border border-border shadow-md flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
              aria-label="Cuộn trái"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}

          <div ref={tabsContainerRef} className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 scroll-smooth">
            <button
              ref={(el) => {
                tabButtonRefs.current["all"] = el
              }}
              type="button"
              onClick={() => setSelectedSectionId("all")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                selectedSectionId === "all"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Layers className="size-3.5" />
              <span>Tất cả các phần ({sections.length})</span>
              {isSearchActive && (
                <span className="rounded-md bg-amber-500/20 px-1.5 py-0.2 font-mono text-[10px] font-bold text-amber-500 dark:text-amber-300">
                  {totalSearchMatches}
                </span>
              )}
            </button>

            {processedSections.map((sec, idx) => (
              <button
                key={sec.id || `sec-${idx}`}
                ref={(el) => {
                  tabButtonRefs.current[sec.id] = el
                }}
                type="button"
                onClick={() => setSelectedSectionId(sec.id)}
                title={sec.title}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                  selectedSectionId === sec.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                  isSearchActive && sec.matchCount === 0 && selectedSectionId !== sec.id && "opacity-45"
                )}
              >
                {getSectionIcon(sec.number, sec.shortTitle)}
                <span>{sec.shortTitle}</span>
                {isSearchActive && sec.matchCount > 0 ? (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-500 dark:text-amber-300">
                    {sec.matchCount}
                  </span>
                ) : (
                  sec.tableCount > 0 && (
                    <span
                      className={cn(
                        "text-[10px] px-1.5 py-0.2 rounded-full",
                        selectedSectionId === sec.id
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {sec.tableCount}
                    </span>
                  )
                )}
              </button>
            ))}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollTabs("right")}
              className="absolute -right-2 z-10 size-7 rounded-full bg-background border border-border shadow-md flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
              aria-label="Cuộn phải"
            >
              <ChevronRight className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* ── 4. DANH SÁCH CÁC PHẦN NỘI DUNG ── */}
      {visibleSections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-3">
          <p className="text-xs sm:text-sm text-muted-foreground">
            Không tìm thấy nội dung phù hợp với từ khóa &quot;{searchKeyword}&quot;
            {selectedSectionId !== "all" ? " trong phần đang chọn" : ""}.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {selectedSectionId !== "all" && totalSearchMatches > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSectionId("all")}
                className="rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 cursor-pointer"
              >
                Xem {totalSearchMatches} vị trí khớp trên toàn bộ BCTC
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
          <ProtectedReportContent documentLabel="BCTC chi tiết" className="space-y-5 sm:space-y-8">
            {visibleSections.map((sec, idx) => (
              <div
                key={sec.id || `sec-${idx}`}
                className="rounded-2xl border border-border/80 bg-card/50 p-3 sm:p-6 shadow-xs space-y-3 sm:space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-b border-border/60 pb-2.5 sm:pb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {getSectionIcon(sec.number, sec.shortTitle)}
                    <h3 className="text-sm sm:text-lg font-bold text-foreground leading-snug">{sec.title}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {isSearchActive && sec.matchCount > 0 && (
                      <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-600 dark:text-amber-300">
                        {sec.matchCount} khớp
                      </span>
                    )}
                    {sec.hasAttachedNotes && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={`#bang-chinh-${sec.id}`}
                          className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold bg-muted/80 hover:bg-muted text-foreground border border-border/60 transition-colors shadow-2xs"
                          title="Cuộn tới Bảng số liệu chính"
                        >
                          <span>📊 Bảng chính</span>
                        </a>
                        <a
                          href={`#thuyet-minh-${sec.id}`}
                          className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 transition-colors shadow-2xs"
                          title="Cuộn tới Thuyết minh chi tiết"
                        >
                          <span>📑 Thuyết minh</span>
                          <span className="text-[10px] font-mono opacity-80 font-bold">
                            ({sec.tableCount > 1 ? `${sec.tableCount - 1} bảng` : "Đầy đủ"})
                          </span>
                        </a>
                      </div>
                    )}
                    {sec.tableCount > 0 && (
                      <span className="text-[11px] sm:text-xs font-mono text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md border border-border/40">
                        {sec.tableCount} bảng
                      </span>
                    )}
                  </div>
                </div>

                {sec.tableCount > 0 && (
                  <div className="flex sm:hidden items-center justify-between text-[10.5px] text-muted-foreground bg-muted/30 rounded-lg px-2.5 py-1 border border-border/40">
                    <span>Cột khoản mục được ghim bên trái</span>
                    <span className="font-semibold text-sky-400">← Vuốt ngang bảng →</span>
                  </div>
                )}

                <div
                  className={cn(
                    "agm-markdown-content text-xs sm:text-sm leading-relaxed text-foreground/90 space-y-3 sm:space-y-4",
                    isCompactLayout ? "agm-compact-layout" : "agm-wide-layout"
                  )}
                  dangerouslySetInnerHTML={{ __html: sec.renderedHtml }}
                />
              </div>
            ))}
          </ProtectedReportContent>
        </div>
      )}

      {/* ── 5. CHÂN TRANG: TÀI LIỆU GỐC & CỔNG THÔNG TIN ĐỐI CHIẾU ── */}
      {docs && (
        <div className="rounded-2xl border border-border/80 bg-card/60 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/30">
              <FolderDown className="size-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-foreground">
                Cần đối chiếu bản scan BCTC gốc có dấu đỏ & kiểm toán?
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Hệ thống lưu trữ đầy đủ {docs.totalFiles} file PDF/ZIP chính thức của {companyName || ticker} từ các kỳ trước tới nay.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsDocsModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs sm:text-sm shadow-xs hover:bg-emerald-400 transition-all cursor-pointer"
          >
            <Download className="size-4" />
            <span>Mở danh mục {docs.totalFiles} file gốc</span>
          </button>
        </div>
      )}

      <BctcDocumentModal
        isOpen={isDocsModalOpen}
        onClose={() => setIsDocsModalOpen(false)}
        documents={docs}
        companyName={companyName}
      />
    </div>
  )
}
