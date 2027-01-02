import fs from 'node:fs'
import path from 'node:path'

interface CachedJsonEntry<T> {
  data: T
  mtimeMs: number
  lastCheckedAt: number
}

/**
 * Tạo reader đọc file JSON từ thư mục `data/` với tốc độ RAM (0ms) cho VPS,
 * đồng thời tự động phát hiện và nạp lại khi file trên đĩa được cập nhật (`mtimeMs`),
 * không cần rebuild hay restart server.
 *
 * - Giữa các chu kỳ `checkIntervalMs` (mặc định 15 giây): trả thẳng từ RAM, không chạm đĩa.
 * - Khi đến chu kỳ kiểm tra: chỉ gọi 1 lần `fs.statSync().mtimeMs` (~0.02ms);
 *   chỉ đọc & `JSON.parse` khi `mtimeMs` thực sự thay đổi.
 * - Nếu file đang ghi dở hoặc tạm lỗi: giữ nguyên bản cache hợp lệ gần nhất.
 */
const globalForLiveJson = globalThis as unknown as {
  __liveJsonDynamicCache?: Map<string, CachedJsonEntry<unknown>>
}

if (!globalForLiveJson.__liveJsonDynamicCache) {
  globalForLiveJson.__liveJsonDynamicCache = new Map()
}

const dynamicFileCache = globalForLiveJson.__liveJsonDynamicCache

export function createLiveJsonReader<T>(
  relativePathFromRoot: string,
  fallback: T,
  checkIntervalMs = 15_000,
): () => T {
  const fullPath = path.join(/*turbopackIgnore: true*/ process.cwd(), relativePathFromRoot)

  return function readLiveJson(): T {
    return readLiveJsonFile<T>(fullPath, fallback, checkIntervalMs)
  }
}

/**
 * Helper đọc file JSON bất kỳ theo đường dẫn tuyệt đối với cache RAM dùng chung trên globalThis + `mtimeMs`.
 * Dùng cho mọi file JSON trong `data/` giúp chia sẻ RAM giữa các route bundle Next.js và tránh đọc/parse trùng.
 */

export function readLiveJsonFile<T>(
  fullPath: string,
  fallback: T,
  checkIntervalMs = 15_000,
): T {
  const now = Date.now()
  const cached = dynamicFileCache.get(fullPath) as CachedJsonEntry<T> | undefined

  if (cached && now - cached.lastCheckedAt < checkIntervalMs) {
    return cached.data
  }

  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ fullPath)) {
      const stat = fs.statSync(/*turbopackIgnore: true*/ fullPath)
      if (cached && stat.mtimeMs === cached.mtimeMs) {
        cached.lastCheckedAt = now
        return cached.data
      }
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ fullPath, 'utf-8')
      const parsed = JSON.parse(raw) as T
      dynamicFileCache.set(fullPath, {
        data: parsed,
        mtimeMs: stat.mtimeMs,
        lastCheckedAt: now,
      })
      return parsed
    }
  } catch (err) {
    console.warn(`[live-json-cache] Lỗi đọc ${fullPath}, dùng fallback:`, err)
  }

  if (cached) {
    cached.lastCheckedAt = now
    return cached.data
  }

  return fallback
}

/**
 * Xóa cache RAM của một file cụ thể (dùng ngay sau khi API đồng bộ vừa ghi file mới xuống đĩa).
 */
export function invalidateLiveJsonFile(fullPath: string): void {
  dynamicFileCache.delete(fullPath)
}
