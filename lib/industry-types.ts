export interface MarketSummary {
  marketCap: number // tỷ đồng
  pe: number
  pb: number
  revenue: number // tỷ đồng
  lnst: number // tỷ đồng
  revenueYoy?: number | null
  lnstYoy?: number | null
  totalSymbols: number
  trackedSymbols: number
  latestQuarter: string
  partialQuarter?: string | null
  roe?: number | null
  roa?: number | null
  grossMargin?: number | null
  netMargin?: number | null
}

export interface SectorL4Group {
  code: string
  name_vi: string
  symbols: string[]
}

export interface SectorL2Item {
  code: string
  name: string
  l1Code: string
  l1Name: string
  symbolCount: number
  marketCap: number // tỷ đồng
  marketCapRatio: number // %
  revenue: number // tỷ đồng
  lnst: number // tỷ đồng
  lnstRatio: number // %
  pe: number | null
  pb: number | null
  peCap?: number // Tổng vốn hóa nhóm mã có P/E hợp lệ trong ngành (phục vụ tính Harmonic chính xác)
  pbCap?: number // Tổng vốn hóa nhóm mã có P/B hợp lệ trong ngành
  revenueYoy: number | null
  lnstYoy: number | null
  allSymbols: string[]
  level4: SectorL4Group[]
  quarters?: string[]
  revenueHistory?: number[]
  lnstHistory?: number[]
}

export interface PieChartItem {
  name: string
  code: string
  value: number
  percent: number
  formattedValue: string
  color: string
}

export interface ValuationStatBand {
  median: number
  mean: number
  min?: number
  max?: number
}

export interface StockValuationDetail {
  symbol: string
  name: string
  marketCap?: number | null
  pe?: number | null
  pb?: number | null
  price?: number | null
  roe?: number | null
}

export interface SectorValuationItem {
  key: string
  name_vi: string
  name_en: string
  stock_count: number
  equity_sum: number
  current: {
    pe: { median: number; mean: number }
    pb: { median: number; mean: number }
    ps: { median: number; mean: number }
  }
  history?: {
    '1y'?: { pe: ValuationStatBand; pb: ValuationStatBand; ps: ValuationStatBand }
    '3y'?: { pe: ValuationStatBand; pb: ValuationStatBand; ps: ValuationStatBand }
    '5y'?: { pe: ValuationStatBand; pb: ValuationStatBand; ps: ValuationStatBand }
    '10y'?: { pe: ValuationStatBand; pb: ValuationStatBand; ps: ValuationStatBand }
  }
  stocks?: string[]
  stockDetails?: StockValuationDetail[]
}

export interface StockSearchItem {
  symbol: string
  name: string
}

/**
 * Tuple gọn cho từng mã cổ phiếu phục vụ loại trừ động (tối ưu kích thước payload SSR):
 * [marketCapBn, pe, pb, revLastQBn, lnstLastQBn, l2SectorCode]
 */
export type CompactStockMetric = [
  number, // 0: marketCap (tỷ đồng)
  number | null, // 1: P/E
  number | null, // 2: P/B
  number, // 3: Doanh thu quý gần nhất (tỷ đồng)
  number, // 4: LNST quý gần nhất (tỷ đồng)
  string, // 5: Mã ngành L2 (vd: '8600', '8300')
]

export interface IndustryFullData {
  summary: MarketSummary
  sectors: SectorL2Item[]
  marketCapPie: PieChartItem[]
  lnstPie: PieChartItem[]
  valuationOverview: SectorValuationItem[]
  generatedAt: string
  allStocks?: StockSearchItem[]
  stockMetrics?: Record<string, CompactStockMetric>
}

