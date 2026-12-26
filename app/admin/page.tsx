'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import {
  Users,
  Eye,
  Star,
  ShieldCheck,
  Lock,
  ExternalLink,
  RefreshCw,
  Search,
  Download,
  AlertTriangle,
  Laptop,
  Smartphone,
  Tablet,
  Calendar,
  Clock,
  LogIn,
  CheckCircle2,
  TrendingUp,
  BarChart3,
  Layers,
  ArrowRight,
  Sparkles,
  X,
  Crown,
  Zap,
  Ban,
  Home,
  Bell,
  Copy,
  Globe,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isAdminEmail } from '@/lib/admin-auth'
import { AuthModal } from '@/components/auth/AuthModal'

type UserInfo = {
  id: string
  email: string
  name: string
  avatarUrl?: string
  provider: string
  createdAt: string
  lastSignInAt?: string
  lastActiveAt?: string
  watchlistCount?: number
  watchlistTickers?: string[]
  isOnlineRecent?: boolean
  isVip?: boolean
  vipPlan?: string | null
  vipUntil?: string | null
  vipSince?: string | null
}

type UserWatchlistGroup = {
  id: string
  name: string
  createdAt: string
  itemCount: number
}

type UserWatchlistItem = {
  id: string
  watchlistId: string
  watchlistName: string
  ticker: string
  note: string | null
  targetPrice: number | null
  createdAt: string
}

type TrafficData = {
  source?: 'upstash_redis' | 'supabase_table' | 'in_memory'
  totalPageViews: number
  totalUniqueVisitors: number
  todayPageViews: number
  todayVisitors: number
  deviceBreakdown: { desktop: number; mobile: number; tablet: number }
  topPages: { path: string; count: number }[]
  topStockPages?: { ticker: string; path: string; count: number }[]
  topReferrers?: { source: string; count: number }[]
  dailyTrends: { date: string; views: number; visitors: number }[]
  recentVisits: {
    path: string
    referrer: string
    sourceLabel?: string
    device: 'desktop' | 'mobile' | 'tablet'
    timestamp: number
  }[]
}

type TopStock = {
  ticker: string
  count: number
}

type WatchlistSummary = {
  totalUniqueTickers: number
  totalSavedItems: number
  usersWithWatchlist: number
  topStocks: TopStock[]
}

