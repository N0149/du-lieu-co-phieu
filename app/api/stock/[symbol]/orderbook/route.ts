import { NextRequest, NextResponse } from 'next/server'
import { getStockOrderBookEod } from '@/lib/intraday-eod-service'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await context.params
  const ticker = symbol?.toUpperCase().trim()

  if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
    return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
  }

  const forceRefresh = request.nextUrl.searchParams.get('refresh') === '1'

  try {
    const data = await getStockOrderBookEod(ticker, { force: forceRefresh })
    if (!data) {
      return NextResponse.json(
        { error: `Chưa có dữ liệu sổ lệnh & khớp lệnh cho mã ${ticker}` },
        { status: 404 }
      )
    }

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': forceRefresh
          ? 'no-store'
          : 'public, s-maxage=300, stale-while-revalidate=600',
        'X-Robots-Tag': 'noindex',
      },
    })
  } catch (err: any) {
    console.error(`[API orderbook/${ticker}] Error:`, err?.message || err)
    return NextResponse.json(
      { error: 'Lỗi tải dữ liệu sổ lệnh & khớp lệnh' },
      { status: 500 }
    )
  }
}
