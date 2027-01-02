import fs from 'node:fs'
import path from 'node:path'
import { readLiveJsonFile } from './live-json-cache'

const INSIDER_SNAPSHOT_PATH = path.resolve(
  /*turbopackIgnore: true*/ process.cwd(),
  'data',
  'insider_actions_snapshot.json'
)

function readInsiderSnapshot(): InsiderActionRecord[] {
  const raw = readLiveJsonFile<InsiderActionRecord[] | { items?: InsiderActionRecord[] }>(
    INSIDER_SNAPSHOT_PATH,
    []
  )
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.items)) return raw.items
  return []
}

export interface InsiderActionRecord {
  id: string
  date: string // dd/mm/yyyy
  rawDate: string // m/d/yyyy
  symbol: string
  companyName: string
  name: string
  position: string // Translated to Vietnamese
  rawPosition: string
  transaction: string // Translated to Vietnamese (Đăng ký mua, Đăng ký bán...)
  rawTransaction: string
  actionType: 'BUY' | 'SELL' | 'OTHER'
  isRegistration: boolean // true = Đăng ký mua/bán, false = Đã thực hiện mua/bán
  shares: number
  sharesFormatted: string
  price: number | null
  estimatedValue: number | null // in billion VND
}

export interface InsiderActionsResponse {
  items: InsiderActionRecord[]
  lastUpdated: string
  totalCount: number
}

// In-memory cache (lưu trên globalThis để ổn định qua HMR & tránh cào trùng)
const globalForInsider = globalThis as unknown as {
  __insiderActionsCache?: InsiderActionRecord[] | null
  __insiderLastFetchTime?: number
  __insiderInFlightPromise?: Promise<InsiderActionRecord[]> | null
  __insiderSymbolCache?: Map<string, { items: InsiderActionRecord[]; expiresAt: number }>
}
if (!globalForInsider.__insiderSymbolCache) {
  globalForInsider.__insiderSymbolCache = new Map()
}
const symbolActionsCache = globalForInsider.__insiderSymbolCache
const CACHE_TTL_MS = 3 * 60 * 1000 // 3 phút RAM cache
const MIN_FORCE_COOLDOWN_MS = 90 * 1000 // Chống spam: tối thiểu 90 giây kể cả khi force=true
const SYMBOL_CACHE_TTL_MS = 5 * 60 * 1000 // 5 phút

export function getInsiderActionsLastUpdated(): number {
  if (globalForInsider.__insiderLastFetchTime) {
    return globalForInsider.__insiderLastFetchTime
  }
  try {
    if (fs.existsSync(INSIDER_SNAPSHOT_PATH)) {
      return fs.statSync(INSIDER_SNAPSHOT_PATH).mtimeMs
    }
  } catch {}
  return 0
}

// Position dictionary translation
const POSITION_MAP: Record<string, string> = {
  'chairman of board': 'Chủ tịch HĐQT',
  'deputy chairman of board': 'Phó Chủ tịch HĐQT',
  'vice chairman of board': 'Phó Chủ tịch HĐQT',
  'board member': 'Thành viên HĐQT',
  'member of the bod': 'Thành viên HĐQT',
  'chief of executive officer': 'Tổng Giám đốc (CEO)',
  'ceo': 'Tổng Giám đốc (CEO)',
  'general director': 'Tổng Giám đốc',
  'deputy ceo': 'Phó Tổng Giám đốc',
  'deputy general director': 'Phó Tổng Giám đốc',
  'deputy director': 'Phó Giám đốc',
  'chief financial officer': 'Giám đốc Tài chính (CFO)',
  'cfo': 'Giám đốc Tài chính (CFO)',
  'chief accountant': 'Kế toán trưởng',
  'representative spokesman': 'Người đại diện CBTT',
  'spokesman': 'Người đại diện CBTT',
  'control member': 'Thành viên Ban Kiểm soát',
  'head of supervisory board': 'Trưởng Ban Kiểm soát',
  'member of supervisory board': 'Thành viên Ban Kiểm soát',
  'supervisory board member': 'Thành viên Ban Kiểm soát',
  'secretary': 'Thư ký HĐQT',
  'person related to': 'Người có liên quan',
  'related person': 'Người có liên quan',
  'major shareholder': 'Cổ đông lớn',
  'internal shareholder': 'Cổ đông nội bộ',
}

