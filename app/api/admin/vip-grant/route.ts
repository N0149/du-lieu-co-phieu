import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-auth'
import { getVipPlanById } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

/**
 * API Kích Hoạt / Nâng Cấp VIP Thủ Công Dành Cho Quản Trị Viên (Admin)
 * Chỉ chấp nhận phương thức POST (chống CSRF) với phiên đăng nhập Admin hoặc header xác thực.
 */

function safeSecretEqual(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false
  const a = Buffer.from(candidate, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

function resolveDays(planId?: string, months?: number, customDays?: number): { days: number; plan: string } {
  if (customDays && Number.isFinite(customDays) && customDays > 0 && customDays <= 3650) {
    return { days: Math.floor(customDays), plan: 'custom' }
  }
  const preset = getVipPlanById(planId)
  if (preset) {
    return { days: preset.days, plan: preset.id }
  }
  if (months === 12) return { days: 365, plan: '1_year' }
  if (months === 6) return { days: 180, plan: '6_months' }
  return { days: 30, plan: '1_month' }
}

async function verifyAdminAccess(req: NextRequest): Promise<boolean> {
  // 1. Kiểm tra session đăng nhập admin từ cookie/bearer token
  try {
    const { user } = await getRequestSupabaseUser(req)
    if (user?.email && isAdminEmail(user.email)) {
      return true
    }
  } catch {}

  // 2. Kiểm tra mã bí mật chỉ qua HTTP header (không chấp nhận qua URL query để tránh lộ log/referer)
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim()
  if (webhookSecret) {
    const xAdminSecret = (req.headers.get('x-admin-secret') || '').trim()
    const authHeader = (req.headers.get('authorization') || '').trim()
    const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    if (
      safeSecretEqual(xAdminSecret, webhookSecret) ||
      safeSecretEqual(bearerSecret, webhookSecret)
    ) {
      return true
    }
  }

  return false
}

async function executeVipGrant(accountQuery: string, days: number, plan: string) {
  const adminSb = createAdminClient()
  if (!adminSb) {
    throw new Error('Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server')
  }

  const target = accountQuery.trim().toLowerCase()
  let matchedUser: any = null

  for (let page = 1; page <= 10; page++) {
    const { data: usersData, error: listErr } = await adminSb.auth.admin.listUsers({
      page,
      perPage: 1000,
    })

    if (listErr || !usersData?.users) {
      throw new Error(`Không thể lấy danh sách người dùng: ${listErr?.message}`)
    }

    matchedUser = usersData.users.find((u) => {
      const email = (u.email || '').toLowerCase()
      const emailPrefix = email.split('@')[0]
      const customName = ((u.user_metadata?.user_name || '') as string).toLowerCase()
      return customName === target || emailPrefix === target || email === target
    })

    if (matchedUser || usersData.users.length < 1000) break
  }

  if (!matchedUser) {
    return {
      success: false,
      message: `Không tìm thấy tài khoản nào khớp với "${accountQuery}". Vui lòng kiểm tra lại email hoặc tên tài khoản.`,
    }
  }

  // Cộng dồn thời hạn nếu đang còn VIP (CHỈ đọc từ app_metadata do server kiểm soát)
  const existingUntilStr =
    matchedUser.app_metadata?.vip_until ||
    matchedUser.app_metadata?.expires_at

  let baseTime = Date.now()
  if (existingUntilStr && typeof existingUntilStr === 'string') {
    const oldTime = new Date(existingUntilStr).getTime()
    if (!Number.isNaN(oldTime) && oldTime > baseTime) {
      baseTime = oldTime
    }
  }

  const newVipUntil = new Date(baseTime + days * 24 * 60 * 60 * 1000)

  const payload = {
    is_vip: true,
    plan,
    status: 'active',
    vip_since: matchedUser.app_metadata?.vip_since || new Date().toISOString(),
    vip_until: newVipUntil.toISOString(),
    expires_at: newVipUntil.toISOString(),
    updated_at: new Date().toISOString(),
    granted_by: 'admin_manual',
  }

  const { error: updateErr } = await adminSb.auth.admin.updateUserById(matchedUser.id, {
    app_metadata: {
      ...(matchedUser.app_metadata || {}),
      ...payload,
    },
    user_metadata: {
      ...(matchedUser.user_metadata || {}),
      ...payload,
    },
  })

  if (updateErr) {
    throw new Error(`Lỗi cập nhật người dùng: ${updateErr.message}`)
  }

  return {
    success: true,
    message: `Đã kích hoạt VIP thành công cho ${matchedUser.email} (+${days} ngày, hạn đến ${newVipUntil.toLocaleDateString('vi-VN')})`,
    user: {
      id: matchedUser.id,
      email: matchedUser.email,
      name: matchedUser.user_metadata?.full_name || matchedUser.email?.split('@')[0],
    },
    plan,
    daysAdded: days,
    vipUntil: newVipUntil.toISOString(),
    vipUntilFormatted: newVipUntil.toLocaleDateString('vi-VN'),
  }
}

export async function GET() {
  return NextResponse.json(
    {
      error: 'Method Not Allowed',
      message: 'Vì lý do bảo mật chống CSRF, vui lòng dùng phương thức POST hoặc giao diện /admin để nâng cấp VIP.',
    },
    { status: 405, headers: { Allow: 'POST' } }
  )
}

export async function POST(req: NextRequest) {
  const isAuth = await verifyAdminAccess(req)
  if (!isAuth) {
    return NextResponse.json(
      { error: 'Từ chối truy cập: Yêu cầu quyền Quản trị viên.' },
      { status: 403 }
    )
  }

  try {
    const body = await req.json().catch(() => ({}))
    const account = typeof body.account === 'string'
      ? body.account.trim()
      : typeof body.email === 'string'
      ? body.email.trim()
      : ''
    if (!account) {
      return NextResponse.json({ error: 'Thiếu tên tài khoản hoặc email cần nâng cấp' }, { status: 400 })
    }

    const months = Number(body.months || 0)
    const { days, plan } = resolveDays(body.planId, months || undefined, Number(body.customDays || 0) || undefined)

    const result = await executeVipGrant(account, days, plan)
    return NextResponse.json(result)
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