function formatDate(iso?: string | null): string {
  if (!iso) return 'Chưa rõ'
  try {
    const d = new Date(iso)
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function timeAgo(iso?: string | null): string {
  if (!iso) return 'Chưa rõ'
  try {
    const d = new Date(iso)
    const diffMs = Date.now() - d.getTime()
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHours = Math.floor(diffMin / 60)
    const diffDays = Math.floor(diffHours / 24)

    if (diffSec < 60) return 'Vừa xong'
    if (diffMin < 60) return `${diffMin} phút trước`
    if (diffHours < 24) return `${diffHours} giờ trước`
    if (diffDays === 1) return 'Hôm qua'
    if (diffDays < 30) return `${diffDays} ngày trước`
    return d.toLocaleDateString('vi-VN')
  } catch {
    return 'Chưa rõ'
  }
}

export default function AdminPage() {
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authModalOpen, setAuthModalOpen] = useState(false)

  // Dữ liệu Admin
  const [dataLoading, setDataLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [adminApiError, setAdminApiError] = useState<string | null>(null)
  const [users, setUsers] = useState<UserInfo[]>([])
  const [traffic, setTraffic] = useState<TrafficData | null>(null)
  const [topStocks, setTopStocks] = useState<TopStock[]>([])
  const [watchlistSummary, setWatchlistSummary] = useState<WatchlistSummary | null>(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null)
  const [hasServiceRoleKey, setHasServiceRoleKey] = useState<boolean>(true)
  const [activeTab, setActiveTab] = useState<'users' | 'traffic' | 'watchlist'>('users')
  const [trendRange, setTrendRange] = useState<7 | 14 | 30>(7)
  const [searchQuery, setSearchQuery] = useState('')
  const [bannerDismissed, setBannerDismissed] = useState(false)

  // Kích hoạt VIP nhanh
  const [vipEmail, setVipEmail] = useState('')
  const [vipPlanId, setVipPlanId] = useState<'1_month' | '6_months' | '1_year' | 'custom'>('1_month')
  const [vipCustomDays, setVipCustomDays] = useState('30')
  const [vipSubmitting, setVipSubmitting] = useState(false)
  const [vipFeedback, setVipFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [discordTesting, setDiscordTesting] = useState(false)
  const [watchlistScanning, setWatchlistScanning] = useState(false)
  const [discordFeedback, setDiscordFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const vipInputRef = useRef<HTMLInputElement>(null)

  // Modal xem chi tiết Watchlist của người dùng
  const [selectedWatchlistUser, setSelectedWatchlistUser] = useState<UserInfo | null>(null)
  const [watchlistDetailLoading, setWatchlistDetailLoading] = useState(false)
  const [watchlistDetailError, setWatchlistDetailError] = useState<string | null>(null)
  const [watchlistGroups, setWatchlistGroups] = useState<UserWatchlistGroup[]>([])
  const [watchlistItems, setWatchlistItems] = useState<UserWatchlistItem[]>([])
  const [watchlistModalSearch, setWatchlistModalSearch] = useState('')
  const [watchlistActiveGroupId, setWatchlistActiveGroupId] = useState<string>('all')
  const [copiedTickers, setCopiedTickers] = useState(false)

  // 1. Kiểm tra phiên đăng nhập người dùng hiện tại
  useEffect(() => {
    const supabase = createClient()
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    supabase.auth.getUser().then(({ data: { user } }) => {
      setCurrentUser(user ?? null)
      setAuthLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setCurrentUser(session?.user ?? null)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // Lấy header Authorization (fallback nếu cookie SSR chưa đồng bộ)
  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    try {
      const supabase = createClient()
      if (supabase) {
        const { data: { session } } = await supabase.auth.getSession()
        if (session?.access_token) {
          return { Authorization: `Bearer ${session.access_token}` }
        }
      }
    } catch {}
    return {}
  }

  // 2. Tải dữ liệu Admin từ API khi đã xác thực đúng email
  const fetchAdminData = async () => {
    if (!currentUser || !isAdminEmail(currentUser.email)) return
    setDataLoading(true)
    setError(null)
    setAdminApiError(null)

    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch('/api/admin/overview', {
        credentials: 'include',
        headers: {
          'Cache-Control': 'no-cache',
          ...authHeaders,
        },
      })
      const json = await res.json().catch(() => ({}))

      if (!res.ok) {
        throw new Error(json.error || json.message || `Không thể tải dữ liệu quản trị (HTTP ${res.status})`)
      }

      setUsers(json.users || [])
      setTraffic(json.traffic || null)
      setTopStocks(json.topStocks || [])
      setWatchlistSummary(json.watchlistSummary || null)
      setLastUpdatedAt(json.timestamp || new Date().toISOString())
      setHasServiceRoleKey(Boolean(json.hasServiceRoleKey))
      setAdminApiError(json.adminApiError || null)
    } catch (err: any) {
      setError(err.message || 'Lỗi kết nối')
    } finally {
      setDataLoading(false)
    }
  };

  useEffect(() => {
    if (!currentUser || !isAdminEmail(currentUser.email)) return

    // Đánh dấu trình duyệt này là thiết bị Admin để PageViewTracker không đếm traffic (kể cả khi đăng xuất test web)
    try {
      window.localStorage.setItem('dld_admin_device', '1')
    } catch {}

    fetchAdminData()

    // Tự động làm mới mỗi 60 giây khi tab đang mở
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchAdminData()
      }
    }, 60_000)

    return () => clearInterval(interval)
  }, [currentUser])

  const handleTestDiscord = async () => {
    setDiscordTesting(true)
    setDiscordFeedback(null)
    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch('/api/admin/test-discord', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...authHeaders,
        },
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`)
      }
      setDiscordFeedback({
        type: 'success',
        text: json.message || 'Đã gửi thông báo thử tới Discord thành công!',
      })
    } catch (err: any) {
      setDiscordFeedback({
        type: 'error',
        text: err?.message || 'Không thể gửi tin nhắn thử tới Discord.',
      })
    } finally {
      setDiscordTesting(false)
    }
  }

  const handleScanWatchlistNews = async () => {
    setWatchlistScanning(true)
    setDiscordFeedback(null)
    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch('/api/cron/watchlist-news?manual=1', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...authHeaders,
        },
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`)
      }
      setDiscordFeedback({
        type: 'success',
        text: `Đã quét ${json.watchlistCount ?? 0} mã Watchlist: tìm thấy ${json.newItemsCount ?? 0} tin mới, đã báo ${json.sentCount ?? 0} tin về Discord!`,
      })
    } catch (err: any) {
      setDiscordFeedback({
        type: 'error',
        text: err?.message || 'Không thể quét tin Watchlist lúc này.',
      })
    } finally {
      setWatchlistScanning(false)
    }
  }

  // Lọc người dùng theo từ khóa tìm kiếm (hỗ trợ tìm cả theo mã cổ phiếu trong watchlist)
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users
    const q = searchQuery.toLowerCase().trim()
    return users.filter(
      (u) =>
        u.email?.toLowerCase().includes(q) ||
        u.name?.toLowerCase().includes(q) ||
        u.id?.toLowerCase().includes(q) ||
        u.watchlistTickers?.some((t) => t.toLowerCase().includes(q))
    )
  }, [users, searchQuery])

  // Mở modal xem chi tiết danh mục Watchlist của 1 người dùng
  const handleOpenUserWatchlist = async (user: UserInfo) => {
    setSelectedWatchlistUser(user)
    setWatchlistDetailLoading(true)
    setWatchlistDetailError(null)
    setWatchlistGroups([])
    setWatchlistItems([])
    setWatchlistModalSearch('')
    setWatchlistActiveGroupId('all')
    setCopiedTickers(false)

    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch(`/api/admin/user-watchlist?userId=${encodeURIComponent(user.id)}`, {
        credentials: 'include',
        headers: {
          'Cache-Control': 'no-cache',
          ...authHeaders,
        },
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Không thể tải danh mục (HTTP ${res.status})`)
      }
      setWatchlistGroups(json.watchlists || [])
      setWatchlistItems(json.items || [])
    } catch (err: any) {
      setWatchlistDetailError(err?.message || 'Không thể tải danh mục người dùng.')
    } finally {
      setWatchlistDetailLoading(false)
    }
  }

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!selectedWatchlistUser) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedWatchlistUser(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedWatchlistUser])

  const filteredWatchlistItems = useMemo(() => {
    const q = watchlistModalSearch.toLowerCase().trim()
    return watchlistItems.filter((item) => {
      if (watchlistActiveGroupId !== 'all' && item.watchlistId !== watchlistActiveGroupId) {
        return false
      }
      if (!q) return true
      return (
        item.ticker.toLowerCase().includes(q) ||
        (item.note && item.note.toLowerCase().includes(q)) ||
        item.watchlistName.toLowerCase().includes(q)
      )
    })
  }, [watchlistItems, watchlistModalSearch, watchlistActiveGroupId])

  const handleCopyTickers = async () => {
    const tickers = Array.from(new Set(filteredWatchlistItems.map((it) => it.ticker)))
    if (tickers.length === 0) return
    try {
      await navigator.clipboard.writeText(tickers.join(', '))
      setCopiedTickers(true)
      setTimeout(() => setCopiedTickers(false), 2000)
    } catch {}
  }

  // Gợi ý nhanh email khi đang gõ vào ô kích hoạt VIP
  const emailSuggestions = useMemo(() => {
    const q = vipEmail.toLowerCase().trim()
    if (!q) return []
    return users
      .filter((u) => u.email && (u.email.toLowerCase().includes(q) || u.name?.toLowerCase().includes(q)))
      .slice(0, 5)
  }, [users, vipEmail])

  // Kích hoạt hoặc thu hồi VIP nhanh cho 1 email
  const handleVipAction = async (opts: {
    email: string
    action?: 'activate' | 'revoke'
    planId?: '1_month' | '6_months' | '1_year' | 'custom'
    days?: number
  }) => {
    const cleanAccount = opts.email.trim().toLowerCase()
    if (!cleanAccount) {
      setVipFeedback({ type: 'error', text: 'Vui lòng nhập email hoặc tên tài khoản của khách hàng.' })
      return
    }

    setVipSubmitting(true)
    setVipFeedback(null)

    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch('/api/admin/vip', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          email: cleanAccount,
          action: opts.action || 'activate',
          planId: opts.planId || vipPlanId,
          days: opts.days ?? (vipPlanId === 'custom' ? Number(vipCustomDays) : undefined),
        }),
      })
      const json = await res.json()

      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Không thể cập nhật quyền VIP')
      }

      setVipFeedback({ type: 'success', text: json.message })
      if (json.user) {
        setUsers((prev) =>
          prev.map((u) =>
            u.email.toLowerCase() === cleanAccount || u.email.split('@')[0].toLowerCase() === cleanAccount
              ? {
                  ...u,
                  isVip: json.user.isVip,
                  vipPlan: json.user.plan,
                  vipUntil: json.user.vipUntil,
                }
              : u
          )
        )
      }
      // Đồng bộ lại toàn bộ danh sách từ server
      fetchAdminData()
    } catch (err: any) {
      setVipFeedback({ type: 'error', text: err.message || 'Lỗi kết nối máy chủ' })
    } finally {
      setVipSubmitting(false)
    }
  }

  // Xuất file CSV danh sách người dùng
  const handleExportUsers = () => {
    if (users.length === 0) return
    const headers = ['Email', 'Tên', 'Gói VIP', 'Hạn VIP', 'Phương thức', 'Ngày tạo', 'Hoạt động gần nhất', 'Số mã theo dõi', 'Danh sách mã']
    const rows = users.map((u) => [
      `"${u.email}"`,
      `"${u.name}"`,
      `"${u.isVip ? 'VIP' : 'Miễn phí'}"`,
      `"${u.vipUntil ? formatDate(u.vipUntil) : ''}"`,
      `"${u.provider}"`,
      `"${formatDate(u.createdAt)}"`,
      `"${formatDate(u.lastActiveAt || u.lastSignInAt)}"`,
      u.watchlistCount || 0,
      `"${(u.watchlistTickers || []).join(' ')}"`,
    ])
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `thanh_vien_dulieudautu_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // MÀN HÌNH CHỜ XÁC THỰC
  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#9EACB9]">
          <RefreshCw className="size-5 animate-spin text-emerald-400" />
          <span>Đang xác thực thông tin tài khoản...</span>
        </div>
      </div>
    )
  }

  // TRƯỜNG HỢP 1: CHƯA ĐĂNG NHẬP
  if (!currentUser) {
    return (
      <div className="container mx-auto max-w-lg px-4 py-20 text-center">
        <div className="rounded-3xl border border-white/10 bg-[#14171f] p-8 shadow-2xl">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="size-8" />
          </div>
          <h1 className="text-xl font-bold text-white">Khu Vực Quản Trị Hệ Thống</h1>
          <p className="mt-2 text-xs text-[#9EACB9] leading-relaxed">
            Trang này dành riêng cho Quản trị viên (<span className="text-emerald-400 font-mono">trungnhat232@gmail.com</span>). Vui lòng đăng nhập để tiếp tục.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-black transition-all hover:bg-emerald-400 cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              <LogIn className="size-4" />
              <span>Đăng nhập tài khoản Admin</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Home className="size-4" />
              <span>Về trang chủ</span>
            </Link>
          </div>
        </div>
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      </div>
    )
  }

  // TRƯỜNG HỢP 2: ĐÃ ĐĂNG NHẬP NHƯNG KHÔNG PHẢI ADMIN
  if (!isAdminEmail(currentUser.email)) {
    return (
      <div className="container mx-auto max-w-lg px-4 py-20 text-center">
        <div className="rounded-3xl border border-red-500/20 bg-[#14171f] p-8 shadow-2xl">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-400 border border-red-500/20">
            <Lock className="size-8" />
          </div>
          <h1 className="text-xl font-bold text-white">Truy Cập Bị Từ Chối (403)</h1>
          <p className="mt-2 text-xs text-[#9EACB9] leading-relaxed">
            Tài khoản <span className="text-white font-medium">{currentUser.email}</span> không có quyền truy cập trang quản trị này.
          </p>
          <p className="mt-1 text-[11px] text-[#9EACB9]">
            Chỉ tài khoản <span className="text-emerald-400 font-mono">trungnhat232@gmail.com</span> mới được phân quyền.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Home className="size-3.5" />
              <span>Về trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // TRƯỜNG HỢP 3: LÀ ADMIN (trungnhat232@gmail.com) -> HIỂN THỊ DASHBOARD ĐẦY ĐỦ
  const totalUsersCount = users.length
  const vipUsersCount = users.filter((u) => u.isVip && !isAdminEmail(u.email)).length
  const activeTodayUsers = users.filter((u) => u.isOnlineRecent).length
  const totalPageViews = traffic?.totalPageViews || 0
  const totalUniqueVisitors = traffic?.totalUniqueVisitors || 0
  const todayPageViews = traffic?.todayPageViews || 0
  const todayVisitors = traffic?.todayVisitors || 0
  const totalUniqueTickers = watchlistSummary?.totalUniqueTickers ?? topStocks.length
  const usersWithWatchlist = watchlistSummary?.usersWithWatchlist ?? users.filter((u) => (u.watchlistCount || 0) > 0).length
  const trafficSourceLabel =
    traffic?.source === 'upstash_redis'
      ? 'Redis bền vững'
      : traffic?.source === 'supabase_table'
      ? 'Supabase DB'
      : 'RAM tạm thời'
  const lastUpdatedLabel = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null

  return (
    <div className="min-h-screen bg-[#0e1117] pb-20 text-[#F0F3F6]">
      {/* HEADER QUẢN TRỊ */}
      <header className="border-b border-white/10 bg-[#14171f]/80 backdrop-blur-md sticky top-0 z-30">
        <div className="container mx-auto px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <ShieldCheck className="size-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold text-white">Bảng Điều Khiển Quản Trị</h1>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/30">
                    ADMIN
                  </span>
                </div>
                <p className="text-xs text-[#9EACB9]">
                  Xin chào <strong className="text-white">{currentUser.email}</strong>
                  {' • '}
                  {lastUpdatedLabel ? `Cập nhật lúc ${lastUpdatedLabel} (tự làm mới 60s)` : 'Đang đồng bộ...'}
                </p>
              </div>
            </div>

            {/* CÁC PHÍM TẮT HỮU ÍCH */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20 hover:border-emerald-500/50"
              >
                <Home className="size-3.5" />
                <span>Về trang chủ</span>
              </Link>

              <button
                type="button"
                onClick={handleTestDiscord}
                disabled={discordTesting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-300 transition-colors hover:bg-indigo-500/25 cursor-pointer disabled:opacity-50"
              >
                <Bell className={`size-3.5 ${discordTesting ? 'animate-pulse' : ''}`} />
                <span>{discordTesting ? 'Đang gửi Discord...' : 'Test Discord'}</span>
              </button>

              <button
                type="button"
                onClick={handleScanWatchlistNews}
                disabled={watchlistScanning}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/25 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className={`size-3.5 ${watchlistScanning ? 'animate-spin' : ''}`} />
                <span>{watchlistScanning ? 'Đang quét tin...' : 'Quét tin Watchlist'}</span>
              </button>

              <button
                type="button"
                onClick={fetchAdminData}
                disabled={dataLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`size-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>

              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 hover:text-emerald-400"
              >
                <span>Supabase Auth</span>
                <ExternalLink className="size-3 text-[#9EACB9]" />
              </a>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 sm:px-6 space-y-6">
        {discordFeedback && (
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-xs font-medium ${
              discordFeedback.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/40 bg-red-500/10 text-red-300'
            }`}
          >
            <span>{discordFeedback.text}</span>
            <button
              type="button"
              onClick={() => setDiscordFeedback(null)}
              className="rounded-lg p-1 hover:bg-white/10 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
        {/* THÔNG BÁO LỖI KHI TẢI DỮ LIỆU QUẢN TRỊ */}
        {(error || adminApiError) && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="size-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <h4 className="font-bold text-red-300">
                    Không thể đồng bộ dữ liệu quản trị từ máy chủ
                  </h4>
                  <p className="text-red-200/85 leading-relaxed">
                    {error || `Supabase Admin API báo lỗi: ${adminApiError}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchAdminData}
                disabled={dataLoading}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/30 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`size-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                <span>Thử lại</span>
              </button>
            </div>
          </div>
        )}

        {/* BANNER HƯỚNG DẪN NẾU CHƯA CÓ SERVICE ROLE KEY */}
        {!hasServiceRoleKey && !bannerDismissed && (
          <div className="relative rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:p-5">
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="absolute right-3 top-3 rounded-lg p-1 text-amber-400 hover:bg-amber-500/20 hover:text-white transition-colors cursor-pointer"
              title="Đóng thông báo"
            >
              <X className="size-4" />
            </button>
            <div className="flex items-start gap-3 pr-6">
              <AlertTriangle className="size-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <h4 className="font-bold text-amber-300">
                  Mẹo: Đồng bộ toàn bộ danh sách thành viên từ Supabase Auth
                </h4>
                <p className="text-amber-200/80 leading-relaxed">
                  Hiện tại hệ thống đang lấy dữ liệu qua tài khoản đã ghi nhận. Để hiển thị ngay 100% tất cả người dùng trong hệ thống Supabase (kể cả những người đã đăng nhập từ lâu), bạn chỉ cần lấy <strong>service_role key</strong> từ{' '}
                  <a
                    href="https://supabase.com/dashboard/project/pxtmuwrpuywrkclobfpa/settings/api"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-bold text-white hover:text-amber-300"
                  >
                    Supabase Project Settings → API (bấm để mở)
                  </a>{' '}
                  rồi gửi key vào chat hoặc dán vào file <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-amber-300">.env.local</code> với biến <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-amber-300">SUPABASE_SERVICE_ROLE_KEY=...</code>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* KÍCH HOẠT VIP NHANH THEO EMAIL */}
        <section className="rounded-2xl border border-amber-500/30 bg-linear-to-br from-[#191610] via-[#14171f] to-[#14171f] p-5 shadow-xl">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <Crown className="size-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Kích Hoạt VIP Nhanh Theo Email</span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                    1 CHẠM
                  </span>
                </h2>
                <p className="text-[11px] text-[#9EACB9]">
                  Nhận được tiền &quot;ting ting&quot; → nhập email khách → chọn gói → bấm Kích hoạt là xong.
                </p>
              </div>
            </div>
            <div className="text-[11px] text-amber-300/90 font-medium">
              Đang có <strong className="text-amber-300">{vipUsersCount}</strong> khách VIP hoạt động
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleVipAction({ email: vipEmail })
            }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Ô nhập email */}
              <div className="lg:col-span-5 relative">
                <input
                  ref={vipInputRef}
                  type="text"
                  required
                  list="admin-vip-user-emails"
                  value={vipEmail}
                  onChange={(e) => {
                    setVipEmail(e.target.value)
                    if (vipFeedback) setVipFeedback(null)
                  }}
                  placeholder="Nhập tên tài khoản hoặc email (VD: bigzero0149 hoặc khach@gmail.com)..."
                  className="w-full rounded-xl border border-white/15 bg-[#0e1117] px-3.5 py-2.5 text-sm text-white placeholder-[#7c8999] focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
                <datalist id="admin-vip-user-emails">
                  {users.map((u) => (
                    <option key={u.id} value={u.email}>
                      {u.name}
                    </option>
                  ))}
                </datalist>
              </div>

              {/* Chọn gói */}
              <div className="lg:col-span-4 flex flex-wrap items-center gap-1.5">
                {[
                  { id: '1_month' as const, label: '1 Tháng', sub: '95k' },
                  { id: '6_months' as const, label: '6 Tháng', sub: '495k' },
                  { id: '1_year' as const, label: '1 Năm', sub: '890k' },
                  { id: 'custom' as const, label: 'Số ngày', sub: 'Tùy chỉnh' },
                ].map((plan) => {
                  const active = vipPlanId === plan.id
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setVipPlanId(plan.id)}
                      className={`flex-1 min-w-[78px] rounded-xl border px-2.5 py-1.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm'
                          : 'border-white/10 bg-white/5 text-[#9EACB9] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className="text-[11px] font-bold leading-tight">{plan.label}</div>
                      <div className="text-[10px] opacity-80">{plan.sub}</div>
                    </button>
                  )
                })}

                {vipPlanId === 'custom' && (
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={vipCustomDays}
                    onChange={(e) => setVipCustomDays(e.target.value)}
                    placeholder="Ngày"
                    className="w-20 rounded-xl border border-amber-400/50 bg-[#0e1117] px-2.5 py-2 text-xs font-bold text-amber-300 focus:outline-none"
                  />
                )}
              </div>

              {/* Nút kích hoạt */}
              <div className="lg:col-span-3 flex gap-2">
                <button
                  type="submit"
                  disabled={vipSubmitting || !vipEmail.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-black transition-all hover:bg-amber-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-amber-500/20"
                >
                  {vipSubmitting ? (
                    <RefreshCw className="size-4 animate-spin" />
                  ) : (
                    <Zap className="size-4 fill-black" />
                  )}
                  <span>{vipSubmitting ? 'Đang kích hoạt...' : 'Kích Hoạt VIP Ngay'}</span>
                </button>
              </div>
            </div>

            {/* Gợi ý email nhanh nếu đang gõ khớp thành viên trong hệ thống */}
            {emailSuggestions.length > 0 && !users.some((u) => u.email.toLowerCase() === vipEmail.trim().toLowerCase()) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-[#9EACB9]">Chọn nhanh:</span>
                {emailSuggestions.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setVipEmail(u.email)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white hover:border-amber-400/50 hover:bg-amber-500/10 cursor-pointer transition-colors"
                  >
                    <span className="font-mono">{u.email}</span>
                    {u.isVip && <Crown className="size-3 text-amber-400" />}
                  </button>
                ))}
              </div>
            )}

            {/* Thông báo kết quả */}
            {vipFeedback && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  vipFeedback.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/30 bg-red-500/10 text-red-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  {vipFeedback.type === 'success' ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="size-4 shrink-0 text-red-400" />
                  )}
                  <span>{vipFeedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setVipFeedback(null)}
                  className="text-white/60 hover:text-white cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            <p className="text-[11px] text-[#9EACB9]">
              💡 Mẹo: Nếu khách đang mở sẵn web lúc bạn kích hoạt xong, chỉ cần nhắn khách bấm <strong className="text-white">F5 (tải lại trang)</strong> là dùng được VIP ngay. Nếu khách đang còn hạn cũ, hệ thống tự cộng dồn thêm ngày.
            </p>
          </form>
        </section>

        {/* THẺ CHỈ SỐ KPI CHÍNH */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Tổng người dùng */}
          <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9EACB9]">Tổng Thành Viên Đăng Nhập</span>
              <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <Users className="size-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white">{totalUsersCount}</span>
              <span className="text-xs text-[#9EACB9]">tài khoản</span>
            </div>
            <p className="mt-1 text-[11px] text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="size-3" />
              <span>{activeTodayUsers} người hoạt động 24h qua</span>
            </p>
          </div>

          {/* Card 2: Lượt xem trang hôm nay */}
          <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9EACB9]">Lượt Xem Trang Hôm Nay</span>
              <div className="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                <Eye className="size-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white">{todayPageViews.toLocaleString('vi-VN')}</span>
              <span className="text-xs text-[#9EACB9]">views (giờ VN)</span>
            </div>
            <p className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#9EACB9]">
              <span>
                Tổng tích lũy: <strong className="text-white">{totalPageViews.toLocaleString('vi-VN')}</strong>
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  traffic?.source === 'upstash_redis' || traffic?.source === 'supabase_table'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {trafficSourceLabel}
              </span>
            </p>
          </div>

          {/* Card 3: Khách truy cập hôm nay */}
          <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9EACB9]">Khách Truy Cập Hôm Nay</span>
              <div className="flex size-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-400">
                <TrendingUp className="size-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white">{todayVisitors.toLocaleString('vi-VN')}</span>
              <span className="text-xs text-[#9EACB9]">người</span>
            </div>
            <p className="mt-1 text-[11px] text-[#9EACB9]">
              Tổng thiết bị duy nhất: <strong className="text-white">{totalUniqueVisitors.toLocaleString('vi-VN')}</strong>
            </p>
          </div>

          {/* Card 4: Cổ phiếu được theo dõi */}
          <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9EACB9]">Cổ Phiếu Trong Danh Mục</span>
              <div className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
                <Star className="size-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white">{totalUniqueTickers}</span>
              <span className="text-xs text-[#9EACB9]">mã khác nhau</span>
            </div>
            <p className="mt-1 text-[11px] text-[#9EACB9]">
              Top:{' '}
              <strong className="text-amber-400">
                {topStocks[0] ? `${topStocks[0].ticker} (${topStocks[0].count})` : 'Chưa có'}
              </strong>
              {' • '}
              <span>{usersWithWatchlist} thành viên có DM</span>
            </p>
          </div>
        </div>

        {/* ĐIỀU HƯỚNG TABS */}
        <div className="flex border-b border-white/10">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'users'
                  ? 'border-emerald-400 text-emerald-400'
                  : 'border-transparent text-[#9EACB9] hover:text-white'
              }`}
            >
              <Users className="size-4" />
              <span>Danh Sách Người Đã Đăng Nhập ({users.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('traffic')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'traffic'
                  ? 'border-emerald-400 text-emerald-400'
                  : 'border-transparent text-[#9EACB9] hover:text-white'
              }`}
            >
              <BarChart3 className="size-4" />
              <span>Lượt Truy Cập & Các Trang Xem Nhiều</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('watchlist')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'watchlist'
                  ? 'border-emerald-400 text-emerald-400'
                  : 'border-transparent text-[#9EACB9] hover:text-white'
              }`}
            >
              <Star className="size-4" />
              <span>Cổ Phiếu Người Dùng Quan Tâm ({totalUniqueTickers})</span>
            </button>
          </div>
        </div>

        {/* NỘI DUNG TAB 1: DANH SÁCH NGƯỜI DÙNG */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* THANH TÌM KIẾM VÀ XUẤT CSV */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-md flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9EACB9]" />
                <input
                  type="text"
                  placeholder="Tìm kiếm theo email, họ tên hoặc mã cổ phiếu (vd: ABT)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#14171f] py-2 pl-9 pr-4 text-xs text-white placeholder-[#9EACB9] focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <button
                type="button"
                onClick={handleExportUsers}
                disabled={users.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                <Download className="size-3.5" />
                <span>Xuất file Excel/CSV</span>
              </button>
            </div>

            {/* BẢNG NGƯỜI DÙNG */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#14171f]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/5 text-[11px] font-semibold uppercase tracking-wider text-[#9EACB9]">
                    <tr>
                      <th className="px-4 py-3.5">Thành viên</th>
                      <th className="px-4 py-3.5">Gói tài khoản</th>
                      <th className="px-4 py-3.5">Phương thức</th>
                      <th className="px-4 py-3.5">Hoạt động gần nhất</th>
                      <th className="px-4 py-3.5">Ngày tham gia</th>
                      <th className="px-4 py-3.5 text-center">Watchlist</th>
                      <th className="px-4 py-3.5 text-right">Trạng thái</th>
                      <th className="px-4 py-3.5 text-right">Kích hoạt VIP nhanh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-[#9EACB9]">
                          {searchQuery ? 'Không tìm thấy người dùng phù hợp' : 'Chưa có thông tin người dùng'}
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((user) => {
                        const isSelf = user.email.toLowerCase() === currentUser.email?.toLowerCase()
                        const initial = (user.name || user.email).charAt(0).toUpperCase()
                        const hasVip = Boolean(user.isVip || isSelf)
                        const vipUntilLabel = user.vipUntil
                          ? new Date(user.vipUntil).toLocaleDateString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                            })
                          : null

                        return (
                          <tr key={user.id} className="hover:bg-white/[0.02] transition-colors">
                            {/* Cột 1: Thành viên */}
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-3">
                                {user.avatarUrl ? (
                                  <img
                                    src={user.avatarUrl}
                                    alt={user.name}
                                    className="size-8 rounded-full border border-white/10 object-cover"
                                  />
                                ) : (
                                  <div className="flex size-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                                    {initial}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-semibold text-white truncate max-w-[180px] sm:max-w-none">
                                      {user.name}
                                    </p>
                                    {isSelf && (
                                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
                                        BẠN (ADMIN)
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#9EACB9] font-mono truncate">{user.email}</p>
                                </div>
                              </div>
                            </td>

                            {/* Cột 2: Gói tài khoản */}
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {hasVip ? (
                                <div className="flex flex-col items-start gap-0.5">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 border border-amber-500/30">
                                    <Crown className="size-3" />
                                    {isSelf ? 'ADMIN VIP' : 'VIP'}
                                  </span>
                                  {vipUntilLabel && !isSelf && (
                                    <span className="text-[10px] text-amber-200/75">
                                      Đến {vipUntilLabel}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-[#9EACB9] border border-white/10">
                                  Miễn phí
                                </span>
                              )}
                            </td>

                            {/* Cột 3: Phương thức */}
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center rounded-lg bg-white/5 px-2 py-0.5 text-[11px] font-medium text-white border border-white/10 capitalize">
                                {user.provider || 'Google'}
                              </span>
                            </td>

                            {/* Cột 4: Hoạt động gần nhất */}
                            <td className="px-4 py-3.5">
                              {(() => {
                                const effectiveAt = user.lastActiveAt || user.lastSignInAt
                                return (
                                  <div
                                    className="flex flex-col"
                                    title={
                                      user.lastSignInAt && user.lastActiveAt && user.lastSignInAt !== user.lastActiveAt
                                        ? `Đăng nhập gần nhất: ${formatDate(user.lastSignInAt)}`
                                        : undefined
                                    }
                                  >
                                    <span className="font-medium text-white">{timeAgo(effectiveAt)}</span>
                                    <span className="text-[10px] text-[#9EACB9]">{formatDate(effectiveAt)}</span>
                                  </div>
                                )
                              })()}
                            </td>

                            {/* Cột 5: Ngày tạo */}
                            <td className="px-4 py-3.5 text-[#9EACB9]">
                              {formatDate(user.createdAt)}
                            </td>

                            {/* Cột 6: Số mã trong Watchlist */}
                            <td className="px-4 py-3.5 text-center">
                              {(user.watchlistCount || 0) > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenUserWatchlist(user)}
                                  title={
                                    user.watchlistTickers && user.watchlistTickers.length > 0
                                      ? `Bấm để xem danh mục: ${user.watchlistTickers.slice(0, 8).join(', ')}${user.watchlistTickers.length > 8 ? '...' : ''}`
                                      : 'Bấm để xem danh mục chi tiết'
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300 border border-amber-500/30 transition-all hover:bg-amber-500/25 hover:border-amber-400 hover:text-amber-200 cursor-pointer"
                                >
                                  <Eye className="size-3" />
                                  <span>{user.watchlistCount} mã</span>
                                </button>
                              ) : (
                                <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs font-medium text-[#9EACB9]/60 border border-white/10">
                                  0 mã
                                </span>
                              )}
                            </td>

                            {/* Cột 7: Trạng thái */}
                            <td className="px-4 py-3.5 text-right">
                              {user.isOnlineRecent ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/30">
                                  <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                  Gần đây
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#9EACB9]">Trước đây</span>
                              )}
                            </td>

                            {/* Cột 8: Thao tác VIP nhanh */}
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              {isSelf ? (
                                <span className="text-[11px] text-emerald-400/80 font-medium">Toàn quyền</span>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    disabled={vipSubmitting}
                                    onClick={() => handleVipAction({ email: user.email, planId: '1_month' })}
                                    title="Kích hoạt / Cộng thêm 1 tháng (95k)"
                                    className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    +1T
                                  </button>
                                  <button
                                    type="button"
                                    disabled={vipSubmitting}
                                    onClick={() => handleVipAction({ email: user.email, planId: '6_months' })}
                                    title="Kích hoạt / Cộng thêm 6 tháng (495k)"
                                    className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    +6T
                                  </button>
                                  <button
                                    type="button"
                                    disabled={vipSubmitting}
                                    onClick={() => handleVipAction({ email: user.email, planId: '1_year' })}
                                    title="Kích hoạt / Cộng thêm 1 năm (890k)"
                                    className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    +1N
                                  </button>
                                  {user.isVip && (
                                    <button
                                      type="button"
                                      disabled={vipSubmitting}
                                      onClick={() => {
                                        if (window.confirm(`Thu hồi quyền VIP của ${user.email}?`)) {
                                          handleVipAction({ email: user.email, action: 'revoke' })
                                        }
                                      }}
                                      title="Thu hồi quyền VIP"
                                      className="rounded-lg border border-red-500/30 bg-red-500/10 p-1 text-red-400 hover:bg-red-500/25 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <Ban className="size-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* NỘI DUNG TAB 2: LƯỢT TRUY CẬP (TRAFFIC & PAGES) */}
        {activeTab === 'traffic' && (
          <div className="space-y-6">
            {/* HÀNG 1: CƠ CẤU THIẾT BỊ & NGUỒN TRUY CẬP (THAY THẾ VERCEL ANALYTICS CŨ) */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Cơ cấu thiết bị (có tỷ lệ % và thanh tiến độ) */}
              <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      Cơ Cấu Thiết Bị Truy Cập
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#9EACB9]">
                      Thống kê theo lượt xem tích lũy toàn thời gian
                    </p>
                  </div>
                  <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold text-[#9EACB9] border border-white/10">
                    Toàn thời gian
                  </span>
                </div>
                {(() => {
                  const desktop = traffic?.deviceBreakdown.desktop || 0
                  const mobile = traffic?.deviceBreakdown.mobile || 0
                  const tablet = traffic?.deviceBreakdown.tablet || 0
                  const sum = Math.max(desktop + mobile + tablet, 1)
                  const rows = [
                    {
                      label: 'Máy tính (Desktop)',
                      count: desktop,
                      pct: Math.round((desktop / sum) * 100),
                      barClass: 'bg-blue-400',
                      icon: <Laptop className="size-4 text-blue-400" />,
                    },
                    {
                      label: 'Điện thoại (Mobile)',
                      count: mobile,
                      pct: Math.round((mobile / sum) * 100),
                      barClass: 'bg-emerald-400',
                      icon: <Smartphone className="size-4 text-emerald-400" />,
                    },
                    {
                      label: 'Máy tính bảng (Tablet)',
                      count: tablet,
                      pct: Math.round((tablet / sum) * 100),
                      barClass: 'bg-purple-400',
                      icon: <Tablet className="size-4 text-purple-400" />,
                    },
                  ]
                  return (
                    <div className="space-y-3.5">
                      {rows.map((r) => (
                        <div key={r.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-white">
                              {r.icon}
                              <span>{r.label}</span>
                            </span>
                            <span className="font-bold text-white">
                              {r.count.toLocaleString('vi-VN')}{' '}
                              <span className="font-normal text-[#9EACB9]">({r.pct}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                            <div
                              style={{ width: `${r.count > 0 ? Math.max(r.pct, 2) : 0}%` }}
                              className={`h-full rounded-full transition-all ${r.barClass}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>

              {/* Nguồn truy cập (Traffic Sources - lưu trực tiếp trên Redis/VPS) */}
              <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5 flex flex-col justify-between">
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <Globe className="size-4 text-emerald-400" />
                        <span>Nguồn Truy Cập (Traffic Sources)</span>
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#9EACB9]">
                        Ghi nhận nguồn khách vào web (lọc bỏ chuyển trang nội bộ &amp; Admin)
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                      VPS • {trafficSourceLabel}
                    </span>
                  </div>

                  {traffic?.topReferrers && traffic.topReferrers.length > 0 ? (
                    (() => {
                      const totalRefs = Math.max(
                        traffic.topReferrers.reduce((acc, r) => acc + r.count, 0),
                        1
                      )
                      return (
                        <div className="space-y-2.5">
                          {traffic.topReferrers.slice(0, 6).map((ref) => {
                            const pct = Math.round((ref.count / totalRefs) * 100)
                            return (
                              <div key={ref.source} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-white truncate max-w-[200px]">
                                    {ref.source === 'Direct' ? 'Truy cập trực tiếp (Direct)' : ref.source}
                                  </span>
                                  <span className="font-bold text-emerald-300">
                                    {ref.count.toLocaleString('vi-VN')}{' '}
                                    <span className="font-normal text-[#9EACB9]">({pct}%)</span>
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                                  <div
                                    style={{ width: `${Math.max(pct, 3)}%` }}
                                    className="h-full rounded-full bg-emerald-400/80"
                                  />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs text-[#9EACB9] leading-relaxed">
                      Hệ thống vừa kích hoạt bộ phân loại nguồn truy cập (<strong className="text-white">Google, Facebook, Zalo, Direct...</strong>). Số liệu sẽ tự động hiển thị ngay khi có các phiên truy cập mới của người dùng.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* HÀNG 2: XU HƯỚNG LƯỢT XEM 7 / 14 / 30 NGÀY (GIỜ VIỆT NAM UTC+7) */}
            {traffic?.dailyTrends && traffic.dailyTrends.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
                {(() => {
                  const visibleDays = traffic.dailyTrends.slice(-trendRange)
                  const maxViews = Math.max(...visibleDays.map((d) => d.views), 1)
                  const rangeViewsTotal = visibleDays.reduce((acc, d) => acc + d.views, 0)
                  const rangeVisitorsTotal = visibleDays.reduce((acc, d) => acc + d.visitors, 0)
                  const compactMode = trendRange > 7
                  return (
                    <>
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                            <Calendar className="size-4 text-blue-400" />
                            <span>Xu Hướng Lượt Xem {trendRange} Ngày Gần Nhất (Giờ Việt Nam)</span>
                          </h3>
                          <p className="mt-0.5 text-[11px] text-[#9EACB9]">
                            Tổng {trendRange} ngày: <strong className="text-white">{rangeViewsTotal.toLocaleString('vi-VN')}</strong> views •{' '}
                            <strong className="text-white">{rangeVisitorsTotal.toLocaleString('vi-VN')}</strong> lượt khách/ngày — đã loại trừ Admin, localhost &amp; bot
                          </p>
                        </div>

                        <div className="inline-flex items-center rounded-xl border border-white/10 bg-black/30 p-0.5">
                          {([7, 14, 30] as const).map((days) => (
                            <button
                              key={days}
                              type="button"
                              onClick={() => setTrendRange(days)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                trendRange === days
                                  ? 'bg-emerald-500 text-black'
                                  : 'text-[#9EACB9] hover:text-white'
                              }`}
                            >
                              {days} ngày
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="overflow-x-auto pb-1">
                        <div
                          className={`grid items-end pt-2 ${
                            trendRange === 7
                              ? 'grid-cols-7 gap-2 sm:gap-3'
                              : trendRange === 14
                              ? 'grid-cols-[repeat(14,minmax(36px,1fr))] gap-1.5 min-w-[620px]'
                              : 'grid-cols-[repeat(30,minmax(22px,1fr))] gap-1 min-w-[760px]'
                          }`}
                        >
                          {visibleDays.map((day, idx) => {
                            const heightPct = day.views > 0 ? Math.max(Math.round((day.views / maxViews) * 100), 10) : 4
                            const isToday = idx === visibleDays.length - 1
                            return (
                              <div key={day.date} className="flex flex-col items-center gap-1.5">
                                <div className={`${compactMode ? 'text-[10px]' : 'text-[11px]'} font-bold text-white`}>
                                  {day.views > 0 ? day.views.toLocaleString('vi-VN') : '0'}
                                </div>
                                <div className="flex h-28 w-full items-end justify-center rounded-lg bg-white/[0.03] p-1">
                                  <div
                                    style={{ height: `${heightPct}%` }}
                                    className={`w-full max-w-[34px] rounded-md transition-all ${
                                      isToday
                                        ? 'bg-gradient-to-t from-emerald-500 to-emerald-300'
                                        : day.views > 0
                                        ? 'bg-gradient-to-t from-blue-600/80 to-blue-400/80'
                                        : 'bg-white/10'
                                    }`}
                                    title={`Ngày ${day.date}: ${day.views} views, ${day.visitors} khách`}
                                  />
                                </div>
                                <div className="text-center leading-tight">
                                  <div
                                    className={`${compactMode ? 'text-[9px]' : 'text-[11px]'} font-semibold ${
                                      isToday ? 'text-emerald-400' : 'text-white'
                                    }`}
                                  >
                                    {compactMode ? day.date.slice(3) : day.date}
                                  </div>
                                  {!compactMode && (
                                    <div className="text-[10px] text-[#9EACB9]">{day.visitors} khách</div>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </>
                  )
                })()}
              </div>
            )}

            {/* HÀNG 3: TÁCH RIÊNG TOP TRANG TÍNH NĂNG & TOP MÃ CỔ PHIẾU ĐƯỢC SOI NHIỀU */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Top Trang Tính Năng */}
              <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <BarChart3 className="size-4 text-emerald-400" />
                    <span>Top Trang Tính Năng Được Xem Nhiều</span>
                  </h3>
                  <span className="text-[10px] text-[#9EACB9]">Toàn thời gian</span>
                </div>

                <div className="divide-y divide-white/5">
                  {traffic?.topPages && traffic.topPages.length > 0 ? (
                    (() => {
                      const maxCount = Math.max(traffic.topPages[0]?.count || 1, 1)
                      return traffic.topPages.map((page, idx) => {
                        const widthPct = Math.max(Math.round((page.count / maxCount) * 100), 6)
                        return (
                          <div key={page.path} className="py-2.5 text-xs space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-white/5 text-[11px] font-bold text-[#9EACB9]">
                                  {idx + 1}
                                </span>
                                <Link
                                  href={page.path}
                                  target="_blank"
                                  className="font-mono text-emerald-400 hover:underline truncate"
                                >
                                  {page.path}
                                </Link>
                              </div>
                              <span className="shrink-0 rounded-lg bg-white/5 px-2.5 py-0.5 font-bold text-white">
                                {page.count.toLocaleString('vi-VN')} lượt
                              </span>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-white/5">
                              <div
                                style={{ width: `${widthPct}%` }}
                                className="h-full rounded-full bg-emerald-500/50"
                              />
                            </div>
                          </div>
                        )
                      })
                    })()
                  ) : (
                    <p className="py-6 text-center text-xs text-[#9EACB9]">
                      Đang thu thập dữ liệu lượt xem các trang...
                    </p>
                  )}
                </div>
              </div>

              {/* Top Mã Cổ Phiếu Được Soi Nhiều Nhất (/stock/*) */}
              <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <TrendingUp className="size-4 text-amber-400" />
                    <span>Top Mã Cổ Phiếu Được Soi Nhiều Nhất</span>
                  </h3>
                  <span className="text-[10px] text-[#9EACB9]">Trang /stock/*</span>
                </div>

                {traffic?.topStockPages && traffic.topStockPages.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {traffic.topStockPages.map((st, idx) => (
                      <Link
                        key={st.ticker}
                        href={st.path}
                        target="_blank"
                        className="group flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.03] p-3 transition-all hover:border-amber-400/50 hover:bg-white/[0.07]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-extrabold text-white group-hover:text-amber-300">
                            {st.ticker}
                          </span>
                          <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            #{idx + 1}
                          </span>
                        </div>
                        <div className="mt-2 flex items-baseline justify-between text-[11px]">
                          <span className="text-[#9EACB9]">Lượt xem</span>
                          <span className="font-bold text-emerald-400">
                            {st.count.toLocaleString('vi-VN')}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-[#9EACB9]">
                    Chưa có lượt xem trang chi tiết mã cổ phiếu.
                  </p>
                )}
              </div>
            </div>

            {/* HÀNG 4: NHẬT KÝ LƯỢT TRUY CẬP GẦN ĐÂY */}
            <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
                <Clock className="size-4 text-blue-400" />
                <span>Lượt Truy Cập Gần Nhất (Live Stream)</span>
              </h3>

              <div className="divide-y divide-white/5">
                {traffic?.recentVisits && traffic.recentVisits.length > 0 ? (
                  traffic.recentVisits.map((visit, i) => (
                    <div key={`${visit.timestamp}-${i}`} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        {visit.device === 'mobile' ? (
                          <span title="Mobile">
                            <Smartphone className="size-3.5 text-emerald-400 shrink-0" />
                          </span>
                        ) : visit.device === 'tablet' ? (
                          <span title="Tablet">
                            <Tablet className="size-3.5 text-purple-400 shrink-0" />
                          </span>
                        ) : (
                          <span title="Desktop">
                            <Laptop className="size-3.5 text-blue-400 shrink-0" />
                          </span>
                        )}
                        <Link
                          href={visit.path}
                          target="_blank"
                          className="font-mono text-white hover:text-emerald-400 hover:underline truncate"
                        >
                          {visit.path}
                        </Link>
                        {visit.sourceLabel && (
                          <span
                            className={`hidden sm:inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium border ${
                              visit.sourceLabel === 'Google'
                                ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
                                : visit.sourceLabel === 'Facebook' || visit.sourceLabel === 'Zalo'
                                ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                                : visit.sourceLabel === 'Nội bộ'
                                ? 'border-white/10 bg-white/[0.03] text-[#9EACB9]/80'
                                : 'border-white/10 bg-white/5 text-[#9EACB9]'
                            }`}
                          >
                            {visit.sourceLabel}
                          </span>
                        )}
                      </div>
                      <span
                        className="text-[11px] text-[#9EACB9] shrink-0"
                        title={formatDate(new Date(visit.timestamp).toISOString())}
                      >
                        {timeAgo(new Date(visit.timestamp).toISOString())}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-[#9EACB9]">Chưa có lượt truy cập mới nào ghi nhận</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* NỘI DUNG TAB 3: CỔ PHIẾU ĐƯỢC THEO DÕI NHIỀU NHẤT */}
        {activeTab === 'watchlist' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Xếp Hạng Cổ Phiếu Trong Watchlist (Top {topStocks.length} / {totalUniqueTickers} mã)
                  </h3>
                  <p className="text-xs text-[#9EACB9]">
                    Những mã cổ phiếu được nhiều tài khoản bấm theo dõi nhất ({usersWithWatchlist} thành viên có danh mục, tổng {watchlistSummary?.totalSavedItems ?? 0} lượt lưu)
                  </p>
                </div>
              </div>

              {topStocks.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#9EACB9]">
                  Chưa có dữ liệu theo dõi cổ phiếu từ các tài khoản.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {topStocks.map((stock, i) => (
                    <Link
                      key={stock.ticker}
                      href={`/stock/${stock.ticker}`}
                      className="group flex flex-col justify-between rounded-xl border border-white/10 bg-white/5 p-4 transition-all hover:bg-white/10 hover:border-emerald-500/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-white group-hover:text-emerald-400">
                          {stock.ticker}
                        </span>
                        <span className="flex size-5 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-400">
                          #{i + 1}
                        </span>
                      </div>
                      <div className="mt-3 flex items-baseline justify-between text-xs">
                        <span className="text-[#9EACB9]">Người theo dõi:</span>
                        <span className="font-bold text-emerald-400">{stock.count}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* MODAL XEM CHI TIẾT WATCHLIST CỦA NGƯỜI DÙNG */}
      {selectedWatchlistUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedWatchlistUser(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#14171f] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-white/[0.02] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                {selectedWatchlistUser.avatarUrl ? (
                  <img
                    src={selectedWatchlistUser.avatarUrl}
                    alt={selectedWatchlistUser.name}
                    className="size-10 rounded-full object-cover border border-white/10 shrink-0"
                  />
                ) : (
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-sm font-bold text-emerald-400 border border-emerald-500/30">
                    {selectedWatchlistUser.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-bold text-white">
                      Danh mục của {selectedWatchlistUser.name}
                    </h3>
                    {selectedWatchlistUser.isVip && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                        <Crown className="size-2.5" />
                        VIP
                      </span>
                    )}
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300 border border-emerald-500/30">
                      {watchlistDetailLoading
                        ? `${selectedWatchlistUser.watchlistCount || 0} mã`
                        : `${watchlistItems.length} mã`}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#9EACB9]">{selectedWatchlistUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWatchlistUser(null)}
                className="rounded-lg p-1.5 text-[#9EACB9] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                title="Đóng (Esc)"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Thanh lọc & Copy nhanh */}
            {!watchlistDetailLoading && !watchlistDetailError && watchlistItems.length > 0 && (
              <div className="space-y-3 border-b border-white/10 px-5 py-3 bg-black/20">
                {watchlistGroups.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWatchlistActiveGroupId('all')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        watchlistActiveGroupId === 'all'
                          ? 'bg-emerald-500 text-black'
                          : 'bg-white/5 text-[#9EACB9] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      Tất cả ({watchlistItems.length})
                    </button>
                    {watchlistGroups.map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setWatchlistActiveGroupId(grp.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          watchlistActiveGroupId === grp.id
                            ? 'bg-emerald-500 text-black'
                            : 'bg-white/5 text-[#9EACB9] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {grp.name} ({grp.itemCount})
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#9EACB9]" />
                    <input
                      type="text"
                      value={watchlistModalSearch}
                      onChange={(e) => setWatchlistModalSearch(e.target.value)}
                      placeholder="Lọc nhanh theo mã cổ phiếu hoặc ghi chú..."
                      className="w-full rounded-lg border border-white/10 bg-[#14171f] py-1.5 pl-8 pr-3 text-xs text-white placeholder-[#9EACB9] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyTickers}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    {copiedTickers ? (
                      <>
                        <CheckCircle2 className="size-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Đã copy mã!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        <span>Copy danh sách mã</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Nội dung danh sách mã */}
            <div className="flex-1 overflow-y-auto p-5">
              {watchlistDetailLoading ? (
                <div className="flex items-center justify-center gap-2.5 py-14 text-xs text-[#9EACB9]">
                  <RefreshCw className="size-4 animate-spin text-emerald-400" />
                  <span>Đang tải danh mục của {selectedWatchlistUser.name}...</span>
                </div>
              ) : watchlistDetailError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
                  {watchlistDetailError}
                </div>
              ) : filteredWatchlistItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#9EACB9]">
                  {watchlistItems.length === 0
                    ? 'Người dùng này chưa lưu mã cổ phiếu nào trong danh mục.'
                    : 'Không tìm thấy mã nào khớp với bộ lọc.'}
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-white/5 text-[11px] font-semibold uppercase tracking-wider text-[#9EACB9]">
                      <tr>
                        <th className="px-3.5 py-2.5">Mã CK</th>
                        {watchlistGroups.length > 1 && <th className="px-3.5 py-2.5">Danh mục</th>}
                        <th className="px-3.5 py-2.5 text-right">Giá mục tiêu</th>
                        <th className="px-3.5 py-2.5">Ghi chú</th>
                        <th className="px-3.5 py-2.5 text-right">Ngày thêm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredWatchlistItems.map((item) => (
                        <tr key={item.id} className="transition-colors hover:bg-white/[0.03]">
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <Link
                              href={`/stock/${item.ticker}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300 border border-emerald-500/30 transition-colors hover:bg-emerald-500/25 hover:text-emerald-200"
                            >
                              <span>{item.ticker}</span>
                              <ExternalLink className="size-3 opacity-75" />
                            </Link>
                          </td>
                          {watchlistGroups.length > 1 && (
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-[#9EACB9] border border-white/10">
                                {item.watchlistName}
                              </span>
                            </td>
                          )}
                          <td className="px-3.5 py-2.5 text-right font-mono text-amber-300 whitespace-nowrap">
                            {item.targetPrice !== null && !Number.isNaN(item.targetPrice)
                              ? item.targetPrice.toLocaleString('vi-VN')
                              : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-[#9EACB9] max-w-[240px] truncate" title={item.note || ''}>
                            {item.note || '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-[11px] text-[#9EACB9] whitespace-nowrap">
                            {formatDate(item.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
