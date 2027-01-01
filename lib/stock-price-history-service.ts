import fs from 'node:fs'
import path from 'node:path'
import { getLiveStockQuote, type LiveStockQuote } from './live-quote-service'

export interface DailyPricePoint {
  time: number // unix timestamp in seconds
  date: string // DD/MM/YYYY
  close: number // Giá đóng cửa theo VNĐ (ví dụ 73100)
  volume?: number
  open?: number // Giá mở cửa theo VNĐ
  high?: number // Giá cao nhất theo VNĐ
  low?: number // Giá thấp nhất theo VNĐ
}

export interface CandleDataPoint {
  time: string // 'YYYY-MM-DD'
  open: number // Đơn vị k VNĐ (ví dụ 27.50)
  high: number
  low: number
  close: number
  volume: number
  dateStr: string // 'DD/MM/YYYY'
  timestamp: number
}

export interface UnifiedStockQuote {
  price: number // VNĐ (ví dụ 70800)
  priceK: number // nghìn VNĐ (ví dụ 70.8)
  change: number | null // điểm tăng/giảm theo nghìn VNĐ (ví dụ +1.70)
  changePct: number | null // % tăng/giảm (ví dụ +2.46)
  tradingDate: string | null // DD/MM/YYYY (ví dụ 09/12/2026)
}

export interface StockPriceHistoryPayload {
  symbol: string
  updatedAt: string
  points: DailyPricePoint[]
}

const CACHE_DIR = path.join(process.cwd(), 'data', 'price_history')
const MEMORY_HISTORY_CACHE = new Map<string, { data: StockPriceHistoryPayload; years: number; expiresAt: number }>()
const LIVE_REFRESH_FAIL_COOLDOWN = new Map<string, number>()
const MEMORY_CACHE_TTL_MS = 10 * 60 * 1000 // 10 phút RAM cache
const FAIL_COOLDOWN_MS = 3 * 60 * 1000 // 3 phút cooldown khi API ngoài lỗi

/**
 * Tính ngày giao dịch gần nhất kỳ vọng theo giờ Việt Nam (UTC+7).
 * - Thứ 7 / Chủ nhật -> Thứ 6 gần nhất
 * - Ngày thường trước 09:00 giờ VN -> ngày giao dịch trước đó
 */
