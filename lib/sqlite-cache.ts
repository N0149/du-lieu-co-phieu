import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

interface CachedDbEntry {
  db: DatabaseSync
  ino: number
  lastStatAt: number
}

const STAT_CHECK_INTERVAL_MS = 5_000

const globalForSqlite = globalThis as unknown as {
  __roSqlitePool?: Map<string, CachedDbEntry>
}

if (!globalForSqlite.__roSqlitePool) {
  globalForSqlite.__roSqlitePool = new Map<string, CachedDbEntry>()
}

/**
 * Lấy kết nối SQLite read-only dùng chung (Singleton Pool trên globalThis).
 * Tự động kiểm tra inode file mỗi 5 giây để phát hiện trường hợp file .db bị thay thế
 * sau `git pull` / atomic rename trên Linux VPS, tránh đọc nhầm inode cũ đã bị unlink.
 * Lưu ý: KHÔNG gọi `db.close()` trên handle trả về từ hàm này.
 */
export function getReadOnlyDb(dbPath: string): DatabaseSync | null {
  const pool = globalForSqlite.__roSqlitePool!
  const existing = pool.get(dbPath)
  const now = Date.now()

  if (existing) {
    if (now - existing.lastStatAt < STAT_CHECK_INTERVAL_MS) {
      return existing.db
    }
    try {
      const st = fs.statSync(dbPath)
      if (st.ino === existing.ino) {
        existing.lastStatAt = now
        return existing.db
      }
      // File trên đĩa đã bị thay thế (inode mới) -> đóng handle cũ và mở lại
      try {
        existing.db.close()
      } catch {}
      pool.delete(dbPath)
    } catch {
      try {
        existing.db.close()
      } catch {}
      pool.delete(dbPath)
      return null
    }
  }

  if (!fs.existsSync(dbPath)) return null

  try {
    const st = fs.statSync(dbPath)
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      db.exec('PRAGMA busy_timeout = 5000;')
      db.exec('PRAGMA mmap_size = 268435456;')
      db.exec('PRAGMA cache_size = -32000;')
      db.exec('PRAGMA temp_store = MEMORY;')
    } catch {}
    pool.set(dbPath, { db, ino: st.ino, lastStatAt: now })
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
      existing.db.close()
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
