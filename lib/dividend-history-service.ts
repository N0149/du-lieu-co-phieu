import fs from 'node:fs'
import path from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getReadOnlyDb, createLruCache } from './sqlite-cache'

const LOCAL_DIV_LRU = createLruCache<DividendHistoryPayload>(300, 15 * 60 * 1000)
const DIV_NEGATIVE_LRU = createLruCache<boolean>(500, 60 * 1000)

export interface DividendEventItem {
  date: string
  cashVnd: number | null
  stockPct: number | null
  texts: string[]
  execDate?: string | null
  eventTitle?: string
  eventType?: 'cash' | 'stock' | 'rights' | 'other'
}

export interface DividendHistoryPayload {
  symbol: string
  events: DividendEventItem[]
}

const RIGHTS_RE = /quyền mua|cđhh|cổ đông hiện hữu|chào bán|esop|riêng lẻ|phát hành thêm/i
const STOCK_DIV_RE = /cổ tức bằng cổ phiếu|thưởng bằng cổ|cổ phiếu thưởng/i

function formatSingleEventPart(part: string): string {
  const text = part.trim()
  if (!text) return ''

  // Khớp mẫu: "Trả cổ tức bằng tiền mặt - Đợt 2 2025 - 500 VND"
  const m1 = text.match(/^Trả cổ tức bằng tiền mặt\s*-\s*Đợt\s*(\d+)\s*(\d{4})\s*-\s*([\d,.]+)\s*VND$/i)
  if (m1) {
    const val = m1[3].replace(/,/g, '.')
    return `Cổ tức đợt ${m1[1]}/${m1[2]} bằng tiền, ${val}đ/CP`
  }

  // Khớp mẫu: "Trả cổ tức bằng tiền mặt - Cả năm 2024 - 2,000 VND"
  const m2 = text.match(/^Trả cổ tức bằng tiền mặt\s*-\s*Cả năm\s*(\d{4})\s*-\s*([\d,.]+)\s*VND$/i)
  if (m2) {
    const val = m2[2].replace(/,/g, '.')
    return `Cổ tức năm ${m2[1]} bằng tiền, ${val}đ/CP`
  }

  // Khớp mẫu quyền mua: "Phát hành cổ phiếu - Quyền mua CP cho Cổ đông hiện hữu tỉ lệ 50.0%"
  const m3 = text.match(/Quyền mua CP cho Cổ đông hiện hữu\s*tỉ lệ\s*([\d.]+)%/i)
  if (m3) {
    const pct = parseFloat(m3[1])
    let ratio = `${pct}%`
    if (Math.abs(pct - 50) < 0.1) ratio = '2:1'
    else if (Math.abs(pct - 100) < 0.1) ratio = '1:1'
    else if (Math.abs(pct - 20) < 0.1) ratio = '5:1'
    else if (Math.abs(pct - 25) < 0.1) ratio = '4:1'
    const priceMatch = text.match(/giá\s*([\d.,]+)\s*(?:đ|vnd)/i)
    return priceMatch
      ? `Phát hành CP cho CĐHH, tỷ lệ ${ratio}, giá ${priceMatch[1]}đ/CP`
      : `Phát hành CP cho CĐHH, tỷ lệ ${ratio}`
  }

  // Khớp mẫu: "Phát hành cổ phiếu - Trả Cổ tức bằng Cổ phiếu tỉ lệ 200.0%"
  const mStockIssue = text.match(/^Phát hành cổ phiếu\s*-\s*(Trả\s+)?(Cổ tức bằng Cổ phiếu|Cổ phiếu thưởng)\s*(.*)/i)
  if (mStockIssue) {
    return `${mStockIssue[2]} ${mStockIssue[3].trim()}`.trim()
  }

  // Khớp mẫu: "Trả cổ tức bằng cổ phiếu - Tỷ lệ 10%"
  const m4 = text.match(/^Trả cổ tức bằng cổ phiếu\s*-\s*(.*)/i)
  if (m4) {
    return `Cổ tức bằng cổ phiếu, ${m4[1].trim()}`
  }

  return text
    .replace(/^Trả cổ tức bằng tiền mặt - /i, 'Cổ tức bằng tiền: ')
    .replace(/^Trả cổ tức bằng cổ phiếu - /i, 'Cổ tức bằng cổ phiếu: ')
    .replace(/^Phát hành cổ phiếu - /i, 'Phát hành CP: ')
}