export function translatePosition(pos: string): string {
  if (!pos || pos === '---' || pos.trim() === '') return 'Người liên quan / Khác'
  const clean = pos.trim().toLowerCase()
  if (POSITION_MAP[clean]) return POSITION_MAP[clean]
  for (const [k, v] of Object.entries(POSITION_MAP)) {
    if (clean.includes(k)) return v
  }
  return pos
}

const TRANSACTION_MAP: Record<string, { vi: string; action: 'BUY' | 'SELL' | 'OTHER'; isReg: boolean }> = {
  'registered to purchase': { vi: 'Đăng ký mua', action: 'BUY', isReg: true },
  'registered to sell': { vi: 'Đăng ký bán', action: 'SELL', isReg: true },
  'purchased': { vi: 'Đã mua', action: 'BUY', isReg: false },
  'sold': { vi: 'Đã bán', action: 'SELL', isReg: false },
  'stock right purchased': { vi: 'Đã mua quyền mua', action: 'BUY', isReg: false },
  'stock right sold': { vi: 'Đã bán quyền mua', action: 'SELL', isReg: false },
  'registered to purchase stock right': { vi: 'Đăng ký mua quyền mua', action: 'BUY', isReg: true },
  'registered to sell stock right': { vi: 'Đăng ký bán quyền mua', action: 'SELL', isReg: true },
}

export function translateTransaction(tx: string): { vi: string; action: 'BUY' | 'SELL' | 'OTHER'; isReg: boolean } {
  if (!tx) return { vi: 'Khác', action: 'OTHER', isReg: false }
  const clean = tx.trim().toLowerCase()
  if (TRANSACTION_MAP[clean]) return TRANSACTION_MAP[clean]
  if (clean.includes('purchase') || clean.includes('buy')) {
    return { vi: clean.includes('register') ? 'Đăng ký mua' : 'Đã mua', action: 'BUY', isReg: clean.includes('register') }
  }
  if (clean.includes('sell')) {
    return { vi: clean.includes('register') ? 'Đăng ký bán' : 'Đã bán', action: 'SELL', isReg: clean.includes('register') }
  }
  return { vi: tx, action: 'OTHER', isReg: false }
}

export function formatVnDate(dateStr: string): string {
  if (!dateStr) return ''
  const parts = dateStr.split('/')
  if (parts.length === 3) {
    const m = parts[0].padStart(2, '0')
    const d = parts[1].padStart(2, '0')
    const y = parts[2]
    return `${d}/${m}/${y}`
  }
  return dateStr
}

// Company Manifest Cache (tự làm mới theo mtimeMs qua readLiveJsonFile)
const INSIDER_MANIFEST_PATH = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'data', 'longlive_manifest.json')
let cachedManifestObjRef: any = null
let companyMapCache: Record<string, { name: string; px: number | null }> = {}

function getCompanyMap(): Record<string, { name: string; px: number | null }> {
  const data = readLiveJsonFile<{ items?: Array<{ t?: string; n?: string; px?: number }> } | null>(
    INSIDER_MANIFEST_PATH,
    null
  )
  if (data && data !== cachedManifestObjRef) {
    cachedManifestObjRef = data
    const map: Record<string, { name: string; px: number | null }> = {}
    const items = data.items || []
    for (const it of items) {
      if (it.t) {
        map[it.t.toUpperCase()] = {
          name: it.n || '',
          px: typeof it.px === 'number' ? it.px : null,
        }
      }
    }
    companyMapCache = map
  }
  return companyMapCache
}

const STOCKBIZ_URL = 'http://en.stockbiz.vn/InsiderActionsStats.aspx'
const CTRL_ID = 'ctl00_webPartManager_wp303436996_wp32423248_cbInsiderActions'

