import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  type MarketSummary,
  type SectorL2Item,
  type PieChartItem,
  type SectorValuationItem,
  type IndustryFullData,
  type CompactStockMetric,
  SECTOR_COLORS,
  formatBillionVnd,
  formatQuarterLabel,
} from './industry-types'

let cachedIndustryFullData: IndustryFullData | null = null
let cachedMtimeKey = ''
let lastStatCheckAt = 0
const INDUSTRY_STAT_CHECK_MS = 15_000 // Kiểm tra mtime mỗi 15 giây, 0ms RAM hit trên VPS

function safeMtime(filePath: string): number {
  try {
    return fs.existsSync(filePath) ? fs.statSync(filePath).mtimeMs : 0
  } catch {
    return 0
  }
}

/**
 * Đọc Doanh thu & LNST quý gần nhất (tỷ đồng) cho tất cả mã từ financial_statements.db
 * để tính loại trừ chính xác cho bất kỳ cổ phiếu nào (thay vì hardcode 6 mã).
 */
function loadLatestQuarterKqkdMap(
  dbPath: string,
  targetQuarterIso: string
): Map<string, { rev: number; lnst: number }> {
  const result = new Map<string, { rev: number; lnst: number }>()
  if (!fs.existsSync(dbPath)) return result

  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(dbPath, { open: true, readOnly: true })
    const rows = db
      .prepare("SELECT symbol, fiscal_dates, kqkd FROM financial_statements WHERE period_type = 'quarter'")
      .all() as Array<{ symbol: string; fiscal_dates: string; kqkd: string }>

    for (const row of rows) {
      const sym = String(row.symbol || '').toUpperCase().trim()
      if (!sym) continue
      try {
        const dates: string[] = JSON.parse(row.fiscal_dates)
        if (!Array.isArray(dates) || dates.length === 0) continue

        // Ưu tiên đúng kỳ báo cáo gần nhất của ngành, fallback sang kỳ gần nhất có sẵn
        let dateIdx = targetQuarterIso ? dates.lastIndexOf(targetQuarterIso) : -1
        if (dateIdx < 0) dateIdx = dates.length - 1

        const kqkd: any[][] = JSON.parse(row.kqkd)
        if (!Array.isArray(kqkd)) continue

        // Giá trị trong mảng hàng nằm ở offset (r.length - dates.length + dateIdx)
        const extractVal = (r: any[]): number | null => {
          const offset = r.length - dates.length
          const idx = offset + dateIdx
          if (idx < 0 || idx >= r.length) return null
          const v = Number(r[idx])
          return Number.isFinite(v) ? v / 1e9 : null
        }

        let rev: number | null = null
        let revPriority = 99
        let lnst: number | null = null
        let lnstPriority = 99

        for (const r of kqkd) {
          if (!Array.isArray(r) || r.length < dates.length) continue
          const label = String(r[0] || '').trim().toLowerCase()
          if (!label) continue

          if (label === 'doanh thu thuần về bán hàng và cung cấp dịch vụ') {
            const v = extractVal(r)
            if (v !== null && revPriority > 1) {
              rev = v
              revPriority = 1
            }
          } else if (label === 'tổng thu nhập hoạt động') {
            const v = extractVal(r)
            if (v !== null && revPriority > 2) {
              rev = v
              revPriority = 2
            }
          } else if (
            label === 'doanh thu thuần về hoạt động kinh doanh' ||
            label === 'doanh thu hoạt động'
          ) {
            const v = extractVal(r)
            if (v !== null && revPriority > 3) {
              rev = v
              revPriority = 3
            }
          } else if (label.startsWith('doanh thu thuần') && revPriority > 4) {
            const v = extractVal(r)
            if (v !== null) {
              rev = v
              revPriority = 4
            }
          }

          if (label === 'lợi nhuận sau thuế thu nhập doanh nghiệp') {
            const v = extractVal(r)
            if (v !== null && lnstPriority > 1) {
              lnst = v
              lnstPriority = 1
            }
          } else if (
            label === 'lợi nhuận sau thuế của cổ đông công ty mẹ' &&
            lnstPriority > 2
          ) {
            const v = extractVal(r)
            if (v !== null) {
              lnst = v
              lnstPriority = 2
            }
          }
        }

        if (rev !== null || lnst !== null) {
          result.set(sym, {
            rev: rev !== null ? Math.round(rev * 10) / 10 : 0,
            lnst: lnst !== null ? Math.round(lnst * 10) / 10 : 0,
          })
        }
      } catch {}
    }
  } catch (err) {
    console.error('[industry-service] Error reading financial_statements.db:', err)
  } finally {
    try {
      db?.close()
    } catch {}
  }

  return result
}

