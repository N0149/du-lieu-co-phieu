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

function formatVnDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${d.getFullYear()}`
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
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 15000)

  try {
    const res = await fetch('https://api.fmarket.vn/res/products/filter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({
        types: ['NEW_FUND', 'TRADING_FUND'],
        pageSize: 100,
      }),
      signal: controller.signal,
    })
    clearTimeout(timeoutId)

    if (!res.ok) {
      throw new Error(`Fmarket HTTP Error ${res.status}: ${res.statusText}`)
    }

    const json = await res.json()
    const rows = json?.data?.rows
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Fmarket returned empty fund rows')
    }

    const details: Record<number, any> = {}
    for (let i = 0; i < rows.length; i += 10) {
      const chunk = rows.slice(i, i + 10)
      const results = await Promise.all(
        chunk.map(async (f: any) => {
          try {
            const detailRes = await fetch(`https://api.fmarket.vn/res/products/${f.id}`, {
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              },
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

    const stockCounts: Record<
      string,
      { symbol: string; name: string; industry: string; fundCount: number; totalWeight: number }
    > = {}
    const industryStats: Record<string, { industry: string; fundCount: number; totalWeight: number }> = {}

    const todayFormatted = formatVnDate(new Date())

    const funds: Fund[] = rows.map((r: any) => {
      const det = details[r.id]

      let cat: FundCategory = 'equity'
      const typeCode = r.dataFundAssetType?.code
      if (typeCode === 'BOND') cat = 'bond'
      else if (typeCode === 'BALANCED') cat = 'balanced'

      const stockHoldings: FundHolding[] = (det?.productTopHoldingList || [])
        .filter((h: any) => Boolean(h.stockCode))
        .map((h: any) => ({
          symbol: h.stockCode,
          name: STOCK_NAMES[h.stockCode] || h.stockCode,
          industry: h.industry || 'Khác',
          weight: Number((h.netAssetPercent || 0).toFixed(2)),
        }))

      const bondHoldings: FundHolding[] = (det?.productTopHoldingBondList || [])
        .filter((h: any) => Boolean(h.stockCode))
        .map((h: any) => ({
          symbol: h.stockCode,
          name: h.stockCode,
          industry: h.industry || 'Trái phiếu',
          weight: Number((h.netAssetPercent || 0).toFixed(2)),
        }))

      const holdings = [...stockHoldings, ...bondHoldings]

      for (const h of stockHoldings) {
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

      if (det?.productIndustriesHoldingList?.length > 0) {
        for (const ind of det.productIndustriesHoldingList) {
          if (ind.industry) {
            if (!industryStats[ind.industry]) {
              industryStats[ind.industry] = {
                industry: ind.industry,
                fundCount: 0,
                totalWeight: 0,
              }
            }
            industryStats[ind.industry].fundCount++
            industryStats[ind.industry].totalWeight += ind.assetPercent || 0
          }
        }
      }

      let navDate = ''
      const updateTs = r.productNavChange?.updateAt || r.updateAt
      if (updateTs) {
        navDate = formatVnDate(new Date(updateTs))
      }

      let inception = ''
      if (r.firstIssueAt) {
        inception = formatVnDate(new Date(r.firstIssueAt))
      }

      let ytd: number | null = r.productNavChange?.navToLastYear ?? null
      if (ytd == null && r.lastYearNav > 0 && r.nav > 0) {
        ytd = Number((((r.nav - r.lastYearNav) / r.lastYearNav) * 100).toFixed(2))
      } else if (ytd == null && r.firstIssueAt) {
        const year = new Date(r.firstIssueAt).getFullYear()
        if (year === new Date().getFullYear()) {
          ytd =
            r.productNavChange?.navToEstablish != null
              ? Number(r.productNavChange.navToEstablish.toFixed(2))
              : null
        }
      }

      return {
        id: r.shortName.toLowerCase(),
        fmarketId: r.id,
        code: r.shortName,
        name: r.name,
        category: cat,
        issuer: r.owner?.shortName || r.owner?.name || 'Khác',
        issuerFullName: r.owner?.name || '',
        nav: r.nav || 0,
        navDate: navDate || todayFormatted,
        ytdReturn: ytd != null ? Number(ytd.toFixed(2)) : null,
        return1Y:
          r.productNavChange?.navTo12Months != null
            ? Number(r.productNavChange.navTo12Months.toFixed(2))
            : null,
        return3Y:
          r.productNavChange?.navTo36Months != null
            ? Number(r.productNavChange.navTo36Months.toFixed(2))
            : null,
        returnInception:
          r.productNavChange?.navToEstablish != null
            ? Number(r.productNavChange.navToEstablish.toFixed(2))
            : null,
        aumBillionVnd: r.issueValue ? Math.round(r.issueValue / 1e9) : undefined,
        managementFee: r.managementFee || 0,
        inceptionDate: inception,
        description: r.description || '',
        holdings,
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

    const now = new Date()
    const snapshot: FundSnapshotData = {
      lastUpdated: now.toISOString(),
      formattedDate: formatVnDate(now),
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
    clearTimeout(timeoutId)
    console.error('[syncFundsFromFmarket] Error:', err)
    throw err
  }
}
