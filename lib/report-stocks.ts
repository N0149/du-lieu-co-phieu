import { stocks } from '@/lib/data'
import type { Report } from '@/lib/use-reports'
import reportsSnapshotFallback from '@/data/reports-snapshot.json'
import nghienCuuAiSnapshotFallback from '@/data/nghien_cuu_ai_snapshot.json'
import { getStockByTicker } from '@/lib/longlivestock'

type CachedFile<T> = { data: T; mtimeMs: number; lastCheck: number }
let cachedDriveReports: CachedFile<Report[]> | null = null
let cachedAiReports: CachedFile<any[]> | null = null
const SERVER_CHECK_MS = 15_000

function readServerJson<T>(
  relPath: string,
  fallback: T,
  current: CachedFile<T> | null,
  setter: (v: CachedFile<T>) => void,
): T {
  if (typeof window !== 'undefined') return fallback
  const now = Date.now()
  if (current && now - current.lastCheck < SERVER_CHECK_MS) return current.data
  try {
    const req = typeof eval !== 'undefined' ? eval('require') : null
    const fs = req ? req('fs') : null
    const path = req ? req('path') : null
    if (fs && path) {
      const p = path.join(process.cwd(), relPath)
      if (fs.existsSync(p)) {
        const mtimeMs = fs.statSync(p).mtimeMs
        if (current && current.mtimeMs === mtimeMs) {
          current.lastCheck = now
          return current.data
        }
        const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as T
        setter({ data: parsed, mtimeMs, lastCheck: now })
        return parsed
      }
    }
  } catch {}
  return current ? current.data : fallback
}

export function getSnapshotReports(): Report[] {
  return readServerJson<Report[]>(
    'data/reports-snapshot.json',
    reportsSnapshotFallback as unknown as Report[],
    cachedDriveReports,
    (v) => { cachedDriveReports = v },
  )
}

function getLiveAiSnapshot(): any[] {
  return readServerJson<any[]>(
    'data/nghien_cuu_ai_snapshot.json',
    nghienCuuAiSnapshotFallback as any[],
    cachedAiReports,
    (v) => { cachedAiReports = v },
  )
}

export function getReportsForTicker(ticker: string): Report[] {
  const tNorm = ticker.toUpperCase().trim()
  const all = getSnapshotReports()
  const aiSnapshot = getLiveAiSnapshot()
  return all
    .filter((r) => (r.ticker || '').toUpperCase().trim() === tNorm)
    .map((r) => {
      if (r.summary) return r
      const aiMatch = aiSnapshot.find(
        (ai) =>
          (r.localSlug && ai.slug === r.localSlug) ||
          (ai.ticker && ai.ticker.toUpperCase() === tNorm)
      )
      if (aiMatch?.summary) {
        return {
          ...r,
          summary: aiMatch.summary,
          score: r.score ?? aiMatch.score,
          classification: r.classification ?? aiMatch.classification,
          localSlug: r.localSlug ?? aiMatch.slug,
        }
      }
      return r
    })
}

/**
 * Dòng dữ liệu hiển thị trên bảng: là các mã cổ phiếu ĐÃ CÓ bài viết trong kho
 * báo cáo. Nếu mã tồn tại trong dữ liệu tài chính (lib/data.ts hoặc longlive manifest)
 * thì bổ sung đầy đủ số liệu; ngược lại hiển thị dạng fallback an toàn.
 */
export type ReportStock = {
  ticker: string
  name: string
  exchange: string
  sector: string
  marketPrice: number | null
  rnav: number | null
  forwardPE: number | null
  dividendYield: number | null
  marketCap: number | null
  status: string
  updated: boolean
  hasReport: boolean
  hasData: boolean
  // Ngày báo cáo (DD/MM/YYYY từ createdTime Google Drive, GMT+7) — null nếu chưa có
  reportDate: string | null
  // Định giá bóc tách từ báo cáo (mẫu chuẩn UIC) — fallback an toàn khi null
  currentPrice: number | null // giá hiện tại, nghìn đồng/cổ phiếu
  targetPrice: number | null // giá mục tiêu, nghìn đồng/cổ phiếu
  recommendation: string | null // MUA | KHẢ QUAN | NẮM GIỮ | THEO DÕI
  bonusWelfareRate?: number | null // % tỷ lệ trích quỹ khen thưởng phúc lợi (KTPL) — từ báo cáo
  score?: number | null // Điểm định giá hệ 100 điểm benchmark tiết kiệm
  classification?: string | null
  localSlug?: string | null
}

