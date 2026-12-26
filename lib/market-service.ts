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
  // Luôn quy đổi theo múi giờ Việt Nam (UTC+7) để tránh lệch ngày trên VPS chạy UTC
  const vnDate = new Date(date.getTime() + 7 * 3600 * 1000)
  const day = String(vnDate.getUTCDate()).padStart(2, '0')
  const month = String(vnDate.getUTCMonth() + 1).padStart(2, '0')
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
const WORLD_DATA_TTL = 5 * 60 * 1000 // 5 phút soft TTL RAM cache
const WORLD_HARD_STALE_MS = 30 * 60 * 1000 // 30 phút hard expiry: ép await lấy giá mới tránh kẹt dữ liệu cũ nhiều giờ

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

      // 2. Commodity (Hàng hóa từ 24hMoney, chuẩn hóa symbol STEEL -> STEEL_SHFE để khớp đúng đơn vị CNY/T)
      const commodity = (d.commodity || [])
        .slice(0, 14)
        .map((item: any, idx: number) => {
          const changeNum = Number(item.change_price ?? item.change ?? 0)
          const rawSym = String(item.symbol || item.code || item.name || '').toUpperCase().trim()
          const isShfeSteel = rawSym === 'STEEL'
          return {
            id: item.symbol || item.code || `com-${idx}`,
            symbol: isShfeSteel ? 'STEEL_SHFE' : (item.symbol || item.code || item.name),
            code: item.code,
            fullName: isShfeSteel ? 'Thép thanh Thượng Hải (SHFE - CNY/T)' : item.name,
            market: item.unit || '—',
            name: isShfeSteel ? 'Thép Thượng Hải' : (item.name || item.code),
            price: formatPrice(item.last_price),
            change: formatChange(item.change_price),
            percent: formatPercent(item.change_percent),
            date: formatDate(item.trade_date),
            direction: changeNum > 0 ? 'up' : changeNum < 0 ? 'down' : 'flat',
          }
        })

      // Bổ sung 4 mặt hàng chu kỳ quan trọng + Lợi suất TPCP Mỹ 10Y (^TNX) từ Yahoo Finance
      const [hrcQuote, ironQuote, cornQuote, soyQuote, us10yQuote] = await Promise.all([
        fetchYahooFuturesQuote('HRC=F'),
        fetchYahooFuturesQuote('TIO=F'),
        fetchYahooFuturesQuote('ZC=F'),
        fetchYahooFuturesQuote('ZS=F'),
        fetchYahooFuturesQuote('^TNX'),
      ])

      const extraLiveSpecs: Array<{
        base: Omit<MarketItem, 'price' | 'change' | 'percent' | 'date' | 'direction'>
        quote: { price: number; change: number; changePercent: number; tradeDate: number | null } | null
      }> = [
        {
          base: {
            id: 'com-hrc',
            symbol: 'HRC=F',
            code: 'HRC',
            fullName: 'Thép cuộn nóng HRC (Mỹ - CME)',
            market: 'USD/T',
            name: 'Thép HRC (Mỹ)',
          },
          quote: hrcQuote,
        },
        {
          base: {
            id: 'com-iron',
            symbol: 'TIO=F',
            code: 'Iron Ore',
            fullName: 'Quặng sắt 62% Fe (SGX/CME)',
            market: 'USD/T',
            name: 'Quặng sắt 62%',
          },
          quote: ironQuote,
        },
        {
          base: {
            id: 'com-corn',
            symbol: 'ZC=F',
            code: 'Corn',
            fullName: 'Ngô (Corn Futures - ZC=F)',
            market: 'USd/Bu',
            name: 'Ngô (Corn)',
          },
          quote: cornQuote,
        },
        {
          base: {
            id: 'com-soybeans',
            symbol: 'ZS=F',
            code: 'Soybeans',
            fullName: 'Đậu tương (Soybeans Futures - ZS=F)',
            market: 'USd/Bu',
            name: 'Đậu tương (Soybeans)',
          },
          quote: soyQuote,
        },
      ]

      for (const { base, quote } of extraLiveSpecs) {
        if (!quote) continue
        if (!commodity.some((c: any) => c.symbol === base.symbol)) {
          commodity.push({
            ...base,
            price: formatPrice(quote.price),
            change: formatChange(quote.change),
            percent: formatPercent(quote.changePercent),
            date: quote.tradeDate ? formatDate(quote.tradeDate) : '—',
            direction: quote.change > 0 ? 'up' : quote.change < 0 ? 'down' : 'flat',
          })
        }
      }

      // 3. Change Rate (Tỷ giá & Lợi suất TPCP Mỹ 10Y)
      const changeRate: MarketItem[] = (d.change_rate || []).slice(0, 14).map((item: any, idx: number) => {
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

      if (us10yQuote && !changeRate.some((r) => r.id === 'us10y')) {
        const us10yItem: MarketItem = {
          id: 'us10y',
          symbol: '^TNX',
          market: 'US10Y',
          name: 'Lợi suất TPCP Mỹ 10Y',
          fullName: 'US 10-Year Treasury Yield (%)',
          price: `${us10yQuote.price.toFixed(2)}%`,
          change: formatChange(us10yQuote.change),
          percent: formatPercent(us10yQuote.changePercent),
          date: us10yQuote.tradeDate ? formatDate(us10yQuote.tradeDate) : '—',
          direction: us10yQuote.change > 0 ? 'up' : us10yQuote.change < 0 ? 'down' : 'flat',
        }
        // Đặt ngay sau DXY (US Dollar Index) để dễ theo dõi cùng USD/VND
        const insertAt = changeRate.length > 0 ? 1 : 0
        changeRate.splice(insertAt, 0, us10yItem)
      }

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
          const tmpPath = `${snapshotPath}.tmp`
          fs.writeFileSync(tmpPath, JSON.stringify(result), 'utf-8')
          fs.renameSync(tmpPath, snapshotPath)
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

  // Stale-While-Revalidate có ngưỡng hard-expiry 30 phút:
  // Nếu dữ liệu cũ dưới 30 phút -> trả ngay (<1ms) và làm mới nền; nếu quá 30 phút -> await làm mới để tránh kẹt giá cũ nhiều giờ.
  if (cachedWorldData) {
    if (now - lastWorldDataTime < WORLD_HARD_STALE_MS) {
      refreshWorldMarketDataFromRemote(snapshotPath).catch(() => {})
      return cachedWorldData
    }
    return (await refreshWorldMarketDataFromRemote(snapshotPath)) ?? cachedWorldData
  }

  if (fs.existsSync(snapshotPath)) {
    try {
      const snap = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8')) as WorldMarketData
      const snapMtime = fs.statSync(snapshotPath).mtimeMs
      if (!snap.updatedAt) {
        snap.updatedAt = new Date(snapMtime).toISOString()
      }
      const snapTimeMs = Date.parse(snap.updatedAt) || snapMtime
      cachedWorldData = snap
      lastWorldDataTime = snapTimeMs
      if (now - snapTimeMs < WORLD_HARD_STALE_MS) {
        refreshWorldMarketDataFromRemote(snapshotPath).catch(() => {})
        return snap
      }
      return (await refreshWorldMarketDataFromRemote(snapshotPath)) ?? snap
    } catch {}
  }

  return await refreshWorldMarketDataFromRemote(snapshotPath)
}