export async function getIndustryFullData(): Promise<IndustryFullData> {
  const rootDir = /*turbopackIgnore: true*/ process.cwd()
  const dir = path.join(rootDir, 'data', 'industry')
  const hierarchyPath = path.join(dir, 'icb_hierarchy.json')
  const summaryPath = path.join(dir, 'sector_icb_summary.json')
  const marketKqkdPath = path.join(dir, 'kqkd', 'market.json')
  const manifestPath = path.join(rootDir, 'data', 'longlive_manifest.json')
  const sectorStocksPath = path.join(dir, 'sector_stocks.json')
  const valPath = path.join(dir, 'sector_valuation_overview.json')
  const financialsDbPath = path.join(rootDir, 'data', 'financial_statements.db')

  const now = Date.now()
  if (cachedIndustryFullData && now - lastStatCheckAt < INDUSTRY_STAT_CHECK_MS) {
    return cachedIndustryFullData
  }
  lastStatCheckAt = now

  const mtimeKey = [
    safeMtime(hierarchyPath),
    safeMtime(summaryPath),
    safeMtime(marketKqkdPath),
    safeMtime(manifestPath),
    safeMtime(sectorStocksPath),
    safeMtime(valPath),
    safeMtime(financialsDbPath),
  ].join(':')

  if (cachedIndustryFullData && mtimeKey === cachedMtimeKey) {
    return cachedIndustryFullData
  }

  if (!fs.existsSync(hierarchyPath) || !fs.existsSync(summaryPath) || !fs.existsSync(marketKqkdPath)) {
    throw new Error('Chưa tìm thấy dữ liệu ngành. Vui lòng chạy lệnh "pnpm sync-industry" trước.')
  }

  const hierarchy = JSON.parse(fs.readFileSync(hierarchyPath, 'utf-8'))
  const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'))
  const marketKqkd = JSON.parse(fs.readFileSync(marketKqkdPath, 'utf-8'))

  // 1. Thị trường tổng quan
  const totalMarketCap = summary.market?.market_cap_bn ?? 0
  const latestRev = marketKqkd.revenue?.at(-1) ?? 0
  const latestLnst = marketKqkd.lnst?.at(-1) ?? 0
  const latestQuarterIso = marketKqkd.quarters?.at(-1) ?? ''

  const marketSummary: MarketSummary = {
    marketCap: totalMarketCap,
    pe: summary.market?.pe ?? 0,
    pb: summary.market?.pb ?? 0,
    revenue: latestRev,
    lnst: latestLnst,
    revenueYoy: marketKqkd.revenueYoy?.at(-1) ?? null,
    lnstYoy: marketKqkd.lnstYoy?.at(-1) ?? null,
    totalSymbols: hierarchy.total_symbols ?? 1932,
    trackedSymbols: summary.market?.data_count ?? marketKqkd.tracked_count ?? 1477,
    latestQuarter: formatQuarterLabel(latestQuarterIso),
    roe: summary.market?.roe ?? null,
    roa: summary.market?.roa ?? null,
    grossMargin: summary.market?.gross_margin ?? null,
    netMargin: summary.market?.net_margin ?? null,
  }

  // 2. Xử lý từng ngành L2 & lập bản đồ mã -> ngành L2
  const sectors: SectorL2Item[] = []
  const symbolToL2Code = new Map<string, string>()

  for (const l1 of hierarchy.level1 || []) {
    for (const l2 of l1.level2 || []) {
      const sum = summary.l2_sectors?.[l2.code] || {}
      let kqkd = null
      const kqkdFile = path.join(dir, 'kqkd', `${l2.code}.json`)
      if (fs.existsSync(kqkdFile)) {
        try {
          kqkd = JSON.parse(fs.readFileSync(kqkdFile, 'utf-8'))
        } catch {}
      }

      const marketCap = sum.market_cap_bn ?? 0
      const rev = kqkd?.revenue?.at(-1) ?? 0
      const lnst = kqkd?.lnst?.at(-1) ?? 0
      const allSymbols: string[] = Array.from(
        new Set(
          (l2.all_symbols || (l2.level4 || []).flatMap((l4: any) => l4.symbols || [])).map(
            (s: string) => s.toUpperCase().trim()
          )
        )
      )

      for (const sym of allSymbols) {
        symbolToL2Code.set(sym, l2.code)
      }

      sectors.push({
        code: l2.code,
        name: l2.name_vi,
        l1Code: l1.code,
        l1Name: l1.name_vi,
        symbolCount: sum.data_count || sum.symbol_count || allSymbols.length,
        marketCap,
        marketCapRatio: totalMarketCap > 0 ? (marketCap / totalMarketCap) * 100 : 0,
        revenue: rev,
        lnst,
        lnstRatio: latestLnst > 0 && lnst > 0 ? (lnst / latestLnst) * 100 : 0,
        pe: sum.pe ?? null,
        pb: sum.pb ?? null,
        revenueYoy: kqkd?.revenueYoy?.at(-1) ?? null,
        lnstYoy: kqkd?.lnstYoy?.at(-1) ?? null,
        allSymbols,
        level4: (l2.level4 || []).map((l4: any) => ({
          code: l4.code,
          name_vi: l4.name_vi,
          symbols: Array.from(
            new Set((l4.symbols || []).map((s: string) => s.toUpperCase().trim()))
          ),
        })),
        quarters: (kqkd?.quarters || []).map((q: string) => formatQuarterLabel(q)),
        revenueHistory: kqkd?.revenue || [],
        lnstHistory: kqkd?.lnst || [],
      })
    }
  }

  // Sắp xếp mặc định theo vốn hóa giảm dần
  sectors.sort((a, b) => b.marketCap - a.marketCap)

  // 3. Biểu đồ tròn Vốn hóa (Top 8 + Khác)
  const topCap = sectors.slice(0, 8)
  const otherCapSum = sectors.slice(8).reduce((acc, cur) => acc + cur.marketCap, 0)
  const marketCapPie: PieChartItem[] = topCap.map((s) => ({
    name: s.name,
    code: s.code,
    value: Math.round(s.marketCap),
    percent: parseFloat(s.marketCapRatio.toFixed(1)),
    formattedValue: formatBillionVnd(s.marketCap),
    color: SECTOR_COLORS[s.code] || '#94A3B8',
  }))
  if (otherCapSum > 0 && totalMarketCap > 0) {
    marketCapPie.push({
      name: 'Các ngành khác',
      code: 'other',
      value: Math.round(otherCapSum),
      percent: parseFloat(((otherCapSum / totalMarketCap) * 100).toFixed(1)),
      formattedValue: formatBillionVnd(otherCapSum),
      color: SECTOR_COLORS.other,
    })
  }

  // 4. Biểu đồ tròn LNST (Chỉ lấy các ngành có LNST > 0, Top 8 + Khác)
  const positiveLnstSectors = [...sectors].filter((s) => s.lnst > 0).sort((a, b) => b.lnst - a.lnst)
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

  // 5. Danh sách tất cả cổ phiếu từ manifest + chỉ số thực tế phục vụ loại trừ động
  let allStocks: Array<{ symbol: string; name: string }> = []
  const manifestMap = new Map<string, any>()
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
      if (Array.isArray(manifest.items)) {
        for (const item of manifest.items) {
          const sym = String(item.t || '').toUpperCase().trim()
          if (sym) {
            manifestMap.set(sym, item)
            allStocks.push({ symbol: sym, name: item.n || '' })
          }
        }
      }
    } catch {}
  }
  if (!allStocks.length && hierarchy.all_symbols) {
    allStocks = (hierarchy.all_symbols || []).map((s: string) => ({
      symbol: s.toUpperCase(),
      name: s,
    }))
  }

  const kqkdMap = loadLatestQuarterKqkdMap(financialsDbPath, latestQuarterIso)
  const stockMetrics: Record<string, CompactStockMetric> = {}

  for (const [sym, m] of manifestMap.entries()) {
    const cap = typeof m.cap === 'number' && Number.isFinite(m.cap) ? Math.round(m.cap) : 0
    const pe =
      typeof m.pe === 'number' && Number.isFinite(m.pe) && m.pe > 0 && m.pe < 5000
        ? Math.round(m.pe * 100) / 100
        : null
    const pb =
      typeof m.pb === 'number' && Number.isFinite(m.pb) && m.pb > 0 && m.pb < 500
        ? Math.round(m.pb * 100) / 100
        : null
    const kq = kqkdMap.get(sym)
    const l2Code = symbolToL2Code.get(sym) || ''

    if (cap > 0 || (kq && (kq.rev !== 0 || kq.lnst !== 0))) {
      stockMetrics[sym] = [cap, pe, pb, kq?.rev ?? 0, kq?.lnst ?? 0, l2Code]
    }
  }

  // 6. Đọc sector_stocks.json để map danh sách cổ phiếu theo từng ngành định giá (loại mã hủy niêm yết & trùng lặp)
  const sectorStocksMap = new Map<string, string[]>()
  if (fs.existsSync(sectorStocksPath)) {
    try {
      const ssData = JSON.parse(fs.readFileSync(sectorStocksPath, 'utf-8'))
      if (Array.isArray(ssData.sectors)) {
        for (const sec of ssData.sectors) {
          if (sec.key && Array.isArray(sec.stocks)) {
            const uniqueActive = Array.from(
              new Set(
                (sec.stocks as string[])
                  .map((sym) => String(sym).toUpperCase().trim())
                  .filter((sym) => manifestMap.has(sym))
              )
            )
            sectorStocksMap.set(sec.key, uniqueActive)
          }
        }
      }
    } catch {}
  }

  // 7. Đọc sector_valuation_overview.json (Tab Định giá) & gán danh sách cổ phiếu đang niêm yết
  let valuationOverview: SectorValuationItem[] = []
  if (fs.existsSync(valPath)) {
    try {
      const valData = JSON.parse(fs.readFileSync(valPath, 'utf-8'))
      const rawSectors = valData.sectors || []
      valuationOverview = rawSectors.map((s: SectorValuationItem) => {
        const stocks = sectorStocksMap.get(s.key) || []
        const stockDetails = stocks.map((sym: string) => {
          const m = manifestMap.get(sym)
          return {
            symbol: sym,
            name: m?.n || sym,
            marketCap: m?.cap ?? null,
            pe: m?.pe ?? null,
            pb: m?.pb ?? null,
            price: m?.px ?? null,
            roe: m?.roe ?? null,
          }
        })
        stockDetails.sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0))

        return {
          ...s,
          stock_count: stockDetails.length > 0 ? stockDetails.length : s.stock_count,
          stocks,
          stockDetails,
        }
      })
    } catch {}
  }

  const result: IndustryFullData = {
    summary: marketSummary,
    sectors,
    marketCapPie,
    lnstPie,
    valuationOverview,
    generatedAt: summary.generated_at || new Date().toISOString(),
    allStocks,
    stockMetrics,
  }

  cachedIndustryFullData = result
  cachedMtimeKey = mtimeKey
  return result
}
