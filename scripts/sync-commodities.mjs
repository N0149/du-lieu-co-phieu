/**
 * Script đồng bộ giá 52 Hàng hóa & Cước Vận tải Biển hàng ngày
 * -> Ghi ra data/commodities_snapshot.json (atomic write) phục vụ Tab /hang-hoa (ISR 15m) & /thi-truong.
 *
 * Nguồn dữ liệu 100% thực tế:
 *  - 32 hợp đồng tương lai quốc tế từ Yahoo Finance (CME, ICE, COMEX, NYMEX, CBOT, SGX)
 *  - 16 hợp đồng tương lai sàn Trung Quốc từ EastMoney (SHFE, DCE, CZCE)
 *  - 4 chỉ số Cước vận tải biển theo tuần (WCI, BDI, BDTI, BCTI) từ data/maritime/freight_rates.json
 *
 * Cách dùng:
 *   node scripts/sync-commodities.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COMMODITY_DEFINITIONS } from '../lib/commodities-config.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT_DIR, 'data')
const OUTPUT_PATH = path.join(DATA_DIR, 'commodities_snapshot.json')
const FREIGHT_PATH = path.join(DATA_DIR, 'maritime', 'freight_rates.json')
const WORLD_SNAP_PATH = path.join(DATA_DIR, 'world_market_snapshot.json')

const REQUEST_HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
}

function round2(n) {
  return Math.round(n * 100) / 100
}

function roundPrice(n) {
  if (Math.abs(n) < 10) return Math.round(n * 1000) / 1000
  return Math.round(n * 100) / 100
}

function calcPct(curr, base) {
  if (curr == null || base == null || !Number.isFinite(curr) || !Number.isFinite(base) || base <= 0) {
    return null
  }
  return round2(((curr - base) / base) * 100)
}

function findPriceOnOrBefore(points, targetYmd) {
  if (!points.length) return null
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].ymd <= targetYmd) return points[i].p
  }
  return points[0]?.p ?? null
}

function findExactOnOrBefore(points, targetYmd) {
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].ymd <= targetYmd) return points[i].p
  }
  return null
}

function subtractDaysYmd(ymd, days) {
  const ms = Date.parse(`${ymd}T00:00:00Z`)
  if (!Number.isFinite(ms)) return ymd
  return new Date(ms - days * 86400 * 1000).toISOString().slice(0, 10)
}

function summarizeSeries(points, frequency = 'daily') {
  if (!points || points.length === 0) return null
  const dedup = new Map()
  for (const pt of points) {
    if (pt?.ymd && typeof pt.p === 'number' && Number.isFinite(pt.p) && pt.p > 0) {
      dedup.set(pt.ymd, roundPrice(pt.p))
    }
  }
  const sorted = Array.from(dedup.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ymd, p]) => ({ ymd, p }))

  if (sorted.length === 0) return null

  const isWeekly = frequency === 'weekly'
  const last = sorted[sorted.length - 1]
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null
  const price = last.p
  const prevClose = prev?.p ?? null
  const change1d = !isWeekly && prevClose != null ? roundPrice(price - prevClose) : null
  const pct1d = !isWeekly ? calcPct(price, prevClose) : null

  const latestYmd = last.ymd
  const p1w = isWeekly ? prevClose : findPriceOnOrBefore(sorted, subtractDaysYmd(latestYmd, 7))
  const p1m = findPriceOnOrBefore(sorted, subtractDaysYmd(latestYmd, 30))

  // Chuẩn YTD tài chính: so với phiên đóng cửa cuối cùng của năm trước (<= YYYY-1-12-31),
  // chỉ fallback về phiên đầu năm nếu chuỗi lịch sử không có dữ liệu năm trước.
  const latestYear = Number(latestYmd.slice(0, 4))
  const prevYearEndYmd = `${latestYear - 1}-12-31`
  const yearStartYmd = `${latestYear}-01-01`
  const pPrevYearEnd = findExactOnOrBefore(sorted, prevYearEndYmd)
  const firstInYear = sorted.find((x) => x.ymd >= yearStartYmd)
  const pYtd = pPrevYearEnd ?? (firstInYear ? firstInYear.p : sorted[0].p)
  const p1y = findPriceOnOrBefore(sorted, subtractDaysYmd(latestYmd, 365))

  const oneYearCutoff = subtractDaysYmd(latestYmd, 366)
  const lastYearPts = sorted.filter((x) => x.ymd >= oneYearCutoff)
  const yearVals = (lastYearPts.length > 0 ? lastYearPts : sorted).map((x) => x.p)

  return {
    price,
    prevClose,
    change1d,
    pct1d,
    pct1w: isWeekly ? calcPct(price, p1w) : sorted.length >= 5 ? calcPct(price, p1w) : null,
    pct1m: (isWeekly ? sorted.length >= 4 : sorted.length >= 15) ? calcPct(price, p1m) : null,
    pctYtd: (isWeekly ? sorted.length >= 2 : sorted.length >= 10) ? calcPct(price, pYtd) : null,
    pct1y: (isWeekly ? sorted.length >= 45 : sorted.length >= 120) ? calcPct(price, p1y) : null,
    high52w: Math.max(...yearVals),
    low52w: Math.min(...yearVals),
    latestDate: latestYmd,
    sparkline30d: isWeekly ? sorted.slice(-26) : sorted.slice(-30),
  }
}

async function fetchYahoo1Y(ticker) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1y&interval=1d`
    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return null
    const json = await res.json()
    const result = json?.chart?.result?.[0]
    if (!result) return null

    const ts = result.timestamp || []
    const closes = result.indicators?.quote?.[0]?.close || []
    const pts = []
    for (let i = 0; i < ts.length; i++) {
      const c = closes[i]
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        const ymd = new Date(ts[i] * 1000).toISOString().slice(0, 10)
        pts.push({ ymd, p: roundPrice(c) })
      }
    }
    return summarizeSeries(pts, 'daily')
  } catch {
    return null
  }
}

async function fetchEastmoney1Y(secid) {
  try {
    const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(secid)}&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55&klt=101&fqt=0&end=20500101&lmt=280`
    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return null
    const json = await res.json()
    const klines = json?.data?.klines || []
    const pts = []
    for (const line of klines) {
      const parts = String(line).split(',')
      const ymd = parts[0]
      const close = Number(parts[2])
      if (/^\d{4}-\d{2}-\d{2}$/.test(ymd) && Number.isFinite(close) && close > 0) {
        pts.push({ ymd, p: roundPrice(close) })
      }
    }
    return summarizeSeries(pts, 'daily')
  } catch {
    return null
  }
}

async function fetch24hMoneyCommodityMap() {
  const map = new Map()
  try {
    const res = await fetch('https://api-finance-t19.24hmoney.vn/v1/ios/world-stock/all', {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(5000),
    })
    if (res.ok) {
      const json = await res.json()
      const list = json?.data?.commodity || []
      for (const item of list) {
        const key = String(item.symbol || item.code || '').toUpperCase().trim()
        const price = Number(item.last_price)
        if (!key || !Number.isFinite(price) || price <= 0) continue
        const change1d = Number(item.change_price ?? item.change ?? 0)
        const pct1d = Number(item.change_percent ?? 0)
        const rawDate = item.trade_date
        let latestDate = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)
        if (rawDate) {
          const num = Number(rawDate)
          const d = typeof rawDate === 'string' && rawDate.includes('-')
            ? new Date(rawDate)
            : new Date(num < 1e12 ? num * 1000 : num)
          if (!isNaN(d.getTime())) {
            latestDate = new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10)
          }
        }
        map.set(key, {
          price: round2(price),
          prevClose: Number.isFinite(change1d) ? round2(price - change1d) : null,
          change1d: Number.isFinite(change1d) ? round2(change1d) : null,
          pct1d: Number.isFinite(pct1d) ? round2(pct1d) : null,
          latestDate,
        })
      }
    }
  } catch {}

  // Fallback từ world_market_snapshot.json nếu 24hMoney tạm lỗi
  if (map.size === 0 && fs.existsSync(WORLD_SNAP_PATH)) {
    try {
      const snap = JSON.parse(fs.readFileSync(WORLD_SNAP_PATH, 'utf-8'))
      for (const item of snap?.commodity || []) {
        const key = String(item.symbol || item.code || '').toUpperCase().trim()
        const price = Number(String(item.price || '').replace(/,/g, ''))
        if (!key || !Number.isFinite(price) || price <= 0) continue
        const change1d = Number(String(item.change || '0').replace(/,/g, ''))
        const pct1d = Number(String(item.percent || '0').replace(/[%,+]/g, ''))
        map.set(key, {
          price: round2(price),
          prevClose: Number.isFinite(change1d) ? round2(price - change1d) : null,
          change1d: Number.isFinite(change1d) ? round2(change1d) : null,
          pct1d: Number.isFinite(pct1d) ? round2(pct1d) : null,
          latestDate: new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10),
        })
      }
    } catch {}
  }

  return map
}

function readFreightMap() {
  const map = new Map()
  if (!fs.existsSync(FREIGHT_PATH)) return map
  try {
    const raw = JSON.parse(fs.readFileSync(FREIGHT_PATH, 'utf-8'))
    const indices = raw?.indices || {}
    for (const [k, entry] of Object.entries(indices)) {
      const hist = entry?.history || entry?.series || []
      const pts = []
      for (const row of hist) {
        const ymd = String(row.date || row.ymd || '').slice(0, 10)
        const val = Number(row.value ?? row.close ?? row.price)
        if (/^\d{4}-\d{2}-\d{2}$/.test(ymd) && Number.isFinite(val) && val > 0) {
          pts.push({ ymd, p: round2(val) })
        }
      }
      if (pts.length === 0 && entry?.latest_value && entry?.latest_date) {
        pts.push({ ymd: String(entry.latest_date).slice(0, 10), p: round2(Number(entry.latest_value)) })
      }
      const summary = summarizeSeries(pts, 'weekly')
      if (summary) {
        map.set(k.toUpperCase(), summary)
      }
    }
  } catch (err) {
    console.warn('⚠️ Không đọc được data/maritime/freight_rates.json:', err.message)
  }
  return map
}

async function runPool(items, concurrency, worker) {
  const out = new Array(items.length)
  let i = 0
  async function next() {
    while (i < items.length) {
      const idx = i++
      out[idx] = await worker(items[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()))
  return out
}

async function main() {
  const start = Date.now()
  let prevById = new Map()
  if (fs.existsSync(OUTPUT_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf-8'))
      for (const it of prev?.items || []) {
        if (it?.id) prevById.set(it.id, it)
      }
    } catch {}
  }

  const needs24h = COMMODITY_DEFINITIONS.some((d) => d.sourceType === '24hmoney')
  const [m24Map, freightMap] = await Promise.all([
    needs24h ? fetch24hMoneyCommodityMap() : Promise.resolve(new Map()),
    Promise.resolve(readFreightMap()),
  ])

  const yahooDefs = COMMODITY_DEFINITIONS.filter((d) => d.sourceType === 'yahoo')
  const eastmoneyDefs = COMMODITY_DEFINITIONS.filter((d) => d.sourceType === 'eastmoney')

  const [yahooEntries, eastmoneyEntries] = await Promise.all([
    runPool(yahooDefs, 6, async (def) => [def.id, await fetchYahoo1Y(def.sourceKey)]),
    runPool(eastmoneyDefs, 6, async (def) => [def.id, await fetchEastmoney1Y(def.sourceKey)]),
  ])
  const yahooMap = new Map(yahooEntries)
  const eastmoneyMap = new Map(eastmoneyEntries)

  const items = []
  let okCount = 0

  for (const def of COMMODITY_DEFINITIONS) {
    const prev = prevById.get(def.id) || null
    let metrics = null

    if (def.sourceType === 'yahoo') {
      metrics = yahooMap.get(def.id) || null
    } else if (def.sourceType === 'eastmoney') {
      metrics = eastmoneyMap.get(def.id) || null
    } else if (def.sourceType === 'freight') {
      metrics = freightMap.get(def.sourceKey.toUpperCase()) || null
    } else if (def.sourceType === '24hmoney') {
      const live = m24Map.get(def.sourceKey.toUpperCase())
      if (live) {
        const mergedSpark = [...(prev?.sparkline30d || [])]
        if (live.latestDate && live.price != null) {
          const existingIdx = mergedSpark.findIndex((x) => x.ymd === live.latestDate)
          if (existingIdx >= 0) mergedSpark[existingIdx] = { ymd: live.latestDate, p: live.price }
          else mergedSpark.push({ ymd: live.latestDate, p: live.price })
        }
        const computed = summarizeSeries(mergedSpark)
        metrics = {
          price: live.price,
          prevClose: live.prevClose,
          change1d: live.change1d,
          pct1d: live.pct1d,
          pct1w: computed?.pct1w ?? null,
          pct1m: computed?.pct1m ?? null,
          pctYtd: computed?.pctYtd ?? null,
          pct1y: computed?.pct1y ?? null,
          high52w: computed?.high52w ?? live.price,
          low52w: computed?.low52w ?? live.price,
          latestDate: live.latestDate,
          sparkline30d: computed?.sparkline30d ?? [{ ymd: live.latestDate, p: live.price }],
        }
      }
    }

    if (metrics && metrics.price != null) {
      okCount++
      items.push({
        id: def.id,
        symbol: def.symbol,
        nameVi: def.nameVi,
        nameEn: def.nameEn,
        category: def.category,
        unit: def.unit,
        exchange: def.exchange,
        sourceType: def.sourceType,
        frequency: def.frequency || 'daily',
        ...metrics,
        beneficiaryStocks: def.beneficiaryStocks,
        costPressureStocks: def.costPressureStocks,
        impactNote: def.impactNote,
      })
    } else if (prev) {
      items.push(prev)
    }
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    totalCount: items.length,
    items,
  }

  const tmpPath = `${OUTPUT_PATH}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8')
  fs.renameSync(tmpPath, OUTPUT_PATH)

  const elapsed = ((Date.now() - start) / 1000).toFixed(1)
  console.log(
    `✅ Đã cập nhật data/commodities_snapshot.json: ${okCount}/${COMMODITY_DEFINITIONS.length} hàng hóa live (${items.length} mục) trong ${elapsed}s`
  )
}

main().catch((err) => {
  console.error('❌ Lỗi sync-commodities:', err)
  process.exit(1)
})
