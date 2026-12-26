import path from 'node:path'
import { getReadOnlyDb } from '@/lib/sqlite-cache'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { getAnalystReportStats, readWidataReportJson } from '@/lib/analyst-reports-stats'
import {
  computeAnalystConsensus,
  deduplicateCompanyReports,
  normalizeCompanyReportSource,
  type AnalystConsensusSummary,
  type CompanyReportItem,
} from '@/lib/company-reports-service'
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security'

export const dynamic = 'force-dynamic'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const COMPANY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports.db')
const INDUSTRY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'industry_reports.db')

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
  MUA: ['MUA', 'MUA MẠNH', 'BUY', 'OUTPERFORM', 'CHỜ MUA'],
  'KHẢ QUAN': ['KHẢ QUAN', 'TÍCH CỰC'],
  'TĂNG TỶ TRỌNG': ['TĂNG TỶ TRỌNG', 'ACCUMULATE'],
  'TÍCH LŨY': ['TÍCH LŨY', 'TÍCH LUỸ'],
  'TRUNG LẬP / NẮM GIỮ': ['TRUNG LẬP', 'NẮM GIỮ', 'GIỮ', 'PHÙ HỢP THỊ TRƯỜNG', 'NEUTRAL', 'HOLD'],
  'THEO DÕI': ['THEO DÕI'],
  'BÁN / GIẢM TỶ TRỌNG': ['BÁN', 'GIẢM TỶ TRỌNG', 'KÉM KHẢ QUAN', 'UNDERPERFORM', 'SELL'],
}

