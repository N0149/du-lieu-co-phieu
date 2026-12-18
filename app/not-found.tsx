import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import {
  SearchX,
  Home,
  Filter,
  TrendingUp,
  Anchor,
  Sparkles,
} from 'lucide-react'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11] text-[#F0F3F6]">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#14171f] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <SearchX className="size-7" />
          </div>

          <p className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
            Lỗi 404 · Không tìm thấy trang
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#F0F3F6] sm:text-3xl">
            Trang hoặc mã cổ phiếu không tồn tại
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#9EACB9]">
            Đường dẫn bạn truy cập có thể đã thay đổi, mã chứng khoán đã hủy niêm yết hoặc chưa có trong hệ thống. Bạn có thể dùng thanh tìm kiếm phía trên (<kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px]">Ctrl+K</kbd>) hoặc chọn nhanh mục bên dưới.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <Home className="size-4" />
              Về trang chủ
            </Link>
            <Link
              href="/bo-loc"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F0F3F6] transition-colors hover:bg-white/10"
            >
              <Filter className="size-4 text-emerald-400" />
              Bộ lọc 1.530+ mã
            </Link>
            <Link
              href="/thi-truong"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F0F3F6] transition-colors hover:bg-white/10"
            >
              <TrendingUp className="size-4 text-sky-400" />
              Thị trường
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 border-t border-white/8 pt-5 text-xs text-[#9EACB9]">
            <Link href="/cang-bien" className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors">
              <Anchor className="size-3.5" />
              Cảng biển
            </Link>
            <Link href="/nghien-cuu-ai" className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors">
              <Sparkles className="size-3.5" />
              Nghiên cứu AI
            </Link>
            <Link href="/bao-cao" className="hover:text-emerald-400 transition-colors">
              Báo cáo phân tích
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
