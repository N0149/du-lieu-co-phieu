import fs from 'node:fs'
import path from 'node:path'
export interface MarketItem {
  id: string
  market: string
  name: string
  fullName?: string
  code?: string
  symbol?: string
  price: string
  change: string
  percent: string
  date: string
  direction: 'up' | 'down' | 'flat'
}

export interface WorldMarketData {
  updatedAt?: string
  worldStock: MarketItem[]
  commodity: MarketItem[]
  changeRate: MarketItem[]
  goldPrice: MarketItem[]
  crypto: MarketItem[]
}

const COUNTRY_MAP: Record<string, string> = {
  'Dow Jones': 'Mỹ',
  'Nasdaq': 'Mỹ',
  'S&P 500': 'Mỹ',
  'US 30': 'Mỹ',
  'US 500': 'Mỹ',
  'US Tech 100': 'Mỹ',
  'Hang Seng': 'Hồng Kông',
  'Nikkei 225': 'Nhật',
  'Shanghai': 'Trung Quốc',
  'FTSE 100': 'Anh',
  'DAX': 'Đức',
  'CAC 40': 'Pháp',
  'KOSPI': 'Hàn',
  'STI': 'Singapore',
  'Nifty 50': 'Ấn Độ',
  'S&P/ASX 200': 'Úc',
  'IDX Composite': 'Indonesia',
  'DXY': 'USD',
  'VFS (Vinfast)': 'Mỹ',
  'Taiwan Weighted': 'Đài Loan',
}

function formatDate(timestamp: any): string {
  if (!timestamp) return '—'
  let date: Date
  if (typeof timestamp === 'string' && timestamp.includes('-')) {
    date = new Date(timestamp)
  } else {
    const num = Number(timestamp)
    const ms = num < 1e12 ? num * 1000 : num
    date = new Date(ms)
  }
  if (isNaN(date.getTime())) return '—'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}`
}

function formatPrice(val: any): string {
  if (val == null || val === '' || isNaN(Number(val))) return String(val || '—')
  const num = Number(val)
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

function formatChange(val: any): string {
  if (val == null || val === '' || isNaN(Number(val))) return '0'
  const num = Number(val)
  return (
    (num > 0 ? '+' : '') +
    num.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  )
}

function formatPercent(val: any): string {
  if (val == null || val === '') return '—'
  if (typeof val === 'string' && val.endsWith('%')) return val
  const num = Number(val)
  if (isNaN(num)) return String(val)
  return (num > 0 ? '+' : '') + num.toFixed(2) + '%'
}

async function fetchYahooFuturesQuote(
  ticker: string
): Promise<{ price: number; change: number; changePercent: number; tradeDate: number | null } | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d`
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 1800 },
    })
    if (!res.ok) return null
    const json = await res.json()
    const result = json?.chart?.result?.[0]
    if (!result) return null

    const meta = result.meta || {}
    const closes: number[] = (result.indicators?.quote?.[0]?.close || []).filter(
      (v: any) => typeof v === 'number' && !isNaN(v)
    )
    const price =
      typeof meta.regularMarketPrice === 'number' && !isNaN(meta.regularMarketPrice)
        ? meta.regularMarketPrice
        : closes[closes.length - 1]
    if (price == null || isNaN(price)) return null

    const prevClose =
      closes.length >= 2
        ? closes[closes.length - 2]
        : typeof meta.chartPreviousClose === 'number' && !isNaN(meta.chartPreviousClose)
        ? meta.chartPreviousClose
        : price

    const change = Number((price - prevClose).toFixed(2))
    const changePercent = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0
    const tradeDate =
      typeof meta.regularMarketTime === 'number'
        ? meta.regularMarketTime
        : result.timestamp?.[result.timestamp.length - 1] ?? null

    return { price, change, changePercent, tradeDate }
  } catch {
    return null
  }
}

let cachedWorldData: WorldMarketData | null = null
let lastWorldDataTime = 0
let inFlightWorldPromise: Promise<WorldMarketData | null> | null = null
const WORLD_DATA_TTL = 5 * 60 * 1000 // 5 phút RAM cache