export function formatEventTitle(
  text: string | string[],
  cashVnd: number | null,
  stockPct: number | null
): string {
  const parts = Array.isArray(text)
    ? text.map((t) => String(t || '').trim()).filter(Boolean)
    : String(text || '')
        .split(/\s+&\s+/)
        .map((t) => t.trim())
        .filter(Boolean)

  if (parts.length === 0) {
    if (cashVnd && cashVnd > 0) return `Cổ tức bằng tiền, ${cashVnd.toLocaleString('vi-VN')}đ/CP`
    if (stockPct && stockPct > 0) {
      const p = stockPct < 1 ? Math.round(stockPct * 100) / 100 : Math.round(stockPct * 10) / 10
      return `Cổ tức bằng cổ phiếu, tỷ lệ ${p}%`
    }
    return 'Sự kiện doanh nghiệp'
  }

  return parts.map(formatSingleEventPart).filter(Boolean).join(' & ')
}

function extractStockPctFromTexts(texts: string[]): number | null {
  if (!Array.isArray(texts) || texts.length === 0) return null
  for (const raw of texts) {
    const t = String(raw || '').trim()
    if (!t || RIGHTS_RE.test(t) || !STOCK_DIV_RE.test(t)) continue
    // Mẫu: "tỷ lệ 13%" hoặc "tỉ lệ 12.5%"
    const pctMatch = t.match(/t[ỷỉ]\s*lệ\s*([\d.,]+)\s*%/i)
    if (pctMatch) {
      const v = parseFloat(pctMatch[1].replace(',', '.'))
      if (Number.isFinite(v) && v > 0 && v <= 1000) return v
    }
    // Mẫu: "tỷ lệ 100:15" hoặc "tỷ lệ 5:1"
    const ratioMatch = t.match(/t[ỷỉ]\s*lệ\s*([\d.,]+)\s*:\s*([\d.,]+)/i)
    if (ratioMatch) {
      const base = parseFloat(ratioMatch[1].replace(',', '.'))
      const bonus = parseFloat(ratioMatch[2].replace(',', '.'))
      if (Number.isFinite(base) && base > 0 && Number.isFinite(bonus) && bonus > 0) {
        const pct = (bonus / base) * 100
        if (pct > 0 && pct <= 1000) {
          return pct < 1 ? Math.round(pct * 1000) / 1000 : Math.round(pct * 10) / 10
        }
      }
    }
  }
  return null
}

let corporateEventsCache: Record<string, Array<{ gd_khq?: string; ngay_thuc_hien?: string | null; title_event?: string }>> | null = null

function getCorporateEventsMap() {
  if (corporateEventsCache !== null) return corporateEventsCache
  try {
    const p = path.join(process.cwd(), 'data', 'widata_archive', 'company', 'corporate_events.json')
    if (fs.existsSync(p)) {
      corporateEventsCache = JSON.parse(fs.readFileSync(p, 'utf-8'))
      return corporateEventsCache
    }
  } catch {}
  corporateEventsCache = {}
  return corporateEventsCache
}

