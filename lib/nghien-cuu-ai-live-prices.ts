/**
 * Live & Daily Market Price + Score History Service cho Kho Nghiên Cứu AI
 *
 * Cơ chế lấy giá theo ngày chính xác, chịu lỗi tốt & không bao giờ bị đóng băng:
 *  1. Ưu tiên cao nhất: 24hMoney Live Quote API (lấy giá khớp lệnh/đóng cửa hôm nay,
 *     giá tham chiếu phiên trước `basic_price`, % tăng giảm trong ngày, ngày giao dịch).
 *  2. Nguồn lịch sử ngày (và dự phòng nếu 24hMoney lỗi): Entrade 1D OHLCV API
 *     (trả về đầy đủ giá đóng cửa 45–90 phiên gần nhất, bao gồm phiên hôm nay).
 *  3. Dự phòng ngoại tuyến: data/price_history/{TICKER}.json + nghien_cuu_ai_live_prices.json + manifest.
 *
 * Tất cả được cache trong bộ nhớ server (5 phút cho giá live, 1 giờ cho chuỗi lịch sử ngày)
 * để tải trang cực nhanh (<50ms khi warm cache, ~300ms khi cold) mà giá & điểm luôn đổi đúng theo ngày!
 */

import path from 'node:path'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { getAllStocks } from '@/lib/longlivestock'

export interface DailyQuoteSnapshot {
  symbol: string
  /** Thị giá mới nhất / giá đóng cửa hôm nay (k VNĐ/cp) */
  price: number
  /** Giá đóng cửa phiên giao dịch liền trước (k VNĐ/cp) */
  prevClose: number | null
  /** Mức thay đổi giá hôm nay so với phiên trước (k VNĐ/cp) */
  change: number
  /** % thay đổi giá hôm nay so với phiên trước (%) */
  changePercent: number
  /** Ngày giao dịch mới nhất (DD/MM/YYYY) */
  tradingDate: string | null
  /** Ngày ISO (YYYY-MM-DD) */
  tradingDateIso: string | null
  /** Giờ khớp lệnh gần nhất (HH:mm:ss) */
  tradingTime: string | null
  /** Nguồn dữ liệu thực tế */
  source: '24hmoney' | 'entrade' | 'local-history' | 'snapshot'
}

export interface DailyClosePoint {
  date: string // YYYY-MM-DD
  close: number // k VNĐ/cp
}

const QUOTE_CACHE_TTL_MS = 5 * 60 * 1000 // 5 phút
const HISTORY_CACHE_TTL_MS = 60 * 60 * 1000 // 1 giờ

const quoteBatchCache = new Map<string, { data: DailyQuoteSnapshot; expiresAt: number }>()
const historyCache = new Map<string, { points: DailyClosePoint[]; expiresAt: number }>()
const inFlightQuoteBySymbol = new Map<string, Promise<DailyQuoteSnapshot | null>>()
const inFlightHistoryByKey = new Map<string, Promise<DailyClosePoint[]>>()
let lastBatchFetchedAt: string | null = null

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const LIVE_PRICES_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'nghien_cuu_ai_live_prices.json')
const PRICE_HISTORY_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'price_history')

const REQUEST_HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
}

function normalizePriceK(raw: number | null | undefined): number | null {
  if (raw == null || isNaN(raw) || raw <= 0) return null
  const val = raw > 500 ? raw / 1000 : raw
  return Math.round(val * 100) / 100
}

function formatDatePairFromMs(ms: number | null | undefined): {
  ddmmyyyy: string | null
  iso: string | null
} {
  if (!ms || isNaN(ms)) return { ddmmyyyy: null, iso: null }
  // Dùng múi giờ Việt Nam (UTC+7) để không bị lệch ngày trên server UTC (Vercel)
  const vnDate = new Date(ms + 7 * 3600 * 1000)
  if (isNaN(vnDate.getTime())) return { ddmmyyyy: null, iso: null }
  const y = vnDate.getUTCFullYear()
  const m = String(vnDate.getUTCMonth() + 1).padStart(2, '0')
  const d = String(vnDate.getUTCDate()).padStart(2, '0')
  return {
    ddmmyyyy: `${d}/${m}/${y}`,
    iso: `${y}-${m}-${d}`,
  }
}

