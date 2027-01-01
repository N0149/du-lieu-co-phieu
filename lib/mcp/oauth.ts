import crypto from 'node:crypto'

let devFallbackMcpSecret: string | null = null

/**
 * Lấy khóa bí mật ký OAuth code/token (fail-closed trên Production, tuyệt đối không hardcode secret).
 */
function getMcpSecret(): string {
  const secret = (process.env.MCP_AUTH_SECRET || process.env.SUPABASE_JWT_SECRET || '').trim()
  if (secret) return secret

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '[OAuth Security] Thiếu biến môi trường MCP_AUTH_SECRET (hoặc SUPABASE_JWT_SECRET) trên Production!'
    )
  }

  if (!devFallbackMcpSecret) {
    devFallbackMcpSecret = crypto.randomBytes(32).toString('hex')
    console.warn('[OAuth Dev] Đang dùng khóa tạm ngẫu nhiên cho MCP OAuth ở môi trường local dev.')
  }
  return devFallbackMcpSecret
}

/** So sánh chuỗi theo thời gian hằng (constant-time) chống timing attack */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export interface RegisteredClient {
  client_id: string
  client_name: string
  redirect_uris: string[]
  created_at: number
}

const PREAPPROVED_CLIENT_IDS = new Set([
  'gemini-web-client',
  'claude-web-client',
  'chatgpt-web-client',
])

const MAX_DYNAMIC_CLIENTS = 500
const MAX_USED_CODES = 5000

// In-memory cache for dynamic clients (plus pre-approved known clients like Gemini, Claude, ChatGPT)
const KNOWN_CLIENTS: Map<string, RegisteredClient> = new Map([
  [
    'gemini-web-client',
    {
      client_id: 'gemini-web-client',
      client_name: 'Google Gemini Web',
      redirect_uris: ['https://gemini.google.com/oauth/callback', 'https://gemini.google.com'],
      created_at: Date.now(),
    },
  ],
  [
    'claude-web-client',
    {
      client_id: 'claude-web-client',
      client_name: 'Anthropic Claude',
      redirect_uris: ['https://claude.ai/oauth/callback', 'https://claude.ai/api/mcp/auth_callback', 'https://claude.ai'],
      created_at: Date.now(),
    },
  ],
  [
    'chatgpt-web-client',
    {
      client_id: 'chatgpt-web-client',
      client_name: 'OpenAI ChatGPT',
      redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect', 'https://chatgpt.com'],
      created_at: Date.now(),
    },
  ],
])

// Theo dõi authorization code đã dùng để chống replay attack (single-use theo RFC 6749 §4.1.2)
const USED_AUTH_CODES = new Map<string, number>()

// Whitelist domain AI tin cậy cho trường hợp dynamic client bị mất cache sau khi restart VPS
const TRUSTED_REDIRECT_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  'claude.ai',
  'chatgpt.com',
  'chat.openai.com',
  'gemini.google.com',
  'aistudio.google.com',
  'assistant.google.com',
  'grok.com',
  'x.ai',
  'perplexity.ai',
  'vscode.dev',
  'insiders.vscode.dev',
  'cursor.com',
  'cursor.sh',
  'dulieudautu.com',
  'www.dulieudautu.com',
])

export function isTrustedRedirectHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (TRUSTED_REDIRECT_HOSTS.has(h)) return true
  if (
    h.endsWith('.claude.ai') ||
    h.endsWith('.anthropic.com') ||
    h.endsWith('.openai.com') ||
    h.endsWith('.chatgpt.com') ||
    h.endsWith('.google.com') ||
    h.endsWith('.grok.com') ||
    h.endsWith('.x.ai') ||
    h.endsWith('.perplexity.ai') ||
    h.endsWith('.cursor.com') ||
    h.endsWith('.cursor.sh') ||
    h.endsWith('.windsurf.com') ||
    h.endsWith('.codeium.com') ||
    h.endsWith('.dulieudautu.com')
  ) {
    return true
  }
  return false
}

export function isValidRedirectUriSyntax(uri: string): boolean {
  if (!uri || uri.length > 512) return false
  try {
    const parsed = new URL(uri)
    if (parsed.username || parsed.password || parsed.hash) return false
    if (parsed.protocol === 'https:') return true
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true
    }
    return false
  } catch {
    return false
  }
}

/**
 * Kiểm tra redirect_uri hợp lệ để ĐĂNG KÝ động (/oauth/register):
 * - Phải đúng cú pháp HTTPS (hoặc http://localhost / 127.0.0.1)
 * - Hostname BẮT BUỘC thuộc danh sách nền tảng AI tin cậy (chặn kẻ tấn công tự đăng ký domain độc hại)
 */
export function isAllowedRegistrationRedirectUri(uri: string): boolean {
  if (!isValidRedirectUriSyntax(uri)) return false
  try {
    const parsed = new URL(uri)
    return isTrustedRedirectHost(parsed.hostname)
  } catch {
    return false
  }
}

function normalizeCallbackPath(pathname: string): string {
  if (!pathname || pathname === '/') return '/'
  return pathname.replace(/\/+$/, '') || '/'
}

