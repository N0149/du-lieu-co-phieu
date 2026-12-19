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
      return rows.map((r) => {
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
          downloadUrl: r.downloadUrl || '',
          thumbnailUrl: r.thumbnailUrl || '',
        }
      })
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
        INSERT OR REPLACE INTO company_reports (
          id, symbol, title, slug, source, date, display_date,
          recommendation, target_price, page_count, description,
          download_url, thumbnail_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      return rawList.map((r) => {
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
          downloadUrl: r.download_url || '',
          thumbnailUrl: r.thumbnail_url || '',
        }
      })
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
