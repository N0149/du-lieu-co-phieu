import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'
import { readLiveJsonFile } from './live-json-cache'

export interface AnalystReportItem {
  id: string
  slug: string
  title: string
  source: string | null
  date: string // DD/MM/YYYY
  rawDate: string // YYYY-MM-DD
  symbol: string | null
  scope: string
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
  reports: AnalystReportItem[]
  availableSources: string[]
}

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const DB_REPORTS_PATH = path.join(DATA_DIR, 'industry_reports.db')
const JSON_REPORTS_PATH = path.join(DATA_DIR, 'industry-reports.json')
const JSON_SNAPSHOT_PATH = path.join(DATA_DIR, 'industry_reports_snapshot.json')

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
    title: r.title || 'Báo cáo phân tích thị trường',
    source: r.source || 'Khác',
    date: r.displayDate || r.display_date || r.date || '',
    rawDate: r.date || '',
    symbol: r.symbol || null,
    scope: r.scope || 'sector',
    sectorName: r.sectorName || r.sector_name || null,
    description: r.description || '',
    recommendation: r.recommendation || null,
    targetPrice: r.targetPrice != null ? Number(r.targetPrice) : r.target_price != null ? Number(r.target_price) : null,
    pageCount: Number(r.pageCount ?? r.page_count) || 0,
    downloadUrl: r.downloadUrl || r.download_url || '',
    thumbnailUrl: r.thumbnailUrl || r.thumbnail_url || '',
  }))
}

/** Lấy danh sách báo cáo thị trường với bộ lọc và phân trang (SQLite ưu tiên, tự động fallback sang industry-reports.json 0ms trên VPS) */
export async function fetchMarketReports(
  page = 1,
  pageSize = 20,
  search = '',
  sourceFilter = '',
): Promise<MarketReportsResult> {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1
  const safeSize = Number.isFinite(pageSize) ? Math.min(100, Math.max(1, Math.floor(pageSize))) : 20

  const db = getReadOnlyDb(DB_REPORTS_PATH)
  if (db) {
    try {
      const conditions: string[] = []
      const params: any[] = []

      if (search && search.trim()) {
        conditions.push('(title LIKE ? OR description LIKE ? OR source LIKE ?)')
        const q = `%${search.trim()}%`
        params.push(q, q, q)
      }

      if (sourceFilter && sourceFilter !== 'ALL') {
        conditions.push('source = ?')
        params.push(sourceFilter)
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

      const countRow = db
        .prepare(`SELECT COUNT(1) as total FROM industry_reports ${whereSql}`)
        .get(...params) as any
      const total = countRow?.total || 0

      if (total > 0 || conditions.length > 0) {
        const totalPages = Math.max(1, Math.ceil(total / safeSize))
        const offset = (safePage - 1) * safeSize

        const rows = db
          .prepare(
            `SELECT id, slug, title, source, date, display_date, scope, sector_name,
                    symbol, description, page_count, download_url, thumbnail_url,
                    recommendation, target_price
             FROM industry_reports
             ${whereSql}
             ORDER BY date DESC
             LIMIT ? OFFSET ?`,
          )
          .all(...params, safeSize, offset) as any[]

        const sourceRows = db
          .prepare(
            `SELECT DISTINCT source FROM industry_reports WHERE source IS NOT NULL AND source != ''`,
          )
          .all() as any[]
        const availableSources = sourceRows.map((r) => r.source).sort()

        const reports: AnalystReportItem[] = rows.map((r) => ({
          id: String(r.id),
          slug: r.slug || '',
          title: r.title || 'Báo cáo phân tích thị trường',
          source: r.source || 'Khác',
          date: r.display_date || r.date || '',
          rawDate: r.date || '',
          symbol: r.symbol || null,
          scope: r.scope || 'sector',
          sectorName: r.sector_name || null,
          description: r.description || '',
          recommendation: r.recommendation || null,
          targetPrice: r.target_price != null ? Number(r.target_price) : null,
          pageCount: Number(r.page_count) || 0,
          downloadUrl: r.download_url || '',
          thumbnailUrl: r.thumbnail_url || '',
        }))

        return {
          total,
          page: safePage,
          pageSize: safeSize,
          totalPages,
          reports,
          availableSources,
        }
      }
    } catch (err) {
      console.error('[fetchMarketReports] Lỗi đọc SQLite, chuyển sang JSON fallback:', err)
    }
  }

  // Fallback 0ms RAM cache từ data/industry-reports.json (luôn có sẵn trên VPS)
  const allReports = loadReportsFromJsonFallback()
  if (allReports.length === 0) {
    return {
      total: 0,
      page: safePage,
      pageSize: safeSize,
      totalPages: 1,
      reports: [],
      availableSources: [],
    }
  }

  const availableSources = Array.from(
    new Set(allReports.map((r) => r.source).filter((s): s is string => Boolean(s && s.trim())))
  ).sort()

  let filtered = allReports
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
        (r.sectorName && r.sectorName.toLowerCase().includes(q))
    )
  }

  filtered = [...filtered].sort((a, b) => (b.rawDate || '').localeCompare(a.rawDate || ''))
  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / safeSize))
  const offset = (safePage - 1) * safeSize

  return {
    total,
    page: safePage,
    pageSize: safeSize,
    totalPages,
    reports: filtered.slice(offset, offset + safeSize),
    availableSources,
  }
}