const stockByTicker = new Map(stocks.map((s) => [s.ticker.toUpperCase(), s]))

/** Danh sách mã CK duy nhất có trong kho báo cáo (giữ thứ tự xuất hiện) */
export function reportTickers(reports: Report[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of reports) {
    const t = (r.ticker ?? '').toUpperCase().trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out
}

/** Ghép danh sách mã báo cáo với dữ liệu tài chính (nếu có) thành dòng hiển thị */
export function buildReportStocks(reports: Report[]): ReportStock[] {
  // Bản đồ mã → thông tin định giá bóc tách từ báo cáo (ưu tiên báo cáo mới nhất)
  const valuationByTicker = new Map<string, Report>()
  for (const r of reports) {
    const t = (r.ticker ?? '').toUpperCase().trim()
    if (!t) continue
    if (!valuationByTicker.has(t)) valuationByTicker.set(t, r)
  }

  return reportTickers(reports).map((ticker) => {
    const val = valuationByTicker.get(ticker)
    const reportDate = val?.reportDate ?? val?.date ?? null
    const currentPrice = val?.currentPrice ?? null
    const targetPrice = val?.targetPrice ?? null
    const recommendation = val?.recommendation ?? null
    const bonusWelfareRate = val?.bonusWelfareRate ?? null
    const score = val?.score ?? null
    const classification = val?.classification ?? null
    const localSlug = val?.localSlug ?? null

    const s = stockByTicker.get(ticker)
    const m = getStockByTicker(ticker)

    if (!s) {
      return {
        ticker,
        name: m?.n || ticker,
        exchange: m?.e || '—',
        sector: m?.s || 'Chưa phân loại',
        marketPrice: m?.px ?? null,
        rnav: null,
        forwardPE: m?.pe ?? null,
        dividendYield: m?.dy ?? null,
        marketCap: m?.cap ?? null,
        status: 'Có báo cáo phân tích',
        updated: false,
        hasReport: true,
        hasData: Boolean(m),
        reportDate,
        currentPrice,
        targetPrice,
        recommendation,
        bonusWelfareRate,
        score,
        classification,
        localSlug,
      }
    }
    return {
      ticker: s.ticker,
      name: s.name,
      exchange: s.exchange,
      sector: s.sector,
      marketPrice: s.marketPrice,
      rnav: s.rnav,
      forwardPE: s.forwardPE,
      dividendYield: s.dividendYield,
      marketCap: s.marketCap,
      status: s.status,
      updated: s.updated,
      hasReport: true,
      hasData: true,
      reportDate,
      currentPrice,
      targetPrice,
      recommendation,
      bonusWelfareRate,
      score,
      classification,
      localSlug,
    }
  })
}

/** Giá thị trường hiển thị — ưu tiên giá bóc tách từ báo cáo, fallback dữ liệu tài chính */
export function marketPriceOf(rs: ReportStock): number | null {
  return rs.currentPrice ?? rs.marketPrice
}

/**
 * Upside (%) — tính theo mẫu chuẩn UIC: ((targetPrice - currentPrice) / currentPrice) * 100.
 * Ưu tiên targetPrice & currentPrice bóc tách từ báo cáo; nếu thiếu, dùng targetPrice &
 * marketPrice; fallback cuối tính theo RNAV. Trả null nếu thiếu dữ liệu.
 */
export function upsideOf(rs: ReportStock): number | null {
  const price = marketPriceOf(rs)
  const target = rs.targetPrice ?? rs.rnav
  if (price != null && price !== 0 && target != null && target !== 0) {
    return ((target - price) / price) * 100
  }
  return null
}

/** Giá / RNAV — trả null nếu thiếu dữ liệu tài chính */
export function priceToRnavOf(rs: ReportStock): number | null {
  const price = marketPriceOf(rs)
  if (price == null || rs.rnav == null || rs.rnav === 0) return null
  return price / rs.rnav
}
