import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getReadOnlyDb, createLruCache } from './sqlite-cache'
import { getLocalFinancialStatements } from './financial-statements-db'
import { detectFinancialSector } from './financial-statement-order'

const DATA_DIR = path.resolve(process.cwd(), 'data')
const DB_PATH = path.join(DATA_DIR, 'business_plans.db')

const CIPHER_KEY_HEX = 'fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5'
const API_BASE_URL = 'https://api.ruatichsan.com/api/v1/data/public/business-plan'

export interface BusinessPlanQuarterData {
  quarter: number // 0 = full year, 1..4 = Q1..Q4, 5 = YTD lũy kế năm đang chạy
  isa3_report?: number | null // Doanh thu thực hiện (tỷ)
  isa3_percent?: number | null // % Đạt được doanh thu
  isa16_report?: number | null // LNTT thực hiện (tỷ)
  isa16_percent?: number | null // % Đạt được LNTT
  isa22_report?: number | null // LNST thực hiện (tỷ)
  isa22_percent?: number | null // % Đạt được LNST
}

export interface BusinessPlanYearData {
  year: number
  isa3?: number | null // Kế hoạch Doanh thu (tỷ)
  isa16?: number | null // Kế hoạch Lợi nhuận trước thuế (tỷ)
  isa22?: number | null // Kế hoạch Lợi nhuận sau thuế (tỷ)
  ytdQuarterCount?: number | null // Số quý đã tổng hợp lũy kế (VD: 3 = 9T)
  quarter?: BusinessPlanQuarterData[]
}

export interface RawBusinessPlanPayload {
  symbol: string
  updated?: string
  data: BusinessPlanYearData[]
}

let supabaseInstance: SupabaseClient | null = null
function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://pxtmuwrpuywrkclobfpa.supabase.co'
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jjx3eb2edh-gxHZKYEZIog_UyWNqV9Z'
  if (!url || !key) return null
  supabaseInstance = createClient(url, key)
  return supabaseInstance
}

const PLAN_MEMORY_CACHE = createLruCache<RawBusinessPlanPayload>(400, 10 * 60 * 1000)

let writableDbInstance: DatabaseSync | null = null

