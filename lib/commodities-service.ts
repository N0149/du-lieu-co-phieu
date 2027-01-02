import path from 'node:path'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import {
  COMMODITY_DEFINITIONS,
  resolveCommodityDef,
  type CommoditiesSnapshotPayload,
  type CommodityHistoryPayload,
  type CommodityHistoryPoint,
  type CommodityImpactTone,
  type CommodityOverlaySeries,
  type CommoditySnapshotItem,
  type CommodityStockRole,
  type StockCommoditiesPayload,
  type StockCommodityExposureItem,
} from '@/lib/commodities-config'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const COMMODITIES_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'commodities_snapshot.json')
const FREIGHT_RATES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'maritime', 'freight_rates.json')
const PRICE_HISTORY_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'price_history')

const VALID_RANGES = new Set(['1m', '3m', '6m', '1y', '3y', '5y', '10y'])
const HISTORY_CACHE_TTL_MS = 15 * 60 * 1000
const historyCache = new Map<string, { data: CommodityHistoryPoint[]; expiresAt: number }>()
const inFlightHistory = new Map<string, Promise<CommodityHistoryPoint[]>>()
const stockOhlcCache = new Map<string, { data: Array<[string, number]>; expiresAt: number }>()

function roundPrice(n: number): number {
  if (Math.abs(n) < 10) return Math.round(n * 1000) / 1000
  return Math.round(n * 100) / 100
}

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

function evaluateCommodityTone(
  role: CommodityStockRole,
  pct1m: number | null,
  pct1w: number | null,
  pct1d: number | null
): { tone: CommodityImpactTone; driverPct: number | null; driverLabel: '1T' | '1W' | '1D' | null } {
  let driverPct: number | null = null
  let driverLabel: '1T' | '1W' | '1D' | null = null
  if (typeof pct1m === 'number' && Number.isFinite(pct1m)) {
    driverPct = pct1m
    driverLabel = '1T'
  } else if (typeof pct1w === 'number' && Number.isFinite(pct1w)) {
    driverPct = pct1w
    driverLabel = '1W'
  } else if (typeof pct1d === 'number' && Number.isFinite(pct1d)) {
    driverPct = pct1d
    driverLabel = '1D'
  }

  if (driverPct == null) {
    return { tone: 'neutral', driverPct: null, driverLabel: null }
  }

  const threshold = driverLabel === '1D' ? 1.5 : 2.0
  if (Math.abs(driverPct) < threshold) {
    return { tone: 'neutral', driverPct, driverLabel }
  }

  if (role === 'beneficiary') {
    return { tone: driverPct > 0 ? 'positive' : 'negative', driverPct, driverLabel }
  }
  // cost_pressure: giá đầu vào giảm là tích cực cho biên LN, tăng là áp lực chi phí
  return { tone: driverPct < 0 ? 'positive' : 'negative', driverPct, driverLabel }
}

/**
 * Tra cứu các mặt hàng hóa tác động trực tiếp đến 1 mã cổ phiếu (đầu ra hưởng lợi & đầu vào chi phí)
 * dựa trên mapping chuẩn của /hang-hoa kết hợp dữ liệu giá live trong RAM cache (0ms extra I/O).
 */
