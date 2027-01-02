import fs from 'node:fs'
import path from 'node:path'
import { readLiveJsonFile, invalidateLiveJsonFile } from './live-json-cache'
import {
  FUNDS_DATA,
  TOP_STOCK_HOLDINGS,
  TOP_INDUSTRY_HOLDINGS,
  FUND_ISSUERS,
} from './funds-data'
import type {
  Fund,
  FundCategory,
  FundHolding,
  FundIndustryWeight,
  StockHoldingStats,
  IndustryHoldingStats,
  FundSnapshotData,
} from './funds-types'

export type { FundSnapshotData }

export interface FundsGuestPreviewData {
  totalFunds: number
  equityCount: number
  bondCount: number
  balancedCount: number
  formattedDate: string
  top1Industry: { industry: string; avgWeight: number }
  topStocks: Array<{
    symbol: string
    industry: string
    fundCount: number
    avgWeight: number
  }>
}

const STOCK_NAMES: Record<string, string> = {
  VIC: 'Tập đoàn Vingroup',
  VHM: 'CTCP Vinhomes',
  VRE: 'Vincom Retail',
  HPG: 'Tập đoàn Hòa Phát',
  HSG: 'Tập đoàn Hoa Sen',
  NKG: 'Thép Nam Kim',
  FPT: 'Tập đoàn FPT',
  MWG: 'Thế Giới Di Động',
  FRT: 'Bán lẻ FPT (Long Châu)',
  DGW: 'Thế Giới Số (Digiworld)',
  PNJ: 'Vàng bạc Phú Nhuận',
  MSN: 'Tập đoàn Masan',
  VNM: 'Vinamilk',
  SAB: 'Sabeco',
  KDC: 'Tập đoàn KIDO',
  QNS: 'Đường Quảng Ngãi',
  VCB: 'Vietcombank',
  BID: 'BIDV',
  CTG: 'VietinBank',
  TCB: 'Techcombank',
  MBB: 'Ngân hàng Quân Đội',
  ACB: 'Ngân hàng Á Châu',
  VPB: 'VPBank',
  STB: 'Sacombank',
  HDB: 'HDBank',
  TPB: 'TPBank',
  VIB: 'VIBank',
  SHB: 'SHB',
  LPB: 'LPBank',
  MSB: 'MSB',
  OCB: 'OCB',
  SSB: 'SeABank',
  EIB: 'Eximbank',
  SSI: 'Chứng khoán SSI',
  VND: 'Chứng khoán VNDIRECT',
  VCI: 'Chứng khoán Vietcap',
  HCM: 'Chứng khoán HSC',
  MBS: 'Chứng khoán MB',
  SHS: 'Chứng khoán SHS',
  FTS: 'Chứng khoán FPT',
  BSI: 'Chứng khoán BSC',
  CTS: 'Chứng khoán VietinBank',
  KDH: 'Nhà Khang Điền',
  NLG: 'Nam Long',
  DXG: 'Đất Xanh',
  PDR: 'Phát Đạt',
  DIG: 'DIC Corp',
  BCM: 'Becamex IDC',
  KBC: 'Kinh Bắc',
  IDC: 'Tổng Công ty IDICO',
  SZC: 'Sonadezi Châu Đức',
  VGC: 'Viglacera',
  GMD: 'Gemadept',
  HAH: 'Vận tải Hải An',
  VOS: 'Vận tải biển VN',
  PVT: 'Vận tải Dầu khí',
  GAS: 'Tổng công ty Khí VN',
  PLX: 'Petrolimex',
  PVD: 'Khoan Dầu khí',
  PVS: 'Dịch vụ Kỹ thuật Dầu khí',
  BSR: 'Lọc hóa dầu Bình Sơn',
  POW: 'PV Power',
  REE: 'Cơ Điện Lạnh',
  GEG: 'Điện Gia Lai',
  PC1: 'Tập đoàn PC1',
  HDG: 'Hà Đô Group',
  DGC: 'Hóa chất Đức Giang',
  DCM: 'Đạm Cà Mau',
  DPM: 'Đạm Phú Mỹ',
  CSV: 'Hóa chất Cơ bản Miền Nam',
  VHC: 'Thủy sản Vĩnh Hoàn',
  ANV: 'Thủy sản Nam Việt',
  FMC: 'Thực phẩm Sao Ta',
  CTR: 'Công trình Viettel',
  VGI: 'Viettel Global',
  BVH: 'Tập đoàn Bảo Việt',
  BMI: 'Bảo hiểm Bảo Minh',
  PVI: 'Bảo hiểm PVI',
  BMP: 'Nhựa Bình Minh',
  NTP: 'Nhựa Tiền Phong',
}

