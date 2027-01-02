'use client'

import { useEffect, useState } from 'react'
import { X, ExternalLink, Download, FileText, RefreshCw } from 'lucide-react'

export interface PreviewReportTarget {
  title: string
  url: string
  source?: string
  date?: string
  symbol?: string
}

export function isSafeExternalReportUrl(url?: string | null): boolean {
  const s = (url || '').trim()
  if (!s) return false
  if (s.toLowerCase() === 'locked' || /\/locked(\b|$)/i.test(s)) return false
  return /^https?:\/\//i.test(s)
}

export function isDirectPdfReportUrl(url?: string | null): boolean {
  const s = (url || '').trim()
  if (!isSafeExternalReportUrl(s)) return false
  return /\.pdf(\?|#|$)/i.test(s) && !/vietcap\.com\.vn\/trung-tam-phan-tich\//i.test(s)
}

export function ReportPdfPreviewModal({
  report,
  onClose,
}: {
  report: PreviewReportTarget | null
  onClose: () => void
}) {
  const [viewerMode, setViewerMode] = useState<'gview' | 'direct'>('gview')

  useEffect(() => {
    setViewerMode('gview')
  }, [report?.url])

  useEffect(() => {
    if (!report) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [report, onClose])

  if (!report || !isSafeExternalReportUrl(report.url)) return null

  // Chỉ dùng Google Docs Viewer cho link file PDF trực tiếp; các trang bài viết HTML (VD: vietcap.com.vn/trung-tam-phan-tich/...) mở trực tiếp
  const isDirectPdfUrl = isDirectPdfReportUrl(report.url)
  const iframeSrc =
    viewerMode === 'gview' && isDirectPdfUrl
      ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(report.url)}`
      : report.url

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-5 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#12161f] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0e1117] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <FileText className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {report.symbol && (
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.2 font-mono text-[10px] font-bold text-emerald-400">
                    {report.symbol}
                  </span>
                )}
                {report.source && (
                  <span className="text-[10.5px] font-semibold text-[#9EACB9]">{report.source}</span>
                )}
                {report.date && (
                  <span className="font-mono text-[10.5px] text-[#64748b]">· {report.date}</span>
                )}
              </div>
              <h3 className="truncate text-xs sm:text-sm font-bold text-white" title={report.title}>
                {report.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewerMode((m) => (m === 'gview' ? 'direct' : 'gview'))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-[#cbd5e1] hover:border-white/25 hover:text-white cursor-pointer"
              title="Đổi trình xem nếu PDF chưa hiển thị"
            >
              <RefreshCw className="size-3" />
              <span className="hidden sm:inline">
                {viewerMode === 'gview' ? 'Xem trực tiếp' : 'Google Viewer'}
              </span>
            </button>

            <a
              href={report.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Download className="size-3" />
              <span>Tải / Mở tab mới</span>
              <ExternalLink className="size-3" />
            </a>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#9EACB9] hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Đóng xem nhanh"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Preview Frame */}
        <div className="relative flex-1 bg-[#0a0d14]">
          <iframe
            key={iframeSrc}
            src={iframeSrc}
            title={report.title}
            className="size-full border-0 bg-white"
          />
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between border-t border-white/8 bg-[#0e1117] px-4 py-1.5 text-[10.5px] text-[#8b949e]">
          <span>Nếu nguồn CTCK chặn nhúng khung xem trước, hãy bấm &quot;Xem trực tiếp&quot; hoặc &quot;Tải / Mở tab mới&quot;.</span>
          <span>Nhấn ESC để đóng</span>
        </div>
      </div>
    </div>
  )
}
