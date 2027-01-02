'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { Crown } from 'lucide-react'
import { useAuth } from '@/lib/use-auth'

const VipUpgradeModal = dynamic(
  () => import('@/components/auth/VipUpgradeModal').then((m) => m.VipUpgradeModal),
  { ssr: false }
)

/**
 * Huy hiệu Hội viên VIP / Nút Nâng cấp VIP trên Header.
 * Đồng bộ 100% với phân tầng Supabase Auth (`lib/entitlements.ts`):
 * - Hội viên VIP: hiển thị huy hiệu kèm HSD (bấm để xem gói / gia hạn cộng dồn)
 * - Khách / Thành viên miễn phí: nút "Nâng cấp VIP" mở VipUpgradeModal
 */
export function TrialBadge() {
  const { isVip, isAdmin, vipUntilFormatted, daysLeft, loading } = useAuth()
  const [vipModalOpen, setVipModalOpen] = useState(false)

  if (loading) {
    return (
      <span
        className="hidden sm:inline-block h-7 w-24 animate-pulse rounded-full bg-white/5"
        aria-hidden="true"
      />
    )
  }

  if (isVip) {
    const tooltip = isAdmin
      ? 'Tài khoản Quản trị viên (VIP vĩnh viễn)'
      : vipUntilFormatted
      ? `Hội viên VIP · HSD: ${vipUntilFormatted}${daysLeft != null ? ` (còn ${daysLeft} ngày)` : ''} — Bấm để gia hạn`
      : 'Hội viên VIP đang hoạt động — Bấm để xem gói'

    return (
      <>
        <button
          type="button"
          onClick={() => setVipModalOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-amber-600/10 px-3 py-1 text-xs font-bold text-amber-300 shadow-sm shadow-amber-500/10 transition-all hover:border-amber-400 hover:brightness-110 cursor-pointer"
          title={tooltip}
        >
          <Crown className="size-3.5 text-amber-300" />
          <span>Hội viên VIP</span>
          {!isAdmin && daysLeft != null && daysLeft <= 14 && daysLeft > 0 && (
            <span className="rounded bg-amber-500/25 px-1.5 py-0.2 font-mono text-[10px] text-amber-200">
              {daysLeft}d
            </span>
          )}
        </button>

        {vipModalOpen && (
          <VipUpgradeModal
            open={vipModalOpen}
            onClose={() => setVipModalOpen(false)}
            title="Gia Hạn Hội Viên VIP"
            subtitle={
              vipUntilFormatted
                ? `Gói VIP hiện tại của bạn có hiệu lực đến ${vipUntilFormatted}. Gia hạn thêm sẽ được tự động cộng dồn ngày.`
                : 'Gói Hội viên VIP của bạn đang hoạt động. Bạn có thể gia hạn thêm bất cứ lúc nào.'
            }
          />
        )}
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setVipModalOpen(true)}
        className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/25 to-amber-600/15 px-3 py-1 text-xs font-bold text-amber-300 transition-all hover:brightness-110 hover:border-amber-400 active:scale-95 cursor-pointer shadow-sm shadow-amber-500/10 group"
        title="Nâng cấp gói Hội viên VIP"
      >
        <Crown className="size-3.5 text-amber-300 group-hover:scale-110 transition-transform animate-pulse" />
        <span>Nâng cấp VIP</span>
      </button>

      {vipModalOpen && (
        <VipUpgradeModal
          open={vipModalOpen}
          onClose={() => setVipModalOpen(false)}
        />
      )}
    </>
  )
}
