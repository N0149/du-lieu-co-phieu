import fs from 'node:fs'
import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'
import {
  NationalMapData,
  StockIntelDetail,
  StockCardIntelSummary,
  VesselDirectoryItem,
  FreightRatesData,
} from './maritime-types'

export * from './maritime-types'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'maritime')
const MARITIME_DB_PATH = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'maritime.db')
const STAT_CHECK_INTERVAL_MS = 15_000

const globalForMaritime = globalThis as unknown as {
  __maritimeJsonCache?: Map<string, { data: any; mtimeMs: number; checkedAt: number }>
  __maritimeVesselsCache?: { data: VesselDirectoryItem[]; mtimeMs: number; checkedAt: number } | null
}

if (!globalForMaritime.__maritimeJsonCache) {
  globalForMaritime.__maritimeJsonCache = new Map()
}

const maritimeCache = globalForMaritime.__maritimeJsonCache

function readMaritimeJson<T>(filename: string, defaultValue: T): T {
  const filePath = path.join(/*turbopackIgnore: true*/ DATA_DIR, filename)
  const now = Date.now()
  const cached = maritimeCache.get(filename)
  if (cached && now - cached.checkedAt < STAT_CHECK_INTERVAL_MS) {
    return cached.data as T
  }

  if (!fs.existsSync(filePath)) {
    return defaultValue
  }
  try {
    const stats = fs.statSync(filePath)
    if (cached && cached.mtimeMs === stats.mtimeMs) {
      cached.checkedAt = now
      return cached.data as T
    }
    const raw = fs.readFileSync(filePath, 'utf-8')
    const data = JSON.parse(raw) as T
    maritimeCache.set(filename, { data, mtimeMs: stats.mtimeMs, checkedAt: now })
    return data
  } catch (error) {
    console.error(`Error reading ${filename}:`, error)
    return defaultValue
  }
}

export function getDashboardSummary(): any {
  return readMaritimeJson<any>('dashboard_summary.json', null)
}

export function getNationalTraffic(): any {
  return readMaritimeJson<any>('national_traffic.json', null)
}

export function getNationalMap() {
  return readMaritimeJson<NationalMapData | null>('national_map.json', null)
}

export function getAllStocksIntel(): Record<string, StockIntelDetail> {
  return readMaritimeJson<Record<string, StockIntelDetail>>('stocks_intel.json', {})
}

export function getTrackedMaritimeTickers(): string[] {
  return Object.keys(getAllStocksIntel()).map((t) => t.toUpperCase())
}

/**
 * Trả về bản tóm gọn chỉ gồm `region` và `berths` cho trang tổng quan /cang-bien,
 * tránh nhúng toàn bộ lịch sử 200+ tháng (185KB dữ liệu VIP) vào HTML công khai.
 */
export function getStocksCardIntelSummary(): Record<string, StockCardIntelSummary> {
  const all = getAllStocksIntel()
  const currentYm = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 7)
  const compact: Record<string, StockCardIntelSummary> = {}
  for (const [ticker, detail] of Object.entries(all)) {
    const monthly = detail.free?.monthly || []
    const byYm = new Map(monthly.map((m) => [m.ym, m]))
    // Tìm tháng đã đóng sổ gần nhất để hiển thị KPI công bằng trên thẻ cổ phiếu
    let latestClosed = null as (typeof monthly)[number] | null
    for (let i = monthly.length - 1; i >= 0; i--) {
      const m = monthly[i]
      if (!m?.ym) continue
      const isPartial = Boolean(m.partial || m.ym === currentYm)
      if (!isPartial && (m.in || 0) + (m.out || 0) > 0) {
        latestClosed = m
        break
      }
    }
    if (!latestClosed && monthly.length > 0) {
      latestClosed = monthly[monthly.length - 1]
    }
    const latestCalls = latestClosed ? (latestClosed.in || 0) + (latestClosed.out || 0) : 0
    const latestDwt = latestClosed ? (latestClosed.dwt_in || 0) + (latestClosed.dwt_out || 0) : 0
    let yoyCallsPct: number | null = null
    if (latestClosed?.ym && latestClosed.ym.length === 7) {
      const prevYear = Number(latestClosed.ym.slice(0, 4)) - 1
      const prevSameMonth = byYm.get(`${prevYear}-${latestClosed.ym.slice(5, 7)}`)
      const prevCalls = prevSameMonth ? (prevSameMonth.in || 0) + (prevSameMonth.out || 0) : 0
      if (prevCalls > 0) {
        yoyCallsPct = Math.round(((latestCalls - prevCalls) / prevCalls) * 1000) / 10
      }
    }
    compact[ticker.toUpperCase()] = {
      region: detail.region,
      berths: detail.berths || [],
      latestClosedYm: latestClosed?.ym || null,
      latestClosedCalls: latestCalls,
      latestClosedDwt: latestDwt,
      yoyCallsPct,
    }
  }
  return compact
}

