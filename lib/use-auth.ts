'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { resolveUserEntitlement, type UserTier } from '@/lib/entitlements'

export type AuthState = {
  user: User | null
  tier: UserTier
  isLoggedIn: boolean
  isVip: boolean
  isAdmin: boolean
  planId: string | null
  vipUntil: string | null
  vipUntilFormatted: string | null
  daysLeft: number | null
  loading: boolean
  signOut: () => Promise<void>
}

/**
 * Hook theo dõi trạng thái xác thực và phân hạng tài khoản (Guest / Member / VIP) trên Client.
 * Nguồn chân lý duy nhất: Supabase Auth `app_metadata` thông qua `resolveUserEntitlement()`.
 */
export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    if (!supabase) {
      setLoading(false)
      return
    }

    // 1. Lấy session tức thì từ storage/cookie, sau đó đồng bộ user mới nhất từ server
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return
      const u = session?.user ?? null
      setUser(u)
      setLoading(false)

      if (u) {
        supabase.auth
          .getUser()
          .then(({ data: { user: freshUser } }) => {
            if (cancelled || !freshUser) return
            setUser(freshUser)
            const prevVip = resolveUserEntitlement(u).isVip
            const freshVip = resolveUserEntitlement(freshUser).isVip
            if (freshVip !== prevVip) {
              supabase.auth.refreshSession().catch(() => {})
            }
          })
          .catch(() => {})
      }
    })

    // 2. Lắng nghe thay đổi trạng thái đăng nhập
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return
      setUser(session?.user ?? null)
      setLoading(false)
    })

    // 3. Lắng nghe custom event khi vừa kích hoạt VIP (luôn xác minh lại từ Supabase server)
    const handleVipChanged = () => {
      if (!cancelled) {
        supabase.auth
          .refreshSession()
          .then(() => supabase.auth.getUser())
          .then(({ data: { user: freshUser } }) => {
            if (!cancelled && freshUser) {
              setUser(freshUser)
            }
          })
          .catch(() => {})
      }
    }
    window.addEventListener('dulieudautu_vip_updated', handleVipChanged)

    return () => {
      cancelled = true
      subscription.unsubscribe()
      window.removeEventListener('dulieudautu_vip_updated', handleVipChanged)
    }
  }, [])

  const signOut = useCallback(async () => {
    const supabase = createClient()
    if (supabase) {
      await supabase.auth.signOut()
      setUser(null)
    }
  }, [])

  const entitlement = useMemo(() => resolveUserEntitlement(user), [user])

  return {
    user,
    tier: entitlement.tier,
    isLoggedIn: entitlement.isLoggedIn,
    isVip: entitlement.isVip,
    isAdmin: entitlement.isAdmin,
    planId: entitlement.planId,
    vipUntil: entitlement.vipUntil,
    vipUntilFormatted: entitlement.vipUntilFormatted,
    daysLeft: entitlement.daysLeft,
    loading,
    signOut,
  }
}
