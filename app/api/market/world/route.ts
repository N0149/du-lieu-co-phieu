import { NextResponse } from 'next/server'
import { fetchWorldMarketData } from '@/lib/market-service'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const data = await fetchWorldMarketData()

    if (!data) {
      return NextResponse.json(
        {
          success: false,
          error: 'Không thể tải dữ liệu thị trường từ nguồn cấp',
        },
        { status: 502 }
      )
    }

    return NextResponse.json(
      {
        success: true,
        timestamp: data.updatedAt || new Date().toISOString(),
        data,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
        },
      }
    )
  } catch (error) {
    console.error('[Market World API Error]:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Không thể tải dữ liệu thị trường thế giới lúc này.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
