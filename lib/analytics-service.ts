// lib/analytics-service.ts
// Quản lý và tổng hợp dữ liệu lượt truy cập (Pageviews/Visitors), hoạt động người dùng và Watchlist
// Lưu trữ bền vững trên Upstash Redis (an toàn qua các lần restart/deploy trên VPS),
// fallback sang Supabase site_pageviews hoặc in-memory khi không có Redis.

import crypto from 'crypto'
import { Redis } from '@upstash/redis'
import { createAdminClient, hasServiceRoleKey } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { isAdminEmail, isVipUser } from '@/lib/admin-auth'

export type PageViewEntry = {
  path: string
  referrer: string
  sourceLabel?: string
  device: 'mobile' | 'desktop' | 'tablet'
  visitorHash: string
  timestamp: number
}

export type TrafficSource = 'upstash_redis' | 'supabase_table' | 'in_memory'

export type UserAdminInfo = {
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

export type WatchlistSummary = {
  totalUniqueTickers: number
  totalSavedItems: number
  usersWithWatchlist: number
  topStocks: { ticker: string; count: number }[]
}

export type AdminWatchlistItemDetail = {
  id: string
  watchlistId: string
  watchlistName: string
  ticker: string
  note: string | null
  targetPrice: number | null
  createdAt: string
}

export type AdminUserWatchlistResult = {
  watchlists: { id: string; name: string; createdAt: string; itemCount: number }[]
  items: AdminWatchlistItemDetail[]
}

// Namespace khóa Upstash Redis cho hệ thống Analytics
const REDIS_PREFIX = 'dld:analytics:v1'
const REDIS_KEYS = {
  totalViews: `${REDIS_PREFIX}:total_views`,
  totalVisitors: `${REDIS_PREFIX}:total_visitors`,
  devices: `${REDIS_PREFIX}:devices`,
  pages: `${REDIS_PREFIX}:pages`,
  referrers: `${REDIS_PREFIX}:referrers`,
  recent: `${REDIS_PREFIX}:recent`,
  userLastSeen: `${REDIS_PREFIX}:user_last_seen`,
  dayViews: (dateStr: string) => `${REDIS_PREFIX}:day:${dateStr}:views`,
  dayVisitors: (dateStr: string) => `${REDIS_PREFIX}:day:${dateStr}:visitors`,
}
const DAILY_TTL_SECONDS = 90 * 24 * 60 * 60 // Lưu lịch sử theo ngày 90 ngày

let cachedRedis: Redis | null | undefined = undefined

function getAnalyticsRedis(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (url && token) {
    cachedRedis = new Redis({ url, token })
  } else {
    cachedRedis = null
  }
  return cachedRedis
}

/**
 * Lấy chuỗi ngày YYYY-MM-DD theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7)
 */
export function getVietnamDateString(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
  } catch {
    const vnMs = date.getTime() + 7 * 60 * 60 * 1000
    return new Date(vnMs).toISOString().split('T')[0]
  }
}

/**
 * Trả về mảng N ngày gần nhất (YYYY-MM-DD) theo giờ Việt Nam, từ cũ đến mới
 */
function getPastVietnamDates(days: number): string[] {
  const result: string[] = []
  const nowMs = Date.now()
  for (let i = days - 1; i >= 0; i--) {
    result.push(getVietnamDateString(new Date(nowMs - i * 24 * 60 * 60 * 1000)))
  }
  return result
}

/**
 * Chuẩn hóa đường dẫn URL để không bị tách trùng (VD: /stock/mwg và /stock/MWG -> /stock/MWG)
 */
export function normalizeTrackedPath(rawPath: string): string {
  let clean = (rawPath || '/').split('?')[0].split('#')[0].trim()
  if (!clean.startsWith('/')) clean = '/' + clean
  // Bỏ dấu / dư ở cuối (trừ trang chủ '/')
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.replace(/\/+$/, '')
  }
  // Chuẩn hóa mã cổ phiếu /stock/<symbol> thành chữ hoa
  const stockMatch = clean.match(/^\/stock\/([a-zA-Z0-9._-]+)(.*)$/i)
  if (stockMatch) {
    clean = `/stock/${stockMatch[1].toUpperCase()}${stockMatch[2] || ''}`
  }
  return clean.slice(0, 200) || '/'
}

/**
 * Phân loại nguồn giới thiệu (Referrer) về tên gọn gàng, loại bỏ referrer nội bộ
 */
