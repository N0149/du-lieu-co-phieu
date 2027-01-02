"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  FileSpreadsheet,
  ArrowUpRight,
  Calendar,
  FileText,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { sanitizeHtml } from "@/lib/sanitize-html";
import type { BctcNoteItem } from "@/lib/bctc-service";
import { ProtectedReportContent } from "@/components/security/ProtectedReportContent";

interface FinancialNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticker: string;
  rowName: string;
  periodLabel?: string;
  reportPeriodLabel?: string;
  cellValueFormatted?: string;
  noteHopNhat?: BctcNoteItem | null;
  noteCongTyMe?: BctcNoteItem | null;
  initialReportType?: "HopNhat" | "CongTyMe";
  hasHopNhat?: boolean;
  hasCongTyMe?: boolean;
  onNavigateToFullReport?: (reportType: "HopNhat" | "CongTyMe", sectionNumber?: number) => void;
}

export function FinancialNoteModal({
  isOpen,
  onClose,
  ticker,
  rowName,
  periodLabel,
  reportPeriodLabel,
  cellValueFormatted,
  noteHopNhat,
  noteCongTyMe,
  initialReportType = "HopNhat",
  hasHopNhat = true,
  hasCongTyMe = false,
  onNavigateToFullReport,
}: FinancialNoteModalProps) {
  const [selectedType, setSelectedType] = useState<"HopNhat" | "CongTyMe">(initialReportType);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Đồng bộ loại báo cáo khởi tạo khi mở modal
  useEffect(() => {
    if (noteHopNhat && hasHopNhat) {
      setSelectedType("HopNhat");
    } else if (noteCongTyMe && hasCongTyMe) {
      setSelectedType("CongTyMe");
    } else if (hasHopNhat && !hasCongTyMe) {
      setSelectedType("HopNhat");
    } else if (hasCongTyMe && !hasHopNhat) {
      setSelectedType("CongTyMe");
    } else {
      setSelectedType(initialReportType);
    }
  }, [noteHopNhat, noteCongTyMe, hasHopNhat, hasCongTyMe, initialReportType, isOpen]);

  // Phím tắt ESC để đóng modal & khôi phục chính xác overflow trước đó của body
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const currentNote = selectedType === "HopNhat" ? noteHopNhat : noteCongTyMe;
  const otherNote = selectedType === "HopNhat" ? noteCongTyMe : noteHopNhat;

  return createPortal(
    <div
      className={cn(
        "portal-modal-overlay fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 backdrop-blur-xs animate-in fade-in-0 duration-200",
        isFullscreen ? "p-0" : "p-2 sm:p-4 md:p-6"
      )}
      style={{ zIndex: 999999 }}
    >
      {/* Click ngoài để đóng (khi không fullscreen) */}
      {!isFullscreen && <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />}

      {/* Hộp thoại Modal chính */}
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "portal-modal-content relative z-10 flex flex-col bg-card border border-border/90 shadow-2xl transition-all duration-200 animate-in zoom-in-95",
          isFullscreen
            ? "fixed inset-0 w-full h-full max-w-none max-h-none rounded-none border-0"
            : "w-[96vw] max-w-5xl xl:max-w-6xl 2xl:max-w-7xl max-h-[92vh] rounded-2xl overflow-hidden"
        )}
        style={{ zIndex: 1000000 }}
      >
        {/* ── HEADER ── */}
        <div className="flex flex-col gap-2.5 p-3 sm:px-4 sm:py-3 border-b border-border bg-muted/40 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 sm:size-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0 shadow-2xs">
                <FileSpreadsheet className="size-4 sm:size-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-primary/15 text-primary border border-primary/20">
                    {ticker} · BCTC Chi Tiết
                  </span>
                  {periodLabel && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded-md border border-border/60">
                      <Calendar className="size-3" />
                      Ô đang chọn: {periodLabel}
                    </span>
                  )}
                  {reportPeriodLabel && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                      Thuyết minh: {reportPeriodLabel}
                    </span>
                  )}
                  {cellValueFormatted && cellValueFormatted !== "—" && (
                    <span className="text-[11px] sm:text-[12px] font-mono font-bold text-sky-600 dark:text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-md border border-sky-500/20">
                      Giá trị: {cellValueFormatted}
                    </span>
                  )}
                </div>
                <h2 className="text-sm sm:text-base font-bold text-foreground mt-0.5 sm:mt-1 truncate">
                  {rowName}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="size-8 rounded-lg border border-border/80 bg-background/80 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                title={isFullscreen ? "Thu nhỏ (phóng to/thu nhỏ)" : "Toàn màn hình"}
              >
                {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="size-8 rounded-lg border border-border/80 bg-background/80 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                title="Đóng (Esc)"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Thanh công cụ chuyển đổi Hợp nhất / Công ty mẹ */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {(hasHopNhat || hasCongTyMe) && (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-background/80 border border-border shadow-2xs">
                {hasHopNhat && (
                  <button
                    type="button"
                    onClick={() => setSelectedType("HopNhat")}
                    className={cn(
                      "px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-md text-xs font-bold transition-all cursor-pointer",
                      selectedType === "HopNhat"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Thuyết minh Hợp nhất
                  </button>
                )}
                {hasCongTyMe && (
                  <button
                    type="button"
                    onClick={() => setSelectedType("CongTyMe")}
                    className={cn(
                      "px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-md text-xs font-bold transition-all cursor-pointer",
                      selectedType === "CongTyMe"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Thuyết minh Công ty mẹ
                  </button>
                )}
              </div>
            )}

            {currentNote && (
              <span className="text-[11px] sm:text-[11.5px] font-medium text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg flex items-center gap-1.5 max-w-full truncate">
                <FileText className="size-3.5 shrink-0" />
                <span className="truncate">{currentNote.rawTitle || currentNote.title}</span>
              </span>
            )}
          </div>
        </div>

        {/* ── NỘI DUNG THUYẾT MINH CHI TIẾT (SCROLLABLE) ── */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {currentNote ? (
            <ProtectedReportContent documentLabel="Thuyết minh BCTC" className="space-y-3">
              <div
                className="agm-markdown-content agm-compact-layout text-xs sm:text-sm leading-relaxed text-foreground/90"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(currentNote.contentHtml) }}
              />
            </ProtectedReportContent>
          ) : (
            <div className="py-12 px-4 rounded-xl border border-dashed border-border/80 text-center space-y-3 bg-muted/20">
              <FileSpreadsheet className="size-10 mx-auto text-muted-foreground/60" />
              <div className="text-sm font-semibold text-foreground">
                Chưa tìm thấy mục thuyết minh riêng cho chỉ tiêu này ở bản {selectedType === "HopNhat" ? "Hợp nhất" : "Công ty mẹ"}
              </div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Một số khoản mục có thể được gộp chung trong thuyết minh tổng hợp hoặc trình bày trong các mục liên quan khác. Bạn có thể mở toàn văn thuyết minh để tra cứu chi tiết.
              </p>
              {otherNote && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedType(selectedType === "HopNhat" ? "CongTyMe" : "HopNhat")}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Xem ở bản {selectedType === "HopNhat" ? "Công ty mẹ" : "Hợp nhất"} →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── FOOTER ── */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 p-2.5 sm:px-4 sm:py-2.5 border-t border-border bg-muted/30 shrink-0">
          <div className="text-[11px] sm:text-xs text-muted-foreground">
            Dữ liệu trích xuất từ Báo cáo tài chính chính thức có kiểm toán/soát xét
            {reportPeriodLabel ? ` (${reportPeriodLabel})` : ""}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToFullReport && (
              <button
                type="button"
                onClick={() => {
                  onNavigateToFullReport(selectedType, currentNote?.sectionNumber);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
              >
                <span>Xem trên Tab BCTC Chi Tiết</span>
                <ArrowUpRight className="size-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