function isMatchingRegisteredUri(target: URL, allowedRaw: string, isPreapproved: boolean): boolean {
  try {
    const allowed = new URL(allowedRaw)
    if (target.protocol !== allowed.protocol) return false

    // Với các pre-approved client chính thức (Gemini/Claude/ChatGPT), khớp chính xác origin tin cậy
    if (isPreapproved) {
      return target.origin === allowed.origin
    }

    // Với localhost/127.0.0.1: RFC 8252 §7.3 cho phép đổi port động, vẫn bắt khớp hostname + pathname
    const isLoopback =
      (target.hostname === 'localhost' || target.hostname === '127.0.0.1') &&
      target.hostname === allowed.hostname
    if (isLoopback) {
      return normalizeCallbackPath(target.pathname) === normalizeCallbackPath(allowed.pathname)
    }

    // Với dynamic client từ internet: BẮT BUỘC khớp chính xác origin và pathname (OAuth 2.1 exact match)
    return (
      target.origin === allowed.origin &&
      normalizeCallbackPath(target.pathname) === normalizeCallbackPath(allowed.pathname)
    )
  } catch {
    return false
  }
}

/**
 * Kiểm tra redirect_uri chặt chẽ chống Open Redirect / đánh cắp authorization code:
 * - Bắt buộc HTTPS (hoặc http://localhost / 127.0.0.1) và hostname nằm trong TRUSTED_REDIRECT_HOSTS
 * - Nếu client đã đăng ký trong KNOWN_CLIENTS -> phải khớp redirect_uris đã đăng ký (exact path match với dynamic client)
 * - Nếu client chưa có trong RAM (VD sau khi restart VPS) -> vẫn bắt buộc hostname nằm trong TRUSTED_REDIRECT_HOSTS
 */
export function isTrustedOAuthRedirectUri(redirectUri: string, clientId: string): boolean {
  if (!isValidRedirectUriSyntax(redirectUri)) return false
  try {
    const target = new URL(redirectUri)
    if (!isTrustedRedirectHost(target.hostname)) return false

    const registered = KNOWN_CLIENTS.get(clientId)
    if (registered && registered.redirect_uris.length > 0) {
      const isPreapproved = PREAPPROVED_CLIENT_IDS.has(clientId)
      return registered.redirect_uris.some((allowed) =>
        isMatchingRegisteredUri(target, allowed, isPreapproved)
      )
    }
    return true
  } catch {
    return false
  }
}

export const MCP_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, DELETE',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Accept, X-Requested-With, mcp-session-id, mcp-protocol-version, last-event-id',
  'Access-Control-Expose-Headers': 'Content-Type, Authorization, mcp-session-id, WWW-Authenticate',
}

export function getBaseUrl(request?: Request): string {
  if (request) {
    const proto = request.headers.get('x-forwarded-proto') || 'https'
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host')
    if (host) {
      if (host.includes('localhost') || host.includes('127.0.0.1')) {
        return `http://${host}`
      }
      return `${proto}://${host}`
    }
  }
  return process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dulieudautu.com'
}

export function registerClient(clientName: string, redirectUris: string[]): RegisteredClient {
  const safeName = String(clientName || 'AI Assistant').trim().slice(0, 100) || 'AI Assistant'
  const validUris = (Array.isArray(redirectUris) ? redirectUris : [])
    .filter((u): u is string => typeof u === 'string' && isAllowedRegistrationRedirectUri(u.trim()))
    .map((u) => u.trim())
    .slice(0, 10)

  const hash = crypto
    .createHash('sha256')
    .update(safeName + validUris.join(',') + getMcpSecret())
    .digest('base64url')
    .slice(0, 24)

  const client: RegisteredClient = {
    client_id: `mcp_client_${hash}`,
    client_name: safeName,
    redirect_uris: validUris,
    created_at: Date.now(),
  }

  // Giới hạn kích thước KNOWN_CLIENTS chống phình RAM khi bị spam /oauth/register
  if (!KNOWN_CLIENTS.has(client.client_id) && KNOWN_CLIENTS.size >= MAX_DYNAMIC_CLIENTS + PREAPPROVED_CLIENT_IDS.size) {
    for (const key of KNOWN_CLIENTS.keys()) {
      if (!PREAPPROVED_CLIENT_IDS.has(key)) {
        KNOWN_CLIENTS.delete(key)
        break
      }
    }
  }

  KNOWN_CLIENTS.set(client.client_id, client)
  return client
}

export function getClient(clientId: string): RegisteredClient | null {
  if (KNOWN_CLIENTS.has(clientId)) {
    return KNOWN_CLIENTS.get(clientId)!
  }
  if (clientId && (clientId.startsWith('mcp_client_') || clientId.length >= 8)) {
    return {
      client_id: clientId,
      client_name: 'AI Assistant',
      redirect_uris: [],
      created_at: Date.now(),
    }
  }
  return null
}

export interface AuthCodePayload {
  userId: string
  email: string
  clientId: string
  redirectUri: string
  codeChallenge?: string
  codeChallengeMethod?: string
  scope?: string
  exp: number
}

