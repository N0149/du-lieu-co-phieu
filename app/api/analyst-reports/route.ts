import fs from 'node:fs'
import path from 'node:path'
import { getReadOnlyDb } from '@/lib/sqlite-cache'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { getAnalystReportStats, readWidataReportJson } from '@/lib/analyst-reports-stats'
import {
  computeAnalystConsensus,
  deduplicateCompanyReports,
  normalizeCompanyReportSource,
  normalizeIndustrySectorName,
  sanitizeExternalReportUrl,
  type AnalystConsensusSummary,
  type CompanyReportItem,
} from '@/lib/company-reports-service'
import { getAllStocks, getStockByTicker, removeVietnameseAccents } from '@/lib/longlivestock'
import { getLocalSsiQuote } from '@/lib/ssi-market-sync'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'

export const dynamic = 'force-dynamic'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const COMPANY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports.db')
const COMPANY_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports_snapshot.json')
const INDUSTRY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'industry_reports.db')
const INDUSTRY_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'industry_reports_snapshot.json')

const CANONICAL_RECOMMENDATIONS = [
  'MUA',
  'KHẢ QUAN',
  'TĂNG TỶ TRỌNG',
  'TÍCH LŨY',
  'TRUNG LẬP / NẮM GIỮ',
  'THEO DÕI',
  'BÁN / GIẢM TỶ TRỌNG',
] as const

const REC_GROUP_VARIANTS: Record<string, string[]> = {
  MUA: ['MUA', 'MUA MẠNH', 'BUY', 'OUTPERFORM', 'OUTOERFORM', 'CHỜ MUA'],
  'KHẢ QUAN': ['KHẢ QUAN', 'TÍCH CỰC'],
  'TĂNG TỶ TRỌNG': ['TĂNG TỶ TRỌNG', 'ACCUMULATE'],
  'TÍCH LŨY': ['TÍCH LŨY', 'TÍCH LUỸ', 'TÍCH LỦY'],
  'TRUNG LẬP / NẮM GIỮ': ['TRUNG LẬP', 'NẮM GIỮ', 'GIỮ', 'PHÙ HỢP THỊ TRƯỜNG', 'NEUTRAL', 'HOLD'],
  'THEO DÕI': ['THEO DÕI', 'THĂM DÒ', 'QUAN SÁT'],
  'BÁN / GIẢM TỶ TRỌNG': ['BÁN', 'GIẢM TỶ TRỌNG', 'KÉM KHẢ QUAN', 'UNDERPERFORM', 'SELL'],
}