function isoToDdmmyyyy(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/**
 * Đọc lịch sử giá đóng cửa theo ngày từ ổ đĩa nội bộ data/price_history/{SYM}.json (cache RAM theo mtimeMs)
 */
function readLocalDailyHistory(symbol: string, maxDays: number): DailyClosePoint[] {
  try {
    const cleanSym = symbol.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
    if (!cleanSym) return []
    const fp = path.join(/*turbopackIgnore: true*/ PRICE_HISTORY_DIR, `${cleanSym}.json`)
    const parsed = readLiveJsonFile<{ points?: any[] } | null>(fp, null, 60_000)
    const pts = Array.isArray(parsed?.points) ? parsed.points : []
    const out: DailyClosePoint[] = []

    for (const pt of pts) {
      let iso: string | null = null
      if (typeof pt.time === 'number' && !isNaN(pt.time)) {
        iso = formatDatePairFromMs(pt.time * 1000).iso
      } else if (typeof pt.date === 'string') {
        const s = pt.date.trim()
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) iso = s
        else if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
          const [d, m, y] = s.split('/')
          iso = `${y}-${m}-${d}`
        }
      }
      const closeK = normalizePriceK(Number(pt.close))
      if (iso && closeK != null) {
        out.push({ date: iso, close: closeK })
      }
    }

    // Khử trùng lặp theo ngày, giữ điểm mới nhất
    const dedup = new Map<string, number>()
    for (const p of out) dedup.set(p.date, p.close)
    const sorted = Array.from(dedup.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, close]) => ({ date, close }))

    return sorted.slice(-maxDays)
  } catch {
    return []
  }
}

/**
 * Gọi 24hMoney lấy giá live/đóng cửa hôm nay + giá tham chiếu hôm qua cho 1 mã
 */
async function fetchSingle24hMoneyQuote(symbol: string): Promise<DailyQuoteSnapshot | null> {
  const sym = symbol.toUpperCase().trim()
  try {
    const url = `https://api-finance-t19.24hmoney.vn/v2/ios/stock/detail-even-deactivate?symbol=${encodeURIComponent(sym.toLowerCase())}`
    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    })
    if (!res.ok) return null

    const json = await res.json()
    const d = json?.data
    if (!d) return null

    const price = normalizePriceK(Number(d.match_price ?? d.close_price ?? d.price))
    if (price == null) return null

    const prevClose = normalizePriceK(Number(d.basic_price))
    const rawChange = Number(d.change)
    const change =
      !isNaN(rawChange) && isFinite(rawChange)
        ? Math.round((Math.abs(rawChange) > 500 ? rawChange / 1000 : rawChange) * 100) / 100
        : prevClose != null
          ? Math.round((price - prevClose) * 100) / 100
          : 0

    const rawPct = Number(d.change_percent)
    const changePercent =
      !isNaN(rawPct) && isFinite(rawPct)
        ? Math.round(rawPct * 100) / 100
        : prevClose && prevClose > 0
          ? Math.round(((price - prevClose) / prevClose) * 10000) / 100
          : 0

    const tsMs = Number(d.trading_date) || (d.updated_at ? Number(d.updated_at) * 1000 : null)
    const { ddmmyyyy, iso } = formatDatePairFromMs(tsMs)

    return {
      symbol: sym,
      price,
      prevClose,
      change,
      changePercent,
      tradingDate: ddmmyyyy,
      tradingDateIso: iso,
      tradingTime: d.time ? String(d.time) : null,
      source: '24hmoney',
    }
  } catch {
    return null
  }
}

