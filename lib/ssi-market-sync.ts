/**
 * SSI iBoard Market Data Sync & Local RAM/Disk Quote Store
 *
 * Kiến trúc 100% nội bộ cho khách hàng (Zero external call khi khách lướt web):
 * - Cron nền trên VPS gọi SSI iBoard (chỉ 3 request HOSE/HNX/UPCoM + 4 chỉ số, ~0.7 giây)
 *   và ghi atomic ra đĩa cục bộ:
 *     1. data/ssi_live_quotes.json   (đầy đủ ~1.520 mã theo chuẩn LiveStockQuote)
 *     2. data/longlive_manifest.json (cập nhật giá px, breadth, cap/pe/pb theo giá mới)
 *     3. data/longlive_indices.json  (cập nhật VNINDEX, VN30, HNXINDEX, UPCOMINDEX)
 * - Khi khách mở trang hoặc chuyển mã cổ phiếu, web đọc thẳng từ RAM cache nội bộ (0–1ms),
 *   KHÔNG gọi ra bất kỳ API bên thứ ba nào.
 */

import fs from 'node:fs'
import path from 'node:path'
import type { LiveStockQuote, OrderBookLevel, StockOrderBookSnapshot } from '@/lib/live-quote-service'
import type { MarketIndicesData, MarketManifestData } from '@/lib/longlivestock'

const SSI_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Origin: 'https://iboard.ssi.com.vn',
  Referer: 'https://iboard.ssi.com.vn/',
}

const DATA_DIR = path.join(process.cwd(), 'data')
const SSI_QUOTES_PATH = path.join(DATA_DIR, 'ssi_live_quotes.json')
const MANIFEST_PATH = path.join(DATA_DIR, 'longlive_manifest.json')
const INDICES_PATH = path.join(DATA_DIR, 'longlive_indices.json')

type SsiQuotesFile = {
  source: 'ssi-iboard'
  updatedAt: string
  tradingDate: string | null
  count: number
  quotes: Record<string, LiveStockQuote>
}

// ── In-memory RAM store cho đọc nội bộ 0ms ───────────────────────────────────
let cachedQuotesMap: Record<string, LiveStockQuote> | null = null
let cachedQuotesMtime = 0
let lastStatCheckAt = 0
const STAT_CHECK_INTERVAL_MS = 10_000 // Chỉ kiểm tra mtime tối đa 10 giây/lần

export function getLocalSsiQuote(symbol: string): LiveStockQuote | null {
  const sym = symbol?.toUpperCase().trim()
  if (!sym) return null

  const now = Date.now()
  if (!cachedQuotesMap || now - lastStatCheckAt > STAT_CHECK_INTERVAL_MS) {
    lastStatCheckAt = now
    try {
      if (fs.existsSync(SSI_QUOTES_PATH)) {
        const stat = fs.statSync(SSI_QUOTES_PATH)
        if (!cachedQuotesMap || stat.mtimeMs !== cachedQuotesMtime) {
          const parsed = JSON.parse(fs.readFileSync(SSI_QUOTES_PATH, 'utf-8')) as SsiQuotesFile
          if (parsed && parsed.quotes && typeof parsed.quotes === 'object') {
            cachedQuotesMap = parsed.quotes
            cachedQuotesMtime = stat.mtimeMs
          }
        }
      }
    } catch {
      // Giữ cache RAM cũ nếu có lỗi đọc tạm thời
    }
  }

  return cachedQuotesMap?.[sym] ?? null
}

function atomicWriteJson(filePath: string, data: unknown, pretty = false) {
  const tmpPath = `${filePath}.tmp.${process.pid}`
  const content = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)
  fs.writeFileSync(tmpPath, content, 'utf-8')
  fs.renameSync(tmpPath, filePath)
}

function formatYyyymmddToVn(yyyymmdd?: string): { ddMmYyyy: string | null; isoDate: string | null } {
  if (!yyyymmdd || !/^\d{8}$/.test(yyyymmdd)) {
    const nowVn = new Date(Date.now() + 7 * 3600 * 1000)
    const y = nowVn.getUTCFullYear()
    const m = String(nowVn.getUTCMonth() + 1).padStart(2, '0')
    const d = String(nowVn.getUTCDate()).padStart(2, '0')
    return { ddMmYyyy: `${d}/${m}/${y}`, isoDate: `${y}-${m}-${d}` }
  }
  const y = yyyymmdd.slice(0, 4)
  const m = yyyymmdd.slice(4, 6)
  const d = yyyymmdd.slice(6, 8)
  return { ddMmYyyy: `${d}/${m}/${y}`, isoDate: `${y}-${m}-${d}` }
}

