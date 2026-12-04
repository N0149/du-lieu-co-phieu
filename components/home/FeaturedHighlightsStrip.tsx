'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Bot,
  Anchor,
  Filter,
  Sparkles,
  ArrowUpRight,
  X,
  Compass,
  Zap,
  Fish,
  Gavel,
  Package,
  Headphones,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'dldt_hide_home_highlights_v1'

const SECTOR_PILLS = [
  { label: 'Cảng biển', href: '/cang-bien', icon: Anchor },
  { label: 'Điện NSMO', href: '/nganh-dien', icon: Zap },
  { label: 'Thủy sản', href: '/thuy-san', icon: Fish },
  { label: 'Đấu thầu ĐTC', href: '/dau-thau', icon: Gavel },
  { label: 'Hải quan', href: '/xuat-nhap-khau', icon: Package },
]

export function FeaturedHighlightsStrip() {
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === '1') {
        setDismissed(true)
      }
    } catch {}
  }, [])

  const handleDismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {}
  }

  const handleRestore = () => {
    setDismissed(false)
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {}
  }

  if (dismissed) {
    return (
      <div className="border-b border-[#1f242d] bg-[#0e1219] px-3 py-1.5 sm:px-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#9aa0a6]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <Compass className="size-3.5" />
              Khám phá nhanh:
            </span>
            <Link
              href="/ket-noi-mcp"
              prefetch={false}
              className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              Kết nối AI (MCP)
            </Link>
            <Link
              href="/cang-bien"
              prefetch={false}
              className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
            >
              Cảng biển & Ngành thực địa
            </Link>
            <Link
              href="/bo-loc"
              prefetch={false}
              className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors"
            >
              Bộ lọc 1.530+ mã
            </Link>
            <Link
              href="/nghien-cuu-ai"
              prefetch={false}
              className="rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-300 hover:bg-violet-500/20 transition-colors"
            >
              Nghiên cứu AI & Audio
            </Link>
          </div>
          <button
            type="button"
            onClick={handleRestore}
            className="text-[11px] font-medium text-[#8b949e] hover:text-[#f0f3f6] transition-colors cursor-pointer"
          >
            Mở rộng giới thiệu
          </button>
        </div>
      </div>
    )
  }

  return (
    <section
      aria-label="Tính năng nổi bật của Dữ Liệu Đầu Tư"
      className="border-b border-[#1f242d] bg-gradient-to-b from-[#121722] via-[#0f131b] to-[#0b0d11] px-3 py-3.5 sm:px-4 lg:px-6"
    >
      {/* Top Intro Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            <Compass className="size-3" />
            Dành cho người mới
          </span>
          <p className="text-xs sm:text-[13px] font-medium text-[#cbd5e1]">
            <strong className="font-bold text-[#f0f3f6]">Dữ Liệu Đầu Tư</strong> — Bóc tách 1.530+ mã cổ phiếu, dữ liệu thực địa theo ngành & kết nối trực tiếp vào AI
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-[#8b949e] hover:bg-white/[0.08] hover:text-[#f0f3f6] transition-colors cursor-pointer"
          title="Thu gọn dải giới thiệu"
          aria-label="Thu gọn dải giới thiệu"
        >
          <span className="hidden sm:inline">Thu gọn</span>
          <X className="size-3.5" />
        </button>
      </div>

      {/* 4 Core Differentiator Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. MCP AI */}
        <Link
          href="/ket-noi-mcp"
          prefetch={false}
          className="group relative flex flex-col justify-between rounded-xl border border-emerald-500/25 bg-[#141923]/90 p-3.5 transition-all hover:border-emerald-400/50 hover:bg-[#171e2b]"
        >
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                  <Bot className="size-4" />
                </span>
                <span className="text-[13px] font-bold text-[#f0f3f6] group-hover:text-emerald-300 transition-colors">
                  Kết nối AI (MCP)
                </span>
              </div>
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                Đột phá
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#9aa0a6]">
              Đưa 16 năm BCTC, thuyết minh CAPEX, BCTN & Hải quan vào thẳng{' '}
              <span className="text-[#e2e8f0] font-medium">ChatGPT, Claude, Gemini</span> để hỏi đáp không bịa số.
            </p>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-emerald-400">
            <span>Xem hướng dẫn kết nối 1 phút</span>
            <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </Link>

        {/* 2. Alternative Data */}
        <div className="group flex flex-col justify-between rounded-xl border border-sky-500/25 bg-[#141923]/90 p-3.5 transition-all hover:border-sky-400/50 hover:bg-[#171e2b]">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <Link
                href="/cang-bien"
                prefetch={false}
                className="flex items-center gap-2 text-[13px] font-bold text-[#f0f3f6] hover:text-sky-300 transition-colors"
              >
                <span className="flex size-7 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/15 text-sky-400">
                  <Anchor className="size-4" />
                </span>
                <span>Dữ liệu Thực địa Ngành</span>
              </Link>
              <span className="rounded-md border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                Độc quyền
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#9aa0a6]">
              Theo dõi sản lượng thực tế trước khi ra BCTC: tàu cập cảng, thủy văn hồ điện, xuất khẩu & đấu thầu.
            </p>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {SECTOR_PILLS.map((pill) => {
              const Icon = pill.icon
              return (
                <Link
                  key={pill.href}
                  href={pill.href}
                  prefetch={false}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-[#cbd5e1]',
                    'hover:border-sky-400/40 hover:bg-sky-500/15 hover:text-sky-300 transition-colors'
                  )}
                >
                  <Icon className="size-2.5 text-sky-400" />
                  <span>{pill.label}</span>
                </Link>
              )
            })}
          </div>
        </div>

        {/* 3. Smart Screener & Real P/E */}
        <Link
          href="/bo-loc"
          prefetch={false}
          className="group relative flex flex-col justify-between rounded-xl border border-amber-500/25 bg-[#141923]/90 p-3.5 transition-all hover:border-amber-400/50 hover:bg-[#171e2b]"
        >
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400">
                  <Filter className="size-4" />
                </span>
                <span className="text-[13px] font-bold text-[#f0f3f6] group-hover:text-amber-300 transition-colors">
                  Bộ lọc 1.530+ mã & P/E thực
                </span>
              </div>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                3 sàn
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#9aa0a6]">
              Sàng lọc chuyên sâu theo P/E thực tế (đã trừ Quỹ KTPL), ROE, cổ tức tiền mặt, dòng tiền CFO & điểm AI.
            </p>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-amber-400">
            <span>Mở bộ lọc & Tra cứu doanh nghiệp</span>
            <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </Link>

        {/* 4. AI Research & Audio */}
        <div className="group flex flex-col justify-between rounded-xl border border-violet-500/25 bg-[#141923]/90 p-3.5 transition-all hover:border-violet-400/50 hover:bg-[#171e2b]">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <Link
                href="/nghien-cuu-ai"
                prefetch={false}
                className="flex items-center gap-2 text-[13px] font-bold text-[#f0f3f6] hover:text-violet-300 transition-colors"
              >
                <span className="flex size-7 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-500/15 text-violet-400">
                  <Sparkles className="size-4" />
                </span>
                <span>Nghiên cứu AI & Audio</span>
              </Link>
              <span className="rounded-md border border-violet-500/30 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                RNAV
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#9aa0a6]">
              Chấm điểm định giá lãi kép 5 trụ cột, bóc tách tài sản ngầm RNAV & nghe tóm tắt 94+ báo cáo phân tích.
            </p>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <Link
              href="/nghien-cuu-ai"
              prefetch={false}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-400 hover:text-violet-300 transition-colors"
            >
              <span>Xem điểm AI 360</span>
              <ArrowUpRight className="size-3" />
            </Link>
            <Link
              href="/bao-cao"
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-violet-300 hover:bg-violet-500/20 transition-colors"
            >
              <Headphones className="size-3" />
              <span>Kho 94+ Báo cáo</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
