// lib/mcp/vip-status.ts
// Kiểm tra trạng thái đăng nhập & VIP thực tế từ Supabase cho giao thức MCP & OAuth

import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentUser } from '@/lib/session'
import { isAdminEmail, isVipUser } from '@/lib/admin-auth'

const LIVE_VIP_CACHE_TTL_MS = 60 * 1000
const liveVipCache = new Map<string, { isVip: boolean; expiresAt: number }>()

export interface ResolvedMcpUser {
  userId: string
  email: string
  isVip: boolean
}

/**
 * Lấy thông tin user hiện tại từ Supabase Auth (ưu tiên) hoặc legacy cookie session.
 */
export async function resolveCurrentMcpUser(): Promise<ResolvedMcpUser | null> {
  try {
    const supabase = await createServerClient()
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        return {
          userId: user.id,
          email: user.email || 'member@dulieudautu.com',
          isVip: isAdminEmail(user.email) || isVipUser(user),
        }
      }
    }
  } catch {
    // Fallback sang cookie session cũ nếu Supabase chưa cấu hình
  }

  const legacyUser = await getCurrentUser()
  if (legacyUser) {
    return {
      userId: legacyUser.id,
      email: legacyUser.email,
      isVip: isAdminEmail(legacyUser.email) || legacyUser.status === 'active',
    }
  }

  return null
}

/**
 * Xác minh quyền VIP trực tiếp từ Supabase Admin API (cache 60s).
 * Đảm bảo:
 * 1. Khách vừa thanh toán qua SePay có quyền VIP ngay trên MCP (kể cả token OAuth cũ).
 * 2. Tài khoản bị Admin thu hồi VIP vì cào dữ liệu sẽ bị ngắt quyền MCP ngay trong vòng 60s.
 */
export async function verifyLiveMcpVip(
  userId: string,
  email: string,
  fallbackScope?: string
): Promise<boolean> {
  if (isAdminEmail(email)) return true

  const cacheKey = userId || email
  const cached = liveVipCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.isVip
  }

  // Chỉ tra Supabase Admin khi userId có dạng UUID của Supabase Auth
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
  if (isUuid) {
    try {
      const adminSb = createAdminClient()
      if (adminSb) {
        const { data, error } = await adminSb.auth.admin.getUserById(userId)
        if (!error && data?.user) {
          const liveVip = isAdminEmail(data.user.email) || isVipUser(data.user)
          liveVipCache.set(cacheKey, {
            isVip: liveVip,
            expiresAt: Date.now() + LIVE_VIP_CACHE_TTL_MS,
          })
          return liveVip
        }
      }
    } catch (err) {
      console.warn('[MCP VIP Verify] Không thể kiểm tra live user trên Supabase:', err)
    }
  }

  return Boolean(fallbackScope?.includes('vip'))
}
