import {
  getStockByTicker,
  getLocalCoreCard,
  type CoreCardData,
  type PriceWeeklyItem,
  type StockDetailData,
} from './longlivestock'
import { getLiveStockQuote } from './live-quote-service'
import { getStockCandles } from './stock-price-history-service'

/**
 * Tải toàn bộ dữ liệu chi tiết cổ phiếu gồm tài chính, giá tuần, sản lượng cảng và mảng kinh doanh cốt lõi.
 * Server-only: sử dụng `getStockCandles` (đọc cache đĩa qua node:fs) khi live quote chưa có.
 */
export async function fetchStockDetailData(
  tickerUpper: string,
  initialWeeklyPrices: PriceWeeklyItem[] = []
): Promise<StockDetailData | null> {
  const ticker = tickerUpper.toUpperCase().trim()
  const manifestItem = getStockByTicker(ticker)

  if (!manifestItem) {
    return null
  }

  // 1. Đọc Mảng kinh doanh cốt lõi trực tiếp từ file JSON nội bộ (0ms, 100% offline)
  const coreCardData: CoreCardData | null = getLocalCoreCard(ticker)

  // 2. Lấy giá mới nhất từ nguồn live (24hMoney, timeout 800ms),
  // nếu chưa có thì fallback sang nến đóng cửa mới nhất (cùng nguồn với Tab Tổng quan)
  const liveQuote = await getLiveStockQuote(ticker)
  let resolvedPriceK: number | null = liveQuote?.priceK ?? null

  if (resolvedPriceK == null) {
    try {
      const candles = await getStockCandles(ticker, 1)
      if (candles && candles.length > 0) {
        const lastCandle = candles[candles.length - 1]
        if (lastCandle?.close > 0) {
          resolvedPriceK = lastCandle.close
        }
      }
    } catch {
      // Bỏ qua lỗi mạng, dùng fallback manifestItem.px bên dưới
    }
  }

  const finalPriceK = resolvedPriceK ?? manifestItem.px ?? null
  const priceRatio =
    finalPriceK != null && manifestItem.px != null && manifestItem.px > 0
      ? finalPriceK / manifestItem.px
      : null
  const adjustedCap =
    manifestItem.cap != null && priceRatio != null
      ? Math.round(manifestItem.cap * priceRatio)
      : (manifestItem.cap ?? null)
  const adjustedPe =
    manifestItem.pe != null && priceRatio != null
      ? Math.round(manifestItem.pe * priceRatio * 10) / 10
      : (manifestItem.pe ?? null)
  const adjustedPb =
    manifestItem.pb != null && priceRatio != null
      ? Math.round(manifestItem.pb * priceRatio * 100) / 100
      : (manifestItem.pb ?? null)

  // 3. Chuỗi giá tuần
  const weeklyPrices = [...initialWeeklyPrices]

  // Cập nhật chuỗi price_weekly với giá phiên hôm nay nếu có
  if (liveQuote && weeklyPrices.length > 0) {
    const parts = liveQuote.tradingDate?.split('/') // DD/MM/YYYY
    const todayIso = parts && parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : null
    if (todayIso) {
      const last = weeklyPrices[weeklyPrices.length - 1]
      if (last.d < todayIso) {
        weeklyPrices.push({
          d: todayIso,
          c: liveQuote.priceK,
          v: liveQuote.volume ?? last.v,
        })
      } else if (last.d === todayIso) {
        last.c = liveQuote.priceK
        if (liveQuote.volume) last.v = liveQuote.volume
      }
    }
  }

  // Tạo kết quả tổng hợp 100% từ dữ liệu nội bộ
  const result: StockDetailData = {
    ticker: manifestItem.t || ticker,
    company: {
      name: manifestItem.n || ticker,
      exchange: manifestItem.e || '',
      sector: manifestItem.s || '',
      entity_type: manifestItem.et || 'nonbank',
      status: manifestItem.st || 'active',
      status_note: null,
      status_date: null,
      business_lines: [],
      icb_l1: manifestItem.g,
      icb_l2: manifestItem.s2,
    },
    profile: `${manifestItem.n || ticker} là doanh nghiệp niêm yết thuộc ngành ${manifestItem.s || ''}.`,
    market: {
      price: finalPriceK,
      market_cap_ty: adjustedCap,
      shares_m: null,
      foreign_pct: null,
      state_pct: null,
      high_1y: null,
      low_1y: null,
    },
    valuation: {
      eps: null,
      bvps: null,
      pe: adjustedPe,
      pb: adjustedPb,
      roe: manifestItem.roe ?? null,
      dividend: manifestItem.div ?? null,
    },
    financials: [],
    shareholders: [],
    price_weekly: weeklyPrices,
    throughput: [],
    is_port: manifestItem.port ?? false,
    coreCard: coreCardData,
  }

  return result
}