/**
 * Lấy chuỗi giá đóng cửa 1D từ Entrade (với fallback VNDirect -> Local JSON)
 */
export async function fetchDailyCloseHistory(
  symbol: string,
  calendarDays: number = 95,
  forceRefresh: boolean = false
): Promise<DailyClosePoint[]> {
  const sym = symbol.toUpperCase().trim()
  if (!sym || sym === 'MACRO') return []

  const now = Date.now()
  const cached = historyCache.get(sym)
  if (!forceRefresh && cached) {
    if (cached.expiresAt > now) {
      return cached.points
    }
    // Stale-While-Revalidate trong RAM: trả ngay chuỗi cũ trong 0ms và làm mới ngầm ở background
    const bgKey = `${sym}:${calendarDays}`
    if (!inFlightHistoryByKey.has(bgKey)) {
      void fetchDailyCloseHistory(sym, calendarDays, true).catch(() => {})
    }
    return cached.points
  }

  const inflightKey = `${sym}:${calendarDays}`
  if (!forceRefresh) {
    const existing = inFlightHistoryByKey.get(inflightKey)
    if (existing) return existing
  }

  const task = (async (): Promise<DailyClosePoint[]> => {
    const toSec = Math.floor(Date.now() / 1000)
    const fromSec = toSec - calendarDays * 86400
    let points: DailyClosePoint[] = []

    // 1. Thử Entrade 1D OHLC
    try {
      const url = `https://services.entrade.com.vn/chart-api/v2/ohlcs/stock?from=${fromSec}&to=${toSec}&symbol=${encodeURIComponent(sym)}&resolution=1D`
      const res = await fetch(url, {
        headers: REQUEST_HEADERS,
        signal: AbortSignal.timeout(3500),
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        if (data && Array.isArray(data.t) && Array.isArray(data.c) && data.t.length > 0) {
          const dedup = new Map<string, number>()
          for (let i = 0; i < data.t.length; i++) {
            const { iso } = formatDatePairFromMs(Number(data.t[i]) * 1000)
            const closeK = normalizePriceK(Number(data.c[i]))
            if (iso && closeK != null) {
              dedup.set(iso, closeK)
            }
          }
          points = Array.from(dedup.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([date, close]) => ({ date, close }))
        }
      }
    } catch {
      // Fallback xuống VNDirect / Local bên dưới
    }

    // 2. Fallback VNDirect dchart nếu Entrade rỗng
    if (points.length === 0) {
      try {
        const url = `https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=${encodeURIComponent(sym)}&from=${fromSec}&to=${toSec}`
        const res = await fetch(url, {
          headers: REQUEST_HEADERS,
          signal: AbortSignal.timeout(3500),
          cache: 'no-store',
        })
        if (res.ok) {
          const data = await res.json()
          if (data?.s === 'ok' && Array.isArray(data.t) && Array.isArray(data.c)) {
            const dedup = new Map<string, number>()
            for (let i = 0; i < data.t.length; i++) {
              const { iso } = formatDatePairFromMs(Number(data.t[i]) * 1000)
              const closeK = normalizePriceK(Number(data.c[i]))
              if (iso && closeK != null) {
                dedup.set(iso, closeK)
              }
            }
            points = Array.from(dedup.entries())
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([date, close]) => ({ date, close }))
          }
        }
      } catch {
        // Fallback local
      }
    }

    // 3. Fallback đọc file lịch sử local
    if (points.length === 0) {
      points = readLocalDailyHistory(sym, 65)
    }

    // Lưu cache 1 giờ
    if (points.length > 0) {
      historyCache.set(sym, { points, expiresAt: Date.now() + HISTORY_CACHE_TTL_MS })
    }
    return points
  })().finally(() => {
    if (inFlightHistoryByKey.get(inflightKey) === task) {
      inFlightHistoryByKey.delete(inflightKey)
    }
  })

  inFlightHistoryByKey.set(inflightKey, task)
  return task
}

