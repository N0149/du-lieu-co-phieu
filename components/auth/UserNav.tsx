'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { User, LogIn, LogOut, Star, ChevronDown, Sparkles, ShieldCheck, Crown } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isAdminEmail, isVipUser } from '@/lib/admin-auth'
import { resolveUserEntitlement } from '@/lib/entitlements'
import { AuthModal } from '@/components/auth/AuthModal'
import { VipUpgradeModal } from '@/components/auth/VipUpgradeModal'
import { getGuestWatchlist, clearGuestWatchlist } from '@/lib/guest-watchlist'
import { syncGuestWatchlist } from '@/lib/watchlist-service'

export function UserNav() {
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [vipModalOpen, setVipModalOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    if (!supabase) {
      setLoading(false)
      return
    }

    // 1. Kiểm tra session hiện tại từ cookie/storage tức thì (0ms)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (cancelled) return
      const currentUser = session?.user ?? null
      setUser(currentUser)
      setLoading(false)

      // 1b. Đồng bộ lại metadata mới nhất từ Supabase (đảm bảo VIP có hiệu lực ngay khi Admin vừa nâng cấp)
      if (currentUser) {
        supabase.auth.getUser().then(({ data: { user: freshUser } }) => {
          if (!cancelled && freshUser) {
            setUser(freshUser)
            if (isVipUser(freshUser) !== isVipUser(currentUser)) {
              supabase.auth.refreshSession().catch(() => {})
            }
          }
        }).catch(() => {})
      }

      // 2. Tự động đồng bộ nếu khách đã bấm mã ở localStorage trước khi đăng nhập
      if (currentUser) {
        const guestTickers = getGuestWatchlist()
        if (guestTickers.length > 0) {
          try {
            await syncGuestWatchlist(guestTickers)
            clearGuestWatchlist()
          } catch (e) {
            console.error('[UserNav] Lỗi đồng bộ danh mục khách:', e)
          }
        }
      }
    })

    // 3. Lắng nghe thay đổi auth state (khi đăng nhập / đăng xuất)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (cancelled) return
      const newUser = session?.user ?? null
      setUser(newUser)

      if (newUser && event === 'SIGNED_IN') {
        const guestTickers = getGuestWatchlist()
        if (guestTickers.length > 0) {
          try {
            await syncGuestWatchlist(guestTickers)
            clearGuestWatchlist()
          } catch (e) {}
        }
        setAuthModalOpen(false)
      }
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  // Đóng menu khi click ra ngoài
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSignOut = async () => {
    const supabase = createClient()
    if (supabase) {
      await supabase.auth.signOut()
      setUser(null)
      setMenuOpen(false)
      window.location.href = '/'
    }
  }

  if (loading) {
    return <span className="h-8 w-20 animate-pulse rounded-lg bg-white/5" aria-hidden="true" />
  }

  // Nếu người dùng đã đăng nhập -> Hiển thị Avatar / Email & Menu
  if (user) {
    const email = user.email || 'Thành viên'
    const initial = email.charAt(0).toUpperCase()
    const entitlement = resolveUserEntitlement(user)
    const isAdmin = entitlement.isAdmin
    const isVip = entitlement.isVip

    return (
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white transition-colors hover:bg-white/10 hover:border-white/20 cursor-pointer"
        >
          <span className="flex size-6 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
            {initial}
          </span>
          <span className="hidden md:inline max-w-[120px] truncate text-[#F0F3F6] font-medium">
            {email.split('@')[0]}
          </span>
          {isAdmin ? (
            <span className="hidden sm:inline-block rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
              ADMIN
            </span>
          ) : isVip ? (
            <span className="hidden sm:inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-black text-amber-300 border border-amber-500/30">
              <Crown className="size-2.5" /> VIP
            </span>
          ) : null}
          <ChevronDown className="size-3.5 text-[#9EACB9]" />
        </button>

        {/* Dropdown Menu */}
        {menuOpen && (
          <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-white/10 bg-[#14171f] p-1.5 shadow-2xl z-50 animate-in fade-in-50 zoom-in-95 duration-100">
            <div className="px-3 py-2 border-b border-white/8">
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-[#9EACB9]">Tài khoản</p>
                {isAdmin ? (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
                    ADMIN
                  </span>
                ) : isVip ? (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-black text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <Crown className="size-2.5" /> VIP
                  </span>
                ) : (
                  <span className="rounded bg-white/10 px-1.5 py-0.2 text-[9px] font-medium text-slate-300">
                    Thành viên
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-white truncate">{email}</p>
              {isVip && !isAdmin && entitlement.vipUntilFormatted && (
                <p className="mt-1 text-[10.5px] text-amber-300/90 font-medium">
                  HSD VIP: {entitlement.vipUntilFormatted}
                  {entitlement.daysLeft != null ? ` (còn ${entitlement.daysLeft} ngày)` : ''}
                </p>
              )}
            </div>

            <div className="py-1 space-y-0.5">
              {!isVip && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setVipModalOpen(true)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-amber-300 bg-gradient-to-r from-amber-500/15 to-amber-600/10 hover:from-amber-500/25 hover:to-amber-600/20 border border-amber-500/30 transition-colors cursor-pointer text-left"
                >
                  <Crown className="size-4 text-amber-300" />
                  <span>Nâng cấp Hội viên VIP</span>
                </button>
              )}

              <Link
                href="/nang-cap"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#F0F3F6] hover:bg-white/5 hover:text-amber-300 transition-colors"
              >
                <Sparkles className="size-4 text-amber-400" />
                <span>{isVip ? 'Quản lý gói VIP & Bảng giá' : 'Bảng giá & Quyền lợi VIP'}</span>
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
                >
                  <ShieldCheck className="size-4 text-emerald-400" />
                  <span>Quản trị (Lượt truy cập)</span>
                </Link>
              )}
              <Link
                href="/danh-muc"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#F0F3F6] hover:bg-white/5 hover:text-emerald-400 transition-colors"
              >
                <Star className="size-4 text-amber-400" />
                <span>Danh mục theo dõi</span>
              </Link>
            </div>

            <div className="pt-1 border-t border-white/8">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="size-4" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        )}

        <VipUpgradeModal
          open={vipModalOpen}
          onClose={() => setVipModalOpen(false)}
        />
      </div>
    )
  }

  // Khách chưa đăng nhập -> Nút "Đăng nhập"
  return (
    <>
      <button
        type="button"
        onClick={() => setAuthModalOpen(true)}
        className="inline-flex size-8 sm:size-auto sm:h-8 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 sm:px-3 text-xs font-bold text-emerald-400 transition-all hover:bg-emerald-500/20 hover:border-emerald-500/60 active:scale-95 cursor-pointer shadow-xs shrink-0"
        title="Đăng nhập"
      >
        <LogIn className="size-4 sm:size-3.5" />
        <span className="hidden sm:inline">Đăng nhập</span>
      </button>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </>
  )
}