async function refreshWorldMarketDataFromRemote(snapshotPath: string): Promise<WorldMarketData | null> {
  if (inFlightWorldPromise) return inFlightWorldPromise
  inFlightWorldPromise = (async () => {
    const now = Date.now()
    try {
      const res = await fetch(
        'https://api-finance-t19.24hmoney.vn/v1/ios/world-stock/all',
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(3500), // Timeout 3.5s chống nghẽn server
          next: { revalidate: 1800 }, // 30 phút
        }
      )

      if (!res.ok) {
        console.warn(`[24hMoney API] HTTP error: ${res.status}`)
        return cachedWorldData
      }

      const json = await res.json()
      const d = json?.data || {}

      // 1. World Stock
      const worldStock = (d.world_stock || [])
        .filter(
          (item: any) =>
            item.object_type === 'world_stock' ||
            (!item.name?.includes('Futures') &&
              item.code !== 'US 30' &&
              item.code !== 'US 500' &&
              item.code !== 'US Tech 100')
        )
        .slice(0, 14)
        .map((item: any, idx: number) => {
          const market =
            COUNTRY_MAP[item.code] ||
            COUNTRY_MAP[item.name] ||
            (item.region === 'America'
              ? 'Mỹ'
              : item.region === 'Asia'
              ? 'Châu Á'
              : item.region === 'Europe'
              ? 'Châu Âu'
              : 'TG')
          const changeNum = Number(item.change_price ?? item.change ?? 0)
          return {
            id: item.symbol || item.code || `ws-${idx}`,
            market,
            name: item.name || item.code,
            code: item.code,
            price: formatPrice(item.last_price),
            change: formatChange(item.change_price),
            percent: formatPercent(item.change_percent),
            date: formatDate(item.trade_date),
            direction: changeNum > 0 ? 'up' : changeNum < 0 ? 'down' : 'flat',
          }
        })

      // 2. Commodity (Hàng hóa)
      const commodity = (d.commodity || [])
        .slice(0, 14)
        .map((item: any, idx: number) => {
          const changeNum = Number(item.change_price ?? item.change ?? 0)
          return {
            id: item.symbol || item.code || `com-${idx}`,
            symbol: item.symbol || item.code || item.name,
            code: item.code,
            fullName: item.name,
            market: item.unit || '—',
            name: item.name || item.code,
            price: formatPrice(item.last_price),
            change: formatChange(item.change_price),
            percent: formatPercent(item.change_percent),
            date: formatDate(item.trade_date),
            direction: changeNum > 0 ? 'up' : changeNum < 0 ? 'down' : 'flat',
          }
        })

      // 4 Mặt hàng bổ sung: lấy giá live Yahoo Finance cho Ngô (ZC=F), Đậu tương (ZS=F), Bông (CT=F);
      // Phân Urea (không có mã futures miễn phí) giữ giá tham chiếu World Bank kèm ngày chốt thực tế.
      const [cornQuote, soyQuote, cottonQuote] = await Promise.all([
        fetchYahooFuturesQuote('ZC=F'),
        fetchYahooFuturesQuote('ZS=F'),
        fetchYahooFuturesQuote('CT=F'),
      ])

      const buildLiveOrFallback = (
        base: Omit<MarketItem, 'price' | 'change' | 'percent' | 'date' | 'direction'>,
        quote: { price: number; change: number; changePercent: number; tradeDate: number | null } | null,
        fallback: { price: string; change: string; percent: string; date: string; direction: 'up' | 'down' | 'flat' }
      ): MarketItem => {
        if (!quote) return { ...base, ...fallback }
        return {
          ...base,
          price: formatPrice(quote.price),
          change: formatChange(quote.change),
          percent: formatPercent(quote.changePercent),
          date: quote.tradeDate ? formatDate(quote.tradeDate) : fallback.date,
          direction: quote.change > 0 ? 'up' : quote.change < 0 ? 'down' : 'flat',
        }
      }

      const extraCommodities: MarketItem[] = [
        buildLiveOrFallback(
          {
            id: 'com-corn',
            symbol: 'ZC=F',
            code: 'Corn',
            fullName: 'Ngô (Corn Futures - ZC=F)',
            market: 'USd/Bu',
            name: 'Ngô (Corn)',
          },
          cornQuote,
          { price: '537.75', change: '-8.25', percent: '-1.51%', date: '02/09', direction: 'down' }
        ),
        buildLiveOrFallback(
          {
            id: 'com-soybeans',
            symbol: 'ZS=F',
            code: 'Soybeans',
            fullName: 'Đậu tương (Soybeans Futures - ZS=F)',
            market: 'USd/Bu',
            name: 'Đậu tương (Soybeans)',
          },
          soyQuote,
          { price: '1,303.75', change: '-14.00', percent: '-1.06%', date: '02/09', direction: 'down' }
        ),
        buildLiveOrFallback(
          {
            id: 'com-cotton',
            symbol: 'CT=F',
            code: 'Cotton',
            fullName: 'Bông (Cotton Futures - CT=F)',
            market: 'USd/Lbs',
            name: 'Bông (Cotton)',
          },
          cottonQuote,
          { price: '91.73', change: '-1.41', percent: '-1.51%', date: '02/09', direction: 'down' }
        ),
        {
          id: 'com-urea',
          symbol: 'UREA',
          code: 'Urea',
          fullName: 'Giá phân Urea (Granular FOB — Tham chiếu World Bank)',
          market: 'USD/T',
          name: 'Giá phân Urea',
          price: '439.00',
          change: '+6.50',
          percent: '+1.50%',
          date: '02/09',
          direction: 'up',
        },
      ]

      for (const extra of extraCommodities) {
        if (!commodity.some((c: any) => c.symbol === extra.symbol || c.name.toLowerCase().includes(extra.name.toLowerCase()))) {
          commodity.push(extra)
        }
      }

      // 3. Change Rate (Tỷ giá)
      const changeRate = (d.change_rate || []).slice(0, 14).map((item: any, idx: number) => {
        const changeNum = Number(item.change_price ?? item.change ?? 0)
        const rawPrice = item.Last ?? item.last_price
        const numPrice = typeof rawPrice === 'string' ? parseFloat(rawPrice.replace(/,/g, '')) : Number(rawPrice)
        const formattedPrice = !isNaN(numPrice) ? formatPrice(numPrice) : String(rawPrice || '—')

        const symbolOrCode = item.symbol || item.code || item.text || ''
        const currencyType = symbolOrCode.includes('_') ? symbolOrCode.split('_')[1] : symbolOrCode

        return {
          id: item.symbol || item.code || `rate-${idx}`,
          market: currencyType || 'FX',
          name: item.text || item.name || item.code,
          fullName: item.footer || item.name,
          price: formattedPrice,
          change: formatChange(changeNum),
          percent: formatPercent(item.Percent ?? item.change_percent),
          date: formatDate(item.trade_date || item.last_update),
          direction: changeNum > 0 ? 'up' : changeNum < 0 ? 'down' : 'flat',
        }
      })

      // 4. Gold Price (Giá vàng)
      const goldPrice = (d.gold_price || [])
        .slice(0, 14)
        .map((item: any, idx: number) => {
          const isDomestic =
            !item.symbol?.includes('XAU') &&
            !item.text?.includes('XAU') &&
            !item.footer?.toLowerCase().includes('spot') &&
            !item.extra_name?.toLowerCase().includes('thế giới')
          const changeRaw = item.change ?? item.change_price ?? 0
          const changeNum =
            typeof changeRaw === 'number'
              ? changeRaw
              : Number(String(changeRaw).replace(/,/g, ''))
          const percentRaw = item.Percent ?? item.change_percent
          return {
            id: item.symbol || item.text || `gold-${idx}`,
            market: isDomestic ? 'VN' : 'TG',
            name: item.text || item.footer,
            fullName: item.footer || item.text,
            price: item.Last ? String(item.Last) : formatPrice(item.last_price),
            change: formatChange(changeRaw),
            percent: formatPercent(percentRaw),
            date: formatDate(item.last_update || item.trade_date),
            direction:
              changeNum > 0
                ? 'up'
                : changeNum < 0
                ? 'down'
                : item.Css === 'up'
                ? 'up'
                : item.Css === 'dn'
                ? 'down'
                : 'flat',
          }
        })

      // 5. Crypto (Tiền mã hóa)
      const crypto = (d.stock_crypto || []).slice(0, 14).map((item: any, idx: number) => {
        const changeNum = Number(item.change ?? item.percent_change_24h ?? 0)
        return {
          id: item.id || item.symbol || `crypto-${idx}`,
          market: item.symbol || 'COIN',
          name: item.name,
          symbol: item.symbol,
          price: formatPrice(item.price_usd) + ' $',
          change: formatChange(item.change),
          percent: formatPercent(item.percent_change_24h),
          date: formatDate(item.last_updated),
          direction: changeNum > 0 ? 'up' : changeNum < 0 ? 'down' : 'flat',
        }
      })

      const result: WorldMarketData = {
        updatedAt: new Date(now).toISOString(),
        worldStock,
        commodity,
        changeRate,
        goldPrice,
        crypto,
      }

      cachedWorldData = result
      lastWorldDataTime = now

      if (process.env.NODE_ENV !== 'development') {
        try {
          fs.writeFileSync(snapshotPath, JSON.stringify(result))
        } catch {}
      }

      return result
    } catch (err) {
      console.error('[Market Service] Error fetching data:', err)
      return cachedWorldData
    } finally {
      inFlightWorldPromise = null
    }
  })()
  return inFlightWorldPromise
}

export async function fetchWorldMarketData(): Promise<WorldMarketData | null> {
  const now = Date.now()
  if (cachedWorldData && now - lastWorldDataTime < WORLD_DATA_TTL) {
    return cachedWorldData
  }

  const snapshotPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'world_market_snapshot.json')

  // Stale-While-Revalidate: Ưu tiên trả snapshot/cache nội bộ ngay (<1ms), làm mới ngầm không chặn SSR
  if (cachedWorldData) {
    refreshWorldMarketDataFromRemote(snapshotPath).catch(() => {})
    return cachedWorldData
  }

  if (fs.existsSync(snapshotPath)) {
    try {
      const snap = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8')) as WorldMarketData
      if (!snap.updatedAt) {
        try {
          snap.updatedAt = fs.statSync(snapshotPath).mtime.toISOString()
        } catch {}
      }
      cachedWorldData = snap
      refreshWorldMarketDataFromRemote(snapshotPath).catch(() => {})
      return snap
    } catch {}
  }

  return await refreshWorldMarketDataFromRemote(snapshotPath)
}