export function getExpectedLatestTradingDateYmd(nowMs: number = Date.now()): string {
  // Dịch sang UTC+7 để lấy năm/tháng/ngày/giờ theo giờ Việt Nam
  const vnMs = nowMs + 7 * 3600 * 1000
  const vn = new Date(vnMs)
  const day = vn.getUTCDay() // 0 = CN, 6 = T7
  const hour = vn.getUTCHours()

  let shiftDays = 0
  if (day === 6) {
    shiftDays = 1 // Thứ 7 -> Thứ 6
  } else if (day === 0) {
    shiftDays = 2 // Chủ nhật -> Thứ 6
  } else if (hour < 9) {
    shiftDays = day === 1 ? 3 : 1 // Thứ 2 trước 9h -> Thứ 6; các ngày khác -> hôm qua
  }

  const target = new Date(vnMs - shiftDays * 86400 * 1000)
  const y = target.getUTCFullYear()
  const m = String(target.getUTCMonth() + 1).padStart(2, '0')
  const d = String(target.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Kiểm tra xem ngày nến mới nhất (YYYY-MM-DD) đã cũ hơn ngày giao dịch gần nhất chưa.
 */
export function isCandleDateStale(lastYmd: string | null | undefined): boolean {
  if (!lastYmd || !/^\d{4}-\d{2}-\d{2}$/.test(lastYmd)) return true
  const expectedYmd = getExpectedLatestTradingDateYmd()
  return lastYmd < expectedYmd
}

function parseDmyToYmd(dmy: string | null | undefined): string | null {
  if (!dmy) return null
  const trimmed = dmy.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const m = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

/**
 * Đồng bộ giá live (SSI / 24hMoney) vào nến cuối cùng để giá header và biểu đồ nến luôn khớp 100%.
 */
export function mergeLiveQuoteIntoCandles(
  candles: CandleDataPoint[],
  quote: LiveStockQuote | null
): CandleDataPoint[] {
  if (!candles.length || !quote || !quote.priceK || quote.priceK <= 0) return candles
  const quoteYmd = parseDmyToYmd(quote.tradingDate)
  if (!quoteYmd) return candles

  const last = candles[candles.length - 1]
  // Bỏ qua nếu dữ liệu live cũ hơn nến cuối cùng
  if (quoteYmd < last.time) return candles

  const closeK = Math.round(quote.priceK * 100) / 100
  const openK = quote.openPrice && quote.openPrice > 0 ? normalizePriceUnit(quote.openPrice, closeK) : closeK
  const highK = quote.highestPrice && quote.highestPrice > 0 ? normalizePriceUnit(quote.highestPrice, Math.max(openK, closeK)) : Math.max(openK, closeK)
  const lowK = quote.lowestPrice && quote.lowestPrice > 0 ? normalizePriceUnit(quote.lowestPrice, Math.min(openK, closeK)) : Math.min(openK, closeK)
  const vol = quote.volume && quote.volume > 0 ? quote.volume : last.volume

  const result = [...candles]
  if (quoteYmd === last.time) {
    result[result.length - 1] = {
      ...last,
      open: quote.openPrice && quote.openPrice > 0 ? openK : last.open,
      high: Math.max(last.high, highK, closeK),
      low: Math.min(last.low, lowK, closeK),
      close: closeK,
      volume: quote.volume && quote.volume > 0 ? vol : last.volume,
    }
  } else {
    // Ngày giao dịch mới hơn nến cuối cùng -> nối thêm nến hôm nay
    const [y, m, d] = quoteYmd.split('-')
    const ts = Math.floor(new Date(`${quoteYmd}T00:00:00Z`).getTime() / 1000)
    result.push({
      time: quoteYmd,
      open: openK,
      high: Math.max(highK, openK, closeK),
      low: Math.min(lowK, openK, closeK),
      close: closeK,
      volume: quote.volume || 0,
      dateStr: `${d}/${m}/${y}`,
      timestamp: ts,
    })
  }
  return result
}

/**
 * Tạo đối tượng giá chuẩn duy nhất (Single Source of Truth) từ chuỗi nến đã ghép live quote.
 * Đảm bảo Header phía trên và Đồ thị nến phía dưới luôn khớp 100% giá, biến động và ngày giao dịch.
 */
export function buildUnifiedQuoteFromCandles(
  candles: CandleDataPoint[],
  liveQuote?: LiveStockQuote | null
): UnifiedStockQuote | null {
  if (!candles || candles.length === 0) {
    if (liveQuote && liveQuote.price > 0) {
      return {
        price: Math.round(liveQuote.price),
        priceK: Math.round(liveQuote.priceK * 100) / 100,
        change: liveQuote.change != null ? Math.round(liveQuote.change * 100) / 100 : null,
        changePct: liveQuote.changePercent != null ? Math.round(liveQuote.changePercent * 100) / 100 : null,
        tradingDate: liveQuote.tradingDate ?? null,
      }
    }
    return null
  }

  const last = candles[candles.length - 1]
  const prev = candles.length > 1 ? candles[candles.length - 2] : null
  const priceK = Math.round(last.close * 100) / 100
  const price = Math.round(priceK * 1000)

  const liveYmd = parseDmyToYmd(liveQuote?.tradingDate)
  const sameDateAsLive = Boolean(liveQuote && liveYmd && liveYmd === last.time)

  let change: number | null = null
  let changePct: number | null = null

  if (sameDateAsLive && liveQuote && liveQuote.change != null && liveQuote.changePercent != null) {
    change = Math.round(liveQuote.change * 100) / 100
    changePct = Math.round(liveQuote.changePercent * 100) / 100
  } else if (prev && prev.close > 0) {
    const diff = last.close - prev.close
    change = Math.round(diff * 100) / 100
    changePct = Math.round(((diff / prev.close) * 100) * 100) / 100
  }

  return {
    price,
    priceK,
    change,
    changePct,
    tradingDate: last.dateStr || last.time,
  }
}

function formatDDMMYYYY(sec: number): string {
  if (!sec || isNaN(sec)) return ''
  // Luôn quy đổi theo giờ Việt Nam (UTC+7) để tránh lệch lùi 1 ngày trên VPS chạy UTC
  const d = new Date(sec * 1000 + 7 * 3600 * 1000)
  if (isNaN(d.getTime())) return ''
  const day = String(d.getUTCDate()).padStart(2, '0')
  const month = String(d.getUTCMonth() + 1).padStart(2, '0')
  const year = d.getUTCFullYear()
  return `${day}/${month}/${year}`
}

function formatYYYYMMDD(sec: number): string {
  if (!sec || isNaN(sec)) return ''
  const d = new Date(sec * 1000 + 7 * 3600 * 1000)
  if (isNaN(d.getTime())) return ''
  const year = d.getUTCFullYear()
  const month = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateToTimeAndStrings(pt: any): { timeStr: string; dateStr: string; timestamp: number } | null {
  let timeStr = ''
  let dateStr = ''
  let timestamp = 0

  if (pt.time && typeof pt.time === 'number' && !isNaN(pt.time)) {
    timestamp = pt.time
    timeStr = formatYYYYMMDD(pt.time)
    dateStr = pt.date || formatDDMMYYYY(pt.time)
  }

  // Fallback to pt.date if timeStr is missing or invalid
  if (!timeStr || timeStr.includes('NaN')) {
    const rawDate = typeof pt.date === 'string' ? pt.date.trim() : ''
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      timeStr = rawDate
      const [y, m, d] = rawDate.split('-')
      dateStr = `${d}/${m}/${y}`
      timestamp = Math.floor(new Date(`${rawDate}T00:00:00Z`).getTime() / 1000)
    } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(rawDate)) {
      dateStr = rawDate
      const [d, m, y] = rawDate.split('/')
      timeStr = `${y}-${m}-${d}`
      timestamp = Math.floor(new Date(`${y}-${m}-${d}T00:00:00Z`).getTime() / 1000)
    }
  }

  if (!timeStr || timeStr.includes('NaN') || !/^\d{4}-\d{2}-\d{2}$/.test(timeStr)) {
    return null
  }

  return { timeStr, dateStr, timestamp }
}

function normalizePriceUnit(val: number | undefined | null, fallback: number = 0): number {
  if (val == null || isNaN(val)) return fallback
  if (val < 500) {
    return Math.round(val * 100) / 100
  }
  return Math.round((val / 1000) * 100) / 100
}

/**
 * Đọc lịch sử giá từ cache nội bộ data/price_history/{ticker}.json (0ms, 100% offline)
 */
export function getLocalPriceWeekly(ticker: string): { d: string; c: number; v: number }[] {
  try {
    const p = path.join(CACHE_DIR, `${ticker.toUpperCase().trim()}.json`)
    if (!fs.existsSync(p)) return []
    const raw = fs.readFileSync(p, 'utf-8')
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.points)) return []

    return parsed.points
      .map((pt: any) => {
        const info = parseDateToTimeAndStrings(pt)
        if (!info) return null
        return {
          d: info.timeStr,
          c: normalizePriceUnit(pt.close, 0),
          v: pt.volume || 0,
        }
      })
      .filter(Boolean) as { d: string; c: number; v: number }[]
  } catch {
    return []
  }
}

