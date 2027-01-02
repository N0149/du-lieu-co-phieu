import path from 'node:path'
import { NextResponse } from 'next/server'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { sanitizeExternalReportUrl } from '@/lib/company-reports-service'

export const dynamic = 'force-dynamic'

interface IndustryReportsSnapshot {
  updatedAt?: string
  availableSectors?: string[]
  reports?: Array<{
    sectorName: string
    source: string
    title: string
    description: string
    [key: string]: any
  }>
}

const INDUSTRY_JSON_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'industry-reports.json',
)

function parseSafeInt(raw: string | null, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(raw || '', 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export async function GET(request: Request) {
  try {
    const industryReportsSnapshot = readLiveJsonFile<IndustryReportsSnapshot>(
      INDUSTRY_JSON_PATH,
      { reports: [], availableSectors: [] },
      30_000,
    )
    const { searchParams } = new URL(request.url)
    const sector = searchParams.get('sector')?.trim()
    const search = searchParams.get('search')?.trim().toLowerCase()
    const source = searchParams.get('source')?.trim().toUpperCase()
    const page = parseSafeInt(searchParams.get('page'), 1, 1, 10000)
    const pageSize = parseSafeInt(searchParams.get('pageSize'), 20, 1, 100)

    let filtered = (industryReportsSnapshot.reports || [])
      .map((r) => ({
        ...r,
        downloadUrl: sanitizeExternalReportUrl(r.downloadUrl || r.download_url, r.slug),
      }))
      .filter((r) => Boolean(r.downloadUrl))

    if (sector && sector !== 'all' && sector !== 'Tất cả ngành') {
      filtered = filtered.filter(
        (r) => (r.sectorName || '').toLowerCase() === sector.toLowerCase(),
      )
    }

    if (source && source !== 'ALL') {
      filtered = filtered.filter((r) => (r.source || '').toUpperCase() === source)
    }

    if (search) {
      filtered = filtered.filter(
        (r) =>
          (r.title || '').toLowerCase().includes(search) ||
          (r.description || '').toLowerCase().includes(search) ||
          (r.sectorName || '').toLowerCase().includes(search),
      )
    }

    const total = filtered.length
    const totalPages = Math.ceil(total / pageSize) || 1
    const startIndex = (page - 1) * pageSize
    const paginatedReports = filtered.slice(startIndex, startIndex + pageSize)

    return NextResponse.json(
      {
        updatedAt: industryReportsSnapshot.updatedAt,
        total,
        page,
        pageSize,
        totalPages,
        availableSectors: industryReportsSnapshot.availableSectors || [],
        reports: paginatedReports,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
        },
      },
    )
  } catch (error) {
    console.error('[api/reports/industry] Error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