/**
 * Chạy các promise song song với giới hạn concurrency để không quá tải API nguồn
 */
async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let nextIdx = 0

  async function next() {
    while (nextIdx < items.length) {
      const idx = nextIdx++
      results[idx] = await worker(items[idx])
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next())
  await Promise.all(workers)
  return results
}

/**
 * Lấy giá fallback đồng bộ từ snapshot đĩa (cache RAM theo mtimeMs) & manifest (không gọi mạng)
 */
export function getStaticFallbackQuoteMap(): Map<string, DailyQuoteSnapshot> {
  const map = new Map<string, DailyQuoteSnapshot>()
  try {
    const liveObj = readLiveJsonFile<
      Record<string, { price: number; change?: number; changePercent?: number; tradingDate?: number }>
    >(LIVE_PRICES_FILE, {}, 30_000)
    for (const [sym, item] of Object.entries(liveObj)) {
      if (item && typeof item.price === 'number' && item.price > 0) {
        const key = sym.toUpperCase()
        const px = normalizePriceK(item.price) ?? item.price
        const chg = typeof item.change === 'number' ? item.change : 0
        const prev = Math.round((px - chg) * 100) / 100
        const { ddmmyyyy, iso } = formatDatePairFromMs(item.tradingDate)
        map.set(key, {
          symbol: key,
          price: px,
          prevClose: prev > 0 ? prev : null,
          change: chg,
          changePercent: typeof item.changePercent === 'number' ? item.changePercent : 0,
          tradingDate: ddmmyyyy,
          tradingDateIso: iso,
          tradingTime: null,
          source: 'snapshot',
        })
      }
    }
  } catch {}

  try {
    const stocks = getAllStocks()
    for (const s of stocks) {
      const key = (s.t || '').toUpperCase()
      if (key && s.px != null && s.px > 0 && !map.has(key)) {
        map.set(key, {
          symbol: key,
          price: normalizePriceK(s.px) ?? s.px,
          prevClose: null,
          change: 0,
          changePercent: 0,
          tradingDate: isoToDdmmyyyy(s.d || null),
          tradingDateIso: s.d || null,
          tradingTime: null,
          source: 'snapshot',
        })
      }
    }
  } catch {}

  return map
}

/**
 * Tải giá thị trường mới nhất theo ngày cho toàn bộ danh sách mã nghiên cứu AI (có in-flight coalescing chống thundering herd).
 * Trả về Map<TICKER, DailyQuoteSnapshot> + thời điểm cập nhật.
 */
