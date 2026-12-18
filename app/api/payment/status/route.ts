import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveUserEntitlement } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

/**
 * GET /api/payment/status
 * Kiểm tra trạng thái VIP trực tiếp từ máy chủ Supabase Auth (`app_metadata`).
 * Dùng cho polling trong VipUpgradeModal để tự mở khóa ngay khi SePay webhook kích hoạt xong.
 */
export async function GET() {
  try {
    const supabase = await createClient()
    if (!supabase) {
      return NextResponse.json({ isLoggedIn: false, isVip: false, tier: 'guest' })
    }

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (error || !user) {
      return NextResponse.json({ isLoggedIn: false, isVip: false, tier: 'guest' })
    }

    const entitlement = resolveUserEntitlement(user)

    return NextResponse.json(
      {
        isLoggedIn: true,
        isVip: entitlement.isVip,
        tier: entitlement.tier,
        plan: entitlement.planId,
        vipUntil: entitlement.vipUntil,
        vipUntilFormatted: entitlement.vipUntilFormatted,
        daysLeft: entitlement.daysLeft,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    )
  } catch (err: any) {
    console.error('[API /api/payment/status] Lỗi:', err)
    return NextResponse.json({ isLoggedIn: false, isVip: false, tier: 'guest' }, { status: 500 })
  }
}
