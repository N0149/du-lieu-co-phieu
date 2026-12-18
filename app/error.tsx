'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, RotateCcw, Home } from 'lucide-react'

export default function AppError({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string }
  reset: () => void
  retry?: () => void
}) {
  useEffect(() => {
    console.error('[AppErrorBoundary]', error)
  }, [error])

  const handleRetry = () => {
    if (typeof retry === 'function') {
      retry()
    } else {
      reset()
    }
  }

  return (
    <div className="flex min-h-[75vh] flex-col items-center justify-center bg-[#0b0d11] px-4 py-16 text-[#F0F3F6]">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/25 bg-[#14171f] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
          <AlertTriangle className="size-7" />
        </div>

        <p className="font-mono text-xs font-bold uppercase tracking-widest text-rose-400">
          Sự cố tải dữ liệu
        </p>
        <h1 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
          Đã có lỗi tạm thời xảy ra
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#9EACB9]">
          Hệ thống gặp gián đoạn khi nạp dữ liệu cho trang này. Bạn có thể bấm thử lại ngay hoặc quay về trang chủ.
        </p>

        {error.digest && (
          <p className="mt-3 font-mono text-[11px] text-[#64748b]">
            Mã sự cố: {error.digest}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
          >
            <RotateCcw className="size-4" />
            Thử tải lại
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F0F3F6] transition-colors hover:bg-white/10"
          >
            <Home className="size-4" />
            Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  )
}
