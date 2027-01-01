import crypto from 'node:crypto'

export const GOOGLE_OAUTH_COOKIE_NAME = 'google_oauth_tx'

export type GoogleOAuthTransaction = {
  state: string
  nonce: string
  redirectUri: string
  next: string
}

/**
 * Xác định origin công khai (hỗ trợ cả localhost và Vercel reverse proxy).
 */
export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url)
  if (process.env.NODE_ENV === 'development') {
    return url.origin
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || request.headers.get('host') || url.host
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1')
  const proto = forwardedProto || (isLocal ? 'http' : 'https')

  return `${proto}://${host}`
}

/**
 * Chỉ cho phép điều hướng về đường dẫn nội bộ hợp lệ để tránh Open Redirect
 * (chặn //evil.com, /\evil.com, @evil.com, control chars).
 */
export function sanitizeNextPath(next: string | null | undefined, fallback = '/danh-muc'): string {
  if (!next || typeof next !== 'string') return fallback
  const trimmed = next.trim()
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return fallback
  }
  try {
    const parsed = new URL(trimmed, 'https://internal.invalid')
    if (parsed.origin !== 'https://internal.invalid') {
      return fallback
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}

export function createOAuthChallenge() {
  const state = crypto.randomBytes(24).toString('hex')
  const rawNonce = crypto.randomBytes(32).toString('hex')
  const hashedNonce = crypto.createHash('sha256').update(rawNonce).digest('hex')
  return { state, rawNonce, hashedNonce }
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}
