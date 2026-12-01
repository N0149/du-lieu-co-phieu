import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { getStockByTicker } from './longlivestock'
import { getLiveStockQuote } from './live-quote-service'
import { getStockCandles } from './stock-price-history-service'
import { SEAFOOD_STOCKS, type SeafoodStockIntel } from './thuy-san-data'

export interface LiveSeafoodBundle {
  stocks: SeafoodStockIntel[]
  priceUpdatedLabel: string
  bctcSourceLabel: string
}

/**
 * Đọc số liệu BCTC hợp nhất Q2/2026, Q3/2026 và Q3/2025 thực tế từ data/financial_statements.db
 * để tránh hiển thị số liệu ước tính/lỗi thời trên trang Thủy sản.
 */
function readDbQuarterMetrics(
  db: DatabaseSync | null,
  ticker: string
): {
  q2Rev: number | null
  q2Np: number | null
  q2NpYoY: number | null
  q3Rev: number | null
  q3RevYoY: number | null
  q3Np: number | null
  q3NpYoY: number | null
} | null {
  if (!db) return null
  try {
    const row = db
      .prepare('SELECT fiscal_dates, kqkd FROM financial_statements WHERE symbol = ? AND period_type = ?')
      .get(ticker, 'quarter') as { fiscal_dates?: string; kqkd?: string } | undefined

    if (!row?.fiscal_dates || !row?.kqkd) return null

    const dates = JSON.parse(row.fiscal_dates) as string[]
    const kqkd = JSON.parse(row.kqkd) as any[][]

    const revRow = kqkd.find(
      (r) => Array.isArray(r) && typeof r[0] === 'string' && r[0].toLowerCase().includes('doanh thu thuần')
    )
    const npRow = kqkd.find(
      (r) =>
        Array.isArray(r) &&
        typeof r[0] === 'string' &&
        r[0].toLowerCase().trim() === 'lợi nhuận sau thuế thu nhập doanh nghiệp'
    )

    const idx26q3 = dates.indexOf('2026-09-30')
    const idx25q3 = dates.indexOf('2025-09-30')
    const idx26q2 = dates.indexOf('2026-06-30')
    const idx25q2 = dates.indexOf('2025-06-30')

    const toTy = (val: unknown): number | null => {
      if (typeof val !== 'number' || Number.isNaN(val)) return null
      return Number((val / 1e9).toFixed(1))
    }

    const calcYoY = (cur: unknown, prev: unknown): number | null => {
      if (typeof cur !== 'number' || typeof prev !== 'number' || Number.isNaN(cur) || Number.isNaN(prev) || prev === 0) {
        return null
      }
      return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1))
    }

    // Offset +3 vì 3 cột đầu của mỗi hàng KQKD trong financial_statements.db là metadata (tên, mã, thuyết minh)
    const q2RevRaw = idx26q2 >= 0 ? revRow?.[idx26q2 + 3] : null
    const q2NpRaw = idx26q2 >= 0 ? npRow?.[idx26q2 + 3] : null
    const q2NpPrevRaw = idx25q2 >= 0 ? npRow?.[idx25q2 + 3] : null

    const q3RevRaw = idx26q3 >= 0 ? revRow?.[idx26q3 + 3] : null
    const q3RevPrevRaw = idx25q3 >= 0 ? revRow?.[idx25q3 + 3] : null
    const q3NpRaw = idx26q3 >= 0 ? npRow?.[idx26q3 + 3] : null
    const q3NpPrevRaw = idx25q3 >= 0 ? npRow?.[idx25q3 + 3] : null

    return {
      q2Rev: toTy(q2RevRaw),
      q2Np: toTy(q2NpRaw),
      q2NpYoY: calcYoY(q2NpRaw, q2NpPrevRaw),
      q3Rev: toTy(q3RevRaw),
      q3RevYoY: calcYoY(q3RevRaw, q3RevPrevRaw),
      q3Np: toTy(q3NpRaw),
      q3NpYoY: calcYoY(q3NpRaw, q3NpPrevRaw),
    }
  } catch {
    return null
  }
}

/**
 * Tổng hợp dữ liệu live (giá cổ phiếu 24hMoney + manifest P/E, P/B, Vốn hóa + BCTC thực tế từ SQLite DB)
 * cho 12 cổ phiếu thủy sản trên tab `/thuy-san`.
 */