export function getStockCommoditiesExposure(rawTicker: string): StockCommoditiesPayload | null {
  const ticker = (rawTicker || '').toUpperCase().trim()
  if (!ticker) return null

  const snap = getCommoditiesSnapshot()
  const snapById = new Map<string, CommoditySnapshotItem>()
  const snapBySym = new Map<string, CommoditySnapshotItem>()
  for (const item of snap.items || []) {
    if (item.id) snapById.set(item.id, item)
    if (item.symbol) snapBySym.set(item.symbol.toUpperCase(), item)
  }

  const matches: StockCommodityExposureItem[] = []
  const seenIds = new Set<string>()

  for (const def of COMMODITY_DEFINITIONS) {
    const snapItem = snapById.get(def.id) || snapBySym.get(def.symbol.toUpperCase())
    const beneficiaries = Array.from(
      new Set([
        ...(def.beneficiaryStocks || []).map((s) => s.toUpperCase().trim()),
        ...(snapItem?.beneficiaryStocks || []).map((s) => s.toUpperCase().trim()),
      ])
    ).filter(Boolean)
    const pressures = Array.from(
      new Set([
        ...(def.costPressureStocks || []).map((s) => s.toUpperCase().trim()),
        ...(snapItem?.costPressureStocks || []).map((s) => s.toUpperCase().trim()),
      ])
    ).filter(Boolean)

    const isBeneficiary = beneficiaries.includes(ticker)
    const isPressure = pressures.includes(ticker)
    if (!isBeneficiary && !isPressure) continue
    if (seenIds.has(def.id)) continue
    seenIds.add(def.id)

    const role: CommodityStockRole = isBeneficiary ? 'beneficiary' : 'cost_pressure'
    const pct1d = typeof snapItem?.pct1d === 'number' && Number.isFinite(snapItem.pct1d) ? snapItem.pct1d : null
    const pct1w = typeof snapItem?.pct1w === 'number' && Number.isFinite(snapItem.pct1w) ? snapItem.pct1w : null
    const pct1m = typeof snapItem?.pct1m === 'number' && Number.isFinite(snapItem.pct1m) ? snapItem.pct1m : null
    const pctYtd = typeof snapItem?.pctYtd === 'number' && Number.isFinite(snapItem.pctYtd) ? snapItem.pctYtd : null
    const pct1y = typeof snapItem?.pct1y === 'number' && Number.isFinite(snapItem.pct1y) ? snapItem.pct1y : null
    const price = typeof snapItem?.price === 'number' && Number.isFinite(snapItem.price) ? snapItem.price : null

    const { tone, driverPct, driverLabel } = evaluateCommodityTone(role, pct1m, pct1w, pct1d)
    const rawSpark = Array.isArray(snapItem?.sparkline30d) ? snapItem.sparkline30d : []
    const compactSpark = rawSpark.length > 24 ? rawSpark.slice(rawSpark.length - 24) : rawSpark

    matches.push({
      id: def.id,
      symbol: def.symbol,
      nameVi: def.nameVi,
      nameEn: def.nameEn,
      category: def.category,
      unit: def.unit,
      exchange: def.exchange,
      frequency: def.frequency || snapItem?.frequency || 'daily',
      role,
      price,
      pct1d,
      pct1w,
      pct1m,
      pctYtd,
      pct1y,
      latestDate: snapItem?.latestDate || null,
      sparkline30d: compactSpark,
      beneficiaryStocks: beneficiaries,
      costPressureStocks: pressures,
      impactNote: snapItem?.impactNote || def.impactNote,
      shortTermTone: tone,
      driverPct,
      driverLabel,
    })
  }

  if (matches.length === 0) return null

  // Ưu tiên mặt hàng có dữ liệu giá thực + xếp Đầu ra (beneficiary) trước, tiếp theo theo độ biến động lớn nhất
  matches.sort((a, b) => {
    const aHasPrice = a.price != null ? 1 : 0
    const bHasPrice = b.price != null ? 1 : 0
    if (aHasPrice !== bHasPrice) return bHasPrice - aHasPrice
    if (a.role !== b.role) return a.role === 'beneficiary' ? -1 : 1
    return Math.abs(b.driverPct ?? 0) - Math.abs(a.driverPct ?? 0)
  })

  const beneficiaryCount = matches.filter((m) => m.role === 'beneficiary').length
  const costPressureCount = matches.filter((m) => m.role === 'cost_pressure').length

  let posCount = 0
  let negCount = 0
  for (const m of matches) {
    if (m.shortTermTone === 'positive') posCount++
    else if (m.shortTermTone === 'negative') negCount++
  }

  let overallTone: CommodityImpactTone = 'neutral'
  let overallLabel = 'Biến động ổn định'
  if (posCount > 0 && negCount === 0) {
    overallTone = 'positive'
    overallLabel = 'Thuận lợi biên LN'
  } else if (negCount > 0 && posCount === 0) {
    overallTone = 'negative'
    overallLabel = 'Áp lực biên LN'
  } else if (posCount > 0 && negCount > 0) {
    if (posCount > negCount) {
      overallTone = 'positive'
      overallLabel = 'Nghiêng tích cực'
    } else if (negCount > posCount) {
      overallTone = 'negative'
      overallLabel = 'Nghiêng áp lực'
    } else {
      overallTone = 'neutral'
      overallLabel = 'Tác động đan xen'
    }
  }

  return {
    ticker,
    updatedAt: snap.updatedAt || null,
    beneficiaryCount,
    costPressureCount,
    overallTone,
    overallLabel,
    items: matches,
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
          price: roundPrice(c),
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
          price: roundPrice(close),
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

async function fetchLiveStockOhlc(
  ticker: string,
  fromYmd: string,
  toYmd: string
): Promise<Array<[string, number]>> {
  const cacheKey = `${ticker}:${fromYmd.slice(0, 7)}:${toYmd.slice(0, 7)}`
  const now = Date.now()
  const cached = stockOhlcCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return cached.data
  }

  try {
    const fromMs = Date.parse(`${fromYmd}T00:00:00Z`)
    const toMs = Date.parse(`${toYmd}T23:59:59Z`)
    if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return []

    // Lùi thêm 10 ngày để đảm bảo có mốc gốc khi kỳ chọn rơi vào cuối tuần/lễ
    const fromSec = Math.floor((fromMs - 10 * 86400 * 1000) / 1000)
    const toSec = Math.floor((toMs + 2 * 86400 * 1000) / 1000)
    const url = `https://services.entrade.com.vn/chart-api/v2/ohlcs/stock?from=${fromSec}&to=${toSec}&symbol=${encodeURIComponent(
      ticker
    )}&resolution=1D`

    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })
    if (!res.ok) return []

    const json = await res.json()
    const times: number[] = Array.isArray(json?.t) ? json.t : []
    const closes: number[] = Array.isArray(json?.c) ? json.c : []
    if (times.length === 0) return []

    const dedup = new Map<string, number>()
    for (let i = 0; i < times.length; i++) {
      const t = times[i]
      const rawClose = Number(closes[i])
      if (Number.isFinite(t) && Number.isFinite(rawClose) && rawClose > 0) {
        const ymd = new Date(t * 1000 + 7 * 3600 * 1000).toISOString().slice(0, 10)
        const priceK = rawClose > 500 ? rawClose / 1000 : rawClose
        dedup.set(ymd, Math.round(priceK * 100) / 100)
      }
    }

    const entries = Array.from(dedup.entries()).sort((a, b) => a[0].localeCompare(b[0]))
    if (entries.length > 0) {
      stockOhlcCache.set(cacheKey, { data: entries, expiresAt: now + HISTORY_CACHE_TTL_MS })
      if (stockOhlcCache.size > 200) {
        const oldest = stockOhlcCache.keys().next().value
        if (oldest) stockOhlcCache.delete(oldest)
      }
    }
    return entries
  } catch {
    return []
  }
}

