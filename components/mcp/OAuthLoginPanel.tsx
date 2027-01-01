'use client'

import { useState } from 'react'
import { Mail, Lock, ArrowRight, Loader2, CheckCircle2, LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface OAuthLoginPanelProps {
  googleLoginHref: string
  currentAuthorizeUrl: string
}

export function OAuthLoginPanel({ googleLoginHref, currentAuthorizeUrl }: OAuthLoginPanelProps) {
  const [showEmailForm, setShowEmailForm] = useState(false)
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.')
      return
    }

    setError(null)
    setLoading(true)
    try {
      const supabase = createClient()
      if (!supabase) {
        setError('Hệ thống đăng nhập chưa sẵn sàng. Vui lòng thử lại sau.')
        return
      }
      const redirectUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(currentAuthorizeUrl)}`
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: redirectUrl,
        },
      })
      if (otpErr) throw otpErr
      setSent(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi liên kết đăng nhập. Vui lòng thử lại.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-2.5">
      <a
        href={googleLoginHref}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-900/30 hover:bg-emerald-500 transition-colors"
      >
        <Lock className="size-4" />
        <span>Đăng nhập Google để tiếp tục</span>
        <ArrowRight className="size-4" />
      </a>

      {!showEmailForm ? (
        <button
          type="button"
          onClick={() => setShowEmailForm(true)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-[#ced7e0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <Mail className="size-3.5 text-emerald-400" />
          <span>Hoặc đăng nhập bằng Email (Magic Link)</span>
        </button>
      ) : sent ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs space-y-1.5 text-center">
          <CheckCircle2 className="size-5 text-emerald-400 mx-auto" />
          <div className="font-semibold text-emerald-300">Đã gửi liên kết xác thực tới {email}</div>
          <p className="text-[11px] text-[#cbd5e1] leading-relaxed">
            Mở email và bấm vào liên kết để tự động quay lại hoàn tất kết nối MCP.
          </p>
        </div>
      ) : (
        <form
          onSubmit={handleEmailLogin}
          className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2.5"
        >
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-300">
              {error}
            </div>
          )}
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[#64748b]" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nhap-email-cua-ban@gmail.com"
              className="w-full rounded-lg border border-white/10 bg-[#0a0d14] py-2 pl-9 pr-3 text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Mail className="size-3.5 text-emerald-400" />}
            <span>Gửi liên kết đăng nhập qua Email</span>
          </button>
        </form>
      )}
    </div>
  )
}

interface OAuthSwitchAccountButtonProps {
  currentAuthorizeUrl: string
}

export function OAuthSwitchAccountButton({ currentAuthorizeUrl }: OAuthSwitchAccountButtonProps) {
  const [switching, setSwitching] = useState(false)

  const handleSwitch = async () => {
    setSwitching(true)
    try {
      const supabase = createClient()
      if (supabase) {
        await supabase.auth.signOut()
      }
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      }).catch(() => {})
    } finally {
      window.location.assign(currentAuthorizeUrl)
    }
  }

  return (
    <button
      type="button"
      onClick={handleSwitch}
      disabled={switching}
      className="inline-flex items-center gap-1 text-[11px] text-[#9eacb9] hover:text-white underline underline-offset-2 transition-colors cursor-pointer disabled:opacity-50"
    >
      {switching ? <Loader2 className="size-3 animate-spin" /> : <LogOut className="size-3" />}
      <span>Đổi tài khoản</span>
    </button>
  )
}
