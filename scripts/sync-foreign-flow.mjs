/**
 * Đồng bộ snapshot Giao dịch Khối ngoại 3 sàn & Thanh khoản VN-Index (data/foreign_flow_snapshot.json)
 * Nguồn miễn phí: VNDIRECT Finfo API (có CafeF backup)
 * Cách chạy:
 *   node scripts/sync-foreign-flow.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const SNAPSHOT_PATH = path.join(ROOT_DIR, 'data', 'foreign_flow_snapshot.json')

const VND_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://dstock.vndirect.com.vn/',
  Origin: 'https://dstock.vndirect.com.vn',
}

const round2 = (n) => Math.round(n * 100) / 100

async function fetchJson(url, headers = VND_HEADERS, timeoutMs = 10000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { headers, signal: controller.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function toForeignDayPoint(row) {
  if (!row || !row.tradingDate) return null
  const buyVal = Number(row.buyVal) || 0
  const sellVal = Number(row.sellVal) || 0
  const netVal = Number.isFinite(Number(row.netVal)) ? Number(row.netVal) : buyVal - sellVal
  return {
    date: String(row.tradingDate).slice(0, 10),
    buyValBn: round2(buyVal / 1e9),
    sellValBn: round2(sellVal / 1e9),
    netValBn: round2(netVal / 1e9),
    buyVol: Math.round(Number(row.buyVol) || 0),
    sellVol: Math.round(Number(row.sellVol) || 0),
    netVol: Math.round(Number(row.netVol) || 0),
  }
}

function toForeignStockItem(row) {
  const sym = String(row?.code || '').toUpperCase().trim()
  if (!sym || !/^[A-Z0-9]{3}$/.test(sym)) return null
  const buyValBn = round2((Number(row.buyVal) || 0) / 1e9)
  const sellValBn = round2((Number(row.sellVal) || 0) / 1e9)
  const netValBn = round2((Number(row.netVal) || 0) / 1e9)
  const totalRoom = Number.isFinite(Number(row.totalRoom)) && Number(row.totalRoom) > 0 ? Number(row.totalRoom) : null
  const currentRoom = Number.isFinite(Number(row.currentRoom)) && Number(row.currentRoom) >= 0 ? Number(row.currentRoom) : null
  const roomRemainPct =
    totalRoom && currentRoom != null ? round2(Math.min(100, Math.max(0, (currentRoom / totalRoom) * 100))) : null

  return {
    symbol: sym,
    floor: String(row.floor || 'HOSE').toUpperCase(),
    buyValBn,
    sellValBn,
    netValBn,
    netVol: Math.round(Number(row.netVol) || 0),
    currentRoom,
    totalRoom,
    roomRemainPct,
  }
}

const sumLastN = (arr, n) => round2(arr.slice(-n).reduce((acc, cur) => acc + cur.netValBn, 0))

async function main() {
  const t0 = Date.now()
  const [hoseRes, hnxRes, upcomRes, liqRes] = await Promise.all([
    fetchJson('https://api-finfo.vndirect.com.vn/v4/foreigns?sort=tradingDate:desc&size=65&q=code:VNINDEX'),
    fetchJson('https://api-finfo.vndirect.com.vn/v4/foreigns?sort=tradingDate:desc&size=65&q=code:HNX'),
    fetchJson('https://api-finfo.vndirect.com.vn/v4/foreigns?sort=tradingDate:desc&size=65&q=code:UPCOM'),
    fetchJson('https://api-finfo.vndirect.com.vn/v4/vnmarket_prices?sort=date:desc&size=80&q=code:VNINDEX'),
  ])

  const hoseHistory = (Array.isArray(hoseRes?.data) ? hoseRes.data : [])
    .map(toForeignDayPoint)
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))

  if (hoseHistory.length === 0) {
    console.error('❌ [sync-foreign-flow] Không tải được dữ liệu khối ngoại VNINDEX.')
    process.exitCode = 1
    return
  }

  const hnxHistory = (Array.isArray(hnxRes?.data) ? hnxRes.data : [])
    .map(toForeignDayPoint)
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))

  const upcomHistory = (Array.isArray(upcomRes?.data) ? upcomRes.data : [])
    .map(toForeignDayPoint)
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))

  const asOf = hoseHistory[hoseHistory.length - 1].date

  const candidateDates = Array.from(
    new Set(hoseHistory.slice(-5).map((pt) => pt.date).reverse())
  )
  let topStocksAsOf = asOf
  let topBuy = []
  let topSell = []

  for (const d of candidateDates) {
    const [topBuyRes, topSellRes] = await Promise.all([
      fetchJson(
        `https://api-finfo.vndirect.com.vn/v4/foreigns?sort=netVal:desc&size=20&q=type:STOCK~floor:HOSE,HNX,UPCOM~tradingDate:${d}`
      ),
      fetchJson(
        `https://api-finfo.vndirect.com.vn/v4/foreigns?sort=netVal:asc&size=20&q=type:STOCK~floor:HOSE,HNX,UPCOM~tradingDate:${d}`
      ),
    ])

    const buyList = (Array.isArray(topBuyRes?.data) ? topBuyRes.data : [])
      .map(toForeignStockItem)
      .filter((x) => x && x.netValBn > 0)
      .slice(0, 12)

    const sellList = (Array.isArray(topSellRes?.data) ? topSellRes.data : [])
      .map(toForeignStockItem)
      .filter((x) => x && x.netValBn < 0)
      .slice(0, 12)

    if (buyList.length > 0 || sellList.length > 0) {
      topBuy = buyList
      topSell = sellList
      topStocksAsOf = d
      break
    }
  }

  const rawLiq = (Array.isArray(liqRes?.data) ? liqRes.data : [])
    .filter((r) => r && r.date && Number(r.close) > 0)
    .map((r) => {
      const totalValBn = round2((Number(r.accumulatedVal) || 0) / 1e9)
      const matchedValBn = round2((Number(r.nmValue) || 0) / 1e9)
      const hasValidPt = r.ptValue != null && r.ptValue !== '' && Number.isFinite(Number(r.ptValue))
      const putThroughValBn = round2(
        hasValidPt ? Number(r.ptValue) / 1e9 : Math.max(0, totalValBn - matchedValBn)
      )
      return {
        date: String(r.date).slice(0, 10),
        close: round2(Number(r.close)),
        change: round2(Number(r.change) || 0),
        pctChange: round2(Number(r.pctChange) || 0),
        totalValBn,
        matchedValBn,
        putThroughValBn,
        totalVol: Math.round(Number(r.accumulatedVol) || 0),
        ma20ValBn: null,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))

  for (let i = 0; i < rawLiq.length; i++) {
    const start = Math.max(0, i - 19)
    const slice = rawLiq.slice(start, i + 1)
    if (slice.length >= 5) {
      rawLiq[i].ma20ValBn = round2(slice.reduce((acc, it) => acc + it.totalValBn, 0) / slice.length)
    }
  }

  const latestHose = hoseHistory[hoseHistory.length - 1]
  const latestHnx = hnxHistory.find((x) => x.date === asOf)
  const latestUpcom = upcomHistory.find((x) => x.date === asOf)
  const hnxNet1d = latestHnx ? latestHnx.netValBn : 0
  const upcomNet1d = latestUpcom ? latestUpcom.netValBn : 0

  const snapshot = {
    asOf,
    topStocksAsOf,
    updatedAt: new Date().toISOString(),
    source: 'VNDIRECT Finfo / HOSE-HNX-UPCoM',
    history: {
      HOSE: hoseHistory.slice(-60),
      HNX: hnxHistory.slice(-60),
      UPCOM: upcomHistory.slice(-60),
    },
    topBuy,
    topSell,
    liquidity: rawLiq.slice(-60),
    summary: {
      hoseBuy1d: latestHose.buyValBn,
      hoseSell1d: latestHose.sellValBn,
      hoseNet1d: latestHose.netValBn,
      hoseNet5d: sumLastN(hoseHistory, 5),
      hoseNet20d: sumLastN(hoseHistory, 20),
      hoseNet60d: sumLastN(hoseHistory, 60),
      hnxNet1d,
      upcomNet1d,
      total3FloorsNet1d: round2(latestHose.netValBn + hnxNet1d + upcomNet1d),
    },
  }

  fs.writeFileSync(`${SNAPSHOT_PATH}.tmp`, JSON.stringify(snapshot, null, 2), 'utf8')
  fs.renameSync(`${SNAPSHOT_PATH}.tmp`, SNAPSHOT_PATH)

  console.log(
    `✅ [foreign_flow_snapshot.json] Phiên ${asOf}: HOSE ròng ${latestHose.netValBn > 0 ? '+' : ''}${latestHose.netValBn} tỷ (5P: ${snapshot.summary.hoseNet5d} tỷ, 20P: ${snapshot.summary.hoseNet20d} tỷ) | TopBuy: ${topBuy.length}, TopSell: ${topSell.length}, Liquidity: ${snapshot.liquidity.length} phiên (${((Date.now() - t0) / 1000).toFixed(1)}s)`
  )
}

main().catch((err) => {
  console.error('❌ [sync-foreign-flow] Lỗi:', err)
  process.exitCode = 1
})