const SNAPSHOT_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'funds_snapshot.json',
)

const MANIFEST_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'longlive_manifest.json',
)

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

function formatVnDate(d: Date): string {
  if (Number.isNaN(d.getTime())) return ''
  return VN_DATE_FORMATTER.format(d)
}

function getVnYear(d: Date): number {
  const parts = VN_DATE_FORMATTER.format(d).split('/')
  return Number(parts[2]) || d.getUTCFullYear()
}

function buildStockNameMap(): Record<string, string> {
  const map: Record<string, string> = {}
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ MANIFEST_PATH)) {
      const raw = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ MANIFEST_PATH, 'utf-8'))
      if (Array.isArray(raw?.items)) {
        for (const item of raw.items) {
          const sym = typeof item?.t === 'string' ? item.t.trim().toUpperCase() : ''
          const name = typeof item?.n === 'string' ? item.n.trim() : ''
          if (sym && name) map[sym] = name
        }
      }
    }
  } catch {
    // Bỏ qua nếu không đọc được manifest, dùng fallback STOCK_NAMES
  }
  return { ...map, ...STOCK_NAMES }
}

function buildFallbackSnapshot(): FundSnapshotData {
  const now = new Date()
  return {
    lastUpdated: now.toISOString(),
    formattedDate: formatVnDate(now),
    fundsCount: FUNDS_DATA.length,
    funds: FUNDS_DATA,
    topStocks: TOP_STOCK_HOLDINGS,
    topIndustries: TOP_INDUSTRY_HOLDINGS,
    issuers: FUND_ISSUERS,
  }
}

/**
 * Lấy snapshot dữ liệu quỹ mở từ RAM cache theo mtimeMs (0ms hit, tự nạp nóng sau 15s khi cron VPS cập nhật).
 */
export async function getFundsSnapshot(): Promise<FundSnapshotData> {
  const live = readLiveJsonFile<FundSnapshotData | null>(SNAPSHOT_PATH, null, 15_000)
  if (live && Array.isArray(live.funds) && live.funds.length > 0) {
    return live
  }
  return buildFallbackSnapshot()
}

/**
 * Payload xem trước nhẹ (< 2 KB) dành riêng cho SSR công khai của `/quy-mo`.
 * Không gửi danh sách 73 quỹ và chi tiết holdings ra HTML công khai.
 */
export async function getFundsGuestPreview(): Promise<FundsGuestPreviewData> {
  const snap = await getFundsSnapshot()
  let equityCount = 0
  let bondCount = 0
  let balancedCount = 0
  for (const f of snap.funds) {
    if (f.category === 'equity') equityCount++
    else if (f.category === 'bond') bondCount++
    else if (f.category === 'balanced') balancedCount++
  }
  const top1 = snap.topIndustries[0] || { industry: 'Ngân hàng', avgWeight: 25 }
  return {
    totalFunds: snap.funds.length,
    equityCount,
    bondCount,
    balancedCount,
    formattedDate: snap.formattedDate || snap.funds[0]?.navDate || '',
    top1Industry: { industry: top1.industry, avgWeight: top1.avgWeight },
    topStocks: snap.topStocks.slice(0, 5).map((s) => ({
      symbol: s.symbol,
      industry: s.industry,
      fundCount: s.fundCount,
      avgWeight: s.avgWeight,
    })),
  }
}

/**
 * Đồng bộ dữ liệu trực tiếp từ Fmarket API, tính toán lại toàn bộ Top Stocks & Top Industries.
 */
