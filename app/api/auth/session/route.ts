// ─────────────────────────────────────────────────────────────────────────────
// app/api/auth/session/route.ts — API kiểm tra phiên đăng nhập thống nhất (Supabase Auth)
//
//   GET  /api/auth/session  → { user, entitlement } (nguồn chân lý duy nhất: Supabase Auth)
//   POST /api/auth/session  → chỉ hỗ trợ action: 'logout' (xóa cookie legacy nếu còn sót)
//                             Đã ngừng hỗ trợ legacy 'start_trial' và 'activate'.
// ─────────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { resolveUserEntitlement } from '@/lib/entitlements'
import { clearSessionCookie } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser(request)
  const entitlement = resolveUserEntitlement(user)

  return NextResponse.json(
    {
      user: user
        ? {
            id: user.id,
            email: user.email,
            name: user.name,
            avatar: user.avatar,
            isVip: entitlement.isVip,
            tier: entitlement.tier,
          }
        : null,
      entitlement,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  )
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}))
  const action = typeof body?.action === 'string' ? body.action : ''

  if (action === 'logout') {
    await clearSessionCookie()
    return NextResponse.json({
      user: null,
      entitlement: resolveUserEntitlement(null),
    })
  }

  return NextResponse.json(
    {
      error: 'LEGACY_AUTH_REMOVED',
      message:
        'Cơ chế phiên dùng thử cũ đã được hợp nhất về đăng nhập Google (Supabase Auth) và kích hoạt VIP tự động.',
    },
    { status: 410 }
  )
}
