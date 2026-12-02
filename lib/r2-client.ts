import fs from 'node:fs'
import path from 'node:path'

const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || 'https://cdn.dulieudautu.com').replace(/\/$/, '')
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

/**
 * Tải nội dung text (.md / .json) từ Cloudflare R2 CDN kèm cache RAM & Next.js ISR.
 * Nếu `requireManifest` = true (mặc định), sẽ kiểm tra manifest trước để tránh gửi HTTP 404.
 */
export async function fetchR2Text(
  relKey: string,
  options: { requireManifest?: boolean; timeoutMs?: number } = {}
): Promise<string | null> {
  const norm = relKey.replace(/\\/g, '/').replace(/^\/+/, '')
  const { requireManifest = true, timeoutMs = 4000 } = options

  if (requireManifest && manifestFilesCache?.length !== 0 && !hasR2ManifestKey(norm)) {
    // Nếu manifest có dữ liệu mà key không nằm trong manifest -> trả null ngay (0ms)
    const { files } = loadManifest()
    if (files.length > 0 && !hasR2ManifestKey(norm)) {
      return null
    }
  }

  const cached = TEXT_CACHE.get(norm)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }

  const encodedPath = norm
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/')
  const url = `${R2_PUBLIC_URL}/${encodedPath}`

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    const text = await res.text()
    setCache(norm, text)
    return text
  } catch {
    return null
  }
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
