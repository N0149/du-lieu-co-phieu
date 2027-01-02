import crypto from 'node:crypto'
import { createServerClient } from '@supabase/ssr'
import type { User } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

function cleanSupabaseUrl(url: string | undefined): string | null {
  if (!url) return null
  return url.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
}

// ─── RAM Auth Verification Cache cho VPS (TTL 60s theo SHA-256 của session cookie / Bearer token) ───
// - Guest không có cookie `sb-` và không có Bearer token -> trả null trong 0.01ms (không gọi mạng Supabase).
// - User đăng nhập: gộp request đồng thời (in-flight coalescing) & cache 60s -> giảm latency API từ ~300ms xuống ~1ms.
// - Khi logout hoặc refreshSession() (nâng VIP), token đổi -> hash đổi -> tự động cache miss tức thì.
const AUTH_CACHE_TTL_MS = 60_000
const AUTH_CACHE_MAX_ENTRIES = 2000

const globalForSupabaseAuth = globalThis as unknown as {
  __verifiedUserCache?: Map<string, { user: User | null; expiresAt: number }>
  __inFlightVerify?: Map<string, Promise<User | null>>
}

if (!globalForSupabaseAuth.__verifiedUserCache) {
  globalForSupabaseAuth.__verifiedUserCache = new Map()
}
if (!globalForSupabaseAuth.__inFlightVerify) {
  globalForSupabaseAuth.__inFlightVerify = new Map()
}

const verifiedUserCache = globalForSupabaseAuth.__verifiedUserCache
const inFlightVerify = globalForSupabaseAuth.__inFlightVerify

function hashCredential(prefix: string, raw: string): string {
  const digest = crypto.createHash('sha256').update(raw).digest('base64url')
  return `${prefix}:${digest}`
}

function getCachedUser(key: string): { hit: true; user: User | null } | { hit: false } {
  const entry = verifiedUserCache.get(key)
  if (!entry) return { hit: false }
  if (entry.expiresAt <= Date.now()) {
    verifiedUserCache.delete(key)
    return { hit: false }
  }
  return { hit: true, user: entry.user }
}

function setCachedUser(key: string, user: User | null) {
  if (verifiedUserCache.size >= AUTH_CACHE_MAX_ENTRIES) {
    const firstKey = verifiedUserCache.keys().next().value
    if (firstKey) verifiedUserCache.delete(firstKey)
  }
  // Cache kết quả null ngắn hơn (15s) phòng trường hợp token lỗi tạm thời
  const ttl = user ? AUTH_CACHE_TTL_MS : 15_000
  verifiedUserCache.set(key, { user, expiresAt: Date.now() + ttl })
}

function buildCookieFingerprint(allCookies: { name: string; value: string }[]): string | null {
  const sbCookies = allCookies
    .filter((c) => c.name.startsWith('sb-') && c.name.includes('auth-token') && c.value)
    .sort((a, b) => a.name.localeCompare(b.name))
  if (sbCookies.length === 0) return null
  return sbCookies.map((c) => `${c.name}=${c.value}`).join(';')
}

export async function createClient() {
  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return null
  }

  const cookieStore = await cookies()

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // Server Component gọi set cookie sẽ bị ignore, route handler/action thì ghi bình thường
        }
      },
    },
  })
}

async function resolveCachedUser(
  cacheKey: string,
  verifier: () => Promise<User | null>
): Promise<User | null> {
  const cached = getCachedUser(cacheKey)
  if (cached.hit) return cached.user

  const existing = inFlightVerify.get(cacheKey)
  if (existing) return existing

  const task = verifier()
    .then((user) => {
      setCachedUser(cacheKey, user)
      return user
    })
    .catch(() => null)
    .finally(() => {
      if (inFlightVerify.get(cacheKey) === task) {
        inFlightVerify.delete(cacheKey)
      }
    })

  inFlightVerify.set(cacheKey, task)
  return task
}

/**
 * Lấy user đang đăng nhập từ Bearer token hoặc cookie SSR (có RAM cache 60s + 0ms fast-path cho Guest).
 */
export async function getRequestSupabaseUser(request?: Request) {
  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) {
    return { supabase: null, user: null, error: 'Supabase chưa được cấu hình biến môi trường.' }
  }

  const authHeader =
    request?.headers.get('authorization') || request?.headers.get('Authorization') || ''
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''

  const cookieStore = await cookies()
  const cookieFp = buildCookieFingerprint(cookieStore.getAll())

  // Fast-path 0ms cho Guest không có cả Bearer token lẫn Supabase cookie
  if (!bearerToken && !cookieFp) {
    return { supabase: null, user: null, error: 'Vui lòng đăng nhập.' }
  }

  // Kiểm tra cache RAM trước khi phải khởi tạo client + gọi mạng Supabase
  if (bearerToken) {
    const tokenKey = hashCredential('bearer', bearerToken)
    const cached = getCachedUser(tokenKey)
    if (cached.hit && cached.user) {
      const supabase = await createClient()
      return { supabase, user: cached.user, error: null }
    }
  }
  if (cookieFp) {
    const cookieKey = hashCredential('cookie', cookieFp)
    const cached = getCachedUser(cookieKey)
    if (cached.hit && cached.user) {
      const supabase = await createClient()
      return { supabase, user: cached.user, error: null }
    }
  }

  const supabase = await createClient()
  if (!supabase) {
    return { supabase: null, user: null, error: 'Supabase chưa được cấu hình biến môi trường.' }
  }

  // 1. Ưu tiên Bearer token nếu client gửi trực tiếp
  if (bearerToken) {
    const tokenKey = hashCredential('bearer', bearerToken)
    const tokenUser = await resolveCachedUser(tokenKey, async () => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(bearerToken)
      return !error && user ? user : null
    })
    if (tokenUser) {
      return { supabase, user: tokenUser, error: null }
    }
  }

  // 2. Xác thực qua Supabase Session Cookie
  if (cookieFp) {
    const cookieKey = hashCredential('cookie', cookieFp)
    const cookieUser = await resolveCachedUser(cookieKey, async () => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser()
      return !error && user ? user : null
    })
    if (cookieUser) {
      return { supabase, user: cookieUser, error: null }
    }
  }

  return {
    supabase,
    user: null,
    error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
  }
}