function enrichEvents(sym: string, rawEvents: DividendEventItem[]): DividendEventItem[] {
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) return []

  const corpMap = getCorporateEventsMap()
  const corpList = corpMap ? corpMap[sym.toUpperCase()] : null

  return rawEvents.map((e) => {
    const textsArr = Array.isArray(e.texts) ? e.texts.filter(Boolean) : []
    const resolvedStockPct =
      e.stockPct != null && Number.isFinite(Number(e.stockPct)) && Number(e.stockPct) > 0
        ? Number(e.stockPct)
        : extractStockPctFromTexts(textsArr)

    const title = formatEventTitle(textsArr, e.cashVnd, resolvedStockPct)

    let exec = e.execDate || null
    if (!exec && corpList && corpList.length > 0) {
      const match = corpList.find((c) => c.gd_khq === e.date && c.ngay_thuc_hien)
      if (match?.ngay_thuc_hien) {
        exec = match.ngay_thuc_hien
      }
    }

    const hasCash = e.cashVnd != null && e.cashVnd > 0
    const hasStock = resolvedStockPct != null && resolvedStockPct > 0
    // Chỉ phân loại 'rights' khi thực sự là quyền mua / phát hành tăng vốn, không quét nhầm "Phát hành cổ phiếu - Trả Cổ tức bằng Cổ phiếu"
    const isRights = textsArr.some((t) => RIGHTS_RE.test(t) && !STOCK_DIV_RE.test(t))

    let type: 'cash' | 'stock' | 'rights' | 'other' = 'other'
    if (isRights) type = 'rights'
    else if (hasCash && hasStock) type = 'cash'
    else if (hasStock) type = 'stock'
    else if (hasCash) type = 'cash'

    return {
      ...e,
      stockPct: resolvedStockPct,
      eventTitle: title,
      execDate: exec,
      eventType: type,
    }
  })
}

let supabaseInstance: SupabaseClient | null = null
function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  supabaseInstance = createClient(url, key)
  return supabaseInstance
}

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const DIV_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'dividend_history')
const DB_DIV_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'dividend_history.db')

export async function getDividendHistory(symbol: string): Promise<DividendHistoryPayload | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  // 1. Đọc từ LRU Cache RAM (< 0.005ms)
  const lruDiv = LOCAL_DIV_LRU.get(sym)
  if (lruDiv) return lruDiv
  if (DIV_NEGATIVE_LRU.get(sym)) return null

  // 2. Đọc từ SQLite dividend_history.db (Singleton pool < 0.05ms, nhanh hơn đọc từng file JSON)
  try {
    const db = getReadOnlyDb(DB_DIV_PATH)
    if (db) {
      const row = db.prepare('SELECT events_json FROM dividend_history WHERE symbol = ?').get(sym) as
        | { events_json?: string }
        | undefined
      if (row?.events_json) {
        const events = JSON.parse(row.events_json)
        if (Array.isArray(events)) {
          const payload: DividendHistoryPayload = {
            symbol: sym,
            events: enrichEvents(sym, events),
          }
          LOCAL_DIV_LRU.set(sym, payload)
          return payload
        }
      }
    }
  } catch {}

  // 3. Dự phòng đọc từ file JSON cục bộ (cũng lưu vào LRU để tránh đọc đĩa lặp lại)
  const cacheFile = path.join(DIV_DIR, `${sym}.json`)
  if (fs.existsSync(cacheFile)) {
    try {
      const raw = fs.readFileSync(cacheFile, 'utf-8')
      const data = JSON.parse(raw)
      if (data && Array.isArray(data.events)) {
        const payload: DividendHistoryPayload = {
          symbol: sym,
          events: enrichEvents(sym, data.events),
        }
        LOCAL_DIV_LRU.set(sym, payload)
        return payload
      }
    } catch {}
  }

  // 4. Đọc từ Supabase Cloud Database (< 25ms trên môi trường cloud/Vercel)
  try {
    const supabase = getSupabase()
    if (supabase) {
      const { data, error } = await supabase
        .from('dividend_history')
        .select('events_json')
        .eq('symbol', sym)
        .maybeSingle()
      if (!error && data?.events_json) {
        const events = Array.isArray(data.events_json)
          ? data.events_json
          : typeof data.events_json === 'string'
            ? JSON.parse(data.events_json)
            : []
        if (events.length > 0) {
          const payload: DividendHistoryPayload = {
            symbol: sym,
            events: enrichEvents(sym, events),
          }
          LOCAL_DIV_LRU.set(sym, payload)
          return payload
        }
      }
    }
  } catch {}

  DIV_NEGATIVE_LRU.set(sym, true)
  return null
}
