'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ReportPaginationProps {
  page: number
  totalPages: number
  onPageChange: (nextPage: number) => void
  scrollTargetId?: string
}

export function isRecentReportDate(dateStr: string | null | undefined, withinDays = 2): boolean {
  if (!dateStr) return false
  const trimmed = String(dateStr).trim()
  let ms = 0
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    ms = Date.parse(trimmed.slice(0, 10) + 'T12:00:00+07:00')
  } else {
    const vn = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
    if (vn) {
      ms = Date.parse(`${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}T12:00:00+07:00`)
    }
  }
  if (!ms || Number.isNaN(ms)) return false
  const diffDays = (Date.now() - ms) / (24 * 60 * 60 * 1000)
  return diffDays >= -1 && diffDays <= withinDays
}

export function ReportPagination({
  page,
  totalPages,
  onPageChange,
  scrollTargetId,
}: ReportPaginationProps) {
  if (totalPages <= 1) return null

  const goTo = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next))
    if (clamped === page) return
    onPageChange(clamped)
    if (typeof window !== 'undefined') {
      const el = scrollTargetId ? document.getElementById(scrollTargetId) : null
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
  }

  const visiblePages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2
  )

  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 pt-2">
      <button
        type="button"
        onClick={() => goTo(page - 1)}
        disabled={page <= 1}
        className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-card text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        aria-label="Trang trước"
      >
        <ChevronLeft className="size-4" />
      </button>

      {visiblePages.map((p, idx) => {
        const prev = visiblePages[idx - 1]
        const showEllipsis = prev != null && p - prev > 1
        return (
          <div key={p} className="flex items-center gap-1">
            {showEllipsis && <span className="px-1 text-xs text-muted-foreground">…</span>}
            <button
              type="button"
              onClick={() => goTo(p)}
              className={cn(
                'inline-flex min-w-9 h-9 px-2 items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer font-mono',
                page === p
                  ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-400 shadow-sm'
                  : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {p}
            </button>
          </div>
        )
      })}

      <button
        type="button"
        onClick={() => goTo(page + 1)}
        disabled={page >= totalPages}
        className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-card text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        aria-label="Trang sau"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  )
}