/**
 * Đọc nến giá TradingView trực tiếp từ cache nội bộ (0ms, 100% offline, không gọi network bên ngoài)
 */
export function getLocalStockCandles(symbol: string): CandleDataPoint[] {
  try {
    const sym = symbol.toUpperCase().trim()
    const p = path.join(CACHE_DIR, `${sym}.json`)
    if (!fs.existsSync(p)) return []
    const raw = fs.readFileSync(p, 'utf-8')
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.points) || parsed.points.length === 0) return []

    const sortedPoints = [...parsed.points].sort((a: any, b: any) => (a.time || 0) - (b.time || 0))
    const candleMap = new Map<string, CandleDataPoint>()

    for (const pt of sortedPoints) {
      const info = parseDateToTimeAndStrings(pt)
      if (!info) continue

      const { timeStr, dateStr, timestamp } = info
      const closeVal = normalizePriceUnit(pt.close, 0)
      const openVal = normalizePriceUnit(pt.open, closeVal)
      const highVal = normalizePriceUnit(pt.high, Math.max(openVal, closeVal))
      const lowVal = normalizePriceUnit(pt.low, Math.min(openVal, closeVal))
      const vol = pt.volume || 0

      if (candleMap.has(timeStr)) {
        const existing = candleMap.get(timeStr)!
        existing.high = Math.max(existing.high, highVal, closeVal)
        existing.low = Math.min(existing.low, lowVal, closeVal)
        existing.close = closeVal
        existing.volume = (existing.volume || 0) + vol
        existing.timestamp = timestamp
      } else {
        candleMap.set(timeStr, {
          time: timeStr,
          open: openVal,
          high: Math.max(highVal, openVal, closeVal),
          low: Math.min(lowVal, openVal, closeVal),
          close: closeVal,
          volume: vol,
          dateStr: dateStr || pt.date,
          timestamp: timestamp,
        })
      }
    }

    return Array.from(candleMap.values()).sort((a, b) => a.time.localeCompare(b.time))
  } catch {
    return []
  }
}

