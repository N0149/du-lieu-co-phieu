import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { getReadOnlyDb } from './sqlite-cache'

export interface CompanyReportItem {
  id: string
  symbol: string
  title: string
  slug: string
  source: string
  date: string
  displayDate: string
  recommendation: string | null
  targetPrice: number | null
  pageCount: number
  description: string
  downloadUrl: string
  thumbnailUrl: string
}

const CIPHER_KEY_HEX = 'fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5'
const API_BASE_URL = 'https://api.ruatichsan.com/api/v1/data/public/analyst-reports/company'
const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports.db')

let cryptoKeyCache: CryptoKey | null = null

const RTZ1_MAGIC = [82, 84, 90, 49]

function isRtz1Compressed(buf: Uint8Array): boolean {
  if (!buf || buf.length < RTZ1_MAGIC.length) return false
  return RTZ1_MAGIC.every((b, i) => buf[i] === b)
}

async function decompressRtz1Gzip(buf: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(buf)
      controller.close()
    },
  }).pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function getCryptoKey(): Promise<CryptoKey> {
  if (cryptoKeyCache) return cryptoKeyCache
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  cryptoKeyCache = await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['decrypt'])
  return cryptoKeyCache
}

async function decryptApiResponse(res: Response): Promise<any> {
  if (res.headers.get('X-Encrypted') !== '1') {
    return await res.json()
  }
  const buf = await res.arrayBuffer()
  const key = await getCryptoKey()
  const rawBytes = new Uint8Array(buf)
  const iv = rawBytes.slice(0, 12)
  const ciphertext = rawBytes.slice(12)
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  const decryptedBytes = new Uint8Array(decryptedBuf)
  const finalBytes = isRtz1Compressed(decryptedBytes)
    ? await decompressRtz1Gzip(decryptedBytes.subarray(RTZ1_MAGIC.length))
    : decryptedBytes
  return JSON.parse(new TextDecoder().decode(finalBytes))
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return ''
  const parts = dateStr.split('-')
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
  return dateStr
}

export function extractRecAndTarget(
  title: string,
  desc: string,
  rawRec: string | null,
  rawTarget: number | null,
): { rec: string | null; target: number | null } {
  let rec = rawRec ? rawRec.trim() : null
  let target = rawTarget != null && rawTarget > 0 ? Number(rawTarget) : null
  const text = `${title} ${desc || ''}`.toUpperCase()

  if (!rec) {
    if (
      text.includes('KHUYẾN NGHỊ MUA') ||
      text.includes('KHẢ QUAN') ||
      text.includes('OUTPERFORM') ||
      text.includes('BUY')
    ) {
      rec = 'MUA'
    } else if (text.includes('TĂNG TỶ TRỌNG') || text.includes('ACCUMULATE')) {
      rec = 'TĂNG TỶ TRỌNG'
    } else if (
      text.includes('KHUYẾN NGHỊ BÁN') ||
      text.includes('GIẢM TỶ TRỌNG') ||
      text.includes('UNDERPERFORM') ||
      text.includes('SELL')
    ) {
      rec = 'BÁN'
    } else if (
      text.includes('NẮM GIỮ') ||
      text.includes('TRUNG LẬP') ||
      text.includes('HOLD') ||
      text.includes('NEUTRAL')
    ) {
      rec = 'NẮM GIỮ'
    }
  }

  if (!target) {
    const m = `${title} ${desc || ''}`.match(
      /giá mục tiêu\s*(?:là|khoảng|lên|đạt)?\s*[:\s]*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,6})/i,
    )
    if (m && m[1]) {
      const clean = m[1].replace(/[.,]/g, '')
      const num = Number(clean)
      if (num >= 1000 && num <= 1000000) target = num
    }
  }

  return { rec, target }
}

