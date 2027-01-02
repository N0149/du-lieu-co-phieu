/**
 * EOD Order Book & Intraday Matched Orders Service
 *
 * Kiến trúc tối ưu chi phí 0đ cho web dữ liệu chốt phiên 1 lần/ngày (EOD):
 * 1. Đọc trực tiếp snapshot nội bộ `data/intraday_eod/{SYMBOL}.json` (0ms, không gọi mạng ngoài).
 * 2. Sổ lệnh 3 bước giá đóng cửa kết hợp từ `data/ssi_live_quotes.json` (do cron 15:10 chốt 1 lần cho toàn bộ 1.520 mã).
 * 3. Nếu một mã chưa có file snapshot (ví dụ lần đầu truy cập trước khi cron 15:15 chạy),
 *    hệ thống tự động tải 1 lần từ SSI (fallback Vietcap), rồi lưu cứng ra đĩa cho toàn bộ khách sau đọc 0ms.
 */

import fs from 'node:fs'
import path from 'node:path'
import {
  getLiveStockQuote,
  type LiveStockQuote,
  type OrderBookLevel,
  type StockOrderBookSnapshot,
} from '@/lib/live-quote-service'
import { getLocalSsiQuote } from '@/lib/ssi-market-sync'

export interface IntradayMatchItem {
  /** Giờ khớp HH:mm:ss */
  t: string
  /** Giá khớp theo nghìn VNĐ (ví dụ 25.55) */
  p: number
  /** Chênh lệch so với giá tham chiếu theo nghìn VNĐ (ví dụ +0.05) */
  c: number
  /** Khối lượng khớp (cổ phiếu) */
  v: number
  /** Phe chủ động: M = Chủ động mua, B = Chủ động bán, '' = ATO/ATC/không xác định */
  s: 'M' | 'B' | ''
}

export interface StockOrderBookStats {
  totalOrders: number
  avgVolumePerOrder: number
  activeBuyVol: number
  activeSellVol: number
  buyPct: number
  sellPct: number
  /** true nếu mã thanh khoản rất lớn vượt quá giới hạn lưu gần nhất */
  isPartial: boolean
}

export interface StockOrderBookPayload {
  symbol: string
  tradingDate: string | null // DD/MM/YYYY
  updatedAt: string // ISO string
  price: number | null // nghìn VNĐ
  refPrice: number | null // nghìn VNĐ
  ceilingPrice: number | null // nghìn VNĐ
  floorPrice: number | null // nghìn VNĐ
  totalVolume: number | null
  orderBook: StockOrderBookSnapshot
  matches: IntradayMatchItem[]
  stats: StockOrderBookStats
  source: 'snapshot' | 'ssi' | 'vietcap'
}

const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'intraday_eod')

const SSI_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Origin: 'https://iboard.ssi.com.vn',
  Referer: 'https://iboard.ssi.com.vn/',
}

const VIETCAP_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Content-Type': 'application/json',
  Origin: 'https://trading.vietcap.com.vn',
  Referer: 'https://trading.vietcap.com.vn/',
}

// RAM cache nhẹ để phục vụ tức thì 0ms khi nhiều người cùng xem 1 mã
const MEMORY_CACHE = new Map<string, { data: StockOrderBookPayload; expiresAt: number }>()
const MAX_MEMORY_ENTRIES = 300

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function toPriceK(vnd: number | null | undefined): number | null {
  if (vnd == null || !Number.isFinite(vnd) || vnd <= 0) return null
  // Đầu vào từ LiveStockQuote luôn là đơn vị VNĐ (kể cả cổ phiếu mệnh giá < 1.000đ như 400đ -> 0.40 k₫)
  return round2(vnd / 1000)
}

