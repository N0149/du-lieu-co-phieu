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

interface StockKqkdSummary {
  rev: number
  lnst: number
  npmTtm: number | null // LNST 4 quý gần nhất (tỷ đồng) phục vụ fallback P/E, ROE cho nhóm Bảo hiểm
  equityQ: number | null // Vốn chủ sở hữu quý gần nhất (tỷ đồng)
}

/**
 * Xác định kỳ báo cáo đầy đủ gần nhất từ market.json.
 * Nếu kỳ cuối cùng chỉ mới có số ít doanh nghiệp nộp sớm (doanh thu < 40% trung bình 4 quý liền trước),
 * tự động lùi về kỳ liền trước để toàn bộ 19 ngành và chức năng loại trừ cổ phiếu so sánh đồng nhất cùng 1 quý.
 */
function resolveCompleteMarketQuarter(marketKqkd: {
  quarters?: string[]
  revenue?: number[]
  lnst?: number[]
}): { quarterIdx: number; quarterIso: string; partialQuarterIso: string | null } {
  const quarters = Array.isArray(marketKqkd.quarters) ? marketKqkd.quarters : []
  const revenues = Array.isArray(marketKqkd.revenue) ? marketKqkd.revenue : []
  if (quarters.length === 0) {
    return { quarterIdx: -1, quarterIso: '', partialQuarterIso: null }
  }

  let idx = quarters.length - 1
  let partialQuarterIso: string | null = null

  while (idx > 0) {
    const currRev = Number(revenues[idx]) || 0
    const prevVals: number[] = []
    for (let j = Math.max(0, idx - 4); j < idx; j++) {
      const v = Number(revenues[j])
      if (Number.isFinite(v) && v > 0) prevVals.push(v)
    }
    const prevAvg =
      prevVals.length > 0 ? prevVals.reduce((acc, v) => acc + v, 0) / prevVals.length : 0

    if (prevAvg > 0 && currRev < prevAvg * 0.4) {
      if (!partialQuarterIso) partialQuarterIso = quarters[idx]
      idx--
    } else {
      break
    }
  }

  return {
    quarterIdx: idx,
    quarterIso: quarters[idx] || '',
    partialQuarterIso,
  }
}

/**
 * Đọc Doanh thu & LNST quý chuẩn (tỷ đồng) + LNST TTM & VCSH cho tất cả mã từ financial_statements.db
 * để tính loại trừ chính xác cho bất kỳ cổ phiếu nào và fallback P/E, ROE cho nhóm Bảo hiểm.
 */