async function resolveStockOverlay(
  rawTicker: string,
  fromYmd: string,
  toYmd: string
): Promise<{ overlay: CommodityOverlaySeries | null; overlayError: string | null }> {
  const ticker = rawTicker.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!ticker || ticker.length < 2 || ticker.length > 5) {
    return { overlay: null, overlayError: `Mã cổ phiếu "${rawTicker}" không hợp lệ.` }
  }

  const fp = path.join(/*turbopackIgnore: true*/ PRICE_HISTORY_DIR, `${ticker}.json`)
  const parsed = readLiveJsonFile<{ points?: any[] } | null>(fp, null, 60_000)
  const rawPts = Array.isArray(parsed?.points) ? parsed.points : []

  const dedup = new Map<string, number>()
  let localFirstYmd: string | null = null
  let localLastYmd: string | null = null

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
      if (!localFirstYmd || ymd < localFirstYmd) localFirstYmd = ymd
      if (!localLastYmd || ymd > localLastYmd) localLastYmd = ymd
    }
  }

  // Bổ sung nến live từ Entrade nếu file đĩa thiếu, cũ hơn toYmd > 5 ngày, hoặc thiếu dữ liệu dài hạn (5N/10N)
  const toMs = Date.parse(`${toYmd}T00:00:00Z`)
  const fromMs = Date.parse(`${fromYmd}T00:00:00Z`)
  const localLastMs = localLastYmd ? Date.parse(`${localLastYmd}T00:00:00Z`) : 0
  const localFirstMs = localFirstYmd ? Date.parse(`${localFirstYmd}T00:00:00Z`) : Number.POSITIVE_INFINITY
  const needsLiveSupplement =
    dedup.size < 2 ||
    (Number.isFinite(toMs) && toMs - localLastMs > 5 * 86400 * 1000) ||
    (Number.isFinite(fromMs) && localFirstMs - fromMs > 30 * 86400 * 1000)

  let usedLive = false
  if (needsLiveSupplement) {
    const liveEntries = await fetchLiveStockOhlc(ticker, fromYmd, toYmd)
    if (liveEntries.length > 0) {
      usedLive = true
      for (const [ymd, price] of liveEntries) {
        dedup.set(ymd, price)
      }
    }
  }

  const filtered = Array.from(dedup.entries())
    .filter(([ymd]) => ymd >= fromYmd && ymd <= toYmd)
    .sort((a, b) => a[0].localeCompare(b[0]))

  if (filtered.length < 2) {
    return {
      overlay: null,
      overlayError: `Chưa có đủ dữ liệu giá lịch sử cho mã ${ticker} trong khung thời gian này.`,
    }
  }

  const base = filtered[0][1]
  const points = filtered.map(([ymd, price]) => ({
    ymd,
    date: ymdToDmy(ymd),
    price,
    pctFromStart: Number((((price - base) / base) * 100).toFixed(2)),
  }))

  return {
    overlay: {
      ticker,
      points,
      changePercent: points[points.length - 1].pctFromStart,
      firstDate: points[0].date,
      lastDate: points[points.length - 1].date,
      source: usedLive ? 'live' : 'local',
    },
    overlayError: null,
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

  const overlayResult =
    overlayTicker && points.length >= 2
      ? await resolveStockOverlay(overlayTicker, points[0].ymd, points[points.length - 1].ymd)
      : { overlay: null, overlayError: null }

  return {
    symbol: def.symbol,
    ticker: def.symbol,
    name: `${def.nameVi} (${def.nameEn})`,
    unit: def.unit,
    category: def.category,
    exchange: def.exchange,
    frequency: def.frequency || 'daily',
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
    overlay: overlayResult.overlay,
    overlayError: overlayResult.overlayError,
  }
}
