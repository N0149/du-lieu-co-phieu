import fs from 'node:fs'
import path from 'node:path'
import { readLiveJsonFile } from './live-json-cache'

export interface ForeignDayPoint {
  date: string // YYYY-MM-DD
  buyValBn: number // tỷ VND
  sellValBn: number // tỷ VND
  netValBn: number // tỷ VND
  buyVol: number
  sellVol: number
  netVol: number
}

export interface ForeignStockItem {
  symbol: string
  floor: string
  buyValBn: number
  sellValBn: number
  netValBn: number
  netVol: number
  currentRoom: number | null
  totalRoom: number | null
  roomRemainPct: number | null
}

export interface LiquidityDayPoint {
  date: string // YYYY-MM-DD
  close: number
  change: number
  pctChange: number
  totalValBn: number // Tổng GTGD (tỷ VND)
  matchedValBn: number // Khớp lệnh (tỷ VND)
  putThroughValBn: number // Thỏa thuận (tỷ VND)
  totalVol: number
  ma20ValBn: number | null
}

export interface ForeignFlowSnapshot {
  asOf: string
  topStocksAsOf?: string
  updatedAt: string
  source: string
  history: {
    HOSE: ForeignDayPoint[]
    HNX: ForeignDayPoint[]
    UPCOM: ForeignDayPoint[]
  }
  topBuy: ForeignStockItem[]
  topSell: ForeignStockItem[]
  liquidity: LiquidityDayPoint[]
  summary: {
    hoseBuy1d: number
    hoseSell1d: number
    hoseNet1d: number
    hoseNet5d: number
    hoseNet20d: number
    hoseNet60d: number
    hnxNet1d: number
    upcomNet1d: number
    total3FloorsNet1d: number
  }
}

const SNAPSHOT_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'foreign_flow_snapshot.json'
)

const CACHE_TTL_MS = 15 * 60 * 1000 // 15 phút RAM cache
const HARD_EXPIRY_MS = 60 * 60 * 1000 // 60 phút hard-expiry

const globalForForeign = globalThis as unknown as {
  __foreignFlowCache?: { data: ForeignFlowSnapshot; ts: number } | null
  __foreignFlowPromise?: Promise<ForeignFlowSnapshot | null> | null
}

const VND_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://dstock.vndirect.com.vn/',
  Origin: 'https://dstock.vndirect.com.vn',
}