async function fetchStockbizPage(startIndex = 0, symbol = ''): Promise<string> {
  const params = new URLSearchParams()
  params.append(`Cart_${CTRL_ID}_Callback_Param`, symbol)
  params.append(`Cart_${CTRL_ID}_Callback_Param`, '-1')
  params.append(`Cart_${CTRL_ID}_Callback_Param`, '1753-01-01')
  params.append(`Cart_${CTRL_ID}_Callback_Param`, '-1')
  params.append(`Cart_${CTRL_ID}_Callback_Param`, String(startIndex))

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 6000)

  try {
    const res = await fetch(STOCKBIZ_URL, {
      method: 'POST',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Referer': STOCKBIZ_URL,
      },
      body: params.toString(),
      signal: controller.signal,
    })
    clearTimeout(timeoutId)
    if (!res.ok) return ''
    return await res.text()
  } catch (err) {
    clearTimeout(timeoutId)
    console.warn(`[InsiderActions] Failed to fetch Stockbiz page ${startIndex}:`, err)
    return ''
  }
}

function parseInsiderTableHtml(html: string): InsiderActionRecord[] {
  if (!html) return []
  const items: InsiderActionRecord[] = []
  const companyMap = getCompanyMap()

  const trMatches = html.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || []
  for (const tr of trMatches) {
    const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
    )

    if (tds.length >= 6) {
      const [rawDate, rawSymbol, rawName, rawPos, rawTx, rawShares] = tds
      if (
        rawDate.toLowerCase() === 'date' ||
        rawSymbol.toLowerCase() === 'symbol' ||
        !rawDate.includes('/')
      ) {
        continue
      }

      const symbol = rawSymbol.toUpperCase().trim()
      if (!symbol || !/^[A-Z0-9]{3,4}$/.test(symbol)) continue

      const shares = parseInt(rawShares.replace(/,/g, '').replace(/\./g, ''), 10) || 0
      const txInfo = translateTransaction(rawTx)
      const position = translatePosition(rawPos)
      const date = formatVnDate(rawDate)

      const companyInfo = companyMap[symbol]
      const companyName = companyInfo?.name || symbol
      const price = companyInfo?.px || null

      let estimatedValue: number | null = null
      if (price && shares > 0) {
        // price in thousand VND (e.g. 24.5 means 24,500 VND), value in billion VND
        estimatedValue = parseFloat(((shares * (price * 1000)) / 1_000_000_000).toFixed(2))
      }

      // Generate stable deterministic ID
      const safeName = rawName.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 15)
      const id = `ia_${symbol}_${date.replace(/\//g, '')}_${shares}_${safeName}`

      items.push({
        id,
        date,
        rawDate,
        symbol,
        companyName,
        name: rawName,
        position,
        rawPosition: rawPos,
        transaction: txInfo.vi,
        rawTransaction: rawTx,
        actionType: txInfo.action,
        isRegistration: txInfo.isReg,
        shares,
        sharesFormatted: shares.toLocaleString('vi-VN'),
        price,
        estimatedValue,
      })
    }
  }

  return items
}

/**
 * Quét toàn bộ giao dịch nội bộ từ Stockbiz (khoảng 80-100 giao dịch mới nhất)
 */
