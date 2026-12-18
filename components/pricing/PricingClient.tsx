'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Crown,
  Check,
  X,
  Sparkles,
  ShieldCheck,
  Zap,
  MessageCircle,
  LogIn,
  ArrowRight,
  Bot,
} from 'lucide-react'
import { useAuth } from '@/lib/use-auth'
import {
  VIP_PLANS,
  BANK_PAYMENT_INFO,
  FREEMIUM_COMPARISON_MATRIX,
  type VipPlanId,
} from '@/lib/entitlements'
import { VipUpgradeModal } from '@/components/auth/VipUpgradeModal'
import { AuthModal } from '@/components/auth/AuthModal'
import { cn } from '@/lib/utils'

function renderCellValue(val: string | boolean, highlight = false) {
  if (val === true) {
    return (
      <span
        className={cn(
          'inline-flex size-6 items-center justify-center rounded-full',
          highlight ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-400'
        )}
      >
        <Check className="size-3.5" />
      </span>
    )
  }
  if (val === false) {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-white/5 text-[#64748b]">
        <X className="size-3.5" />
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-block rounded-md px-2 py-0.5 text-xs font-semibold',
        highlight
          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
          : 'bg-white/5 text-[#cbd5e1] border border-white/10'
      )}
    >
      {val}
    </span>
  )
}