function loadLatestQuarterKqkdMap(
  dbPath: string,
  targetQuarterIso: string,
  precompiledPath?: string
): Map<string, StockKqkdSummary> {
  const result = new Map<string, StockKqkdSummary>()

  // Fast-path (< 2ms): đọc file biên dịch sẵn stock_kqkd_latest.json nếu mới hơn hoặc cùng kỳ DB và đã có đủ 4 trường
  if (precompiledPath && fs.existsSync(precompiledPath)) {
    try {
      const dbMtime = safeMtime(dbPath)
      const jsonMtime = safeMtime(precompiledPath)
      if (!dbMtime || jsonMtime >= dbMtime) {
        const parsed = JSON.parse(fs.readFileSync(precompiledPath, 'utf-8'))
        const mapObj = parsed?.items && typeof parsed.items === 'object' ? parsed.items : parsed
        if (
          mapObj &&
          parsed?.version === 2 &&
          (!parsed?.quarter || !targetQuarterIso || parsed.quarter === targetQuarterIso)
        ) {
          for (const [sym, val] of Object.entries(mapObj)) {
            if (Array.isArray(val) && val.length >= 4) {
              result.set(sym.toUpperCase(), {
                rev: Number(val[0]) || 0,
                lnst: Number(val[1]) || 0,
                npmTtm: typeof val[2] === 'number' && Number.isFinite(val[2]) ? val[2] : null,
                equityQ: typeof val[3] === 'number' && Number.isFinite(val[3]) ? val[3] : null,
              })
            }
          }
          if (result.size > 0) return result
        }
      }
    } catch {}
  }

  if (!fs.existsSync(dbPath)) return result

  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(dbPath, { open: true, readOnly: true })
    const rows = db
      .prepare("SELECT symbol, fiscal_dates, cdkt, kqkd FROM financial_statements WHERE period_type = 'quarter'")
      .all() as Array<{ symbol: string; fiscal_dates: string; cdkt: string; kqkd: string }>

    for (const row of rows) {
      const sym = String(row.symbol || '').toUpperCase().trim()
      if (!sym) continue
      try {
        const dates: string[] = JSON.parse(row.fiscal_dates)
        if (!Array.isArray(dates) || dates.length === 0) continue

        // Ưu tiên đúng kỳ chuẩn của ngành; nếu thiếu thì chọn kỳ gần nhất <= targetQuarterIso (không lấy kỳ nộp dở tương lai)
        let dateIdx = targetQuarterIso ? dates.lastIndexOf(targetQuarterIso) : -1
        if (dateIdx < 0 && targetQuarterIso) {
          for (let i = dates.length - 1; i >= 0; i--) {
            if (dates[i] <= targetQuarterIso) {
              dateIdx = i
              break
            }
          }
        }
        if (dateIdx < 0) dateIdx = dates.length - 1

        const kqkd: any[][] = JSON.parse(row.kqkd || '[]')
        if (!Array.isArray(kqkd)) continue

        // Giá trị trong mảng hàng nằm ở offset (r.length - dates.length + dateIdx)
        const extractValAt = (r: any[], dIdx: number): number | null => {
          const offset = r.length - dates.length
          const idx = offset + dIdx
          if (idx < 0 || idx >= r.length) return null
          const v = Number(r[idx])
          return Number.isFinite(v) ? v / 1e9 : null
        }

        const extractLatestTtm = (r: any[]): number | null => {
          const nums: number[] = []
          for (let i = r.length - 1; i >= 3; i--) {
            const v = Number(r[i])
            if (typeof r[i] === 'number' && Number.isFinite(v)) {
              nums.push(v / 1e9)
              if (nums.length === 4) break
            }
          }
          if (nums.length < 4) return null
          return Math.round(nums.reduce((a, b) => a + b, 0) * 10) / 10
        }

        let rev: number | null = null
        let revPriority = 99
        let lnst: number | null = null
        let lnstPriority = 99
        let npmTtm: number | null = null
        let npmTtmPriority = 99

        for (const r of kqkd) {
          if (!Array.isArray(r) || r.length < dates.length) continue
          const label = String(r[0] || '').trim().toLowerCase()
          if (!label) continue

          if (label === 'doanh thu thuần về bán hàng và cung cấp dịch vụ') {
            const v = extractValAt(r, dateIdx)
            if (v !== null && revPriority > 1) {
              rev = v
              revPriority = 1
            }
          } else if (label === 'tổng thu nhập hoạt động') {
            const v = extractValAt(r, dateIdx)
            if (v !== null && revPriority > 2) {
              rev = v
              revPriority = 2
            }
          } else if (
            label === 'doanh thu thuần về hoạt động kinh doanh' ||
            label === 'doanh thu hoạt động' ||
            label === 'doanh thu thuần từ hoạt động kinh doanh bảo hiểm'
          ) {
            const v = extractValAt(r, dateIdx)
            if (v !== null && revPriority > 3) {
              rev = v
              revPriority = 3
            }
          } else if (label.startsWith('doanh thu thuần') && revPriority > 4) {
            const v = extractValAt(r, dateIdx)
            if (v !== null) {
              rev = v
              revPriority = 4
            }
          }

          if (label === 'lợi nhuận sau thuế thu nhập doanh nghiệp') {
            const v = extractValAt(r, dateIdx)
            if (v !== null && lnstPriority > 1) {
              lnst = v
              lnstPriority = 1
            }
            const ttm = extractLatestTtm(r)
            if (ttm !== null && npmTtmPriority > 2) {
              npmTtm = ttm
              npmTtmPriority = 2
            }
          } else if (label === 'lợi nhuận sau thuế của cổ đông công ty mẹ') {
            const v = extractValAt(r, dateIdx)
            if (v !== null && lnstPriority > 2) {
              lnst = v
              lnstPriority = 2
            }
            const ttm = extractLatestTtm(r)
            if (ttm !== null && npmTtmPriority > 1) {
              npmTtm = ttm
              npmTtmPriority = 1
            }
          }
        }

        // Lấy VCSH quý gần nhất từ cdkt để tính fallback ROE khi manifest thiếu (nhóm Bảo hiểm)
        let equityQ: number | null = null
        try {
          const cdkt: any[][] = JSON.parse(row.cdkt || '[]')
          if (Array.isArray(cdkt)) {
            for (const r of cdkt) {
              if (!Array.isArray(r) || r.length < 4) continue
              const label = String(r[0] || '').trim().toLowerCase()
              if (label === 'vốn chủ sở hữu' || label === 'nguồn vốn chủ sở hữu' || label === 'vốn và các quỹ') {
                for (let i = r.length - 1; i >= 3; i--) {
                  if (typeof r[i] === 'number' && Number.isFinite(r[i])) {
                    equityQ = Math.round((r[i] / 1e9) * 10) / 10
                    break
                  }
                }
                if (equityQ !== null) break
              }
            }
          }
        } catch {}

        if (rev !== null || lnst !== null || npmTtm !== null) {
          result.set(sym, {
            rev: rev !== null ? Math.round(rev * 10) / 10 : 0,
            lnst: lnst !== null ? Math.round(lnst * 10) / 10 : 0,
            npmTtm,
            equityQ,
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
  const precompiledKqkdPath = path.join(dir, 'stock_kqkd_latest.json')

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
    safeMtime(precompiledKqkdPath),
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

  // Đọc danh sách cổ phiếu đang niêm yết (chỉ giữ mã đang giao dịch active, loại mã delisted/suspended)
  // để đồng bộ 100% cùng ngày giao dịch giữa Cơ cấu ngành, Loại trừ mã và Bộ lọc
  let allStocks: Array<{ symbol: string; name: string }> = []
  const manifestMap = new Map<string, any>()
  let manifestAsof: string | null = null
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
      if (typeof manifest.asof === 'string' && manifest.asof.trim()) {
        manifestAsof = manifest.asof.trim()
      }
      if (Array.isArray(manifest.items)) {
        for (const item of manifest.items) {
          const sym = String(item.t || '').toUpperCase().trim()
          if (!sym) continue
          if (item.st && item.st !== 'active') continue
          manifestMap.set(sym, item)
          allStocks.push({ symbol: sym, name: item.n || '' })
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

  // Xác định kỳ báo cáo đầy đủ gần nhất (tránh lỗi kỳ mới nộp dở vài mã như Q4 làm lệch tỷ trọng & loại trừ)
  const {
    quarterIdx: latestQuarterIdx,
    quarterIso: latestQuarterIso,
    partialQuarterIso,
  } = resolveCompleteMarketQuarter(marketKqkd)
  const latestRev = latestQuarterIdx >= 0 ? (marketKqkd.revenue?.[latestQuarterIdx] ?? 0) : 0
  const latestLnst = latestQuarterIdx >= 0 ? (marketKqkd.lnst?.[latestQuarterIdx] ?? 0) : 0
  const latestRevYoy = latestQuarterIdx >= 0 ? (marketKqkd.revenueYoy?.[latestQuarterIdx] ?? null) : null
  const latestLnstYoy = latestQuarterIdx >= 0 ? (marketKqkd.lnstYoy?.[latestQuarterIdx] ?? null) : null

  // Nạp sớm KQKD quý chuẩn & LNST TTM/VCSH từng mã (< 2ms từ stock_kqkd_latest.json v2)
  // phục vụ cả fallback P/E, ROE cho nhóm Bảo hiểm lẫn tính loại trừ động
  const kqkdMap = loadLatestQuarterKqkdMap(financialsDbPath, latestQuarterIso, precompiledKqkdPath)

  const resolveEffectivePe = (sym: string, m: any): number | null => {
    if (typeof m?.pe === 'number' && Number.isFinite(m.pe) && m.pe > 0 && m.pe < 5000) {
      return Math.round(m.pe * 100) / 100
    }
    const cap = typeof m?.cap === 'number' && Number.isFinite(m.cap) && m.cap > 0 ? m.cap : 0
    const npmTtm = kqkdMap.get(sym)?.npmTtm ?? null
    if (cap > 0 && npmTtm != null && npmTtm > 0) {
      const calcPe = cap / npmTtm
      if (Number.isFinite(calcPe) && calcPe > 0 && calcPe <= 500) {
        return Math.round(calcPe * 100) / 100
      }
    }
    return null
  }

  const resolveEffectiveRoe = (sym: string, m: any): number | null => {
    if (typeof m?.roe === 'number' && Number.isFinite(m.roe) && Math.abs(m.roe) <= 200) {
      return Math.round(m.roe * 10) / 10
    }
    const kq = kqkdMap.get(sym)
    if (kq?.npmTtm != null && kq?.equityQ != null && kq.equityQ > 0) {
      const calcRoe = (kq.npmTtm / kq.equityQ) * 100
      if (Number.isFinite(calcRoe) && Math.abs(calcRoe) <= 200) {
        return Math.round(calcRoe * 10) / 10
      }
    }
    return null
  }

  // 2. Xử lý từng ngành L2, đồng bộ vốn hóa & P/E, P/B Harmonic theo ngày mới nhất của manifest
  const sectors: SectorL2Item[] = []
  const symbolToL2Code = new Map<string, string>()
  let liveMarketCapSum = 0
  let liveMarketPeG = 0
  let liveMarketPeQ = 0
  let liveMarketPbD = 0
  let liveMarketPbM = 0
  let liveActiveTrackedCount = 0

  for (const l1 of hierarchy.level1 || []) {
    for (const l2 of l1.level2 || []) {
      const sum = summary.l2_sectors?.[l2.code] || {}
      let kqkd: any = null
      const kqkdFile = path.join(dir, 'kqkd', `${l2.code}.json`)
      if (fs.existsSync(kqkdFile)) {
        try {
          kqkd = JSON.parse(fs.readFileSync(kqkdFile, 'utf-8'))
        } catch {}
      }

      // Đồng bộ kỳ KQKD của ngành đúng theo latestQuarterIso (cắt bỏ kỳ nộp dở nếu có để biểu đồ & tỷ trọng nhất quán)
      const rawQuarters: string[] = Array.isArray(kqkd?.quarters) ? kqkd.quarters : []
      let secQIdx = latestQuarterIso ? rawQuarters.lastIndexOf(latestQuarterIso) : rawQuarters.length - 1
      if (secQIdx < 0 && latestQuarterIso) {
        for (let i = rawQuarters.length - 1; i >= 0; i--) {
          if (rawQuarters[i] <= latestQuarterIso) {
            secQIdx = i
            break
          }
        }
      }
      const sliceEnd = secQIdx >= 0 ? secQIdx + 1 : rawQuarters.length
      const alignedQuarters = rawQuarters.slice(0, sliceEnd)
      const alignedRevHistory: number[] = (kqkd?.revenue || []).slice(0, sliceEnd)
      const alignedLnstHistory: number[] = (kqkd?.lnst || []).slice(0, sliceEnd)

      const rev = secQIdx >= 0 ? (kqkd?.revenue?.[secQIdx] ?? 0) : 0
      const lnst = secQIdx >= 0 ? (kqkd?.lnst?.[secQIdx] ?? 0) : 0
      const revYoy = secQIdx >= 0 ? (kqkd?.revenueYoy?.[secQIdx] ?? null) : null
      const lnstYoy = secQIdx >= 0 ? (kqkd?.lnstYoy?.[secQIdx] ?? null) : null

      const rawAllSymbols: string[] = Array.from(
        new Set(
          (l2.all_symbols || (l2.level4 || []).flatMap((l4: any) => l4.symbols || [])).map(
            (s: string) => s.toUpperCase().trim()
          )
        )
      )
      // Chỉ giữ cổ phiếu đang niêm yết active trong manifest (loại 367 mã hủy niêm yết/link chết)
      const activeSymbols =
        manifestMap.size > 0 ? rawAllSymbols.filter((sym) => manifestMap.has(sym)) : rawAllSymbols
      const allSymbols = activeSymbols.length > 0 ? activeSymbols : rawAllSymbols

      let secCap = 0
      let secPeG = 0
      let secPeQ = 0
      let secPbD = 0
      let secPbM = 0
      let secActiveCount = 0

      for (const sym of allSymbols) {
        symbolToL2Code.set(sym, l2.code)
        const m = manifestMap.get(sym)
        if (!m) continue
        secActiveCount++
        const cap = typeof m.cap === 'number' && Number.isFinite(m.cap) && m.cap > 0 ? m.cap : 0
        if (cap > 0) {
          secCap += cap
          const effPe = resolveEffectivePe(sym, m)
          if (effPe != null && effPe > 0 && effPe < 5000) {
            secPeG += cap
            secPeQ += cap / effPe
          }
          if (typeof m.pb === 'number' && Number.isFinite(m.pb) && m.pb > 0 && m.pb < 500) {
            secPbD += cap
            secPbM += cap / m.pb
          }
        }
      }

      // Ưu tiên số liệu live từ manifest + fallback BCTC; fallback sang summary nếu sector không có mã trong manifest
      const useLive = secCap > 0
      const marketCap = useLive ? Math.round(secCap) : (sum.market_cap_bn ?? 0)
      const pe = useLive && secPeQ > 0 ? parseFloat((secPeG / secPeQ).toFixed(2)) : (sum.pe ?? null)
      const pb = useLive && secPbM > 0 ? parseFloat((secPbD / secPbM).toFixed(2)) : (sum.pb ?? null)

      liveMarketCapSum += marketCap
      if (useLive) {
        liveMarketPeG += secPeG
        liveMarketPeQ += secPeQ
        liveMarketPbD += secPbD
        liveMarketPbM += secPbM
        liveActiveTrackedCount += secActiveCount
      } else if (marketCap > 0) {
        if (pe != null && pe > 0) {
          liveMarketPeG += marketCap
          liveMarketPeQ += marketCap / pe
        }
        if (pb != null && pb > 0) {
          liveMarketPbD += marketCap
          liveMarketPbM += marketCap / pb
        }
        liveActiveTrackedCount += sum.data_count || sum.symbol_count || allSymbols.length
      }

      const symbolCount = secActiveCount > 0 ? secActiveCount : allSymbols.length
      const activeLevel4 = (l2.level4 || [])
        .map((l4: any) => {
          const syms = Array.from(
            new Set((l4.symbols || []).map((s: string) => s.toUpperCase().trim()))
          ) as string[]
          const filtered = manifestMap.size > 0 ? syms.filter((sym) => manifestMap.has(sym)) : syms
          return {
            code: l4.code,
            name_vi: l4.name_vi,
            symbols: filtered,
          }
        })
        .filter((l4: { symbols: string[] }) => l4.symbols.length > 0)

      sectors.push({
        code: l2.code,
        name: l2.name_vi,
        l1Code: l1.code,
        l1Name: l1.name_vi,
        symbolCount,
        marketCap,
        marketCapRatio: 0, // Sẽ tính lại sau khi có tổng vốn hóa live toàn thị trường
        revenue: rev,
        lnst,
        lnstRatio: latestLnst > 0 && lnst > 0 ? (lnst / latestLnst) * 100 : 0,
        pe,
        pb,
        peCap: useLive ? Math.round(secPeG) : marketCap,
        pbCap: useLive ? Math.round(secPbD) : marketCap,
        revenueYoy: revYoy,
        lnstYoy: lnstYoy,
        allSymbols,
        level4: activeLevel4,
        quarters: alignedQuarters.map((q: string) => formatQuarterLabel(q)),
        revenueHistory: alignedRevHistory,
        lnstHistory: alignedLnstHistory,
      })
    }
  }

  const totalMarketCap = liveMarketCapSum > 0 ? Math.round(liveMarketCapSum) : (summary.market?.market_cap_bn ?? 0)
  const marketPe = liveMarketPeQ > 0 ? parseFloat((liveMarketPeG / liveMarketPeQ).toFixed(2)) : (summary.market?.pe ?? 0)
  const marketPb = liveMarketPbM > 0 ? parseFloat((liveMarketPbD / liveMarketPbM).toFixed(2)) : (summary.market?.pb ?? 0)

  for (const s of sectors) {
    s.marketCapRatio = totalMarketCap > 0 ? (s.marketCap / totalMarketCap) * 100 : 0
  }

  const totalListedSymbols = manifestMap.size > 0 ? manifestMap.size : (hierarchy.total_symbols ?? 1567)
  const trackedSymbols = Math.min(
    liveActiveTrackedCount > 0 ? liveActiveTrackedCount : (summary.market?.data_count ?? 1477),
    totalListedSymbols
  )

  const marketSummary: MarketSummary = {
    marketCap: totalMarketCap,
    pe: marketPe,
    pb: marketPb,
    revenue: latestRev,
    lnst: latestLnst,
    revenueYoy: latestRevYoy,
    lnstYoy: latestLnstYoy,
    totalSymbols: totalListedSymbols,
    trackedSymbols,
    latestQuarter: formatQuarterLabel(latestQuarterIso),
    partialQuarter: partialQuarterIso ? formatQuarterLabel(partialQuarterIso) : null,
    roe: summary.market?.roe ?? null,
    roa: summary.market?.roa ?? null,
    grossMargin: summary.market?.gross_margin ?? null,
    netMargin:
      latestRev > 0
        ? parseFloat(((latestLnst / latestRev) * 100).toFixed(2))
        : (summary.market?.net_margin ?? null),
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

  // 5. Chỉ số thực tế từng mã phục vụ loại trừ động (đồng bộ cùng kỳ & fallback P/E nhóm Bảo hiểm)
  const stockMetrics: Record<string, CompactStockMetric> = {}

  for (const [sym, m] of manifestMap.entries()) {
    const cap = typeof m.cap === 'number' && Number.isFinite(m.cap) ? Math.round(m.cap) : 0
    const pe = resolveEffectivePe(sym, m)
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
            pe: resolveEffectivePe(sym, m),
            pb: m?.pb ?? null,
            price: m?.px ?? null,
            roe: resolveEffectiveRoe(sym, m),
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

  // Chọn mốc ngày mới hơn giữa manifest (vốn hóa/PE/PB live) và summary.generated_at
  const manifestIso = manifestAsof ? `${manifestAsof}T15:00:00+07:00` : null
  const summaryIso = summary.generated_at || null
  const generatedAt =
    manifestIso && (!summaryIso || Date.parse(manifestIso) > Date.parse(summaryIso))
      ? manifestIso
      : summaryIso || new Date().toISOString()

  const result: IndustryFullData = {
    summary: marketSummary,
    sectors,
    marketCapPie,
    lnstPie,
    valuationOverview,
    generatedAt,
    allStocks,
    stockMetrics,
  }

  cachedIndustryFullData = result
  cachedMtimeKey = mtimeKey
  return result
}

/**
 * Phiên bản SSR tinh gọn cho /nganh: lược bỏ allStocks (~118KB), stockMetrics (~60KB)
 * và valuationOverview[].stockDetails (~83KB) — nạp lười qua /api/industry/meta khi người dùng dùng Loại trừ hoặc Tab Định giá.
 */
export async function getIndustrySsrData(): Promise<IndustryFullData> {
  const full = await getIndustryFullData()
  return {
    summary: full.summary,
    sectors: full.sectors,
    marketCapPie: full.marketCapPie,
    lnstPie: full.lnstPie,
    generatedAt: full.generatedAt,
    valuationOverview: full.valuationOverview.map(({ stockDetails: _omit, ...rest }) => rest),
  }
}

export async function getIndustryMetaData() {
  const full = await getIndustryFullData()
  const valuationStockDetails: Record<string, NonNullable<SectorValuationItem['stockDetails']>> = {}
  for (const s of full.valuationOverview) {
    if (s.stockDetails && s.stockDetails.length > 0) {
      valuationStockDetails[s.key] = s.stockDetails
    }
  }
  return {
    allStocks: full.allStocks || [],
    stockMetrics: full.stockMetrics || {},
    valuationStockDetails,
    generatedAt: full.generatedAt,
  }
}