export function getBusinessPlanDb(): DatabaseSync {
  if (writableDbInstance) return writableDbInstance

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }

  const db = new DatabaseSync(DB_PATH)
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS business_plans (
      symbol TEXT PRIMARY KEY NOT NULL,
      plan_data TEXT NOT NULL,
      updated_source TEXT,
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_business_plans_symbol ON business_plans (symbol);
  `)

  writableDbInstance = db
  return writableDbInstance
}

let cryptoKeyCache: CryptoKey | null = null
const RTZ1_MAGIC = [82, 84, 90, 49]

function isRtz1Compressed(buf: Uint8Array): boolean {
  if (!buf || buf.length < RTZ1_MAGIC.length) return false
  return RTZ1_MAGIC.every((b, i) => buf[i] === b)
}

async function decompressRtz1Gzip(buf: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(buf)
      controller.close()
    },
  }).pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function getCryptoKey(): Promise<CryptoKey> {
  if (cryptoKeyCache) return cryptoKeyCache
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  cryptoKeyCache = await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['decrypt'])
  return cryptoKeyCache
}

async function decryptApiResponse(res: Response): Promise<any> {
  if (res.headers.get('X-Encrypted') !== '1') {
    return await res.json()
  }
  const buf = await res.arrayBuffer()
  const key = await getCryptoKey()
  const rawBytes = new Uint8Array(buf)
  const iv = rawBytes.slice(0, 12)
  const ciphertext = rawBytes.slice(12)
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  let plainBytes: Uint8Array = new Uint8Array(decryptedBuf)
  if (isRtz1Compressed(plainBytes)) {
    plainBytes = await decompressRtz1Gzip(plainBytes.slice(4))
  }
  return JSON.parse(new TextDecoder().decode(plainBytes))
}

function findExactOrPartialRow(
  rows: Array<[string, number, number, ...Array<number | null>]> | undefined,
  exactNames: string[],
  partialNames: string[] = []
): Array<number | null> | null {
  if (!Array.isArray(rows) || rows.length === 0) return null
  for (const exact of exactNames) {
    const t = exact.toLowerCase().trim()
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string' && r[0].toLowerCase().trim() === t) {
        return r.slice(3).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null))
      }
    }
  }
  for (const part of partialNames) {
    const p = part.toLowerCase().trim()
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string' && r[0].toLowerCase().includes(p)) {
        return r.slice(3).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null))
      }
    }
  }
  return null
}

/**
 * Phủ tự động tiến độ lũy kế (VD: 9T/2026) từ `financial_statements.db` lên các năm đang chạy
 * chưa có kết quả năm (`quarter === 0`), giúp 1.139 mã không bị kẹt ở 0% / Q1/2026.
 */
function enrichBusinessPlanWithLatestFs(
  sym: string,
  payload: RawBusinessPlanPayload
): RawBusinessPlanPayload {
  if (!payload || !Array.isArray(payload.data) || payload.data.length === 0) return payload

  const fsQ = getLocalFinancialStatements(sym, 'quarter')
  if (!fsQ || !fsQ.fiscalDates || fsQ.fiscalDates.length === 0 || !fsQ.kqkd?.length) {
    return payload
  }

  const sector = detectFinancialSector(fsQ.kqkd || [], fsQ.cdkt || [])
  const kqkd = fsQ.kqkd
  const dates = fsQ.fiscalDates

  const revRow =
    sector === 'bank'
      ? findExactOrPartialRow(kqkd, ['tổng thu nhập hoạt động'], ['tổng thu nhập hoạt động'])
      : sector === 'securities'
      ? findExactOrPartialRow(kqkd, ['doanh thu hoạt động', 'cộng doanh thu hoạt động'], ['doanh thu hoạt động'])
      : sector === 'insurance'
      ? findExactOrPartialRow(
          kqkd,
          ['doanh thu thuần từ hoạt động kinh doanh bảo hiểm', 'doanh thu phí bảo hiểm thuần'],
          ['doanh thu thuần từ hoạt động kinh doanh bảo hiểm']
        )
      : findExactOrPartialRow(
          kqkd,
          ['doanh thu thuần về bán hàng và cung cấp dịch vụ', 'doanh thu thuần', 'doanh thu bán hàng và cung cấp dịch vụ'],
          ['doanh thu thuần']
        )

  const pbtRow = findExactOrPartialRow(
    kqkd,
    ['tổng lợi nhuận kế toán trước thuế', 'lợi nhuận kế toán trước thuế', 'lợi nhuận trước thuế'],
    ['lợi nhuận kế toán trước thuế', 'lợi nhuận trước thuế']
  )

  const patRow = findExactOrPartialRow(
    kqkd,
    ['lợi nhuận sau thuế thu nhập doanh nghiệp', 'lãi/(lỗ) thuần sau thuế', 'lợi nhuận sau thuế'],
    ['lợi nhuận sau thuế thu nhập', 'thuần sau thuế']
  )

  const enrichedYears = payload.data.map((yrObj) => {
    const yr = yrObj.year
    const qs = Array.isArray(yrObj.quarter) ? [...yrObj.quarter] : []
    const hasFullYear = qs.some((q) => q.quarter === 0)
    if (hasFullYear || !yr) return yrObj

    // Đếm số quý đã có trong business_plans.db
    const existingNonZeroQs = qs
      .filter(
        (q) =>
          q.quarter >= 1 &&
          q.quarter <= 4 &&
          ((q.isa3_report ?? 0) !== 0 || (q.isa16_report ?? 0) !== 0 || (q.isa22_report ?? 0) !== 0)
      )
      .map((q) => q.quarter)
    const existingMaxQ = existingNonZeroQs.length > 0 ? Math.max(...existingNonZeroQs) : 0

    // Tổng hợp tất cả các quý của năm `yr` có trong `financial_statements.db`
    let sumRev = 0
    let cntRev = 0
    let sumPbt = 0
    let cntPbt = 0
    let sumPat = 0
    let cntPat = 0

    for (let i = 0; i < dates.length; i++) {
      if (!dates[i]?.startsWith(`${yr}-`)) continue
      if (revRow && revRow[i] != null) {
        sumRev += revRow[i]!
        cntRev++
      }
      if (pbtRow && pbtRow[i] != null) {
        sumPbt += pbtRow[i]!
        cntPbt++
      }
      if (patRow && patRow[i] != null) {
        sumPat += patRow[i]!
        cntPat++
      }
    }

    const fsMaxQ = Math.max(cntRev, cntPbt, cntPat)
    if (fsMaxQ === 0 || fsMaxQ <= existingMaxQ) {
      return existingMaxQ > 0 ? { ...yrObj, ytdQuarterCount: existingMaxQ } : yrObj
    }

    const revBil = cntRev > 0 ? Math.round((sumRev / 1e9) * 100) / 100 : null
    const pbtBil = cntPbt > 0 ? Math.round((sumPbt / 1e9) * 100) / 100 : null
    const patBil = cntPat > 0 ? Math.round((sumPat / 1e9) * 100) / 100 : null

    const calcPct = (actual: number | null, plan: number | null | undefined): number | null => {
      if (actual == null || plan == null || plan <= 0) return null
      return Math.round((actual / plan) * 10000) / 100
    }

    const updatedQ5: BusinessPlanQuarterData = {
      quarter: 5,
      isa3_report: revBil,
      isa3_percent: calcPct(revBil, yrObj.isa3),
      isa16_report: pbtBil,
      isa16_percent: calcPct(pbtBil, yrObj.isa16),
      isa22_report: patBil,
      isa22_percent: calcPct(patBil, yrObj.isa22),
    }

    const filteredQs = qs.filter((q) => q.quarter !== 5)
    filteredQs.push(updatedQ5)

    return {
      ...yrObj,
      ytdQuarterCount: fsMaxQ,
      quarter: filteredQs,
    }
  })

  return {
    ...payload,
    data: enrichedYears,
  }
}

export function getLocalBusinessPlan(symbol: string): RawBusinessPlanPayload | null {
  try {
    if (!fs.existsSync(DB_PATH)) return null
    const sym = symbol.toUpperCase().trim()
    const db = getReadOnlyDb(DB_PATH)
    if (!db) return null
    const stmt = db.prepare(`
      SELECT plan_data, updated_source, updated_at
      FROM business_plans
      WHERE symbol = ?
    `)
    const row = stmt.get(sym) as { plan_data: string; updated_source: string; updated_at: string } | undefined
    if (!row || !row.plan_data) return null

    const data = JSON.parse(row.plan_data)
    const rawPayload: RawBusinessPlanPayload = {
      symbol: sym,
      updated: row.updated_source || row.updated_at,
      data: Array.isArray(data) ? data : data.data || [],
    }
    return enrichBusinessPlanWithLatestFs(sym, rawPayload)
  } catch {
    return null
  }
}

export function saveBusinessPlanToDb(symbol: string, payload: RawBusinessPlanPayload): boolean {
  try {
    const db = getBusinessPlanDb()
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO business_plans (
        symbol, plan_data, updated_source, updated_at
      ) VALUES (?, ?, ?, datetime('now', 'localtime'))
    `)

    stmt.run(
      symbol.toUpperCase().trim(),
      JSON.stringify(payload.data || []),
      payload.updated || new Date().toISOString()
    )
    return true
  } catch {
    return false
  }
}

