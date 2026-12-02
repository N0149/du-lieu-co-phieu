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
const VAL_CACHE_TTL_MS = 10 * 60 * 1000 // 10 phút RAM cache

export interface ValuationHistoryPayload {
  symbol: string
  updated?: string
  dates: number[]
  pe: (number | null)[]
  pb: (number | null)[]
  ps: (number | null)[]
  lastEps?: number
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

export async function getValuationHistory(symbol: string): Promise<ValuationHistoryPayload | null> {
  const sym = symbol.toUpperCase().trim()
  const cacheFile = path.join(VAL_DIR, `${sym}.json`)

  // 1. Đọc cache đĩa cục bộ
  if (fs.existsSync(cacheFile)) {
    try {
      const raw = fs.readFileSync(cacheFile, 'utf-8')
      const data = JSON.parse(raw)
      if (data && data.dates && data.dates.length > 0) {
        return data as ValuationHistoryPayload
      }
    } catch {}
  }

  // 2. Đọc từ SQLite stock_evaluations.db (Singleton pool + LRU cache < 0.01ms)
  const lruVal = LOCAL_VAL_LRU.get(sym)
  if (lruVal) return lruVal
  try {
    const db = getReadOnlyDb(DB_EVAL_PATH)
    if (db) {
      const row = db.prepare('SELECT raw_json FROM stock_evaluations WHERE symbol = ?').get(sym) as any
      if (row?.raw_json) {
        const data = JSON.parse(row.raw_json)
        if (data && Array.isArray(data.dates) && data.dates.length > 0) {
          LOCAL_VAL_LRU.set(sym, data as ValuationHistoryPayload)
          return data as ValuationHistoryPayload
        }
      }
    }
  } catch {}

  // 3. Đọc từ Cloudflare R2 CDN + Supabase Cloud Database (<30ms, Vercel 24/7 khi tắt máy)
  const now = Date.now()
  const cachedVal = VAL_MEMORY_CACHE.get(sym)
  if (cachedVal && cachedVal.expiresAt > now) {
    return cachedVal.data
  }

  const r2Data = await fetchR2Json<ValuationHistoryPayload>(`data/valuation_history/${sym}.json`)
  if (r2Data && Array.isArray(r2Data.dates) && r2Data.dates.length > 0) {
    VAL_MEMORY_CACHE.set(sym, { data: r2Data, expiresAt: now + VAL_CACHE_TTL_MS })
    return r2Data
  }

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
          const payload = d as ValuationHistoryPayload
          VAL_MEMORY_CACHE.set(sym, { data: payload, expiresAt: now + VAL_CACHE_TTL_MS })
          return payload
        }
      }
    }
  } catch {}

  return null
}
