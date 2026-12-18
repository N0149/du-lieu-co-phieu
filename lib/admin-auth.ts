// lib/admin-auth.ts
// Quản lý danh sách và kiểm tra quyền Quản trị viên (Admin) và Hội viên VIP

export const ADMIN_EMAILS: readonly string[] = [
  'trungnhat232@gmail.com',
]

/**
 * Kiểm tra xem một email có quyền Quản trị viên hay không
 */
export function isAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false
  const normalized = email.trim().toLowerCase()
  return ADMIN_EMAILS.some((admin) => admin.toLowerCase() === normalized)
}

/**
 * Kiểm tra xem người dùng có quyền VIP hay không.
 * Bảo mật nghiêm ngặt:
 * 1. Admin luôn có quyền VIP.
 * 2. CHỈ tin tưởng `app_metadata` của Supabase (chỉ server/Admin API có service_role mới ghi được).
 *    TUYỆT ĐỐI KHÔNG đọc `user_metadata` (user có thể tự sửa qua SDK) hay `localStorage` (có thể sửa qua DevTools).
 * 3. Nếu có mốc `vip_until` / `expires_at` thì kiểm tra còn hạn (> Date.now()).
 */
export function isVipUser(user?: {
  email?: string | null
  user_metadata?: Record<string, any> | null
  app_metadata?: Record<string, any> | null
} | null): boolean {
  if (!user) return false

  // Admin luôn là VIP
  if (isAdminEmail(user.email)) return true

  const appMeta = user.app_metadata || {}

  // Nếu đã bị thu hồi rõ ràng trong app_metadata
  if (appMeta.is_vip === false || appMeta.status === 'inactive') {
    return false
  }

  // Nếu có mốc hết hạn vip_until / expires_at trong app_metadata -> ưu tiên kiểm tra còn hạn
  const vipUntil = appMeta.vip_until || appMeta.expires_at
  if (vipUntil && typeof vipUntil === 'string') {
    const time = new Date(vipUntil).getTime()
    if (!Number.isNaN(time)) {
      return time > Date.now()
    }
  }

  // Fallback cho tài khoản VIP vĩnh viễn được Admin cấp trong app_metadata
  if (appMeta.is_vip === true) return true
  if (appMeta.plan === 'vip' || appMeta.plan === '1_month' || appMeta.plan === '6_months' || appMeta.plan === '1_year') {
    return appMeta.status === 'active'
  }

  return false
}
