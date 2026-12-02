import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || 'https://cdn.dulieudautu.com').replace(/\/$/, '')
const R2_DEV_URL = (process.env.R2_DEV_URL || '').replace(/\/$/, '')
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || ''
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'dulieudautu-data'
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || ''
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || ''
const GITHUB_RAW_BASE =
  process.env.GITHUB_RAW_BASE || 'https://raw.githubusercontent.com/N0149/du-lieu-co-phieu/main'

const MANIFEST_PATH = path.join(process.cwd(), 'data', 'r2_content_manifest.json')

interface R2Manifest {
  generatedAt: string
  publicUrl: string
  totalFiles: number
  files: string[]
}

let manifestSetCache: Set<string> | null = null
let manifestFilesCache: string[] | null = null
let manifestLoadedAt = 0

function loadManifest(): { set: Set<string>; files: string[] } {
  const now = Date.now()
  if (manifestSetCache && manifestFilesCache && now - manifestLoadedAt < 60_000) {
    return { set: manifestSetCache, files: manifestFilesCache }
  }
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8')) as R2Manifest
      const files = Array.isArray(parsed?.files) ? parsed.files : []
      manifestFilesCache = files
      manifestSetCache = new Set(files)
      manifestLoadedAt = now
      return { set: manifestSetCache, files: manifestFilesCache }
    }
  } catch {
    // ignore
  }
  return { set: new Set(), files: [] }
}

/**
 * Kiểm tra nhanh 0ms xem 1 file key (vd: 'content/bctn/2025/FPT_BCTN_2025.md')
 * có tồn tại trên R2 manifest hay không.
 */
export function hasR2ManifestKey(relKey: string): boolean {
  const norm = relKey.replace(/\\/g, '/').replace(/^\/+/, '')
  return loadManifest().set.has(norm)
}

/**
 * Tìm key đầu tiên tồn tại trong manifest theo thứ tự ưu tiên.
 */
export function findFirstR2Key(candidates: string[]): string | null {
  const { set } = loadManifest()
  for (const c of candidates) {
    const norm = c.replace(/\\/g, '/').replace(/^\/+/, '')
    if (set.has(norm)) return norm
  }
  return null
}

/**
 * Liệt kê toàn bộ key thuộc một prefix (vd: 'content/bctn/2025/')
 */
export function listR2KeysByPrefix(prefix: string): string[] {
  const normPrefix = prefix.replace(/\\/g, '/').replace(/^\/+/, '')
  return loadManifest().files.filter((f) => f.startsWith(normPrefix))
}

const TEXT_CACHE = new Map<string, { value: string; expiresAt: number }>()
const TEXT_CACHE_TTL_MS = 15 * 60 * 1000
const MAX_CACHE_ITEMS = 300

function setCache(key: string, value: string) {
  if (TEXT_CACHE.size >= MAX_CACHE_ITEMS) {
    const firstKey = TEXT_CACHE.keys().next().value
    if (firstKey) TEXT_CACHE.delete(firstKey)
  }
  TEXT_CACHE.set(key, { value, expiresAt: Date.now() + TEXT_CACHE_TTL_MS })
}

function encodePathSegments(relKey: string): string {
  return relKey
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/')
}

async function fetchS3SignedText(normKey: string, timeoutMs: number): Promise<string | null> {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return null
  try {
    const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    const canonicalUri = `/${R2_BUCKET_NAME}/${encodePathSegments(normKey)}`
    const now = new Date()
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
    const dateStamp = amzDate.slice(0, 8)
    const payloadHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' // sha256('')

    const canonicalHeaders =
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'

    const canonicalRequest = [
      'GET',
      canonicalUri,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n')

    const credentialScope = `${dateStamp}/auto/s3/aws4_request`
    const canonicalHash = crypto.createHash('sha256').update(canonicalRequest, 'utf8').digest('hex')
    const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${canonicalHash}`

    const hmac = (key: crypto.BinaryLike, data: string) =>
      crypto.createHmac('sha256', key).update(data, 'utf8').digest()
    const kDate = hmac(`AWS4${R2_SECRET_ACCESS_KEY}`, dateStamp)
    const kRegion = hmac(kDate, 'auto')
    const kService = hmac(kRegion, 's3')
    const kSigning = hmac(kService, 'aws4_request')
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex')

    const authHeader = `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
    const res = await fetch(`https://${host}${canonicalUri}`, {
      headers: {
        host,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authHeader,
      },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    return await res.text()
  } catch {
    return null
  }
}

async function fetchPublicUrl(url: string, timeoutMs: number): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DuLieuDauTu/1.0; +https://dulieudautu.com)',
      },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    return await res.text()
  } catch {
    return null
  }
}

/**
 * Tải nội dung text (.md / .json) từ Cloudflare R2 (S3 API -> R2 Custom Domain -> R2 Dev -> GitHub Raw CDN)
 * kèm cache RAM & Next.js ISR.
 */
export async function fetchR2Text(
  relKey: string,
  options: { requireManifest?: boolean; timeoutMs?: number } = {}
): Promise<string | null> {
  const norm = relKey.replace(/\\/g, '/').replace(/^\/+/, '')
  const { requireManifest = true, timeoutMs = 4500 } = options

  if (requireManifest) {
    const { files, set } = loadManifest()
    if (files.length > 0 && !set.has(norm)) {
      return null
    }
  }

  const cached = TEXT_CACHE.get(norm)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }

  const encodedPath = encodePathSegments(norm)

  // 1. S3 Signed GET trực tiếp (nếu đã cài R2 keys trên Vercel — không qua Zone WAF)
  let text = await fetchS3SignedText(norm, timeoutMs)

  // 2. R2 Dev URL nếu có
  if (text == null && R2_DEV_URL) {
    text = await fetchPublicUrl(`${R2_DEV_URL}/${encodedPath}`, timeoutMs)
  }

  // 3. R2 Custom Domain (https://cdn.dulieudautu.com/...)
  if (text == null && R2_PUBLIC_URL) {
    text = await fetchPublicUrl(`${R2_PUBLIC_URL}/${encodedPath}`, timeoutMs)
  }

  // 4. Fallback GitHub Raw CDN (phòng trường hợp Cloudflare Bot Fight Mode chặn AWS IP)
  if (text == null && GITHUB_RAW_BASE) {
    text = await fetchPublicUrl(`${GITHUB_RAW_BASE}/${encodedPath}`, timeoutMs)
  }

  if (text != null) {
    setCache(norm, text)
    return text
  }

  return null
}

export async function fetchR2Json<T = any>(
  relKey: string,
  options: { requireManifest?: boolean; timeoutMs?: number } = {}
): Promise<T | null> {
  const text = await fetchR2Text(relKey, options)
  if (!text) return null
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}
