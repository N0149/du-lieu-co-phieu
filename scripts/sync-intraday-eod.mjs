/**
 * Đồng bộ Sổ Lệnh Đóng Cửa & Lịch Sử Khớp Lệnh Cuối Phiên (EOD) cho toàn bộ 3 sàn (~1.520 mã)
 *
 * Chạy 1 lần/ngày sau 15:15 (T2–T6) để chụp snapshot cố định trước khi Sở reset vào sáng hôm sau:
 *   1. Gọi SSI iBoard (3 request HOSE + HNX + UPCoM, ~0.7s) -> cập nhật `data/ssi_live_quotes.json`
 *      kèm đầy đủ 3 bước giá kê Mua/Bán và Chủ động Mua/Bán cho ~1.520 mã.
 *   2. Mã không có khớp lệnh trong phiên (volume = 0): ghi snapshot ngay lập tức (0 request thêm),
 *      vẫn giữ nguyên 3 bước giá kê mua/bán đóng cửa.
 *   3. Mã có khớp lệnh (volume > 0, thường ~800–900 mã): tải lịch sử khớp lệnh trong phiên
 *      (SSI chính -> tự động fallback Vietcap), chạy lịch sự 4 luồng song song (~1–1.5 phút xong toàn sàn).
 *
 * Cách chạy:
 *   node scripts/sync-intraday-eod.mjs
 *   node scripts/sync-intraday-eod.mjs --limit=20
 *   node scripts/sync-intraday-eod.mjs --symbols=HPG,NCT,SKG
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT_DIR, 'data')
const SSI_QUOTES_PATH = path.join(DATA_DIR, 'ssi_live_quotes.json')
const SNAPSHOT_DIR = path.join(DATA_DIR, 'intraday_eod')

const SSI_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Origin: 'https://iboard.ssi.com.vn',
  Referer: 'https://iboard.ssi.com.vn/',
}

const VIETCAP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Content-Type': 'application/json',
  Origin: 'https://trading.vietcap.com.vn',
  Referer: 'https://trading.vietcap.com.vn/',
}

const FETCH_LIMIT = 100

function round2(n) {
  return Math.round(n * 100) / 100
}

function toPriceK(vnd) {
  if (vnd == null || !Number.isFinite(vnd) || vnd <= 0) return null
  return round2(vnd >= 1000 ? vnd / 1000 : vnd)
}

function formatYyyymmddToVn(yyyymmdd) {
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

function formatTimeVn(ms) {
  const target = ms && Number.isFinite(ms) && ms > 0 ? ms : Date.now()
  const d = new Date(target + 7 * 3600 * 1000)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  const ss = String(d.getUTCSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function formatUnixSecToVnTime(sec) {
  const d = new Date(sec * 1000 + 7 * 3600 * 1000)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  const ss = String(d.getUTCSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function atomicWriteJson(filePath, data) {
  const tmpPath = `${filePath}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 6)}`
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf-8')
  fs.renameSync(tmpPath, filePath)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseSsiLevel(rawP, rawV) {
  const p = Number(rawP)
  const v = Number(rawV)
  if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(v) || v <= 0) return null
  return {
    price: Math.round(p),
    priceK: round2(p / 1000),
    volume: Math.round(v),
  }
}

function buildStats(matches, orderBook, totalVolume) {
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
    totalOrders >= FETCH_LIMIT &&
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

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    ...options,
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function fetchMatchesFromSsi(symbol, refPriceK) {
  try {
    const url = `https://iboard-query.ssi.com.vn/le-table/stock/${encodeURIComponent(symbol)}?pageSize=${FETCH_LIMIT}`
    const res = await fetch(url, {
      headers: SSI_HEADERS,
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const json = await res.json()
    const items = Array.isArray(json?.data?.items) ? json.data.items : []
    return items
      .map((it) => {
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
        const s = sideRaw === 'bu' ? 'M' : sideRaw === 'sd' ? 'B' : ''
        return {
          t: String(it?.time || '').trim() || '--:--:--',
          p: pK,
          c: chg,
          v: Math.round(vol),
          s,
        }
      })
      .filter(Boolean)
  } catch {
    return null
  }
}

async function fetchMatchesFromVietcap(symbol, refPriceK) {
  try {
    const res = await fetch('https://trading.vietcap.com.vn/api/market-watch/LEData/getAll', {
      method: 'POST',
      headers: VIETCAP_HEADERS,
      body: JSON.stringify({ symbol, limit: FETCH_LIMIT, truncTime: null }),
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const items = await res.json()
    if (!Array.isArray(items)) return null
    return items
      .map((it) => {
        const pVnd = Number(it?.matchPrice)
        const vol = Number(it?.matchVol)
        if (!Number.isFinite(pVnd) || pVnd <= 0 || !Number.isFinite(vol) || vol <= 0) return null
        const pK = round2(pVnd / 1000)
        const chg = refPriceK != null ? round2(pK - refPriceK) : 0
        const mt = String(it?.matchType || '').toLowerCase()
        const s = mt === 'b' ? 'M' : mt === 's' ? 'B' : ''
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
      .filter(Boolean)
  } catch {
    return null
  }
}

function parseCliArgs() {
  const args = process.argv.slice(2)
  let limit = null
  let symbols = null
  let concurrency = 4

  for (const arg of args) {
    if (arg.startsWith('--limit=')) {
      const n = Number(arg.split('=')[1])
      if (Number.isFinite(n) && n > 0) limit = Math.floor(n)
    } else if (arg.startsWith('--symbols=')) {
      symbols = new Set(
        arg
          .split('=')[1]
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      )
    } else if (arg.startsWith('--concurrency=')) {
      const c = Number(arg.split('=')[1])
      if (Number.isFinite(c) && c >= 1 && c <= 10) concurrency = Math.floor(c)
    }
  }
  return { limit, symbols, concurrency }
}

async function main() {
  const startMs = Date.now()
  const { limit, symbols: filterSymbols, concurrency } = parseCliArgs()

  console.log('==============================================================')
  console.log('  CHỐT SỔ LỆNH ĐÓNG CỬA & KHỚP LỆNH CUỐI PHIÊN (EOD 3 SÀN)')
  console.log('==============================================================')

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
  if (!fs.existsSync(SNAPSHOT_DIR)) fs.mkdirSync(SNAPSHOT_DIR, { recursive: true })

  // 1. Lấy toàn bộ 3 sàn từ SSI iBoard (chỉ 3 request song song)
  console.log('[1/3] Đang tải sổ lệnh 3 bước giá toàn bộ HOSE / HNX / UPCoM từ SSI...')
  const [hoseRes, hnxRes, upcomRes] = await Promise.all([
    fetchJson('https://iboard-query.ssi.com.vn/stock/exchange/hose', { headers: SSI_HEADERS }),
    fetchJson('https://iboard-query.ssi.com.vn/stock/exchange/hnx', { headers: SSI_HEADERS }),
    fetchJson('https://iboard-query.ssi.com.vn/stock/exchange/upcom', { headers: SSI_HEADERS }),
  ])

  const allRows = [
    ...(Array.isArray(hoseRes?.data) ? hoseRes.data : []),
    ...(Array.isArray(hnxRes?.data) ? hnxRes.data : []),
    ...(Array.isArray(upcomRes?.data) ? upcomRes.data : []),
  ]

  if (allRows.length < 500) {
    throw new Error(`SSI trả về quá ít mã (${allRows.length}), hủy đồng bộ để bảo vệ dữ liệu cũ.`)
  }

  const quotes = {}
  let latestIsoDate = null

  for (const row of allRows) {
    const sym = String(row?.stockSymbol || '').toUpperCase().trim()
    if (!sym || sym.length > 6 || !/^[A-Z0-9]+$/.test(sym)) continue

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

    const { ddMmYyyy, isoDate } = formatYyyymmddToVn(row.tradingDate)
    if (isoDate && (!latestIsoDate || isoDate > latestIsoDate)) latestIsoDate = isoDate

    const rawTs = Number(row.expectedLastUpdate) || Date.now()
    const totalQty = Number(row.nmTotalTradedQty ?? row.stockVol ?? 0)
    const totalValVnd = Number(row.nmTotalTradedValue ?? 0)

    const bids = [
      parseSsiLevel(row.best1Bid, row.best1BidVol),
      parseSsiLevel(row.best2Bid, row.best2BidVol),
      parseSsiLevel(row.best3Bid, row.best3BidVol),
    ].filter(Boolean)

    const asks = [
      parseSsiLevel(row.best1Offer, row.best1OfferVol),
      parseSsiLevel(row.best2Offer, row.best2OfferVol),
      parseSsiLevel(row.best3Offer, row.best3OfferVol),
    ].filter(Boolean)

    const activeBuyRaw = Number(row.stockBUVol)
    const activeSellRaw = Number(row.stockSDVol)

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
      volume: totalQty > 0 ? Math.round(totalQty) : 0,
      accumulatedVal: totalValVnd > 0 ? round2(totalValVnd / 1e9) : null,
      tradingDate: ddMmYyyy,
      tradingTime: formatTimeVn(rawTs),
      rawTimestamp: rawTs,
      orderBook: {
        bids,
        asks,
        totalBidVol: bids.reduce((s, l) => s + l.volume, 0),
        totalAskVol: asks.reduce((s, l) => s + l.volume, 0),
        activeBuyVol: Number.isFinite(activeBuyRaw) && activeBuyRaw >= 0 ? Math.round(activeBuyRaw) : null,
        activeSellVol: Number.isFinite(activeSellRaw) && activeSellRaw >= 0 ? Math.round(activeSellRaw) : null,
      },
    }
  }

  // Ghi ssi_live_quotes.json (chỉ ghi full khi không filter symbols)
  if (!filterSymbols && !limit) {
    atomicWriteJson(SSI_QUOTES_PATH, {
      source: 'ssi-iboard',
      updatedAt: new Date().toISOString(),
      tradingDate: latestIsoDate,
      count: Object.keys(quotes).length,
      quotes,
    })
    console.log(`  ✓ Đã cập nhật data/ssi_live_quotes.json (${Object.keys(quotes).length} mã, ngày ${latestIsoDate})`)
  }

  // 2. Phân loại mã có giao dịch vs không giao dịch
  let allQuotes = Object.values(quotes)
  if (filterSymbols) {
    allQuotes = allQuotes.filter((q) => filterSymbols.has(q.symbol))
  }

  const zeroVolQuotes = allQuotes.filter((q) => !q.volume || q.volume <= 0)
  let tradedQuotes = allQuotes.filter((q) => q.volume && q.volume > 0)

  if (limit) {
    tradedQuotes = tradedQuotes.slice(0, limit)
  }

  console.log(
    `[2/3] Tổng: ${allQuotes.length} mã | Có giao dịch: ${tradedQuotes.length} mã | KL=0 (ghi thẳng 0 request): ${zeroVolQuotes.length} mã`
  )

  const nowIso = new Date().toISOString()

  // Ghi nhanh toàn bộ mã KL = 0 (vẫn giữ sổ lệnh kê mua/kê bán đóng cửa)
  if (!limit) {
    for (const q of zeroVolQuotes) {
      const payload = {
        symbol: q.symbol,
        tradingDate: q.tradingDate,
        updatedAt: nowIso,
        price: toPriceK(q.price),
        refPrice: toPriceK(q.basicPrice),
        ceilingPrice: toPriceK(q.ceilingPrice),
        floorPrice: toPriceK(q.floorPrice),
        totalVolume: 0,
        orderBook: q.orderBook,
        matches: [],
        stats: buildStats([], q.orderBook, 0),
        source: 'snapshot',
      }
      atomicWriteJson(path.join(SNAPSHOT_DIR, `${q.symbol}.json`), payload)
    }
  }

  // 3. Tải lịch sử khớp lệnh cho các mã có giao dịch (lịch sự, song song theo batch)
  console.log(`[3/3] Đang tải lịch sử khớp lệnh cho ${tradedQuotes.length} mã (luồng song song = ${concurrency})...`)

  let okSsi = 0
  let okVietcap = 0
  let failed = 0
  let done = 0

  for (let i = 0; i < tradedQuotes.length; i += concurrency) {
    const batch = tradedQuotes.slice(i, i + concurrency)
    await Promise.all(
      batch.map(async (q) => {
        const refPriceK = toPriceK(q.basicPrice)
        let matches = await fetchMatchesFromSsi(q.symbol, refPriceK)
        let source = 'ssi'

        if (!matches || matches.length === 0) {
          const vc = await fetchMatchesFromVietcap(q.symbol, refPriceK)
          if (vc && vc.length > 0) {
            matches = vc
            source = 'vietcap'
          }
        }

        if (!matches) {
          failed++
          matches = []
        } else if (source === 'ssi') {
          okSsi++
        } else {
          okVietcap++
        }

        const payload = {
          symbol: q.symbol,
          tradingDate: q.tradingDate,
          updatedAt: new Date().toISOString(),
          price: toPriceK(q.price),
          refPrice: refPriceK,
          ceilingPrice: toPriceK(q.ceilingPrice),
          floorPrice: toPriceK(q.floorPrice),
          totalVolume: q.volume,
          orderBook: q.orderBook,
          matches,
          stats: buildStats(matches, q.orderBook, q.volume),
          source: 'snapshot',
        }

        atomicWriteJson(path.join(SNAPSHOT_DIR, `${q.symbol}.json`), payload)
      })
    )

    done += batch.length
    if (done % 100 === 0 || done === tradedQuotes.length) {
      const pct = Math.round((done / tradedQuotes.length) * 100)
      console.log(`  → Tiến độ: ${done}/${tradedQuotes.length} (${pct}%) | SSI: ${okSsi}, Vietcap: ${okVietcap}, Lỗi: ${failed}`)
    }

    if (i + concurrency < tradedQuotes.length) {
      await sleep(100)
    }
  }

  const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1)
  console.log('==============================================================')
  console.log(
    `  ✅ HOÀN TẤT TRONG ${elapsedSec}s | SSI: ${okSsi} | Vietcap: ${okVietcap} | KL=0: ${limit ? 0 : zeroVolQuotes.length} | Lỗi: ${failed}`
  )
  console.log('==============================================================')
}

main().catch((err) => {
  console.error('❌ Lỗi khi chốt sổ lệnh EOD:', err)
  process.exit(1)
})