export function classifyReferrerSource(referrer?: string | null): string {
  const raw = (referrer || '').trim()
  if (!raw) return 'Direct'
  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (
      host === 'dulieudautu.com' ||
      host.endsWith('.dulieudautu.com') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    ) {
      return 'Direct'
    }
    if (host.includes('google.')) return 'Google'
    if (host.includes('facebook.com') || host === 'fb.com' || host.endsWith('.fb.com')) return 'Facebook'
    if (host.includes('zalo.me') || host.includes('zaloapp.com')) return 'Zalo'
    if (host.includes('youtube.com') || host === 'youtu.be') return 'YouTube'
    if (host === 't.me' || host.includes('telegram.')) return 'Telegram'
    if (host.includes('bing.com')) return 'Bing'
    if (host.includes('coccoc.com')) return 'Cốc Cốc'
    if (host.includes('duckduckgo.com')) return 'DuckDuckGo'
    if (host.includes('threads.net') || host.includes('threads.com')) return 'Threads'
    if (host === 'x.com' || host.includes('twitter.com') || host === 't.co') return 'X / Twitter'
    if (host.includes('linkedin.com')) return 'LinkedIn'
    if (host.includes('reddit.com')) return 'Reddit'
    return host.slice(0, 60)
  } catch {
    return 'Direct'
  }
}

// In-Memory Ring Buffer fallback (chỉ dùng khi không có cả Redis lẫn Supabase site_pageviews)
const MAX_RECENT_VIEWS = 500
const recentViewsBuffer: PageViewEntry[] = []
const dailyStatsMap = new Map<string, { views: number; visitors: Set<string> }>()
const referrerCountsMap = new Map<string, number>()
const observedUsersMap = new Map<string, UserAdminInfo>()
const inMemoryUserLastSeen = new Map<string, number>()

/**
 * Sinh mã băm ẩn danh cho khách truy cập (ổn định theo trình duyệt/thiết bị, không lưu PII)
 */
export function generateVisitorHash(
  ip: string,
  userAgent: string,
  saltScope: string,
  clientVisitorId?: string | null
): string {
  const cleanClientId =
    typeof clientVisitorId === 'string' ? clientVisitorId.trim().slice(0, 64) : ''
  const basis = cleanClientId
    ? `vid:${cleanClientId}:${saltScope}:dulieudautu_salt`
    : `ipua:${ip}:${userAgent}:${saltScope}:dulieudautu_salt`
  return crypto.createHash('sha256').update(basis).digest('hex').slice(0, 16)
}

/**
 * Ghi nhận mốc hoạt động thực tế của người dùng đã đăng nhập (kể cả khi giữ phiên cũ không đăng nhập lại)
 */
export async function recordUserActivity(userId?: string | null): Promise<void> {
  if (!userId) return
  const nowMs = Date.now()
  inMemoryUserLastSeen.set(userId, nowMs)

  const redis = getAnalyticsRedis()
  if (redis) {
    try {
      await redis.hset(REDIS_KEYS.userLastSeen, { [userId]: nowMs })
    } catch (err) {
      console.warn('[Analytics] Không thể lưu user_last_seen lên Redis:', err)
    }
  }
}

/**
 * Ghi nhận một lượt xem trang mới
 */
