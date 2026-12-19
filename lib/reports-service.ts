import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'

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

const DB_REPORTS_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'industry_reports.db',
)

/** Lấy danh sách báo cáo thị trường với bộ lọc và phân trang từ SQLite nội bộ (pooled 0ms) */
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
        pageCount: Number(r.page_count) || 1,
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
    } catch (err) {
      console.error('[fetchMarketReports] Lỗi đọc SQLite:', err)
    }
  }

  return {
    total: 0,
    page: safePage,
    pageSize: safeSize,
    totalPages: 1,
    reports: [],
    availableSources: [],
  }
}