function parseSafeInt(raw: string | null, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(raw || '', 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function normalizeSearchText(str: string | null | undefined): string {
  if (!str) return ''
  return removeVietnameseAccents(String(str)).toLowerCase().trim()
}

function buildTickerPriceLookup(): Map<string, number> {
  const map = new Map<string, number>()
  for (const s of getAllStocks()) {
    const sym = s.t.toUpperCase()
    const ssi = getLocalSsiQuote(sym)
    if (ssi?.price && ssi.price > 0) {
      map.set(sym, ssi.price)
    } else if (s.px != null && s.px > 0) {
      map.set(sym, Math.round(s.px * 1000))
    }
  }
  return map
}

function calcSafeUpsidePct(targetPrice: number | null | undefined, currentPriceVnd: number | null | undefined): number | null {
  if (!targetPrice || targetPrice <= 0 || !currentPriceVnd || currentPriceVnd <= 0) return null
  const pct = ((targetPrice - currentPriceVnd) / currentPriceVnd) * 100
  if (!Number.isFinite(pct) || Math.abs(pct) > 500) return null
  return Math.round(pct * 10) / 10
}

function matchesRecommendationGroup(rawRec: string | null | undefined, selectedGroup: string): boolean {
  const upper = (rawRec || '').trim().toUpperCase()
  if (!upper) return false
  const variants = REC_GROUP_VARIANTS[selectedGroup]
  if (!variants) return upper === selectedGroup.toUpperCase()
  if (variants.includes(upper)) return true
  if (selectedGroup === 'MUA' && upper.startsWith('MUA ')) return true
  return false
}

// ─────────────────────────────────────────────────────────────────────────────
// In-memory mtime-validated cache cho kho Báo cáo Doanh nghiệp & Ngành
// Giúp: (1) khử trùng lặp nhất quán toàn trang /bao-cao, (2) tìm kiếm tiếng Việt
// không phân biệt dấu & hoa/thường chính xác 100%, (3) phản hồi < 1ms/request.
// ─────────────────────────────────────────────────────────────────────────────
interface IndexedCompanyReport {
  item: CompanyReportItem
  searchBlob: string
  symbolUpper: string
  sourceUpper: string
}

interface CompanyCacheEntry {
  mtimeMs: number
  loadedAt: number
  rows: IndexedCompanyReport[]
  bySymbol: Map<string, CompanyReportItem[]>
  availableSources: string[]
}

interface IndustryReportRecord {
  id: string
  title: string
  slug: string
  source: string
  date: string
  displayDate: string
  pageCount: number
  description: string
  downloadUrl: string
  thumbnailUrl: string
  sectorName: string
}

interface IndexedIndustryReport {
  item: IndustryReportRecord
  searchBlob: string
}

interface IndustryCacheEntry {
  mtimeMs: number
  loadedAt: number
  rows: IndexedIndustryReport[]
  availableSources: string[]
  availableSectors: string[]
  sectorCounts: Record<string, number>
}

const CACHE_CHECK_MS = 15_000
let companyCache: CompanyCacheEntry | null = null
let industryCache: IndustryCacheEntry | null = null

function getFileMtimeMs(filePath: string): number {
  try {
    return fs.existsSync(/*turbopackIgnore: true*/ filePath) ? fs.statSync(/*turbopackIgnore: true*/ filePath).mtimeMs : 0
  } catch {
    return 0
  }
}

function getCachedCompanyReports(): CompanyCacheEntry {
  const now = Date.now()
  if (companyCache && now - companyCache.loadedAt < CACHE_CHECK_MS) {
    return companyCache
  }

  const dbMtime = getFileMtimeMs(COMPANY_DB_PATH)
  const snapMtime = getFileMtimeMs(COMPANY_SNAPSHOT_PATH)
  const effectiveMtime = dbMtime || snapMtime

  if (companyCache && companyCache.mtimeMs === effectiveMtime && effectiveMtime > 0) {
    companyCache.loadedAt = now
    return companyCache
  }

  let rawItems: CompanyReportItem[] = []
  const db = getReadOnlyDb(COMPANY_DB_PATH)
  if (db) {
    try {
      rawItems = db
        .prepare(
          `
          SELECT id, symbol, title, slug, source, date, display_date as displayDate,
                 recommendation, target_price as targetPrice, page_count as pageCount,
                 description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
          FROM company_reports
          ORDER BY date DESC, id DESC
        `,
        )
        .all() as unknown as CompanyReportItem[]
    } catch (err) {
      console.warn('[AnalystReports] SQLite read error, falling back to JSON snapshot:', err)
    }
  }

  if (rawItems.length === 0) {
    rawItems = readLiveJsonFile<CompanyReportItem[]>(COMPANY_SNAPSHOT_PATH, [], 60_000)
  }

  const deduped = deduplicateCompanyReports(rawItems)
  const bySymbol = new Map<string, CompanyReportItem[]>()
  const sourceSet = new Set<string>()
  const rows: IndexedCompanyReport[] = []

  for (const r of deduped) {
    const sym = (r.symbol || '').toUpperCase().trim()
    const normSrc = normalizeCompanyReportSource(r.source)
    const safeUrl = sanitizeExternalReportUrl(r.downloadUrl, r.slug)
    if (!safeUrl) continue
    const cleanItem: CompanyReportItem = {
      ...r,
      symbol: sym,
      source: normSrc,
      downloadUrl: safeUrl,
    }

    if (normSrc) sourceSet.add(normSrc)
    const symBucket = bySymbol.get(sym)
    if (symBucket) symBucket.push(cleanItem)
    else bySymbol.set(sym, [cleanItem])

    rows.push({
      item: cleanItem,
      symbolUpper: sym,
      sourceUpper: normSrc.toUpperCase(),
      searchBlob: normalizeSearchText(`${sym} ${cleanItem.title} ${cleanItem.description} ${normSrc}`),
    })
  }

  const availableSources = Array.from(sourceSet).sort((a, b) => a.localeCompare(b, 'vi'))
  companyCache = {
    mtimeMs: effectiveMtime,
    loadedAt: now,
    rows,
    bySymbol,
    availableSources,
  }
  return companyCache
}

function getCachedIndustryReports(): IndustryCacheEntry {
  const now = Date.now()
  if (industryCache && now - industryCache.loadedAt < CACHE_CHECK_MS) {
    return industryCache
  }

  const dbMtime = getFileMtimeMs(INDUSTRY_DB_PATH)
  const snapMtime = getFileMtimeMs(INDUSTRY_SNAPSHOT_PATH)
  const effectiveMtime = dbMtime || snapMtime

  if (industryCache && industryCache.mtimeMs === effectiveMtime && effectiveMtime > 0) {
    industryCache.loadedAt = now
    return industryCache
  }

  let rawItems: any[] = []
  const indDb = getReadOnlyDb(INDUSTRY_DB_PATH)
  if (indDb) {
    try {
      rawItems = indDb
        .prepare(
          `
          SELECT id, title, slug, source, date, display_date as displayDate,
                 page_count as pageCount, description, download_url as downloadUrl,
                 thumbnail_url as thumbnailUrl, sector_name as sectorName
          FROM industry_reports
          ORDER BY date DESC, id DESC
        `,
        )
        .all() as any[]
    } catch (err) {
      console.warn('[AnalystReports] Industry SQLite read error, falling back to JSON:', err)
    }
  }

  if (rawItems.length === 0) {
    rawItems = readLiveJsonFile<any[]>(INDUSTRY_SNAPSHOT_PATH, [], 60_000)
  }

  const sectorCounts: Record<string, number> = {}
  const sourceSet = new Set<string>()
  const rows: IndexedIndustryReport[] = []

  for (const r of rawItems) {
    const safeUrl = sanitizeExternalReportUrl(r.downloadUrl || r.download_url, r.slug)
    if (!safeUrl) continue
    const normSrc = normalizeCompanyReportSource(r.source)
    const normSec = normalizeIndustrySectorName(r.sectorName || r.sector_name)
    const item: IndustryReportRecord = {
      id: String(r.id || ''),
      title: String(r.title || '').trim(),
      slug: String(r.slug || ''),
      source: normSrc,
      date: String(r.date || ''),
      displayDate: String(r.displayDate || r.display_date || r.date || ''),
      pageCount: Number(r.pageCount ?? r.page_count) || 0,
      description: String(r.description || ''),
      downloadUrl: safeUrl,
      thumbnailUrl: String(r.thumbnailUrl || r.thumbnail_url || ''),
      sectorName: normSec,
    }
    if (normSrc) sourceSet.add(normSrc)
    if (normSec) sectorCounts[normSec] = (sectorCounts[normSec] || 0) + 1

    rows.push({
      item,
      searchBlob: normalizeSearchText(`${item.title} ${item.description} ${normSec} ${normSrc}`),
    })
  }

  const availableSectors = Object.keys(sectorCounts).sort(
    (a, b) => sectorCounts[b] - sectorCounts[a] || a.localeCompare(b, 'vi'),
  )
  const availableSources = Array.from(sourceSet).sort((a, b) => a.localeCompare(b, 'vi'))

  industryCache = {
    mtimeMs: effectiveMtime,
    loadedAt: now,
    rows,
    availableSources,
    availableSectors,
    sectorCounts,
  }
  return industryCache
}

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
}

export async function GET(request: Request) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:analyst-reports:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return Response.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60' } },
    )
  }

  const { searchParams } = new URL(request.url)
  const type = searchParams.get('type') || 'company'
  const rawSearch = (searchParams.get('search') || '').trim()
  const normSearch = normalizeSearchText(rawSearch)
  const explicitSymbol = (searchParams.get('symbol') || '').trim().toUpperCase()
  const rawSymbolsList = (searchParams.get('symbols') || '').trim()
  const symbolsFilterSet = rawSymbolsList
    ? new Set(
        rawSymbolsList
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))
          .slice(0, 300),
      )
    : null
  const source = (searchParams.get('source') || '').trim()
  const sector = (searchParams.get('sector') || '').trim()
  const category = (searchParams.get('category') || '').trim()
  const recommendation = (searchParams.get('recommendation') || '').trim()
  const daysRaw = searchParams.get('days')
  const daysFilter = daysRaw ? parseSafeInt(daysRaw, 0, 1, 1095) : 0
  const hasTargetOnly = searchParams.get('hasTarget') === '1' || searchParams.get('hasTarget') === 'true'
  const sortMode = searchParams.get('sort') === 'upside' ? 'upside' : 'newest'
  const page = parseSafeInt(searchParams.get('page'), 1, 1, 10000)
  const limit = parseSafeInt(searchParams.get('limit'), 20, 5, 100)
  const offset = (page - 1) * limit

  const cutoffDateIso =
    daysFilter > 0
      ? new Date(Date.now() - daysFilter * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      : ''

  // 1. Thống kê tổng quan số lượng báo cáo các tab
  if (type === 'stats') {
    const stats = getAnalystReportStats()
    return Response.json({ success: true, stats }, { headers: PUBLIC_CACHE_HEADERS })
  }

  // 2. Tab Báo cáo Doanh nghiệp (khử trùng lặp đồng bộ + tìm kiếm tiếng Việt không phân biệt dấu)
  if (type === 'company') {
    const cache = getCachedCompanyReports()
    const availableRecommendations: string[] = [...CANONICAL_RECOMMENDATIONS]

    // Xác định chính xác xem người dùng đang gõ 1 mã CK thực (vd: HPG, FPT, VND, OIL) hay từ khóa văn bản (vd: MUA, KCN, điện)
    let resolvedSymbol = explicitSymbol
    let remainingSearch = normSearch
    if (!resolvedSymbol && !symbolsFilterSet && rawSearch && /^[A-Za-z0-9]{2,5}$/.test(rawSearch)) {
      const candidateUpper = rawSearch.toUpperCase()
      if (cache.bySymbol.has(candidateUpper) || Boolean(getStockByTicker(candidateUpper))) {
        resolvedSymbol = candidateUpper
        remainingSearch = ''
      }
    }

    // 2A. Nhánh lọc theo 1 mã cụ thể (từ /stock/[symbol] hoặc gõ đúng mã CP trên /bao-cao)
    if (resolvedSymbol) {
      let symbolReports = cache.bySymbol.get(resolvedSymbol) || []

      if (symbolReports.length === 0) {
        try {
          const { fetchAndCacheCompanyReports } = await import('@/lib/company-reports-service')
          const liveReports = deduplicateCompanyReports(await fetchAndCacheCompanyReports(resolvedSymbol))
          if (liveReports.length > 0) {
            symbolReports = liveReports
          }
        } catch (err) {
          console.warn(`[AnalystReports] Live fallback failed for ${resolvedSymbol}:`, err)
        }
      }

      const unfilteredTotal = symbolReports.length
      const consensus: AnalystConsensusSummary | null = computeAnalystConsensus(symbolReports)
      const availableSources = Array.from(
        new Set(symbolReports.map((r) => normalizeCompanyReportSource(r.source)).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b, 'vi'))

      let filtered = symbolReports
      if (source && source !== 'all') {
        const targetSrc = normalizeCompanyReportSource(source).toUpperCase()
        filtered = filtered.filter((r) => normalizeCompanyReportSource(r.source).toUpperCase() === targetSrc)
      }
      if (recommendation && recommendation !== 'all') {
        filtered = filtered.filter((r) => matchesRecommendationGroup(r.recommendation, recommendation))
      }
      if (cutoffDateIso) {
        filtered = filtered.filter((r) => (r.date || '') >= cutoffDateIso)
      }
      if (hasTargetOnly) {
        filtered = filtered.filter((r) => r.targetPrice != null && r.targetPrice > 0)
      }
      if (remainingSearch) {
        filtered = filtered.filter((r) =>
          normalizeSearchText(`${r.symbol} ${r.title} ${r.description} ${r.source}`).includes(remainingSearch),
        )
      }

      const priceMap = buildTickerPriceLookup()
      const matchedPriceVnd = priceMap.get(resolvedSymbol) ?? null

      let enriched = filtered.map((r) => ({
        ...r,
        currentPriceVnd: matchedPriceVnd,
        upsidePct: calcSafeUpsidePct(r.targetPrice, matchedPriceVnd),
      }))

      if (sortMode === 'upside') {
        enriched = [...enriched].sort((a, b) => {
          const upA = a.upsidePct ?? -9999
          const upB = b.upsidePct ?? -9999
          if (upB !== upA) return upB - upA
          return (b.date || '').localeCompare(a.date || '')
        })
      }

      const total = enriched.length
      const rows = enriched.slice(offset, offset + limit)

      return Response.json(
        {
          success: true,
          matchedSymbol: resolvedSymbol,
          matchedPriceVnd,
          total,
          unfilteredTotal,
          page,
          limit,
          totalPages: Math.ceil(total / limit) || 1,
          reports: rows,
          availableSources,
          availableRecommendations,
          consensus,
        },
        { headers: PUBLIC_CACHE_HEADERS },
      )
    }

    // 2B. Nhánh tra cứu toàn thị trường (/bao-cao) hoặc theo tập mã Watchlist (?symbols=HPG,FPT,...)
    const targetSrcUpper =
      source && source !== 'all' ? normalizeCompanyReportSource(source).toUpperCase() : ''

    const matched: CompanyReportItem[] = []
    const scopedSources = symbolsFilterSet ? new Set<string>() : null
    for (const entry of cache.rows) {
      if (symbolsFilterSet && !symbolsFilterSet.has(entry.symbolUpper)) continue
      if (scopedSources && entry.item.source) scopedSources.add(entry.item.source)
      if (targetSrcUpper && entry.sourceUpper !== targetSrcUpper) continue
      if (recommendation && recommendation !== 'all' && !matchesRecommendationGroup(entry.item.recommendation, recommendation)) {
        continue
      }
      if (cutoffDateIso && (entry.item.date || '') < cutoffDateIso) continue
      if (hasTargetOnly && !(entry.item.targetPrice != null && entry.item.targetPrice > 0)) continue
      if (normSearch && !entry.searchBlob.includes(normSearch)) continue
      matched.push(entry.item)
    }

    const priceMap = buildTickerPriceLookup()
    let total = matched.length
    let rows: Array<CompanyReportItem & { currentPriceVnd: number | null; upsidePct: number | null }>

    if (sortMode === 'upside') {
      const enrichedAll = matched.map((r) => {
        const px = priceMap.get((r.symbol || '').toUpperCase()) ?? null
        return {
          ...r,
          currentPriceVnd: px,
          upsidePct: calcSafeUpsidePct(r.targetPrice, px),
        }
      })
      enrichedAll.sort((a, b) => {
        const upA = a.upsidePct ?? -9999
        const upB = b.upsidePct ?? -9999
        if (upB !== upA) return upB - upA
        return (b.date || '').localeCompare(a.date || '')
      })
      total = enrichedAll.length
      rows = enrichedAll.slice(offset, offset + limit)
    } else {
      const pageSlice = matched.slice(offset, offset + limit)
      rows = pageSlice.map((r) => {
        const px = priceMap.get((r.symbol || '').toUpperCase()) ?? null
        return {
          ...r,
          currentPriceVnd: px,
          upsidePct: calcSafeUpsidePct(r.targetPrice, px),
        }
      })
    }

    return Response.json(
      {
        success: true,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        reports: rows,
        availableSources: scopedSources
          ? Array.from(scopedSources).sort((a, b) => a.localeCompare(b, 'vi'))
          : cache.availableSources,
        availableRecommendations,
        consensus: null,
      },
      { headers: PUBLIC_CACHE_HEADERS },
    )
  }

  // 3. Tab Báo cáo Ngành (tìm kiếm tiếng Việt không phân biệt dấu + ngành đã chuẩn hóa)
  if (type === 'industry') {
    const cache = getCachedIndustryReports()
    const targetSectorNorm = sector && sector !== 'all' ? normalizeIndustrySectorName(sector) : ''
    const targetSrcUpper =
      source && source !== 'all' ? normalizeCompanyReportSource(source).toUpperCase() : ''

    const matched: IndustryReportRecord[] = []
    for (const entry of cache.rows) {
      if (targetSectorNorm && entry.item.sectorName !== targetSectorNorm) continue
      if (targetSrcUpper && entry.item.source.toUpperCase() !== targetSrcUpper) continue
      if (normSearch && !entry.searchBlob.includes(normSearch)) continue
      matched.push(entry.item)
    }

    const total = matched.length
    const rows = matched.slice(offset, offset + limit)

    return Response.json(
      {
        success: true,
        total,
        allTotal: cache.rows.length,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        reports: rows,
        availableSources: cache.availableSources,
        availableSectors: cache.availableSectors,
        sectorCounts: cache.sectorCounts,
      },
      { headers: PUBLIC_CACHE_HEADERS },
    )
  }

  // 4. Tab Báo cáo Vĩ mô & Thị trường (Macro & Strategy)
  if (type === 'macro' || type === 'strategy' || type === 'macro_strategy') {
    const macroList = readWidataReportJson('macro_reports.json')
    const strategyList = readWidataReportJson('strategy_reports.json')
    const baseCombined = (
      type === 'macro' ? macroList : type === 'strategy' ? strategyList : [...macroList, ...strategyList]
    )
      .map((r) => ({
        ...r,
        source: normalizeCompanyReportSource(r.source),
        url: sanitizeExternalReportUrl(r.url, r.slug),
      }))
      .filter((r) => Boolean(r.url))

    const availableSources = Array.from(
      new Set(baseCombined.map((r) => r.source).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'vi'))

    let filtered = [...baseCombined].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    if (category && category !== 'all') {
      filtered = filtered.filter((r) => (r.category || '') === category)
    }
    if (source && source !== 'all') {
      const targetSrc = normalizeCompanyReportSource(source).toUpperCase()
      filtered = filtered.filter((r) => r.source.toUpperCase() === targetSrc)
    }
    if (normSearch) {
      filtered = filtered.filter((r) =>
        normalizeSearchText(`${r.title || ''} ${r.source || ''} ${r.category || ''}`).includes(normSearch),
      )
    }

    const total = filtered.length
    const paginated = filtered.slice(offset, offset + limit)

    return Response.json(
      {
        success: true,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        reports: paginated,
        availableSources,
      },
      { headers: PUBLIC_CACHE_HEADERS },
    )
  }

  // 5. Tab Trái phiếu & Bản tin IR (Bond & IR News)
  if (type === 'bond' || type === 'ir' || type === 'bond_ir') {
    const bondList = readWidataReportJson('bond_reports.json')
    const irList = readWidataReportJson('ir_news.json')
    const baseCombined = (
      type === 'bond' ? bondList : type === 'ir' ? irList : [...bondList, ...irList]
    )
      .map((r) => ({
        ...r,
        source: normalizeCompanyReportSource(r.source),
        url: sanitizeExternalReportUrl(r.url, r.slug),
      }))
      .filter((r) => Boolean(r.url))

    const availableSources = Array.from(
      new Set(baseCombined.map((r) => r.source).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'vi'))

    let filtered = [...baseCombined].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    if (category && category !== 'all') {
      filtered = filtered.filter((r) => (r.category || '') === category)
    }
    if (source && source !== 'all') {
      const targetSrc = normalizeCompanyReportSource(source).toUpperCase()
      filtered = filtered.filter((r) => r.source.toUpperCase() === targetSrc)
    }
    if (normSearch) {
      filtered = filtered.filter((r) =>
        normalizeSearchText(`${r.title || ''} ${r.source || ''} ${r.category || ''}`).includes(normSearch),
      )
    }

    const total = filtered.length
    const paginated = filtered.slice(offset, offset + limit)

    return Response.json(
      {
        success: true,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        reports: paginated,
        availableSources,
      },
      { headers: PUBLIC_CACHE_HEADERS },
    )
  }

  return Response.json({ success: false, error: 'Loại báo cáo không hợp lệ' }, { status: 400 })
}
