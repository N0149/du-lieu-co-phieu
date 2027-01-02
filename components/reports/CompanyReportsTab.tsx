"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  Download,
  FileText,
  LayoutList,
  LayoutGrid,
  RotateCcw,
  Crown,
  AlertCircle,
  Target,
  TrendingUp,
  TrendingDown,
  Building2,
  Star,
  Bookmark,
  Eye,
  Clock,
  ArrowUpDown,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/use-auth";
import { VipUpgradeModal } from "@/components/auth/VipUpgradeModal";
import { getUserWatchlist } from "@/lib/watchlist-service";
import { getGuestWatchlist } from "@/lib/guest-watchlist";
import { ReportPagination, isRecentReportDate } from "@/components/reports/ReportPagination";
import {
  ReportPdfPreviewModal,
  isDirectPdfReportUrl,
  isSafeExternalReportUrl,
  type PreviewReportTarget,
} from "@/components/reports/ReportPdfPreviewModal";

const SAVED_REPORTS_STORAGE_KEY = "dldtt_saved_company_reports_v1";

export interface CompanyReportItem {
  id: string;
  symbol: string;
  title: string;
  slug: string;
  source: string;
  date: string;
  displayDate: string;
  recommendation: string | null;
  targetPrice: number | null;
  currentPriceVnd?: number | null;
  upsidePct?: number | null;
  pageCount: number;
  description: string;
  downloadUrl: string;
  thumbnailUrl: string;
}

export interface AnalystConsensusSummary {
  windowDays: number;
  totalCoveringSources: number;
  buyCount: number;
  positiveCount: number;
  holdCount: number;
  sellCount: number;
  dominantLabel: "MUA" | "KHẢ QUAN" | "NẮM GIỮ" | "BÁN" | null;
  targetPriceCount: number;
  avgTargetPrice: number | null;
  medianTargetPrice: number | null;
  minTargetPrice: number | null;
  maxTargetPrice: number | null;
  latestReportDate: string | null;
}

const VIP_SCORE_MASK_REGEX = /(?:điểm\s*)?[-–:]\s*(?!20\d{2}\b)(\d{2,3}(?:\.\d+)?)(?!\d)(?:\s*điểm)?/gi;

function maskVipTitleScore(title: string): string {
  return String(title || "").replace(VIP_SCORE_MASK_REGEX, "· 🔒 ??? Điểm");
}

function calcUpsidePct(targetPrice: number | null | undefined, currentPriceVnd: number | null | undefined): number | null {
  if (!targetPrice || targetPrice <= 0 || !currentPriceVnd || currentPriceVnd <= 0) return null;
  const pct = ((targetPrice - currentPriceVnd) / currentPriceVnd) * 100;
  if (!Number.isFinite(pct) || Math.abs(pct) > 500) return null;
  return pct;
}