export async function recordPageView(params: {
  path: string
  referrer: string
  userAgent: string
  ip: string
  userEmail?: string | null
  userId?: string | null
  clientVisitorId?: string | null
  isInternalNav?: boolean
}) {
  const { path, referrer, userAgent, ip, userEmail, userId, clientVisitorId, isInternalNav } = params

  const now = new Date()
  const nowMs = now.getTime()

  // Luôn ghi nhận hoạt động của tài khoản đã đăng nhập (kể cả Admin)
  if (userId) {
    inMemoryUserLastSeen.set(userId, nowMs)
    if (userEmail) {
      const existing = observedUsersMap.get(userId)
      observedUsersMap.set(userId, {
        id: userId,
        email: userEmail,
        name: existing?.name || userEmail.split('@')[0],
        avatarUrl: existing?.avatarUrl,
        provider: existing?.provider || 'google',
        createdAt: existing?.createdAt || now.toISOString(),
        lastSignInAt: existing?.lastSignInAt || now.toISOString(),
        lastActiveAt: now.toISOString(),
        isOnlineRecent: true,
      })
    }
  }

  // Không cộng lượt lướt web của chính tài khoản Admin vào số liệu khách truy cập
  if (isAdminEmail(userEmail)) {
    if (userId) {
      await recordUserActivity(userId)
    }
    return
  }

  const cleanPath = normalizeTrackedPath(path)

  // Bỏ qua các đường dẫn nội bộ và khu vực quản trị admin
  if (
    !cleanPath ||
    cleanPath.startsWith('/_next') ||
    cleanPath.startsWith('/api') ||
    cleanPath.startsWith('/admin') ||
    cleanPath.startsWith('/favicon') ||
    cleanPath === '/robots.txt' ||
    cleanPath === '/sitemap.xml'
  ) {
    if (userId) {
      await recordUserActivity(userId)
    }
    return
  }

  const dateStr = getVietnamDateString(now)
  const isTablet = /tablet|ipad/i.test(userAgent)
  const isMobile = !isTablet && /mobile|android|iphone/i.test(userAgent)
  const device: 'mobile' | 'desktop' | 'tablet' = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop'

  const dailyVisitorHash = generateVisitorHash(ip, userAgent, dateStr, clientVisitorId)
  const lifetimeVisitorHash = generateVisitorHash(ip, userAgent, 'lifetime', clientVisitorId)
  const sourceLabel = isInternalNav ? 'Nội bộ' : classifyReferrerSource(referrer)
  const cleanExternalReferrer =
    !isInternalNav && sourceLabel !== 'Direct' ? (referrer || '').slice(0, 255) : ''

  const entry: PageViewEntry = {
    path: cleanPath,
    referrer: cleanExternalReferrer,
    sourceLabel,
    device,
    visitorHash: dailyVisitorHash,
    timestamp: nowMs,
  }

  // 1. Cập nhật In-memory fallback
  let dayStat = dailyStatsMap.get(dateStr)
  if (!dayStat) {
    dayStat = { views: 0, visitors: new Set<string>() }
    dailyStatsMap.set(dateStr, dayStat)
  }
  dayStat.views += 1
  dayStat.visitors.add(dailyVisitorHash)
  if (!isInternalNav) {
    referrerCountsMap.set(sourceLabel, (referrerCountsMap.get(sourceLabel) || 0) + 1)
  }

  recentViewsBuffer.unshift(entry)
  if (recentViewsBuffer.length > MAX_RECENT_VIEWS) {
    recentViewsBuffer.pop()
  }

  // 2. Lưu bền vững vào Upstash Redis (1 pipeline HTTP duy nhất)
  const redis = getAnalyticsRedis()
  if (redis) {
    try {
      const pipe = redis.pipeline()
      pipe.incr(REDIS_KEYS.totalViews)
      pipe.pfadd(REDIS_KEYS.totalVisitors, lifetimeVisitorHash)
      pipe.incr(REDIS_KEYS.dayViews(dateStr))
      pipe.expire(REDIS_KEYS.dayViews(dateStr), DAILY_TTL_SECONDS)
      pipe.sadd(REDIS_KEYS.dayVisitors(dateStr), dailyVisitorHash)
      pipe.expire(REDIS_KEYS.dayVisitors(dateStr), DAILY_TTL_SECONDS)
      pipe.hincrby(REDIS_KEYS.devices, device, 1)
      pipe.zincrby(REDIS_KEYS.pages, 1, cleanPath)
      if (!isInternalNav) {
        pipe.zincrby(REDIS_KEYS.referrers, 1, sourceLabel)
      }
      pipe.lpush(REDIS_KEYS.recent, JSON.stringify(entry))
      pipe.ltrim(REDIS_KEYS.recent, 0, 49)
      if (userId) {
        pipe.hset(REDIS_KEYS.userLastSeen, { [userId]: nowMs })
      }
      await pipe.exec()
      return
    } catch (err) {
      console.warn('[Analytics] Lỗi ghi Upstash Redis, thử fallback Supabase:', err)
    }
  }

  // 3. Fallback: Nếu không có Redis nhưng có bảng public.site_pageviews trên Supabase
  try {
    const adminSb = createAdminClient()
    if (adminSb) {
      await adminSb.from('site_pageviews').insert({
        path: cleanPath,
        referrer: cleanExternalReferrer || null,
        visitor_hash: dailyVisitorHash,
        device,
        created_at: now.toISOString(),
      })
    }
  } catch {}
}

/**
 * Ghi nhận hoặc cập nhật thông tin người dùng khi đăng nhập
 */
export function recordUserSession(user: {
  id: string
  email?: string | null
  user_metadata?: any
  app_metadata?: any
  created_at?: string
  last_sign_in_at?: string
}) {
  if (!user.id || !user.email) return

  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email.split('@')[0]
  const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture
  const provider = user.app_metadata?.provider || 'google'
  const nowIso = new Date().toISOString()

  observedUsersMap.set(user.id, {
    id: user.id,
    email: user.email,
    name,
    avatarUrl,
    provider,
    createdAt: user.created_at || nowIso,
    lastSignInAt: user.last_sign_in_at || nowIso,
    lastActiveAt: nowIso,
    isOnlineRecent: true,
  })
  inMemoryUserLastSeen.set(user.id, Date.now())
}

/**
 * Lấy map userId -> timestamp (ms) hoạt động gần nhất từ Upstash Redis + bộ nhớ
 */