function saveBusinessPlanToSupabaseAsync(symbol: string, payload: RawBusinessPlanPayload) {
  try {
    const supabase = getSupabase()
    if (!supabase) return
    supabase
      .from('business_plans')
      .upsert(
        {
          symbol: symbol.toUpperCase().trim(),
          plan_data: payload.data || [],
          updated_source: payload.updated || new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'symbol' }
      )
      .then(({ error }) => {
        if (error) console.warn(`[saveBusinessPlanToSupabaseAsync] Error ${symbol}:`, error.message)
      })
  } catch {}
}

export async function fetchAndCacheBusinessPlan(symbol: string): Promise<RawBusinessPlanPayload | null> {
  const sym = symbol.toUpperCase().trim()
  const url = `${API_BASE_URL}/${encodeURIComponent(sym)}`

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Origin: 'https://ruatichsan.com',
        Referer: `https://ruatichsan.com/company?symbol=${sym}`,
      },
      next: { revalidate: 86400 },
    })

    if (!res.ok) return null
    const decrypted = await decryptApiResponse(res)
    if (!decrypted || !Array.isArray(decrypted.data)) return null

    saveBusinessPlanToDb(sym, decrypted)
    saveBusinessPlanToSupabaseAsync(sym, decrypted)
    const enriched = enrichBusinessPlanWithLatestFs(sym, decrypted)
    PLAN_MEMORY_CACHE.set(sym, enriched)
    return enriched
  } catch (err) {
    console.error(`Lỗi fetch Kế hoạch KD online cho ${sym}:`, err)
    return null
  }
}

export async function getBusinessPlan(symbol: string): Promise<RawBusinessPlanPayload | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  const cachedPlan = PLAN_MEMORY_CACHE.get(sym)
  if (cachedPlan) return cachedPlan

  // 1. Local SQLite (< 0.1ms) + tự phủ lũy kế BCTC mới nhất
  const local = getLocalBusinessPlan(sym)
  if (local && Array.isArray(local.data) && local.data.length > 0) {
    PLAN_MEMORY_CACHE.set(sym, local)
    return local
  }

  // 2. Supabase Cloud (< 25ms)
  try {
    const supabase = getSupabase()
    if (supabase) {
      const fetchPromise = supabase
        .from('business_plans')
        .select('symbol, plan_data, updated_source, updated_at')
        .eq('symbol', sym)
        .maybeSingle()

      const timeoutPromise = new Promise((resolve) =>
        setTimeout(() => resolve({ data: null, error: new Error('Supabase query timeout') }), 2500)
      )

      const res = (await Promise.race([fetchPromise, timeoutPromise])) as { data?: any; error?: any }
      const data = res?.data
      const error = res?.error

      if (!error && data && data.plan_data) {
        const parsed: RawBusinessPlanPayload = {
          symbol: sym,
          updated: data.updated_source || data.updated_at,
          data: Array.isArray(data.plan_data) ? data.plan_data : data.plan_data.data || [],
        }
        saveBusinessPlanToDb(sym, parsed)
        const enriched = enrichBusinessPlanWithLatestFs(sym, parsed)
        PLAN_MEMORY_CACHE.set(sym, enriched)
        return enriched
      }
    }
  } catch (err) {
    console.error(`[getBusinessPlan] Lỗi đọc Supabase cho ${sym}:`, err)
  }

  return null
}