export function PricingClient() {
  const { user, tier, isLoggedIn, isVip, isAdmin, vipUntilFormatted, daysLeft } = useAuth()
  const [selectedPlanId, setSelectedPlanId] = useState<VipPlanId>('6_months')
  const [vipModalOpen, setVipModalOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)

  const openPlan = (planId: VipPlanId) => {
    setSelectedPlanId(planId)
    setVipModalOpen(true)
  }

  const groupedCategories = Array.from(
    new Set(FREEMIUM_COMPARISON_MATRIX.map((row) => row.category))
  )

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:py-12">
      {/* Hero Header */}
      <div className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3.5 py-1 text-xs font-bold text-amber-300">
          <Crown className="size-3.5" />
          <span>MÔ HÌNH FREEMIUM MINH BẠCH · 3 PHÂN TẦNG</span>
        </div>

        <h1 className="mt-4 text-2xl font-black tracking-tight text-white sm:text-4xl">
          Nâng cấp <span className="text-amber-400">Hội viên VIP</span> — Dữ liệu cấp tổ chức cho nhà đầu tư cá nhân
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#9EACB9] sm:text-base">
          Sử dụng miễn phí toàn bộ dữ liệu thị trường, bộ lọc 1.560+ mã và BCTC 16 năm khi đăng nhập Google. Nâng cấp VIP để mở khóa dữ liệu thực địa độc quyền, Nghiên cứu AI RNAV và hạn mức MCP cao.
        </p>

        {/* Current User Status Pill */}
        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-white/10 bg-[#14171f] px-4 py-2.5 text-xs">
          <span className="text-[#94a3b8]">Trạng thái hiện tại:</span>
          {tier === 'vip' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-0.5 font-bold text-amber-300">
              <Crown className="size-3.5" />
              {isAdmin
                ? 'Quản trị viên (VIP vĩnh viễn)'
                : `Hội viên VIP${vipUntilFormatted ? ` · HSD ${vipUntilFormatted}` : ''}${daysLeft != null ? ` (còn ${daysLeft} ngày)` : ''}`}
            </span>
          ) : tier === 'member' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-0.5 font-bold text-emerald-300">
              <Sparkles className="size-3.5" />
              Thành viên Google ({user?.email})
            </span>
          ) : (
            <span className="inline-flex items-center gap-2">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-[#cbd5e1]">
                Khách truy cập
              </span>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1 font-bold text-emerald-400 hover:underline cursor-pointer"
              >
                <LogIn className="size-3.5" />
                Đăng nhập Google miễn phí
              </button>
            </span>
          )}
        </div>
      </div>

      {/* 3 VIP Plan Cards */}
      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
        {VIP_PLANS.map((plan) => (
          <div
            key={plan.id}
            className={cn(
              'relative flex flex-col justify-between rounded-2xl border p-6 transition-all',
              plan.popular
                ? 'border-amber-400/60 bg-gradient-to-b from-[#231d15] via-[#17161e] to-[#12141c] shadow-2xl shadow-amber-500/10'
                : 'border-white/10 bg-[#14171f] hover:border-amber-500/40'
            )}
          >
            {plan.badge && (
              <span
                className={cn(
                  'absolute -top-3 right-5 rounded-full px-3 py-1 text-[11px] font-black shadow-md',
                  plan.popular
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-black'
                    : 'bg-rose-500 text-white'
                )}
              >
                {plan.badge}
              </span>
            )}

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-white">Gói {plan.name}</h2>
                {plan.savings && (
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                    {plan.savings}
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-black text-amber-300">
                  {plan.priceFormatted}
                </span>
                <span className="text-xs text-[#94a3b8]">/ {plan.days} ngày</span>
              </div>
              <p className="mt-1 font-mono text-xs text-emerald-400">{plan.monthlyEquivalent}</p>
              <p className="mt-3 text-xs leading-relaxed text-[#9EACB9]">{plan.description}</p>
            </div>

            <button
              type="button"
              onClick={() => openPlan(plan.id)}
              className={cn(
                'mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-black transition-all cursor-pointer',
                plan.popular
                  ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-black shadow-lg shadow-amber-500/20 hover:brightness-110'
                  : 'border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              )}
            >
              <Crown className="size-4" />
              <span>{isVip ? `Gia hạn gói ${plan.name}` : `Chọn gói ${plan.name}`}</span>
              <ArrowRight className="size-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Trust Badges */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#121620] px-4 py-3 text-xs text-[#cbd5e1]">
          <Zap className="size-4 shrink-0 text-amber-400" />
          <span>Kích hoạt tự động 24/7 trong 10–30 giây sau khi chuyển khoản VietQR</span>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#121620] px-4 py-3 text-xs text-[#cbd5e1]">
          <ShieldCheck className="size-4 shrink-0 text-emerald-400" />
          <span>Gia hạn sớm tự động cộng dồn ngày, không mất thời hạn còn lại</span>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#121620] px-4 py-3 text-xs text-[#cbd5e1]">
          <Bot className="size-4 shrink-0 text-sky-400" />
          <span>
            Dùng đồng bộ trên cả Website lẫn{' '}
            <Link href="/ket-noi-mcp" className="font-semibold text-sky-300 hover:underline">
              MCP AI (Claude/ChatGPT/Gemini)
            </Link>
          </span>
        </div>
      </div>

      {/* Full 3-Tier Comparison Table */}
      <section className="mt-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-white sm:text-2xl">
              So sánh chi tiết quyền lợi 3 phân tầng
            </h2>
            <p className="mt-1 text-xs text-[#9EACB9] sm:text-sm">
              Mọi quyền lợi được áp dụng đồng nhất trên toàn bộ hệ thống website và API dữ liệu.
            </p>
          </div>
          {!isLoggedIn && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
            >
              <LogIn className="size-3.5" />
              <span>Tạo tài khoản Thành viên (0 đ)</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#14171f]">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-[#181d28]">
                <th className="px-5 py-4 font-bold text-white w-[46%]">Tính năng & Dữ liệu</th>
                <th className="px-4 py-4 text-center font-bold text-[#94a3b8] w-[18%]">
                  <div>Khách</div>
                  <div className="mt-0.5 font-mono text-[11px] font-normal">0 đ</div>
                </th>
                <th className="px-4 py-4 text-center font-bold text-emerald-300 w-[18%]">
                  <div>Thành viên</div>
                  <div className="mt-0.5 font-mono text-[11px] font-normal">0 đ · Google</div>
                </th>
                <th className="px-4 py-4 text-center font-black text-amber-300 bg-amber-500/10 w-[18%]">
                  <div className="inline-flex items-center gap-1">
                    <Crown className="size-3.5" />
                    <span>Hội viên VIP</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-semibold">Từ 74k/tháng</div>
                </th>
              </tr>
            </thead>
            <tbody>
              {groupedCategories.map((category) => {
                const rows = FREEMIUM_COMPARISON_MATRIX.filter((r) => r.category === category)
                return (
                  <FragmentGroup key={category} category={category} rows={rows} />
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Support Footer Banner */}
      <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#14171f] p-6 sm:flex-row">
        <div>
          <h3 className="text-base font-bold text-white">Cần hỗ trợ nâng cấp hoặc xuất hóa đơn nhóm?</h3>
          <p className="mt-1 text-xs text-[#9EACB9]">
            Nhắn trực tiếp Zalo đội ngũ kỹ thuật để được hỗ trợ kích hoạt, đồng bộ tài khoản hoặc tư vấn kết nối MCP AI.
          </p>
        </div>
        <a
          href={BANK_PAYMENT_INFO.zaloLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-5 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
        >
          <MessageCircle className="size-4" />
          <span>Zalo hỗ trợ: {BANK_PAYMENT_INFO.zaloContact}</span>
        </a>
      </div>

      <VipUpgradeModal
        open={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        initialPlanId={selectedPlanId}
      />
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Đăng nhập Thành viên miễn phí"
        subtitle="Mở khóa BCTC 16 năm, Thuyết minh, ĐHĐCĐ và đồng bộ Watchlist trên mọi thiết bị trong 3 giây."
      />
    </div>
  )
}

function FragmentGroup({
  category,
  rows,
}: {
  category: string
  rows: typeof FREEMIUM_COMPARISON_MATRIX
}) {
  return (
    <>
      <tr className="border-b border-white/8 bg-[#10131a]">
        <td colSpan={4} className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
          {category}
        </td>
      </tr>
      {rows.map((row) => (
        <tr
          key={row.feature}
          className="border-b border-white/6 transition-colors hover:bg-white/[0.02]"
        >
          <td className="px-5 py-3.5 text-[#e2e8f0] leading-snug">{row.feature}</td>
          <td className="px-4 py-3.5 text-center">{renderCellValue(row.guest)}</td>
          <td className="px-4 py-3.5 text-center">{renderCellValue(row.member)}</td>
          <td className="px-4 py-3.5 text-center bg-amber-500/[0.04]">
            {renderCellValue(row.vip, true)}
          </td>
        </tr>
      ))}
    </>
  )
}
