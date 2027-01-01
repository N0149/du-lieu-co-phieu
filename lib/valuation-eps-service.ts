import fs from 'node:fs'
import path from 'node:path'
import { getStockPriceHistory } from './stock-price-history-service'
import { getValuationHistory } from './valuation-history-service'

export interface ValuationEpsPoint {
  date: string // DD/MM/YYYY
  timestamp: number // seconds
  price: number // Thị giá VNĐ
  eps: number | null // EPS VNĐ
  pe: number | null // P/E hiện tại
  fairPricePe: number | null // Định giá P/E = EPS * Median PE
}

export interface ValuationEpsPayload {
  symbol: string
  currentPrice: number
  currentEps: number | null
  currentPe: number | null
  medianPe: number
  fairValuePe: number | null
  peDiffPercent: number | null
  timeline: ValuationEpsPoint[]
}

function toVnYmdFromSec(sec: number): string {
  const vn = new Date(sec * 1000 + 7 * 3600 * 1000)
  const y = vn.getUTCFullYear()
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0')
  const d = String(vn.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toVnYmdFromPoint(pt: { time: number; date?: string }): string {
  if (pt.date) {
    const mDmy = pt.date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (mDmy) return `${mDmy[3]}-${mDmy[2]}-${mDmy[1]}`
    if (/^\d{4}-\d{2}-\d{2}$/.test(pt.date)) return pt.date
  }
  return toVnYmdFromSec(pt.time)
}

function shiftYmd(ymd: string, deltaDays: number): string {
  const base = Date.parse(`${ymd}T00:00:00Z`)
  if (!Number.isFinite(base)) return ymd
  const d = new Date(base + deltaDays * 86400 * 1000)
  return d.toISOString().slice(0, 10)
}

export async function getValuationEpsData(
  symbol: string,
  years: number = 3
): Promise<ValuationEpsPayload | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  // 1. Lấy dữ liệu giá và dữ liệu định giá
  const [priceData, valHistory] = await Promise.all([
    getStockPriceHistory(sym, years),
    getValuationHistory(sym),
  ])

  if (!priceData || priceData.points.length === 0) return null

  const pricePoints = priceData.points
  const currentPrice = pricePoints[pricePoints.length - 1].close

  // Tính median PE từ valuationHistory theo ngày lịch Việt Nam (YYYY-MM-DD)
  // Tránh lệch 15h giữa price_history (09:00 VN) và valuation_history (00:00 VN)
  let medianPe = 0
  const peByDate: Record<string, number> = {}
  const validPeList: number[] = []

  if (valHistory && valHistory.dates && valHistory.pe) {
    const dates = valHistory.dates
    const peArr = valHistory.pe
    for (let i = 0; i < dates.length; i++) {
      const pe = peArr[i]
      if (pe != null && pe > 0 && pe < 100) {
        const ymd = toVnYmdFromSec(dates[i])
        peByDate[ymd] = pe
        validPeList.push(pe)
      }
    }

    if (validPeList.length > 0) {
      const sorted = [...validPeList].sort((a, b) => a - b)
      medianPe = sorted[Math.floor(sorted.length / 2)]
      medianPe = parseFloat(medianPe.toFixed(2))
    }
  }

  const rawLastEps = Number(valHistory?.lastEps || valHistory?.snapshot?.eps)
  const latestEps = Number.isFinite(rawLastEps) && rawLastEps > 0
    ? rawLastEps
    : (currentPrice > 0 && medianPe > 0 ? Math.round(currentPrice / medianPe) : null)

  // 2. Ghép chuỗi timeline theo ngày lịch YYYY-MM-DD (hỗ trợ lệch nghỉ lễ ±2 ngày)
  const timeline: ValuationEpsPoint[] = []

  for (const pt of pricePoints) {
    const ptYmd = toVnYmdFromPoint(pt)
    let pe: number | null = peByDate[ptYmd] ?? null
    if (pe == null) {
      for (const offset of [-1, 1, -2, 2]) {
        const neighbor = peByDate[shiftYmd(ptYmd, offset)]
        if (neighbor != null) {
          pe = neighbor
          break
        }
      }
    }

    // EPS tại ngày đó: nếu có PE thì EPS = Price / PE, nếu không thì dùng latestEps
    let epsVal: number | null = null
    if (pe != null && pe > 0) {
      epsVal = Math.round(pt.close / pe)
    } else if (latestEps != null) {
      epsVal = latestEps
    }

    const fairPrice = epsVal != null && medianPe > 0 ? Math.round(epsVal * medianPe) : null

    timeline.push({
      date: pt.date,
      timestamp: pt.time,
      price: pt.close,
      eps: epsVal,
      pe: pe != null ? parseFloat(pe.toFixed(2)) : null,
      fairPricePe: fairPrice,
    })
  }

  // 3. Thông số hiện tại
  const latestPt = timeline[timeline.length - 1]
  const currentPe = latestPt?.pe ?? (latestEps != null && latestEps > 0 ? parseFloat((currentPrice / latestEps).toFixed(2)) : null)
  const fairValuePe = latestEps != null && latestEps > 0 && medianPe > 0 ? Math.round(latestEps * medianPe) : null
  const peDiffPercent =
    currentPe != null && medianPe > 0
      ? parseFloat((((currentPe - medianPe) / medianPe) * 100).toFixed(1))
      : null

  return {
    symbol: sym,
    currentPrice,
    currentEps: latestEps,
    currentPe,
    medianPe,
    fairValuePe,
    peDiffPercent,
    timeline,
  }
}