export function createAuthCode(payload: Omit<AuthCodePayload, 'exp'>): string {
  const data: AuthCodePayload = {
    ...payload,
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
  }
  const json = JSON.stringify(data)
  const b64 = Buffer.from(json).toString('base64url')
  const sig = crypto.createHmac('sha256', getMcpSecret()).update(b64).digest('base64url')
  return `${b64}.${sig}`
}

export function verifyAuthCode(code: string): AuthCodePayload | null {
  try {
    const [b64, sig] = code.split('.')
    if (!b64 || !sig) return null
    const expectedSig = crypto.createHmac('sha256', getMcpSecret()).update(b64).digest('base64url')
    if (!safeEqual(sig, expectedSig)) return null
    const json = Buffer.from(b64, 'base64url').toString('utf8')
    const payload = JSON.parse(json) as AuthCodePayload
    if (Date.now() > payload.exp) return null
    return payload
  } catch {
    return null
  }
}

/** Xác thực và đánh dấu authorization_code đã sử dụng (single-use) */
export function consumeAuthCode(code: string): AuthCodePayload | null {
  const payload = verifyAuthCode(code)
  if (!payload) return null

  const now = Date.now()
  if (USED_AUTH_CODES.size >= MAX_USED_CODES) {
    for (const [k, exp] of USED_AUTH_CODES.entries()) {
      if (exp <= now) USED_AUTH_CODES.delete(k)
    }
    if (USED_AUTH_CODES.size >= MAX_USED_CODES) {
      const oldestKey = USED_AUTH_CODES.keys().next().value
      if (oldestKey) USED_AUTH_CODES.delete(oldestKey)
    }
  }

  const codeDigest = crypto.createHash('sha256').update(code).digest('hex')
  if (USED_AUTH_CODES.has(codeDigest)) {
    return null
  }
  USED_AUTH_CODES.set(codeDigest, payload.exp)
  return payload
}

export function verifyPkce(codeVerifier: string, codeChallenge: string, method = 'S256'): boolean {
  if (!codeChallenge) return true
  if (method !== 'S256') return false
  if (!codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) return false
  const computed = crypto.createHash('sha256').update(codeVerifier).digest('base64url')
  return safeEqual(computed, codeChallenge)
}

export interface TokenPayload {
  userId: string
  email: string
  scope: string
  exp: number
}

export function createAccessToken(userId: string, email: string, scope = 'mcp'): string {
  const data: TokenPayload = {
    userId,
    email,
    scope: scope || 'mcp',
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
  }
  const json = JSON.stringify(data)
  const b64 = Buffer.from(json).toString('base64url')
  const sig = crypto.createHmac('sha256', getMcpSecret()).update(b64).digest('base64url')
  return `mcp_at_${b64}.${sig}`
}

export function createRefreshToken(userId: string, email: string): string {
  const data: TokenPayload = {
    userId,
    email,
    scope: 'mcp:refresh',
    exp: Date.now() + 90 * 24 * 60 * 60 * 1000, // 90 days
  }
  const json = JSON.stringify(data)
  const b64 = Buffer.from(json).toString('base64url')
  const sig = crypto.createHmac('sha256', getMcpSecret()).update(b64).digest('base64url')
  return `mcp_rt_${b64}.${sig}`
}

/**
 * Xác thực Access Token cho giao thức MCP
 * BẢO MẬT: Bắt buộc phải có định dạng mcp_at_<b64>.<hmac> và chữ ký hợp lệ (constant-time)
 */
export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    let clean = token.trim()
    if (clean.toLowerCase().startsWith('bearer ')) {
      clean = clean.slice(7).trim()
    }
    if (!clean.startsWith('mcp_at_')) {
      return null
    }
    const raw = clean.slice(7)
    const [b64, sig] = raw.split('.')
    if (!b64 || !sig) return null
    const expectedSig = crypto.createHmac('sha256', getMcpSecret()).update(b64).digest('base64url')
    if (!safeEqual(sig, expectedSig)) return null
    const json = Buffer.from(b64, 'base64url').toString('utf8')
    const payload = JSON.parse(json) as TokenPayload
    if (Date.now() > payload.exp) return null
    return payload
  } catch {
    return null
  }
}

/**
 * Xác thực Refresh Token cho giao thức MCP
 */
export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    let clean = token.trim()
    if (clean.toLowerCase().startsWith('bearer ')) {
      clean = clean.slice(7).trim()
    }
    if (!clean.startsWith('mcp_rt_')) {
      return null
    }
    const raw = clean.slice(7)
    const [b64, sig] = raw.split('.')
    if (!b64 || !sig) return null
    const expectedSig = crypto.createHmac('sha256', getMcpSecret()).update(b64).digest('base64url')
    if (!safeEqual(sig, expectedSig)) return null
    const json = Buffer.from(b64, 'base64url').toString('utf8')
    const payload = JSON.parse(json) as TokenPayload
    if (Date.now() > payload.exp) return null
    return payload
  } catch {
    return null
  }
}
