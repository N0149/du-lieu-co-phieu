import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isVipUser } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

/**
 * GET /api/payment/status
 * Kiểm tra trạng thái VIP trực tiếp từ máy chủ Supabase Auth (không dùng JWT cache cũ).
 * Dùng cho polling trong VipUpgradeModal để tự mở khóa ngay khi SePay webhook kích hoạt xong.
 */
export async function GET() {
  try {
    const supabase = await createClient()
    if (!supabase) {
      return NextResponse.json({ isLoggedIn: false, isVip: false })
    }

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (error || !user) {
      return NextResponse.json({ isLoggedIn: false, isVip: false })
    }

    const isVip = isVipUser(user)
    const vipUntil =
      user.app_metadata?.vip_until ||
      user.user_metadata?.vip_until ||
      user.app_metadata?.expires_at ||
      user.user_metadata?.expires_at ||
      null

    const plan =
      user.app_metadata?.plan ||
      user.user_metadata?.plan ||
      null

    let vipUntilFormatted: string | null = null
    if (vipUntil && typeof vipUntil === 'string') {
      const d = new Date(vipUntil)
      if (!Number.isNaN(d.getTime())) {
        vipUntilFormatted = d.toLocaleDateString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      }
    }

    return NextResponse.json(
      {
        isLoggedIn: true,
        isVip,
        plan,
        vipUntil,
        vipUntilFormatted,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    )
  } catch (err: any) {
    console.error('[API /api/payment/status] Lỗi:', err)
    return NextResponse.json({ isLoggedIn: false, isVip: false }, { status: 500 })
  }
}