export async function getLiveSeafoodBundle(): Promise<LiveSeafoodBundle> {
  const fsDbPath = path.join(process.cwd(), 'data', 'financial_statements.db')
  let fsDb: DatabaseSync | null = null
  if (fs.existsSync(fsDbPath)) {
    try {
      fsDb = new DatabaseSync(fsDbPath, { readOnly: true })
    } catch {
      fsDb = null
    }
  }

  let latestQuoteDate: string | null = null

  const enrichedStocks = await Promise.all(
    SEAFOOD_STOCKS.map(async (baseStock) => {
      const sym = baseStock.ticker.toUpperCase()
      const manifestItem = getStockByTicker(sym)

      // 1. Lấy thị giá live (24hMoney) -> fallback nến đóng cửa gần nhất -> fallback manifest
      let livePriceK: number | null = null
      try {
        const quote = await getLiveStockQuote(sym)
        if (quote?.priceK && quote.priceK > 0) {
          livePriceK = quote.priceK
          if (quote.tradingDate && !latestQuoteDate) {
            latestQuoteDate = quote.tradingDate
          }
        }
      } catch {
        // Bỏ qua lỗi timeout live quote
      }

      if (livePriceK == null) {
        try {
          const candles = await getStockCandles(sym, 1)
          const lastCandle = candles?.[candles.length - 1]
          if (lastCandle?.close && lastCandle.close > 0) {
            livePriceK = lastCandle.close
          }
        } catch {
          // Bỏ qua lỗi đọc candle
        }
      }

      const resolvedPriceK = livePriceK ?? manifestItem?.px ?? baseStock.currentPrice
      const priceRatio =
        manifestItem?.px && manifestItem.px > 0 && resolvedPriceK > 0
          ? resolvedPriceK / manifestItem.px
          : null

      const resolvedMarketCap =
        manifestItem?.cap != null && priceRatio != null
          ? Math.round(manifestItem.cap * priceRatio)
          : (manifestItem?.cap ?? baseStock.marketCap)

      const resolvedPe =
        manifestItem?.pe != null && priceRatio != null
          ? Math.round(manifestItem.pe * priceRatio * 10) / 10
          : (manifestItem?.pe ?? baseStock.pe)

      const resolvedPb =
        manifestItem?.pb != null && priceRatio != null
          ? Math.round(manifestItem.pb * priceRatio * 100) / 100
          : (manifestItem?.pb ?? baseStock.pb)

      // 2. Đối chiếu BCTC hợp nhất Q2/2026 & Q3/2026 từ financial_statements.db
      const dbMetrics = readDbQuarterMetrics(fsDb, sym)

      const q2Actual =
        dbMetrics && dbMetrics.q2Rev != null && dbMetrics.q2Np != null
          ? {
              revenue: dbMetrics.q2Rev,
              netProfit: dbMetrics.q2Np,
              growthYoY: dbMetrics.q2NpYoY ?? baseStock.q2Actual.growthYoY,
            }
          : baseStock.q2Actual

      // FMC giữ YoY doanh thu -10.1% theo cột so sánh điều chỉnh trên BCTC Q3/2026 chính thức (2,817.6 tỷ);
      // CAT thiếu kỳ Q3/2025 trong DB nên giữ YoY chính thức từ CAT_Q3_2026_HN.md (+20.6% / +20.8%).
      const q3Forecast =
        dbMetrics && dbMetrics.q3Rev != null && dbMetrics.q3Np != null
          ? {
              ...baseStock.q3Forecast,
              revenueEst: dbMetrics.q3Rev,
              profitEst: dbMetrics.q3Np,
              revenueGrowthYoY:
                sym === 'FMC' || sym === 'CAT'
                  ? baseStock.q3Forecast.revenueGrowthYoY
                  : (dbMetrics.q3RevYoY ?? baseStock.q3Forecast.revenueGrowthYoY),
              profitGrowthYoY:
                sym === 'CAT'
                  ? baseStock.q3Forecast.profitGrowthYoY
                  : (dbMetrics.q3NpYoY ?? baseStock.q3Forecast.profitGrowthYoY),
            }
          : baseStock.q3Forecast

      return {
        ...baseStock,
        currentPrice: resolvedPriceK,
        marketCap: resolvedMarketCap,
        pe: resolvedPe,
        pb: resolvedPb,
        q2Actual,
        q3Forecast,
      }
    })
  )

  if (fsDb) {
    try {
      fsDb.close()
    } catch {}
  }

  return {
    stocks: enrichedStocks,
    priceUpdatedLabel: latestQuoteDate ? `Thị giá live ${latestQuoteDate}` : 'Thị giá đồng bộ 30/11/2026',
    bctcSourceLabel: 'BCTC Q3/2026 & VASEP 11T/2026',
  }
}
