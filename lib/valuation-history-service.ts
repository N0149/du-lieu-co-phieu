import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import crypto from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getReadOnlyDb, createLruCache } from './sqlite-cache'
import { fetchR2Json } from './r2-client'

const LOCAL_VAL_LRU = createLruCache<ValuationHistoryPayload>(150, 15 * 60 * 1000)

let supabaseInstance: SupabaseClient | null = null
function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://pxtmuwrpuywrkclobfpa.supabase.co'
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jjx3eb2edh-gxHZKYEZIog_UyWNqV9Z'
  if (!url || !key) return null
  supabaseInstance = createClient(url, key)
  return supabaseInstance
}

const VAL_MEMORY_CACHE = new Map<string, { data: ValuationHistoryPayload; expiresAt: number }>()
const VAL_LIVE_FAIL_CACHE = new Map<string, number>()
const VAL_CACHE_TTL_MS = 15 * 60 * 1000 // 15 phút RAM cache
const VAL_LIVE_FAIL_COOLDOWN_MS = 5 * 60 * 1000 // 5 phút cooldown khi live fetch lỗi
const VAL_STALE_DAYS = 7

export interface ValuationHistoryPayload {
  symbol: string
  updated?: string
  priceDataThrough?: string
  dates: number[]
  pe: (number | null)[]
  pb: (number | null)[]
  ps: (number | null)[]
  lastEps?: number
  lastBvps?: number
  snapshot?: {
    pe?: number
    pb?: number
    ps?: number
    pe_vs_median?: number
    pb_vs_median?: number
    ps_vs_median?: number
    pe_forward?: number
    pb_forward?: number
    [key: string]: any
  }
}

const DATA_DIR = path.join(process.cwd(), 'data')
const VAL_DIR = path.join(DATA_DIR, 'valuation_history')
const CIPHER_KEY_HEX = 'fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5'

const RTZ1_MAGIC = [82, 84, 90, 49];

function isRtz1Compressed(buf: Uint8Array): boolean {
  if (!buf || buf.length < RTZ1_MAGIC.length) return false;
  return RTZ1_MAGIC.every((b, i) => buf[i] === b);
}

async function decompressRtz1Gzip(buf: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(buf);
      controller.close();
    }
  }).pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decryptApiResponse(res: Response): Promise<any> {
  if (res.headers.get('X-Encrypted') !== '1') {
    return await res.json()
  }
  const buf = await res.arrayBuffer()
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  const key = await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['decrypt'])
  const rawBytes = new Uint8Array(buf)
  const iv = rawBytes.slice(0, 12)
  const ciphertext = rawBytes.slice(12)
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  const decryptedBytes = new Uint8Array(decryptedBuf)
  const finalBytes = isRtz1Compressed(decryptedBytes)
    ? await decompressRtz1Gzip(decryptedBytes.subarray(RTZ1_MAGIC.length))
    : decryptedBytes
  return JSON.parse(new TextDecoder().decode(finalBytes))
}

const DB_EVAL_PATH = path.join(DATA_DIR, 'stock_evaluations.db')

function isValuationStale(payload: ValuationHistoryPayload): boolean {
  if (!payload.dates || payload.dates.length === 0) return true
  const lastSec = payload.dates[payload.dates.length - 1]
  if (!lastSec || isNaN(lastSec)) return true
  const ageDays = (Date.now() / 1000 - lastSec) / 86400
  return ageDays > VAL_STALE_DAYS
}

