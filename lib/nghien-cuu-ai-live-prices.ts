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

const QUOTE_CACHE_TTL_MS = 5 * 60 * 1000 // 5 phút soft TTL (trả 0ms từ RAM)
const QUOTE_HARD_STALE_MS = 30 * 60 * 1000 // 30 phút hard expiry trong giờ giao dịch (ép await lấy giá mới)
const QUOTE_OFFHOURS_HARD_STALE_MS = 4 * 60 * 60 * 1000 // 4 giờ hard expiry ngoài phiên/cuối tuần
const HISTORY_CACHE_TTL_MS = 60 * 60 * 1000 // 1 giờ soft TTL
const HISTORY_HARD_STALE_MS = 4 * 60 * 60 * 1000 // 4 giờ hard expiry cho chuỗi nến 1D
const LIVE_FETCH_CONCURRENCY = 12

const quoteBatchCache = new Map<
  string,
  { data: DailyQuoteSnapshot; fetchedAtMs: number; expiresAt: number }
>()
const historyCache = new Map<
  string,
  { points: DailyClosePoint[]; fetchedAtMs: number; expiresAt: number }
>()
const inFlightQuoteBySymbol = new Map<string, Promise<DailyQuoteSnapshot | null>>()
const inFlightHistoryByKey = new Map<string, Promise<DailyClosePoint[]>>()
let lastBatchFetchedAt: string | null = null

interface VnTimeInfo {
  iso: string
  dayOfWeek: number
  minutesOfDay: number
  isWeekday: boolean
}

function getVnTimeInfo(nowMs: number): VnTimeInfo {
  const vn = new Date(nowMs + 7 * 3600 * 1000)
  const y = vn.getUTCFullYear()
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0')
  const d = String(vn.getUTCDate()).padStart(2, '0')
  const dayOfWeek = vn.getUTCDay()
  const minutesOfDay = vn.getUTCHours() * 60 + vn.getUTCMinutes()
  return {
    iso: `${y}-${m}-${d}`,
    dayOfWeek,
    minutesOfDay,
    isWeekday: dayOfWeek >= 1 && dayOfWeek <= 5,
  }
}

/**
 * Kiểm tra cache báo giá có quá cũ (hard-expired) cần await làm mới thay vì trả SWR hay không.
 * Ngăn tình trạng cache từ trước giờ mở cửa/hôm trước bị dính ngày cũ suốt nhiều giờ liền,
 * đồng thời chống lặp vô hạn vào ngày nghỉ lễ (chỉ ép await 1 lần sau 09:15 VN hoặc khi quá ngưỡng hard stale).
 */
function isQuoteHardExpired(
  cached: { data: DailyQuoteSnapshot; fetchedAtMs: number; expiresAt: number },
  nowMs: number,
  vnNow: VnTimeInfo
): boolean {
  if (cached.expiresAt > nowMs) return false
  // Cold-start disk seed (fetchedAtMs === 0) ưu tiên trả ngay + SWR nền để không chặn HTTP request đầu tiên
  if (cached.fetchedAtMs <= 0) return false

  // Ngày trong tuần đã qua 09:15 VN: nếu bản cache được tải trước 09:15 hôm nay và đang mang ngày cũ -> ép làm mới ngay
  if (
    vnNow.isWeekday &&
    vnNow.minutesOfDay >= 9 * 60 + 15 &&
    cached.data.tradingDateIso !== vnNow.iso
  ) {
    const fetchedVn = getVnTimeInfo(cached.fetchedAtMs)
    if (fetchedVn.iso < vnNow.iso || fetchedVn.minutesOfDay < 9 * 60 + 15) {
      return true
    }
  }

  const ageMs = nowMs - cached.fetchedAtMs
  const isMarketWindow =
    vnNow.isWeekday && vnNow.minutesOfDay >= 8 * 60 + 55 && vnNow.minutesOfDay <= 15 * 60 + 30
  return ageMs >= (isMarketWindow ? QUOTE_HARD_STALE_MS : QUOTE_OFFHOURS_HARD_STALE_MS)
}