const REC_COLORS: Record<string, string> = {
  MUA: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "MUA MẠNH": "bg-emerald-600/20 text-emerald-300 border-emerald-500/40 font-bold",
  OUTPERFORM: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  BUY: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "CHỜ MUA": "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "KHẢ QUAN": "bg-teal-500/15 text-teal-400 border-teal-500/30",
  "TĂNG TỶ TRỌNG": "bg-sky-500/15 text-sky-400 border-sky-500/30",
  ACCUMULATE: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  "TÍCH LŨY": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "TÍCH LUỸ": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "TÍCH CỰC": "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
  "NẮM GIỮ": "bg-amber-500/15 text-amber-400 border-amber-500/30",
  GIỮ: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  HOLD: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  "TRUNG LẬP": "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  NEUTRAL: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  "PHÙ HỢP THỊ TRƯỜNG": "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  "THEO DÕI": "bg-slate-500/15 text-slate-300 border-slate-500/30",
  BÁN: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  SELL: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  UNDERPERFORM: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  "GIẢM TỶ TRỌNG": "bg-rose-500/15 text-rose-400 border-rose-500/30",
  "KÉM KHẢ QUAN": "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

export function CompanyReportsTab({
  initialTicker = "",
  symbol = "",
  currentPriceVnd = null,
  onTotalLoaded,
}: {
  initialTicker?: string;
  symbol?: string;
  currentPriceVnd?: number | null;
  onTotalLoaded?: (total: number) => void;
}) {
  // Nếu `symbol` được truyền (từ trang /stock/[symbol]), cố định lọc đúng mã đó.
  // Nếu chỉ có `initialTicker` (từ /bao-cao?ticker=HPG), chỉ điền sẵn vào ô tìm kiếm để user xóa/đổi mã tự do!
  const lockedSymbol = symbol.trim().toUpperCase();
  const initialQuery = lockedSymbol || initialTicker.trim().toUpperCase();

  const { isVip, isLoggedIn } = useAuth();
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [vipModalConfig, setVipModalConfig] = useState<{ title?: string; subtitle?: string }>({});
  const [reports, setReports] = useState<CompanyReportItem[]>([]);
  const [consensus, setConsensus] = useState<AnalystConsensusSummary | null>(null);
  const [matchedSymbol, setMatchedSymbol] = useState<string | null>(null);
  const [matchedPriceVnd, setMatchedPriceVnd] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [previewReport, setPreviewReport] = useState<PreviewReportTarget | null>(null);

  // Bộ lọc nâng cao (khoảng thời gian, chỉ có giá mục tiêu, sắp xếp, Watchlist & Đã lưu)
  const [daysFilter, setDaysFilter] = useState<string>("all");
  const [hasTargetOnly, setHasTargetOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<"newest" | "upside">("newest");
  const [watchlistOnly, setWatchlistOnly] = useState<boolean>(false);
  const [watchlistTickers, setWatchlistTickers] = useState<string[]>([]);
  const [watchlistLoaded, setWatchlistLoaded] = useState<boolean>(false);
  const [savedOnly, setSavedOnly] = useState<boolean>(false);
  const [savedReportsMap, setSavedReportsMap] = useState<Record<string, CompanyReportItem>>({});

  // Nạp danh sách báo cáo đã lưu từ localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_REPORTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          setSavedReportsMap(parsed);
        }
      }
    } catch {}
  }, []);

  // Nạp Watchlist của người dùng (cho nút "Chỉ mã trong Watchlist của tôi")
  useEffect(() => {
    if (lockedSymbol) return;
    let cancelled = false;
    async function loadWl() {
      try {
        if (isLoggedIn) {
          const res = await getUserWatchlist();
          if (!cancelled) {
            setWatchlistTickers(Array.from(new Set(res.items.map((it) => it.ticker.toUpperCase()))));
            setWatchlistLoaded(true);
          }
        } else {
          const guest = getGuestWatchlist();
          if (!cancelled) {
            setWatchlistTickers(guest);
            setWatchlistLoaded(true);
          }
        }
      } catch {
        if (!cancelled) setWatchlistLoaded(true);
      }
    }
    loadWl();
    const onUpdate = () => loadWl();
    window.addEventListener("watchlist-updated", onUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener("watchlist-updated", onUpdate);
    };
  }, [isLoggedIn, lockedSymbol]);

  const toggleSaveReport = useCallback((item: CompanyReportItem) => {
    setSavedReportsMap((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = item;
      }
      try {
        localStorage.setItem(SAVED_REPORTS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const savedCount = Object.keys(savedReportsMap).length;

  const isReportExclusive = (item: CompanyReportItem) => {
    const s = (item.source || "").toLowerCase();
    const t = (item.title || "").toLowerCase();
    return (
      s.includes("dữ liệu") ||
      s.includes("admin") ||
      s.includes("dldtt") ||
      t.includes("độc quyền") ||
      t.includes("chuyên sâu ai")
    );
  };

  const [search, setSearch] = useState(lockedSymbol ? "" : initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(lockedSymbol ? "" : initialQuery);
  const [selectedSource, setSelectedSource] = useState<string>("all");
  const [selectedRec, setSelectedRec] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [availableSources, setAvailableSources] = useState<string[]>([]);
  const [availableRecs, setAvailableRecs] = useState<string[]>([]);

  const pageSize = 20;
  const hasActiveFilters = Boolean(
    search.trim() ||
      selectedSource !== "all" ||
      selectedRec !== "all" ||
      daysFilter !== "all" ||
      hasTargetOnly ||
      sortBy !== "newest" ||
      watchlistOnly ||
      savedOnly
  );

  // Reset bộ lọc sạch khi đổi sang mã cổ phiếu mới
  useEffect(() => {
    if (lockedSymbol) {
      setSearch("");
      setDebouncedSearch("");
      setSelectedSource("all");
      setSelectedRec("all");
      setDaysFilter("all");
      setHasTargetOnly(false);
      setSortBy("newest");
      setWatchlistOnly(false);
      setSavedOnly(false);
      setPage(1);
      setConsensus(null);
      setMatchedSymbol(null);
      setMatchedPriceVnd(null);
      setAvailableSources([]);
    }
  }, [lockedSymbol]);

  // Đồng bộ lại khi điều hướng từ ngoài vào ?ticker=... mới
  useEffect(() => {
    if (!lockedSymbol && initialTicker) {
      const upper = initialTicker.trim().toUpperCase();
      setSearch(upper);
      setDebouncedSearch(upper);
      setPage(1);
    }
  }, [initialTicker, lockedSymbol]);

  // Debounce từ khóa tìm kiếm (tránh double-fetch khi mount)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 320);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (savedOnly) {
      setLoading(false);
      setFetchError(null);
      return;
    }
    if (watchlistOnly && !lockedSymbol && watchlistTickers.length === 0) {
      if (watchlistLoaded) {
        setReports([]);
        setTotalItems(0);
        setTotalPages(1);
        setConsensus(null);
        setMatchedSymbol(null);
        setMatchedPriceVnd(null);
        setLoading(false);
      }
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);

    const params = new URLSearchParams({
      type: "company",
      page: String(page),
      limit: String(pageSize),
    });

    if (lockedSymbol) {
      params.set("symbol", lockedSymbol);
      if (debouncedSearch) params.set("search", debouncedSearch);
    } else {
      if (watchlistOnly && watchlistTickers.length > 0) {
        params.set("symbols", watchlistTickers.join(","));
      }
      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }
    }

    if (selectedSource !== "all") params.set("source", selectedSource);
    if (selectedRec !== "all") params.set("recommendation", selectedRec);
    if (daysFilter !== "all") params.set("days", daysFilter);
    if (hasTargetOnly) params.set("hasTarget", "1");
    if (sortBy === "upside") params.set("sort", "upside");

    fetch(`/api/analyst-reports?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!data?.success) {
          throw new Error(data?.error || "Dữ liệu báo cáo doanh nghiệp không hợp lệ");
        }
        setReports(data.reports || []);
        setTotalPages(data.totalPages || 1);
        setTotalItems(data.total || 0);
        setConsensus(data.consensus ?? null);
        setMatchedSymbol(data.matchedSymbol || null);
        setMatchedPriceVnd(typeof data.matchedPriceVnd === "number" ? data.matchedPriceVnd : null);
        if (lockedSymbol && onTotalLoaded) {
          const baseTotal = typeof data.unfilteredTotal === "number" ? data.unfilteredTotal : data.total || 0;
          onTotalLoaded(baseTotal);
        }
        if (Array.isArray(data.availableSources)) {
          if (lockedSymbol || data.availableSources.length > 0) {
            setAvailableSources(data.availableSources);
          }
        }
        if (Array.isArray(data.availableRecommendations) && data.availableRecommendations.length > 0) {
          setAvailableRecs(data.availableRecommendations);
        }
      })
      .catch((e) => {
        if (e?.name !== "AbortError") {
          console.error("Lỗi tải báo cáo doanh nghiệp:", e);
          setFetchError("Không thể tải kho báo cáo doanh nghiệp. Vui lòng kiểm tra kết nối và thử lại.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [
    page,
    selectedSource,
    selectedRec,
    debouncedSearch,
    lockedSymbol,
    daysFilter,
    hasTargetOnly,
    sortBy,
    watchlistOnly,
    watchlistTickers,
    watchlistLoaded,
    savedOnly,
    retryTick,
    onTotalLoaded,
  ]);

  const displayedReports = useMemo(() => {
    if (!savedOnly) return reports;
    let list = Object.values(savedReportsMap);
    if (lockedSymbol) {
      list = list.filter((r) => (r.symbol || "").toUpperCase() === lockedSymbol);
    }
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter((r) =>
        `${r.symbol} ${r.title} ${r.source} ${r.description || ""}`.toLowerCase().includes(q)
      );
    }
    if (selectedSource !== "all") {
      list = list.filter((r) => (r.source || "").toLowerCase() === selectedSource.toLowerCase());
    }
    if (hasTargetOnly) {
      list = list.filter((r) => r.targetPrice != null && r.targetPrice > 0);
    }
    return list.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [savedOnly, savedReportsMap, reports, lockedSymbol, debouncedSearch, selectedSource, hasTargetOnly]);

  const effectiveTotalItems = savedOnly ? displayedReports.length : totalItems;
  const effectiveTotalPages = savedOnly ? 1 : totalPages;

  const resetFilters = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedSource("all");
    setSelectedRec("all");
    setDaysFilter("all");
    setHasTargetOnly(false);
    setSortBy("newest");
    setWatchlistOnly(false);
    setSavedOnly(false);
    setPage(1);
    if (!lockedSymbol && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("ticker")) {
        url.searchParams.delete("ticker");
        window.history.replaceState(null, "", url.pathname + url.search);
      }
    }
  }, [lockedSymbol]);

  const effectiveConsensusPriceVnd = currentPriceVnd ?? matchedPriceVnd;
  const activeConsensusTicker = lockedSymbol || matchedSymbol;

  const consensusRecTotal = consensus
    ? consensus.buyCount + consensus.positiveCount + consensus.holdCount + consensus.sellCount
    : 0;
  const consensusAvgUpside = consensus ? calcUpsidePct(consensus.avgTargetPrice, effectiveConsensusPriceVnd) : null;
  const consensusDominantClass =
    consensus?.dominantLabel === "MUA"
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : consensus?.dominantLabel === "KHẢ QUAN"
        ? "bg-teal-500/15 text-teal-400 border-teal-500/30"
        : consensus?.dominantLabel === "BÁN"
          ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
          : "bg-amber-500/15 text-amber-400 border-amber-500/30";

  // Vị trí chấm Thị giá hiện tại trên dải [Min — Max] của CTCK
  const rangeBarData = (() => {
    if (
      !consensus ||
      !consensus.minTargetPrice ||
      !consensus.maxTargetPrice ||
      consensus.targetPriceCount < 1
    ) {
      return null;
    }
    const minVal = Math.min(
      consensus.minTargetPrice,
      effectiveConsensusPriceVnd && effectiveConsensusPriceVnd > 0
        ? effectiveConsensusPriceVnd
        : consensus.minTargetPrice
    );
    const maxVal = Math.max(
      consensus.maxTargetPrice,
      effectiveConsensusPriceVnd && effectiveConsensusPriceVnd > 0
        ? effectiveConsensusPriceVnd
        : consensus.maxTargetPrice
    );
    const span = Math.max(1, maxVal - minVal);
    const pct = (v: number) => Math.max(2, Math.min(98, ((v - minVal) / span) * 100));
    return {
      minPct: pct(consensus.minTargetPrice),
      maxPct: pct(consensus.maxTargetPrice),
      avgPct: consensus.avgTargetPrice ? pct(consensus.avgTargetPrice) : null,
      currPct: effectiveConsensusPriceVnd && effectiveConsensusPriceVnd > 0 ? pct(effectiveConsensusPriceVnd) : null,
    };
  })();

  return (
    <div id="company-reports-top" className="flex flex-col gap-5 scroll-mt-20">
      {/* Khối Đồng Thuận Khuyến Nghị & Giá Mục Tiêu CTCK (hiển thị khi xem /stock/[symbol] HOẶC khi tìm 1 mã cụ thể trên /bao-cao) */}
      {activeConsensusTicker && !savedOnly && consensus && (consensusRecTotal > 0 || consensus.targetPriceCount > 0) && (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.04] via-card to-card p-4 shadow-2xs">
          {/* Cột 1: Đồng thuận Khuyến nghị */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border/60 bg-background/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="size-4 text-emerald-400" />
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Đồng Thuận Khuyến Nghị CTCK {!lockedSymbol && activeConsensusTicker ? `· ${activeConsensusTicker}` : ""}
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Tổng hợp {consensus.totalCoveringSources} CTCK gần nhất ({consensus.windowDays <= 180 ? "6 tháng" : "12 tháng"}
                    {consensus.latestReportDate ? ` · mới nhất ${consensus.latestReportDate}` : ""})
                  </p>
                </div>
              </div>
              {consensus.dominantLabel && (
                <span className={cn("rounded-lg border px-2.5 py-1 text-xs font-extrabold", consensusDominantClass)}>
                  {consensus.dominantLabel}
                </span>
              )}
            </div>

            {consensusRecTotal > 0 ? (
              <div className="space-y-2.5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {consensus.buyCount > 0 && (
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${(consensus.buyCount / consensusRecTotal) * 100}%` }}
                      title={`Mua: ${consensus.buyCount} CTCK`}
                    />
                  )}
                  {consensus.positiveCount > 0 && (
                    <div
                      className="bg-teal-400 transition-all"
                      style={{ width: `${(consensus.positiveCount / consensusRecTotal) * 100}%` }}
                      title={`Khả quan / Tích lũy: ${consensus.positiveCount} CTCK`}
                    />
                  )}
                  {consensus.holdCount > 0 && (
                    <div
                      className="bg-amber-400 transition-all"
                      style={{ width: `${(consensus.holdCount / consensusRecTotal) * 100}%` }}
                      title={`Trung lập / Nắm giữ: ${consensus.holdCount} CTCK`}
                    />
                  )}
                  {consensus.sellCount > 0 && (
                    <div
                      className="bg-rose-500 transition-all"
                      style={{ width: `${(consensus.sellCount / consensusRecTotal) * 100}%` }}
                      title={`Bán / Giảm tỷ trọng: ${consensus.sellCount} CTCK`}
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5 border border-emerald-500/20">
                    <span className="text-emerald-400 font-medium">Mua</span>
                    <span className="font-mono font-bold text-foreground">{consensus.buyCount}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-teal-500/10 px-2.5 py-1.5 border border-teal-500/20">
                    <span className="text-teal-400 font-medium">Khả quan</span>
                    <span className="font-mono font-bold text-foreground">{consensus.positiveCount}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-amber-500/10 px-2.5 py-1.5 border border-amber-500/20">
                    <span className="text-amber-400 font-medium">Nắm giữ</span>
                    <span className="font-mono font-bold text-foreground">{consensus.holdCount}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-rose-500/10 px-2.5 py-1.5 border border-rose-500/20">
                    <span className="text-rose-400 font-medium">Bán</span>
                    <span className="font-mono font-bold text-foreground">{consensus.sellCount}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Các báo cáo gần đây chưa gắn nhãn khuyến nghị cụ thể.</p>
            )}
          </div>

          {/* Cột 2: Giá mục tiêu Đồng thuận & Dải định giá */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border/60 bg-background/60 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="size-4 text-sky-400" />
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Giá Mục Tiêu Đồng Thuận
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    {consensus.targetPriceCount > 0
                      ? `Từ ${consensus.targetPriceCount} CTCK công bố giá mục tiêu`
                      : "Chưa có CTCK công bố giá mục tiêu gần đây"}
                  </p>
                </div>
              </div>
              {consensus.avgTargetPrice != null && (
                <div className="text-right">
                  <div className="font-mono text-base font-extrabold text-emerald-400">
                    {consensus.avgTargetPrice.toLocaleString("vi-VN")} đ
                  </div>
                  {consensusAvgUpside != null && (
                    <div
                      className={cn(
                        "inline-flex items-center gap-1 font-mono text-[11px] font-bold",
                        consensusAvgUpside >= 0 ? "text-emerald-400" : "text-rose-400"
                      )}
                    >
                      {consensusAvgUpside >= 0 ? (
                        <TrendingUp className="size-3" />
                      ) : (
                        <TrendingDown className="size-3" />
                      )}
                      <span>
                        {consensusAvgUpside > 0 ? "+" : ""}
                        {consensusAvgUpside.toFixed(1)}% so với thị giá
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {consensus.targetPriceCount > 0 && rangeBarData ? (
              <div className="space-y-2">
                <div className="relative h-6 flex items-center">
                  <div className="h-1.5 w-full rounded-full bg-muted" />
                  <div
                    className="absolute h-2 rounded-full bg-gradient-to-r from-sky-500/60 via-emerald-500/80 to-emerald-400"
                    style={{
                      left: `${rangeBarData.minPct}%`,
                      width: `${Math.max(4, rangeBarData.maxPct - rangeBarData.minPct)}%`,
                    }}
                  />
                  {rangeBarData.avgPct != null && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-3 rounded-full bg-emerald-400 ring-2 ring-background shadow"
                      style={{ left: `${rangeBarData.avgPct}%` }}
                      title={`Giá mục tiêu TB: ${consensus.avgTargetPrice?.toLocaleString("vi-VN")} đ`}
                    />
                  )}
                  {rangeBarData.currPct != null && effectiveConsensusPriceVnd && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-3.5 rounded-full bg-amber-400 ring-2 ring-background shadow-md"
                      style={{ left: `${rangeBarData.currPct}%` }}
                      title={`Thị giá hiện tại: ${Math.round(effectiveConsensusPriceVnd).toLocaleString("vi-VN")} đ`}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span>
                    Thấp nhất:{" "}
                    <b className="font-mono text-foreground">{consensus.minTargetPrice?.toLocaleString("vi-VN")} đ</b>
                  </span>
                  {consensus.medianTargetPrice != null && (
                    <span>
                      Trung vị:{" "}
                      <b className="font-mono text-foreground">{consensus.medianTargetPrice.toLocaleString("vi-VN")} đ</b>
                    </span>
                  )}
                  <span>
                    Cao nhất:{" "}
                    <b className="font-mono text-foreground">{consensus.maxTargetPrice?.toLocaleString("vi-VN")} đ</b>
                  </span>
                </div>

                {effectiveConsensusPriceVnd != null && effectiveConsensusPriceVnd > 0 && (
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <span className="size-2 rounded-full bg-amber-400" />
                      Thị giá: <b className="font-mono text-foreground">{Math.round(effectiveConsensusPriceVnd).toLocaleString("vi-VN")} đ</b>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="size-2 rounded-full bg-emerald-400" />
                      Mục tiêu TB
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Các CTCK gần đây chủ yếu ra báo cáo cập nhật KQKD/nhận định ngành, chưa cập nhật mức giá mục tiêu mới.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Bộ điều khiển & Tìm kiếm */}
      <div className="rounded-2xl border border-border bg-card/60 p-4 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder={
                lockedSymbol
                  ? `Tìm trong báo cáo của ${lockedSymbol} theo tiêu đề hoặc luận điểm...`
                  : "Tìm theo Mã CK (HPG, FPT, MWG, VCB...) hoặc tiêu đề báo cáo..."
              }
              className="h-10 w-full rounded-xl border border-border bg-card pl-10 pr-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Lọc Khuyến Nghị (đã gom nhóm chuẩn hóa) */}
            <div className="relative min-w-[155px] flex-1 sm:flex-initial">
              <select
                value={selectedRec}
                onChange={(e) => {
                  setSelectedRec(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-border bg-card px-3 pr-8 text-xs font-medium text-foreground outline-none transition-colors cursor-pointer hover:border-border/80 focus:border-emerald-500"
              >
                <option value="all">Khuyến nghị: Tất cả</option>
                {availableRecs.map((rec) => (
                  <option key={rec} value={rec}>
                    {rec}
                  </option>
                ))}
              </select>
            </div>

            {/* Lọc Nguồn CTCK */}
            <div className="relative min-w-[140px] flex-1 sm:flex-initial">
              <select
                value={selectedSource}
                onChange={(e) => {
                  setSelectedSource(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-border bg-card px-3 pr-8 text-xs font-medium text-foreground outline-none transition-colors cursor-pointer hover:border-border/80 focus:border-emerald-500"
              >
                <option value="all">Nguồn CTCK: Tất cả</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            {/* Toggle Chế độ xem Bảng / Lưới */}
            <div className="flex items-center rounded-xl border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg transition-colors cursor-pointer",
                  viewMode === "table"
                    ? "bg-emerald-500/15 text-emerald-400 font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title="Xem dạng Bảng"
              >
                <LayoutList className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg transition-colors cursor-pointer",
                  viewMode === "grid"
                    ? "bg-emerald-500/15 text-emerald-400 font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title="Xem dạng Lưới thẻ"
              >
                <LayoutGrid className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Thanh bộ lọc nâng cao: Watchlist của tôi, Thời gian, Chỉ có giá MT, Sắp xếp Upside & Đã lưu */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
          {!lockedSymbol && (
            <button
              type="button"
              onClick={() => {
                setSavedOnly(false);
                setWatchlistOnly((w) => !w);
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                watchlistOnly
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-300 shadow-xs"
                  : "border-border bg-card text-muted-foreground hover:text-foreground hover:border-border/80"
              )}
              title="Chỉ hiển thị báo cáo của các cổ phiếu trong Danh mục theo dõi của bạn"
            >
              <Star className={cn("size-3.5", watchlistOnly ? "fill-amber-400 text-amber-400" : "text-amber-400/70")} />
              <span>Watchlist của tôi</span>
              <span className="rounded-full bg-muted px-1.5 py-0.2 font-mono text-[10px] text-foreground">
                {watchlistTickers.length}
              </span>
            </button>
          )}

          {/* Lọc khoảng thời gian */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1">
            <Clock className="size-3.5 text-muted-foreground" />
            <select
              value={daysFilter}
              onChange={(e) => {
                setDaysFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent text-xs font-medium text-foreground outline-none cursor-pointer pr-1"
            >
              <option value="all" className="bg-card">Mọi thời gian</option>
              <option value="7" className="bg-card">7 ngày qua</option>
              <option value="30" className="bg-card">30 ngày qua</option>
              <option value="90" className="bg-card">90 ngày qua</option>
              <option value="365" className="bg-card">1 năm qua</option>
            </select>
          </div>

          {/* Toggle Chỉ bài có giá mục tiêu */}
          <button
            type="button"
            onClick={() => {
              setHasTargetOnly((v) => !v);
              setPage(1);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
              hasTargetOnly
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            <Target className="size-3.5" />
            <span>Có giá mục tiêu</span>
          </button>

          {/* Sắp xếp Mới nhất / Upside cao nhất */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1">
            <ArrowUpDown className="size-3.5 text-muted-foreground" />
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as "newest" | "upside");
                setPage(1);
              }}
              className="bg-transparent text-xs font-medium text-foreground outline-none cursor-pointer pr-1"
            >
              <option value="newest" className="bg-card">Mới nhất</option>
              <option value="upside" className="bg-card">Upside cao nhất</option>
            </select>
          </div>

          {/* Toggle Báo cáo đã lưu */}
          <button
            type="button"
            onClick={() => {
              setWatchlistOnly(false);
              setSavedOnly((s) => !s);
              setPage(1);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
              savedOnly
                ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            <Bookmark className={cn("size-3.5", savedOnly && "fill-sky-400 text-sky-400")} />
            <span>Đã lưu</span>
            {savedCount > 0 && (
              <span className="rounded-full bg-muted px-1.5 py-0.2 font-mono text-[10px] text-foreground">
                {savedCount}
              </span>
            )}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
            >
              <RotateCcw className="size-3" /> Đặt lại
            </button>
          )}
        </div>
      </div>

      {/* Thông tin số lượng kết quả */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {savedOnly ? (
            <>
              Đang xem <strong className="font-semibold text-foreground">{effectiveTotalItems}</strong> báo cáo đã lưu
            </>
          ) : (
            <>
              Tìm thấy <strong className="font-semibold text-foreground">{effectiveTotalItems.toLocaleString("vi-VN")}</strong> báo cáo phân tích doanh nghiệp
              {watchlistOnly && <span className="text-amber-400 font-semibold"> (trong Watchlist)</span>}
            </>
          )}
        </span>
        <span>
          Trang <strong className="text-foreground">{page}</strong> / {effectiveTotalPages}
        </span>
      </div>

      {/* Loading / Error / Empty / Table / Grid */}
      {loading ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card/40 p-8 text-center">
          <div className="size-7 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
          <p className="text-sm text-muted-foreground">Đang tải kho báo cáo doanh nghiệp...</p>
        </div>
      ) : fetchError ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <AlertCircle className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Tải báo cáo doanh nghiệp thất bại</h3>
            <p className="mt-1 text-xs text-muted-foreground">{fetchError}</p>
          </div>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-300 transition-all hover:bg-rose-500/25 cursor-pointer"
          >
            <RotateCcw className="size-3.5" /> Thử lại
          </button>
        </div>
      ) : displayedReports.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/30 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
            <FileText className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {savedOnly
                ? "Bạn chưa lưu báo cáo nào"
                : watchlistOnly && watchlistTickers.length === 0
                  ? "Danh mục theo dõi (Watchlist) của bạn đang trống"
                  : hasActiveFilters
                    ? "Không tìm thấy báo cáo nào phù hợp bộ lọc"
                    : lockedSymbol
                      ? `Chưa có báo cáo phân tích CTCK cho ${lockedSymbol}`
                      : "Không tìm thấy báo cáo nào phù hợp"}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {savedOnly
                ? "Bấm biểu tượng dấu trang (Bookmark) ở bất kỳ báo cáo nào để lưu lại đọc sau."
                : watchlistOnly && watchlistTickers.length === 0
                  ? "Hãy thêm cổ phiếu vào trang Danh mục theo dõi để lọc nhanh báo cáo CTCK."
                  : hasActiveFilters
                    ? "Vui lòng thử thay đổi từ khóa tìm kiếm, khoảng thời gian hoặc nguồn CTCK khác."
                    : lockedSymbol
                      ? "Hiện các công ty chứng khoán chưa có báo cáo cập nhật mới cho mã cổ phiếu này."
                      : "Vui lòng thử thay đổi từ khóa tìm kiếm hoặc chọn nguồn CTCK khác."}
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-all hover:bg-muted cursor-pointer"
            >
              <RotateCcw className="size-3.5" /> Đặt lại bộ lọc
            </button>
          )}
        </div>
      ) : viewMode === "table" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/80 bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  {!lockedSymbol && <th className="py-3.5 pl-4 pr-3">Mã CP</th>}
                  <th className={cn("py-3.5 px-3 min-w-[280px]", lockedSymbol && "pl-4")}>Tiêu đề báo cáo</th>
                  <th className="py-3.5 px-3">CTCK</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Ngày</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">Khuyến nghị</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Giá mục tiêu / Upside</th>
                  <th className="py-3.5 pr-4 pl-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-foreground">
                {displayedReports.map((item) => {
                  const recUpper = (item.recommendation || "").trim().toUpperCase();
                  const recClass = recUpper
                    ? REC_COLORS[recUpper] ||
                      (recUpper.startsWith("MUA ")
                        ? REC_COLORS.MUA
                        : "bg-muted text-muted-foreground border-border")
                    : "";
                  const rowCurrentPrice = item.currentPriceVnd ?? currentPriceVnd;
                  const upsidePct = item.upsidePct ?? calcUpsidePct(item.targetPrice, rowCurrentPrice);
                  const isNew = isRecentReportDate(item.date);
                  const isSaved = Boolean(savedReportsMap[item.id]);
                  const hasValidUrl = isSafeExternalReportUrl(item.downloadUrl);
                  const isDirectPdf = isDirectPdfReportUrl(item.downloadUrl);

                  return (
                    <tr key={item.id} className="group transition-colors hover:bg-muted/30">
                      {!lockedSymbol && (
                        <td className="py-3 pl-4 pr-3 font-semibold">
                          <Link
                            href={`/stock/${item.symbol.toUpperCase()}`}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-bold text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 hover:border-emerald-500/40 transition-colors"
                          >
                            {item.symbol}
                          </Link>
                        </td>
                      )}

                      <td className={cn("py-3 px-3", lockedSymbol && "pl-4")}>
                        <div className="flex items-start gap-1.5">
                          <div className="min-w-0 flex-1">
                            {isReportExclusive(item) && !isVip ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setVipModalConfig({
                                    title: `Mở Khóa Báo Cáo Phân Tích Độc Quyền (VIP)`,
                                    subtitle: `Báo cáo phân tích định giá độc quyền của Admin dành riêng cho Hội viên VIP. Nâng cấp ngay để mở khóa toàn bộ tài liệu.`,
                                  });
                                  setVipModalOpen(true);
                                }}
                                className="text-left font-medium text-foreground hover:text-amber-400 transition-colors line-clamp-2 leading-relaxed cursor-pointer"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Crown className="size-3 text-amber-400 shrink-0 inline" />
                                  <span>{maskVipTitleScore(item.title)}</span>
                                </span>
                              </button>
                            ) : hasValidUrl ? (
                              <a
                                href={item.downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-foreground hover:text-emerald-400 transition-colors line-clamp-2 leading-relaxed"
                              >
                                {isNew && (
                                  <span className="mr-1.5 inline-block rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.2 text-[9px] font-black uppercase text-emerald-300 align-middle">
                                    Mới
                                  </span>
                                )}
                                {item.title}
                              </a>
                            ) : (
                              <span className="font-medium text-foreground line-clamp-2 leading-relaxed">
                                {isNew && (
                                  <span className="mr-1.5 inline-block rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.2 text-[9px] font-black uppercase text-emerald-300 align-middle">
                                    Mới
                                  </span>
                                )}
                                {item.title}
                              </span>
                            )}
                            {item.description && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground font-normal">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {isReportExclusive(item) && <Crown className="size-2.5 text-amber-400" />}
                          <span>{item.source}</span>
                          {isReportExclusive(item) && !isVip && (
                            <span className="rounded bg-amber-500/20 px-1 text-[9px] font-black text-amber-400 border border-amber-500/30">
                              VIP
                            </span>
                          )}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-mono text-muted-foreground text-[11px]">
                        {item.displayDate || item.date}
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {isReportExclusive(item) && !isVip ? (
                          <span className="inline-block rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                            🔒 Khóa VIP
                          </span>
                        ) : item.recommendation ? (
                          <span
                            className={cn(
                              "inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                              recClass
                            )}
                          >
                            {item.recommendation}
                          </span>
                        ) : (
                          <span className="text-muted-foreground/60">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap font-mono font-medium">
                        {isReportExclusive(item) && !isVip ? (
                          <span className="text-amber-400 font-bold text-xs">🔒 Khóa VIP</span>
                        ) : item.targetPrice ? (
                          <div className="flex flex-col items-end leading-tight">
                            <span className="text-emerald-400 font-bold">
                              {item.targetPrice.toLocaleString("vi-VN")} đ
                            </span>
                            {upsidePct != null && (
                              <span
                                className={cn(
                                  "text-[10px] font-semibold mt-0.5",
                                  upsidePct >= 0 ? "text-emerald-400/90" : "text-rose-400"
                                )}
                                title={
                                  rowCurrentPrice
                                    ? `Thị giá hiện tại: ${Math.round(rowCurrentPrice).toLocaleString("vi-VN")} đ`
                                    : undefined
                                }
                              >
                                {upsidePct > 0 ? "+" : ""}
                                {upsidePct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground/60">—</span>
                        )}
                      </td>

                      <td className="py-3 pr-4 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleSaveReport(item)}
                            className={cn(
                              "inline-flex size-7 items-center justify-center rounded-lg border transition-colors cursor-pointer",
                              isSaved
                                ? "border-sky-500/40 bg-sky-500/15 text-sky-400"
                                : "border-border bg-card text-muted-foreground hover:text-foreground hover:border-border/80"
                            )}
                            title={isSaved ? "Bỏ lưu báo cáo" : "Lưu báo cáo để đọc sau"}
                          >
                            <Bookmark className={cn("size-3.5", isSaved && "fill-sky-400")} />
                          </button>

                          {isReportExclusive(item) && !isVip ? (
                            <button
                              type="button"
                              onClick={() => {
                                setVipModalConfig({
                                  title: `Mở Khóa Báo Cáo Phân Tích Độc Quyền (VIP)`,
                                  subtitle: `Báo cáo phân tích định giá độc quyền của Admin dành riêng cho Hội viên VIP. Nâng cấp ngay để mở khóa toàn bộ tài liệu.`,
                                });
                                setVipModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-gradient-to-r from-amber-500/15 to-amber-600/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:brightness-110 cursor-pointer shadow-xs"
                            >
                              <Crown className="size-3 text-amber-300" />
                              <span>Mở khóa VIP</span>
                            </button>
                          ) : hasValidUrl ? (
                            <>
                              {isDirectPdf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewReport({
                                      title: item.title,
                                      url: item.downloadUrl,
                                      source: item.source,
                                      date: item.displayDate || item.date,
                                      symbol: item.symbol,
                                    })
                                  }
                                  className="inline-flex size-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-all hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/30 cursor-pointer"
                                  title="Xem nhanh PDF tại chỗ"
                                >
                                  <Eye className="size-3.5" />
                                </button>
                              )}
                              <a
                                href={item.downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground transition-all hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/30"
                                title={isDirectPdf ? "Tải / Mở PDF trong tab mới" : "Mở bài phân tích trên trang nguồn CTCK"}
                              >
                                {isDirectPdf ? <Download className="size-3" /> : <ExternalLink className="size-3" />}
                                <span>{isDirectPdf ? "PDF" : "Đọc bài"}</span>
                              </a>
                            </>
                          ) : (
                            <span
                              className="rounded border border-border/50 px-1.5 py-0.5 text-[10px] text-muted-foreground/60"
                              title="Nguồn CTCK chưa cung cấp file PDF công khai"
                            >
                              Chưa có PDF
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedReports.map((item) => {
            const recUpper = (item.recommendation || "").trim().toUpperCase();
            const recClass = recUpper
              ? REC_COLORS[recUpper] ||
                (recUpper.startsWith("MUA ")
                  ? REC_COLORS.MUA
                  : "bg-muted text-muted-foreground border-border")
              : "";
            const rowCurrentPrice = item.currentPriceVnd ?? currentPriceVnd;
            const upsidePct = item.upsidePct ?? calcUpsidePct(item.targetPrice, rowCurrentPrice);
            const isNew = isRecentReportDate(item.date);
            const isSaved = Boolean(savedReportsMap[item.id]);
            const hasValidUrl = isSafeExternalReportUrl(item.downloadUrl);
            const isDirectPdf = isDirectPdfReportUrl(item.downloadUrl);

            return (
              <div
                key={item.id}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-4 transition-all hover:border-emerald-500/30 hover:shadow-lg hover:shadow-emerald-500/5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {lockedSymbol ? (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground inline-flex items-center gap-1">
                          {isReportExclusive(item) && <Crown className="size-2.5 text-amber-400" />}
                          <span>{item.source}</span>
                        </span>
                      ) : (
                        <Link
                          href={`/stock/${item.symbol.toUpperCase()}`}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-bold text-emerald-400 border border-emerald-500/20"
                        >
                          {item.symbol}
                        </Link>
                      )}
                      {isNew && (
                        <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.2 text-[9px] font-black uppercase text-emerald-300">
                          Mới
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.displayDate || item.date}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSaveReport(item)}
                        className={cn(
                          "rounded p-1 transition-colors cursor-pointer",
                          isSaved ? "text-sky-400" : "text-muted-foreground hover:text-foreground"
                        )}
                        title={isSaved ? "Bỏ lưu báo cáo" : "Lưu báo cáo"}
                      >
                        <Bookmark className={cn("size-3.5", isSaved && "fill-sky-400")} />
                      </button>
                    </div>
                  </div>

                  <h4 className="mt-2 text-sm font-semibold text-foreground line-clamp-2 leading-snug group-hover:text-emerald-400 transition-colors">
                    {isReportExclusive(item) && !isVip ? (
                      <span className="flex items-center gap-1.5 text-amber-300">
                        <Crown className="size-3.5 text-amber-400 shrink-0 inline" />
                        <span>{maskVipTitleScore(item.title)}</span>
                      </span>
                    ) : (
                      item.title
                    )}
                  </h4>

                  {item.description && (
                    <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-border/60 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {!lockedSymbol && (
                      <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground flex items-center gap-1">
                        {isReportExclusive(item) && <Crown className="size-2.5 text-amber-400" />}
                        <span>{item.source}</span>
                        {isReportExclusive(item) && !isVip && (
                          <span className="rounded bg-amber-500/20 px-1 text-[9px] font-black text-amber-400">
                            VIP
                          </span>
                        )}
                      </span>
                    )}

                    {isReportExclusive(item) && !isVip ? (
                      <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                        🔒 Khóa VIP
                      </span>
                    ) : item.recommendation ? (
                      <span className={cn("rounded-md border px-2 py-0.5 text-[11px] font-semibold", recClass)}>
                        {item.recommendation}
                      </span>
                    ) : null}

                    {isReportExclusive(item) && !isVip ? (
                      <span className="font-mono font-bold text-amber-400 text-xs">🔒 Khóa VIP</span>
                    ) : item.targetPrice ? (
                      <span className="inline-flex items-baseline gap-1.5 font-mono font-bold text-emerald-400 text-xs">
                        <span>{item.targetPrice.toLocaleString("vi-VN")} đ</span>
                        {upsidePct != null && (
                          <span
                            className={cn(
                              "text-[10px] font-semibold",
                              upsidePct >= 0 ? "text-emerald-400/90" : "text-rose-400"
                            )}
                          >
                            ({upsidePct > 0 ? "+" : ""}
                            {upsidePct.toFixed(1)}%)
                          </span>
                        )}
                      </span>
                    ) : null}
                  </div>

                  {isReportExclusive(item) && !isVip ? (
                    <button
                      type="button"
                      onClick={() => {
                        setVipModalConfig({
                          title: `Mở Khóa Báo Cáo Phân Tích Độc Quyền (VIP)`,
                          subtitle: `Báo cáo phân tích định giá độc quyền của Admin dành riêng cho Hội viên VIP. Nâng cấp ngay để mở khóa toàn bộ tài liệu.`,
                        });
                        setVipModalOpen(true);
                      }}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 py-2 text-xs font-black text-black transition-all hover:brightness-110 shadow-xs cursor-pointer"
                    >
                      <Crown className="size-3.5" /> Mở Khóa Đọc Báo Cáo (VIP)
                    </button>
                  ) : hasValidUrl ? (
                    isDirectPdf ? (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewReport({
                              title: item.title,
                              url: item.downloadUrl,
                              source: item.source,
                              date: item.displayDate || item.date,
                              symbol: item.symbol,
                            })
                          }
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card py-2 text-xs font-semibold text-muted-foreground transition-all hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/30 cursor-pointer"
                        >
                          <Eye className="size-3.5" /> Xem nhanh
                        </button>
                        <a
                          href={item.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-400 transition-all hover:bg-emerald-500/20"
                        >
                          <Download className="size-3.5" /> Tải PDF
                        </a>
                      </div>
                    ) : (
                      <a
                        href={item.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-400 transition-all hover:bg-emerald-500/20"
                      >
                        <ExternalLink className="size-3.5" /> Đọc bài phân tích gốc
                      </a>
                    )
                  ) : (
                    <div className="mt-3 rounded-xl border border-border/50 bg-muted/20 py-1.5 text-center text-[11px] text-muted-foreground/70">
                      Chưa có file PDF công khai
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Phân trang có số trang + tự cuộn lên đầu */}
      {!savedOnly && (
        <ReportPagination
          page={page}
          totalPages={effectiveTotalPages}
          onPageChange={setPage}
          scrollTargetId="company-reports-top"
        />
      )}

      <ReportPdfPreviewModal report={previewReport} onClose={() => setPreviewReport(null)} />

      <VipUpgradeModal
        open={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        title={vipModalConfig.title || "Mở Khóa Báo Cáo Phân Tích Độc Quyền (VIP)"}
        subtitle={
          vipModalConfig.subtitle ||
          "Báo cáo phân tích định giá độc quyền của Admin dành riêng cho Hội viên VIP. Nâng cấp ngay để mở khóa toàn bộ tài liệu."
        }
      />
    </div>
  );
}
