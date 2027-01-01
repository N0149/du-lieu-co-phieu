import path from 'node:path'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import {
  resolveCommodityDef,
  type CommoditiesSnapshotPayload,
  type CommodityHistoryPayload,
  type CommodityHistoryPoint,
  type CommodityOverlaySeries,
} from '@/lib/commodities-config'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const COMMODITIES_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'commodities_snapshot.json')
const FREIGHT_RATES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'maritime', 'freight_rates.json')
const PRICE_HISTORY_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'price_history')

const VALID_RANGES = new Set(['1m', '3m', '6m', '1y', '3y', '5y', '10y'])
const HISTORY_CACHE_TTL_MS = 15 * 60 * 1000
const historyCache = new Map<string, { data: CommodityHistoryPoint[]; expiresAt: number }>()
const inFlightHistory = new Map<string, Promise<CommodityHistoryPoint[]>>()

const REQUEST_HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
}

function ymdToDmy(ymd: string): string {
  const [y, m, d] = ymd.split('-')
  return y && m && d ? `${d}/${m}/${y}` : ymd
}

function rangeToDays(range: string): number {
  switch (range) {
    case '1m':
      return 31
    case '3m':
      return 92
    case '6m':
      return 184
    case '1y':
      return 366
    case '3y':
      return 365 * 3 + 1
    case '5y':
      return 365 * 5 + 2
    case '10y':
    default:
      return 365 * 10 + 3
  }
}

export function getCommoditiesSnapshot(): CommoditiesSnapshotPayload {
  const snap = readLiveJsonFile<CommoditiesSnapshotPayload | null>(
    COMMODITIES_SNAPSHOT_PATH,
    null,
    30_000
  )
  if (snap && Array.isArray(snap.items)) {
    return snap
  }
  return {
    updatedAt: new Date().toISOString(),
    totalCount: 0,
    items: [],
  }
}

async function fetchYahooHistoryPoints(ticker: string, range: string): Promise<CommodityHistoryPoint[]> {
  const cacheKey = `${ticker}:${range}`
  const now = Date.now()
  const cached = historyCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return cached.data
  }

  const inflight = inFlightHistory.get(cacheKey)
  if (inflight) return inflight

  const task = (async (): Promise<CommodityHistoryPoint[]> => {
    const interval = range === '3y' || range === '5y' || range === '10y' ? '1wk' : '1d'
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      ticker
    )}?range=${encodeURIComponent(range)}&interval=${interval}`

    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(5500),
      cache: 'no-store',
    })
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`)
    }

    const json = await res.json()
    const result = json?.chart?.result?.[0]
    if (!result) return []

    const timestamps: number[] = result.timestamp || []
    const closes: Array<number | null> = result.indicators?.quote?.[0]?.close || []
    const dedup = new Map<string, CommodityHistoryPoint>()

    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i]
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        const ymd = new Date(timestamps[i] * 1000).toISOString().slice(0, 10)
        dedup.set(ymd, {
          timestamp: timestamps[i],
          ymd,
          date: ymdToDmy(ymd),
          price: Number(c.toFixed(2)),
        })
      }
    }

    const pts = Array.from(dedup.values()).sort((a, b) => a.ymd.localeCompare(b.ymd))
    if (pts.length > 0) {
      historyCache.set(cacheKey, { data: pts, expiresAt: Date.now() + HISTORY_CACHE_TTL_MS })
      if (historyCache.size > 250) {
        const oldestKey = historyCache.keys().next().value
        if (oldestKey) historyCache.delete(oldestKey)
      }
    }
    return pts
  })().finally(() => {
    if (inFlightHistory.get(cacheKey) === task) {
      inFlightHistory.delete(cacheKey)
    }
  })

  inFlightHistory.set(cacheKey, task)
  return task
}

