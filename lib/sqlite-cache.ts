import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const globalForSqlite = globalThis as unknown as {
  __roSqlitePool?: Map<string, DatabaseSync>
}

if (!globalForSqlite.__roSqlitePool) {
  globalForSqlite.__roSqlitePool = new Map<string, DatabaseSync>()
}

/**
 * Lấy kết nối SQLite read-only dùng chung (Singleton Pool trên globalThis).
 * Tránh chi phí mở/đóng file .db lặp lại nhiều lần trong mỗi lượt render SSR.
 * Lưu ý: KHÔNG gọi `db.close()` trên handle trả về từ hàm này.
 */
export function getReadOnlyDb(dbPath: string): DatabaseSync | null {
  const pool = globalForSqlite.__roSqlitePool!
  const existing = pool.get(dbPath)
  if (existing) return existing

  if (!fs.existsSync(dbPath)) return null

  try {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      db.exec('PRAGMA busy_timeout = 5000;')
    } catch {}
    pool.set(dbPath, db)
    return db
  } catch {
    return null
  }
}

export function invalidateReadOnlyDb(dbPath: string): void {
  const pool = globalForSqlite.__roSqlitePool
  if (!pool) return
  const existing = pool.get(dbPath)
  if (existing) {
    try {
      existing.close()
    } catch {}
    pool.delete(dbPath)
  }
}

/**
 * LRU + TTL Map nhỏ gọn trên RAM để giữ sẵn các bản ghi BCTC/Định giá hay truy cập nhất,
 * giúp bỏ qua hoàn toàn chi phí JSON.parse lặp lại.
 */
export function createLruCache<V>(maxSize = 150, ttlMs = 15 * 60 * 1000) {
  const map = new Map<string, { value: V; expiresAt: number }>()

  return {
    get(key: string): V | null {
      const entry = map.get(key)
      if (!entry) return null
      if (entry.expiresAt <= Date.now()) {
        map.delete(key)
        return null
      }
      // Refresh recency
      map.delete(key)
      map.set(key, entry)
      return entry.value
    },
    set(key: string, value: V): void {
      if (map.has(key)) {
        map.delete(key)
      } else if (map.size >= maxSize) {
        const oldestKey = map.keys().next().value
        if (oldestKey !== undefined) map.delete(oldestKey)
      }
      map.set(key, { value, expiresAt: Date.now() + ttlMs })
    },
  }
}