async function fetchLiveValuationHistory(
  sym: string,
  timeoutMs: number
): Promise<ValuationHistoryPayload | null> {
  const failUntil = VAL_LIVE_FAIL_CACHE.get(sym)
  if (failUntil && failUntil > Date.now()) return null

  try {
    const res = await fetch(`https://api.ruatichsan.com/api/v1/data/public/valuation/${encodeURIComponent(sym)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Origin: 'https://ruatichsan.com',
        Referer: `https://ruatichsan.com/company?symbol=${sym}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    })
    if (!res.ok) {
      VAL_LIVE_FAIL_CACHE.set(sym, Date.now() + VAL_LIVE_FAIL_COOLDOWN_MS)
      return null
    }
    const data = await decryptApiResponse(res)
    if (data && Array.isArray(data.dates) && data.dates.length > 0) {
      const payload = data as ValuationHistoryPayload
      VAL_MEMORY_CACHE.set(sym, { data: payload, expiresAt: Date.now() + VAL_CACHE_TTL_MS })
      LOCAL_VAL_LRU.set(sym, payload)
      // Lưu cache đĩa cục bộ nếu môi trường cho phép ghi (bỏ qua lỗi read-only trên Vercel)
      try {
        if (!fs.existsSync(VAL_DIR)) fs.mkdirSync(VAL_DIR, { recursive: true })
        fs.writeFileSync(path.join(VAL_DIR, `${sym}.json`), JSON.stringify(payload), 'utf-8')
      } catch {}
      return payload
    }
  } catch {
    VAL_LIVE_FAIL_CACHE.set(sym, Date.now() + VAL_LIVE_FAIL_COOLDOWN_MS)
  }
  return null
}

export async function getValuationHistory(
  symbol: string,
  options?: { allowLiveFetch?: boolean }
): Promise<ValuationHistoryPayload | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  const allowLiveFetch = options?.allowLiveFetch ?? false
  const now = Date.now()

  // 0. Kiểm tra RAM cache nóng
  const cachedVal = VAL_MEMORY_CACHE.get(sym)
  if (cachedVal && cachedVal.expiresAt > now) {
    return cachedVal.data
  }

  let fallbackData: ValuationHistoryPayload | null = null
  const cacheFile = path.join(VAL_DIR, `${sym}.json`)

  // 1. Đọc cache đĩa cục bộ
  if (fs.existsSync(cacheFile)) {
    try {
      const raw = fs.readFileSync(cacheFile, 'utf-8')
      const data = JSON.parse(raw)
      if (data && Array.isArray(data.dates) && data.dates.length > 0) {
        fallbackData = data as ValuationHistoryPayload
      }
    } catch {}
  }

  // 2. Đọc từ SQLite stock_evaluations.db (Singleton pool + LRU cache < 0.01ms)
  if (!fallbackData) {
    const lruVal = LOCAL_VAL_LRU.get(sym)
    if (lruVal) {
      fallbackData = lruVal
    } else {
      try {
        const db = getReadOnlyDb(DB_EVAL_PATH)
        if (db) {
          const row = db.prepare('SELECT raw_json FROM stock_evaluations WHERE symbol = ?').get(sym) as any
          if (row?.raw_json) {
            const data = JSON.parse(row.raw_json)
            if (data && Array.isArray(data.dates) && data.dates.length > 0) {
              LOCAL_VAL_LRU.set(sym, data as ValuationHistoryPayload)
              fallbackData = data as ValuationHistoryPayload
            }
          }
        }
      } catch {}
    }
  }

  // 3. Nếu chưa có dữ liệu cục bộ: ưu tiên gọi live ngay (nếu allowLiveFetch) hoặc đọc R2 + Supabase song song
  if (!fallbackData) {
    if (allowLiveFetch) {
      const liveData = await fetchLiveValuationHistory(sym, 4000)
      if (liveData) {
        return liveData
      }
    }

    const r2Data = await fetchR2Json<ValuationHistoryPayload>(`data/valuation_history/${sym}.json`)
    if (r2Data && Array.isArray(r2Data.dates) && r2Data.dates.length > 0) {
      fallbackData = r2Data
    }
  }

  if (!fallbackData) {
    try {
      const supabase = getSupabase()
      if (supabase) {
        const { data, error } = await supabase
          .from('stock_evaluations')
          .select('raw_json')
          .eq('symbol', sym)
          .maybeSingle()
        if (!error && data?.raw_json) {
          const d = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json
          if (d && Array.isArray(d.dates) && d.dates.length > 0) {
            fallbackData = d as ValuationHistoryPayload
          }
        }
      }
    } catch {}
  }

  // 4. Nếu dữ liệu còn mới hoặc không bật live fetch -> trả về ngay
  if (fallbackData && (!allowLiveFetch || !isValuationStale(fallbackData))) {
    VAL_MEMORY_CACHE.set(sym, { data: fallbackData, expiresAt: now + VAL_CACHE_TTL_MS })
    return fallbackData
  }

  // 5. Cập nhật live cho dữ liệu cũ > 7 ngày (chỉ gọi từ API route)
  if (allowLiveFetch && fallbackData) {
    const liveData = await fetchLiveValuationHistory(sym, 3000)
    if (liveData) {
      return liveData
    }
  }

  if (fallbackData) {
    VAL_MEMORY_CACHE.set(sym, { data: fallbackData, expiresAt: now + VAL_CACHE_TTL_MS })
    return fallbackData
  }

  return null
}