function formatTimeVn(ms: number | null | undefined): string {
  const target = ms && Number.isFinite(ms) && ms > 0 ? ms : Date.now()
  const d = new Date(target + 7 * 3600 * 1000)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  const ss = String(d.getUTCSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: SSI_HEADERS,
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) {
    throw new Error(`SSI HTTP ${res.status} for ${url}`)
  }
  return res.json()
}

async function fetchVietcapIndexFallback(
  symbols: string[]
): Promise<Record<string, { price: number; chg: number; d: string | null }>> {
  const out: Record<string, { price: number; chg: number; d: string | null }> = {}
  if (symbols.length === 0) return out
  try {
    const res = await fetch('https://trading.vietcap.com.vn/api/chart/OHLCChart/gap-chart', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'User-Agent': SSI_HEADERS['User-Agent'],
        'Content-Type': 'application/json',
        Origin: 'https://trading.vietcap.com.vn',
        Referer: 'https://trading.vietcap.com.vn/',
      },
      body: JSON.stringify({
        timeFrame: 'ONE_DAY',
        symbols,
        to: Math.floor(Date.now() / 1000) + 86400,
        countBack: 3,
      }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!res.ok) return out
    const list = await res.json()
    if (!Array.isArray(list)) return out

    for (const item of list) {
      const sym = String(item?.symbol || '')
      const closes: number[] = Array.isArray(item?.c) ? item.c.map(Number) : []
      const times: number[] = Array.isArray(item?.t) ? item.t.map(Number) : []
      if (!sym || closes.length === 0) continue
      const lastClose = closes[closes.length - 1]
      if (!Number.isFinite(lastClose) || lastClose <= 0) continue
      const prevClose = closes.length >= 2 ? closes[closes.length - 2] : lastClose
      const chg = prevClose > 0 ? round2(((lastClose - prevClose) / prevClose) * 100) : 0
      const lastTs = times[times.length - 1]
      let isoDate: string | null = null
      if (Number.isFinite(lastTs) && lastTs > 0) {
        const dt = new Date(lastTs * 1000 + 7 * 3600 * 1000)
        isoDate = dt.toISOString().slice(0, 10)
      }
      out[sym] = { price: round2(lastClose), chg, d: isoDate }
    }
  } catch {
    // Bỏ qua nếu Vietcap tạm lỗi
  }
  return out
}

export interface SsiSyncResult {
  source: 'ssi-iboard'
  totalQuotes: number
  updatedManifestCount: number
  updatedIndicesCount: number
  tradingDate: string | null
  durationMs: number
  exchanges: { hose: number; hnx: number; upcom: number }
}