export function getLocalCompanyReports(symbol: string): CompanyReportItem[] | null {
  const ticker = symbol.toUpperCase().trim()
  const db = getReadOnlyDb(DB_PATH)
  if (!db) return null

  try {
    const rows = db
      .prepare(
        `
      SELECT 
        id,
        symbol,
        title,
        slug,
        source,
        date,
        display_date as displayDate,
        recommendation,
        target_price as targetPrice,
        page_count as pageCount,
        description,
        download_url as downloadUrl,
        thumbnail_url as thumbnailUrl
      FROM company_reports
      WHERE symbol = ?
      ORDER BY date DESC
    `,
      )
      .all(ticker) as any[]

    if (rows && rows.length > 0) {
      const clean = rows
        .map((r) => {
          const { rec, target } = extractRecAndTarget(
            r.title,
            r.description,
            r.recommendation,
            r.targetPrice,
          )
          return {
            id: String(r.id),
            symbol: r.symbol,
            title: r.title,
            slug: r.slug || '',
            source: r.source || 'Khác',
            date: r.date || '',
            displayDate: r.displayDate || formatDisplayDate(r.date),
            recommendation: rec,
            targetPrice: target,
            pageCount: Number(r.pageCount) || 0,
            description: r.description || '',
            downloadUrl: sanitizeExternalReportUrl(r.downloadUrl, r.slug),
            thumbnailUrl: r.thumbnailUrl || '',
          }
        })
        .filter((r) => Boolean(r.downloadUrl))
      return clean.length > 0 ? clean : null
    }
    return null
  } catch {
    return null
  }
}

export function saveLocalCompanyReports(symbol: string, reports: CompanyReportItem[]): void {
  const ticker = symbol.toUpperCase().trim()
  if (!fs.existsSync(/*turbopackIgnore: true*/ DATA_DIR)) {
    try {
      fs.mkdirSync(/*turbopackIgnore: true*/ DATA_DIR, { recursive: true })
    } catch {}
  }

  try {
    const db = new DatabaseSync(/*turbopackIgnore: true*/ DB_PATH)
    try {
      db.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL;')
      db.exec(`
        CREATE TABLE IF NOT EXISTS company_reports (
          id TEXT PRIMARY KEY,
          symbol TEXT NOT NULL,
          title TEXT NOT NULL,
          slug TEXT,
          source TEXT,
          date TEXT,
          display_date TEXT,
          recommendation TEXT,
          target_price REAL,
          page_count INTEGER,
          description TEXT,
          download_url TEXT,
          thumbnail_url TEXT,
          pdf_key TEXT,
          thumb_key TEXT,
          created_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_company_symbol ON company_reports (symbol);
        CREATE INDEX IF NOT EXISTS idx_company_date ON company_reports (date);
      `)

      const stmt = db.prepare(`
        INSERT INTO company_reports (
          id, symbol, title, slug, source, date, display_date,
          recommendation, target_price, page_count, description,
          download_url, thumbnail_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          symbol = excluded.symbol,
          title = excluded.title,
          slug = COALESCE(excluded.slug, company_reports.slug),
          source = excluded.source,
          date = excluded.date,
          display_date = excluded.display_date,
          recommendation = COALESCE(excluded.recommendation, company_reports.recommendation),
          target_price = COALESCE(excluded.target_price, company_reports.target_price),
          page_count = COALESCE(excluded.page_count, company_reports.page_count),
          description = COALESCE(excluded.description, company_reports.description),
          download_url = COALESCE(excluded.download_url, company_reports.download_url),
          thumbnail_url = COALESCE(excluded.thumbnail_url, company_reports.thumbnail_url)
      `)

      db.exec('BEGIN')
      for (const r of reports) {
        stmt.run(
          r.id,
          ticker,
          r.title,
          r.slug,
          r.source,
          r.date,
          r.displayDate,
          r.recommendation,
          r.targetPrice,
          r.pageCount,
          r.description,
          r.downloadUrl,
          r.thumbnailUrl,
        )
      }
      db.exec('COMMIT')
    } finally {
      db.close()
    }
  } catch {
    // Bỏ qua lỗi ghi nếu read-only
  }
}

const lastLiveCheckByTicker = new Map<string, number>()
const inFlightByTicker = new Map<string, Promise<CompanyReportItem[]>>()
const LIVE_CHECK_TTL_MS = 30 * 60 * 1000 // 30 phút

