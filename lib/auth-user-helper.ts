import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { resolveUserEntitlement } from '@/lib/entitlements'
import type { UserAuthProfile } from '@/lib/article-interactions-service'

/**
 * Nguồn xác thực duy nhất phía Server: Supabase Auth (Bearer Token hoặc Session Cookie).
 * Tái sử dụng RAM cache 60s + in-flight coalescing từ `getRequestSupabaseUser()` giúp giảm latency từ ~300ms xuống ~1ms trên VPS.
 */
export async function getAuthenticatedUser(request?: Request): Promise<UserAuthProfile | null> {
  try {
    const { user } = await getRequestSupabaseUser(request)
    if (!user) return null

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
  } catch (error) {
    console.error('[AuthUserHelper] Error resolving authenticated user:', error)
    return null
  }
}