export async function syncMarketDataFromSsi(): Promise<SsiSyncResult> {
  const startMs = Date.now()

  // 1. Gọi song song 3 sàn + 4 chỉ số thị trường (chỉ 7 request nhẹ, ~0.7s)
  const [hoseRes, hnxRes, upcomRes, vnIdxRes, vn30Res, hnxIdxRes, upcomIdxRes] =
    await Promise.all([
      fetchJson('https://iboard-query.ssi.com.vn/stock/exchange/hose'),
      fetchJson('https://iboard-query.ssi.com.vn/stock/exchange/hnx'),
      fetchJson('https://iboard-query.ssi.com.vn/stock/exchange/upcom'),
      fetchJson('https://iboard-query.ssi.com.vn/exchange-index/VNINDEX').catch(() => null),
      fetchJson('https://iboard-query.ssi.com.vn/exchange-index/VN30').catch(() => null),
      fetchJson('https://iboard-query.ssi.com.vn/exchange-index/HNXIndex').catch(() => null),
      fetchJson('https://iboard-query.ssi.com.vn/exchange-index/HNXUpcomIndex').catch(() => null),
    ])

  const hoseList: any[] = Array.isArray(hoseRes?.data) ? hoseRes.data : []
  const hnxList: any[] = Array.isArray(hnxRes?.data) ? hnxRes.data : []
  const upcomList: any[] = Array.isArray(upcomRes?.data) ? upcomRes.data : []
  const allRows = [...hoseList, ...hnxList, ...upcomList]

  if (allRows.length < 500) {
    throw new Error(`SSI iBoard trả về quá ít mã (${allRows.length}), hủy ghi đè để bảo vệ dữ liệu`)
  }

  const quotes: Record<string, LiveStockQuote> = {}
  let latestIsoDate: string | null = null
  let upCount = 0
  let downCount = 0
  let flatCount = 0

  for (const row of allRows) {
    const sym = String(row?.stockSymbol || '').toUpperCase().trim()
    if (!sym || sym.length > 6) continue

    const matchedPrice = Number(row.matchedPrice || 0)
    const priorClose = Number(row.priorClosePrice || 0)
    const refPrice = Number(row.refPrice || 0)
    const price = matchedPrice > 0 ? matchedPrice : priorClose > 0 ? priorClose : refPrice
    if (!price || price <= 0) continue

    const basicPrice = refPrice > 0 ? refPrice : priorClose > 0 ? priorClose : null
    const priceK = round2(price / 1000)

    let changeVnd = Number(row.priceChange ?? 0)
    let changePct = Number(row.priceChangePercent ?? 0)
    if (matchedPrice <= 0) {
      changeVnd = 0
      changePct = 0
    } else if (changeVnd === 0 && basicPrice && price !== basicPrice) {
      changeVnd = price - basicPrice
      changePct = round2((changeVnd / basicPrice) * 100)
    }

    if (changeVnd > 0) upCount++
    else if (changeVnd < 0) downCount++
    else flatCount++

    const { ddMmYyyy, isoDate } = formatYyyymmddToVn(row.tradingDate)
    if (isoDate && (!latestIsoDate || isoDate > latestIsoDate)) {
      latestIsoDate = isoDate
    }

    const rawTs = Number(row.expectedLastUpdate) || Date.now()
    const totalQty = Number(row.nmTotalTradedQty ?? row.stockVol ?? 0)
    const totalValVnd = Number(row.nmTotalTradedValue ?? 0)

    const parseSsiLevel = (rawP: unknown, rawV: unknown): OrderBookLevel | null => {
      const p = Number(rawP)
      const v = Number(rawV)
      if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(v) || v <= 0) return null
      return {
        price: Math.round(p),
        priceK: round2(p / 1000),
        volume: Math.round(v),
      }
    }

    const bids = [
      parseSsiLevel(row.best1Bid, row.best1BidVol),
      parseSsiLevel(row.best2Bid, row.best2BidVol),
      parseSsiLevel(row.best3Bid, row.best3BidVol),
    ].filter((x): x is OrderBookLevel => x !== null)

    const asks = [
      parseSsiLevel(row.best1Offer, row.best1OfferVol),
      parseSsiLevel(row.best2Offer, row.best2OfferVol),
      parseSsiLevel(row.best3Offer, row.best3OfferVol),
    ].filter((x): x is OrderBookLevel => x !== null)

    const activeBuyRaw = Number(row.stockBUVol)
    const activeSellRaw = Number(row.stockSDVol)
    const orderBook: StockOrderBookSnapshot = {
      bids,
      asks,
      totalBidVol: bids.reduce((sum, l) => sum + l.volume, 0),
      totalAskVol: asks.reduce((sum, l) => sum + l.volume, 0),
      activeBuyVol: Number.isFinite(activeBuyRaw) && activeBuyRaw >= 0 ? Math.round(activeBuyRaw) : null,
      activeSellVol: Number.isFinite(activeSellRaw) && activeSellRaw >= 0 ? Math.round(activeSellRaw) : null,
    }

    quotes[sym] = {
      symbol: sym,
      price: Math.round(price),
      priceK,
      change: round2(changeVnd / 1000),
      changePercent: round2(changePct),
      basicPrice: basicPrice ? Math.round(basicPrice) : null,
      ceilingPrice: Number(row.ceiling) > 0 ? Math.round(Number(row.ceiling)) : null,
      floorPrice: Number(row.floor) > 0 ? Math.round(Number(row.floor)) : null,
      openPrice: Number(row.openPrice) > 0 ? Math.round(Number(row.openPrice)) : null,
      highestPrice: Number(row.highest) > 0 ? Math.round(Number(row.highest)) : null,
      lowestPrice: Number(row.lowest) > 0 ? Math.round(Number(row.lowest)) : null,
      volume: totalQty > 0 ? Math.round(totalQty) : null,
      accumulatedVal: totalValVnd > 0 ? round2(totalValVnd / 1e9) : null,
      tradingDate: ddMmYyyy,
      tradingTime: formatTimeVn(rawTs),
      rawTimestamp: rawTs,
      orderBook,
    }
  }

  // 2. Ghi data/ssi_live_quotes.json và nạp thẳng vào RAM ngay lập tức
  const quotesPayload: SsiQuotesFile = {
    source: 'ssi-iboard',
    updatedAt: new Date().toISOString(),
    tradingDate: latestIsoDate,
    count: Object.keys(quotes).length,
    quotes,
  }
  try {
    atomicWriteJson(SSI_QUOTES_PATH, quotesPayload, false)
    cachedQuotesMap = quotes
    cachedQuotesMtime = fs.statSync(SSI_QUOTES_PATH).mtimeMs
    lastStatCheckAt = Date.now()
  } catch (err) {
    // Fallback RAM-only nếu môi trường read-only
    cachedQuotesMap = quotes
    lastStatCheckAt = Date.now()
    console.warn('[SSI Sync] Không thể ghi file ssi_live_quotes.json:', err)
  }

  // 3. Cập nhật giá mới + breadth + tỷ lệ cap/pe/pb vào data/longlive_manifest.json
  let updatedManifestCount = 0
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8')) as MarketManifestData
      if (Array.isArray(manifest.items)) {
        for (const item of manifest.items) {
          const q = quotes[item.t.toUpperCase()]
          if (!q || q.priceK <= 0) continue

          const oldPx = typeof item.px === 'number' && item.px > 0 ? item.px : null
          const newPx = q.priceK

          item.px = newPx
          if (latestIsoDate) item.d = latestIsoDate

          // Điều chỉnh tương ứng Vốn hóa, P/E, P/B, Tỷ suất cổ tức theo tỷ lệ biến động giá mới
          if (oldPx && Math.abs(newPx - oldPx) / oldPx > 0.0001 && Math.abs(newPx - oldPx) / oldPx < 0.5) {
            const ratio = newPx / oldPx
            if (typeof item.cap === 'number' && item.cap > 0) item.cap = round2(item.cap * ratio)
            if (typeof item.pe === 'number' && item.pe > 0) item.pe = round2(item.pe * ratio)
            if (typeof item.pb === 'number' && item.pb > 0) item.pb = round2(item.pb * ratio)
            if (typeof item.dy === 'number' && item.dy > 0) item.dy = round2(item.dy / ratio)
          }
          updatedManifestCount++
        }

        if (latestIsoDate) manifest.asof = latestIsoDate
        manifest.breadth = {
          up: upCount,
          down: downCount,
          flat: flatCount,
        }
        atomicWriteJson(MANIFEST_PATH, manifest, false)
      }
    }
  } catch (err) {
    console.warn('[SSI Sync] Lỗi cập nhật longlive_manifest.json:', err)
  }

  // 4. Cập nhật 4 chỉ số VN-Index / VN30 / HNX / UPCoM trong data/longlive_indices.json
  let updatedIndicesCount = 0
  try {
    if (fs.existsSync(INDICES_PATH)) {
      const indicesData = JSON.parse(fs.readFileSync(INDICES_PATH, 'utf-8')) as MarketIndicesData
      const ssiIndexMap: Record<string, any> = {
        VNINDEX: vnIdxRes?.data,
        VN30: vn30Res?.data,
        HNXINDEX: hnxIdxRes?.data,
        UPCOMINDEX: upcomIdxRes?.data,
      }

      // Fallback sang Vietcap cho các chỉ số bị SSI trả rỗng (như HNXIndex)
      const vciSymbolByIdxId: Record<string, string> = {
        VNINDEX: 'VNIndex',
        VN30: 'VN30',
        HNXINDEX: 'HNXIndex',
        UPCOMINDEX: 'HNXUpcomIndex',
      }
      const missingVciSymbols = Object.entries(ssiIndexMap)
        .filter(([, v]) => !v || !(Number(v.indexValue) > 0))
        .map(([k]) => vciSymbolByIdxId[k])
        .filter(Boolean)
      const vciFallback =
        missingVciSymbols.length > 0 ? await fetchVietcapIndexFallback(missingVciSymbols) : {}

      if (Array.isArray(indicesData.items)) {
        for (const idxItem of indicesData.items) {
          const liveIdx = ssiIndexMap[idxItem.id]
          if (liveIdx && Number(liveIdx.indexValue) > 0) {
            idxItem.price = round2(Number(liveIdx.indexValue))
            idxItem.chg = round2(Number(liveIdx.changePercent ?? 0))
            if (latestIsoDate) idxItem.d = latestIsoDate
            idxItem.stale = false
            updatedIndicesCount++
          } else {
            const vciSym = vciSymbolByIdxId[idxItem.id]
            const fb = vciSym ? vciFallback[vciSym] : null
            if (fb && fb.price > 0) {
              idxItem.price = fb.price
              idxItem.chg = fb.chg
              if (fb.d) idxItem.d = fb.d
              idxItem.stale = Boolean(latestIsoDate && fb.d && fb.d < latestIsoDate)
              updatedIndicesCount++
            }
          }
        }
        const nowVn = new Date(Date.now() + 7 * 3600 * 1000)
        indicesData.updated = nowVn.toISOString().slice(0, 19)
        atomicWriteJson(INDICES_PATH, indicesData, true)
      }
    }
  } catch (err) {
    console.warn('[SSI Sync] Lỗi cập nhật longlive_indices.json:', err)
  }

  return {
    source: 'ssi-iboard',
    totalQuotes: Object.keys(quotes).length,
    updatedManifestCount,
    updatedIndicesCount,
    tradingDate: latestIsoDate,
    durationMs: Date.now() - startMs,
    exchanges: {
      hose: hoseList.length,
      hnx: hnxList.length,
      upcom: upcomList.length,
    },
  }
}