// Bảng màu phân biệt trực quan cho các ngành trong biểu đồ tròn (Pie Charts)
export const SECTOR_COLORS: Record<string, string> = {
  '8600': '#F97316', // Bất động sản (Cam)
  '8300': '#06B6D4', // Ngân hàng (Xanh lơ)
  '3500': '#10B981', // Thực phẩm & đồ uống (Lục sáng)
  '8700': '#8B5CF6', // Dịch vụ tài chính / Chứng khoán (Tím)
  '2700': '#EC4899', // Hàng & DV Công nghiệp (Hồng)
  '7500': '#3B82F6', // Điện nước khí đốt (Lam)
  '1700': '#EAB308', // Tài nguyên Cơ bản (Vàng)
  '5700': '#14B8A6', // Du lịch & Giải trí (Teal)
  '6500': '#6366F1', // Viễn thông (Indigo)
  '1300': '#84CC16', // Hóa chất (Lime)
  '2300': '#F43F5E', // Xây dựng & Vật liệu (Rose)
  '3700': '#D946EF', // Hàng cá nhân & Gia dụng (Fuchsia)
  '5300': '#F59E0B', // Bán lẻ (Amber)
  '4500': '#22C55E', // Y tế (Green)
  '0500': '#EF4444', // Dầu khí (Red)
  '9500': '#0EA5E9', // Công nghệ Thông tin (Sky)
  '8500': '#A855F7', // Bảo hiểm (Purple)
  '3300': '#64748B', // Ô tô phụ tùng (Slate)
  '5500': '#78716C', // Truyền thông (Stone)
  other: '#94A3B8', // Nhóm khác
}

export function formatBillionVnd(num: number | null | undefined): string {
  if (num == null || !Number.isFinite(num)) return '—'
  const rounded = Math.round(num)
  return rounded.toLocaleString('vi-VN') + ' tỷ'
}

export function formatQuarterLabel(dateStr: string | null | undefined): string {
  if (!dateStr || dateStr.length < 7) return ''
  const year = dateStr.slice(0, 4)
  const month = parseInt(dateStr.slice(5, 7), 10)
  if (isNaN(month)) return ''
  const q = Math.ceil(month / 3)
  return `Q${q}/${year}`
}

export const VIN_GROUP_SYMBOLS = ['VIC', 'VHM', 'VRE', 'VPL']
export const SUGGESTED_EXCLUDE_SYMBOLS = ['VIC', 'VHM', 'VRE', 'VPL', 'VCB', 'GVR', 'SAB']

/**
 * Tính toán lại dữ liệu ngành ICB và tổng quan thị trường khi loại trừ bất kỳ cổ phiếu nào
 * dựa trên dữ liệu thực tế (stockMetrics từ longlive_manifest.json + financial_statements.db)
 * và công thức Harmonic P/E, P/B nhất quán.
 */
