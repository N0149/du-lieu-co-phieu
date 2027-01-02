import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'
import { readLiveJsonFile } from './live-json-cache'
import { readWidataReportJson } from './analyst-reports-stats'
import { sanitizeExternalReportUrl } from './company-reports-service'

export type MarketReportCategory = 'market' | 'industry' | 'all'

export interface AnalystReportItem {
  id: string
  slug: string
  title: string
  source: string | null
  date: string // DD/MM/YYYY
  rawDate: string // YYYY-MM-DD
  symbol: string | null
  scope: string
  categoryLabel?: string
  sectorName: string | null
  description: string
  recommendation: string | null
  targetPrice: number | null
  pageCount: number
  downloadUrl: string
  thumbnailUrl: string
}

export interface MarketReportsResult {
  total: number
  page: number
  pageSize: number
  totalPages: number
  category: MarketReportCategory
  counts?: {
    market: number
    industry: number
    all: number
  }
  reports: AnalystReportItem[]
  availableSources: string[]
}

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const DB_REPORTS_PATH = path.join(DATA_DIR, 'industry_reports.db')
const JSON_REPORTS_PATH = path.join(DATA_DIR, 'industry-reports.json')
const JSON_SNAPSHOT_PATH = path.join(DATA_DIR, 'industry_reports_snapshot.json')

function formatIsoToDmy(iso: string): string {
  if (!iso) return ''
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso)
}

function loadMacroStrategyReports(): AnalystReportItem[] {
  const macroList = readWidataReportJson('macro_reports.json')
  const strategyList = readWidataReportJson('strategy_reports.json')
  const combined = [
    ...strategyList.map((r: any) => ({ ...r, _scope: 'strategy', _label: r.category || 'Chiến lược thị trường' })),
    ...macroList.map((r: any) => ({ ...r, _scope: 'macro', _label: r.category || 'Kinh tế vĩ mô' })),
  ]

  return combined
    .map((r: any, idx: number) => {
      const rawDate = String(r.date || '').slice(0, 10)
      const safeUrl = sanitizeExternalReportUrl(r.url || r.downloadUrl || r.download_url, r.slug)
      return {
        id: `ms_${r._scope}_${r.id ?? idx}`,
        slug: '',
        title: r.title || 'Báo cáo Chiến lược & Vĩ mô',
        source: r.source || 'Khác',
        date: formatIsoToDmy(rawDate),
        rawDate,
        symbol: null,
        scope: r._scope,
        categoryLabel: r._label,
        sectorName: r._label,
        description: r.description || '',
        recommendation: null,
        targetPrice: null,
        pageCount: Number(r.pageCount ?? r.page_count) || 0,
        downloadUrl: safeUrl,
        thumbnailUrl: r.thumbnailUrl || r.thumbnail_url || '',
      }
    })
    .filter((r) => Boolean(r.downloadUrl))
}

function loadReportsFromJsonFallback(): AnalystReportItem[] {
  const primary = readLiveJsonFile<{ reports?: any[] } | any[] | null>(JSON_REPORTS_PATH, null)
  const rawList = Array.isArray(primary)
    ? primary
    : primary && Array.isArray(primary.reports)
    ? primary.reports
    : readLiveJsonFile<any[]>(JSON_SNAPSHOT_PATH, [])

  if (!Array.isArray(rawList) || rawList.length === 0) return []

  return rawList.map((r: any, idx: number) => ({
    id: String(r.id || `rep_${idx}`),
    slug: r.slug || '',
    title: r.title || 'Báo cáo phân tích ngành',
    source: r.source || 'Khác',
    date: r.displayDate || r.display_date || formatIsoToDmy(r.date || ''),
    rawDate: String(r.date || '').slice(0, 10),
    symbol: r.symbol || null,
    scope: r.scope || 'sector',
    categoryLabel: r.sectorName || r.sector_name || 'Báo cáo ngành',
    sectorName: r.sectorName || r.sector_name || null,
    description: r.description || '',
    recommendation: r.recommendation || null,
    targetPrice: r.targetPrice != null ? Number(r.targetPrice) : r.target_price != null ? Number(r.target_price) : null,
    pageCount: Number(r.pageCount ?? r.page_count) || 0,
    downloadUrl: sanitizeExternalReportUrl(r.downloadUrl || r.download_url, r.slug),
    thumbnailUrl: r.thumbnailUrl || r.thumbnail_url || '',
  })).filter((r: AnalystReportItem) => Boolean(r.downloadUrl))
}

