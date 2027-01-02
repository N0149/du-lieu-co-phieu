import {
  getLocalFinancialStatements,
  fetchAndCacheFinancialStatements,
  type RawFinancialStatementData,
} from './financial-statements-db'
import { getStockByTicker } from './longlivestock'
import { fetchStockDetailData } from './longlivestock-server'
import { getBusinessPlan } from './business-plan-db'
import { getLocalStockCandles, type CandleDataPoint } from './stock-price-history-service'
import { getStockEvaluation } from './stock-evaluation-service'
import {
  detectFinancialSector,
  isAnnualFinancialCompany,
  type CompanyFinancialSector,
} from './financial-statement-order'
import { createLruCache } from './sqlite-cache'

export interface RatioItem {
  label: string
  value: string
  isPercent?: boolean
  isPositive?: boolean
  isNegative?: boolean
  rawValue?: number | null
}

export interface RatioCardGroup {
  id: string
  title: string
  items: RatioItem[]
}

export interface WiDataFinancialRatiosPayload {
  symbol: string
  companyName: string
  updatedAtPeriod: string
  sector?: CompanyFinancialSector
  cards: {
    pricePerformance: RatioCardGroup
    balanceSheetTTM: RatioCardGroup
    incomeStatementTTM: RatioCardGroup
    cashFlowTTM: RatioCardGroup
    growthYear: RatioCardGroup
    growthQuarter: RatioCardGroup
    planExecution: RatioCardGroup
    valuation: RatioCardGroup
    financialHealth: RatioCardGroup
    operatingEfficiency: RatioCardGroup
  }
}

type FsRow = [string, number, number, ...Array<number | null>]
type NullableSeries = Array<number | null>

// Server-side LRU cache 2 phút tránh tính lại & đọc đĩa nhiều lần khi user chuyển tab
const RATIOS_CACHE = createLruCache<WiDataFinancialRatiosPayload>(200, 2 * 60 * 1000)

function fmtNum(n: number | null | undefined, decimals = 1): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const clean = Math.abs(n) < 1e-9 ? 0 : n
  return clean.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function fmtPct(n: number | null | undefined, decimals = 1): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const clean = Math.abs(n) < 1e-9 ? 0 : n
  return `${clean.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`
}

function fmtX(n: number | null | undefined, decimals = 2): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const clean = Math.abs(n) < 1e-9 ? 0 : n
  return `${clean.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}x`
}

/**
 * Tìm dòng BCTC theo chuẩn khớp chính xác trước, rồi mới khớp chuỗi con có loại trừ.
 * Giữ nguyên `null` thay vì ép về `0` để không làm méo TTM / YoY.
 */
function findRowSeries(
  rows: FsRow[] | undefined | null,
  exactNames: string[],
  partialNames: string[] = [],
  options?: { exclude?: string[]; preferMaxLatest?: boolean }
): NullableSeries | null {
  if (!Array.isArray(rows) || rows.length === 0) return null
  const excludes = (options?.exclude || []).map((e) => e.toLowerCase())

  const toVals = (r: FsRow): NullableSeries =>
    r.slice(3).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null))

  const latestOf = (vals: NullableSeries): number | null => {
    for (let i = vals.length - 1; i >= 0; i--) {
      if (vals[i] != null) return vals[i]!
    }
    return null
  }

  // Pass 1: Khớp chính xác hoàn toàn tên chỉ tiêu (chống lỗi A-Z khớp nhầm "Quỹ khác thuộc VCSH", "Dự phòng giảm giá HTK")
  for (const rawExact of exactNames) {
    const target = rawExact.toLowerCase().trim()
    const matches: NullableSeries[] = []
    for (const r of rows) {
      if (!Array.isArray(r) || r.length <= 3 || typeof r[0] !== 'string') continue
      if (r[0].toLowerCase().trim() === target) {
        matches.push(toVals(r))
      }
    }
    if (matches.length === 1) return matches[0]
    if (matches.length > 1) {
      if (options?.preferMaxLatest) {
        let best = matches[0]
        let bestV = latestOf(best) ?? -Infinity
        for (let i = 1; i < matches.length; i++) {
          const v = latestOf(matches[i]) ?? -Infinity
          if (v > bestV) {
            best = matches[i]
            bestV = v
          }
        }
        return best
      }
      // Ưu tiên dòng đầu tiên có số liệu ở kỳ gần nhất
      const nonNull = matches.find((m) => latestOf(m) != null)
      return nonNull || matches[0]
    }
  }

  // Pass 2: Khớp chuỗi con có kiểm soát loại trừ
  for (const rawPart of partialNames) {
    const part = rawPart.toLowerCase().trim()
    for (const r of rows) {
      if (!Array.isArray(r) || r.length <= 3 || typeof r[0] !== 'string') continue
      const name = r[0].toLowerCase().trim()
      if (excludes.some((ex) => name.includes(ex))) continue
      if (name.includes(part)) {
        return toVals(r)
      }
    }
  }

  return null
}

function calcGrowthPct(curr: number | null | undefined, prev: number | null | undefined): number | null {
  if (curr == null || prev == null || !Number.isFinite(curr) || !Number.isFinite(prev) || prev === 0) {
    return null
  }
  return ((curr - prev) / Math.abs(prev)) * 100
}

function formatQuarterLabel(isoDate: string): string {
  if (!isoDate) return ''
  const parts = isoDate.split('-')
  if (parts.length < 2) return isoDate
  const year = parts[0]
  const month = parseInt(parts[1], 10)
  if (!Number.isFinite(month)) return year
  const q = Math.min(4, Math.max(1, Math.ceil(month / 3)))
  return `Q${q}/${year}`
}

/** Tìm chỉ số kỳ cùng kỳ năm trước theo ngày tài chính thực tế (không dùng idx - 4 mù quáng) */
function findPrevYearIndex(dates: string[], idx: number, mode: 'quarter' | 'annual'): number {
  const currDate = dates[idx]
  if (!currDate || currDate.length < 4) return -1
  const currYear = parseInt(currDate.slice(0, 4), 10)
  if (!Number.isFinite(currYear)) return -1

  if (mode === 'quarter' && currDate.length >= 7) {
    const expected = `${currYear - 1}${currDate.slice(4)}`
    const exact = dates.indexOf(expected)
    if (exact !== -1) return exact
    const currQ = Math.ceil(parseInt(currDate.slice(5, 7), 10) / 3)
    return dates.findIndex((d) => {
      if (!d || d.length < 7) return false
      const y = parseInt(d.slice(0, 4), 10)
      const q = Math.ceil(parseInt(d.slice(5, 7), 10) / 3)
      return y === currYear - 1 && q === currQ
    })
  }

  return dates.findIndex((d) => d && d.length >= 4 && parseInt(d.slice(0, 4), 10) === currYear - 1)
}

/** Tìm chỉ số cuối cùng có dữ liệu không null (trong tối đa 2 kỳ gần nhất) */
function getLatestNonNullIndex(arr: NullableSeries | null, maxLookback = 1): number {
  if (!arr || arr.length === 0) return -1
  const minIdx = Math.max(0, arr.length - 1 - maxLookback)
  for (let i = arr.length - 1; i >= minIdx; i--) {
    if (arr[i] != null) return i
  }
  return -1
}

function getLatestBil(arr: NullableSeries | null, maxLookback = 0): number | null {
  const idx = getLatestNonNullIndex(arr, maxLookback)
  if (idx < 0 || arr == null || arr[idx] == null) return null
  return arr[idx]! / 1e9
}

/** Tính số dư bình quân giữa kỳ gần nhất và cùng kỳ năm trước (dùng cho ROA, ROE, vòng quay) */
function getAvgBil(
  arr: NullableSeries | null,
  dates: string[],
  mode: 'quarter' | 'annual'
): number | null {
  if (!arr || arr.length === 0) return null
  const idx = getLatestNonNullIndex(arr, 0)
  if (idx < 0 || arr[idx] == null) return null
  const curr = arr[idx]! / 1e9
  const prevIdx = findPrevYearIndex(dates, idx, mode)
  if (prevIdx >= 0 && arr[prevIdx] != null) {
    return (curr + arr[prevIdx]! / 1e9) / 2
  }
  return curr
}

/** Kiểm tra 4 quý cuối có thực sự là 4 quý liên tiếp trong vòng ~1 năm không (chống DN bán niên bị cộng 2 năm) */
function areLast4QuartersValid(datesQ: string[]): boolean {
  if (datesQ.length < 4) return false
  const d0 = Date.parse(datesQ[datesQ.length - 4])
  const d3 = Date.parse(datesQ[datesQ.length - 1])
  if (!Number.isFinite(d0) || !Number.isFinite(d3)) return false
  const spanDays = (d3 - d0) / 86400_000
  return spanDays >= 240 && spanDays <= 420
}

function sumTtmBil(
  qArr: NullableSeries | null,
  datesQ: string[],
  yArr: NullableSeries | null,
  useAnnualPrimary: boolean
): number | null {
  if (!useAnnualPrimary && qArr && areLast4QuartersValid(datesQ)) {
    const last4 = qArr.slice(-4)
    if (last4.length === 4 && last4.every((v) => v != null)) {
      return last4.reduce<number>((acc, v) => acc + (v ?? 0), 0) / 1e9
    }
  }
  return getLatestBil(yArr, 0)
}

function calcDateMatchedYoY(
  arr: NullableSeries | null,
  dates: string[],
  mode: 'quarter' | 'annual'
): number | null {
  if (!arr || arr.length < 2) return null
  const idx = getLatestNonNullIndex(arr, 0)
  if (idx < 0) return null
  const prevIdx = findPrevYearIndex(dates, idx, mode)
  if (prevIdx < 0) return null
  return calcGrowthPct(arr[idx], arr[prevIdx])
}

/** Chuẩn hóa timestamp của nến về Unix seconds (tránh lệ thuộc định dạng DD/MM/YYYY vs YYYY-MM-DD) */
function candleSec(c: CandleDataPoint): number {
  if (c.timestamp && Number.isFinite(c.timestamp)) {
    return c.timestamp > 1e12 ? Math.floor(c.timestamp / 1000) : Math.floor(c.timestamp)
  }
  const s = String(c.dateStr || '').trim()
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (dmy) {
    return Math.floor(Date.UTC(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10)) / 1000)
  }
  const ms = Date.parse(s)
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0
}