export function getStockIntel(ticker: string): StockIntelDetail | null {
  const all = getAllStocksIntel()
  const upper = ticker.toUpperCase()
  return all[upper] || null
}

export function getFreightRates(): FreightRatesData | null {
  const raw = readMaritimeJson<FreightRatesData | null>('freight_rates.json', null)
  if (!raw?.indices) return raw
  // Đảm bảo mã BDI luôn là VST (Vận tải & Thuê tàu biển VN), không bị nhầm HNA (Thủy điện Hủa Na)
  const bdi = raw.indices.BDI
  if (bdi?.affected_stocks?.includes('HNA')) {
    return {
      ...raw,
      indices: {
        ...raw.indices,
        BDI: {
          ...bdi,
          affected_stocks: bdi.affected_stocks.map((t) => (t === 'HNA' ? 'VST' : t)),
        },
      },
    }
  }
  return raw
}

/**
 * Đọc toàn bộ danh bạ tàu biển (1.800+ tàu) trực tiếp từ `data/maritime.db` kèm cache RAM theo mtimeMs (0ms),
 * fallback sang gom nhóm chuẩn theo ngày mới nhất từ `dashboard_summary.json` nếu chưa có SQLite.
 */
export function getAllVesselsDirectory(): VesselDirectoryItem[] {
  const now = Date.now()
  const vesselsCache = globalForMaritime.__maritimeVesselsCache
  if (vesselsCache && now - vesselsCache.checkedAt < STAT_CHECK_INTERVAL_MS) {
    return vesselsCache.data
  }

  if (fs.existsSync(MARITIME_DB_PATH)) {
    try {
      const stats = fs.statSync(MARITIME_DB_PATH)
      if (vesselsCache && vesselsCache.mtimeMs === stats.mtimeMs) {
        vesselsCache.checkedAt = now
        return vesselsCache.data
      }

      const db = getReadOnlyDb(MARITIME_DB_PATH)
      if (!db) {
        throw new Error('Could not open maritime.db via read-only pool')
      }

      // Lấy chuyến cập bến mới nhất của từng tàu kết hợp thông số kỹ thuật đầy đủ từ bảng vessels & port_calls
      const rows = db
        .prepare(
          `
          WITH latest_calls AS (
            SELECT
              vessel_name,
              authority_id,
              berth_name,
              stock_ticker,
              call_date,
              dwt,
              gt,
              loa,
              draft,
              COUNT(*) OVER (PARTITION BY UPPER(TRIM(vessel_name))) AS total_calls,
              MAX(COALESCE(dwt, 0)) OVER (PARTITION BY UPPER(TRIM(vessel_name))) AS max_dwt,
              MAX(COALESCE(gt, 0)) OVER (PARTITION BY UPPER(TRIM(vessel_name))) AS max_gt,
              MAX(COALESCE(loa, 0)) OVER (PARTITION BY UPPER(TRIM(vessel_name))) AS max_loa,
              MAX(COALESCE(draft, 0)) OVER (PARTITION BY UPPER(TRIM(vessel_name))) AS max_draft,
              ROW_NUMBER() OVER (
                PARTITION BY UPPER(TRIM(vessel_name))
                ORDER BY call_date DESC, COALESCE(scheduled_time, '') DESC, id DESC
              ) AS rn
            FROM port_calls
            WHERE vessel_name IS NOT NULL AND TRIM(vessel_name) != ''
          )
          SELECT
            lc.vessel_name AS name,
            MAX(COALESCE(v.dwt, 0), COALESCE(lc.max_dwt, 0)) AS dwt,
            MAX(COALESCE(v.gt, 0), COALESCE(lc.max_gt, 0)) AS gt,
            MAX(COALESCE(v.loa, 0), COALESCE(lc.max_loa, 0)) AS loa,
            MAX(COALESCE(v.draft, 0), COALESCE(lc.max_draft, 0)) AS draft,
            COALESCE(NULLIF(TRIM(lc.berth_name), ''), '—') AS lastBerth,
            NULLIF(TRIM(lc.stock_ticker), '') AS stockTicker,
            COALESCE(NULLIF(TRIM(lc.authority_id), ''), v.home_cangvu, 'haiphong') AS authority,
            COALESCE(lc.call_date, v.last_seen, '') AS lastDate,
            MAX(COALESCE(v.n_calls, 0), COALESCE(lc.total_calls, 1)) AS callsCount,
            v.vessel_type AS vesselType
          FROM latest_calls lc
          LEFT JOIN vessels v ON UPPER(TRIM(v.canonical_name)) = UPPER(TRIM(lc.vessel_name))
          WHERE lc.rn = 1
          ORDER BY dwt DESC, callsCount DESC
          `,
        )
        .all() as any[]

      const vessels: VesselDirectoryItem[] = rows.map((r) => ({
        name: String(r.name || '').trim(),
        dwt: Number(r.dwt) || 0,
        gt: Number(r.gt) || 0,
        loa: Number(r.loa) || 0,
        draft: Number(r.draft) || 0,
        lastBerth: r.lastBerth || '—',
        stockTicker: r.stockTicker ? String(r.stockTicker).toUpperCase() : null,
        authority: r.authority || 'haiphong',
        lastDate: r.lastDate || '',
        callsCount: Number(r.callsCount) || 1,
        vesselType: r.vesselType || null,
      }))

      globalForMaritime.__maritimeVesselsCache = { data: vessels, mtimeMs: stats.mtimeMs, checkedAt: now }
      return vessels
    } catch (err) {
      console.warn('Lỗi đọc danh bạ tàu từ maritime.db, fallback sang dashboard_summary.json:', err)
    }
  }

  // Fallback từ dashboard_summary.json (gom chuẩn theo ngày mới nhất & backfill đầy đủ thông số)
  const summary = getDashboardSummary()
  const calls = summary?.recent_port_calls || []
  const vesselMap = new Map<string, VesselDirectoryItem>()
  for (const c of calls) {
    const key = String(c.vessel_name || '').toUpperCase().trim()
    if (!key) continue
    const existing = vesselMap.get(key)
    const callDate = String(c.call_date || '')
    if (!existing) {
      vesselMap.set(key, {
        name: c.vessel_name,
        dwt: Number(c.dwt) || 0,
        gt: Number(c.gt) || 0,
        loa: Number(c.loa) || 0,
        draft: Number(c.draft) || 0,
        lastBerth: c.berth_name || '—',
        stockTicker: c.stock_ticker ? String(c.stock_ticker).toUpperCase() : null,
        authority: c.authority_id || 'haiphong',
        lastDate: callDate,
        callsCount: 1,
      })
    } else {
      existing.callsCount += 1
      if (Number(c.dwt) > existing.dwt) existing.dwt = Number(c.dwt)
      if (Number(c.gt) > existing.gt) existing.gt = Number(c.gt)
      if (Number(c.loa) > existing.loa) existing.loa = Number(c.loa)
      if (Number(c.draft) > existing.draft) existing.draft = Number(c.draft)
      if (callDate > existing.lastDate) {
        existing.lastDate = callDate
        if (c.berth_name) existing.lastBerth = c.berth_name
        if (c.stock_ticker) existing.stockTicker = String(c.stock_ticker).toUpperCase()
        if (c.authority_id) existing.authority = c.authority_id
      }
    }
  }
  return Array.from(vesselMap.values()).sort((a, b) => b.dwt - a.dwt || b.callsCount - a.callsCount)
}
