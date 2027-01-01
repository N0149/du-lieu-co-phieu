import { NextRequest, NextResponse } from 'next/server'
import { getStockArticlesAsync } from '@/lib/stock-articles-service'
import { getStockByTicker } from '@/lib/longlivestock'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params
    const ticker = symbol?.toUpperCase().trim()
    if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
      return NextResponse.json({ success: false, error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
    }

    const manifestStock = getStockByTicker(ticker)
    const articles = await getStockArticlesAsync(ticker, manifestStock?.n || '')

    return NextResponse.json(
      {
        success: true,
        data: articles,
        asOf: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
        },
      }
    )
  } catch (err: any) {
    console.error('[API /api/stock/[symbol]/articles] Error:', err)
    return NextResponse.json(
      { success: false, error: 'Lỗi xử lý bài viết doanh nghiệp' },
      { status: 500 }
    )
  }
}