async function fetchLiveReportsForTicker(ticker: string): Promise<CompanyReportItem[]> {
  const existing = inFlightByTicker.get(ticker)
  if (existing) return existing

  const promise = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2800)
    try {
      const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(ticker)}?page=1&page_size=20`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Origin: 'https://ruatichsan.com',
        },
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!res.ok) return []
      const data = await decryptApiResponse(res)
      const rawList: any[] = data?.reports || []
      return rawList
        .map((r) => {
          const date = String(r.date || '').slice(0, 10)
          const title = String(r.title || '').trim()
          const desc = String(r.description || '').trim()
          const { rec, target } = extractRecAndTarget(title, desc, r.recommendation, r.target_price)
          return {
            id: String(r.id),
            symbol: ticker,
            title,
            slug: r.slug || '',
            source: (r.source || 'Khác').trim(),
            date,
            displayDate: formatDisplayDate(date),
            recommendation: rec,
            targetPrice: target,
            pageCount: Number(r.page_count) || 0,
            description: desc,
            downloadUrl: sanitizeExternalReportUrl(r.download_url, r.slug),
            thumbnailUrl: r.thumbnail_url || '',
          }
        })
        .filter((r) => Boolean(r.downloadUrl))
    } catch {
      return []
    } finally {
      clearTimeout(timer)
      inFlightByTicker.delete(ticker)
    }
  })()

  inFlightByTicker.set(ticker, promise)
  return promise
}

export async function fetchAndCacheCompanyReports(symbol: string): Promise<CompanyReportItem[]> {
  const ticker = symbol.toUpperCase().trim()

  const local = getLocalCompanyReports(ticker) || []

  const now = Date.now()
  const lastCheck = lastLiveCheckByTicker.get(ticker) || 0
  if (now - lastCheck > LIVE_CHECK_TTL_MS) {
    lastLiveCheckByTicker.set(ticker, now)
    const liveReports = await fetchLiveReportsForTicker(ticker)
    if (liveReports.length > 0) {
      saveLocalCompanyReports(ticker, liveReports)
      const mergedMap = new Map<string, CompanyReportItem>()
      for (const item of [...liveReports, ...local]) {
        if (!mergedMap.has(item.id)) {
          mergedMap.set(item.id, item)
        }
      }
      return Array.from(mergedMap.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    }
  }

  return local
}

export interface AnalystConsensusSummary {
  windowDays: number
  totalCoveringSources: number
  buyCount: number
  positiveCount: number
  holdCount: number
  sellCount: number
  dominantLabel: 'MUA' | 'KHẢ QUAN' | 'NẮM GIỮ' | 'BÁN' | null
  targetPriceCount: number
  avgTargetPrice: number | null
  medianTargetPrice: number | null
  minTargetPrice: number | null
  maxTargetPrice: number | null
  latestReportDate: string | null
}

const CANONICAL_SOURCE_MAP: Record<string, string> = {
  BETA: 'BETA',
  VIKKIBANKS: 'VikkiBankS',
  YUANTA: 'YSVN',
  BVSC: 'BVS',
  'VIETINBANK SECURITIES': 'CTS',
  'GTJA (VIETNAM)': 'GTJA',
  VPBS: 'VPX',
  VPBANKS: 'VPX',
  VCSC: 'Vietcap',
  VNDIRECT: 'VNDS',
  SBSI: 'SBS',
  'EVS.,JSC': 'EVS',
}

export function normalizeCompanyReportSource(raw: string | null | undefined): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return 'Khác'
  return CANONICAL_SOURCE_MAP[trimmed.toUpperCase()] || trimmed
}

const CANONICAL_INDUSTRY_SECTOR_MAP: Record<string, string> = {
  'bất động sản khu công nghiệp': 'Bất động sản khu công nghiệp',
  'bất động sản công nghiệp': 'Bất động sản khu công nghiệp',
  'dệt may': 'Dệt May',
  'thực phẩm và đồ uống': 'Thực phẩm & Đồ uống',
  'thực phẩm & đồ uống': 'Thực phẩm & Đồ uống',
  'xuất nhập khẩu': 'Xuất nhập khẩu',
  logistics: 'Vận tải & Logistics',
  'vận tải & logistics': 'Vận tải & Logistics',
  'công nghệ và viễn thông': 'Công nghệ',
  'xây lắp & đầu tư công': 'Xây dựng',
  'xăng dầu': 'Dầu khí',
  'nhựa pvc': 'Nhựa',
}

export function normalizeIndustrySectorName(raw: string | null | undefined): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return 'Chưa phân loại'
  return CANONICAL_INDUSTRY_SECTOR_MAP[trimmed.toLowerCase()] || trimmed
}

/**
 * Kiểm duyệt chặt URL báo cáo bên ngoài:
 * - Chặn tuyệt đối chuỗi "locked" / đường dẫn tương đối (tránh lỗi 404 dulieudautu.com/locked).
 * - Chuyển link Vietcap `/api/cms-api/uploads/...` sang trang bài phân tích gốc `trung-tam-phan-tich/<slug>`.
 */
export function sanitizeExternalReportUrl(
  rawUrl: string | null | undefined,
  slug?: string | null,
): string {
  const s = String(rawUrl || '').trim()
  if (!s) return ''
  if (s.toLowerCase() === 'locked' || /\/locked(\b|$)/i.test(s)) return ''
  if (!/^https?:\/\//i.test(s)) return ''

  if (/vietcap\.com\.vn\/api\/cms-api\/uploads\//i.test(s)) {
    const cleanSlug = String(slug || '')
      .trim()
      .replace(/^\/+/, '')
      .replace(/^trung-tam-phan-tich\//i, '')
    return cleanSlug ? `https://www.vietcap.com.vn/trung-tam-phan-tich/${cleanSlug}` : ''
  }
  return s
}

