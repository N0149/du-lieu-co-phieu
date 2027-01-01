'use client'

import Link from 'next/link'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export default function HangHoaError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-[#0f1218] px-4 text-[#F0F3F6]">
      <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-[#151922] p-6 text-center space-y-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
          <AlertTriangle className="size-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-white">Không thể tải bảng giá Hàng hóa</h2>
          <p className="text-xs text-[#9EACB9]">
            Đã xảy ra sự cố tạm thời khi đọc dữ liệu hàng hóa. Vui lòng thử tải lại trang.
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400 cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            <span>Thử lại</span>
          </button>
          <Link
            href="/thi-truong"
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
          >
            Về Thị trường
          </Link>
        </div>
      </div>
    </div>
  )
}