export async function syncFundsFromFmarket(): Promise<FundSnapshotData> {
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  }

  try {
    const rows: any[] = []
    const pageSize = 100
    for (let page = 1; page <= 10; page++) {
      const res = await fetch('https://api.fmarket.vn/res/products/filter', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          types: ['NEW_FUND', 'TRADING_FUND'],
          page,
          pageSize,
        }),
        signal: AbortSignal.timeout(15_000),
      })

      if (!res.ok) {
        throw new Error(`Fmarket HTTP Error ${res.status}: ${res.statusText}`)
      }

      const json = await res.json()
      const pageRows = json?.data?.rows
      if (!Array.isArray(pageRows) || pageRows.length === 0) break
      rows.push(...pageRows)

      const total = Number(json?.data?.total) || 0
      if (rows.length >= total || pageRows.length < pageSize) break
    }

    if (rows.length === 0) {
      throw new Error('Fmarket returned empty fund rows')
    }

    // Chống trùng lặp nếu phân trang bị chồng lấp
    const uniqueRowsMap = new Map<number, any>()
    for (const r of rows) {
      if (r?.id != null && !uniqueRowsMap.has(r.id)) {
        uniqueRowsMap.set(r.id, r)
      }
    }
    const uniqueRows = Array.from(uniqueRowsMap.values())

    const details: Record<number, any> = {}
    for (let i = 0; i < uniqueRows.length; i += 10) {
      const chunk = uniqueRows.slice(i, i + 10)
      const results = await Promise.all(
        chunk.map(async (f: any) => {
          try {
            const detailRes = await fetch(`https://api.fmarket.vn/res/products/${f.id}`, {
              headers,
              signal: AbortSignal.timeout(10_000),
            })
            if (detailRes.ok) {
              const d = await detailRes.json()
              return d?.data
            }
          } catch {}
          return null
        }),
      )
      for (let j = 0; j < chunk.length; j++) {
        details[chunk[j].id] = results[j]
      }
    }

    const stockNameMap = buildStockNameMap()
    const stockCounts: Record<
      string,
      { symbol: string; name: string; industry: string; fundCount: number; totalWeight: number }
    > = {}
    const industryStats: Record<string, { industry: string; fundCount: number; totalWeight: number }> = {}

    const now = new Date()
    const todayFormatted = formatVnDate(now)
    const currentVnYear = getVnYear(now)

    const funds: Fund[] = uniqueRows.map((r: any) => {
      const det = details[r.id]

      let cat: FundCategory = 'equity'
      const typeCode = r.dataFundAssetType?.code
      if (typeCode === 'BOND') cat = 'bond'
      else if (typeCode === 'BALANCED') cat = 'balanced'

      const stockHoldings: FundHolding[] = (det?.productTopHoldingList || [])
        .filter((h: any) => Boolean(h?.stockCode))
        .map((h: any) => {
          const sym = String(h.stockCode).trim().toUpperCase()
          return {
            symbol: sym,
            name: stockNameMap[sym] || sym,
            industry: (h.industry || 'Khác').trim(),
            weight: Number((h.netAssetPercent || 0).toFixed(2)),
            assetType: 'stock' as const,
          }
        })

      const bondHoldings: FundHolding[] = (det?.productTopHoldingBondList || [])
        .filter((h: any) => Boolean(h?.stockCode))
        .map((h: any) => {
          const sym = String(h.stockCode).trim()
          return {
            symbol: sym,
            name: sym,
            industry: (h.industry || 'Trái phiếu').trim(),
            weight: Number((h.netAssetPercent || 0).toFixed(2)),
            assetType: 'bond' as const,
          }
        })

      // Sắp xếp toàn bộ holdings giảm dần theo tỷ trọng để Top 3 hiển thị luôn chính xác
      const holdings = [...stockHoldings, ...bondHoldings].sort((a, b) => b.weight - a.weight)

      // Thống kê cổ phiếu (chống đếm trùng trong cùng 1 quỹ)
      const seenStocksInFund = new Set<string>()
      for (const h of stockHoldings) {
        if (seenStocksInFund.has(h.symbol)) continue
        seenStocksInFund.add(h.symbol)
        if (!stockCounts[h.symbol]) {
          stockCounts[h.symbol] = {
            symbol: h.symbol,
            name: h.name,
            industry: h.industry,
            fundCount: 0,
            totalWeight: 0,
          }
        }
        stockCounts[h.symbol].fundCount++
        stockCounts[h.symbol].totalWeight += h.weight
      }

      // Lưu cơ cấu phân bổ ngành đầy đủ vào từng quỹ & thống kê Top ngành khớp 100%
      const fundIndustryMap = new Map<string, number>()
      if (Array.isArray(det?.productIndustriesHoldingList)) {
        for (const ind of det.productIndustriesHoldingList) {
          const indName = typeof ind?.industry === 'string' ? ind.industry.trim() : ''
          const pct = Number(ind?.assetPercent || 0)
          if (indName && Number.isFinite(pct) && pct > 0) {
            fundIndustryMap.set(indName, (fundIndustryMap.get(indName) || 0) + pct)
          }
        }
      }

      const industries: FundIndustryWeight[] = Array.from(fundIndustryMap.entries())
        .map(([industry, weight]) => ({
          industry,
          weight: Number(weight.toFixed(2)),
        }))
        .sort((a, b) => b.weight - a.weight)

      for (const ind of industries) {
        if (!industryStats[ind.industry]) {
          industryStats[ind.industry] = {
            industry: ind.industry,
            fundCount: 0,
            totalWeight: 0,
          }
        }
        industryStats[ind.industry].fundCount++
        industryStats[ind.industry].totalWeight += ind.weight
      }

      // Ngày định giá NAV thực tế ưu tiên từ extra.lastNAVDate (thay vì giờ chạy batch updateAt)
      const navTs = r.extra?.lastNAVDate || det?.extra?.lastNAVDate || r.productNavChange?.updateAt || r.updateAt
      const navDate = navTs ? formatVnDate(new Date(navTs)) : ''

      // Ngày cập nhật báo cáo danh mục nắm giữ
      const reportTs =
        det?.productTopHoldingList?.[0]?.updateAt ||
        det?.productTopHoldingBondList?.[0]?.updateAt ||
        det?.fundReport?.reportTime
      const holdingsReportDate = reportTs ? formatVnDate(new Date(reportTs)) : undefined

      const inception = r.firstIssueAt ? formatVnDate(new Date(r.firstIssueAt)) : ''

      let ytd: number | null = r.productNavChange?.navToLastYear ?? null
      if (ytd == null && r.lastYearNav > 0 && r.nav > 0) {
        ytd = Number((((r.nav - r.lastYearNav) / r.lastYearNav) * 100).toFixed(2))
      } else if (ytd == null && r.firstIssueAt) {
        const year = getVnYear(new Date(r.firstIssueAt))
        if (year === currentVnYear) {
          ytd =
            r.productNavChange?.navToEstablish != null
              ? Number(r.productNavChange.navToEstablish.toFixed(2))
              : null
        }
      }

      // Quy mô tài sản (AUM) thực tế nằm trong det.fundReport.totalAssetValue
      const rawAum =
        det?.fundReport?.totalAssetValue ||
        r.fundReport?.totalAssetValue ||
        r.issueValue ||
        0
      const aumBillionVnd =
        typeof rawAum === 'number' && Number.isFinite(rawAum) && rawAum > 0
          ? Number((rawAum / 1e9).toFixed(1))
          : undefined

      // Cơ cấu tài sản (Cổ phiếu / Trái phiếu / Tiền mặt / Khác) từ productAssetHoldingList
      let stockPercent: number | null = null
      let bondPercent: number | null = null
      let cashPercent: number | null = null
      let otherPercent: number | null = null
      if (Array.isArray(det?.productAssetHoldingList) && det.productAssetHoldingList.length > 0) {
        let s = 0
        let b = 0
        let c = 0
        let o = 0
        let hasAny = false
        for (const item of det.productAssetHoldingList) {
          const pct = Number(item?.assetPercent)
          if (!Number.isFinite(pct) || pct < 0) continue
          hasAny = true
          const assetCode = String(item?.assetType?.code || '').toUpperCase()
          if (assetCode === 'STOCK' || assetCode === 'EQUITY') s += pct
          else if (assetCode === 'BOND') b += pct
          else if (assetCode === 'CASH' || assetCode === 'MONEY') c += pct
          else o += pct
        }
        if (hasAny) {
          stockPercent = Number(s.toFixed(2))
          bondPercent = Number(b.toFixed(2))
          cashPercent = Number(c.toFixed(2))
          otherPercent = Number(o.toFixed(2))
        }
      }

      const toNumOrNull = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(2)) : null

      const riskLevel =
        typeof (det?.riskLevel?.name || r.riskLevel?.name) === 'string'
          ? String(det?.riskLevel?.name || r.riskLevel?.name).trim()
          : undefined

      const rawBuyMin = Number(det?.buyMinValue ?? r.buyMinValue)
      const buyMinVnd =
        Number.isFinite(rawBuyMin) && rawBuyMin > 0 ? Math.round(rawBuyMin) : undefined

      const code = String(r.shortName || r.code || r.id).trim()

      return {
        id: code.toLowerCase(),
        fmarketId: r.id,
        code,
        name: (r.name || code).trim(),
        category: cat,
        issuer: (r.owner?.shortName || r.owner?.name || 'Khác').trim(),
        issuerFullName: (r.owner?.name || '').trim(),
        nav: r.nav || 0,
        navDate: navDate || todayFormatted,
        holdingsReportDate,
        ytdReturn: ytd != null ? Number(ytd.toFixed(2)) : null,
        return1M: toNumOrNull(r.productNavChange?.navTo1Months),
        return3M: toNumOrNull(r.productNavChange?.navTo3Months),
        return6M: toNumOrNull(r.productNavChange?.navTo6Months),
        return1Y: toNumOrNull(r.productNavChange?.navTo12Months),
        return3Y: toNumOrNull(r.productNavChange?.navTo36Months),
        return5Y: toNumOrNull(r.productNavChange?.navTo60Months),
        cagr3Y: toNumOrNull(r.productNavChange?.annualizedReturn36Months),
        returnInception: toNumOrNull(r.productNavChange?.navToEstablish),
        aumBillionVnd,
        stockPercent,
        bondPercent,
        cashPercent,
        otherPercent,
        riskLevel,
        buyMinVnd,
        managementFee: r.managementFee || 0,
        inceptionDate: inception,
        description: (r.description || '').trim(),
        holdings,
        industries,
      }
    })

    const topStocks: StockHoldingStats[] = Object.values(stockCounts)
      .map((item, idx) => ({
        rank: idx + 1,
        symbol: item.symbol,
        name: item.name,
        industry: item.industry,
        fundCount: item.fundCount,
        avgWeight: Number((item.totalWeight / item.fundCount).toFixed(2)),
      }))
      .sort((a, b) => b.fundCount - a.fundCount || b.avgWeight - a.avgWeight)
      .slice(0, 10)
      .map((item, idx) => ({ ...item, rank: idx + 1 }))

    const topIndustries: IndustryHoldingStats[] = Object.values(industryStats)
      .map((item, idx) => ({
        rank: idx + 1,
        industry: item.industry,
        fundCount: item.fundCount,
        avgWeight: Number((item.totalWeight / item.fundCount).toFixed(2)),
      }))
      .sort((a, b) => b.fundCount - a.fundCount || b.avgWeight - a.avgWeight)
      .slice(0, 10)
      .map((item, idx) => ({ ...item, rank: idx + 1 }))

    const issuers = ['Tất cả tổ chức', ...new Set(funds.map((f) => f.issuer).filter(Boolean))]

    const snapshot: FundSnapshotData = {
      lastUpdated: now.toISOString(),
      formattedDate: todayFormatted,
      fundsCount: funds.length,
      funds,
      topStocks,
      topIndustries,
      issuers,
    }

    // Ghi atomic vào data/funds_snapshot.json và làm mới RAM cache ngay lập tức
    try {
      const dataDir = path.dirname(SNAPSHOT_PATH)
      if (!fs.existsSync(/*turbopackIgnore: true*/ dataDir)) {
        fs.mkdirSync(/*turbopackIgnore: true*/ dataDir, { recursive: true })
      }
      const tmpPath = `${SNAPSHOT_PATH}.tmp.${process.pid}`
      fs.writeFileSync(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(snapshot, null, 2), 'utf-8')
      fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ SNAPSHOT_PATH)
      invalidateLiveJsonFile(SNAPSHOT_PATH)
    } catch (saveErr) {
      console.warn('[syncFundsFromFmarket] Failed to save snapshot file:', saveErr)
    }

    return snapshot
  } catch (err) {
    console.error('[syncFundsFromFmarket] Error:', err)
    throw err
  }
}
