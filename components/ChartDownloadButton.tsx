'use client'

import React, { useState } from 'react'
import { Download, Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { exportChartContainerToPng } from '@/lib/export-chart-image'

export interface ChartDownloadButtonProps {
  targetRef?: React.RefObject<HTMLElement | null>
  targetSelector?: string
  title: string
  subtitle?: string
  fileName?: string
  className?: string
  showLabel?: boolean
  size?: 'xs' | 'sm'
}

export function ChartDownloadButton({
  targetRef,
  targetSelector,
  title,
  subtitle,
  fileName,
  className,
  showLabel = true,
  size = 'xs',
}: ChartDownloadButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle')

  const handleDownload = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (status === 'loading') return

    const el =
      targetRef?.current ||
      (targetSelector ? (document.querySelector(targetSelector) as HTMLElement | null) : null)

    if (!el) return

    setStatus('loading')
    try {
      const ok = await exportChartContainerToPng(el, {
        title,
        subtitle,
        fileName,
      })
      if (ok) {
        setStatus('done')
        window.setTimeout(() => setStatus('idle'), 1800)
      } else {
        setStatus('idle')
      }
    } catch (err) {
      console.error('[ChartDownloadButton] Export failed:', err)
      setStatus('idle')
    }
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={status === 'loading'}
      className={cn(
        'inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer shrink-0',
        size === 'xs'
          ? 'text-[11px] px-2 py-0.5 rounded-md border border-border/50 bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground'
          : 'text-xs px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/15 text-[#9EACB9] hover:text-[#F0F3F6]',
        status === 'done' && 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
        className
      )}
      title="Tải ảnh biểu đồ (PNG kèm watermark dulieudautu.com)"
      aria-label="Tải ảnh biểu đồ kèm watermark"
    >
      {status === 'loading' ? (
        <Loader2 className="size-3 animate-spin text-emerald-400" />
      ) : status === 'done' ? (
        <Check className="size-3 text-emerald-400" />
      ) : (
        <Download className="size-3 text-emerald-400" />
      )}
      {showLabel && (
        <span className="hidden sm:inline">
          {status === 'done' ? 'Đã tải' : 'Tải ảnh'}
        </span>
      )}
    </button>
  )
}