export async function fetchAllResearchQuotes(
  tickers: string[],
  forceRefresh: boolean = false
): Promise<{
  quotes: Map<string, DailyQuoteSnapshot>
  fetchedAt: string
  latestTradingDate: string | null
}> {
  const unique = Array.from(
    new Set(tickers.map((t) => t.toUpperCase().trim()).filter((t) => t && t !== 'MACRO'))
  )
  const fallbackMap = getStaticFallbackQuoteMap()
  const result = new Map<string, DailyQuoteSnapshot>()
  const now = Date.now()
  const toFetch: string[] = []
  const staleToRevalidate: string[] = []

  for (const sym of unique) {
    const cached = quoteBatchCache.get(sym)
    if (!forceRefresh && cached) {
      result.set(sym, cached.data)
      if (cached.expiresAt <= now) {
        staleToRevalidate.push(sym)
      }
    } else {
      toFetch.push(sym)
    }
  }

  // Stale-While-Revalidate trong RAM: trả ngay giá đang có trong 1ms và tự cập nhật ngầm ở background
  if (staleToRevalidate.length > 0) {
    const unqueued = staleToRevalidate.filter((sym) => !inFlightQuoteBySymbol.has(sym))
    if (unqueued.length > 0) {
      void fetchAllResearchQuotes(unqueued, true).catch(() => {})
    }
  }

  if (toFetch.length > 0) {
    const fetched = await runWithConcurrency(toFetch, 16, async (sym) => {
      if (!forceRefresh) {
        const existing = inFlightQuoteBySymbol.get(sym)
        if (existing) return existing
      }

      const task = (async (): Promise<DailyQuoteSnapshot | null> => {
        // 1. Ưu tiên 24hMoney
        const q = await fetchSingle24hMoneyQuote(sym)
        if (q) return q

        // 2. Dự phòng Entrade 1D (lấy 2 phiên gần nhất)
        const hist = await fetchDailyCloseHistory(sym, 14, forceRefresh)
        if (hist.length > 0) {
          const last = hist[hist.length - 1]
          const prev = hist.length >= 2 ? hist[hist.length - 2] : null
          const chg = prev ? Math.round((last.close - prev.close) * 100) / 100 : 0
          const pct =
            prev && prev.close > 0
              ? Math.round(((last.close - prev.close) / prev.close) * 10000) / 100
              : 0
          return {
            symbol: sym,
            price: last.close,
            prevClose: prev?.close ?? null,
            change: chg,
            changePercent: pct,
            tradingDate: isoToDdmmyyyy(last.date),
            tradingDateIso: last.date,
            tradingTime: null,
            source: 'entrade' as const,
          }
        }

        // 3. Dự phòng snapshot tĩnh
        return fallbackMap.get(sym) ?? null
      })().finally(() => {
        if (inFlightQuoteBySymbol.get(sym) === task) {
          inFlightQuoteBySymbol.delete(sym)
        }
      })

      inFlightQuoteBySymbol.set(sym, task)
      return task
    })

    const finishedAt = Date.now()
    for (const item of fetched) {
      if (item) {
        result.set(item.symbol, item)
        quoteBatchCache.set(item.symbol, {
          data: item,
          expiresAt: finishedAt + QUOTE_CACHE_TTL_MS,
        })
      }
    }
    lastBatchFetchedAt = new Date(finishedAt).toISOString()
  }

  // Xác định ngày giao dịch mới nhất trong toàn danh mục
  let maxIso = ''
  let latestTradingDate: string | null = null
  for (const q of result.values()) {
    if (q.tradingDateIso && q.tradingDateIso > maxIso) {
      maxIso = q.tradingDateIso
      latestTradingDate = q.tradingDate
    }
  }

  return {
    quotes: result,
    fetchedAt: lastBatchFetchedAt || new Date(now).toISOString(),
    latestTradingDate,
  }
}

/**
 * Tải chuỗi lịch sử giá đóng cửa theo ngày cho nhiều mã cùng lúc (kèm ghép phiên live mới nhất nếu chưa có trong nến ngày)
 */
export async function fetchBatchDailyCloseHistories(
  tickers: string[],
  calendarDays: number = 95,
  liveQuotes?: Map<string, DailyQuoteSnapshot>,
  forceRefresh: boolean = false
): Promise<Map<string, DailyClosePoint[]>> {
  const unique = Array.from(
    new Set(tickers.map((t) => t.toUpperCase().trim()).filter((t) => t && t !== 'MACRO'))
  )

  const histories = await runWithConcurrency(unique, 16, async (sym) => {
    const pts = await fetchDailyCloseHistory(sym, calendarDays, forceRefresh)
    const cloned = pts.map((p) => ({ ...p }))

    // Nếu 24hMoney đã có giá phiên hôm nay (hoặc mới hơn điểm cuối của nến), cập nhật / nối thêm vào cuối chuỗi
    const q = liveQuotes?.get(sym)
    if (q && q.price > 0 && q.tradingDateIso) {
      const last = cloned[cloned.length - 1]
      if (!last || q.tradingDateIso > last.date) {
        cloned.push({ date: q.tradingDateIso, close: q.price })
      } else if (q.tradingDateIso === last.date) {
        last.close = q.price
      }
    }
    return [sym, cloned] as const
  })

  return new Map(histories)
}