async function getUserLastSeenMap(): Promise<Map<string, number>> {
  const result = new Map<string, number>(inMemoryUserLastSeen)
  const redis = getAnalyticsRedis()
  if (redis) {
    try {
      const raw = await redis.hgetall<Record<string, string | number>>(REDIS_KEYS.userLastSeen)
      if (raw && typeof raw === 'object') {
        for (const [uid, val] of Object.entries(raw)) {
          const ts = Number(val)
          if (!Number.isNaN(ts) && ts > 0) {
            const prev = result.get(uid) || 0
            if (ts > prev) result.set(uid, ts)
          }
        }
      }
    } catch (err) {
      console.warn('[Analytics] Không thể đọc user_last_seen từ Redis:', err)
    }
  }
  return result
}

/**
 * Lấy toàn bộ danh sách người dùng đã đăng nhập (có phân trang để không giới hạn ở 1000 user)
 */
export async function getAllUsers(): Promise<{
  users: UserAdminInfo[]
  source: 'supabase_admin_api' | 'supabase_table' | 'observed_sessions'
  hasServiceRoleKey: boolean
  adminApiError?: string | null
}> {
  const serviceKeyReady = hasServiceRoleKey()
  const adminSb = createAdminClient()
  let adminApiError: string | null = null
  const lastSeenMap = await getUserLastSeenMap()

  // 1. Lấy danh sách trực tiếp qua Supabase Auth Admin API (Đầy đủ và chính xác nhất)
  if (adminSb) {
    try {
      const allAuthUsers: any[] = []
      const perPage = 1000
      for (let page = 1; page <= 10; page++) {
        const { data, error } = await adminSb.auth.admin.listUsers({
          page,
          perPage,
        })
        if (error) {
          adminApiError = error.message || 'Lỗi truy vấn Supabase Auth Admin API'
          console.warn('[Admin Overview] listUsers error:', adminApiError)
          break
        }
        const batch = data?.users || []
        allAuthUsers.push(...batch)
        if (batch.length < perPage) break
      }

      if (allAuthUsers.length > 0) {
        const [{ data: watchlists }, { data: items }] = await Promise.all([
          adminSb.from('watchlists').select('id, user_id'),
          adminSb.from('watchlist_items').select('watchlist_id, ticker'),
        ])

        const watchlistMap = new Map<string, number>()
        const watchlistTickersMap = new Map<string, Set<string>>()
        if (watchlists && items) {
          const wlUserMap = new Map<string, string>()
          watchlists.forEach((w: any) => wlUserMap.set(w.id, w.user_id))
          items.forEach((it: any) => {
            const uid = wlUserMap.get(it.watchlist_id)
            if (uid) {
              watchlistMap.set(uid, (watchlistMap.get(uid) || 0) + 1)
              const cleanTicker = typeof it.ticker === 'string' ? it.ticker.trim().toUpperCase() : ''
              if (cleanTicker) {
                let tickerSet = watchlistTickersMap.get(uid)
                if (!tickerSet) {
                  tickerSet = new Set<string>()
                  watchlistTickersMap.set(uid, tickerSet)
                }
                tickerSet.add(cleanTicker)
              }
            }
          })
        }

        const nowMs = Date.now()
        const users: UserAdminInfo[] = allAuthUsers.map((u) => {
          const lastSignInMs = u.last_sign_in_at ? new Date(u.last_sign_in_at).getTime() : 0
          const trackedLastSeenMs = lastSeenMap.get(u.id) || 0
          const lastActiveMs = Math.max(lastSignInMs, trackedLastSeenMs)
          const lastActiveAt = lastActiveMs > 0 ? new Date(lastActiveMs).toISOString() : u.last_sign_in_at
          const isRecent = lastActiveMs > 0 && nowMs - lastActiveMs < 24 * 60 * 60 * 1000

          const vipUntil =
            u.app_metadata?.vip_until ||
            u.user_metadata?.vip_until ||
            u.app_metadata?.expires_at ||
            u.user_metadata?.expires_at ||
            null
          const vipPlan = u.app_metadata?.plan || u.user_metadata?.plan || null
          const vipSince = u.app_metadata?.vip_since || u.user_metadata?.vip_since || null

          return {
            id: u.id,
            email: u.email || '',
            name:
              u.user_metadata?.full_name ||
              u.user_metadata?.name ||
              (u.email ? u.email.split('@')[0] : 'Thành viên'),
            avatarUrl: u.user_metadata?.avatar_url || u.user_metadata?.picture,
            provider: u.app_metadata?.provider || 'google',
            createdAt: u.created_at,
            lastSignInAt: u.last_sign_in_at,
            lastActiveAt,
            watchlistCount: watchlistMap.get(u.id) || 0,
            watchlistTickers: Array.from(watchlistTickersMap.get(u.id) || []).sort(),
            isOnlineRecent: isRecent,
            isVip: isVipUser(u),
            vipPlan,
            vipUntil,
            vipSince,
          }
        })

        // Sắp xếp người hoạt động gần nhất lên đầu
        users.sort((a, b) => {
          const timeA = a.lastActiveAt
            ? new Date(a.lastActiveAt).getTime()
            : a.lastSignInAt
            ? new Date(a.lastSignInAt).getTime()
            : 0
          const timeB = b.lastActiveAt
            ? new Date(b.lastActiveAt).getTime()
            : b.lastSignInAt
            ? new Date(b.lastSignInAt).getTime()
            : 0
          return timeB - timeA
        })

        return {
          users,
          source: 'supabase_admin_api',
          hasServiceRoleKey: true,
          adminApiError: null,
        }
      }
    } catch (err: any) {
      adminApiError = err?.message || 'Exception khi gọi listUsers'
      console.warn('[Admin Overview] listUsers failed:', err)
    }
  }

  // 2. Thử truy vấn bảng public.user_profiles nếu có
  try {
    const sb = await createServerClient()
    if (sb) {
      const { data: profiles, error } = await sb
        .from('user_profiles')
        .select('*')
        .order('last_sign_in_at', { ascending: false })

      if (!error && profiles && profiles.length > 0) {
        const nowMs = Date.now()
        const users: UserAdminInfo[] = profiles.map((p: any) => {
          const lastSignInMs = p.last_sign_in_at ? new Date(p.last_sign_in_at).getTime() : 0
          const trackedLastSeenMs = lastSeenMap.get(p.id) || 0
          const lastActiveMs = Math.max(lastSignInMs, trackedLastSeenMs)
          return {
            id: p.id,
            email: p.email,
            name: p.full_name || p.email?.split('@')[0],
            avatarUrl: p.avatar_url,
            provider: p.provider || 'google',
            createdAt: p.created_at,
            lastSignInAt: p.last_sign_in_at,
            lastActiveAt: lastActiveMs > 0 ? new Date(lastActiveMs).toISOString() : p.last_sign_in_at,
            watchlistCount: 0,
            isOnlineRecent: lastActiveMs > 0 && nowMs - lastActiveMs < 86400000,
          }
        })

        return {
          users,
          source: 'supabase_table',
          hasServiceRoleKey: serviceKeyReady,
          adminApiError,
        }
      }
    }
  } catch {}

  // 3. Fallback: Danh sách ghi nhận qua session bộ nhớ
  const fallbackUsers = Array.from(observedUsersMap.values())
  fallbackUsers.sort((a, b) => {
    const timeA = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0
    const timeB = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0
    return timeB - timeA
  })

  return {
    users: fallbackUsers,
    source: 'observed_sessions',
    hasServiceRoleKey: serviceKeyReady,
    adminApiError,
  }
}