/**
 * Lấy lịch sử giá ngày của mã cổ phiếu trong N năm gần nhất.
 * Ưu tiên:
 * 1. Đọc cache nội bộ từ data/price_history/{symbol}.json nếu đã có đầy đủ OHLC.
 * 2. Lấy từ VNDirect TradingView Dchart API.
 * 3. Fallback sang DNSE Entrade API nếu VNDirect gặp lỗi.
 */
export async function getStockPriceHistory(
  symbol: string,
  years: number = 3,
  options?: { forceRefreshIfStale?: boolean }
): Promise<StockPriceHistoryPayload | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  const forceRefreshIfStale = options?.forceRefreshIfStale ?? false
  const now = Date.now()

  // 0. Kiểm tra RAM cache nóng (chỉ tái sử dụng nếu phạm vi years >= years yêu cầu)
  const memCached = MEMORY_HISTORY_CACHE.get(sym)
  if (memCached && memCached.expiresAt > now && memCached.years >= years) {
    return memCached.data
  }

  if (!fs.existsSync(CACHE_DIR)) {
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true })
    } catch {}
  }

  const cacheFile = path.join(CACHE_DIR, `${sym}.json`)

  let cachedPayload: StockPriceHistoryPayload | null = null
  let cachedLastYmd: string | null = null
  // 1. Kiểm tra cache đĩa cục bộ
  if (fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf-8'))
      if (cached && Array.isArray(cached.points) && cached.points.length > 0) {
        const normalizedPoints: DailyPricePoint[] = []
        for (const pt of cached.points) {
          const info = parseDateToTimeAndStrings(pt)
          if (!info) continue
          const toVnd = (val: number | undefined | null, fallback: number = 0) => {
            if (val == null || isNaN(val)) return fallback
            return val < 500 ? Math.round(val * 1000) : Math.round(val)
          }
          const c = toVnd(pt.close, 0)
          const o = toVnd(pt.open, c)
          const h = toVnd(pt.high, Math.max(o, c))
          const l = toVnd(pt.low, Math.min(o, c))
          normalizedPoints.push({
            time: info.timestamp,
            date: info.dateStr,
            open: o,
            high: h,
            low: l,
            close: c,
            volume: pt.volume || 0,
          })
          if (!cachedLastYmd || info.timeStr > cachedLastYmd) {
            cachedLastYmd = info.timeStr
          }
        }
        if (normalizedPoints.length > 0) {
          cachedPayload = {
            symbol: sym,
            updatedAt: cached.updatedAt || new Date().toISOString(),
            points: normalizedPoints,
          }
          const isStale = isCandleDateStale(cachedLastYmd)
          const inFailCooldown = (LIVE_REFRESH_FAIL_COOLDOWN.get(sym) || 0) > now
          // Nếu không yêu cầu làm mới, hoặc dữ liệu đã là phiên mới nhất, hoặc đang trong cooldown lỗi -> trả ngay 0ms
          if (!forceRefreshIfStale || !isStale || inFailCooldown) {
            MEMORY_HISTORY_CACHE.set(sym, { data: cachedPayload, years, expiresAt: now + MEMORY_CACHE_TTL_MS })
            return cachedPayload
          }
        }
      }
    } catch {}
  }

  const toSec = Math.floor(now / 1000)
  const fromSec = toSec - Math.max(1, years) * 365 * 86400

  const toVnd = (raw: number) => (raw < 500 ? Math.round(raw * 1000) : Math.round(raw))

  // 2. Dự phòng nạp từ VNDirect DChart API (để lấy đủ OHLCV)
  try {
    const vnUrl = `https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=${sym}&from=${fromSec}&to=${toSec}`
    const res = await fetch(vnUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    })

    if (res.ok) {
      const data = await res.json()
      if (data && data.s === 'ok' && Array.isArray(data.t) && data.t.length > 0) {
        const points: DailyPricePoint[] = []
        const times = data.t
        const opens = data.o || []
        const highs = data.h || []
        const lows = data.l || []
        const closes = data.c || []
        const volumes = data.v || []

        for (let i = 0; i < times.length; i++) {
          const rawClose = Number(closes[i]) || 0
          const rawOpen = Number(opens[i]) || rawClose
          const rawHigh = Number(highs[i]) || Math.max(rawOpen, rawClose)
          const rawLow = Number(lows[i]) || Math.min(rawOpen, rawClose)

          points.push({
            time: times[i],
            date: formatDDMMYYYY(times[i]),
            open: toVnd(rawOpen),
            high: toVnd(rawHigh),
            low: toVnd(rawLow),
            close: toVnd(rawClose),
            volume: Number(volumes[i]) || 0,
          })
        }

        const payload: StockPriceHistoryPayload = {
          symbol: sym,
          updatedAt: new Date().toISOString(),
          points,
        }

        MEMORY_HISTORY_CACHE.set(sym, { data: payload, years, expiresAt: now + MEMORY_CACHE_TTL_MS })
        try {
          fs.writeFileSync(cacheFile, JSON.stringify(payload), 'utf-8')
        } catch {}

        return payload
      }
    }
  } catch (e) {
    console.warn(`[StockPriceHistory] Lỗi nạp VNDirect cho ${sym}:`, e)
  }

  // 3. Fallback sang DNSE Entrade API
  try {
    const dnseUrl = `https://services.entrade.com.vn/chart-api/v2/ohlcs/stock?from=${fromSec}&to=${toSec}&symbol=${sym}&resolution=1D`
    const res = await fetch(dnseUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    })

    if (res.ok) {
      const data = await res.json()
      if (data && Array.isArray(data.t) && data.t.length > 0) {
        const points: DailyPricePoint[] = []
        const times = data.t
        const opens = data.o || []
        const highs = data.h || []
        const lows = data.l || []
        const closes = data.c || []
        const volumes = data.v || []

        for (let i = 0; i < times.length; i++) {
          const rawClose = Number(closes[i]) || 0
          const rawOpen = Number(opens[i]) || rawClose
          const rawHigh = Number(highs[i]) || Math.max(rawOpen, rawClose)
          const rawLow = Number(lows[i]) || Math.min(rawOpen, rawClose)

          points.push({
            time: times[i],
            date: formatDDMMYYYY(times[i]),
            open: toVnd(rawOpen),
            high: toVnd(rawHigh),
            low: toVnd(rawLow),
            close: toVnd(rawClose),
            volume: Number(volumes[i]) || 0,
          })
        }

        const payload: StockPriceHistoryPayload = {
          symbol: sym,
          updatedAt: new Date().toISOString(),
          points,
        }

        MEMORY_HISTORY_CACHE.set(sym, { data: payload, years, expiresAt: now + MEMORY_CACHE_TTL_MS })
        try {
          fs.writeFileSync(cacheFile, JSON.stringify(payload), 'utf-8')
        } catch {}

        return payload
      }
    }
  } catch (e) {
    console.warn(`[StockPriceHistory] Lỗi nạp DNSE cho ${sym}:`, e)
  }

  LIVE_REFRESH_FAIL_COOLDOWN.set(sym, now + FAIL_COOLDOWN_MS)

  // 4. Fallback cuối cùng: dùng cache cũ đã nạp (dù thiếu OHLC thì tự ước lượng)
  if (cachedPayload) {
    const enrichedPoints = cachedPayload.points.map((pt) => {
      const c = pt.close || 0
      return {
        ...pt,
        open: pt.open ?? c,
        high: pt.high ?? c,
        low: pt.low ?? c,
      }
    })
    return {
      ...cachedPayload,
      points: enrichedPoints,
    }
  }

  return null
}

