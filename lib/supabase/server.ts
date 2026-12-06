import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

function cleanSupabaseUrl(url: string | undefined): string | null {
  if (!url) return null
  return url.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
}

export async function createClient() {
  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return null
  }

  const cookieStore = await cookies()

  return createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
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
    }
  )
}

/**
 * Lấy user đang đăng nhập từ cookie SSR, nếu chưa có thì fallback sang header Authorization Bearer token.
 */
export async function getRequestSupabaseUser(request?: Request) {
  const supabase = await createClient()
  if (!supabase) {
    return { supabase: null, user: null, error: 'Supabase chưa được cấu hình biến môi trường.' }
  }

  const {
    data: { user: cookieUser },
    error: cookieErr,
  } = await supabase.auth.getUser()

  if (cookieUser) {
    return { supabase, user: cookieUser, error: null }
  }

  const authHeader = request?.headers.get('authorization') || ''
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) {
      const {
        data: { user: tokenUser },
        error: tokenErr,
      } = await supabase.auth.getUser(token)

      if (tokenUser) {
        return { supabase, user: tokenUser, error: null }
      }
      return {
        supabase,
        user: null,
        error: tokenErr?.message || cookieErr?.message || 'Phiên đăng nhập không hợp lệ.',
      }
    }
  }

  return {
    supabase,
    user: null,
    error: cookieErr?.message || 'Vui lòng đăng nhập.',
  }
}