/**
 * Tách danh sách đường dẫn thành 2 nhóm: Trang tính năng & Trang mã cổ phiếu (/stock/*)
 */
function splitPagesAndStocks(entries: { path: string; count: number }[]): {
  topPages: { path: string; count: number }[]
  topStockPages: { ticker: string; path: string; count: number }[]
} {
  const featureMap = new Map<string, number>()
  const stockMap = new Map<string, number>()

  for (const { path, count } of entries) {
    if (!path || count <= 0) continue
    const normalized = normalizeTrackedPath(path)
    const stockMatch = normalized.match(/^\/stock\/([A-Z0-9._-]+)$/)
    if (stockMatch) {
      const ticker = stockMatch[1]
      stockMap.set(ticker, (stockMap.get(ticker) || 0) + count)
    } else {
      featureMap.set(normalized, (featureMap.get(normalized) || 0) + count)
    }
  }

  const topPages = Array.from(featureMap.entries())
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)

  const topStockPages = Array.from(stockMap.entries())
    .map(([ticker, count]) => ({ ticker, path: `/stock/${ticker}`, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15)

  return { topPages, topStockPages }
}

/**
 * Lấy thống kê tổng quan về Lượt truy cập (Traffic & Pageviews) theo giờ Việt Nam (UTC+7)
 */
export async function getTrafficOverview(): Promise<{
  source: TrafficSource
  totalPageViews: number
  totalUniqueVisitors: number
  todayPageViews: number
  todayVisitors: number
  deviceBreakdown: { desktop: number; mobile: number; tablet: number }
  topPages: { path: string; count: number }[]
  topStockPages: { ticker: string; path: string; count: number }[]
  topReferrers: { source: string; count: number }[]
  dailyTrends: { date: string; views: number; visitors: number }[]
  recentVisits: PageViewEntry[]
}> {
  const past30Dates = getPastVietnamDates(30)
  const todayStr = past30Dates[past30Dates.length - 1]

  // 1. Ưu tiên đọc từ Upstash Redis (bền vững trên VPS)
  const redis = getAnalyticsRedis()
  if (redis) {
    try {
      const pipe = redis.pipeline()
      pipe.get(REDIS_KEYS.totalViews)
      pipe.pfcount(REDIS_KEYS.totalVisitors)
      pipe.hgetall(REDIS_KEYS.devices)
      pipe.zrange(REDIS_KEYS.pages, 0, 299, { rev: true, withScores: true })
      pipe.zrange(REDIS_KEYS.referrers, 0, 14, { rev: true, withScores: true })
      pipe.lrange(REDIS_KEYS.recent, 0, 29)
      for (const d of past30Dates) {
        pipe.get(REDIS_KEYS.dayViews(d))
        pipe.scard(REDIS_KEYS.dayVisitors(d))
      }

      const results = await pipe.exec()

      const totalPageViews = Number(results[0] || 0)
      const totalUniqueVisitors = Number(results[1] || 0)
      const devicesRaw = (results[2] || {}) as Record<string, string | number>
      const pagesRaw = (results[3] || []) as (string | number)[]
      const referrersRaw = (results[4] || []) as (string | number)[]
      const recentRaw = (results[5] || []) as (string | PageViewEntry)[]

      const desktop = Number(devicesRaw?.desktop || 0)
      const mobile = Number(devicesRaw?.mobile || 0)
      const tablet = Number(devicesRaw?.tablet || 0)

      // Parse toàn bộ đường dẫn để tách riêng Trang tính năng & Cổ phiếu
      const allPageEntries: { path: string; count: number }[] = []
      for (let i = 0; i < pagesRaw.length; i += 2) {
        const pathVal = String(pagesRaw[i] || '')
        const scoreVal = Number(pagesRaw[i + 1] || 0)
        if (pathVal && scoreVal > 0) {
          allPageEntries.push({ path: pathVal, count: scoreVal })
        }
      }
      const { topPages, topStockPages } = splitPagesAndStocks(allPageEntries)

      // Parse topReferrers
      const topReferrers: { source: string; count: number }[] = []
      for (let i = 0; i < referrersRaw.length; i += 2) {
        const src = String(referrersRaw[i] || '')
        const scoreVal = Number(referrersRaw[i + 1] || 0)
        if (src && scoreVal > 0) {
          topReferrers.push({ source: src, count: scoreVal })
        }
      }

      // Parse recentVisits
      const recentVisits: PageViewEntry[] = []
      for (const item of recentRaw) {
        try {
          const parsed = typeof item === 'string' ? JSON.parse(item) : item
          if (parsed && typeof parsed.path === 'string') {
            const label = parsed.sourceLabel || classifyReferrerSource(parsed.referrer)
            recentVisits.push({
              path: normalizeTrackedPath(parsed.path),
              referrer: parsed.referrer || '',
              sourceLabel: label,
              device: parsed.device || 'desktop',
              visitorHash: parsed.visitorHash || '',
              timestamp: Number(parsed.timestamp || Date.now()),
            })
          }
        } catch {}
      }

      // Parse dailyTrends (30 ngày gần nhất theo giờ Việt Nam)
      const dailyTrends: { date: string; views: number; visitors: number }[] = []
      let todayPageViews = 0
      let todayVisitors = 0

      for (let i = 0; i < past30Dates.length; i++) {
        const dateStr = past30Dates[i]
        const baseIdx = 6 + i * 2
        const views = Number(results[baseIdx] || 0)
        const visitors = Number(results[baseIdx + 1] || 0)
        dailyTrends.push({
          date: dateStr.slice(5), // MM-DD
          views,
          visitors,
        })
        if (dateStr === todayStr) {
          todayPageViews = views
          todayVisitors = visitors
        }
      }

      return {
        source: 'upstash_redis',
        totalPageViews,
        totalUniqueVisitors,
        todayPageViews,
        todayVisitors,
        deviceBreakdown: { desktop, mobile, tablet },
        topPages,
        topStockPages,
        topReferrers,
        dailyTrends,
        recentVisits,
      }
    } catch (err) {
      console.warn('[Analytics] Lỗi đọc Upstash Redis, thử fallback:', err)
    }
  }

  // 2. Fallback: Thử truy vấn từ bảng Supabase site_pageviews nếu có
  try {
    const adminSb = createAdminClient()
    if (adminSb) {
      const [{ count: exactTotal }, { data: dbViews, error }] = await Promise.all([
        adminSb.from('site_pageviews').select('*', { count: 'exact', head: true }),
        adminSb
          .from('site_pageviews')
          .select('path, referrer, device, visitor_hash, created_at')
          .order('created_at', { ascending: false })
          .limit(5000),
      ])

      if (!error && dbViews && dbViews.length > 0) {
        const dbPathCount = new Map<string, number>()
        const dbRefCount = new Map<string, number>()
        let dbDesktop = 0
        let dbMobile = 0
        let dbTablet = 0
        const dbUniqueVisitors = new Set<string>()
        const dbTodayVisitors = new Set<string>()
        let dbTodayViews = 0

        const past30DaysMap = new Map<string, { views: number; visitors: Set<string> }>()
        past30Dates.forEach((d) => past30DaysMap.set(d, { views: 0, visitors: new Set() }))

        dbViews.forEach((row: any) => {
          const p = normalizeTrackedPath(row.path || '/')
          dbPathCount.set(p, (dbPathCount.get(p) || 0) + 1)
          const src = classifyReferrerSource(row.referrer)
          dbRefCount.set(src, (dbRefCount.get(src) || 0) + 1)

          if (row.device === 'desktop') dbDesktop++
          else if (row.device === 'mobile') dbMobile++
          else dbTablet++

          if (row.visitor_hash) dbUniqueVisitors.add(row.visitor_hash)

          const rowDate = row.created_at
            ? getVietnamDateString(new Date(row.created_at))
            : ''
          if (rowDate === todayStr) {
            dbTodayViews++
            if (row.visitor_hash) dbTodayVisitors.add(row.visitor_hash)
          }

          const daySlot = past30DaysMap.get(rowDate)
          if (daySlot) {
            daySlot.views++
            if (row.visitor_hash) daySlot.visitors.add(row.visitor_hash)
          }
        })

        const { topPages, topStockPages } = splitPagesAndStocks(
          Array.from(dbPathCount.entries()).map(([path, count]) => ({ path, count }))
        )

        const topReferrers = Array.from(dbRefCount.entries())
          .map(([source, count]) => ({ source, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)

        const dailyTrends = Array.from(past30DaysMap.entries()).map(([dateStr, slot]) => ({
          date: dateStr.slice(5),
          views: slot.views,
          visitors: slot.visitors.size,
        }))

        const recentVisits: PageViewEntry[] = dbViews.slice(0, 30).map((r: any) => ({
          path: normalizeTrackedPath(r.path || '/'),
          referrer: r.referrer || '',
          sourceLabel: classifyReferrerSource(r.referrer),
          device: (r.device as any) || 'desktop',
          visitorHash: r.visitor_hash || '',
          timestamp: new Date(r.created_at).getTime(),
        }))

        return {
          source: 'supabase_table',
          totalPageViews: exactTotal ?? dbViews.length,
          totalUniqueVisitors: dbUniqueVisitors.size,
          todayPageViews: dbTodayViews,
          todayVisitors: dbTodayVisitors.size,
          deviceBreakdown: { desktop: dbDesktop, mobile: dbMobile, tablet: dbTablet },
          topPages,
          topStockPages,
          topReferrers,
          dailyTrends,
          recentVisits,
        }
      }
    }
  } catch {}

  // 3. Fallback cuối: Thống kê từ bộ nhớ tạm in-memory
  const todayStat = dailyStatsMap.get(todayStr)
  const pathCountMap = new Map<string, number>()
  let desktopCount = 0
  let mobileCount = 0
  let tabletCount = 0

  recentViewsBuffer.forEach((entry) => {
    pathCountMap.set(entry.path, (pathCountMap.get(entry.path) || 0) + 1)
    if (entry.device === 'desktop') desktopCount++
    else if (entry.device === 'mobile') mobileCount++
    else tabletCount++
  })

  const { topPages, topStockPages } = splitPagesAndStocks(
    Array.from(pathCountMap.entries()).map(([path, count]) => ({ path, count }))
  )

  const topReferrers = Array.from(referrerCountsMap.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  const dailyTrends = past30Dates.map((dateStr) => {
    const stat = dailyStatsMap.get(dateStr)
    return {
      date: dateStr.slice(5),
      views: stat?.views || 0,
      visitors: stat?.visitors ? stat.visitors.size : 0,
    }
  })

  let totalPageViews = 0
  const allUniqueVisitors = new Set<string>()
  dailyStatsMap.forEach((stat) => {
    totalPageViews += stat.views
    stat.visitors.forEach((v) => allUniqueVisitors.add(v))
  })

  return {
    source: 'in_memory',
    totalPageViews: Math.max(totalPageViews, recentViewsBuffer.length),
    totalUniqueVisitors: allUniqueVisitors.size,
    todayPageViews: todayStat?.views || 0,
    todayVisitors: todayStat?.visitors ? todayStat.visitors.size : 0,
    deviceBreakdown: {
      desktop: desktopCount,
      mobile: mobileCount,
      tablet: tabletCount,
    },
    topPages,
    topStockPages,
    topReferrers,
    dailyTrends,
    recentVisits: recentViewsBuffer.slice(0, 30),
  }
}

/**
 * Thống kê tổng quan Watchlist toàn hệ thống (đếm theo người dùng duy nhất cho từng mã)
 */
export async function getWatchlistSummary(): Promise<WatchlistSummary> {
  try {
    const adminSb = createAdminClient()
    const sb = adminSb || (await createServerClient())

    if (!sb) {
      return { totalUniqueTickers: 0, totalSavedItems: 0, usersWithWatchlist: 0, topStocks: [] }
    }

    const [{ data: watchlists }, { data: items, error }] = await Promise.all([
      sb.from('watchlists').select('id, user_id'),
      sb.from('watchlist_items').select('watchlist_id, ticker'),
    ])

    if (error || !items) {
      return { totalUniqueTickers: 0, totalSavedItems: 0, usersWithWatchlist: 0, topStocks: [] }
    }

    const wlUserMap = new Map<string, string>()
    ;(watchlists || []).forEach((w: any) => {
      if (w.id && w.user_id) wlUserMap.set(w.id, w.user_id)
    })

    const tickerUsersMap = new Map<string, Set<string>>()
    const activeUsersSet = new Set<string>()
    let totalSavedItems = 0

    items.forEach((item: { watchlist_id?: string; ticker?: string }) => {
      const t = item.ticker?.trim().toUpperCase()
      if (!t) return
      totalSavedItems += 1

      const uid = item.watchlist_id ? wlUserMap.get(item.watchlist_id) : undefined
      if (uid) activeUsersSet.add(uid)

      let userSet = tickerUsersMap.get(t)
      if (!userSet) {
        userSet = new Set<string>()
        tickerUsersMap.set(t, userSet)
      }
      userSet.add(uid || item.watchlist_id || `row_${totalSavedItems}`)
    })

    const topStocks = Array.from(tickerUsersMap.entries())
      .map(([ticker, userSet]) => ({ ticker, count: userSet.size }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.ticker.localeCompare(b.ticker)))
      .slice(0, 20)

    return {
      totalUniqueTickers: tickerUsersMap.size,
      totalSavedItems,
      usersWithWatchlist: activeUsersSet.size,
      topStocks,
    }
  } catch {
    return { totalUniqueTickers: 0, totalSavedItems: 0, usersWithWatchlist: 0, topStocks: [] }
  }
}

/**
 * Thống kê top cổ phiếu được lưu vào Watchlists nhiều nhất (giữ tương thích ngược)
 */
export async function getTopWatchlistStocks(): Promise<{ ticker: string; count: number }[]> {
  const summary = await getWatchlistSummary()
  return summary.topStocks
}

/**
 * Lấy chi tiết danh mục Watchlist của một người dùng cụ thể (dành cho Admin)
 */
export async function getUserWatchlistDetails(userId: string): Promise<AdminUserWatchlistResult> {
  const adminSb = createAdminClient()
  if (!adminSb) {
    throw new Error('Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY để đọc danh mục người dùng.')
  }

  const { data: watchlists, error: wlErr } = await adminSb
    .from('watchlists')
    .select('id, name, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  if (wlErr) {
    throw new Error(`Không thể tải danh mục: ${wlErr.message}`)
  }

  if (!watchlists || watchlists.length === 0) {
    return { watchlists: [], items: [] }
  }

  const watchlistIds = watchlists.map((w: any) => w.id)
  const wlNameMap = new Map<string, string>()
  watchlists.forEach((w: any) => wlNameMap.set(w.id, w.name || 'Mặc định'))

  const { data: items, error: itemsErr } = await adminSb
    .from('watchlist_items')
    .select('id, watchlist_id, ticker, note, target_price, created_at')
    .in('watchlist_id', watchlistIds)
    .order('created_at', { ascending: false })

  if (itemsErr) {
    throw new Error(`Không thể tải chi tiết mã cổ phiếu: ${itemsErr.message}`)
  }

  const countByWl = new Map<string, number>()
  const mappedItems: AdminWatchlistItemDetail[] = (items || []).map((it: any) => {
    countByWl.set(it.watchlist_id, (countByWl.get(it.watchlist_id) || 0) + 1)
    return {
      id: it.id,
      watchlistId: it.watchlist_id,
      watchlistName: wlNameMap.get(it.watchlist_id) || 'Mặc định',
      ticker: String(it.ticker || '').trim().toUpperCase(),
      note: it.note ?? null,
      targetPrice: typeof it.target_price === 'number' ? it.target_price : it.target_price ? Number(it.target_price) : null,
      createdAt: it.created_at,
    }
  })

  return {
    watchlists: watchlists.map((w: any) => ({
      id: w.id,
      name: w.name || 'Mặc định',
      createdAt: w.created_at,
      itemCount: countByWl.get(w.id) || 0,
    })),
    items: mappedItems,
  }
}