function loadAllIndustryReports(): AnalystReportItem[] {
  const db = getReadOnlyDb(DB_REPORTS_PATH)
  if (db) {
    try {
      const rows = db
        .prepare(
          `SELECT id, slug, title, source, date, display_date, scope, sector_name,
                  symbol, description, page_count, download_url, thumbnail_url,
                  recommendation, target_price
           FROM industry_reports
           ORDER BY date DESC`,
        )
        .all() as any[]
      if (rows.length > 0) {
        return rows
          .map((r) => ({
            id: String(r.id),
            slug: r.slug || '',
            title: r.title || 'Báo cáo phân tích ngành',
            source: r.source || 'Khác',
            date: r.display_date || formatIsoToDmy(r.date || ''),
            rawDate: String(r.date || '').slice(0, 10),
            symbol: r.symbol || null,
            scope: r.scope || 'sector',
            categoryLabel: r.sector_name || 'Báo cáo ngành',
            sectorName: r.sector_name || null,
            description: r.description || '',
            recommendation: r.recommendation || null,
            targetPrice: r.target_price != null ? Number(r.target_price) : null,
            pageCount: Number(r.page_count) || 0,
            downloadUrl: sanitizeExternalReportUrl(r.download_url, r.slug),
            thumbnailUrl: r.thumbnail_url || '',
          }))
          .filter((r) => Boolean(r.downloadUrl))
      }
    } catch (err) {
      console.error('[fetchMarketReports] Lỗi đọc SQLite, chuyển sang JSON fallback:', err)
    }
  }
  return loadReportsFromJsonFallback()
}

/**
 * Lấy danh sách báo cáo thị trường (Chiến lược & Vĩ mô / Báo cáo Ngành / Tất cả) với bộ lọc và phân trang
 */
export async function fetchMarketReports(
  page = 1,
  pageSize = 20,
  search = '',
  sourceFilter = '',
  category: MarketReportCategory = 'market',
): Promise<MarketReportsResult> {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1
  const safeSize = Number.isFinite(pageSize) ? Math.min(100, Math.max(1, Math.floor(pageSize))) : 20
  const safeCategory: MarketReportCategory =
    category === 'industry' || category === 'all' ? category : 'market'

  const marketReports = loadMacroStrategyReports()
  const industryReports = loadAllIndustryReports()
  const counts = {
    market: marketReports.length,
    industry: industryReports.length,
    all: marketReports.length + industryReports.length,
  }

  const baseList =
    safeCategory === 'market'
      ? marketReports
      : safeCategory === 'industry'
      ? industryReports
      : [...marketReports, ...industryReports]

  if (baseList.length === 0) {
    return {
      total: 0,
      page: safePage,
      pageSize: safeSize,
      totalPages: 1,
      category: safeCategory,
      counts,
      reports: [],
      availableSources: [],
    }
  }

  const availableSources = Array.from(
    new Set(baseList.map((r) => r.source).filter((s): s is string => Boolean(s && s.trim()))),
  ).sort((a, b) => a.localeCompare(b, 'vi'))

  let filtered = baseList
  if (sourceFilter && sourceFilter !== 'ALL') {
    filtered = filtered.filter((r) => r.source === sourceFilter)
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    filtered = filtered.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        (r.source && r.source.toLowerCase().includes(q)) ||
        (r.sectorName && r.sectorName.toLowerCase().includes(q)) ||
        (r.categoryLabel && r.categoryLabel.toLowerCase().includes(q)),
    )
  }

  filtered = [...filtered].sort((a, b) => (b.rawDate || '').localeCompare(a.rawDate || ''))
  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / safeSize))
  const clampedPage = Math.min(safePage, totalPages)
  const offset = (clampedPage - 1) * safeSize

  return {
    total,
    page: clampedPage,
    pageSize: safeSize,
    totalPages,
    category: safeCategory,
    counts,
    reports: filtered.slice(offset, offset + safeSize),
    availableSources,
  }
}