/**
 * Lấy danh sách nến chuẩn cho TradingView (Lightweight Charts)
 * Đơn vị giá: k VNĐ (ví dụ 27.50, 34.63 như trên biểu đồ FireAnt)
 */
export async function getStockCandles(
  symbol: string,
  years: number = 3,
  options?: { forceRefreshIfStale?: boolean; mergeLiveQuote?: boolean }
): Promise<CandleDataPoint[]> {
  const history = await getStockPriceHistory(symbol, years, {
    forceRefreshIfStale: options?.forceRefreshIfStale ?? false,
  })
  if (!history || !Array.isArray(history.points) || history.points.length === 0) return []

  // Sắp xếp các điểm theo unix timestamp tăng dần
  const sortedPoints = [...history.points].sort((a, b) => (a.time || 0) - (b.time || 0))

  const candleMap = new Map<string, CandleDataPoint>()

  for (const pt of sortedPoints) {
    const info = parseDateToTimeAndStrings(pt)
    if (!info) continue

    const { timeStr, dateStr, timestamp } = info
    const closeVal = normalizePriceUnit(pt.close, 0)
    const openVal = normalizePriceUnit(pt.open, closeVal)
    const highVal = normalizePriceUnit(pt.high, Math.max(openVal, closeVal))
    const lowVal = normalizePriceUnit(pt.low, Math.min(openVal, closeVal))
    const vol = pt.volume || 0

    if (candleMap.has(timeStr)) {
      // Nếu cùng 1 ngày có nhiều điểm: gộp nến để tạo ra nến hợp nhất
      const existing = candleMap.get(timeStr)!
      existing.high = Math.max(existing.high, highVal, closeVal)
      existing.low = Math.min(existing.low, lowVal, closeVal)
      existing.close = closeVal
      existing.volume = (existing.volume || 0) + vol
      existing.timestamp = timestamp
    } else {
      candleMap.set(timeStr, {
        time: timeStr,
        open: openVal,
        high: Math.max(highVal, openVal, closeVal),
        low: Math.min(lowVal, openVal, closeVal),
        close: closeVal,
        volume: vol,
        dateStr: dateStr || pt.date,
        timestamp: timestamp,
      })
    }
  }

  // Đảm bảo danh sách trả về strictly sorted theo thời gian
  let candles = Array.from(candleMap.values()).sort((a, b) => a.time.localeCompare(b.time))

  if (options?.mergeLiveQuote) {
    try {
      const liveQuote = await getLiveStockQuote(symbol)
      candles = mergeLiveQuoteIntoCandles(candles, liveQuote)
    } catch {}
  }

  return candles
}
