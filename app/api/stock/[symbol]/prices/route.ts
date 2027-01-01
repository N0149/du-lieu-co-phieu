import { NextRequest, NextResponse } from 'next/server'
import { getStockPriceHistory } from '@/lib/stock-price-history-service'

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

  const { searchParams } = new URL(request.url)
  const rawYears = parseInt(searchParams.get('years') || '3', 10)
  const years = Number.isFinite(rawYears) ? Math.max(1, Math.min(15, rawYears)) : 3
  const format = searchParams.get('format')

  try {
    if (format === 'candles') {
      const {
        getLocalStockCandles,
        getStockCandles,
        isCandleDateStale,
        mergeLiveQuoteIntoCandles,
        buildUnifiedQuoteFromCandles,
      } = await import('@/lib/stock-price-history-service')
      const { getLiveStockQuote } = await import('@/lib/live-quote-service')

      let candles = getLocalStockCandles(ticker)
      const lastTime = candles.length > 0 ? candles[candles.length - 1].time : null
      const needsRefresh = !candles || candles.length === 0 || isCandleDateStale(lastTime)

      const [freshCandles, liveQuote] = await Promise.all([
        needsRefresh
          ? getStockCandles(ticker, years, {
              forceRefreshIfStale: true,
              mergeLiveQuote: false,
            })
          : Promise.resolve(candles),
        getLiveStockQuote(ticker).catch(() => null),
      ])

      candles = mergeLiveQuoteIntoCandles(freshCandles || [], liveQuote)
      const latestQuote = buildUnifiedQuoteFromCandles(candles, liveQuote)
      const hasData = Array.isArray(candles) && candles.length > 0

      return NextResponse.json(
        { symbol: ticker, candles: candles || [], latestQuote },
        {
          headers: {
            'Cache-Control': hasData
              ? 'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
              : 'no-cache, no-store, must-revalidate',
          },
        }
      )
    }

    const data = await getStockPriceHistory(ticker, years)
    if (!data) {
      return NextResponse.json(
        { error: `Không có dữ liệu lịch sử giá cho mã ${ticker}` },
        { status: 404 }
      )
    }

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    })
  } catch (err) {
    console.error(`[PriceHistoryAPI] Lỗi nạp giá cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
