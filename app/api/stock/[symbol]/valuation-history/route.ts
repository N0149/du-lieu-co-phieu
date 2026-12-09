import { NextRequest, NextResponse } from 'next/server'
import { getValuationHistory } from '@/lib/valuation-history-service'

export const revalidate = 3600

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await context.params
  const ticker = symbol?.toUpperCase().trim()

  if (!ticker || !/^[A-Z0-9._-]{1,15}$/.test(ticker)) {
    return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
  }

  try {
    const data = await getValuationHistory(ticker, { allowLiveFetch: true })
    if (!data || !Array.isArray(data.dates) || data.dates.length === 0) {
      return NextResponse.json(
        { symbol: ticker, data: null },
        {
          status: 200,
          headers: {
            'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600',
          },
        }
      )
    }

    // Chỉ trả về đúng các trường cần thiết cho 2 biểu đồ P/E & P/B để giảm payload truyền tải
    return NextResponse.json(
      {
        symbol: ticker,
        data: {
          symbol: data.symbol || ticker,
          updated: data.updated,
          priceDataThrough: data.priceDataThrough,
          dates: data.dates,
          pe: data.pe,
          pb: data.pb,
        },
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    )
  } catch (err) {
    console.error(`[ValuationHistoryAPI] Lỗi tải lịch sử định giá P/E, P/B cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
