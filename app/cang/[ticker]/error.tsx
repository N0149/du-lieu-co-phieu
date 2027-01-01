'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, RotateCcw, Anchor } from 'lucide-react'

export default function StockPortError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[StockPortErrorBoundary]', error)
  }, [error])

  const handleRetry = () => {
    const msg = `${error?.name || ''} ${error?.message || ''}`.toLowerCase()
    if (
      msg.includes('chunkloaderror') ||
      msg.includes('loading chunk') ||
      msg.includes('failed to fetch dynamically imported module')
    ) {
      window.location.reload()
      return
    }
    reset()
  }

  return (
    <div className="flex min-h-[75vh] flex-col items-center justify-center bg-[#0f1218] px-4 py-16 text-[#F0F3F6]">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/25 bg-[#161a22] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
          <AlertTriangle className="size-7" />
        </div>
        <p className="font-mono text-xs font-bold uppercase tracking-widest text-rose-400">
          Sự cố dữ liệu cảng biển
        </p>
        <h1 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
          Không thể tải chi tiết cảng lúc này
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Hệ thống vừa gặp gián đoạn khi nạp dữ liệu vận hành cảng. Bạn có thể bấm thử lại hoặc quay về trang tổng quan Cảng Biển.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-[11px] text-slate-500">
            Mã sự cố: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-teal-400 px-4 py-2.5 text-xs font-black text-slate-950 transition-colors hover:bg-teal-300"
          >
            <RotateCcw className="size-4" />
            Thử tải lại
          </button>
          <Link
            href="/cang-bien"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F0F3F6] transition-colors hover:bg-white/10"
          >
            <Anchor className="size-4 text-teal-400" />
            Về tổng quan Cảng Biển
          </Link>
        </div>
      </div>
    </div>
  )
}