function parseDdMmYyyyToYmd(ddMmYyyy: string | null | undefined): string | null {
  if (!ddMmYyyy) return null
  const m = String(ddMmYyyy).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

function getExpectedLatestTradingDateYmd(): string {
  // Tính ngày giao dịch kỳ vọng gần nhất theo giờ Việt Nam (UTC+7)
  const vn = new Date(Date.now() + 7 * 3600 * 1000)
  const dow = vn.getUTCDay() // 0 = CN, 6 = T7
  const mins = vn.getUTCHours() * 60 + vn.getUTCMinutes()
  let backDays = 0
  if (dow === 6) backDays = 1 // T7 -> T6
  else if (dow === 0) backDays = 2 // CN -> T6
  else if (mins < 9 * 60) backDays = dow === 1 ? 3 : 1 // Trước giờ mở cửa -> phiên liền trước
  const target = new Date(vn.getTime() - backDays * 86400 * 1000)
  const y = target.getUTCFullYear()
  const m = String(target.getUTCMonth() + 1).padStart(2, '0')
  const d = String(target.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function diffCalendarDays(ymdA: string, ymdB: string): number {
  const msA = Date.parse(`${ymdA}T00:00:00Z`)
  const msB = Date.parse(`${ymdB}T00:00:00Z`)
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 999
  return Math.round((msA - msB) / 86400_000)
}

function getVnNowParts(): { hour: number; minute: number; dayOfWeek: number; ddMmYyyy: string } {
  const vn = new Date(Date.now() + 7 * 3600 * 1000)
  const dd = String(vn.getUTCDate()).padStart(2, '0')
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0')
  const yyyy = vn.getUTCFullYear()
  return {
    hour: vn.getUTCHours(),
    minute: vn.getUTCMinutes(),
    dayOfWeek: vn.getUTCDay(), // 0 = CN, 6 = T7
    ddMmYyyy: `${dd}/${mm}/${yyyy}`,
  }
}

function isMarketHoursVn(): boolean {
  const { hour, minute, dayOfWeek } = getVnNowParts()
  if (dayOfWeek === 0 || dayOfWeek === 6) return false
  const mins = hour * 60 + minute
  // 09:00 - 11:32 hoặc 13:00 - 15:02
  return (mins >= 9 * 60 && mins <= 11 * 60 + 32) || (mins >= 13 * 60 && mins <= 15 * 60 + 2)
}

function formatUnixSecToVnTime(sec: number): string {
  const d = new Date(sec * 1000 + 7 * 3600 * 1000)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  const ss = String(d.getUTCSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function formatIsoToDdMmYyyy(iso: string | null | undefined): string | null {
  if (!iso) return null
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return null
}

function emptyOrderBook(): StockOrderBookSnapshot {
  return {
    bids: [],
    asks: [],
    totalBidVol: 0,
    totalAskVol: 0,
    activeBuyVol: null,
    activeSellVol: null,
  }
}

function buildStats(
  matches: IntradayMatchItem[],
  orderBook: StockOrderBookSnapshot,
  totalVolume: number | null,
  maxFetchLimit: number
): StockOrderBookStats {
  const totalOrders = matches.length
  const sumMatchVol = matches.reduce((acc, m) => acc + (m.v || 0), 0)
  const avgVolumePerOrder = totalOrders > 0 ? Math.round(sumMatchVol / totalOrders) : 0

  let buyFromMatches = 0
  let sellFromMatches = 0
  for (const m of matches) {
    if (m.s === 'M') buyFromMatches += m.v
    else if (m.s === 'B') sellFromMatches += m.v
  }

  const activeBuyVol =
    orderBook.activeBuyVol != null && orderBook.activeBuyVol >= 0
      ? orderBook.activeBuyVol
      : buyFromMatches
  const activeSellVol =
    orderBook.activeSellVol != null && orderBook.activeSellVol >= 0
      ? orderBook.activeSellVol
      : sellFromMatches

  const totalSide = activeBuyVol + activeSellVol
  const buyPct = totalSide > 0 ? round2((activeBuyVol / totalSide) * 100) : 0
  const sellPct = totalSide > 0 ? round2(100 - buyPct) : 0

  const isPartial =
    totalOrders >= maxFetchLimit &&
    totalVolume != null &&
    totalVolume > sumMatchVol * 1.05

  return {
    totalOrders,
    avgVolumePerOrder,
    activeBuyVol,
    activeSellVol,
    buyPct,
    sellPct,
    isPartial,
  }
}

function getSnapshotPath(symbol: string): string {
  const safe = symbol.replace(/[^A-Z0-9_-]/g, '')
  return path.join(SNAPSHOT_DIR, `${safe}.json`)
}

function readDiskSnapshot(symbol: string): StockOrderBookPayload | null {
  try {
    const filePath = getSnapshotPath(symbol)
    if (!fs.existsSync(filePath)) return null
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StockOrderBookPayload
    if (!raw || raw.symbol !== symbol || !raw.orderBook || !Array.isArray(raw.matches)) {
      return null
    }
    return raw
  } catch {
    return null
  }
}

function writeDiskSnapshot(payload: StockOrderBookPayload): void {
  try {
    if (!fs.existsSync(SNAPSHOT_DIR)) {
      fs.mkdirSync(SNAPSHOT_DIR, { recursive: true })
    }
    const filePath = getSnapshotPath(payload.symbol)
    const tmpPath = `${filePath}.tmp.${process.pid}`
    fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf-8')
    fs.renameSync(tmpPath, filePath)
  } catch {
    // Bỏ qua nếu môi trường read-only
  }
}

function setMemoryCache(symbol: string, payload: StockOrderBookPayload) {
  if (MEMORY_CACHE.size >= MAX_MEMORY_ENTRIES) {
    const firstKey = MEMORY_CACHE.keys().next().value
    if (firstKey) MEMORY_CACHE.delete(firstKey)
  }
  // Trong giờ giao dịch cache RAM 5 phút; ngoài giờ (EOD) cache RAM 30 phút (vẫn đọc đĩa nếu cần)
  const ttlMs = isMarketHoursVn() ? 5 * 60 * 1000 : 30 * 60 * 1000
  MEMORY_CACHE.set(symbol, { data: payload, expiresAt: Date.now() + ttlMs })
}

async function fetchVietcapQuoteFallback(symbol: string): Promise<LiveStockQuote | null> {
  try {
    const res = await fetch('https://trading.vietcap.com.vn/api/price/symbols/getList', {
      method: 'POST',
      headers: VIETCAP_HEADERS,
      body: JSON.stringify({ symbols: [symbol] }),
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const arr = (await res.json()) as any[]
    const item = Array.isArray(arr) ? arr[0] : null
    if (!item) return null

    const listing = item.listingInfo || {}
    const bidAsk = item.bidAsk || {}
    const mp = item.matchPrice || {}

    const refVnd = Number(listing.refPrice) || null
    const ceilVnd = Number(listing.ceiling) || null
    const floorVnd = Number(listing.floor) || null
    const matchVnd = Number(mp.matchPrice || mp.referencePrice || refVnd || 0)
    const totalVol = Number(mp.accumulatedVolume || 0)

    const parseVcLevels = (levels: any[]): OrderBookLevel[] => {
      if (!Array.isArray(levels)) return []
      return levels
        .slice(0, 3)
        .map((lv) => {
          const p = Number(lv?.price)
          const v = Number(lv?.volume)
          if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(v) || v <= 0) return null
          return { price: Math.round(p), priceK: round2(p / 1000), volume: Math.round(v) }
        })
        .filter((x): x is OrderBookLevel => x !== null)
    }

    const bids = parseVcLevels(bidAsk.bidPrices)
    const asks = parseVcLevels(bidAsk.askPrices)

    const orderBook: StockOrderBookSnapshot = {
      bids,
      asks,
      totalBidVol: bids.reduce((sum, l) => sum + l.volume, 0),
      totalAskVol: asks.reduce((sum, l) => sum + l.volume, 0),
      activeBuyVol: null,
      activeSellVol: null,
    }

    const priceVnd = matchVnd > 0 ? Math.round(matchVnd) : refVnd ? Math.round(refVnd) : 0
    const changeVnd = refVnd && priceVnd > 0 ? priceVnd - refVnd : 0
    const changePct = refVnd && priceVnd > 0 ? round2((changeVnd / refVnd) * 100) : 0

    return {
      symbol,
      price: priceVnd,
      priceK: round2(priceVnd / 1000),
      change: round2(changeVnd / 1000),
      changePercent: changePct,
      basicPrice: refVnd ? Math.round(refVnd) : null,
      ceilingPrice: ceilVnd ? Math.round(ceilVnd) : null,
      floorPrice: floorVnd ? Math.round(floorVnd) : null,
      openPrice: Number(mp.openPrice) > 0 ? Math.round(Number(mp.openPrice)) : null,
      highestPrice: Number(mp.highest) > 0 ? Math.round(Number(mp.highest)) : null,
      lowestPrice: Number(mp.lowest) > 0 ? Math.round(Number(mp.lowest)) : null,
      volume: totalVol > 0 ? Math.round(totalVol) : 0,
      accumulatedVal: Number(mp.accumulatedValue) > 0 ? round2(Number(mp.accumulatedValue) / 1000) : null,
      tradingDate: formatIsoToDdMmYyyy(listing.tradingDate),
      tradingTime: null,
      rawTimestamp: Date.now(),
      orderBook,
    }
  } catch {
    return null
  }
}

async function fetchMatchesFromSsi(
  symbol: string,
  refPriceK: number | null,
  pageSize = 100
): Promise<IntradayMatchItem[] | null> {
  try {
    const url = `https://iboard-query.ssi.com.vn/le-table/stock/${encodeURIComponent(symbol)}?pageSize=${pageSize}`
    const res = await fetch(url, {
      headers: SSI_HEADERS,
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const json = (await res.json()) as any
    const items: any[] = Array.isArray(json?.data?.items) ? json.data.items : []
    return items
      .map((it): IntradayMatchItem | null => {
        const pVnd = Number(it?.price)
        const vol = Number(it?.vol)
        if (!Number.isFinite(pVnd) || pVnd <= 0 || !Number.isFinite(vol) || vol <= 0) return null
        const pK = round2(pVnd / 1000)
        const refFromRow = Number(it?.ref) > 0 ? round2(Number(it.ref) / 1000) : refPriceK
        const chg =
          it?.priceChange != null && Number.isFinite(Number(it.priceChange))
            ? round2(Number(it.priceChange) / 1000)
            : refFromRow != null
            ? round2(pK - refFromRow)
            : 0
        const sideRaw = String(it?.side || '').toLowerCase()
        const s: 'M' | 'B' | '' = sideRaw === 'bu' ? 'M' : sideRaw === 'sd' ? 'B' : ''
        return {
          t: String(it?.time || '').trim() || '--:--:--',
          p: pK,
          c: chg,
          v: Math.round(vol),
          s,
        }
      })
      .filter((x): x is IntradayMatchItem => x !== null)
  } catch {
    return null
  }
}

async function fetchMatchesFromVietcap(
  symbol: string,
  refPriceK: number | null,
  limit = 100
): Promise<IntradayMatchItem[] | null> {
  try {
    const res = await fetch('https://trading.vietcap.com.vn/api/market-watch/LEData/getAll', {
      method: 'POST',
      headers: VIETCAP_HEADERS,
      body: JSON.stringify({ symbol, limit, truncTime: null }),
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const items = (await res.json()) as any[]
    if (!Array.isArray(items)) return null
    return items
      .map((it): IntradayMatchItem | null => {
        const pVnd = Number(it?.matchPrice)
        const vol = Number(it?.matchVol)
        if (!Number.isFinite(pVnd) || pVnd <= 0 || !Number.isFinite(vol) || vol <= 0) return null
        const pK = round2(pVnd / 1000)
        const chg = refPriceK != null ? round2(pK - refPriceK) : 0
        const mt = String(it?.matchType || '').toLowerCase()
        const s: 'M' | 'B' | '' = mt === 'b' ? 'M' : mt === 's' ? 'B' : ''
        const truncSec = Number(it?.truncTime)
        const t = Number.isFinite(truncSec) && truncSec > 0 ? formatUnixSecToVnTime(truncSec) : '--:--:--'
        return {
          t,
          p: pK,
          c: chg,
          v: Math.round(vol),
          s,
        }
      })
      .filter((x): x is IntradayMatchItem => x !== null)
  } catch {
    return null
  }
}

/**
 * Lấy Sổ lệnh đóng cửa + Lịch sử khớp lệnh trong phiên cho 1 mã cổ phiếu.
 * Ưu tiên tuyệt đối đọc snapshot nội bộ (0ms). Chỉ tự tải bù khi chưa có snapshot.
 */
export async function getStockOrderBookEod(
  symbol: string,
  options?: { force?: boolean }
): Promise<StockOrderBookPayload | null> {
  const sym = symbol?.toUpperCase().trim()
  if (!sym) return null
  const force = Boolean(options?.force)

  // 1. Kiểm tra RAM cache (bỏ qua nếu người dùng bấm Làm mới thủ công)
  if (!force) {
    const mem = MEMORY_CACHE.get(sym)
    if (mem && mem.expiresAt > Date.now()) {
      return mem.data
    }
  }

  // 2. Kiểm tra snapshot đĩa nội bộ `data/intraday_eod/{SYM}.json`
  const localSsi = getLocalSsiQuote(sym)
  const disk = readDiskSnapshot(sym)
  const inMarketHours = isMarketHoursVn()

  // Không dùng snapshot đĩa làm dữ liệu tươi trong giờ giao dịch hoặc khi bấm Làm mới
  if (disk && !force && !inMarketHours) {
    const ssiDateYmd = parseDdMmYyyyToYmd(localSsi?.tradingDate)
    const diskDateYmd = parseDdMmYyyyToYmd(disk.tradingDate)
    const expectedYmd = getExpectedLatestTradingDateYmd()
    const diskAgeMs = disk.updatedAt ? Date.now() - Date.parse(disk.updatedAt) : Infinity

    const isDiskFresh = ssiDateYmd
      ? diskDateYmd === ssiDateYmd
      : diskDateYmd != null &&
        (diskDateYmd >= expectedYmd ||
          (Number.isFinite(diskAgeMs) &&
            diskAgeMs >= 0 &&
            diskAgeMs <= 12 * 3600 * 1000 &&
            diffCalendarDays(expectedYmd, diskDateYmd) <= 5))

    if (isDiskFresh) {
      // Nếu file ssi_live_quotes.json mới hơn có orderBook, ưu tiên ghép orderBook mới nhất
      const merged: StockOrderBookPayload =
        localSsi?.orderBook && (localSsi.orderBook.bids.length > 0 || localSsi.orderBook.asks.length > 0)
          ? {
              ...disk,
              orderBook: localSsi.orderBook,
              source: 'snapshot',
            }
          : { ...disk, source: 'snapshot' }

      setMemoryCache(sym, merged)
      return merged
    }
  }

  // 3. On-demand fallback (chỉ chạy 1 lần khi mã chưa có snapshot đĩa, rồi lưu đĩa ngay)
  let quote: LiveStockQuote | null = localSsi
  if (!quote || !quote.orderBook) {
    const vcQuote = await fetchVietcapQuoteFallback(sym)
    if (vcQuote) {
      quote = quote
        ? {
            ...quote,
            orderBook: vcQuote.orderBook,
            basicPrice: quote.basicPrice ?? vcQuote.basicPrice,
            ceilingPrice: quote.ceilingPrice ?? vcQuote.ceilingPrice,
            floorPrice: quote.floorPrice ?? vcQuote.floorPrice,
            tradingDate: quote.tradingDate ?? vcQuote.tradingDate,
          }
        : vcQuote
    } else if (!quote) {
      quote = await getLiveStockQuote(sym)
    }
  }

  const refPriceK = toPriceK(quote?.basicPrice)
  const orderBook = quote?.orderBook ?? emptyOrderBook()
  const totalVol = quote?.volume ?? null
  const FETCH_LIMIT = 100

  let matches: IntradayMatchItem[] = []
  let source: 'ssi' | 'vietcap' = 'ssi'

  // Nếu biết chắc khối lượng = 0 thì bỏ qua gọi API khớp lệnh
  if (totalVol === null || totalVol > 0) {
    const ssiMatches = await fetchMatchesFromSsi(sym, refPriceK, FETCH_LIMIT)
    if (ssiMatches && (ssiMatches.length > 0 || totalVol === 0)) {
      matches = ssiMatches
      source = 'ssi'
    } else {
      const vcMatches = await fetchMatchesFromVietcap(sym, refPriceK, FETCH_LIMIT)
      if (vcMatches) {
        matches = vcMatches
        source = 'vietcap'
      } else if (ssiMatches) {
        matches = ssiMatches
        source = 'ssi'
      }
    }
  }

  // Nếu không lấy được dữ liệu mới nhưng còn snapshot cũ trên đĩa -> giữ snapshot cũ để không trống
  if (
    matches.length === 0 &&
    orderBook.bids.length === 0 &&
    orderBook.asks.length === 0 &&
    disk
  ) {
    setMemoryCache(sym, disk)
    return disk
  }

  const payload: StockOrderBookPayload = {
    symbol: sym,
    tradingDate: quote?.tradingDate ?? getVnNowParts().ddMmYyyy,
    updatedAt: new Date().toISOString(),
    price: toPriceK(quote?.price),
    refPrice: refPriceK,
    ceilingPrice: toPriceK(quote?.ceilingPrice),
    floorPrice: toPriceK(quote?.floorPrice),
    totalVolume: totalVol,
    orderBook,
    matches,
    stats: buildStats(matches, orderBook, totalVol, FETCH_LIMIT),
    source,
  }

  // Chỉ ghi snapshot cố định ra đĩa khi đã hết giờ giao dịch (không bao giờ đóng băng dữ liệu dở dang giữa phiên)
  if (!isMarketHoursVn()) {
    writeDiskSnapshot(payload)
  }

  setMemoryCache(sym, payload)
  return payload
}