async function fetchJsonTimeout(url: string, headers: Record<string, string> = VND_HEADERS, timeoutMs = 8000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    // Dùng next.revalidate thay vì cache:'no-store' để không phá hủy ISR của trang /thi-truong
    const res = await fetch(url, { headers, signal: controller.signal, next: { revalidate: 300 } })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function toForeignDayPoint(row: any): ForeignDayPoint | null {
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

function toForeignStockItem(row: any): ForeignStockItem | null {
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

async function fetchCafefForeignFallback(): Promise<ForeignDayPoint[]> {
  const json = await fetchJsonTimeout(
    'https://s.cafef.vn/Ajax/PageNew/DataHistory/GDKhoiNgoai.ashx?Symbol=VNINDEX&StartDate=&EndDate=&PageIndex=1&PageSize=60',
    {
      'User-Agent': VND_HEADERS['User-Agent'],
      Referer: 'https://s.cafef.vn/',
    },
    8000
  )
  const list = json?.Data?.Data
  if (!Array.isArray(list)) return []
  const out: ForeignDayPoint[] = []
  for (const r of list) {
    const m = String(r.Ngay || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
    if (!m) continue
    const date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    const buyValBn = round2((Number(r.GiaTriMua) || 0) / 1e9)
    const sellValBn = round2((Number(r.GiaTriBan) || 0) / 1e9)
    const netValBn = round2((Number(r.GiaTriGiaoDichRong) || 0) / 1e9)
    out.push({
      date,
      buyValBn,
      sellValBn,
      netValBn,
      buyVol: Math.round(Number(r.KhoiLuongMua) || 0),
      sellVol: Math.round(Number(r.KhoiLuongBan) || 0),
      netVol: Math.round(Number(r.KhoiLuongGiaoDichRong) || 0),
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

function sumLastN(arr: ForeignDayPoint[], n: number): number {
  return round2(arr.slice(-n).reduce((acc, cur) => acc + cur.netValBn, 0))
}

function writeSnapshotAtomic(snapshot: ForeignFlowSnapshot) {
  try {
    const tmp = `${SNAPSHOT_PATH}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf8')
    fs.renameSync(tmp, SNAPSHOT_PATH)
  } catch {
    // Bỏ qua nếu filesystem chỉ đọc
  }
}

export function readForeignFlowDiskSnapshot(): ForeignFlowSnapshot | null {
  return readLiveJsonFile<ForeignFlowSnapshot | null>(SNAPSHOT_PATH, null)
}

export async function fetchLiveForeignFlowSnapshot(): Promise<ForeignFlowSnapshot | null> {
  const [hoseRes, hnxRes, upcomRes, liqRes] = await Promise.all([
    fetchJsonTimeout('https://api-finfo.vndirect.com.vn/v4/foreigns?sort=tradingDate:desc&size=65&q=code:VNINDEX'),
    fetchJsonTimeout('https://api-finfo.vndirect.com.vn/v4/foreigns?sort=tradingDate:desc&size=65&q=code:HNX'),
    fetchJsonTimeout('https://api-finfo.vndirect.com.vn/v4/foreigns?sort=tradingDate:desc&size=65&q=code:UPCOM'),
    fetchJsonTimeout('https://api-finfo.vndirect.com.vn/v4/vnmarket_prices?sort=date:desc&size=80&q=code:VNINDEX'),
  ])

  let hoseHistory: ForeignDayPoint[] = Array.isArray(hoseRes?.data)
    ? hoseRes.data.map(toForeignDayPoint).filter((x: ForeignDayPoint | null): x is ForeignDayPoint => Boolean(x))
    : []

  if (hoseHistory.length === 0) {
    hoseHistory = await fetchCafefForeignFallback()
  } else {
    hoseHistory.sort((a, b) => a.date.localeCompare(b.date))
  }

  if (hoseHistory.length === 0) {
    return null
  }

  const hnxHistory: ForeignDayPoint[] = (Array.isArray(hnxRes?.data) ? hnxRes.data : [])
    .map(toForeignDayPoint)
    .filter((x: ForeignDayPoint | null): x is ForeignDayPoint => Boolean(x))
    .sort((a: ForeignDayPoint, b: ForeignDayPoint) => a.date.localeCompare(b.date))

  const upcomHistory: ForeignDayPoint[] = (Array.isArray(upcomRes?.data) ? upcomRes.data : [])
    .map(toForeignDayPoint)
    .filter((x: ForeignDayPoint | null): x is ForeignDayPoint => Boolean(x))
    .sort((a: ForeignDayPoint, b: ForeignDayPoint) => a.date.localeCompare(b.date))

  const asOf = hoseHistory[hoseHistory.length - 1].date

  // Lấy Top 12 Mua ròng & Top 12 Bán ròng của phiên mới nhất có số liệu theo mã (fallback lùi tối đa 5 phiên nếu VNDIRECT chưa tổng hợp xong EOD từng mã)
  const candidateDates = Array.from(
    new Set(hoseHistory.slice(-5).map((pt) => pt.date).reverse())
  )
  let topStocksAsOf = asOf
  let topBuy: ForeignStockItem[] = []
  let topSell: ForeignStockItem[] = []

  for (const d of candidateDates) {
    const [topBuyRes, topSellRes] = await Promise.all([
      fetchJsonTimeout(
        `https://api-finfo.vndirect.com.vn/v4/foreigns?sort=netVal:desc&size=20&q=type:STOCK~floor:HOSE,HNX,UPCOM~tradingDate:${d}`
      ),
      fetchJsonTimeout(
        `https://api-finfo.vndirect.com.vn/v4/foreigns?sort=netVal:asc&size=20&q=type:STOCK~floor:HOSE,HNX,UPCOM~tradingDate:${d}`
      ),
    ])

    const buyList = (Array.isArray(topBuyRes?.data) ? topBuyRes.data : [])
      .map(toForeignStockItem)
      .filter((x: ForeignStockItem | null): x is ForeignStockItem => Boolean(x && x.netValBn > 0))
      .slice(0, 12)

    const sellList = (Array.isArray(topSellRes?.data) ? topSellRes.data : [])
      .map(toForeignStockItem)
      .filter((x: ForeignStockItem | null): x is ForeignStockItem => Boolean(x && x.netValBn < 0))
      .slice(0, 12)

    if (buyList.length > 0 || sellList.length > 0) {
      topBuy = buyList
      topSell = sellList
      topStocksAsOf = d
      break
    }
  }

  // Lịch sử thanh khoản VN-Index (60 phiên + tính MA20 trên cửa sổ 80 phiên)
  const rawLiq = (Array.isArray(liqRes?.data) ? liqRes.data : [])
    .filter((r: any) => r && r.date && Number(r.close) > 0)
    .map((r: any) => {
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
        ma20ValBn: null as number | null,
      }
    })
    .sort((a: LiquidityDayPoint, b: LiquidityDayPoint) => a.date.localeCompare(b.date))

  for (let i = 0; i < rawLiq.length; i++) {
    const start = Math.max(0, i - 19)
    const slice = rawLiq.slice(start, i + 1)
    if (slice.length >= 5) {
      const avg = slice.reduce((acc: number, it: LiquidityDayPoint) => acc + it.totalValBn, 0) / slice.length
      rawLiq[i].ma20ValBn = round2(avg)
    }
  }
  const liquidity = rawLiq.slice(-60)

  const latestHose = hoseHistory[hoseHistory.length - 1]
  const latestHnx = hnxHistory.find((x) => x.date === asOf) || hnxHistory[hnxHistory.length - 1]
  const latestUpcom = upcomHistory.find((x) => x.date === asOf) || upcomHistory[upcomHistory.length - 1]
  const hnxNet1d = latestHnx && latestHnx.date === asOf ? latestHnx.netValBn : 0
  const upcomNet1d = latestUpcom && latestUpcom.date === asOf ? latestUpcom.netValBn : 0

  const snapshot: ForeignFlowSnapshot = {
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
    liquidity,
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

  writeSnapshotAtomic(snapshot)
  return snapshot
}

/**
 * Lấy dữ liệu Giao dịch Khối ngoại & Thanh khoản VN-Index (0ms RAM cache + SWR + disk snapshot fallback)
 */
export async function getForeignFlowData(forceRefresh = false): Promise<ForeignFlowSnapshot | null> {
  const now = Date.now()
  const mem = globalForForeign.__foreignFlowCache

  if (!forceRefresh && mem && now - mem.ts < CACHE_TTL_MS) {
    return mem.data
  }

  // SWR: nếu cache cũ 15-60 phút, trả ngay bản cũ và làm mới nền không block user
  if (!forceRefresh && mem && now - mem.ts < HARD_EXPIRY_MS) {
    if (!globalForForeign.__foreignFlowPromise) {
      globalForForeign.__foreignFlowPromise = fetchLiveForeignFlowSnapshot()
        .then((fresh) => {
          if (fresh) {
            globalForForeign.__foreignFlowCache = { data: fresh, ts: Date.now() }
          }
          return fresh
        })
        .catch(() => null)
        .finally(() => {
          globalForForeign.__foreignFlowPromise = null
        })
    }
    return mem.data
  }

  if (globalForForeign.__foreignFlowPromise) {
    const shared = await globalForForeign.__foreignFlowPromise
    return shared || mem?.data || readForeignFlowDiskSnapshot()
  }

  // Nếu chưa có RAM cache và không force: đọc đĩa tức thì nếu có, hoặc fetch live
  const disk = readForeignFlowDiskSnapshot()
  const diskAgeMs = disk?.updatedAt ? now - Date.parse(disk.updatedAt) : Infinity
  if (!forceRefresh && disk && diskAgeMs < CACHE_TTL_MS) {
    globalForForeign.__foreignFlowCache = { data: disk, ts: now }
    return disk
  }

  globalForForeign.__foreignFlowPromise = fetchLiveForeignFlowSnapshot()
    .then((fresh) => {
      if (fresh) {
        globalForForeign.__foreignFlowCache = { data: fresh, ts: Date.now() }
        return fresh
      }
      return mem?.data || disk
    })
    .catch(() => mem?.data || disk)
    .finally(() => {
      globalForForeign.__foreignFlowPromise = null
    })

  return (await globalForForeign.__foreignFlowPromise) || disk
}