export function calculateFilteredIndustryData(
  baseData: IndustryFullData,
  excludedSymbols: string[]
): IndustryFullData {
  if (!excludedSymbols || excludedSymbols.length === 0) {
    return baseData
  }

  const excludedUpper = new Set(excludedSymbols.map((s) => s.toUpperCase().trim()).filter(Boolean))
  if (excludedUpper.size === 0) return baseData

  const stockMetrics = baseData.stockMetrics || {}

  // Bản đồ fallback mã -> ngành L2 nếu mã chưa có trong stockMetrics
  const symbolToSectorCode = new Map<string, string>()
  for (const s of baseData.sectors) {
    for (const sym of s.allSymbols) {
      symbolToSectorCode.set(sym.toUpperCase(), s.code)
    }
  }

  let capDiff = 0
  let capDiffPe = 0
  let capDiffPb = 0
  let revDiff = 0
  let lnstDiff = 0
  let qDiff = 0
  let mDiff = 0
  let matchedTrackedCount = 0

  interface SectorDiff {
    cap: number
    capPe: number
    capPb: number
    rev: number
    lnst: number
    q: number
    m: number
    count: number
  }
  const sectorDiffs: Record<string, SectorDiff> = {}

  for (const sym of excludedUpper) {
    const metric = stockMetrics[sym]
    const sectorCode = metric?.[5] || symbolToSectorCode.get(sym) || ''

    if (!metric && !sectorCode) continue
    matchedTrackedCount += 1

    const cap = metric?.[0] ?? 0
    const pe = metric?.[1] ?? null
    const pb = metric?.[2] ?? null
    const rev = metric?.[3] ?? 0
    const lnst = metric?.[4] ?? 0

    // Đóng góp lợi nhuận TTM (E = Cap / PE) và VCSH (B = Cap / PB) cho công thức Harmonic
    const hasValidPe = pe != null && Number.isFinite(pe) && pe > 0 && cap > 0
    const hasValidPb = pb != null && Number.isFinite(pb) && pb > 0 && cap > 0
    const qContrib = hasValidPe ? cap / pe : 0
    const mContrib = hasValidPb ? cap / pb : 0

    capDiff += cap
    if (hasValidPe) capDiffPe += cap
    if (hasValidPb) capDiffPb += cap
    revDiff += rev
    lnstDiff += lnst
    qDiff += qContrib
    mDiff += mContrib

    if (sectorCode) {
      if (!sectorDiffs[sectorCode]) {
        sectorDiffs[sectorCode] = { cap: 0, capPe: 0, capPb: 0, rev: 0, lnst: 0, q: 0, m: 0, count: 0 }
      }
      const sd = sectorDiffs[sectorCode]
      sd.cap += cap
      if (hasValidPe) sd.capPe += cap
      if (hasValidPb) sd.capPb += cap
      sd.rev += rev
      sd.lnst += lnst
      sd.q += qContrib
      sd.m += mContrib
      sd.count += 1
    }
  }

  // 1. Thị trường tổng quan mới
  const newMarketCap = Math.max(0, baseData.summary.marketCap - capDiff)
  const newRevenue = Math.max(0, baseData.summary.revenue - revDiff)
  const newLnst = baseData.summary.lnst - lnstDiff
  const newCount = Math.max(0, baseData.summary.trackedSymbols - matchedTrackedCount)

  // Tính lại P/E, P/B toàn thị trường theo Harmonic weighted từ tổng ngành L2 (dùng đúng vốn hóa có P/E, P/B hợp lệ)
  let origG = 0
  let origQ = 0
  let origD = 0
  let origM = 0
  for (const s of baseData.sectors) {
    const basePeCap = s.peCap != null && s.peCap > 0 ? s.peCap : s.marketCap
    const basePbCap = s.pbCap != null && s.pbCap > 0 ? s.pbCap : s.marketCap
    if (s.pe != null && s.pe > 0 && basePeCap > 0) {
      origG += basePeCap
      origQ += basePeCap / s.pe
    }
    if (s.pb != null && s.pb > 0 && basePbCap > 0) {
      origD += basePbCap
      origM += basePbCap / s.pb
    }
  }

  let newPe = baseData.summary.pe
  let newPb = baseData.summary.pb

  const finalG = Math.max(0, origG - capDiffPe)
  const finalQ = origQ - qDiff
  if (finalG > 0 && finalQ > 0) {
    newPe = parseFloat((finalG / finalQ).toFixed(2))
  }

  const finalD = Math.max(0, origD - capDiffPb)
  const finalM = origM - mDiff
  if (finalD > 0 && finalM > 0) {
    newPb = parseFloat((finalD / finalM).toFixed(2))
  }

  // Biên LN ròng thực tế tính lại trực tiếp từ LNST/Doanh thu mới; các chỉ số cân đối (ROE/ROA/Biên LNG) giữ gốc (không bịa tuyến tính)
  const computedNetMargin =
    newRevenue > 0 ? parseFloat(((newLnst / newRevenue) * 100).toFixed(2)) : baseData.summary.netMargin

  const updatedSummary: MarketSummary = {
    ...baseData.summary,
    marketCap: newMarketCap,
    revenue: newRevenue,
    lnst: newLnst,
    trackedSymbols: newCount,
    pe: newPe,
    pb: newPb,
    revenueYoy: null,
    lnstYoy: null,
    netMargin: computedNetMargin,
  }

  // 2. Cập nhật từng ngành L2 với Harmonic P/E, P/B thực tế
  const updatedSectors = baseData.sectors.map((sector) => {
    const sDiff = sectorDiffs[sector.code]
    if (!sDiff) {
      return {
        ...sector,
        marketCapRatio: newMarketCap > 0 ? (sector.marketCap / newMarketCap) * 100 : 0,
        lnstRatio: newLnst > 0 && sector.lnst > 0 ? (sector.lnst / newLnst) * 100 : 0,
      }
    }

    const adjCap = Math.max(0, sector.marketCap - sDiff.cap)
    const adjRev = Math.max(0, sector.revenue - sDiff.rev)
    const adjLnst = sector.lnst - sDiff.lnst
    const adjCount = Math.max(0, sector.symbolCount - sDiff.count)

    let adjPe = sector.pe
    const secBasePeCap = sector.peCap != null && sector.peCap > 0 ? sector.peCap : sector.marketCap
    if (sector.pe != null && sector.pe > 0 && secBasePeCap > 0) {
      const secOrigQ = secBasePeCap / sector.pe
      const secNewG = Math.max(0, secBasePeCap - sDiff.capPe)
      const secNewQ = secOrigQ - sDiff.q
      if (secNewG > 0 && secNewQ > 0) {
        adjPe = parseFloat((secNewG / secNewQ).toFixed(2))
      } else if (secNewG <= 0) {
        adjPe = null
      }
    }

    let adjPb = sector.pb
    const secBasePbCap = sector.pbCap != null && sector.pbCap > 0 ? sector.pbCap : sector.marketCap
    if (sector.pb != null && sector.pb > 0 && secBasePbCap > 0) {
      const secOrigM = secBasePbCap / sector.pb
      const secNewD = Math.max(0, secBasePbCap - sDiff.capPb)
      const secNewM = secOrigM - sDiff.m
      if (secNewD > 0 && secNewM > 0) {
        adjPb = parseFloat((secNewD / secNewM).toFixed(2))
      } else if (secNewD <= 0) {
        adjPb = null
      }
    }

    return {
      ...sector,
      marketCap: adjCap,
      revenue: adjRev,
      lnst: adjLnst,
      symbolCount: adjCount,
      pe: adjPe,
      pb: adjPb,
      peCap: Math.max(0, secBasePeCap - sDiff.capPe),
      pbCap: Math.max(0, secBasePbCap - sDiff.capPb),
      revenueYoy: null,
      lnstYoy: null,
      marketCapRatio: newMarketCap > 0 ? (adjCap / newMarketCap) * 100 : 0,
      lnstRatio: newLnst > 0 && adjLnst > 0 ? (adjLnst / newLnst) * 100 : 0,
    }
  })

  // Sắp xếp lại theo vốn hóa
  updatedSectors.sort((a, b) => b.marketCap - a.marketCap)

  // 3. Cập nhật Biểu đồ tròn Vốn hóa
  const topCap = updatedSectors.slice(0, 8)
  const otherCapSum = updatedSectors.slice(8).reduce((acc, cur) => acc + cur.marketCap, 0)
  const marketCapPie: PieChartItem[] = topCap.map((s) => ({
    name: s.name,
    code: s.code,
    value: Math.round(s.marketCap),
    percent: parseFloat(s.marketCapRatio.toFixed(1)),
    formattedValue: formatBillionVnd(s.marketCap),
    color: SECTOR_COLORS[s.code] || '#94A3B8',
  }))
  if (otherCapSum > 0 && newMarketCap > 0) {
    marketCapPie.push({
      name: 'Các ngành khác',
      code: 'other',
      value: Math.round(otherCapSum),
      percent: parseFloat(((otherCapSum / newMarketCap) * 100).toFixed(1)),
      formattedValue: formatBillionVnd(otherCapSum),
      color: SECTOR_COLORS.other,
    })
  }

  // 4. Cập nhật Biểu đồ tròn LNST
  const positiveLnstSectors = [...updatedSectors]
    .filter((s) => s.lnst > 0)
    .sort((a, b) => b.lnst - a.lnst)
  const topLnst = positiveLnstSectors.slice(0, 8)
  const otherLnstSum = positiveLnstSectors.slice(8).reduce((acc, cur) => acc + cur.lnst, 0)
  const totalPositiveLnst = positiveLnstSectors.reduce((acc, cur) => acc + cur.lnst, 0)

  const lnstPie: PieChartItem[] = topLnst.map((s) => ({
    name: s.name,
    code: s.code,
    value: Math.round(s.lnst),
    percent: totalPositiveLnst > 0 ? parseFloat(((s.lnst / totalPositiveLnst) * 100).toFixed(1)) : 0,
    formattedValue: formatBillionVnd(s.lnst),
    color: SECTOR_COLORS[s.code] || '#94A3B8',
  }))
  if (otherLnstSum > 0 && totalPositiveLnst > 0) {
    lnstPie.push({
      name: 'Các ngành khác',
      code: 'other',
      value: Math.round(otherLnstSum),
      percent: parseFloat(((otherLnstSum / totalPositiveLnst) * 100).toFixed(1)),
      formattedValue: formatBillionVnd(otherLnstSum),
      color: SECTOR_COLORS.other,
    })
  }

  return {
    ...baseData,
    summary: updatedSummary,
    sectors: updatedSectors,
    marketCapPie,
    lnstPie,
  }
}