function getReportIdPrefix(id: string): string {
  const m = String(id || '').match(/^([a-z]+)_/i)
  return m ? m[1].toLowerCase() : 'num'
}

function isGenericAutoTitle(title: string): boolean {
  const t = String(title || '').trim()
  if (t.length < 16) return true
  return /^[A-Z0-9]{2,5}\s*[:\-–]\s*(Khuyến nghị|Báo cáo cập nhật|Báo cáo Phân tích)/i.test(t)
}

function parseIsoDateMs(dateStr: string | null | undefined): number {
  if (!dateStr) return 0
  const m = String(dateStr).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return 0
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/**
 * Khử trùng lặp các báo cáo bị kéo trùng giữa 2 nguồn (VD: Ruatichsan `23624` vs WiGroup `wd_27316`)
 * cho cùng (symbol, source) trong vòng ±5 ngày. Gộp giữ lại tiêu đề hay nhất, giá mục tiêu & link PDF tốt nhất.
 */
export function deduplicateCompanyReports(items: CompanyReportItem[]): CompanyReportItem[] {
  if (!items || items.length <= 1) {
    return (items || []).map((item) => ({
      ...item,
      source: normalizeCompanyReportSource(item.source),
    }))
  }

  const normalized = items.map((item) => ({
    ...item,
    source: normalizeCompanyReportSource(item.source),
  }))

  const sorted = [...normalized].sort((a, b) => {
    const cmp = (b.date || '').localeCompare(a.date || '')
    if (cmp !== 0) return cmp
    return String(b.id || '').localeCompare(String(a.id || ''))
  })

  const kept: CompanyReportItem[] = []
  const MAX_DIFF_MS = 5 * 24 * 60 * 60 * 1000

  for (const item of sorted) {
    const itemSym = (item.symbol || '').toUpperCase().trim()
    const itemSrc = item.source.toUpperCase()
    const itemMs = parseIsoDateMs(item.date)
    const itemPrefix = getReportIdPrefix(item.id)

    let merged = false
    for (let i = 0; i < kept.length; i++) {
      const existing = kept[i]
      if ((existing.symbol || '').toUpperCase().trim() !== itemSym) continue
      if (existing.source.toUpperCase() !== itemSrc) continue

      const existMs = parseIsoDateMs(existing.date)
      if (itemMs > 0 && existMs > 0 && Math.abs(existMs - itemMs) > MAX_DIFF_MS) continue

      const existPrefix = getReportIdPrefix(existing.id)
      const bothHavePrice = existing.targetPrice != null && item.targetPrice != null
      const samePrice = bothHavePrice && Math.abs(existing.targetPrice! - item.targetPrice!) <= 100
      const crossProvider = existPrefix !== itemPrefix

      const isDuplicate =
        (samePrice && (crossProvider || Math.abs(existMs - itemMs) <= 2 * 24 * 60 * 60 * 1000)) ||
        (crossProvider && (!bothHavePrice || samePrice))

      if (isDuplicate) {
        const existGeneric = isGenericAutoTitle(existing.title)
        const itemGeneric = isGenericAutoTitle(item.title)
        const chosenTitle =
          existGeneric && !itemGeneric
            ? item.title
            : !existGeneric && itemGeneric
              ? existing.title
              : (existing.title || '').length >= (item.title || '').length
                ? existing.title
                : item.title

        kept[i] = {
          ...existing,
          title: chosenTitle,
          recommendation: existing.recommendation || item.recommendation,
          targetPrice: existing.targetPrice ?? item.targetPrice,
          description:
            (existing.description || '').length >= (item.description || '').length
              ? existing.description
              : item.description,
          downloadUrl: existing.downloadUrl || item.downloadUrl,
          pageCount: existing.pageCount || item.pageCount,
          thumbnailUrl: existing.thumbnailUrl || item.thumbnailUrl,
        }
        merged = true
        break
      }
    }

    if (!merged) {
      kept.push(item)
    }
  }

  return kept
}

function classifyRecommendationBucket(rec: string | null | undefined): 'buy' | 'positive' | 'hold' | 'sell' | null {
  const u = (rec || '').trim().toUpperCase()
  if (!u) return null
  if (
    u === 'MUA' ||
    u === 'MUA MẠNH' ||
    u === 'BUY' ||
    u === 'OUTPERFORM' ||
    u === 'OUTOERFORM' ||
    u === 'CHỜ MUA' ||
    u.startsWith('MUA ')
  ) {
    return 'buy'
  }
  if (
    u === 'KHẢ QUAN' ||
    u === 'TÍCH CỰC' ||
    u === 'TĂNG TỶ TRỌNG' ||
    u === 'TÍCH LŨY' ||
    u === 'TÍCH LUỸ' ||
    u === 'TÍCH LỦY' ||
    u === 'ACCUMULATE'
  ) {
    return 'positive'
  }
  if (
    u === 'BÁN' ||
    u === 'GIẢM TỶ TRỌNG' ||
    u === 'KÉM KHẢ QUAN' ||
    u === 'UNDERPERFORM' ||
    u === 'SELL'
  ) {
    return 'sell'
  }
  if (
    u === 'NẮM GIỮ' ||
    u === 'GIỮ' ||
    u === 'TRUNG LẬP' ||
    u === 'PHÙ HỢP THỊ TRƯỜNG' ||
    u === 'NEUTRAL' ||
    u === 'HOLD' ||
    u === 'THEO DÕI' ||
    u === 'THĂM DÒ' ||
    u === 'QUAN SÁT'
  ) {
    return 'hold'
  }
  return null
}

/**
 * Tổng hợp Đồng thuận Khuyến nghị & Giá mục tiêu CTCK trong 180 ngày gần nhất (fallback 365 ngày).
 * Chỉ lấy 1 báo cáo mới nhất của mỗi CTCK có khuyến nghị/giá mục tiêu để không bao giờ đếm đúp.
 */
export function computeAnalystConsensus(items: CompanyReportItem[]): AnalystConsensusSummary | null {
  if (!items || items.length === 0) return null

  const sorted = [...items].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  const newestMs = parseIsoDateMs(sorted[0]?.date)
  const referenceMs = Math.max(Date.now(), newestMs)

  const buildForWindow = (windowDays: number): AnalystConsensusSummary | null => {
    const cutoffMs = referenceMs - windowDays * 24 * 60 * 60 * 1000
    const latestBySource = new Map<string, CompanyReportItem>()

    for (const r of sorted) {
      const ms = parseIsoDateMs(r.date)
      if (ms > 0 && ms < cutoffMs) continue
      const bucket = classifyRecommendationBucket(r.recommendation)
      const hasPrice = r.targetPrice != null && r.targetPrice > 0
      if (!bucket && !hasPrice) continue

      const srcKey = normalizeCompanyReportSource(r.source).toUpperCase()
      const prev = latestBySource.get(srcKey)
      if (!prev) {
        latestBySource.set(srcKey, r)
      } else if (prev.targetPrice == null && hasPrice) {
        // Nếu báo cáo mới nhất của CTCK chưa ghi giá mục tiêu, bổ sung từ báo cáo liền trước trong cửa sổ
        latestBySource.set(srcKey, {
          ...prev,
          targetPrice: r.targetPrice,
          recommendation: prev.recommendation || r.recommendation,
        })
      }
    }

    if (latestBySource.size === 0) return null

    let buyCount = 0
    let positiveCount = 0
    let holdCount = 0
    let sellCount = 0
    const prices: number[] = []
    let latestDate: string | null = null

    for (const r of latestBySource.values()) {
      const bucket = classifyRecommendationBucket(r.recommendation)
      if (bucket === 'buy') buyCount++
      else if (bucket === 'positive') positiveCount++
      else if (bucket === 'hold') holdCount++
      else if (bucket === 'sell') sellCount++

      if (r.targetPrice != null && r.targetPrice > 0) {
        prices.push(r.targetPrice)
      }
      if (!latestDate || (r.date || '') > latestDate) {
        latestDate = r.date || latestDate
      }
    }

    prices.sort((a, b) => a - b)
    const targetPriceCount = prices.length
    const avgTargetPrice =
      targetPriceCount > 0 ? Math.round(prices.reduce((acc, p) => acc + p, 0) / targetPriceCount) : null
    const medianTargetPrice =
      targetPriceCount > 0
        ? targetPriceCount % 2 === 1
          ? prices[Math.floor(targetPriceCount / 2)]
          : Math.round((prices[targetPriceCount / 2 - 1] + prices[targetPriceCount / 2]) / 2)
        : null
    const minTargetPrice = targetPriceCount > 0 ? prices[0] : null
    const maxTargetPrice = targetPriceCount > 0 ? prices[targetPriceCount - 1] : null

    const totalRecs = buyCount + positiveCount + holdCount + sellCount
    let dominantLabel: AnalystConsensusSummary['dominantLabel'] = null
    if (totalRecs > 0) {
      const pairs: Array<[AnalystConsensusSummary['dominantLabel'], number]> = [
        ['MUA', buyCount],
        ['KHẢ QUAN', positiveCount],
        ['NẮM GIỮ', holdCount],
        ['BÁN', sellCount],
      ]
      pairs.sort((a, b) => b[1] - a[1])
      dominantLabel = pairs[0][0]
    }

    return {
      windowDays,
      totalCoveringSources: latestBySource.size,
      buyCount,
      positiveCount,
      holdCount,
      sellCount,
      dominantLabel,
      targetPriceCount,
      avgTargetPrice,
      medianTargetPrice,
      minTargetPrice,
      maxTargetPrice,
      latestReportDate: latestDate ? formatDisplayDate(latestDate) : null,
    }
  }

  return buildForWindow(180) || buildForWindow(365)
}

export function getDeduplicatedCompanyReportsForSymbol(symbol: string): CompanyReportItem[] {
  const ticker = symbol.toUpperCase().trim()
  if (!ticker) return []
  const local = getLocalCompanyReports(ticker) || []
  return deduplicateCompanyReports(local)
}

export function getCompanyReportCountForSymbol(symbol: string): number {
  return getDeduplicatedCompanyReportsForSymbol(symbol).length
}
