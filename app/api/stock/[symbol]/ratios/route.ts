import { NextResponse } from 'next/server'
import { getWiDataFinancialRatios } from '@/lib/financial-ratios-service'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params
    const ticker = symbol?.toUpperCase().trim()

    if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
      return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
    }

    const data = await getWiDataFinancialRatios(ticker)
    if (!data) {
      return NextResponse.json(
        { error: `Không tìm thấy chỉ số tài chính cho ${ticker}` },
        { status: 404 }
      )
    }

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=1800',
      },
    })
  } catch (error) {
    console.error('[api/stock/ratios] Error:', error)
    return NextResponse.json(
      { error: 'Lỗi máy chủ khi tải chỉ số tài chính' },
      { status: 500 }
    )
  }
}