function isHistoryHardExpired(
  cached: { points: DailyClosePoint[]; fetchedAtMs: number; expiresAt: number },
  nowMs: number,
  vnNow: VnTimeInfo
): boolean {
  if (cached.expiresAt > nowMs) return false
  if (cached.fetchedAtMs <= 0) return false
  if (nowMs - cached.fetchedAtMs >= HISTORY_HARD_STALE_MS) return true
  if (vnNow.isWeekday && vnNow.minutesOfDay >= 15 * 60 + 5) {
    const lastDate = cached.points[cached.points.length - 1]?.date
    const fetchedVn = getVnTimeInfo(cached.fetchedAtMs)
    if (
      (!lastDate || lastDate < vnNow.iso) &&
      (fetchedVn.iso < vnNow.iso || fetchedVn.minutesOfDay < 15 * 60 + 5)
    ) {
      return true
    }
  }
  return false
}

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
      signal: AbortSignal.timeout(4000),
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
 * Lấy chuỗi giá đóng cửa 1D từ RAM cache -> Disk snapshot (0ms, làm mới nền) -> Entrade / VNDirect.
 * Không bao giờ chặn request HTTP của người dùng khi ổ đĩa đã có dữ liệu lịch sử (trừ khi forceRefresh=true).
 */
export async function fetchDailyCloseHistory(
  symbol: string,
  calendarDays: number = 95,
  forceRefresh: boolean = false
): Promise<DailyClosePoint[]> {
  const sym = symbol.toUpperCase().trim()
  if (!sym || sym === 'MACRO') return []

  const now = Date.now()
  const vnNow = getVnTimeInfo(now)
  const bgKey = `${sym}:${calendarDays}`
  const cached = historyCache.get(sym)
  if (!forceRefresh && cached && cached.points.length > 0) {
    if (isHistoryHardExpired(cached, now, vnNow)) {
      // Cache đã hard-expired (quá 4h hoặc sau 15:05 phiên mới chưa có nến hôm nay) -> await làm mới thực sự
    } else {
      if (cached.expiresAt <= now && !inFlightHistoryByKey.has(bgKey)) {
        void fetchDailyCloseHistory(sym, calendarDays, true).catch(() => {})
      }
      return cached.points
    }
  }

  // Fast-path 0ms cho VPS khi cold start RAM (chỉ chạy khi chưa có cache RAM): trả ngay lịch sử từ data/price_history/{SYM}.json và làm mới nền từ Entrade
  if (!forceRefresh && !cached) {
    const localPts = readLocalDailyHistory(sym, 65)
    if (localPts.length > 0) {
      historyCache.set(sym, {
        points: localPts,
        fetchedAtMs: 0,
        expiresAt: now + 30_000, // Cache ngắn 30s trong lúc chờ background fetch ghi đè
      })
      if (!inFlightHistoryByKey.has(bgKey)) {
        void fetchDailyCloseHistory(sym, calendarDays, true).catch(() => {})
      }
      return localPts
    }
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

    // 3. Fallback đọc file lịch sử local hoặc bản cache cũ trong RAM nếu upstream tạm lỗi
    if (points.length === 0) {
      const localPts = readLocalDailyHistory(sym, 65)
      points = localPts.length > 0 ? localPts : (cached?.points ?? [])
    }

    // Lưu cache 1 giờ
    if (points.length > 0) {
      const finishedAt = Date.now()
      historyCache.set(sym, {
        points,
        fetchedAtMs: finishedAt,
        expiresAt: finishedAt + HISTORY_CACHE_TTL_MS,
      })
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
  const vnNow = getVnTimeInfo(now)
  const toFetch: string[] = []
  const staleToRevalidate: string[] = []

  for (const sym of unique) {
    const cached = quoteBatchCache.get(sym)
    if (!forceRefresh && cached) {
      if (isQuoteHardExpired(cached, now, vnNow)) {
        // Hard-expired -> ép đưa vào toFetch để await cập nhật giá mới nhất (fallback về cached.data nếu mạng lỗi)
        toFetch.push(sym)
        continue
      }
      result.set(sym, cached.data)
      if (cached.expiresAt <= now) {
        staleToRevalidate.push(sym)
      }
      continue
    }

    // Fast-path 0ms cho VPS khi cold start RAM: trả ngay snapshot giá đĩa (nghien_cuu_ai_live_prices.json)
    // và xếp lịch làm mới nền từ 24hMoney thay vì chặn HTTP request chờ 121 cuộc gọi mạng!
    if (!forceRefresh) {
      const diskFallback = fallbackMap.get(sym)
      if (diskFallback) {
        result.set(sym, diskFallback)
        quoteBatchCache.set(sym, {
          data: diskFallback,
          fetchedAtMs: 0,
          expiresAt: now + 30_000,
        })
        staleToRevalidate.push(sym)
        continue
      }
    }

    toFetch.push(sym)
  }

  // Stale-While-Revalidate trong nền: trả ngay dữ liệu RAM/Disk trong <10ms và cập nhật 24hMoney ở background
  if (staleToRevalidate.length > 0) {
    const unqueued = staleToRevalidate.filter((sym) => !inFlightQuoteBySymbol.has(sym))
    if (unqueued.length > 0) {
      void fetchAllResearchQuotes(unqueued, true).catch(() => {})
    }
  }

  if (toFetch.length > 0) {
    const fetched = await runWithConcurrency(toFetch, LIVE_FETCH_CONCURRENCY, async (sym) => {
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

        // 3. Dự phòng bản cache cũ trong RAM hoặc snapshot tĩnh nếu upstream tạm lỗi
        return quoteBatchCache.get(sym)?.data ?? fallbackMap.get(sym) ?? null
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
          fetchedAtMs: finishedAt,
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
 * Tải chuỗi lịch sử giá đóng cửa theo ngày cho nhiều mã cùng lúc (kèm ghép phiên live mới nhất nếu chưa có trong nến ngày).
 * Tối ưu VPS: khi forceRefresh=false, trả ngay RAM/Disk snapshot (<10ms) và xếp lịch làm mới nền có giới hạn concurrency (8 luồng).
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

  const now = Date.now()
  const vnNow = getVnTimeInfo(now)
  const result = new Map<string, DailyClosePoint[]>()
  const toFetchNow: string[] = []
  const toRefreshBg: string[] = []

  const appendLiveQuote = (sym: string, pts: DailyClosePoint[]): DailyClosePoint[] => {
    const cloned = pts.map((p) => ({ ...p }))
    const q = liveQuotes?.get(sym)
    if (q && q.price > 0 && q.tradingDateIso) {
      const last = cloned[cloned.length - 1]
      if (!last || q.tradingDateIso > last.date) {
        cloned.push({ date: q.tradingDateIso, close: q.price })
      } else if (q.tradingDateIso === last.date) {
        last.close = q.price
      }
    }
    return cloned
  }

  for (const sym of unique) {
    if (!forceRefresh) {
      const cached = historyCache.get(sym)
      if (cached && cached.points.length > 0) {
        if (isHistoryHardExpired(cached, now, vnNow)) {
          toFetchNow.push(sym)
          continue
        }
        result.set(sym, appendLiveQuote(sym, cached.points))
        if (cached.expiresAt <= now) {
          toRefreshBg.push(sym)
        }
        continue
      }

      const localPts = readLocalDailyHistory(sym, 65)
      if (localPts.length > 0) {
        historyCache.set(sym, {
          points: localPts,
          fetchedAtMs: 0,
          expiresAt: now + 30_000,
        })
        result.set(sym, appendLiveQuote(sym, localPts))
        toRefreshBg.push(sym)
        continue
      }
    }
    toFetchNow.push(sym)
  }

  // Làm mới nền có kiểm soát concurrency (tối đa 8 luồng) để không nghẽn socket VPS
  if (toRefreshBg.length > 0) {
    const unqueued = toRefreshBg.filter((sym) => !inFlightHistoryByKey.has(`${sym}:${calendarDays}`))
    if (unqueued.length > 0) {
      void runWithConcurrency(unqueued, 8, (sym) =>
        fetchDailyCloseHistory(sym, calendarDays, true).catch(() => [])
      ).catch(() => {})
    }
  }

  if (toFetchNow.length > 0) {
    const fetched = await runWithConcurrency(toFetchNow, LIVE_FETCH_CONCURRENCY, async (sym) => {
      const pts = await fetchDailyCloseHistory(sym, calendarDays, forceRefresh)
      return [sym, appendLiveQuote(sym, pts)] as const
    })
    for (const [sym, pts] of fetched) {
      result.set(sym, pts)
    }
  }

  return result
}
