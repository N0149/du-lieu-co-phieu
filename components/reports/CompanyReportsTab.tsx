"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  LayoutGrid,
  RotateCcw,
  Crown,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/use-auth";
import { VipUpgradeModal } from "@/components/auth/VipUpgradeModal";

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
  pageCount: number;
  description: string;
  downloadUrl: string;
  thumbnailUrl: string;
}

const REC_COLORS: Record<string, string> = {
  MUA: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "MUA MẠNH": "bg-emerald-600/20 text-emerald-300 border-emerald-500/40 font-bold",
  OUTPERFORM: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  BUY: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "CHỜ MUA": "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "KHẢ QUAN": "bg-teal-500/15 text-teal-400 border-teal-500/30",
  "TĂNG TỶ TRỌNG": "bg-sky-500/15 text-sky-400 border-sky-500/30",
  "TÍCH LŨY": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "TÍCH LUỸ": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "TÍCH CỰC": "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
  "NẮM GIỮ": "bg-amber-500/15 text-amber-400 border-amber-500/30",
  GIỮ: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  "TRUNG LẬP": "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  NEUTRAL: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  "PHÙ HỢP THỊ TRƯỜNG": "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  "THEO DÕI": "bg-slate-500/15 text-slate-300 border-slate-500/30",
  BÁN: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  "GIẢM TỶ TRỌNG": "bg-rose-500/15 text-rose-400 border-rose-500/30",
  "KÉM KHẢ QUAN": "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

export function CompanyReportsTab({
  initialTicker = "",
  symbol = "",
}: {
  initialTicker?: string;
  symbol?: string;
}) {
  // Nếu `symbol` được truyền (từ trang /stock/[symbol]), cố định lọc đúng mã đó.
  // Nếu chỉ có `initialTicker` (từ /bao-cao?ticker=HPG), chỉ điền sẵn vào ô tìm kiếm để user xóa/đổi mã tự do!
  const lockedSymbol = symbol.trim().toUpperCase();
  const initialQuery = lockedSymbol || initialTicker.trim().toUpperCase();

  const { isVip } = useAuth();
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [vipModalConfig, setVipModalConfig] = useState<{ title?: string; subtitle?: string }>({});
  const [reports, setReports] = useState<CompanyReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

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
    } else if (debouncedSearch) {
      // Nếu người dùng gõ chính xác mã CP 3 chữ cái (vd HPG, FPT), lọc thẳng theo symbol cho chuẩn tuyệt đối
      if (/^[A-Za-z0-9]{3}$/.test(debouncedSearch)) {
        params.set("symbol", debouncedSearch.toUpperCase());
      } else {
        params.set("search", debouncedSearch);
      }
    }

    if (selectedSource !== "all") params.set("source", selectedSource);
    if (selectedRec !== "all") params.set("recommendation", selectedRec);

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
        if (Array.isArray(data.availableSources) && data.availableSources.length > 0) {
          setAvailableSources(data.availableSources);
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
  }, [page, selectedSource, selectedRec, debouncedSearch, lockedSymbol, retryTick]);

  const resetFilters = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedSource("all");
    setSelectedRec("all");
    setPage(1);
    if (!lockedSymbol && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("ticker")) {
        url.searchParams.delete("ticker");
        window.history.replaceState(null, "", url.pathname + url.search);
      }
    }
  }, [lockedSymbol]);

  return (
    <div className="flex flex-col gap-5">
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

        {/* Thanh trạng thái bộ lọc */}
        {(search || selectedSource !== "all" || selectedRec !== "all") && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
            <span>Đang lọc:</span>
            {search && (
              <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground">
                Từ khóa: &quot;{search}&quot;
              </span>
            )}
            {selectedRec !== "all" && (
              <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground">
                Khuyến nghị: {selectedRec}
              </span>
            )}
            {selectedSource !== "all" && (
              <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground">
                Nguồn: {selectedSource}
              </span>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
            >
              <RotateCcw className="size-3" /> Đặt lại
            </button>
          </div>
        )}
      </div>

      {/* Thông tin số lượng kết quả */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Tìm thấy <strong className="font-semibold text-foreground">{totalItems.toLocaleString("vi-VN")}</strong> báo cáo phân tích doanh nghiệp
        </span>
        <span>
          Trang <strong className="text-foreground">{page}</strong> / {totalPages}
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
      ) : reports.length === 0 ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/30 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
            <FileText className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Không tìm thấy báo cáo nào phù hợp</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Vui lòng thử thay đổi từ khóa tìm kiếm hoặc chọn nguồn CTCK khác.
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-all hover:bg-muted cursor-pointer"
          >
            <RotateCcw className="size-3.5" /> Xem tất cả báo cáo
          </button>
        </div>
      ) : viewMode === "table" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/80 bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3.5 pl-4 pr-3">Mã CP</th>
                  <th className="py-3.5 px-3 min-w-[320px]">Tiêu đề báo cáo</th>
                  <th className="py-3.5 px-3">CTCK</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Ngày</th>
                  <th className="py-3.5 px-3 text-center whitespace-nowrap">Khuyến nghị</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Giá mục tiêu</th>
                  <th className="py-3.5 pr-4 pl-3 text-right">Tải về</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-foreground">
                {reports.map((item) => {
                  const recUpper = (item.recommendation || "").trim().toUpperCase();
                  const recClass = recUpper
                    ? REC_COLORS[recUpper] ||
                      (recUpper.startsWith("MUA ")
                        ? REC_COLORS.MUA
                        : "bg-muted text-muted-foreground border-border")
                    : "";

                  return (
                    <tr key={item.id} className="group transition-colors hover:bg-muted/30">
                      <td className="py-3 pl-4 pr-3 font-semibold">
                        <Link
                          href={`/stock/${item.symbol.toUpperCase()}`}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-bold text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 hover:border-emerald-500/40 transition-colors"
                        >
                          {item.symbol}
                        </Link>
                      </td>

                      <td className="py-3 px-3">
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
                              <span>{item.title.replace(/(?:điểm\s*)?[-–:]\s*(\d{2,3}(?:\.\d+)?)/gi, "· 🔒 ??? Điểm")}</span>
                            </span>
                          </button>
                        ) : item.downloadUrl ? (
                          <a
                            href={item.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-foreground hover:text-emerald-400 transition-colors line-clamp-2 leading-relaxed"
                          >
                            {item.title}
                          </a>
                        ) : (
                          <span className="font-medium text-foreground line-clamp-2 leading-relaxed">
                            {item.title}
                          </span>
                        )}
                        {item.description && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground font-normal">
                            {item.description}
                          </p>
                        )}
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
                          <span className="text-emerald-400 font-bold">
                            {item.targetPrice.toLocaleString("vi-VN")} đ
                          </span>
                        ) : (
                          <span className="text-muted-foreground/60">—</span>
                        )}
                      </td>

                      <td className="py-3 pr-4 pl-3 text-right whitespace-nowrap">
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
                        ) : item.downloadUrl ? (
                          <a
                            href={item.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-all hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/30"
                          >
                            <Download className="size-3" />
                            <span>PDF</span>
                          </a>
                        ) : (
                          <span className="text-muted-foreground/40 text-[11px]">—</span>
                        )}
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
          {reports.map((item) => {
            const recUpper = (item.recommendation || "").trim().toUpperCase();
            const recClass = recUpper
              ? REC_COLORS[recUpper] ||
                (recUpper.startsWith("MUA ")
                  ? REC_COLORS.MUA
                  : "bg-muted text-muted-foreground border-border")
              : "";

            return (
              <div
                key={item.id}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-4 transition-all hover:border-emerald-500/30 hover:shadow-lg hover:shadow-emerald-500/5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/stock/${item.symbol.toUpperCase()}`}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-bold text-emerald-400 border border-emerald-500/20"
                    >
                      {item.symbol}
                    </Link>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.displayDate || item.date}
                    </span>
                  </div>

                  <h4 className="mt-2 text-sm font-semibold text-foreground line-clamp-2 leading-snug group-hover:text-emerald-400 transition-colors">
                    {isReportExclusive(item) && !isVip ? (
                      <span className="flex items-center gap-1.5 text-amber-300">
                        <Crown className="size-3.5 text-amber-400 shrink-0 inline" />
                        <span>{item.title.replace(/(?:điểm\s*)?[-–:]\s*(\d{2,3}(?:\.\d+)?)/gi, "· 🔒 ??? Điểm")}</span>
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
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground flex items-center gap-1">
                      {isReportExclusive(item) && <Crown className="size-2.5 text-amber-400" />}
                      <span>{item.source}</span>
                      {isReportExclusive(item) && !isVip && (
                        <span className="rounded bg-amber-500/20 px-1 text-[9px] font-black text-amber-400">
                          VIP
                        </span>
                      )}
                    </span>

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
                      <span className="font-mono font-bold text-emerald-400 text-xs">
                        {item.targetPrice.toLocaleString("vi-VN")} đ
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
                  ) : item.downloadUrl ? (
                    <a
                      href={item.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-card py-2 text-xs font-semibold text-muted-foreground transition-all hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/30"
                    >
                      <Download className="size-3.5" /> Tải Báo Cáo PDF
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Phân trang */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-all hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronLeft className="size-4" />
          </button>

          <span className="px-3 text-xs font-medium text-muted-foreground">
            Trang <strong className="text-foreground">{page}</strong> / {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-all hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}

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