function findCloseOnOrBeforeSec(candles: CandleDataPoint[], targetSec: number): number | null {
  for (let i = candles.length - 1; i >= 0; i--) {
    const c = candles[i]
    const sec = candleSec(c)
    if (sec > 0 && sec <= targetSec && c.close > 0) {
      return c.close
    }
  }
  return null
}

function buildWeeklyFromCandles(candles: CandleDataPoint[]) {
  return candles.map((c) => ({ d: c.dateStr, c: c.close, v: c.volume }))
}

export async function getWiDataFinancialRatios(
  symbol: string
): Promise<WiDataFinancialRatiosPayload | null> {
  const ticker = symbol.toUpperCase().trim()
  if (!ticker) return null

  const cached = RATIOS_CACHE.get(ticker)
  if (cached) return cached

  // 1. Lấy dữ liệu BCTC Quý & Năm
  let quarterData: RawFinancialStatementData | null = getLocalFinancialStatements(ticker, 'quarter')
  if (!quarterData) {
    quarterData = await fetchAndCacheFinancialStatements(ticker, 'quarter')
  }

  let annualData: RawFinancialStatementData | null = getLocalFinancialStatements(ticker, 'annual')
  if (!annualData) {
    annualData = await fetchAndCacheFinancialStatements(ticker, 'annual')
  }

  const hasQuarter = Boolean(quarterData?.fiscalDates && quarterData.fiscalDates.length > 0)
  const hasAnnual = Boolean(annualData?.fiscalDates && annualData.fiscalDates.length > 0)
  if (!hasQuarter && !hasAnnual) {
    return null
  }

  const useAnnualPrimary = !hasQuarter || isAnnualFinancialCompany(quarterData, annualData)
  const primaryData = useAnnualPrimary ? annualData! : quarterData!
  const primaryDates = primaryData.fiscalDates
  const primaryMode: 'quarter' | 'annual' = useAnnualPrimary ? 'annual' : 'quarter'

  const sector: CompanyFinancialSector = detectFinancialSector(
    primaryData.kqkd || [],
    primaryData.cdkt || []
  )

  // 2. Lấy nến giá 1 lần duy nhất + đánh giá định giá + kế hoạch kinh doanh
  const localCandles = getLocalStockCandles(ticker) || []
  const derivedPriceSeries = buildWeeklyFromCandles(localCandles)

  const [stockDetail, evaluationData, businessPlan, manifestStock] = await Promise.all([
    fetchStockDetailData(ticker, derivedPriceSeries).catch(() => null),
    getStockEvaluation(ticker).catch(() => null),
    getBusinessPlan(ticker).catch(() => null),
    Promise.resolve(getStockByTicker(ticker)),
  ])

  const datesQ = quarterData?.fiscalDates || []
  const datesY = annualData?.fiscalDates || []
  const lastQDate = datesQ.length > 0 ? datesQ[datesQ.length - 1] : ''
  const lastYDate = datesY.length > 0 ? datesY[datesY.length - 1].slice(0, 4) : ''
  const bsPeriodTag = useAnnualPrimary ? lastYDate || 'Y' : formatQuarterLabel(lastQDate)
  const flowTag = useAnnualPrimary ? `Năm ${lastYDate}` : 'TTM'
  const updatedAtPeriod = useAnnualPrimary
    ? `Năm ${lastYDate}`
    : `${formatQuarterLabel(lastQDate)}${lastYDate ? `, năm ${lastYDate}` : ''}`

  // Tách bạch hoàn toàn 3 bảng CDKT / KQKD / LCTT
  const cdktP = (primaryData.cdkt || []) as FsRow[]
  const kqkdP = (primaryData.kqkd || []) as FsRow[]
  const lcttP = (primaryData.lctt || []) as FsRow[]

  const cdktQ = (quarterData?.cdkt || []) as FsRow[]
  const kqkdQ = (quarterData?.kqkd || []) as FsRow[]
  const lcttQ = (quarterData?.lctt || []) as FsRow[]

  const cdktY = (annualData?.cdkt || []) as FsRow[]
  const kqkdY = (annualData?.kqkd || []) as FsRow[]
  const lcttY = (annualData?.lctt || []) as FsRow[]

  // ── 1. DIỄN BIẾN GIÁ (Tính theo ngày lịch thực tế từ nến ngày) ──
  const lastCandle = localCandles.length > 0 ? localCandles[localCandles.length - 1] : null
  const currentPrice =
    (evaluationData?.price != null && evaluationData.price > 0 ? evaluationData.price : null) ??
    (stockDetail?.market?.price != null && stockDetail.market.price > 0
      ? Math.round(stockDetail.market.price * 1000)
      : null) ??
    (lastCandle && lastCandle.close > 0 ? Math.round(lastCandle.close * 1000) : null) ??
    (manifestStock?.px != null && manifestStock.px > 0 ? Math.round(manifestStock.px * 1000) : null)

  let avgVol15d: number | null = null
  if (localCandles.length > 0) {
    const last15 = localCandles.slice(-15)
    avgVol15d = Math.round(last15.reduce((acc, p) => acc + (p.volume || 0), 0) / last15.length)
  } else if (evaluationData?.metrics?.volume10d) {
    avgVol15d = evaluationData.metrics.volume10d
  }

  const chg1d: number | null = evaluationData?.priceChangePct ?? null
  let chg1w: number | null = manifestStock?.w1 ?? null
  let chg1m: number | null = null
  let chg3m: number | null = null
  let chg6m: number | null = null
  let chg1y: number | null = null
  let chgYtd: number | null = null

  if (localCandles.length > 1 && lastCandle && lastCandle.close > 0) {
    const pCurr = lastCandle.close
    const lastSec = candleSec(lastCandle)

    if (lastSec > 0) {
      const p1w = findCloseOnOrBeforeSec(localCandles, lastSec - 7 * 86400)
      const p1m = findCloseOnOrBeforeSec(localCandles, lastSec - 30 * 86400)
      const p3m = findCloseOnOrBeforeSec(localCandles, lastSec - 91 * 86400)
      const p6m = findCloseOnOrBeforeSec(localCandles, lastSec - 182 * 86400)
      const p1y = findCloseOnOrBeforeSec(localCandles, lastSec - 365 * 86400)

      if (p1w != null) chg1w = calcGrowthPct(pCurr, p1w)
      if (p1m != null) chg1m = calcGrowthPct(pCurr, p1m)
      if (p3m != null) chg3m = calcGrowthPct(pCurr, p3m)
      if (p6m != null) chg6m = calcGrowthPct(pCurr, p6m)
      if (p1y != null) chg1y = calcGrowthPct(pCurr, p1y)

      // YTD: so với giá đóng cửa phiên cuối năm trước (fallback về phiên đầu năm hiện tại)
      const curYear = new Date(lastSec * 1000 + 7 * 3600 * 1000).getUTCFullYear()
      const jan1Sec = Math.floor(Date.UTC(curYear, 0, 1) / 1000)
      const prevYearEnd = findCloseOnOrBeforeSec(localCandles, jan1Sec - 1)
      const firstOfYear =
        localCandles.find((p) => candleSec(p) >= jan1Sec && p.close > 0)?.close ?? null
      const ytdBase = prevYearEnd ?? firstOfYear
      if (ytdBase != null) chgYtd = calcGrowthPct(pCurr, ytdBase)
    }
  }

  let high52w: number | null = stockDetail?.market?.high_1y ?? null
  let low52w: number | null = stockDetail?.market?.low_1y ?? null
  if ((high52w == null || low52w == null) && localCandles.length > 0 && lastCandle) {
    const cutoff1ySec = candleSec(lastCandle) - 365 * 86400
    const past1y = localCandles.filter((c) => candleSec(c) >= cutoff1ySec)
    const highs = past1y.map((p) => p.high).filter((v) => Number.isFinite(v) && v > 0)
    const lows = past1y.map((p) => p.low).filter((v) => Number.isFinite(v) && v > 0)
    if (high52w == null && highs.length > 0) high52w = Math.round(Math.max(...highs) * 1000)
    if (low52w == null && lows.length > 0) low52w = Math.round(Math.min(...lows) * 1000)
  }

  const makePctItem = (label: string, val: number | null | undefined, decimals = 1): RatioItem => ({
    label,
    value: fmtPct(val, decimals),
    isPercent: true,
    isPositive: val != null && Number.isFinite(val) && val > 0,
    isNegative: val != null && Number.isFinite(val) && val < 0,
    rawValue: val ?? null,
  })

  // Dùng cho chỉ số trung tính (Nợ/VCSH, Nợ/TS, Tỷ trọng...) — không tô xanh lá cho nợ cao!
  const makeNeutralPctItem = (label: string, val: number | null | undefined, decimals = 1): RatioItem => ({
    label,
    value: fmtPct(val, decimals),
    rawValue: val ?? null,
  })

  const makeXItem = (label: string, val: number | null | undefined, decimals = 2): RatioItem => ({
    label,
    value: fmtX(val, decimals),
    rawValue: val ?? null,
  })

  const makeNumItem = (label: string, val: number | null | undefined, decimals = 1): RatioItem => ({
    label,
    value: fmtNum(val, decimals),
    rawValue: val ?? null,
  })

  const makeCashFlowItem = (label: string, val: number | null | undefined, decimals = 1): RatioItem => ({
    label,
    value: fmtNum(val, decimals),
    isPositive: val != null && Number.isFinite(val) && val > 0,
    isNegative: val != null && Number.isFinite(val) && val < 0,
    rawValue: val ?? null,
  })

  // ── 2. CÂN ĐỐI KẾ TOÁN (Theo đúng từng bảng CDKT & từng ngành) ──
  const tsP = findRowSeries(
    cdktP,
    ['tổng cộng tài sản', 'tổng tài sản'],
    ['tổng cộng tài sản', 'tổng tài sản']
  )
  const vcshP = findRowSeries(
    cdktP,
    ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu', 'vốn và các quỹ'],
    ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu'],
    { exclude: ['quỹ khác', 'thuộc vốn chủ', 'chênh lệch', 'phần vốn', 'nhận vốn'] }
  )
  const nciP = findRowSeries(
    cdktP,
    ['lợi ích cổ đông không kiểm soát', 'lợi ích của cổ đông không kiểm soát', 'lợi ích của cổ đông thiểu số'],
    ['cổ đông không kiểm soát', 'cổ đông thiểu số']
  )
  const totalLiabRowP = findRowSeries(
    cdktP,
    ['tổng nợ phải trả', 'nợ phải trả'],
    ['tổng nợ phải trả', 'nợ phải trả'],
    { exclude: ['phải trả người bán', 'phải trả khác', 'phải trả ngắn hạn', 'phải trả dài hạn', 'lưu chuyển'] }
  )
  const noNhP = findRowSeries(cdktP, ['nợ ngắn hạn'], ['nợ ngắn hạn'], {
    exclude: ['vay và nợ', 'phải trả', 'dự phòng'],
  })
  const noDhP = findRowSeries(cdktP, ['nợ dài hạn'], ['nợ dài hạn'], {
    exclude: ['vay và nợ', 'phải trả', 'dự phòng'],
  })
  const tsNhP = findRowSeries(cdktP, ['tài sản ngắn hạn'], ['tài sản ngắn hạn'], {
    exclude: ['tài sản ngắn hạn khác'],
  })
  const tsDhP = findRowSeries(cdktP, ['tài sản dài hạn'], ['tài sản dài hạn'], {
    exclude: ['tài sản dài hạn khác'],
  })
  const tienP = findRowSeries(
    cdktP,
    ['tiền và các khoản tương đương tiền', 'tiền và tương đương tiền', 'tiền mặt, vàng bạc, đá quý'],
    ['tiền và các khoản tương đương tiền', 'tiền và tương đương tiền']
  )
  const dttcNhP = findRowSeries(
    cdktP,
    ['đầu tư tài chính ngắn hạn', 'các khoản đầu tư tài chính ngắn hạn', 'đầu tư ngắn hạn'],
    ['đầu tư tài chính ngắn hạn']
  )
  const dttcDhP = findRowSeries(
    cdktP,
    ['đầu tư tài chính dài hạn', 'các khoản đầu tư tài chính dài hạn', 'đầu tư dài hạn'],
    ['đầu tư tài chính dài hạn'],
    { exclude: ['dự phòng'] }
  )
  const ptNhP = findRowSeries(
    cdktP,
    ['các khoản phải thu ngắn hạn', 'phải thu ngắn hạn'],
    ['phải thu ngắn hạn'],
    { exclude: ['dự phòng', 'phải thu ngắn hạn khác', 'tăng, giảm'] }
  )
  const tkP = findRowSeries(cdktP, ['hàng tồn kho'], ['hàng tồn kho'], {
    exclude: ['dự phòng', 'tăng, giảm'],
  })
  const tscdP = findRowSeries(cdktP, ['tài sản cố định'], ['tài sản cố định'], {
    exclude: ['khấu hao', 'nguyên giá', 'hao mòn', 'hữu hình', 'vô hình', 'thuê tài chính', 'thanh lý', 'mua sắm'],
  })
  const vonGopP = findRowSeries(
    cdktP,
    ['vốn góp của chủ sở hữu', 'vốn đầu tư của chủ sở hữu', 'vốn điều lệ', 'vốn của tổ chức tín dụng'],
    ['vốn góp của chủ sở hữu', 'vốn đầu tư của chủ sở hữu', 'vốn điều lệ']
  )
  // Nợ vay tài chính thực sự (dùng cho EV & ROIC — KHÔNG dùng tổng nợ phải trả!)
  const vayNhP = findRowSeries(
    cdktP,
    ['vay và nợ thuê tài chính ngắn hạn', 'vay và nợ ngắn hạn', 'vay ngắn hạn'],
    ['vay và nợ thuê tài chính ngắn hạn', 'vay và nợ ngắn hạn']
  )
  const vayDhP = findRowSeries(
    cdktP,
    ['vay và nợ thuê tài chính dài hạn', 'vay và nợ dài hạn', 'vay dài hạn'],
    ['vay và nợ thuê tài chính dài hạn', 'vay và nợ dài hạn']
  )
  const ptNbanP = findRowSeries(
    cdktP,
    ['phải trả người bán ngắn hạn', 'phải trả người bán'],
    ['phải trả người bán ngắn hạn', 'phải trả người bán']
  )

  const valTs = getLatestBil(tsP)
  const valVcsh = getLatestBil(vcshP)
  const valNci = getLatestBil(nciP) ?? 0
  const valParentVcsh = valVcsh != null ? valVcsh - valNci : null
  const valNoNh = getLatestBil(noNhP)
  const valNoDh = getLatestBil(noDhP)
  const valTotalLiab =
    getLatestBil(totalLiabRowP) ??
    (valNoNh != null || valNoDh != null
      ? (valNoNh ?? 0) + (valNoDh ?? 0)
      : valTs != null && valVcsh != null
      ? valTs - valVcsh
      : null)

  const valTien = getLatestBil(tienP)
  const valDttcNh = getLatestBil(dttcNhP)
  const valDttcDh = getLatestBil(dttcDhP)
  const valDttc =
    valDttcNh != null || valDttcDh != null ? (valDttcNh ?? 0) + (valDttcDh ?? 0) : null
  const valCashAndStInv = (valTien ?? 0) + (valDttcNh ?? 0)
  const valPt = getLatestBil(ptNhP)
  const valTk = getLatestBil(tkP)
  const valTscd = getLatestBil(tscdP)
  const valVonGop = getLatestBil(vonGopP)
  const valVonKhac = valVcsh != null && valVonGop != null ? valVcsh - valVonGop : null
  const valTsNh = getLatestBil(tsNhP)
  const valPtNban = getLatestBil(ptNbanP)
  const valVayNh = getLatestBil(vayNhP)
  const valVayDh = getLatestBil(vayDhP)
  const valFinDebt =
    valVayNh != null || valVayDh != null ? (valVayNh ?? 0) + (valVayDh ?? 0) : 0

  const avgTs = getAvgBil(tsP, primaryDates, primaryMode)
  const avgVcsh = getAvgBil(vcshP, primaryDates, primaryMode)
  const avgParentVcsh =
    avgVcsh != null ? avgVcsh - (getAvgBil(nciP, primaryDates, primaryMode) ?? 0) : null
  const avgPt = getAvgBil(ptNhP, primaryDates, primaryMode)
  const avgTk = getAvgBil(tkP, primaryDates, primaryMode)
  const avgPtNban = getAvgBil(ptNbanP, primaryDates, primaryMode)
  const avgCash = getAvgBil(tienP, primaryDates, primaryMode) ?? 0
  const avgFinDebt =
    (getAvgBil(vayNhP, primaryDates, primaryMode) ?? 0) +
    (getAvgBil(vayDhP, primaryDates, primaryMode) ?? 0)

  // Các dòng đặc thù Ngân hàng / Chứng khoán / Bảo hiểm
  const bankLoansP = findRowSeries(cdktP, ['cho vay khách hàng'], ['cho vay khách hàng'], {
    preferMaxLatest: true,
  })
  const bankLlrP = findRowSeries(
    cdktP,
    ['dự phòng rủi ro cho vay khách hàng'],
    ['dự phòng rủi ro cho vay khách hàng']
  )
  const bankDepositsP = findRowSeries(
    cdktP,
    ['tiền gửi của khách hàng'],
    ['tiền gửi của khách hàng']
  )
  const bankInvSecP = findRowSeries(
    cdktP,
    ['chứng khoán đầu tư'],
    ['chứng khoán đầu tư']
  )
  const bankTctdP = findRowSeries(
    cdktP,
    ['tiền gửi tại các tctd khác và cho vay các tctd khác', 'tiền, vàng gửi tại các tctd khác và cho vay các tctd khác'],
    ['cho vay các tctd khác']
  )

  const secFvtplP = findRowSeries(
    cdktP,
    [
      'các tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)',
      'tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)',
      'các tài sản tài chính ghi nhận thông qua lãi lỗ (fvtpl)',
    ],
    ['tài sản tài chính ghi nhận thông qua lãi', 'fvtpl']
  )
  const secAfsP = findRowSeries(
    cdktP,
    ['các tài sản tài chính sẵn sàng để bán (afs)', 'tài sản tài chính sẵn sàng để bán (afs)'],
    ['sẵn sàng để bán']
  )
  const secMarginP = findRowSeries(
    cdktP,
    ['các khoản cho vay', 'cho vay hoạt động ký quỹ'],
    ['các khoản cho vay']
  )

  const insReserveP = findRowSeries(
    cdktP,
    ['dự phòng nghiệp vụ', 'dự phòng nghiệp vụ bảo hiểm'],
    ['dự phòng nghiệp vụ']
  )

  // ── 3. BÁO CÁO KẾT QUẢ KINH DOANH (TTM hoặc Năm gần nhất) ──────
  const getRevenueSeries = (kqkd: FsRow[]) => {
    if (sector === 'bank') {
      return (
        findRowSeries(kqkd, ['tổng thu nhập hoạt động'], ['tổng thu nhập hoạt động']) ||
        findRowSeries(kqkd, ['thu nhập lãi thuần'], ['thu nhập lãi thuần'])
      )
    }
    if (sector === 'securities') {
      return findRowSeries(
        kqkd,
        ['doanh thu hoạt động', 'cộng doanh thu hoạt động', 'doanh thu thuần về hoạt động kinh doanh'],
        ['doanh thu hoạt động']
      )
    }
    if (sector === 'insurance') {
      return findRowSeries(
        kqkd,
        ['doanh thu thuần từ hoạt động kinh doanh bảo hiểm', 'doanh thu phí bảo hiểm thuần'],
        ['doanh thu thuần từ hoạt động kinh doanh bảo hiểm', 'doanh thu phí bảo hiểm thuần']
      )
    }
    return findRowSeries(
      kqkd,
      [
        'doanh thu thuần về bán hàng và cung cấp dịch vụ',
        'doanh thu thuần',
        'doanh thu bán hàng và cung cấp dịch vụ',
      ],
      ['doanh thu thuần']
    )
  }

  const getGrossProfitSeries = (kqkd: FsRow[]) => {
    if (sector === 'insurance') {
      return findRowSeries(
        kqkd,
        ['lợi nhuận gộp hoạt động kinh doanh bảo hiểm', 'lợi nhuận thuần hoạt động kinh doanh bảo hiểm'],
        ['lợi nhuận gộp hoạt động kinh doanh bảo hiểm']
      )
    }
    if (sector === 'securities') {
      return findRowSeries(kqkd, ['kết quả hoạt động'], ['kết quả hoạt động'])
    }
    return findRowSeries(
      kqkd,
      ['lợi nhuận gộp về bán hàng và cung cấp dịch vụ', 'lợi nhuận gộp', 'lãi gộp'],
      ['lợi nhuận gộp']
    )
  }

  const getOperatingProfitSeries = (kqkd: FsRow[]) => {
    if (sector === 'bank') {
      return findRowSeries(
        kqkd,
        ['lợi nhuận thuần từ hoạt động kinh doanh trước chi phí dự phòng rủi ro tín dụng'],
        ['trước chi phí dự phòng']
      )
    }
    return findRowSeries(
      kqkd,
      ['lợi nhuận thuần từ hoạt động kinh doanh', 'lãi/(lỗ) từ hoạt động kinh doanh', 'kết quả hoạt động'],
      ['lợi nhuận thuần từ hoạt động kinh doanh']
    )
  }

  const getPbtSeries = (kqkd: FsRow[]) =>
    findRowSeries(
      kqkd,
      ['tổng lợi nhuận kế toán trước thuế', 'lợi nhuận kế toán trước thuế', 'tổng lợi nhuận trước thuế', 'lợi nhuận trước thuế'],
      ['lợi nhuận kế toán trước thuế', 'lợi nhuận trước thuế']
    )

  const getPatParentSeries = (kqkd: FsRow[]) =>
    findRowSeries(
      kqkd,
      [
        'lợi nhuận sau thuế của cổ đông công ty mẹ',
        'lợi nhuận của cổ đông của công ty mẹ',
        'lợi nhuận sau thuế của công ty mẹ',
        'cổ đông của công ty mẹ',
      ],
      ['cổ đông công ty mẹ', 'cổ đông của công ty mẹ']
    ) ||
    findRowSeries(
      kqkd,
      ['lợi nhuận sau thuế thu nhập doanh nghiệp', 'lãi/(lỗ) thuần sau thuế', 'lợi nhuận sau thuế'],
      ['lợi nhuận sau thuế thu nhập', 'thuần sau thuế']
    )

  const getPatTotalSeries = (kqkd: FsRow[]) =>
    findRowSeries(
      kqkd,
      ['lợi nhuận sau thuế thu nhập doanh nghiệp', 'lãi/(lỗ) thuần sau thuế', 'lợi nhuận sau thuế'],
      ['lợi nhuận sau thuế thu nhập', 'thuần sau thuế']
    )

  const getInterestExpenseSeries = (kqkd: FsRow[]) =>
    findRowSeries(
      kqkd,
      ['trong đó: chi phí lãi vay', 'chi phí lãi vay', 'trong đó chi phí lãi vay'],
      ['chi phí lãi vay']
    )

  const getCogsSeries = (kqkd: FsRow[]) =>
    findRowSeries(kqkd, ['giá vốn hàng bán'], ['giá vốn hàng bán'])

  const getDepreciationSeries = (lctt: FsRow[]) =>
    findRowSeries(
      lctt,
      ['khấu hao tscđ và bđsđt', 'khấu hao tài sản cố định', 'khấu hao tscđ'],
      ['khấu hao tscđ', 'khấu hao tài sản cố định']
    )

  const revQ = getRevenueSeries(kqkdQ)
  const revY = getRevenueSeries(kqkdY)
  const gpQ = getGrossProfitSeries(kqkdQ)
  const gpY = getGrossProfitSeries(kqkdY)
  const opQ = getOperatingProfitSeries(kqkdQ)
  const opY = getOperatingProfitSeries(kqkdY)
  const pbtQ = getPbtSeries(kqkdQ)
  const pbtY = getPbtSeries(kqkdY)
  const patParentQ = getPatParentSeries(kqkdQ)
  const patParentY = getPatParentSeries(kqkdY)
  const patTotalQ = getPatTotalSeries(kqkdQ)
  const patTotalY = getPatTotalSeries(kqkdY)
  const intExpQ = getInterestExpenseSeries(kqkdQ)
  const intExpY = getInterestExpenseSeries(kqkdY)
  const cogsQ = getCogsSeries(kqkdQ)
  const cogsY = getCogsSeries(kqkdY)
  const depQ = getDepreciationSeries(lcttQ)
  const depY = getDepreciationSeries(lcttY)

  const valRevTtm = sumTtmBil(revQ, datesQ, revY, useAnnualPrimary)
  const valGpTtm = sumTtmBil(gpQ, datesQ, gpY, useAnnualPrimary)
  const valOpTtm = sumTtmBil(opQ, datesQ, opY, useAnnualPrimary)
  const valPbtTtm = sumTtmBil(pbtQ, datesQ, pbtY, useAnnualPrimary)
  const valPatParentTtm = sumTtmBil(patParentQ, datesQ, patParentY, useAnnualPrimary)
  const valPatTotalTtm = sumTtmBil(patTotalQ, datesQ, patTotalY, useAnnualPrimary) ?? valPatParentTtm
  const valIntExpRaw = sumTtmBil(intExpQ, datesQ, intExpY, useAnnualPrimary)
  const valIntExpAbs = valIntExpRaw != null ? Math.abs(valIntExpRaw) : null
  const valDepRaw = sumTtmBil(depQ, datesQ, depY, useAnnualPrimary)
  const valDepAbs = valDepRaw != null ? Math.abs(valDepRaw) : null
  const valCogsRaw = sumTtmBil(cogsQ, datesQ, cogsY, useAnnualPrimary)
  const valCogsAbs =
    valCogsRaw != null
      ? Math.abs(valCogsRaw)
      : valRevTtm != null && valGpTtm != null && valRevTtm > valGpTtm
      ? valRevTtm - valGpTtm
      : null

  // Chuẩn VAS: EBIT = LNTT + |Chi phí lãi vay| (hoặc LN thuần từ HĐKD + |Chi phí lãi vay|)
  const valEbitTtm =
    sector === 'normal'
      ? valPbtTtm != null && valIntExpAbs != null
        ? valPbtTtm + valIntExpAbs
        : valOpTtm != null && valIntExpAbs != null
        ? valOpTtm + valIntExpAbs
        : valOpTtm
      : valPbtTtm
  const valEbitdaTtm =
    sector === 'normal' && valEbitTtm != null && valDepAbs != null ? valEbitTtm + valDepAbs : null

  // Chỉ tiêu KQKD đặc thù Bank / Securities / Insurance
  const bankNiiTtm =
    sector === 'bank'
      ? sumTtmBil(
          findRowSeries(kqkdQ, ['thu nhập lãi thuần'], ['thu nhập lãi thuần']),
          datesQ,
          findRowSeries(kqkdY, ['thu nhập lãi thuần'], ['thu nhập lãi thuần']),
          useAnnualPrimary
        )
      : null
  const bankFeeTtm =
    sector === 'bank'
      ? sumTtmBil(
          findRowSeries(kqkdQ, ['lãi/(lỗ) thuần từ hoạt động dịch vụ'], ['từ hoạt động dịch vụ']),
          datesQ,
          findRowSeries(kqkdY, ['lãi/(lỗ) thuần từ hoạt động dịch vụ'], ['từ hoạt động dịch vụ']),
          useAnnualPrimary
        )
      : null
  const bankOpexTtm =
    sector === 'bank'
      ? sumTtmBil(
          findRowSeries(kqkdQ, ['chi phí hoạt động'], ['chi phí hoạt động']),
          datesQ,
          findRowSeries(kqkdY, ['chi phí hoạt động'], ['chi phí hoạt động']),
          useAnnualPrimary
        )
      : null
  const secBrokerageTtm =
    sector === 'securities'
      ? sumTtmBil(
          findRowSeries(kqkdQ, ['doanh thu nghiệp vụ môi giới chứng khoán'], ['môi giới chứng khoán']),
          datesQ,
          findRowSeries(kqkdY, ['doanh thu nghiệp vụ môi giới chứng khoán'], ['môi giới chứng khoán']),
          useAnnualPrimary
        )
      : null
  const secMarginRevTtm =
    sector === 'securities'
      ? sumTtmBil(
          findRowSeries(kqkdQ, ['lãi từ các khoản cho vay và phải thu'], ['cho vay và phải thu']),
          datesQ,
          findRowSeries(kqkdY, ['lãi từ các khoản cho vay và phải thu'], ['cho vay và phải thu']),
          useAnnualPrimary
        )
      : null

  // ── 4. LƯU CHUYỂN TIỀN TỆ (chỉ đọc từ bảng LCTT) ───────────────
  const getOcfSeries = (lctt: FsRow[]) =>
    findRowSeries(
      lctt,
      [
        'lưu chuyển tiền thuần từ hoạt động kinh doanh',
        'lưu chuyển tiền tệ ròng từ các hoạt động sản xuất kinh doanh',
        'lưu chuyển tiền thuần từ các hoạt động sản xuất kinh doanh',
      ],
      ['thuần từ hoạt động kinh doanh', 'ròng từ các hoạt động sản xuất kinh doanh']
    )
  const getIcfSeries = (lctt: FsRow[]) =>
    findRowSeries(
      lctt,
      ['lưu chuyển tiền thuần từ hoạt động đầu tư', 'lưu chuyển tiền tệ ròng từ hoạt động đầu tư'],
      ['thuần từ hoạt động đầu tư', 'ròng từ hoạt động đầu tư']
    )
  const getFcfSeries = (lctt: FsRow[]) =>
    findRowSeries(
      lctt,
      ['lưu chuyển tiền thuần từ hoạt động tài chính', 'lưu chuyển tiền tệ từ hoạt động tài chính'],
      ['thuần từ hoạt động tài chính', 'từ hoạt động tài chính']
    )
  const getNetCfSeries = (lctt: FsRow[]) =>
    findRowSeries(
      lctt,
      ['lưu chuyển tiền thuần trong kỳ', 'lưu chuyển tiền thuần trong năm'],
      ['lưu chuyển tiền thuần trong']
    )
  const getEndCashSeries = (lctt: FsRow[]) =>
    findRowSeries(
      lctt,
      ['tiền và tương đương tiền cuối kỳ', 'tiền và các khoản tương đương tiền cuối kỳ'],
      ['tiền cuối kỳ', 'tương đương tiền cuối kỳ']
    )

  const valOcfTtm = sumTtmBil(getOcfSeries(lcttQ), datesQ, getOcfSeries(lcttY), useAnnualPrimary)
  const valIcfTtm = sumTtmBil(getIcfSeries(lcttQ), datesQ, getIcfSeries(lcttY), useAnnualPrimary)
  const valFcfTtm = sumTtmBil(getFcfSeries(lcttQ), datesQ, getFcfSeries(lcttY), useAnnualPrimary)
  const valNetCashFlowTtm =
    sumTtmBil(getNetCfSeries(lcttQ), datesQ, getNetCfSeries(lcttY), useAnnualPrimary) ??
    (valOcfTtm != null || valIcfTtm != null || valFcfTtm != null
      ? (valOcfTtm ?? 0) + (valIcfTtm ?? 0) + (valFcfTtm ?? 0)
      : null)
  const valEndingCash = getLatestBil(getEndCashSeries(lcttP), 1) ?? valTien

  // ── 5 & 6. TĂNG TRƯỞNG NĂM (YoY) & TĂNG TRƯỞNG QUÝ (YoY theo đúng ngày) ──
  const buildGrowthItems = (
    cdkt: FsRow[],
    kqkd: FsRow[],
    lctt: FsRow[],
    dates: string[],
    mode: 'quarter' | 'annual'
  ): RatioItem[] => {
    const tag = mode === 'annual' ? '(Y)' : '(Q)'
    const gRev = calcDateMatchedYoY(getRevenueSeries(kqkd), dates, mode)
    const gGp = calcDateMatchedYoY(getGrossProfitSeries(kqkd), dates, mode)
    const gOp = calcDateMatchedYoY(getOperatingProfitSeries(kqkd), dates, mode)
    const gPbt = calcDateMatchedYoY(getPbtSeries(kqkd), dates, mode)
    const gPat = calcDateMatchedYoY(getPatParentSeries(kqkd), dates, mode)
    const gTs = calcDateMatchedYoY(
      findRowSeries(cdkt, ['tổng cộng tài sản', 'tổng tài sản'], ['tổng cộng tài sản']),
      dates,
      mode
    )
    const gVcsh = calcDateMatchedYoY(
      findRowSeries(cdkt, ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu', 'vốn và các quỹ'], ['vốn chủ sở hữu'], {
        exclude: ['quỹ khác', 'thuộc vốn chủ', 'chênh lệch'],
      }),
      dates,
      mode
    )
    const gTotalLiab = calcDateMatchedYoY(
      findRowSeries(cdkt, ['tổng nợ phải trả', 'nợ phải trả'], ['nợ phải trả'], {
        exclude: ['phải trả người bán', 'phải trả khác'],
      }),
      dates,
      mode
    )

    // Tính EBITDA YoY thật cho DN phi tài chính (từ LNTT + lãi vay + khấu hao)
    let gEbitda: number | null = null
    if (sector === 'normal') {
      const pbtS = getPbtSeries(kqkd)
      const intS = getInterestExpenseSeries(kqkd)
      const depS = getDepreciationSeries(lctt)
      if (pbtS && depS) {
        const idx = getLatestNonNullIndex(pbtS, 0)
        const prevIdx = idx >= 0 ? findPrevYearIndex(dates, idx, mode) : -1
        if (idx >= 0 && prevIdx >= 0 && pbtS[idx] != null && pbtS[prevIdx] != null && depS[idx] != null && depS[prevIdx] != null) {
          const curEbitda = pbtS[idx]! + Math.abs(intS?.[idx] ?? 0) + Math.abs(depS[idx]!)
          const prevEbitda = pbtS[prevIdx]! + Math.abs(intS?.[prevIdx] ?? 0) + Math.abs(depS[prevIdx]!)
          gEbitda = calcGrowthPct(curEbitda, prevEbitda)
        }
      }
    }

    const revLabel =
      sector === 'bank'
        ? `Tổng TN hoạt động (YoY) ${tag}`
        : sector === 'securities'
        ? `Doanh thu hoạt động (YoY) ${tag}`
        : sector === 'insurance'
        ? `Doanh thu thuần BH (YoY) ${tag}`
        : `Doanh thu thuần (YoY) ${tag}`

    if (sector === 'bank') {
      const gLoans = calcDateMatchedYoY(
        findRowSeries(cdkt, ['cho vay khách hàng'], ['cho vay khách hàng'], { preferMaxLatest: true }),
        dates,
        mode
      )
      const gDep = calcDateMatchedYoY(
        findRowSeries(cdkt, ['tiền gửi của khách hàng'], ['tiền gửi của khách hàng']),
        dates,
        mode
      )
      const gNii = calcDateMatchedYoY(
        findRowSeries(kqkd, ['thu nhập lãi thuần'], ['thu nhập lãi thuần']),
        dates,
        mode
      )
      return [
        makePctItem(`Thu nhập lãi thuần (YoY) ${tag}`, gNii),
        makePctItem(revLabel, gRev),
        makePctItem(`LN trước dự phòng (YoY) ${tag}`, gOp),
        makePctItem(`Lợi nhuận trước thuế (YoY) ${tag}`, gPbt),
        makePctItem(`LNST CĐCT Mẹ (YoY) ${tag}`, gPat),
        makePctItem(`Tổng tài sản (YoY) ${tag}`, gTs),
        makePctItem(`Cho vay khách hàng (YoY) ${tag}`, gLoans),
        makePctItem(`Tiền gửi khách hàng (YoY) ${tag}`, gDep),
        makePctItem(`Vốn chủ sở hữu (YoY) ${tag}`, gVcsh),
      ]
    }

    const gTsNh = calcDateMatchedYoY(
      findRowSeries(cdkt, ['tài sản ngắn hạn'], ['tài sản ngắn hạn'], { exclude: ['tài sản ngắn hạn khác'] }),
      dates,
      mode
    )
    const gTsDh = calcDateMatchedYoY(
      findRowSeries(cdkt, ['tài sản dài hạn'], ['tài sản dài hạn'], { exclude: ['tài sản dài hạn khác'] }),
      dates,
      mode
    )
    const gNoNh = calcDateMatchedYoY(
      findRowSeries(cdkt, ['nợ ngắn hạn'], ['nợ ngắn hạn'], { exclude: ['vay và nợ', 'phải trả'] }),
      dates,
      mode
    )
    const gNoDh = calcDateMatchedYoY(
      findRowSeries(cdkt, ['nợ dài hạn'], ['nợ dài hạn'], { exclude: ['vay và nợ', 'phải trả'] }),
      dates,
      mode
    )

    return [
      makePctItem(revLabel, gRev),
      ...(sector === 'normal' || sector === 'insurance'
        ? [makePctItem(`Lợi nhuận gộp (YoY) ${tag}`, gGp)]
        : []),
      makePctItem(`LN thuần HĐKD (YoY) ${tag}`, gOp),
      ...(sector === 'normal' ? [makePctItem(`EBITDA (YoY) ${tag}`, gEbitda)] : []),
      makePctItem(`Lợi nhuận trước thuế (YoY) ${tag}`, gPbt),
      makePctItem(`LNST CĐCT Mẹ (YoY) ${tag}`, gPat),
      makePctItem(`Tổng tài sản (YoY) ${tag}`, gTs),
      makePctItem(`Tài sản ngắn hạn (YoY) ${tag}`, gTsNh),
      makePctItem(`Tài sản dài hạn (YoY) ${tag}`, gTsDh),
      makeNeutralPctItem(`Tổng nợ phải trả (YoY) ${tag}`, gTotalLiab),
      makeNeutralPctItem(`Nợ ngắn hạn (YoY) ${tag}`, gNoNh),
      makeNeutralPctItem(`Nợ dài hạn (YoY) ${tag}`, gNoDh),
      makePctItem(`Vốn chủ sở hữu (YoY) ${tag}`, gVcsh),
    ]
  }

  // ── 7. HOÀN THÀNH KẾ HOẠCH (Đối chiếu đúng lũy kế cùng năm KH — KHÔNG chia TTM cho KH năm) ──
  let planYearLabel = ''
  let planRev: number | null = null
  let planPbt: number | null = null
  let planPat: number | null = null
  let pctRev: number | null = null
  let pctPbt: number | null = null
  let pctPat: number | null = null
  let planProgressTag = ''

  if (businessPlan && Array.isArray(businessPlan.data) && businessPlan.data.length > 0) {
    const sortedPlans = [...businessPlan.data].sort((a, b) => (b.year || 0) - (a.year || 0))
    const latestPlan = sortedPlans[0]
    const planYr = latestPlan.year
    planYearLabel = planYr ? ` (${planYr})` : ''

    planRev = latestPlan.isa3 != null && latestPlan.isa3 > 0 ? latestPlan.isa3 : null
    planPbt = latestPlan.isa16 != null && latestPlan.isa16 !== 0 ? latestPlan.isa16 : null
    planPat = latestPlan.isa22 != null && latestPlan.isa22 !== 0 ? latestPlan.isa22 : null

    // Tính lũy kế đúng năm planYr trực tiếp từ BCTC quý (chính xác nhất) hoặc fallback quarter 0 / quarter 5
    const sumYearFromQuarters = (arr: NullableSeries | null): { sum: number; qCount: number } | null => {
      if (!arr || !datesQ.length || !planYr) return null
      let s = 0
      let cnt = 0
      for (let i = 0; i < datesQ.length; i++) {
        if (datesQ[i]?.startsWith(`${planYr}-`) && arr[i] != null) {
          s += arr[i]!
          cnt++
        }
      }
      return cnt > 0 ? { sum: s / 1e9, qCount: cnt } : null
    }

    const q0 = latestPlan.quarter?.find((q) => q.quarter === 0)
    const q5 = latestPlan.quarter?.find((q) => q.quarter === 5)

    const ytdRevFs = sumYearFromQuarters(revQ)
    const ytdPbtFs = sumYearFromQuarters(pbtQ)
    const ytdPatFs = sumYearFromQuarters(patTotalQ)
    const maxFsQuarters = Math.max(ytdRevFs?.qCount ?? 0, ytdPbtFs?.qCount ?? 0, ytdPatFs?.qCount ?? 0)

    const actualRev =
      ytdRevFs?.sum ??
      (q0?.isa3_report && q0.isa3_report > 0 ? q0.isa3_report : q5?.isa3_report && q5.isa3_report > 0 ? q5.isa3_report : null)
    const actualPbt =
      ytdPbtFs?.sum ??
      (q0?.isa16_report ? q0.isa16_report : q5?.isa16_report ? q5.isa16_report : null)
    const actualPat =
      ytdPatFs?.sum ??
      (q0?.isa22_report ? q0.isa22_report : q5?.isa22_report ? q5.isa22_report : null)

    if (maxFsQuarters > 0) {
      planProgressTag = maxFsQuarters >= 4 ? `Cả năm ${planYr}` : `Lũy kế ${maxFsQuarters * 3}T/${planYr}`
    } else if (q0) {
      planProgressTag = `Cả năm ${planYr}`
    } else if (q5) {
      planProgressTag = `Lũy kế ${planYr}`
    }

    // Chỉ tính % hoàn thành khi kế hoạch > 0 (tránh ngược dấu trên KH lỗ hoặc = 0)
    if (planRev != null && planRev > 0 && actualRev != null) {
      pctRev = (actualRev / planRev) * 100
    }
    if (planPbt != null && planPbt > 0 && actualPbt != null) {
      pctPbt = (actualPbt / planPbt) * 100
    }
    if (planPat != null && planPat > 0 && actualPat != null) {
      pctPat = (actualPat / planPat) * 100
    }
  }

  // ── 8. ĐỊNH GIÁ (VALUATION — dùng đúng nợ vay TC & chặn EPS/BVPS âm) ──
  const marketCapBillion =
    (evaluationData?.metrics?.marketCap && evaluationData.metrics.marketCap > 0
      ? evaluationData.metrics.marketCap
      : null) ??
    (stockDetail?.market?.market_cap_ty && stockDetail.market.market_cap_ty > 0
      ? stockDetail.market.market_cap_ty
      : null) ??
    (manifestStock?.cap && manifestStock.cap > 0 ? manifestStock.cap : null) ??
    0

  const sharesCount =
    (evaluationData?.metrics?.sharesOut && evaluationData.metrics.sharesOut > 0
      ? evaluationData.metrics.sharesOut
      : null) ??
    (stockDetail?.market?.shares_m && stockDetail.market.shares_m > 0
      ? stockDetail.market.shares_m * 1e6
      : null) ??
    (marketCapBillion > 0 && currentPrice && currentPrice > 0
      ? Math.round((marketCapBillion * 1e9) / currentPrice)
      : null)

  // EV = Vốn hóa + Nợ vay tài chính + Lợi ích CĐKKS - Tiền & TĐ tiền (chỉ áp dụng cho phi tài chính)
  const evBillion =
    sector === 'normal' && marketCapBillion > 0
      ? Math.max(0, marketCapBillion + valFinDebt + Math.max(0, valNci) - valCashAndStInv)
      : null

  const epsVal =
    evaluationData?.metrics?.eps ??
    (sharesCount && sharesCount > 0 && valPatParentTtm != null
      ? (valPatParentTtm * 1e9) / sharesCount
      : null) ??
    stockDetail?.valuation?.eps ??
    null

  const bvpsVal =
    evaluationData?.metrics?.bvps ??
    (sharesCount && sharesCount > 0 && valParentVcsh != null
      ? (valParentVcsh * 1e9) / sharesCount
      : null) ??
    stockDetail?.valuation?.bvps ??
    null

  // Chặn tuyệt đối P/E dương cũ khi EPS <= 0 và P/B dương cũ khi BVPS <= 0
  const peVal =
    epsVal != null && epsVal <= 0
      ? null
      : currentPrice && epsVal && epsVal > 0
      ? currentPrice / epsVal
      : evaluationData?.metrics?.pe ?? null

  const pbVal =
    bvpsVal != null && bvpsVal <= 0
      ? null
      : currentPrice && bvpsVal && bvpsVal > 0
      ? currentPrice / bvpsVal
      : evaluationData?.metrics?.pb ?? null

  const psVal =
    valRevTtm != null && valRevTtm > 0 && marketCapBillion > 0
      ? marketCapBillion / valRevTtm
      : evaluationData?.metrics?.ps ?? null
  const pOcfVal =
    valOcfTtm != null && valOcfTtm > 0 && marketCapBillion > 0
      ? marketCapBillion / valOcfTtm
      : null
  const evOcfVal =
    valOcfTtm != null && valOcfTtm > 0 && evBillion != null && evBillion > 0
      ? evBillion / valOcfTtm
      : null
  const evEbitVal =
    evBillion != null && evBillion > 0 && valEbitTtm != null && valEbitTtm > 0
      ? evBillion / valEbitTtm
      : null
  const evEbitdaVal =
    evBillion != null && evBillion > 0 && valEbitdaTtm != null && valEbitdaTtm > 0
      ? evBillion / valEbitdaTtm
      : evaluationData?.metrics?.evEbitda ?? null

  // Tính PEG (CAGR LNST 3 năm từ BCTC năm nếu đủ dữ liệu dương)
  let pegVal: number | null = null
  if (peVal != null && peVal > 0 && patParentY && patParentY.length >= 4) {
    const latestPat = patParentY[patParentY.length - 1]
    const prev3Pat = patParentY[patParentY.length - 4]
    if (latestPat != null && prev3Pat != null && latestPat > 0 && prev3Pat > 0) {
      const cagr3yPct = (Math.pow(latestPat / prev3Pat, 1 / 3) - 1) * 100
      if (cagr3yPct >= 3) {
        pegVal = peVal / cagr3yPct
      }
    }
  }

  // ── 9. SỨC KHỎE TÀI CHÍNH (Phân theo ngành, không tô xanh cho nợ cao) ──
  const deRatioX =
    valVcsh != null && valVcsh > 0 && valTotalLiab != null ? valTotalLiab / valVcsh : null
  const finDebtToEquityX =
    valVcsh != null && valVcsh > 0 ? valFinDebt / valVcsh : null
  const equityRatioPct =
    valTs != null && valTs > 0 && valVcsh != null ? (valVcsh / valTs) * 100 : null
  const debtToAssetsPct =
    valTs != null && valTs > 0 && valTotalLiab != null ? (valTotalLiab / valTs) * 100 : null
  const leverageX =
    valVcsh != null && valVcsh > 0 && valTs != null ? valTs / valVcsh : null
  const currentRatioX =
    valTsNh != null && valNoNh != null && valNoNh > 0 ? valTsNh / valNoNh : null
  const quickRatioX =
    valTsNh != null && valNoNh != null && valNoNh > 0
      ? (valTsNh - (valTk ?? 0)) / valNoNh
      : null
  const interestCoverageX =
    valEbitTtm != null && valIntExpAbs != null && valIntExpAbs > 0.01
      ? valEbitTtm / valIntExpAbs
      : null

  // ── 10. HIỆU QUẢ HOẠT ĐỘNG (Dùng số dư bình quân & EBIT/NOPAT chuẩn) ──
  const grossMargin =
    valRevTtm != null && valRevTtm > 0 && valGpTtm != null ? (valGpTtm / valRevTtm) * 100 : null
  const ebitMargin =
    valRevTtm != null && valRevTtm > 0 && valEbitTtm != null ? (valEbitTtm / valRevTtm) * 100 : null
  const ebitdaMargin =
    valRevTtm != null && valRevTtm > 0 && valEbitdaTtm != null
      ? (valEbitdaTtm / valRevTtm) * 100
      : null
  const pbtMargin =
    valRevTtm != null && valRevTtm > 0 && valPbtTtm != null ? (valPbtTtm / valRevTtm) * 100 : null
  const netMargin =
    valRevTtm != null && valRevTtm > 0 && valPatParentTtm != null
      ? (valPatParentTtm / valRevTtm) * 100
      : null
  const ocfToNetProfit =
    valPatTotalTtm != null && valPatTotalTtm > 0 && valOcfTtm != null
      ? (valOcfTtm / valPatTotalTtm) * 100
      : null
  const assetTurnover =
    avgTs != null && avgTs > 0 && valRevTtm != null ? valRevTtm / avgTs : null

  const dso =
    valRevTtm != null && valRevTtm > 0 && avgPt != null && avgPt >= 0
      ? (avgPt / valRevTtm) * 365
      : null
  const dio =
    valCogsAbs != null && valCogsAbs > 0 && avgTk != null && avgTk >= 0
      ? (avgTk / valCogsAbs) * 365
      : null
  const dpo =
    valCogsAbs != null && valCogsAbs > 0 && avgPtNban != null && avgPtNban >= 0
      ? (avgPtNban / valCogsAbs) * 365
      : null
  const ccc = dso != null && dio != null && dpo != null ? dso + dio - dpo : null

  const roa =
    avgTs != null && avgTs > 0 && valPatTotalTtm != null ? (valPatTotalTtm / avgTs) * 100 : null
  const roe =
    avgParentVcsh != null && avgParentVcsh > 0 && valPatParentTtm != null
      ? (valPatParentTtm / avgParentVcsh) * 100
      : avgVcsh != null && avgVcsh > 0 && valPatTotalTtm != null
      ? (valPatTotalTtm / avgVcsh) * 100
      : null

  // ROIC = NOPAT / Invested Capital (VCSH bình quân + Nợ vay TC bình quân - Tiền bình quân)
  let roic: number | null = null
  if (sector === 'normal' && valEbitTtm != null && avgVcsh != null) {
    const investedCap = avgVcsh + avgFinDebt - avgCash
    if (investedCap > 0) {
      const impliedTax =
        valPbtTtm != null && valPbtTtm > 0 && valPatTotalTtm != null
          ? Math.max(0, Math.min(0.35, 1 - valPatTotalTtm / valPbtTtm))
          : 0.2
      const nopat = valEbitTtm * (1 - impliedTax)
      roic = (nopat / investedCap) * 100
    }
  }

  // ── XÂY DỰNG CÁC THẺ THEO ĐÚNG NGÀNH ───────────────────────────
  const valBankLoans = getLatestBil(bankLoansP)
  const valBankLlr = getLatestBil(bankLlrP)
  const valBankDeposits = getLatestBil(bankDepositsP)
  const valBankInvSec = getLatestBil(bankInvSecP)
  const valBankTctd = getLatestBil(bankTctdP)

  const valSecFvtpl = getLatestBil(secFvtplP)
  const valSecAfs = getLatestBil(secAfsP)
  const valSecMargin = getLatestBil(secMarginP)

  const valInsReserve = getLatestBil(insReserveP)

  const balanceSheetItems: RatioItem[] =
    sector === 'bank'
      ? [
          makeNumItem(`Tiền & gửi NHNN (${bsPeriodTag}) - Tỷ VNĐ`, valTien),
          makeNumItem(`Gửi & cho vay TCTD (${bsPeriodTag}) - Tỷ VNĐ`, valBankTctd),
          makeNumItem(`Cho vay khách hàng (${bsPeriodTag}) - Tỷ VNĐ`, valBankLoans),
          makeNumItem(`Chứng khoán đầu tư (${bsPeriodTag}) - Tỷ VNĐ`, valBankInvSec),
          makeNumItem(`Tổng tài sản (${bsPeriodTag}) - Tỷ VNĐ`, valTs),
          makeNumItem(`Tiền gửi khách hàng (${bsPeriodTag}) - Tỷ VNĐ`, valBankDeposits),
          makeNumItem(`Tổng nợ phải trả (${bsPeriodTag}) - Tỷ VNĐ`, valTotalLiab),
          makeNumItem(`Vốn chủ sở hữu (${bsPeriodTag}) - Tỷ VNĐ`, valVcsh),
          makeNumItem(`Vốn điều lệ (${bsPeriodTag}) - Tỷ VNĐ`, valVonGop),
        ]
      : sector === 'securities'
      ? [
          makeNumItem(`Tiền & tương đương (${bsPeriodTag}) - Tỷ VNĐ`, valTien),
          makeNumItem(`Tài sản FVTPL (${bsPeriodTag}) - Tỷ VNĐ`, valSecFvtpl),
          makeNumItem(`Tài sản AFS (${bsPeriodTag}) - Tỷ VNĐ`, valSecAfs),
          makeNumItem(`Cho vay margin (${bsPeriodTag}) - Tỷ VNĐ`, valSecMargin),
          makeNumItem(`Tổng tài sản (${bsPeriodTag}) - Tỷ VNĐ`, valTs),
          makeNumItem(`Vay & nợ tài chính (${bsPeriodTag}) - Tỷ VNĐ`, valFinDebt),
          makeNumItem(`Tổng nợ phải trả (${bsPeriodTag}) - Tỷ VNĐ`, valTotalLiab),
          makeNumItem(`Vốn chủ sở hữu (${bsPeriodTag}) - Tỷ VNĐ`, valVcsh),
          makeNumItem(`Vốn góp (${bsPeriodTag}) - Tỷ VNĐ`, valVonGop),
        ]
      : sector === 'insurance'
      ? [
          makeNumItem(`Tiền & ĐT ngắn hạn (${bsPeriodTag}) - Tỷ VNĐ`, valCashAndStInv),
          makeNumItem(`Đầu tư TC dài hạn (${bsPeriodTag}) - Tỷ VNĐ`, valDttcDh),
          makeNumItem(`Phải thu ngắn hạn (${bsPeriodTag}) - Tỷ VNĐ`, valPt),
          makeNumItem(`Tổng tài sản (${bsPeriodTag}) - Tỷ VNĐ`, valTs),
          makeNumItem(`Dự phòng nghiệp vụ BH (${bsPeriodTag}) - Tỷ VNĐ`, valInsReserve),
          makeNumItem(`Tổng nợ phải trả (${bsPeriodTag}) - Tỷ VNĐ`, valTotalLiab),
          makeNumItem(`Vốn chủ sở hữu (${bsPeriodTag}) - Tỷ VNĐ`, valVcsh),
          makeNumItem(`Vốn góp (${bsPeriodTag}) - Tỷ VNĐ`, valVonGop),
        ]
      : (() => {
          const valTsKhac =
            valTs != null
              ? Math.max(
                  0,
                  valTs - ((valTien ?? 0) + (valDttc ?? 0) + (valPt ?? 0) + (valTk ?? 0) + (valTscd ?? 0))
                )
              : null
          return [
            makeNumItem(`Tiền & tương đương (${bsPeriodTag}) - Tỷ VNĐ`, valTien),
            makeNumItem(`Đầu tư tài chính (${bsPeriodTag}) - Tỷ VNĐ`, valDttc),
            makeNumItem(`Phải thu ngắn hạn (${bsPeriodTag}) - Tỷ VNĐ`, valPt),
            makeNumItem(`Hàng tồn kho (${bsPeriodTag}) - Tỷ VNĐ`, valTk),
            makeNumItem(`Tài sản cố định (${bsPeriodTag}) - Tỷ VNĐ`, valTscd),
            makeNumItem(`Tài sản khác (${bsPeriodTag}) - Tỷ VNĐ`, valTsKhac),
            makeNumItem(`Tổng tài sản (${bsPeriodTag}) - Tỷ VNĐ`, valTs),
            makeNumItem(`Nợ ngắn hạn (${bsPeriodTag}) - Tỷ VNĐ`, valNoNh),
            makeNumItem(`Nợ dài hạn (${bsPeriodTag}) - Tỷ VNĐ`, valNoDh),
            makeNumItem(`Vay & nợ tài chính (${bsPeriodTag}) - Tỷ VNĐ`, valFinDebt),
            makeNumItem(`Vốn chủ sở hữu (${bsPeriodTag}) - Tỷ VNĐ`, valVcsh),
            makeNumItem(`Vốn góp (${bsPeriodTag}) - Tỷ VNĐ`, valVonGop),
            makeNumItem(`Vốn khác & LN giữ lại (${bsPeriodTag}) - Tỷ VNĐ`, valVonKhac),
          ]
        })()

  const incomeStatementItems: RatioItem[] =
    sector === 'bank'
      ? [
          makeNumItem(`Thu nhập lãi thuần (${flowTag}) - Tỷ VNĐ`, bankNiiTtm),
          makeNumItem(`Lãi thuần hoạt động dịch vụ (${flowTag}) - Tỷ VNĐ`, bankFeeTtm),
          makeNumItem(`Tổng thu nhập hoạt động (${flowTag}) - Tỷ VNĐ`, valRevTtm),
          makeNumItem(`LN trước dự phòng rủi ro (${flowTag}) - Tỷ VNĐ`, valOpTtm),
          makeNumItem(`Lợi nhuận trước thuế (${flowTag}) - Tỷ VNĐ`, valPbtTtm),
          makeNumItem(`LNST cổ đông công ty mẹ (${flowTag}) - Tỷ VNĐ`, valPatParentTtm),
        ]
      : sector === 'securities'
      ? [
          makeNumItem(`Doanh thu hoạt động (${flowTag}) - Tỷ VNĐ`, valRevTtm),
          makeNumItem(`Doanh thu môi giới (${flowTag}) - Tỷ VNĐ`, secBrokerageTtm),
          makeNumItem(`Lãi cho vay & phải thu (${flowTag}) - Tỷ VNĐ`, secMarginRevTtm),
          makeNumItem(`Kết quả hoạt động (${flowTag}) - Tỷ VNĐ`, valGpTtm),
          makeNumItem(`Lợi nhuận trước thuế (${flowTag}) - Tỷ VNĐ`, valPbtTtm),
          makeNumItem(`LNST cổ đông công ty mẹ (${flowTag}) - Tỷ VNĐ`, valPatParentTtm),
        ]
      : sector === 'insurance'
      ? [
          makeNumItem(`Doanh thu thuần BH (${flowTag}) - Tỷ VNĐ`, valRevTtm),
          makeNumItem(`Lợi nhuận gộp BH (${flowTag}) - Tỷ VNĐ`, valGpTtm),
          makeNumItem(`Lợi nhuận trước thuế (${flowTag}) - Tỷ VNĐ`, valPbtTtm),
          makeNumItem(`LNST cổ đông công ty mẹ (${flowTag}) - Tỷ VNĐ`, valPatParentTtm),
        ]
      : [
          makeNumItem(`Doanh thu thuần (${flowTag}) - Tỷ VNĐ`, valRevTtm),
          makeNumItem(`Lợi nhuận gộp (${flowTag}) - Tỷ VNĐ`, valGpTtm),
          makeNumItem(`LN thuần từ HĐKD (${flowTag}) - Tỷ VNĐ`, valOpTtm),
          makeNumItem(`EBIT ước tính (${flowTag}) - Tỷ VNĐ`, valEbitTtm),
          makeNumItem(`Lợi nhuận trước thuế (${flowTag}) - Tỷ VNĐ`, valPbtTtm),
          makeNumItem(`LNST cổ đông công ty mẹ (${flowTag}) - Tỷ VNĐ`, valPatParentTtm),
        ]

  const financialHealthItems: RatioItem[] =
    sector === 'bank'
      ? (() => {
          const ldrPct =
            valBankLoans != null && valBankDeposits != null && valBankDeposits > 0
              ? (valBankLoans / valBankDeposits) * 100
              : null
          const llrPct =
            valBankLoans != null && valBankLoans > 0 && valBankLlr != null
              ? (Math.abs(valBankLlr) / valBankLoans) * 100
              : null
          return [
            makeNeutralPctItem(`Tỷ lệ VCSH / Tổng tài sản (${bsPeriodTag})`, equityRatioPct),
            makeNeutralPctItem(`Dư nợ / Huy động — LDR (${bsPeriodTag})`, ldrPct),
            makeNeutralPctItem(`Dự phòng / Dư nợ — LLR (${bsPeriodTag})`, llrPct, 2),
            makeXItem(`Đòn bẩy Tổng TS / VCSH (${bsPeriodTag})`, leverageX),
          ]
        })()
      : sector === 'securities'
      ? (() => {
          const propBook = (valSecFvtpl ?? 0) + (valSecAfs ?? 0)
          const propPct =
            valVcsh != null && valVcsh > 0 && (valSecFvtpl != null || valSecAfs != null)
              ? (propBook / valVcsh) * 100
              : null
          const marginPct =
            valVcsh != null && valVcsh > 0 && valSecMargin != null
              ? (valSecMargin / valVcsh) * 100
              : null
          return [
            makeXItem(`Nợ phải trả / VCSH (${bsPeriodTag})`, deRatioX),
            makeNeutralPctItem(`Tự doanh (FVTPL+AFS) / VCSH (${bsPeriodTag})`, propPct),
            makeNeutralPctItem(`Dư nợ Margin / VCSH (${bsPeriodTag})`, marginPct),
            makeNeutralPctItem(`Tỷ lệ VCSH / Tổng TS (${bsPeriodTag})`, equityRatioPct),
          ]
        })()
      : [
          makeXItem(`Nợ phải trả / VCSH (${bsPeriodTag})`, deRatioX),
          makeXItem(`Nợ vay TC / VCSH (${bsPeriodTag})`, finDebtToEquityX),
          makeNeutralPctItem(`Tỷ lệ VCSH / Tổng TS (${bsPeriodTag})`, equityRatioPct),
          makeNeutralPctItem(`Tổng nợ / Tổng tài sản (${bsPeriodTag})`, debtToAssetsPct),
          makeXItem(`Thanh toán hiện hành (${bsPeriodTag})`, currentRatioX),
          makeXItem(`Thanh toán nhanh (${bsPeriodTag})`, quickRatioX),
          makeXItem(`Khả năng trả lãi — EBIT/Lãi vay (${flowTag})`, interestCoverageX, 1),
        ]

  const operatingEfficiencyItems: RatioItem[] =
    sector === 'bank'
      ? (() => {
          const cirPct =
            valRevTtm != null && valRevTtm > 0 && bankOpexTtm != null
              ? (Math.abs(bankOpexTtm) / valRevTtm) * 100
              : null
          const nimProxyPct =
            avgTs != null && avgTs > 0 && bankNiiTtm != null ? (bankNiiTtm / avgTs) * 100 : null
          return [
            makeNeutralPctItem(`Tỷ lệ chi phí / Thu nhập — CIR (${flowTag})`, cirPct),
            makePctItem(`Biên lãi thuần / TB Tổng TS (${flowTag})`, nimProxyPct, 2),
            makePctItem(`Biên LNTT / Tổng TN (${flowTag})`, pbtMargin),
            makePctItem(`Biên LNST / Tổng TN (${flowTag})`, netMargin),
            makePctItem(`ROA (${flowTag})`, roa, 2),
            makePctItem(`ROE (${flowTag})`, roe),
          ]
        })()
      : sector === 'securities' || sector === 'insurance'
      ? [
          ...(sector === 'insurance' ? [makePctItem(`Biên lãi gộp BH (${flowTag})`, grossMargin)] : []),
          makePctItem(`Biên lãi trước thuế (${flowTag})`, pbtMargin),
          makePctItem(`Biên lãi sau thuế (${flowTag})`, netMargin),
          makeNumItem(`Vòng quay Tài sản (${flowTag})`, assetTurnover, 2),
          makePctItem(`ROA (${flowTag})`, roa),
          makePctItem(`ROE (${flowTag})`, roe),
        ]
      : [
          makePctItem(`Biên lãi gộp (${flowTag})`, grossMargin),
          makePctItem(`Biên lãi EBIT (${flowTag})`, ebitMargin),
          makePctItem(`Biên lãi EBITDA (${flowTag})`, ebitdaMargin),
          makePctItem(`Biên lãi trước thuế (${flowTag})`, pbtMargin),
          makePctItem(`Biên lãi sau thuế (${flowTag})`, netMargin),
          makeNeutralPctItem(`Dòng tiền HĐKD / LNST (${flowTag})`, ocfToNetProfit),
          makeNumItem(`Vòng quay Tài sản (${flowTag})`, assetTurnover, 2),
          makeNumItem(`Số ngày phải thu — DSO (${flowTag})`, dso),
          makeNumItem(`Số ngày tồn kho — DIO (${flowTag})`, dio),
          makeNumItem(`Số ngày phải trả — DPO (${flowTag})`, dpo),
          makeNumItem(`Vòng quay tiền mặt — CCC (${flowTag})`, ccc),
          makePctItem(`ROA (${flowTag})`, roa),
          makePctItem(`ROE (${flowTag})`, roe),
          makePctItem(`ROIC (${flowTag})`, roic),
        ]

  const makePlanPctItem = (label: string, val: number | null): RatioItem => ({
    label,
    value: fmtPct(val),
    isPositive: val != null && val >= 85,
    isNegative: val != null && val < 0,
    rawValue: val,
  })

  const payload: WiDataFinancialRatiosPayload = {
    symbol: ticker,
    companyName: stockDetail?.company?.name || manifestStock?.n || ticker,
    updatedAtPeriod,
    sector,
    cards: {
      pricePerformance: {
        id: 'price-performance',
        title: 'Diễn biến giá',
        items: [
          makeNumItem('Khối lượng trung bình 15 phiên - CP', avgVol15d, 0),
          makePctItem('Biến động giá hôm nay - %', chg1d),
          makePctItem('Biến động giá 1 tuần - %', chg1w),
          makePctItem('Biến động giá 1 tháng - %', chg1m),
          makePctItem('Biến động giá 3 tháng - %', chg3m),
          makePctItem('Biến động giá 6 tháng - %', chg6m),
          makePctItem('Biến động giá 1 năm - %', chg1y),
          makePctItem('Biến động giá từ đầu năm (YTD) - %', chgYtd),
          makeNumItem('Cao nhất 52 tuần - VNĐ', high52w, 0),
          makeNumItem('Thấp nhất 52 tuần - VNĐ', low52w, 0),
        ],
      },
      balanceSheetTTM: {
        id: 'balance-sheet-ttm',
        title: `Cân đối kế toán (${bsPeriodTag})`,
        items: balanceSheetItems,
      },
      incomeStatementTTM: {
        id: 'income-statement-ttm',
        title: `Báo cáo thu nhập (${flowTag})`,
        items: incomeStatementItems,
      },
      cashFlowTTM: {
        id: 'cash-flow-ttm',
        title: `Báo cáo lưu chuyển tiền (${flowTag})`,
        items: [
          makeCashFlowItem(`Lưu chuyển tiền HĐKD (${flowTag}) - Tỷ VNĐ`, valOcfTtm),
          makeCashFlowItem(`Lưu chuyển tiền HĐĐT (${flowTag}) - Tỷ VNĐ`, valIcfTtm),
          makeCashFlowItem(`Lưu chuyển tiền HĐTC (${flowTag}) - Tỷ VNĐ`, valFcfTtm),
          makeCashFlowItem(`Lưu chuyển tiền thuần (${flowTag}) - Tỷ VNĐ`, valNetCashFlowTtm),
          makeCashFlowItem(`Tiền & TĐ tiền cuối kỳ (${bsPeriodTag}) - Tỷ VNĐ`, valEndingCash),
        ],
      },
      growthYear: {
        id: 'growth-year',
        title: 'Tăng trưởng năm',
        items: hasAnnual
          ? buildGrowthItems(cdktY, kqkdY, lcttY, datesY, 'annual')
          : [makeNumItem('Chưa có dữ liệu BCTC năm', null)],
      },
      growthQuarter: {
        id: 'growth-quarter',
        title: 'Tăng trưởng quý',
        items:
          hasQuarter && !useAnnualPrimary
            ? buildGrowthItems(cdktQ, kqkdQ, lcttQ, datesQ, 'quarter')
            : [makeNumItem('Doanh nghiệp công bố theo năm', null)],
      },
      planExecution: {
        id: 'plan-execution',
        title: `Hoàn thành kế hoạch${planYearLabel}`,
        items: [
          ...(planProgressTag
            ? [{ label: 'Kỳ đối chiếu thực hiện', value: planProgressTag, rawValue: null }]
            : []),
          makeNumItem('Doanh thu kế hoạch - Tỷ VNĐ', planRev, 0),
          makeNumItem('LNTT kế hoạch - Tỷ VNĐ', planPbt, 0),
          makeNumItem('LNST kế hoạch - Tỷ VNĐ', planPat, 0),
          makePlanPctItem('Hoàn thành doanh thu kế hoạch (%)', pctRev),
          makePlanPctItem('Hoàn thành LNTT kế hoạch (%)', pctPbt),
          makePlanPctItem('Hoàn thành LNST kế hoạch (%)', pctPat),
        ],
      },
      valuation: {
        id: 'valuation',
        title: 'Định giá',
        items: [
          makeNumItem('Vốn hóa (D) - Tỷ VNĐ', marketCapBillion > 0 ? marketCapBillion : null),
          ...(sector === 'normal'
            ? [makeNumItem('Giá trị doanh nghiệp EV (D) - Tỷ VNĐ', evBillion)]
            : []),
          makeNumItem('EPS (TTM) - VNĐ', epsVal, 0),
          makeNumItem('Giá trị sổ sách VCSH - Tỷ VNĐ', valParentVcsh ?? valVcsh),
          makeXItem('P/E (D)', peVal, 1),
          makeNumItem('PEG (CAGR 3Y)', pegVal, 2),
          makeXItem('P/B (D)', pbVal, 2),
          ...(sector === 'normal'
            ? [
                makeXItem('EV/EBIT (D)', evEbitVal, 1),
                makeXItem('EV/EBITDA (D)', evEbitdaVal, 1),
              ]
            : []),
          makeXItem('P/S (D)', psVal, 2),
          makeXItem('P/OCF (D)', pOcfVal, 1),
          ...(sector === 'normal' ? [makeXItem('EV/OCF (D)', evOcfVal, 1)] : []),
        ],
      },
      financialHealth: {
        id: 'financial-health',
        title: 'Sức khỏe tài chính',
        items: financialHealthItems,
      },
      operatingEfficiency: {
        id: 'operating-efficiency',
        title: 'Hiệu quả hoạt động',
        items: operatingEfficiencyItems,
      },
    },
  }

  RATIOS_CACHE.set(ticker, payload)
  return payload
}
