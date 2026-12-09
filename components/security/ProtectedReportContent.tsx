"use client"

import { useEffect, useRef, useState, useCallback, type ReactNode } from "react"
import Link from "next/link"
import { ShieldAlert, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"

interface ProtectedReportContentProps {
  children: ReactNode
  className?: string
  /** Nhãn tài liệu hiển thị trên thông báo chống sao chép/in */
  documentLabel?: string
}

/**
 * Bao bọc nội dung tài liệu bóc tách (BCTC, BCTN, ĐHĐCĐ, Nghiên cứu AI):
 * - Chống bôi đen, sao chép (Ctrl+C, chuột phải, kéo thả), lưu trang (Ctrl+S), in/lưu PDF (Ctrl+P).
 * - Kết hợp CSS @media print ẩn toàn bộ nội dung khi in từ menu trình duyệt.
 * - Chỉ kích hoạt chặn phím tắt khi vùng tài liệu thực sự đang hiển thị (không ảnh hưởng các tab khác hoặc ô nhập tìm kiếm).
 */
export function ProtectedReportContent({
  children,
  className,
  documentLabel = "tài liệu bóc tách",
}: ProtectedReportContentProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const triggerNotice = useCallback(
    (msg?: string) => {
      setNotice(
        msg ||
          `Nội dung ${documentLabel} chỉ hỗ trợ đọc trực tiếp trên website. Để phân tích cùng AI, vui lòng sử dụng kết nối MCP.`
      )
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
      toastTimerRef.current = setTimeout(() => setNotice(null), 4200)
    },
    [documentLabel]
  )

  useEffect(() => {
    const isElementVisible = () => {
      const el = containerRef.current
      if (!el) return false
      return el.offsetParent !== null
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isElementVisible()) return

      const key = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return

      // Luôn chặn In (Ctrl/Cmd+P), Lưu trang (Ctrl/Cmd+S), Xem mã nguồn nhanh (Ctrl/Cmd+U)
      if (key === "p") {
        e.preventDefault()
        e.stopPropagation()
        triggerNotice(
          `Tính năng in / xuất PDF đã bị tắt để bảo vệ bản quyền ${documentLabel}. Hãy đọc trực tiếp hoặc phân tích qua MCP.`
        )
        return
      }
      if (key === "s" || key === "u") {
        e.preventDefault()
        e.stopPropagation()
        triggerNotice()
        return
      }

      // Cho phép Copy/Cut/Select All bình thường nếu con trỏ đang nằm trong ô input/textarea tìm kiếm
      const active = document.activeElement as HTMLElement | null
      const isEditable =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.isContentEditable)
      if (isEditable) return

      if (key === "c" || key === "x" || key === "a") {
        e.preventDefault()
        e.stopPropagation()
        triggerNotice()
      }
    }

    const handleBeforePrint = () => {
      if (!isElementVisible()) return
      triggerNotice(
        `Không hỗ trợ in hoặc lưu PDF ${documentLabel}. Vui lòng đọc trên web hoặc dùng MCP.`
      )
    }

    window.addEventListener("keydown", handleKeyDown, { capture: true })
    window.addEventListener("beforeprint", handleBeforePrint)
    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true })
      window.removeEventListener("beforeprint", handleBeforePrint)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [documentLabel, triggerNotice])

  return (
    <>
      <div
        ref={containerRef}
        onCopy={(e) => {
          e.preventDefault()
          triggerNotice()
        }}
        onCut={(e) => {
          e.preventDefault()
          triggerNotice()
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          triggerNotice()
        }}
        onDragStart={(e) => e.preventDefault()}
        style={{
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
        }}
        className={cn("protected-report-content select-none", className)}
      >
        {children}
      </div>

      {/* Thông báo thay thế khi người dùng cố tình in qua menu trình duyệt */}
      <div className="protected-print-notice hidden">
        Tài liệu độc quyền của dulieudautu.com — chỉ hỗ trợ đọc trực tiếp trên website hoặc phân tích qua kết nối MCP (/ket-noi-mcp). Không hỗ trợ sao chép, in ấn hoặc lưu PDF.
      </div>

      {/* Toast cảnh báo nhẹ khi cố gắng sao chép / chuột phải / in */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[1000001] max-w-sm rounded-2xl border border-amber-500/40 bg-[#141822]/95 px-4 py-3 text-xs text-slate-200 shadow-2xl backdrop-blur-md animate-in fade-in-0 slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="size-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="leading-relaxed">{notice}</p>
              <Link
                href="/ket-noi-mcp"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/25 transition-colors"
              >
                <Sparkles className="size-3" />
                <span>Mở hướng dẫn kết nối MCP (AI)</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
