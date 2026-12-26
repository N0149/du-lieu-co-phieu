import { NextRequest, NextResponse } from 'next/server'
import { fetchMarketReports } from '@/lib/reports-service'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const rawPage = parseInt(searchParams.get('page') || '1', 10)
    const rawPageSize = parseInt(searchParams.get('page_size') || '20', 10)
    const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1
    const pageSize = Number.isFinite(rawPageSize) ? Math.min(50, Math.max(1, rawPageSize)) : 20
    const search = searchParams.get('search') || ''
    const source = searchParams.get('source') || ''

    const result = await fetchMarketReports(page, pageSize, search, source)

    return NextResponse.json(
      {
        success: true,
        data: result,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
          'X-Robots-Tag': 'noindex',
        },
      }
    )
  } catch (error) {
    console.error('[Market Reports API Route Error]:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Không thể tải danh sách báo cáo thị trường lúc này.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
