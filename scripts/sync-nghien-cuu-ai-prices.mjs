/**
 * Cập nhật snapshot giá đóng cửa mới nhất cho Kho Nghiên Cứu Chuyên Sâu AI
 * -> Ghi ra data/nghien_cuu_ai_live_prices.json (phục vụ bản SSR/ISR công khai trên /nghien-cuu-ai).
 *
 * Nguồn ưu tiên:
 *  1. 24hMoney Live Quote API (lấy giá đóng cửa, +/- phiên, trading_date chính xác)
 *  2. Fallback: data/longlive_manifest.json + giữ nguyên bản cũ nếu 1 mã tạm lỗi mạng
 *
 * Cách dùng:
 *   node scripts/sync-nghien-cuu-ai-prices.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT_DIR, 'data')

const SNAPSHOT_PATH = path.join(DATA_DIR, 'nghien_cuu_ai_snapshot.json')
const LIVE_PRICES_PATH = path.join(DATA_DIR, 'nghien_cuu_ai_live_prices.json')
const MANIFEST_PATH = path.join(DATA_DIR, 'longlive_manifest.json')

const REQUEST_HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
}

function normalizePriceK(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return null
  const val = n > 500 ? n / 1000 : n
  return Math.round(val * 100) / 100
}

function isoDateToVnMiddayMs(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d, 8, 0, 0) // 15:00 VN
}

async function fetch24hMoneyQuote(symbol) {
  const sym = symbol.toUpperCase().trim()
  try {
    const url = `https://api-finance-t19.24hmoney.vn/v2/ios/stock/detail-even-deactivate?symbol=${encodeURIComponent(sym.toLowerCase())}`
    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return null
    const json = await res.json()
    const d = json?.data
    if (!d) return null

    const price = normalizePriceK(d.match_price ?? d.close_price ?? d.price)
    if (price == null) return null

    const prevClose = normalizePriceK(d.basic_price)
    const rawChange = Number(d.change)
    const change = Number.isFinite(rawChange)
      ? Math.round((Math.abs(rawChange) > 500 ? rawChange / 1000 : rawChange) * 100) / 100
      : prevClose != null
        ? Math.round((price - prevClose) * 100) / 100
        : 0

    const rawPct = Number(d.change_percent)
    const changePercent = Number.isFinite(rawPct)
      ? Math.round(rawPct * 100) / 100
      : prevClose && prevClose > 0
        ? Math.round(((price - prevClose) / prevClose) * 10000) / 100
        : 0

    const tradingDate =
      Number(d.trading_date) || (d.updated_at ? Number(d.updated_at) * 1000 : Date.now())

    return {
      price,
      change,
      changePercent,
      tradingDate,
      updatedAt: new Date().toISOString(),
    }
  } catch {
    return null
  }
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length)
  let nextIdx = 0
  async function next() {
    while (nextIdx < items.length) {
      const idx = nextIdx++
      results[idx] = await worker(items[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()))
  return results
}

async function main() {
  const start = Date.now()
  let existing = {}
  if (fs.existsSync(LIVE_PRICES_PATH)) {
    try {
      existing = JSON.parse(fs.readFileSync(LIVE_PRICES_PATH, 'utf-8')) || {}
    } catch {}
  }

  const tickerSet = new Set(Object.keys(existing).map((k) => k.toUpperCase().trim()))

  if (fs.existsSync(SNAPSHOT_PATH)) {
    try {
      const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf-8'))
      const reports = Array.isArray(snap) ? snap : snap?.reports || []
      for (const r of reports) {
        const t = String(r?.ticker || '').toUpperCase().trim()
        if (t && t !== 'MACRO' && /^[A-Z0-9]{2,5}$/.test(t)) {
          tickerSet.add(t)
        }
      }
    } catch {}
  }

  const manifestMap = new Map()
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      const m = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'))
      for (const it of m.items || []) {
        if (it?.t) manifestMap.set(String(it.t).toUpperCase().trim(), it)
      }
    } catch {}
  }

  const tickers = Array.from(tickerSet).sort()
  if (tickers.length === 0) {
    console.warn('⚠️ Không tìm thấy mã nghiên cứu AI nào để cập nhật giá.')
    process.exit(0)
  }

  let liveCount = 0
  let fallbackCount = 0
  const nextData = {}

  const fetched = await runWithConcurrency(tickers, 12, async (sym) => {
    const q = await fetch24hMoneyQuote(sym)
    return [sym, q]
  })

  for (const [sym, q] of fetched) {
    if (q) {
      nextData[sym] = q
      liveCount++
      continue
    }

    const m = manifestMap.get(sym)
    const mPx = m ? normalizePriceK(m.px) : null
    if (mPx != null) {
      nextData[sym] = {
        price: mPx,
        change: existing[sym]?.change ?? 0,
        changePercent: existing[sym]?.changePercent ?? 0,
        tradingDate: isoDateToVnMiddayMs(m.d) ?? existing[sym]?.tradingDate ?? Date.now(),
        updatedAt: new Date().toISOString(),
      }
      fallbackCount++
    } else if (existing[sym]) {
      nextData[sym] = existing[sym]
      fallbackCount++
    }
  }

  const tmpPath = `${LIVE_PRICES_PATH}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(nextData, null, 2), 'utf-8')
  fs.renameSync(tmpPath, LIVE_PRICES_PATH)

  const elapsed = ((Date.now() - start) / 1000).toFixed(1)
  console.log(
    `✅ Đã cập nhật data/nghien_cuu_ai_live_prices.json: ${liveCount} mã live (24hMoney), ${fallbackCount} mã fallback (${tickers.length} mã) trong ${elapsed}s`
  )
}

main().catch((err) => {
  console.error('❌ Lỗi sync-nghien-cuu-ai-prices:', err)
  process.exit(1)
})