function parseSafeInt(raw: string | null, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(raw || '', 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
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
  const search = (searchParams.get('search') || '').trim().toLowerCase()
  const symbol = (searchParams.get('symbol') || '').trim().toUpperCase()
  const source = (searchParams.get('source') || '').trim()
  const sector = (searchParams.get('sector') || '').trim()
  const category = (searchParams.get('category') || '').trim()
  const recommendation = (searchParams.get('recommendation') || '').trim()
  const page = parseSafeInt(searchParams.get('page'), 1, 1, 10000)
  const limit = parseSafeInt(searchParams.get('limit'), 20, 5, 100)
  const offset = (page - 1) * limit

  // 1. Thống kê tổng quan số lượng báo cáo các tab (0.1ms SQLite-first)
  if (type === 'stats') {
    const stats = getAnalystReportStats()
    return Response.json({ success: true, stats }, { headers: PUBLIC_CACHE_HEADERS })
  }

  // 2. Tab Báo cáo Doanh nghiệp (company_reports.db pooled)
  if (type === 'company') {
    let rows: CompanyReportItem[] = []
    let total = 0
    let unfilteredTotal: number | undefined = undefined
    let availableSources: string[] = []
    let consensus: AnalystConsensusSummary | null = null
    const availableRecommendations: string[] = [...CANONICAL_RECOMMENDATIONS]

    const targetTicker =
      symbol || (search && search.length <= 4 && !search.includes(' ') ? search.toUpperCase() : '')

    const db = getReadOnlyDb(COMPANY_DB_PATH)

    // 2A. Nhánh lọc theo 1 mã cụ thể (từ /stock/[symbol] hoặc gõ đúng mã 3 ký tự):
    // Khử trùng lặp chính xác (Ruatichsan + WiGroup), lọc danh sách CTCK đúng theo mã, tính Đồng thuận CTCK 180 ngày.
    if (symbol) {
      let rawSymbolRows: CompanyReportItem[] = []
      if (db) {
        try {
          rawSymbolRows = db
            .prepare(
              `
              SELECT id, symbol, title, slug, source, date, display_date as displayDate,
                     recommendation, target_price as targetPrice, page_count as pageCount,
                     description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
              FROM company_reports
              WHERE symbol = ?
              ORDER BY date DESC, id DESC
            `,
            )
            .all(symbol) as unknown as CompanyReportItem[]
        } catch (err) {
          console.warn('[AnalystReports] SQLite symbol query error, falling back to JSON snapshot:', err)
        }
      }

      if (rawSymbolRows.length === 0) {
        const allItems = readLiveJsonFile<CompanyReportItem[]>(
          path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports_snapshot.json'),
          [],
          60_000,
        )
        rawSymbolRows = allItems.filter((r) => (r.symbol || '').toUpperCase() === symbol)
      }

      if (rawSymbolRows.length === 0) {
        try {
          const { fetchAndCacheCompanyReports } = await import('@/lib/company-reports-service')
          const liveReports = await fetchAndCacheCompanyReports(symbol)
          if (liveReports && liveReports.length > 0) {
            rawSymbolRows = liveReports
          }
        } catch (err) {
          console.warn(`[AnalystReports] Live fallback failed for ${symbol}:`, err)
        }
      }

      const dedupedAll = deduplicateCompanyReports(rawSymbolRows)
      unfilteredTotal = dedupedAll.length
      consensus = computeAnalystConsensus(dedupedAll)
      availableSources = Array.from(
        new Set(dedupedAll.map((r) => normalizeCompanyReportSource(r.source)).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b, 'vi'))

      let filtered = dedupedAll
      if (source && source !== 'all') {
        const targetSrc = normalizeCompanyReportSource(source).toUpperCase()
        filtered = filtered.filter((r) => normalizeCompanyReportSource(r.source).toUpperCase() === targetSrc)
      }
      if (recommendation && recommendation !== 'all') {
        filtered = filtered.filter((r) => matchesRecommendationGroup(r.recommendation, recommendation))
      }
      if (search) {
        filtered = filtered.filter((r) =>
          `${r.symbol || ''} ${r.title || ''} ${r.description || ''} ${r.source || ''}`
            .toLowerCase()
            .includes(search),
        )
      }

      total = filtered.length
      rows = filtered.slice(offset, offset + limit)

      return Response.json(
        {
          success: true,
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

    // 2B. Nhánh tra cứu toàn thị trường (/bao-cao)
    let queriedFromDb = false
    if (db) {
      try {
        const conditions: string[] = []
        const params: any[] = []

        if (source && source !== 'all') {
          conditions.push('LOWER(TRIM(source)) = LOWER(?)')
          params.push(source)
        }
        if (recommendation && recommendation !== 'all') {
          const variants = REC_GROUP_VARIANTS[recommendation]
          if (variants && variants.length > 0) {
            const placeholders = variants.map(() => '?').join(', ')
            if (recommendation === 'MUA') {
              conditions.push(`(UPPER(TRIM(recommendation)) IN (${placeholders}) OR UPPER(TRIM(recommendation)) LIKE 'MUA %')`)
            } else {
              conditions.push(`UPPER(TRIM(recommendation)) IN (${placeholders})`)
            }
            params.push(...variants)
          } else {
            conditions.push('UPPER(TRIM(recommendation)) = ?')
            params.push(recommendation.toUpperCase())
          }
        }
        if (search) {
          conditions.push('(symbol LIKE ? OR title LIKE ? OR description LIKE ?)')
          params.push(`%${search}%`, `%${search}%`, `%${search}%`)
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

        const totalRow = db
          .prepare(`SELECT count(*) as count FROM company_reports ${whereClause}`)
          .get(...params) as any
        total = totalRow?.count || 0

        const rawPageRows = db
          .prepare(
            `
          SELECT id, symbol, title, slug, source, date, display_date as displayDate,
                 recommendation, target_price as targetPrice, page_count as pageCount,
                 description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
          FROM company_reports
          ${whereClause}
          ORDER BY date DESC, id DESC
          LIMIT ? OFFSET ?
        `,
          )
          .all(...params, limit, offset) as unknown as CompanyReportItem[]

        rows = rawPageRows.map((r) => ({
          ...r,
          source: normalizeCompanyReportSource(r.source),
        }))

        const sourcesRows = db
          .prepare('SELECT DISTINCT source FROM company_reports WHERE source IS NOT NULL AND source != "" ORDER BY source ASC')
          .all() as any[]
        availableSources = Array.from(
          new Set(sourcesRows.map((r) => normalizeCompanyReportSource(r.source)).filter(Boolean)),
        ).sort((a, b) => a.localeCompare(b, 'vi'))
        queriedFromDb = true
      } catch (err) {
        console.warn('[AnalystReports] SQLite error, falling back to JSON snapshot:', err)
      }
    }

    if (!queriedFromDb) {
      const allItems = readLiveJsonFile<CompanyReportItem[]>(
        path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports_snapshot.json'),
        [],
        60_000,
      )
      let pool = allItems
      if (source && source !== 'all') {
        const targetSrc = normalizeCompanyReportSource(source).toUpperCase()
        pool = pool.filter((r) => normalizeCompanyReportSource(r.source).toUpperCase() === targetSrc)
      }
      if (recommendation && recommendation !== 'all') {
        pool = pool.filter((r) => matchesRecommendationGroup(r.recommendation, recommendation))
      }
      if (search) {
        pool = pool.filter((r) =>
          `${r.symbol || ''} ${r.title || ''} ${r.description || ''}`.toLowerCase().includes(search),
        )
      }

      total = pool.length
      rows = pool.slice(offset, offset + limit).map((r) => ({
        ...r,
        source: normalizeCompanyReportSource(r.source),
      }))
      availableSources = Array.from(
        new Set(allItems.map((r) => normalizeCompanyReportSource(r.source)).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b, 'vi'))
    }

    // Fallback Online tức thì nếu tra cứu theo mã cổ phiếu cụ thể mà DB chưa có
    if (total === 0 && targetTicker && !source && !recommendation) {
      try {
        const { fetchAndCacheCompanyReports } = await import('@/lib/company-reports-service')
        const liveReports = deduplicateCompanyReports(await fetchAndCacheCompanyReports(targetTicker))
        if (liveReports && liveReports.length > 0) {
          total = liveReports.length
          rows = liveReports.slice(offset, offset + limit)
          if (availableSources.length === 0) {
            availableSources = Array.from(
              new Set(liveReports.map((r) => normalizeCompanyReportSource(r.source)).filter(Boolean)),
            ).sort((a, b) => a.localeCompare(b, 'vi'))
          }
        }
      } catch (err) {
        console.warn(`[AnalystReports] Live fallback failed for ${targetTicker}:`, err)
      }
    }

    return Response.json(
      {
        success: true,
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

  // 3. Tab Báo cáo Ngành (industry_reports.db pooled — hỗ trợ lọc sector, source, search + sectorCounts)
  if (type === 'industry') {
    const indDb = getReadOnlyDb(INDUSTRY_DB_PATH)
    if (indDb) {
      try {
        const conditions: string[] = []
        const params: any[] = []

        if (sector && sector !== 'all') {
          conditions.push('sector_name = ?')
          params.push(sector)
        }
        if (source && source !== 'all') {
          conditions.push('source = ?')
          params.push(source)
        }
        if (search) {
          conditions.push('(title LIKE ? OR description LIKE ? OR sector_name LIKE ? OR source LIKE ?)')
          params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`)
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
        const totalRow = indDb
          .prepare(`SELECT count(*) as count FROM industry_reports ${whereClause}`)
          .get(...params) as any
        const total = totalRow?.count || 0

        const rows = indDb
          .prepare(
            `
          SELECT id, title, slug, source, date, display_date as displayDate,
                 page_count as pageCount, description, download_url as downloadUrl,
                 thumbnail_url as thumbnailUrl, sector_name as sectorName
          FROM industry_reports
          ${whereClause}
          ORDER BY date DESC, id DESC
          LIMIT ? OFFSET ?
        `,
          )
          .all(...params, limit, offset) as any[]

        const sourcesRows = indDb
          .prepare('SELECT DISTINCT source FROM industry_reports WHERE source IS NOT NULL AND source != "" ORDER BY source ASC')
          .all() as any[]
        const sectorRows = indDb
          .prepare(
            'SELECT sector_name as sectorName, count(*) as c FROM industry_reports WHERE sector_name IS NOT NULL AND sector_name != "" GROUP BY sector_name ORDER BY c DESC, sector_name ASC',
          )
          .all() as Array<{ sectorName: string; c: number }>

        const sectorCounts: Record<string, number> = {}
        const availableSectors: string[] = []
        let allTotal = 0
        for (const sr of sectorRows) {
          sectorCounts[sr.sectorName] = sr.c
          availableSectors.push(sr.sectorName)
          allTotal += sr.c
        }

        return Response.json(
          {
            success: true,
            total,
            allTotal,
            page,
            limit,
            totalPages: Math.ceil(total / limit) || 1,
            reports: rows,
            availableSources: sourcesRows.map((r) => r.source).filter(Boolean),
            availableSectors,
            sectorCounts,
          },
          { headers: PUBLIC_CACHE_HEADERS },
        )
      } catch (err) {
        console.warn('[AnalystReports] Industry SQLite error, falling back to JSON:', err)
      }
    }

    const allPool = readLiveJsonFile<any[]>(
      path.join(/*turbopackIgnore: true*/ DATA_DIR, 'industry_reports_snapshot.json'),
      [],
      60_000,
    )
    const sectorCounts: Record<string, number> = {}
    for (const r of allPool) {
      const sec = r.sectorName || r.sector_name || 'Ngành chung'
      sectorCounts[sec] = (sectorCounts[sec] || 0) + 1
    }
    const availableSectors = Object.keys(sectorCounts).sort((a, b) => sectorCounts[b] - sectorCounts[a])
    const availableSources = Array.from(
      new Set(allPool.map((r) => r.source).filter(Boolean)),
    ).sort()

    let pool = allPool
    if (sector && sector !== 'all') {
      pool = pool.filter((r) => (r.sectorName || r.sector_name) === sector)
    }
    if (source && source !== 'all') {
      pool = pool.filter((r) => r.source === source)
    }
    if (search) {
      pool = pool.filter((r) =>
        `${r.title || ''} ${r.source || ''} ${r.sectorName || r.sector_name || ''} ${r.description || ''}`
          .toLowerCase()
          .includes(search),
      )
    }

    const total = pool.length
    const paginated = pool.slice(offset, offset + limit)

    return Response.json(
      {
        success: true,
        total,
        allTotal: allPool.length,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        reports: paginated,
        availableSources,
        availableSectors,
        sectorCounts,
      },
      { headers: PUBLIC_CACHE_HEADERS },
    )
  }

  // 4. Tab Báo cáo Vĩ mô & Thị trường (Macro & Strategy) — lọc category ở server & tính availableSources trước khi lọc
  if (type === 'macro' || type === 'strategy' || type === 'macro_strategy') {
    const macroList = readWidataReportJson('macro_reports.json')
    const strategyList = readWidataReportJson('strategy_reports.json')
    const baseCombined =
      type === 'macro' ? macroList : type === 'strategy' ? strategyList : [...macroList, ...strategyList]

    const availableSources = Array.from(
      new Set(baseCombined.map((r) => r.source).filter(Boolean)),
    ).sort()

    let filtered = [...baseCombined].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    if (category && category !== 'all') {
      filtered = filtered.filter((r) => (r.category || '') === category)
    }
    if (source && source !== 'all') {
      filtered = filtered.filter((r) => r.source === source)
    }
    if (search) {
      filtered = filtered.filter((r) =>
        `${r.title || ''} ${r.source || ''} ${r.category || ''}`.toLowerCase().includes(search),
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

  // 5. Tab Trái phiếu & Bản tin IR (Bond & IR News) — lọc category ở server & tính availableSources trước khi lọc
  if (type === 'bond' || type === 'ir' || type === 'bond_ir') {
    const bondList = readWidataReportJson('bond_reports.json')
    const irList = readWidataReportJson('ir_news.json')
    const baseCombined =
      type === 'bond' ? bondList : type === 'ir' ? irList : [...bondList, ...irList]

    const availableSources = Array.from(
      new Set(baseCombined.map((r) => r.source).filter(Boolean)),
    ).sort()

    let filtered = [...baseCombined].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    if (category && category !== 'all') {
      filtered = filtered.filter((r) => (r.category || '') === category)
    }
    if (source && source !== 'all') {
      filtered = filtered.filter((r) => r.source === source)
    }
    if (search) {
      filtered = filtered.filter((r) =>
        `${r.title || ''} ${r.source || ''} ${r.category || ''}`.toLowerCase().includes(search),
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