export async function getInsiderActions(options?: {
  symbol?: string
  force?: boolean
  limit?: number
}): Promise<InsiderActionRecord[]> {
  const now = Date.now()
  const force = options?.force ?? false
  const symbol = options?.symbol?.toUpperCase().trim() || ''

  // Nếu tìm theo mã cụ thể, kiểm tra RAM cache trước, nếu chưa có thì fetch từ Stockbiz
  if (symbol) {
    const cached = symbolActionsCache.get(symbol)
    if (!force && cached && cached.expiresAt > now) {
      return options?.limit ? cached.items.slice(0, options.limit) : cached.items
    }
    try {
      const html = await fetchStockbizPage(0, symbol)
      const items = parseInsiderTableHtml(html)
      if (items.length > 0) {
        symbolActionsCache.set(symbol, { items, expiresAt: now + SYMBOL_CACHE_TTL_MS })
        return options?.limit ? items.slice(0, options.limit) : items
      }
      const fallback = (cached?.items?.length ? cached.items : readInsiderSnapshot().filter((it) => it.symbol === symbol))
      return options?.limit ? fallback.slice(0, options.limit) : fallback
    } catch {
      const fallback = (cached?.items?.length ? cached.items : readInsiderSnapshot().filter((it) => it.symbol === symbol))
      return options?.limit ? fallback.slice(0, options.limit) : fallback
    }
  }

  const cached = globalForInsider.__insiderActionsCache
  const lastFetch = globalForInsider.__insiderLastFetchTime || 0
  const elapsed = lastFetch ? now - lastFetch : Infinity

  // Cache hit (tôn trọng TTL 3 phút và cooldown 90s kể cả khi force=true để bảo vệ IP VPS)
  if (cached && cached.length > 0) {
    if ((!force && elapsed < CACHE_TTL_MS) || (force && elapsed < MIN_FORCE_COOLDOWN_MS)) {
      return options?.limit ? cached.slice(0, options.limit) : cached
    }
  }

  // True Stale-While-Revalidate (SWR): với yêu cầu bình thường (!force), trả ngay dữ liệu RAM hoặc snapshot đĩa (~0ms)
  // rồi mới cào Stockbiz cập nhật ngầm trong background.
  let immediateStale: InsiderActionRecord[] | null = null
  if (!force) {
    if (cached && cached.length > 0) {
      immediateStale = cached
    } else {
      const diskFallback = readInsiderSnapshot()
      if (diskFallback.length > 0) {
        globalForInsider.__insiderActionsCache = diskFallback
        immediateStale = diskFallback
      }
    }
  }

  // Promise coalescing: nhiều request đồng thời chỉ chạy đúng 1 lượt cào Stockbiz
  if (globalForInsider.__insiderInFlightPromise) {
    if (immediateStale) {
      return options?.limit ? immediateStale.slice(0, options.limit) : immediateStale
    }
    const shared = await globalForInsider.__insiderInFlightPromise
    return options?.limit ? shared.slice(0, options.limit) : shared
  }

  globalForInsider.__insiderInFlightPromise = (async () => {
    try {
      // Quét 4 trang song song (0, 20, 40, 60) -> 80 giao dịch gần nhất
      const pages = await Promise.all([
        fetchStockbizPage(0),
        fetchStockbizPage(20),
        fetchStockbizPage(40),
        fetchStockbizPage(60),
      ])

      const allItems: InsiderActionRecord[] = []
      const seenIds = new Set<string>()

      for (const html of pages) {
        const parsed = parseInsiderTableHtml(html)
        for (const item of parsed) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id)
            allItems.push(item)
          }
        }
      }

      if (allItems.length > 0) {
        globalForInsider.__insiderActionsCache = allItems
        globalForInsider.__insiderLastFetchTime = Date.now()

        // Lập chỉ mục theo từng mã cổ phiếu để trang chi tiết mã tra cứu tức thì < 1ms
        const bySym = new Map<string, InsiderActionRecord[]>()
        for (const item of allItems) {
          if (!bySym.has(item.symbol)) bySym.set(item.symbol, [])
          bySym.get(item.symbol)!.push(item)
        }
        const expiresAt = Date.now() + SYMBOL_CACHE_TTL_MS
        for (const [symKey, symItems] of bySym.entries()) {
          symbolActionsCache.set(symKey, { items: symItems, expiresAt })
        }
        return allItems
      }

      if (globalForInsider.__insiderActionsCache && globalForInsider.__insiderActionsCache.length > 0) {
        return globalForInsider.__insiderActionsCache
      }
      const diskFallback = readInsiderSnapshot()
      if (diskFallback.length > 0) {
        globalForInsider.__insiderActionsCache = diskFallback
      }
      return diskFallback
    } catch (err) {
      console.error('[InsiderActions] Error fetching all pages:', err)
      if (globalForInsider.__insiderActionsCache && globalForInsider.__insiderActionsCache.length > 0) {
        return globalForInsider.__insiderActionsCache
      }
      return readInsiderSnapshot()
    } finally {
      globalForInsider.__insiderInFlightPromise = null
    }
  })()

  if (immediateStale) {
    globalForInsider.__insiderInFlightPromise.catch(() => {})
    return options?.limit ? immediateStale.slice(0, options.limit) : immediateStale
  }

  const result = await globalForInsider.__insiderInFlightPromise
  return options?.limit ? result.slice(0, options.limit) : result
}
