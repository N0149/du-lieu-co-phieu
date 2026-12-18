import { createClient as createSupabaseServerClient } from '@/lib/supabase/server'
import { resolveUserEntitlement } from '@/lib/entitlements'
import type { UserAuthProfile } from '@/lib/article-interactions-service'

/**
 * Nguồn xác thực duy nhất phía Server: Supabase Auth (Bearer Token hoặc Session Cookie).
 * Đã loại bỏ hoàn toàn fallback cookie "dùng thử 7 ngày" cũ để tránh phân mảnh phân quyền và bypass.
 */
export async function getAuthenticatedUser(request?: Request): Promise<UserAuthProfile | null> {
  try {
    const supabase = await createSupabaseServerClient()
    if (!supabase) return null

    // 1. Ưu tiên header Authorization Bearer nếu client gửi trực tiếp
    const authHeader = request?.headers.get('authorization') || request?.headers.get('Authorization')
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.replace(/^Bearer\s+/i, '').trim()
      if (token) {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser(token)
        if (!error && user) {
          const entitlement = resolveUserEntitlement(user)
          return {
            id: user.id,
            email: user.email || '',
            name:
              user.user_metadata?.full_name ||
              user.user_metadata?.name ||
              user.email?.split('@')[0] ||
              'Nhà đầu tư',
            avatar: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
            isVip: entitlement.isVip,
            user_metadata: user.user_metadata,
            app_metadata: user.app_metadata,
          }
        }
      }
    }

    // 2. Xác thực qua Supabase Session Cookie
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    if (!error && user) {
      const entitlement = resolveUserEntitlement(user)
      return {
        id: user.id,
        email: user.email || '',
        name:
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'Nhà đầu tư',
        avatar: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
        isVip: entitlement.isVip,
        user_metadata: user.user_metadata,
        app_metadata: user.app_metadata,
      }
    }

    return null
  } catch (error) {
    console.error('[AuthUserHelper] Error resolving authenticated user:', error)
    return null
  }
}
