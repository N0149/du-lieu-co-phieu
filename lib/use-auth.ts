'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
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

interface AuthSnapshot {
  user: User | null
  loading: boolean
}

// ─── Singleton Auth Store (chia sẻ chung toàn bộ app, giữ 0ms khi chuyển tab) ───
const SERVER_SNAPSHOT: AuthSnapshot = { user: null, loading: true }
const USER_REFRESH_INTERVAL_MS = 5 * 60 * 1000 // Đồng bộ lại getUser() tối đa 1 lần / 5 phút

let currentSnapshot: AuthSnapshot = { user: null, loading: true }
let initialized = false
let lastServerSyncAt = 0
let serverSyncInFlight = false
const listeners = new Set<() => void>()

function emit(next: AuthSnapshot) {
  if (
    currentSnapshot.user === next.user &&
    currentSnapshot.loading === next.loading
  ) {
    return
  }
  currentSnapshot = next
  for (const listener of listeners) {
    listener()
  }
}

function syncUserFromServer(force = false) {
  if (typeof window === 'undefined') return
  const now = Date.now()
  if (!force && (serverSyncInFlight || now - lastServerSyncAt < USER_REFRESH_INTERVAL_MS)) {
    return
  }
  const supabase = createClient()
  if (!supabase) return

  serverSyncInFlight = true
  const prevUser = currentSnapshot.user

  const run = async () => {
    try {
      if (force) {
        await supabase.auth.refreshSession().catch(() => {})
      }
      const {
        data: { user: freshUser },
      } = await supabase.auth.getUser()
      lastServerSyncAt = Date.now()
      if (freshUser) {
        const prevVip = resolveUserEntitlement(prevUser).isVip
        const freshVip = resolveUserEntitlement(freshUser).isVip
        emit({ user: freshUser, loading: false })
        if (!force && freshVip !== prevVip) {
          supabase.auth.refreshSession().catch(() => {})
        }
      }
    } catch {
      // Giữ nguyên session hiện tại nếu mạng chập chờn
    } finally {
      serverSyncInFlight = false
    }
  }

  void run()
}

function initAuthStore() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  const supabase = createClient()
  if (!supabase) {
    emit({ user: null, loading: false })
    return
  }

  // 1. Đọc session tức thì từ cookie/storage (~1ms)
  supabase.auth
    .getSession()
    .then(({ data: { session } }) => {
      const u = session?.user ?? null
      emit({ user: u, loading: false })
      if (u) {
        syncUserFromServer(false)
      }
    })
    .catch(() => {
      emit({ user: null, loading: false })
    })

  // 2. 1 listener onAuthStateChange duy nhất cho toàn bộ ứng dụng
  supabase.auth.onAuthStateChange((_event, session) => {
    emit({ user: session?.user ?? null, loading: false })
  })

  // 3. Sự kiện kích hoạt VIP tức thì sau khi thanh toán thành công
  window.addEventListener('dulieudautu_vip_updated', () => {
    syncUserFromServer(true)
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): AuthSnapshot {
  return currentSnapshot
}

function getServerSnapshot(): AuthSnapshot {
  return SERVER_SNAPSHOT
}

/**
 * Hook theo dõi trạng thái xác thực và phân hạng tài khoản (Guest / Member / VIP) trên Client.
 * Dùng Singleton Store + useSyncExternalStore:
 * - Chuyển tab không reset state (0ms, hết nháy AuthGate & hết waterfall).
 * - Chỉ duy trì 1 listener Supabase duy nhất toàn app và đồng bộ getUser() tối đa 1 lần / 5 phút.
 */
export function useAuth(): AuthState {
  useEffect(() => {
    initAuthStore()
  }, [])

  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const signOut = useCallback(async () => {
    const supabase = createClient()
    if (supabase) {
      await supabase.auth.signOut()
    }
    lastServerSyncAt = 0
    emit({ user: null, loading: false })
  }, [])

  const entitlement = useMemo(() => resolveUserEntitlement(snap.user), [snap.user])

  return {
    user: snap.user,
    tier: entitlement.tier,
    isLoggedIn: entitlement.isLoggedIn,
    isVip: entitlement.isVip,
    isAdmin: entitlement.isAdmin,
    planId: entitlement.planId,
    vipUntil: entitlement.vipUntil,
    vipUntilFormatted: entitlement.vipUntilFormatted,
    daysLeft: entitlement.daysLeft,
    loading: snap.loading,
    signOut,
  }
}
