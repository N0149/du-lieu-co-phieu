'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Crown, CheckCircle2, ArrowRight, MessageCircle, ShieldCheck } from 'lucide-react'
import type { AccessStatus } from '@/lib/auth-check'
import { BANK_PAYMENT_INFO, VIP_PLANS, VIP_PRIVILEGES } from '@/lib/entitlements'
import { VipUpgradeModal } from '@/components/auth/VipUpgradeModal'
import { cn } from '@/lib/utils'

/** Re-export đồng bộ từ lib/entitlements.ts cho tương thích ngược */
export const BANK_INFO = {
  ...BANK_PAYMENT_INFO,
  transferSyntax: 'nap <tên_tài_khoản>',
} as const

export const ZALO_CONTACT = BANK_PAYMENT_INFO.zaloContact

type PaywallProps = {
  status?: AccessStatus
  onStarted?: () => void
  variant?: 'page' | 'modal'
  className?: string
}

/**
 * Component Paywall đã được chuẩn hóa theo mô hình Freemium & VIP duy nhất (Supabase Auth + SePay tự động).
 */
export function Paywall({ onStarted, variant = 'page', className }: PaywallProps) {
  const [vipModalOpen, setVipModalOpen] = useState(false)
  const isModal = variant === 'modal'

  return (
    <>
      <div
        className={cn(
          isModal
            ? 'w-full'
            : 'mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-500/30 bg-[#14171f] shadow-xl',
          className
        )}
      >
        <div
          className={cn(
            'border-b border-white/10 text-center',
            isModal ? 'pb-5 pt-0' : 'bg-[#181d28] px-6 py-6'
          )}
        >
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
            <Crown className="size-6" />
          </div>
          <h2 className="mt-3 text-lg font-bold tracking-tight text-white sm:text-xl">
            Đặc quyền dành riêng cho Hội viên VIP
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#9EACB9]">
            Mở khóa toàn bộ Nghiên cứu AI, Định giá RNAV, Audio Podcast, Tình báo Cảng biển và P/E thực tế sau Quỹ KTPL.
          </p>
        </div>

        <div className={cn('space-y-5', isModal ? 'pt-4' : 'px-6 py-6')}>
          <div className="grid grid-cols-3 gap-2">
            {VIP_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={cn(
                  'rounded-xl border p-3 text-center',
                  plan.popular
                    ? 'border-amber-500/45 bg-amber-500/15'
                    : 'border-white/10 bg-white/[0.03]'
                )}
              >
                <p className="text-[11px] font-medium text-[#cbd5e1]">{plan.name}</p>
                <p className="mt-1 font-mono text-sm font-black text-amber-300">{plan.priceFormatted}</p>
                <p className="mt-0.5 text-[10px] text-[#94a3b8]">{plan.monthlyEquivalent}</p>
              </div>
            ))}
          </div>

          <ul className="space-y-2">
            {VIP_PRIVILEGES.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2 text-xs sm:text-sm text-[#cbd5e1]">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-amber-400" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => setVipModalOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 px-5 py-3 text-sm font-black text-black shadow-lg shadow-amber-500/20 hover:brightness-110 transition cursor-pointer"
            >
              <Crown className="size-4" />
              <span>Nâng cấp VIP qua VietQR tự động</span>
              <ArrowRight className="size-4" />
            </button>
            <Link
              href="/nang-cap"
              onClick={() => onStarted?.()}
              className="inline-flex items-center justify-center rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-xs font-semibold text-white hover:bg-white/10 transition"
            >
              So sánh quyền lợi
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-4 text-xs text-[#94a3b8]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-emerald-400" />
              Kích hoạt tự động 24/7 sau 10–30 giây
            </span>
            <a
              href={BANK_PAYMENT_INFO.zaloLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:underline"
            >
              <MessageCircle className="size-3.5" />
              Zalo hỗ trợ: {ZALO_CONTACT}
            </a>
          </div>
        </div>
      </div>

      <VipUpgradeModal
        open={vipModalOpen}
        onClose={() => {
          setVipModalOpen(false)
          onStarted?.()
        }}
      />
    </>
  )
}