async function fetchEastmoneyHistoryPoints(secid: string, range: string): Promise<CommodityHistoryPoint[]> {
  const cacheKey = `em:${secid}:${range}`
  const now = Date.now()
  const cached = historyCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return cached.data
  }

  const inflight = inFlightHistory.get(cacheKey)
  if (inflight) return inflight

  const task = (async (): Promise<CommodityHistoryPoint[]> => {
    const isLong = range === '3y' || range === '5y' || range === '10y'
    const klt = isLong ? '102' : '101' // 102 = tuần, 101 = ngày
    const lmt = isLong ? '560' : '280'
    const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(
      secid
    )}&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55&klt=${klt}&fqt=0&end=20500101&lmt=${lmt}`

    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(5500),
      cache: 'no-store',
    })
    if (!res.ok) {
      throw new Error(`Eastmoney HTTP ${res.status}`)
    }

    const json = await res.json()
    const klines: string[] = json?.data?.klines || []
    const dedup = new Map<string, CommodityHistoryPoint>()

    for (const line of klines) {
      const parts = String(line).split(',')
      const ymd = parts[0]
      const close = Number(parts[2])
      if (/^\d{4}-\d{2}-\d{2}$/.test(ymd) && Number.isFinite(close) && close > 0) {
        const ms = Date.parse(`${ymd}T00:00:00Z`)
        dedup.set(ymd, {
          ymd,
          date: ymdToDmy(ymd),
          price: Number(close.toFixed(2)),
          timestamp: Number.isFinite(ms) ? Math.floor(ms / 1000) : 0,
        })
      }
    }

    const allPts = Array.from(dedup.values()).sort((a, b) => a.ymd.localeCompare(b.ymd))
    if (allPts.length === 0) return []

    const latestMs = Date.parse(`${allPts[allPts.length - 1].ymd}T00:00:00Z`)
    const cutoffYmd = new Date(latestMs - rangeToDays(range) * 86400 * 1000).toISOString().slice(0, 10)
    const filtered = allPts.filter((p) => p.ymd >= cutoffYmd)
    const pts = filtered.length >= 2 ? filtered : allPts.slice(-30)

    if (pts.length > 0) {
      historyCache.set(cacheKey, { data: pts, expiresAt: Date.now() + HISTORY_CACHE_TTL_MS })
      if (historyCache.size > 300) {
        const oldestKey = historyCache.keys().next().value
        if (oldestKey) historyCache.delete(oldestKey)
      }
    }
    return pts
  })().finally(() => {
    if (inFlightHistory.get(cacheKey) === task) {
      inFlightHistory.delete(cacheKey)
    }
  })

  inFlightHistory.set(cacheKey, task)
  return task
}

function getFreightHistoryPoints(sourceKey: string, range: string): CommodityHistoryPoint[] {
  const raw = readLiveJsonFile<{ indices?: Record<string, any> } | null>(
    FREIGHT_RATES_PATH,
    null,
    60_000
  )
  const entry = raw?.indices?.[sourceKey.toUpperCase()]
  const hist = entry?.history || entry?.series || []
  const allPts: CommodityHistoryPoint[] = []

  for (const row of hist) {
    const ymd = String(row.date || row.ymd || '').slice(0, 10)
    const val = Number(row.value ?? row.close ?? row.price)
    if (/^\d{4}-\d{2}-\d{2}$/.test(ymd) && Number.isFinite(val) && val > 0) {
      const ms = Date.parse(`${ymd}T00:00:00Z`)
      allPts.push({
        ymd,
        date: ymdToDmy(ymd),
        price: Number(val.toFixed(2)),
        timestamp: Number.isFinite(ms) ? Math.floor(ms / 1000) : 0,
      })
    }
  }

  allPts.sort((a, b) => a.ymd.localeCompare(b.ymd))
  if (allPts.length === 0) return []

  const latestMs = Date.parse(`${allPts[allPts.length - 1].ymd}T00:00:00Z`)
  const cutoffYmd = new Date(latestMs - rangeToDays(range) * 86400 * 1000).toISOString().slice(0, 10)
  const filtered = allPts.filter((p) => p.ymd >= cutoffYmd)
  return filtered.length >= 2 ? filtered : allPts.slice(-30)
}

function readLocalStockOverlay(
  rawTicker: string,
  fromYmd: string,
  toYmd: string
): CommodityOverlaySeries | null {
  const ticker = rawTicker.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!ticker || ticker.length < 2 || ticker.length > 5) return null

  const fp = path.join(/*turbopackIgnore: true*/ PRICE_HISTORY_DIR, `${ticker}.json`)
  const parsed = readLiveJsonFile<{ points?: any[] } | null>(fp, null, 60_000)
  const rawPts = Array.isArray(parsed?.points) ? parsed.points : []
  if (rawPts.length === 0) return null

  const dedup = new Map<string, number>()
  for (const pt of rawPts) {
    let ymd: string | null = null
    if (typeof pt.time === 'number' && Number.isFinite(pt.time)) {
      ymd = new Date(pt.time * 1000 + 7 * 3600 * 1000).toISOString().slice(0, 10)
    } else if (typeof pt.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pt.date)) {
      ymd = pt.date
    }
    const rawClose = Number(pt.close)
    if (ymd && Number.isFinite(rawClose) && rawClose > 0) {
      const priceK = rawClose > 500 ? rawClose / 1000 : rawClose
      dedup.set(ymd, Math.round(priceK * 100) / 100)
    }
  }

  const filtered = Array.from(dedup.entries())
    .filter(([ymd]) => ymd >= fromYmd && ymd <= toYmd)
    .sort((a, b) => a[0].localeCompare(b[0]))

  if (filtered.length < 2) return null

  const base = filtered[0][1]
  const points = filtered.map(([ymd, price]) => ({
    ymd,
    date: ymdToDmy(ymd),
    price,
    pctFromStart: Number((((price - base) / base) * 100).toFixed(2)),
  }))

  return {
    ticker,
    points,
    changePercent: points[points.length - 1].pctFromStart,
  }
}

export async function getCommodityHistory(
  rawSymbol: string,
  rawRange: string = '1y',
  overlayTicker?: string | null
): Promise<CommodityHistoryPayload | null> {
  const def = resolveCommodityDef(rawSymbol)
  if (!def) return null

  const range = VALID_RANGES.has(rawRange) ? rawRange : '1y'
  let points: CommodityHistoryPoint[] = []

  if (def.sourceType === 'yahoo') {
    try {
      points = await fetchYahooHistoryPoints(def.sourceKey, range)
    } catch {
      points = []
    }
  } else if (def.sourceType === 'eastmoney') {
    try {
      points = await fetchEastmoneyHistoryPoints(def.sourceKey, range)
    } catch {
      points = []
    }
  } else if (def.sourceType === 'freight') {
    points = getFreightHistoryPoints(def.sourceKey, range)
  }

  // Fallback về chuỗi 30 ngày trong snapshot nội bộ nếu là nguồn 24hmoney hoặc nguồn Yahoo/Eastmoney tạm lỗi mạng
  if (points.length === 0) {
    const snap = getCommoditiesSnapshot()
    const item = snap.items.find((x) => x.id === def.id || x.symbol === def.symbol)
    if (item?.sparkline30d && item.sparkline30d.length > 0) {
      points = item.sparkline30d.map((pt) => {
        const ms = Date.parse(`${pt.ymd}T00:00:00Z`)
        return {
          ymd: pt.ymd,
          date: ymdToDmy(pt.ymd),
          price: pt.p,
          timestamp: Number.isFinite(ms) ? Math.floor(ms / 1000) : 0,
        }
      })
    }
  }

  if (points.length === 0) return null

  const prices = points.map((p) => p.price)
  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)
  const avgPrice = Number((prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2))
  const firstPrice = prices[0]
  const lastPrice = prices[prices.length - 1]
  const changePercent = firstPrice > 0 ? Number((((lastPrice - firstPrice) / firstPrice) * 100).toFixed(2)) : 0
  const percentile =
    prices.length >= 10
      ? Math.round((prices.filter((p) => p <= lastPrice).length / prices.length) * 100)
      : null

  const overlay =
    overlayTicker && points.length >= 2
      ? readLocalStockOverlay(overlayTicker, points[0].ymd, points[points.length - 1].ymd)
      : null

  return {
    symbol: def.symbol,
    ticker: def.symbol,
    name: `${def.nameVi} (${def.nameEn})`,
    unit: def.unit,
    category: def.category,
    exchange: def.exchange,
    beneficiaryStocks: def.beneficiaryStocks,
    costPressureStocks: def.costPressureStocks,
    impactNote: def.impactNote,
    currentPrice: lastPrice,
    changePercent,
    minPrice,
    maxPrice,
    avgPrice,
    percentile,
    firstDate: points[0].date,
    lastDate: points[points.length - 1].date,
    points,
    overlay,
  }
}
