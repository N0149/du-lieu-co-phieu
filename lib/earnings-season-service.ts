import fs from 'node:fs'
import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'
import { getEnrichedScreenerStocks, type ScreenerStockItem } from './screener-data-service'
import {
  fetchLiveBctcAlertsForQuarter,
  getLocalBctcAlertsForQuarter,
  type BctcAlertItem,
} from './bctc-alerts-service'

export type ProfitTrendTag =
  | 'turnaround'   // Lỗ -> Lãi
  | 'to_loss'      // Lãi -> Lỗ
  | 'narrow_loss'  // Giảm lỗ
  | 'widen_loss'   // Tăng lỗ
  | 'normal'

export interface EarningsPeriodOption {
  id: string         // e.g. '2026-Q4'
  year: number
  quarter: number
  label: string      // e.g. 'Quý 4/2026'
  shortLabel: string // e.g. 'Q4/2026'
  isFullYear: boolean
}

export interface EarningsStockRow {
  ticker: string
  companyName: string
  exchange: 'HOSE' | 'HNX' | 'UPCOM' | 'OTHER'
  icbL2: string
  icbL4: string
  isVN30: boolean

  status: 'reported' | 'radar_only'
  reportDate: string | null         // 'YYYY-MM-DD' or 'YYYY-MM-DD HH:mm:ss'
  reportDateSource: 'disclosure' | 'alert' | 'db' | null
  fiscalDate: string | null

  smg: number | null                // 1..99 Relative Strength percentile
  marketCap: number | null          // Tỷ VND
  price: number | null              // VND
  avgVol20dK: number | null         // Nghìn cổ phiếu / phiên
  pe: number | null                 // Lần
  peAdjusted: number | null         // P/E sau KTPL
  score360: number | null           // Điểm AI 360°

  // Doanh thu (Tỷ VND)
  revQ: number | null
  revYoY: number | null
  revQoQ: number | null
  revYtd: number | null
  revYtdYoY: number | null
  revPlan: number | null
  revPlanPct: number | null

  // Lãi ròng / LNST (Tỷ VND)
  npQ: number | null
  npYoY: number | null
  npTrend: ProfitTrendTag
  npQoQ: number | null
  npQoQTrend: ProfitTrendTag
  npYtd: number | null
  npYtdYoY: number | null
  npYtdTrend: ProfitTrendTag
  npPlan: number | null
  npPlanActual: number | null
  npPlanBasis: 'lnst' | 'lntt' | null
  npPlanPct: number | null

  // Chất lượng lợi nhuận bổ sung
  grossMarginQ: number | null
  grossMarginDeltaPct: number | null // Thay đổi biên LN gộp YoY (điểm %)
  cfoToNpTtm: number | null          // Chỉ tính cho phi tài chính

  // Radar & Tài liệu gốc
  bctcDocUrl: string | null
  bctcDocTitle: string | null
  explanationUrl: string | null
  explanationTitle: string | null
  alertNetProfitText: string | null
  alertGrowthText: string | null
  alertSource: string | null
}

export interface EarningsSeasonSummary {
  reportedCount: number
  radarOnlyCount: number
  totalMarketCount: number
  reportedMarketCapPct: number
  totalRevQ: number
  totalRevYoY: number | null
  comparableRevCount: number
  totalNpQ: number
  totalNpYoY: number | null
  comparableNpCount: number
  turnaroundCount: number
  beatPlanCount: number
  strongGrowthCount: number
  latestFilingDate: string | null
}

export interface EarningsSectorStat {
  sector: string
  reportedCount: number
  comparableCount: number
  totalNpCur: number
  totalNpPrev: number
  npYoY: number | null
  npTrend: ProfitTrendTag
  totalRevCur: number
  totalRevPrev: number
  revYoY: number | null
  strongGrowthCount: number
  beatPlanCount: number
}

export interface EarningsSeasonPayload {
  period: EarningsPeriodOption
  availablePeriods: EarningsPeriodOption[]
  q4RadarStatus: {
    reportedCount: number
    radarOnlyCount: number
    latestFilingDate: string | null
    recentDisclosures: Array<{
      ticker: string
      companyName: string
      exchange: string
      publishedAt: string
      title: string
      docType: string
      fileUrl: string | null
      source: string
      netProfitText?: string | null
      growthText?: string | null
    }>
  }
  summary: EarningsSeasonSummary
  sectorBreakdown: EarningsSectorStat[]
  rows: EarningsStockRow[]
  sectors: string[]
  fsUpdatedAt: string | null
  disclosuresUpdatedAt: string | null
  generatedAt: string
}

export const AVAILABLE_EARNINGS_PERIODS: EarningsPeriodOption[] = [
  { id: '2026-Q4', year: 2026, quarter: 4, label: 'Quý 4/2026 (Cả năm 2026)', shortLabel: 'Q4/2026', isFullYear: true },
  { id: '2026-Q3', year: 2026, quarter: 3, label: 'Quý 3/2026', shortLabel: 'Q3/2026', isFullYear: false },
  { id: '2026-Q2', year: 2026, quarter: 2, label: 'Quý 2/2026', shortLabel: 'Q2/2026', isFullYear: false },
  { id: '2026-Q1', year: 2026, quarter: 1, label: 'Quý 1/2026', shortLabel: 'Q1/2026', isFullYear: false },
  { id: '2025-Q4', year: 2025, quarter: 4, label: 'Quý 4/2025 (Cả năm 2025)', shortLabel: 'Q4/2025', isFullYear: true },
]

const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'data')
const FS_DB_PATH = path.join(DATA_DIR, 'financial_statements.db')
const BP_DB_PATH = path.join(DATA_DIR, 'business_plans.db')
const DISC_DB_PATH = path.join(DATA_DIR, 'corporate_disclosures.db')
const ICB_PATH = path.join(DATA_DIR, 'industry', 'icb_hierarchy.json')

const FINANCIAL_SECTORS = new Set(['Ngân hàng', 'Dịch vụ tài chính', 'Bảo hiểm'])

const globalCache = globalThis as unknown as {
  __earningsSeasonCache?: Map<string, { payload: EarningsSeasonPayload; expiresAt: number }>
  __icbL4Map?: Map<string, { l2: string; l4: string }>
}

if (!globalCache.__earningsSeasonCache) {
  globalCache.__earningsSeasonCache = new Map()
}

function getIcbL4Map(): Map<string, { l2: string; l4: string }> {
  if (globalCache.__icbL4Map) return globalCache.__icbL4Map
  const map = new Map<string, { l2: string; l4: string }>()
  try {
    if (fs.existsSync(ICB_PATH)) {
      const raw = JSON.parse(fs.readFileSync(ICB_PATH, 'utf-8'))
      for (const l1 of raw?.level1 || []) {
        for (const l2 of l1?.level2 || []) {
          const l2Name = String(l2?.name_vi || '').trim()
          for (const l4 of l2?.level4 || []) {
            const l4Name = String(l4?.name_vi || '').trim()
            for (const sym of l4?.symbols || []) {
              map.set(String(sym).toUpperCase().trim(), { l2: l2Name, l4: l4Name })
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('[earnings-season] Failed to load icb_hierarchy.json:', err)
  }
  globalCache.__icbL4Map = map
  return map
}

function parseFiscalQuarter(dateStr: string): { year: number; quarter: number } | null {
  if (!dateStr || typeof dateStr !== 'string') return null
  const m = dateStr.match(/^(\d{4})-(\d{2})/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null
  const quarter = Math.ceil(month / 3)
  return { year, quarter }
}

function normalizeVi(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
}

type FsRow = [string, number, number, ...Array<number | null>]

function findRowByPriority(rows: FsRow[], patterns: string[], excludePatterns?: string[]): FsRow | null {
  const normalized = rows.map((r) => ({ row: r, label: normalizeVi(String(r[0] || '')) }))
  for (const pat of patterns) {
    const p = normalizeVi(pat)
    // Exact match first
    const exact = normalized.find((item) => {
      if (item.label !== p) return false
      if (excludePatterns?.some((ex) => item.label.includes(normalizeVi(ex)))) return false
      return true
    })
    if (exact) return exact.row

    // Substring match second
    const partial = normalized.find((item) => {
      if (!item.label.includes(p)) return false
      if (excludePatterns?.some((ex) => item.label.includes(normalizeVi(ex)))) return false
      return true
    })
    if (partial) return partial.row
  }
  return null
}

function getValAt(row: FsRow | null, idx: number): number | null {
  if (!row || idx < 0) return null
  const v = row[idx + 3]
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  return v / 1e9 // Tỷ VND
}

function round1(v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null
  return Math.round(v * 10) / 10
}

function round2(v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null
  return Math.round(v * 100) / 100
}

function calcRevGrowth(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null || prev <= 0.01) return null
  return round1(((cur - prev) / prev) * 100)
}

function calcProfitGrowth(
  cur: number | null,
  prev: number | null
): { pct: number | null; trend: ProfitTrendTag } {
  if (cur == null || prev == null) return { pct: null, trend: 'normal' }
  if (prev <= 0 && cur > 0) return { pct: null, trend: 'turnaround' }
  if (prev > 0 && cur < 0) return { pct: null, trend: 'to_loss' }
  if (prev < 0 && cur < 0) {
    return { pct: null, trend: cur > prev ? 'narrow_loss' : 'widen_loss' }
  }
  if (prev === 0) return { pct: cur === 0 ? 0 : null, trend: 'normal' }
  return { pct: round1(((cur - prev) / prev) * 100), trend: 'normal' }
}

/**
 * Tính điểm SMG (Sức mạnh giá 1..99 kiểu IBD/WiData) cho toàn bộ thị trường
 * dựa trên trọng số momentum 1M (20%), 3M (40%), 6M (20%), 1Y (20%).
 */
function computeSmgMap(stocks: ScreenerStockItem[]): Map<string, number> {
  const scored: Array<{ ticker: string; score: number }> = []
  for (const s of stocks) {
    const parts: Array<[number | null | undefined, number]> = [
      [s.change1m, 0.2],
      [s.change3m, 0.4],
      [s.change6m, 0.2],
      [s.change1y, 0.2],
    ]
    let wSum = 0
    let valSum = 0
    for (const [val, w] of parts) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        valSum += val * w
        wSum += w
      }
    }
    if (wSum > 0) {
      scored.push({ ticker: s.ticker.toUpperCase(), score: valSum / wSum })
    }
  }
  scored.sort((a, b) => a.score - b.score)
  const map = new Map<string, number>()
  const n = scored.length
  if (n === 0) return map
  for (let i = 0; i < n; i++) {
    const pct = Math.max(1, Math.min(99, Math.round(((i + 0.5) / n) * 99)))
    map.set(scored[i].ticker, pct)
  }
  return map
}

interface PlanMapEntry {
  revPlan: number | null
  lnstPlan: number | null
  lnttPlan: number | null
}

function loadBusinessPlanMap(targetYear: number): Map<string, PlanMapEntry> {
  const map = new Map<string, PlanMapEntry>()
  const db = getReadOnlyDb(BP_DB_PATH)
  if (!db) return map
  try {
    const rows = db.prepare('SELECT symbol, plan_data FROM business_plans').all() as Array<{
      symbol: string
      plan_data: string
    }>
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.plan_data)
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.data) ? parsed.data : []
        const yr = list.find((item: { year?: number }) => Number(item?.year) === targetYear)
        if (!yr) continue
        const revPlan = typeof yr.isa3 === 'number' && yr.isa3 > 0 ? yr.isa3 : null
        const lnstPlan = typeof yr.isa22 === 'number' && yr.isa22 > 0 ? yr.isa22 : null
        const lnttPlan = typeof yr.isa16 === 'number' && yr.isa16 > 0 ? yr.isa16 : null
        if (revPlan || lnstPlan || lnttPlan) {
          map.set(r.symbol.toUpperCase().trim(), { revPlan, lnstPlan, lnttPlan })
        }
      } catch {}
    }
  } catch (err) {
    console.error('[earnings-season] Error reading business_plans.db:', err)
  }
  return map
}

interface MatchedDisclosure {
  bctcUrl: string | null
  bctcTitle: string | null
  bctcDate: string | null
  bctcSource: string | null
  explanationUrl: string | null
  explanationTitle: string | null
  explanationDate: string | null
}

const NOISE_DISCLOSURE_REGEX =
  /tăng trần|giảm sàn|nhân sự|bổ nhiệm|miễn nhiệm|kiểm toán nội bộ|ủy ban kiểm toán|ban kiểm toán|hợp đồng kiểm toán|doanh nghiệp kiểm toán|chọn đơn vị kiểm toán|lựa chọn công ty kiểm toán|lựa chọn đơn vị kiểm toán|phê duyệt.{0,20}(đơn vị|công ty|doanh nghiệp) kiểm toán|thay đổi.{0,20}(đơn vị|công ty|doanh nghiệp) kiểm toán|báo cáo (tình hình )?quản trị|quản trị công ty|đăng ký mô hình|kiểm toán nhà nước|kết luận thanh tra|thanh tra chính phủ|gia hạn (thời gian )?nộp|kế hoạch kinh doanh quý|ước tính/i

function getDisclosureDateWindow(year: number, quarter: number): { from: string; to: string } {
  if (quarter === 1) return { from: `${year}-04-01`, to: `${year}-06-30` }
  if (quarter === 2) return { from: `${year}-07-01`, to: `${year}-09-30` }
  if (quarter === 3) return { from: `${year}-10-01`, to: `${year}-12-31` }
  // Q4: từ cuối tháng 12 năm đó tới hết tháng 4 năm sau (bao gồm cả BCTC kiểm toán năm)
  return { from: `${year}-12-20`, to: `${year + 1}-04-30` }
}

function titleMatchesQuarter(title: string, year: number, quarter: number): boolean {
  const t = normalizeVi(title)
  if (!t || NOISE_DISCLOSURE_REGEX.test(t)) return false

  // Bắt buộc chứa ít nhất 1 từ khóa tài chính/KQKD để loại triệt để văn bản quản trị, họp ĐHĐCĐ...
  const hasFinancialKeyword = /(bctc|báo cáo tài chính|soát xét|kqkd|kết quả kinh doanh|lợi nhuận|giải trình)/i.test(t)
  if (!hasFinancialKeyword) return false

  // Kiểm tra có đề cập đúng năm
  const hasYear = t.includes(String(year))
  // Loại trừ nhầm lẫn quý khác
  const otherQuarters: Record<number, RegExp> = {
    1: /quý\s*(2|ii|3|iii|4|iv)\b|\bq[234]\b|bán niên|6 tháng/i,
    2: /quý\s*(1|i|3|iii|4|iv)\b|\bq[134]\b/i,
    3: /quý\s*(1|i|2|ii|4|iv)\b|\bq[124]\b|bán niên|6 tháng/i,
    4: /quý\s*(1|i|2|ii|3|iii)\b|\bq[123]\b|bán niên|6 tháng|9 tháng/i,
  }

  const targetQuarterRegex: Record<number, RegExp> = {
    1: /quý\s*(1|i)\b|\bq1\b/i,
    2: /quý\s*(2|ii)\b|\bq2\b|bán niên|6 tháng/i,
    3: /quý\s*(3|iii)\b|\bq3\b|9 tháng/i,
    4: /quý\s*(4|iv)\b|\bq4\b|(bctc|báo cáo tài chính|kết quả kinh doanh|kqkd).{0,30}(năm|cả năm|niên độ)\s*20\d{2}/i,
  }

  if (targetQuarterRegex[quarter].test(t)) {
    if (!hasYear) {
      // Nếu không ghi năm nhưng không ghi năm khác -> chấp nhận trong date window
      if (/20\d{2}/.test(t)) return false
    }
    // Tránh trường hợp tiêu đề nhắc cả Q3 và Q4 như "KQKD Q3 và KH Q4" (đã chặn ở NOISE_DISCLOSURE_REGEX)
    if (quarter === 4 && /quý\s*(1|2|3|i|ii|iii)\b/i.test(t) && !/quý\s*(4|iv)\b/i.test(t)) {
      return false
    }
    return true
  }

  // Fallback nhẹ cho Q4: văn bản công bố trong tháng 1-2 năm sau ghi rõ BCTC 2026 hoặc Giải trình KQKD 2026
  if (
    quarter === 4 &&
    hasYear &&
    !otherQuarters[4].test(t) &&
    /(bctc|báo cáo tài chính|giải trình.*(kqkd|kết quả kinh doanh|lợi nhuận))/i.test(t)
  ) {
    return true
  }

  return false
}

function isBctcFilingTitle(title: string): boolean {
  const t = normalizeVi(title)
  return /(báo cáo tài chính|bctc|kết quả kinh doanh|kqkd)/i.test(t) && !/giải trình/i.test(t)
}

function isExplanationTitle(title: string): boolean {
  const t = normalizeVi(title)
  return /(giải trình|chênh lệch.*lợi nhuận|biến động.*lợi nhuận)/i.test(t)
}

function loadQuarterDisclosuresMap(
  year: number,
  quarter: number
): {
  map: Map<string, MatchedDisclosure>
  recentList: Array<{
    ticker: string
    companyName: string
    exchange: string
    publishedAt: string
    title: string
    docType: string
    fileUrl: string | null
    source: string
  }>
} {
  const map = new Map<string, MatchedDisclosure>()
  const recentList: Array<{
    ticker: string
    companyName: string
    exchange: string
    publishedAt: string
    title: string
    docType: string
    fileUrl: string | null
    source: string
  }> = []

  const db = getReadOnlyDb(DISC_DB_PATH)
  if (!db) return { map, recentList }
  try {
    const { from, to } = getDisclosureDateWindow(year, quarter)
    const rows = db
      .prepare(
        `SELECT symbol, company_name, exchange, title, doc_type, published_at, file_url, source
         FROM disclosures
         WHERE doc_type IN ('BCTC_SOAT_XET', 'GIAI_TRINH_KQKD')
           AND published_at >= ?
           AND published_at <= ?
         ORDER BY published_at DESC`
      )
      .all(from, `${to} 23:59:59`) as Array<{
      symbol: string
      company_name: string
      exchange: string
      title: string
      doc_type: string
      published_at: string
      file_url: string | null
      source: string
    }>

    for (const r of rows) {
      const sym = String(r.symbol || '').toUpperCase().trim()
      if (!sym || sym.length > 5) continue // loại mã trái phiếu như BAB126029
      if (!titleMatchesQuarter(r.title, year, quarter)) continue

      const isExp = isExplanationTitle(r.title) || (r.doc_type === 'GIAI_TRINH_KQKD' && !isBctcFilingTitle(r.title))
      const isBctc = !isExp && (r.doc_type === 'BCTC_SOAT_XET' || isBctcFilingTitle(r.title))
      if (!isBctc && !isExp) continue

      const existing = map.get(sym) || {
        bctcUrl: null,
        bctcTitle: null,
        bctcDate: null,
        bctcSource: null,
        explanationUrl: null,
        explanationTitle: null,
        explanationDate: null,
      }

      // Ưu tiên bản hợp nhất nếu cùng mã có nhiều văn bản (mẹ + hợp nhất), giữ ngày mới nhất
      if (isBctc) {
        const isConsolidated = /hợp nhất|\bhn\b/i.test(r.title)
        const existingIsConsolidated = existing.bctcTitle ? /hợp nhất|\bhn\b/i.test(existing.bctcTitle) : false
        if (!existing.bctcUrl || (isConsolidated && !existingIsConsolidated)) {
          existing.bctcUrl = r.file_url || null
          existing.bctcTitle = r.title
          existing.bctcSource = r.source || null
        }
        if (!existing.bctcDate || r.published_at > existing.bctcDate) {
          existing.bctcDate = r.published_at
        }
      } else if (isExp) {
        if (!existing.explanationUrl) {
          existing.explanationUrl = r.file_url || null
          existing.explanationTitle = r.title
          existing.explanationDate = r.published_at
        }
      }

      map.set(sym, existing)
      if (recentList.length < 40) {
        recentList.push({
          ticker: sym,
          companyName: r.company_name || sym,
          exchange: r.exchange || 'HOSE',
          publishedAt: r.published_at,
          title: r.title,
          docType: isExp ? 'GIAI_TRINH_KQKD' : 'BCTC_SOAT_XET',
          fileUrl: r.file_url || null,
          source: r.source || 'CBTT',
        })
      }
    }
  } catch (err) {
    console.error('[earnings-season] Error reading corporate_disclosures.db:', err)
  }

  return { map, recentList }
}

function normalizeAlertDate(raw?: string): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  // '05/11/2026' or '04/11/2026 13:49'
  const m = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/)
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]}${m[4] ? ` ${m[4]}:00` : ''}`
  }
  // ISO string '2026-11-05T20:12:17'
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}:\d{2}))?/)
  if (iso) {
    return iso[2] ? `${iso[1]} ${iso[2]}` : iso[1]
  }
  return null
}

/**
 * Hậu kiểm nghiêm ngặt các bản ghi từ bctc_q*_live_alerts.json để tuyệt đối không hiển thị
 * báo cáo cũ (Q4/2025, Giữa niên độ / 06 tháng / Soát xét 2026, link rác javascript:, URL upload tháng cũ...)
 * thành BCTC mới của kỳ mục tiêu.
 */
function isValidAlertForQuarter(alert: BctcAlertItem, year: number, quarter: number): boolean {
  const title = normalizeVi(alert?.title || '')
  const rawUrl = String(alert?.doc_url || '').trim()
  const urlLow = rawUrl.toLowerCase()

  if (!title || !alert?.ticker) return false
  if (rawUrl && (!/^https?:\/\//i.test(rawUrl) || urlLow.includes('terms-of-use'))) {
    return false
  }

  let decodedUrl = urlLow
  try {
    decodedUrl = decodeURIComponent(urlLow)
  } catch {}
  const combined = `${title} ${decodedUrl}`

  if (quarter === 4) {
    // 1. Chặn BCTC giữa niên độ / bán niên / soát xét / Q1-Q3 / niên độ cũ 2025-2026
    if (
      /giữa niên độ|giua nien do|bán niên|ban nien|soát xét|soat xet|0?6\s*tháng|0?6\s*thang|0?9\s*tháng|0?9\s*thang|30\s*tháng\s*0?[69]|30\/0?[69]|quý\s*0?[123]\b|quy\s*0?[123]\b|\bq0?[123]\b|quý\s*(i|ii|iii)\b|quy\s*(i|ii|iii)\b|2025\s*-\s*2026|2024\s*-\s*2025/i.test(
        combined
      )
    ) {
      return false
    }

    // 2. Chặn Q4 năm trước (VD: Q4/2025, Quý IV năm 2025, Q4.25, Q4_2025)
    const prevYear = year - 1
    const prevYear2 = String(prevYear).slice(2)
    const oldQ4Regex = new RegExp(
      `(?:quý|quy|q|quarter)\\s*0?(?:4|iv)[\\s\\-_/\\.]*(?:năm\\s*|nam\\s*)?(?:${prevYear}|${year - 2}|${prevYear2})(?!\\d)`,
      'i'
    )
    if (oldQ4Regex.test(combined)) return false

    // 3. Chặn URL upload vào các tháng 01..11 của năm báo cáo (VD /2026/01/ .. /2026/11/, /202608/, /01_2026/, /2025/)
    const oldUrlPathRegex = new RegExp(
      `/(?:${prevYear}|${year - 2}|${year - 3})/|/${year}/(?:0?[1-9]|1[01])(?:/|$)|/${year}(?:0[1-9]|1[01])(?:/|$)|/(?:0[1-9]|1[01])[_-]${year}(?:/|$)|(?<!\\d)${year}(?:0[1-9]|1[01])[0-3]\\d(?!\\d)`,
      'i'
    )
    if (oldUrlPathRegex.test(decodedUrl)) return false

    // 4. Chặn ngày cũ xuất hiện trong tiêu đề (VD: 22-01-2026, 29 - 01 - 2026, 28/1 2026, 31st Jul 2026)
    const titleDateMatches = combined.matchAll(
      /(?<!\d)(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*(?:[/\-.]|\s+)\s*(20\d\d)(?!\d)/g
    )
    for (const m of titleDateMatches) {
      const da = Number(m[1])
      const mo = Number(m[2])
      const yr = Number(m[3])
      if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        if (yr < year || (yr === year && (mo < 12 || (mo === 12 && da < 20)))) {
          return false
        }
      }
    }

    // 5. Yêu cầu tiêu đề/URL phải thực sự chỉ rõ Q4/<year> hoặc Kiểm toán / Cả năm <year>
    const explicitQ4Year = new RegExp(
      `(?:quý|quy|q|quarter)\\s*0?(?:4|iv)\\s*(?:năm\\s*|nam\\s*)?[/\\-_\\.\\s]*${year}(?!\\d)|${year}[/\\-_\\.\\s]*(?:quý|quy|q|quarter)\\s*0?(?:4|iv)(?![a-z0-9])`,
      'i'
    )
    const explicitAuditedFy = new RegExp(
      `(?:bctc|báo cáo tài chính|bao cao tai chinh|financial)[^,\\n]{0,30}(?:kiểm toán|kiem toan|cả năm|ca nam|audited)[^,\\n]{0,15}${year}(?!\\d)|(?:thông qua|công bố)[^,\\n]{0,20}kết quả kinh doanh[^,\\n]{0,15}năm\\s*${year}(?!\\d)`,
      'i'
    )
    if (!explicitQ4Year.test(combined) && !explicitAuditedFy.test(combined)) {
      return false
    }
  }

  return true
}

function getPeriodOption(periodId?: string | null): EarningsPeriodOption {
  if (periodId) {
    const found = AVAILABLE_EARNINGS_PERIODS.find((p) => p.id.toUpperCase() === periodId.toUpperCase())
    if (found) return found
  }
  return AVAILABLE_EARNINGS_PERIODS[0]
}

function buildEarningsSeasonSync(
  period: EarningsPeriodOption,
  alerts: BctcAlertItem[],
  q4Alerts: BctcAlertItem[]
): EarningsSeasonPayload {
  const screenerStocks = getEnrichedScreenerStocks()
  const screenerMap = new Map<string, ScreenerStockItem>()
  let totalMarketCapAll = 0
  for (const s of screenerStocks) {
    const sym = s.ticker.toUpperCase().trim()
    screenerMap.set(sym, s)
    if (typeof s.marketCap === 'number' && s.marketCap > 0) {
      totalMarketCapAll += s.marketCap
    }
  }

  const smgMap = computeSmgMap(screenerStocks)
  const icbL4Map = getIcbL4Map()
  const planMap = loadBusinessPlanMap(period.year)
  const { map: discMap, recentList: periodRecentDiscs } = loadQuarterDisclosuresMap(
    period.year,
    period.quarter
  )

  // Map alerts theo mã cổ phiếu (đã hậu kiểm chống báo cáo cũ / giữa niên độ / link rác)
  const validAlerts = alerts.filter((a) => isValidAlertForQuarter(a, period.year, period.quarter))
  const validQ4Alerts =
    period.id === '2026-Q4'
      ? validAlerts
      : q4Alerts.filter((a) => isValidAlertForQuarter(a, 2026, 4))

  const alertMap = new Map<string, BctcAlertItem>()
  for (const a of validAlerts) {
    const sym = String(a?.ticker || '').toUpperCase().trim()
    if (!sym) continue
    if (!alertMap.has(sym)) {
      alertMap.set(sym, a)
    }
  }

  const rows: EarningsStockRow[] = []
  const seenTickers = new Set<string>()
  const q4ReportedTickers = new Set<string>()
  const sectorSet = new Set<string>()
  let aggRevCur = 0
  let aggRevPrev = 0
  let comparableRevCount = 0
  let aggNpCur = 0
  let aggNpPrev = 0
  let comparableNpCount = 0

  interface SectorAcc {
    reportedCount: number
    comparableCount: number
    totalNpCur: number
    totalNpPrev: number
    totalRevCur: number
    totalRevPrev: number
    strongGrowthCount: number
    beatPlanCount: number
  }
  const sectorAccMap = new Map<string, SectorAcc>()
  const getOrCreateSectorAcc = (sec: string): SectorAcc => {
    let acc = sectorAccMap.get(sec)
    if (!acc) {
      acc = {
        reportedCount: 0,
        comparableCount: 0,
        totalNpCur: 0,
        totalNpPrev: 0,
        totalRevCur: 0,
        totalRevPrev: 0,
        strongGrowthCount: 0,
        beatPlanCount: 0,
      }
      sectorAccMap.set(sec, acc)
    }
    return acc
  }

  // 1. Đọc toàn bộ BCTC quý từ financial_statements.db qua SQLite read-only pool
  let latestFsUpdatedAt: string | null = null
  const fsDb = getReadOnlyDb(FS_DB_PATH)
  if (fsDb) {
    try {
      // Nếu là kỳ Cả năm (Q4), nạp thêm bản annual để fallback khi doanh nghiệp thiếu 1 quý lẻ trong năm
      const annualFallbackMap = new Map<
        string,
        {
          revY: number | null
          revPrevY: number | null
          npY: number | null
          npPrevY: number | null
          npTotalY: number | null
          ebtY: number | null
        }
      >()
      if (period.isFullYear) {
        try {
          const annualRows = fsDb
            .prepare("SELECT symbol, fiscal_dates, kqkd FROM financial_statements WHERE period_type = 'annual'")
            .all() as Array<{ symbol: string; fiscal_dates: string; kqkd: string }>
          const targetYrStr = String(period.year)
          const prevYrStr = String(period.year - 1)
          for (const ar of annualRows) {
            const asym = String(ar.symbol || '').toUpperCase().trim()
            if (!asym) continue
            let aDates: string[] = []
            let aKqkd: FsRow[] = []
            try {
              aDates = JSON.parse(ar.fiscal_dates || '[]')
              aKqkd = JSON.parse(ar.kqkd || '[]')
            } catch {
              continue
            }
            const curIdx = aDates.findIndex((d) => String(d || '').startsWith(targetYrStr))
            if (curIdx < 0) continue
            const prevIdx = aDates.findIndex((d) => String(d || '').startsWith(prevYrStr))
            const aRevRow =
              findRowByPriority(aKqkd, [
                'doanh thu thuần về bán hàng và cung cấp dịch vụ',
                'tổng thu nhập hoạt động',
                'doanh thu thuần từ hoạt động kinh doanh bảo hiểm',
                'doanh thu phí bảo hiểm thuần',
                'doanh thu thuần về hoạt động kinh doanh',
              ]) ||
              findRowByPriority(
                aKqkd,
                ['doanh thu hoạt động'],
                ['tài chính', 'khác', 'bất động sản', 'môi giới', 'tư vấn', 'lưu ký', 'ủy thác', 'bảo lãnh', 'đầu tư']
              ) ||
              findRowByPriority(aKqkd, ['doanh thu thuần', 'doanh thu bán hàng và cung cấp dịch vụ'], ['tài chính'])
            const aNpParentRow = findRowByPriority(aKqkd, [
              'lợi nhuận sau thuế của cổ đông công ty mẹ',
              'lợi nhuận của cổ đông của công ty mẹ',
              'lợi nhuận sau thuế phân bổ cho chủ sở hữu',
            ])
            const aNpTotalRow = findRowByPriority(
              aKqkd,
              ['lợi nhuận sau thuế thu nhập doanh nghiệp', 'lợi nhuận sau thuế'],
              ['cổ đông', 'toàn diện', 'không kiểm soát']
            )
            const aNpRow = aNpParentRow || aNpTotalRow
            const aEbtRow = findRowByPriority(aKqkd, [
              'tổng lợi nhuận kế toán trước thuế',
              'lợi nhuận trước thuế',
            ])
            annualFallbackMap.set(asym, {
              revY: getValAt(aRevRow, curIdx),
              revPrevY: prevIdx >= 0 ? getValAt(aRevRow, prevIdx) : null,
              npY: getValAt(aNpRow, curIdx),
              npPrevY: prevIdx >= 0 ? getValAt(aNpRow, prevIdx) : null,
              npTotalY: getValAt(aNpTotalRow || aNpRow, curIdx),
              ebtY: getValAt(aEbtRow, curIdx),
            })
          }
        } catch (err) {
          console.error('[earnings-season] Error reading annual fallback:', err)
        }
      }

      const fsRows = fsDb
        .prepare("SELECT symbol, fiscal_dates, kqkd, updated_at FROM financial_statements WHERE period_type = 'quarter'")
        .all() as Array<{
        symbol: string
        fiscal_dates: string
        kqkd: string
        updated_at: string | null
      }>

      for (const r of fsRows) {
        if (r.updated_at && (!latestFsUpdatedAt || r.updated_at > latestFsUpdatedAt)) {
          latestFsUpdatedAt = r.updated_at
        }
        const sym = String(r.symbol || '').toUpperCase().trim()
        if (!sym) continue

        let fiscalDates: string[] = []
        let kqkd: FsRow[] = []
        try {
          fiscalDates = JSON.parse(r.fiscal_dates || '[]')
          kqkd = JSON.parse(r.kqkd || '[]')
        } catch {
          continue
        }
        if (!Array.isArray(fiscalDates) || fiscalDates.length === 0 || !Array.isArray(kqkd) || kqkd.length === 0) {
          continue
        }

        // Map (year, quarter) -> index trong fiscalDates
        const qIndex = new Map<string, { idx: number; date: string }>()
        for (let i = 0; i < fiscalDates.length; i++) {
          const parsed = parseFiscalQuarter(fiscalDates[i])
          if (!parsed) continue
          qIndex.set(`${parsed.year}-Q${parsed.quarter}`, { idx: i, date: fiscalDates[i] })
        }

        const curKey = `${period.year}-Q${period.quarter}`
        const curSlot = qIndex.get(curKey)
        const q4Slot = period.id !== '2026-Q4' ? qIndex.get('2026-Q4') : undefined
        if (!curSlot && !q4Slot) continue // Mã này chưa có BCTC của kỳ đang chọn lẫn Q4/2026

        const prevYearSlot = qIndex.get(`${period.year - 1}-Q${period.quarter}`)
        const prevQYear = period.quarter === 1 ? period.year - 1 : period.year
        const prevQNum = period.quarter === 1 ? 4 : period.quarter - 1
        const prevQSlot = qIndex.get(`${prevQYear}-Q${prevQNum}`)

        // Trích xuất dòng Doanh thu (hỗ trợ chuẩn cả Phi tài chính, Ngân hàng, Bảo hiểm, Chứng khoán)
        // Lưu ý quan trọng: đặt Bảo hiểm LÊN TRÊN Chứng khoán và loại trừ 'tài chính' khi bắt 'doanh thu hoạt động'
        // để tránh Bảo hiểm (BVH, BMI, PVI...) bị khớp nhầm sang 'DOANH THU HOẠT ĐỘNG TÀI CHÍNH'.
        const revRow =
          findRowByPriority(kqkd, [
            'doanh thu thuần về bán hàng và cung cấp dịch vụ',
            'tổng thu nhập hoạt động',
            'doanh thu thuần từ hoạt động kinh doanh bảo hiểm',
            'doanh thu phí bảo hiểm thuần',
            'doanh thu thuần về hoạt động kinh doanh',
          ]) ||
          findRowByPriority(
            kqkd,
            ['doanh thu hoạt động'],
            ['tài chính', 'khác', 'bất động sản', 'môi giới', 'tư vấn', 'lưu ký', 'ủy thác', 'bảo lãnh', 'đầu tư']
          ) ||
          findRowByPriority(
            kqkd,
            ['doanh thu thuần', 'doanh thu bán hàng và cung cấp dịch vụ'],
            ['tài chính']
          )

        // Lãi ròng = LNST cổ đông công ty mẹ, fallback LNST tổng
        const npParentRow = findRowByPriority(kqkd, [
          'lợi nhuận sau thuế của cổ đông công ty mẹ',
          'lợi nhuận của cổ đông của công ty mẹ',
          'lợi nhuận sau thuế phân bổ cho chủ sở hữu',
        ])
        const npTotalRow = findRowByPriority(
          kqkd,
          ['lợi nhuận sau thuế thu nhập doanh nghiệp', 'lợi nhuận sau thuế'],
          ['cổ đông', 'toàn diện', 'không kiểm soát']
        )
        const npRow = npParentRow || npTotalRow

        // Đếm chuẩn Q4/2026 không dính bản ghi placeholder (revQ == null && npQ == null)
        if (q4Slot) {
          const revQ4 = getValAt(revRow, q4Slot.idx)
          const npQ4 = getValAt(npRow, q4Slot.idx)
          if (revQ4 != null || npQ4 != null) {
            q4ReportedTickers.add(sym)
          }
        }

        if (!curSlot) continue

        const ebtRow = findRowByPriority(kqkd, [
          'tổng lợi nhuận kế toán trước thuế',
          'lợi nhuận trước thuế',
        ])

        const grossProfitRow = findRowByPriority(kqkd, [
          'lợi nhuận gộp về bán hàng và cung cấp dịch vụ',
          'lợi nhuận gộp',
        ])

        const revQ = getValAt(revRow, curSlot.idx)
        const revPrevY = prevYearSlot ? getValAt(revRow, prevYearSlot.idx) : null
        const revPrevQ = prevQSlot ? getValAt(revRow, prevQSlot.idx) : null

        const npQ = getValAt(npRow, curSlot.idx)
        const npPrevY = prevYearSlot ? getValAt(npRow, prevYearSlot.idx) : null
        const npPrevQ = prevQSlot ? getValAt(npRow, prevQSlot.idx) : null

        // Bỏ qua các bản ghi placeholder có ngày quý trong fiscal_dates nhưng toàn bộ số liệu đều null (VD: HGM)
        if (revQ == null && npQ == null) {
          continue
        }

        seenTickers.add(sym)
        if (period.id === '2026-Q4') {
          q4ReportedTickers.add(sym)
        }

        if (revQ != null && revPrevY != null) {
          aggRevCur += revQ
          aggRevPrev += revPrevY
          comparableRevCount++
        }
        if (npQ != null && npPrevY != null) {
          aggNpCur += npQ
          aggNpPrev += npPrevY
          comparableNpCount++
        }

        // Tính Lũy kế từ đầu năm (YTD) cho năm hiện tại & năm trước
        let revYtdSum = 0
        let revYtdCount = 0
        let npYtdSum = 0
        let npYtdCount = 0
        let npTotalYtdSum = 0
        let npTotalYtdCount = 0
        let ebtYtdSum = 0
        let ebtYtdCount = 0

        let revPrevYtdSum = 0
        let revPrevYtdCount = 0
        let npPrevYtdSum = 0
        let npPrevYtdCount = 0

        for (let q = 1; q <= period.quarter; q++) {
          const slot = qIndex.get(`${period.year}-Q${q}`)
          if (slot) {
            const rv = getValAt(revRow, slot.idx)
            if (rv != null) { revYtdSum += rv; revYtdCount++ }
            const nv = getValAt(npRow, slot.idx)
            if (nv != null) { npYtdSum += nv; npYtdCount++ }
            const ntv = getValAt(npTotalRow || npRow, slot.idx)
            if (ntv != null) { npTotalYtdSum += ntv; npTotalYtdCount++ }
            const ev = getValAt(ebtRow, slot.idx)
            if (ev != null) { ebtYtdSum += ev; ebtYtdCount++ }
          }
          const pSlot = qIndex.get(`${period.year - 1}-Q${q}`)
          if (pSlot) {
            const prv = getValAt(revRow, pSlot.idx)
            if (prv != null) { revPrevYtdSum += prv; revPrevYtdCount++ }
            const pnv = getValAt(npRow, pSlot.idx)
            if (pnv != null) { npPrevYtdSum += pnv; npPrevYtdCount++ }
          }
        }

        const annualFb = period.isFullYear ? annualFallbackMap.get(sym) : undefined
        const revYtd = revYtdCount === period.quarter ? revYtdSum : (annualFb?.revY ?? null)
        const revPrevYtd = revPrevYtdCount === period.quarter ? revPrevYtdSum : (annualFb?.revPrevY ?? null)
        const npYtd = npYtdCount === period.quarter ? npYtdSum : (annualFb?.npY ?? null)
        const npPrevYtd = npPrevYtdCount === period.quarter ? npPrevYtdSum : (annualFb?.npPrevY ?? null)
        const npTotalYtd = npTotalYtdCount === period.quarter ? npTotalYtdSum : (annualFb?.npTotalY ?? null)
        const ebtYtd = ebtYtdCount === period.quarter ? ebtYtdSum : (annualFb?.ebtY ?? null)

        const npGrowthQ = calcProfitGrowth(npQ, npPrevY)
        const npGrowthQoQ = calcProfitGrowth(npQ, npPrevQ)
        const npGrowthYtd = calcProfitGrowth(npYtd, npPrevYtd)

        // Thông tin thị trường từ screener
        const sc = screenerMap.get(sym)
        const icbInfo = icbL4Map.get(sym)
        const icbL2 = icbInfo?.l2 || sc?.icbL2 || sc?.industry || 'Khác'
        const icbL4 = icbInfo?.l4 || sc?.sector || icbL2
        if (icbL2) sectorSet.add(icbL2)

        const isFinancial = FINANCIAL_SECTORS.has(icbL2)

        // Biên LN gộp & thay đổi YoY (chỉ tính cho phi tài chính với DT >= 1 tỷ và trong ngưỡng hợp lý [-100%, 100%])
        const gpQ = getValAt(grossProfitRow, curSlot.idx)
        const gpPrevY = prevYearSlot ? getValAt(grossProfitRow, prevYearSlot.idx) : null
        const rawGmQ = !isFinancial && revQ != null && revQ >= 1 && gpQ != null ? (gpQ / revQ) * 100 : null
        const grossMarginQ =
          rawGmQ != null && rawGmQ >= -100 && rawGmQ <= 100 ? round1(rawGmQ) : null
        const rawGmPrevY =
          !isFinancial && revPrevY != null && revPrevY >= 1 && gpPrevY != null
            ? (gpPrevY / revPrevY) * 100
            : null
        const grossMarginPrevY =
          rawGmPrevY != null && rawGmPrevY >= -100 && rawGmPrevY <= 100 ? rawGmPrevY : null
        const grossMarginDeltaPct =
          grossMarginQ != null && grossMarginPrevY != null ? round1(grossMarginQ - grossMarginPrevY) : null

        // Kế hoạch kinh doanh năm
        const plan = planMap.get(sym)
        const revPlan = plan?.revPlan ?? null
        const revPlanPct =
          revPlan && revYtd != null && revYtd >= 0 ? round1((revYtd / revPlan) * 100) : null

        let npPlan: number | null = null
        let npPlanActual: number | null = null
        let npPlanBasis: 'lnst' | 'lntt' | null = null
        let npPlanPct: number | null = null
        if (plan?.lnstPlan && (npTotalYtd != null || npYtd != null)) {
          npPlan = plan.lnstPlan
          npPlanBasis = 'lnst'
          const actualNp = npTotalYtd ?? npYtd!
          npPlanActual = actualNp
          npPlanPct = actualNp >= 0 ? round1((actualNp / plan.lnstPlan) * 100) : -1 // -1 đánh dấu lỗ khi kế hoạch lãi
        } else if (plan?.lnttPlan && ebtYtd != null) {
          npPlan = plan.lnttPlan
          npPlanBasis = 'lntt'
          npPlanActual = ebtYtd
          npPlanPct = ebtYtd >= 0 ? round1((ebtYtd / plan.lnttPlan) * 100) : -1
        }

        const revYoYVal = calcRevGrowth(revQ, revPrevY)

        // Tổng hợp bức tranh tăng trưởng theo Ngành ICB cấp 2
        const secAcc = getOrCreateSectorAcc(icbL2)
        secAcc.reportedCount++
        if (npQ != null && npPrevY != null) {
          secAcc.comparableCount++
          secAcc.totalNpCur += npQ
          secAcc.totalNpPrev += npPrevY
        }
        if (revQ != null && revPrevY != null) {
          secAcc.totalRevCur += revQ
          secAcc.totalRevPrev += revPrevY
        }
        if (revYoYVal != null && revYoYVal >= 15 && npGrowthQ.pct != null && npGrowthQ.pct >= 25) {
          secAcc.strongGrowthCount++
        }
        if (npPlanPct != null && npPlanPct >= 100) {
          secAcc.beatPlanCount++
        }

        const cfoToNpTtm =
          !isFinancial && sc?.cfoOpTtm != null && sc?.npTtm != null && sc.npTtm > 1
            ? round2(sc.cfoOpTtm / sc.npTtm)
            : null

        // Ngày công bố & link tài liệu
        const disc = discMap.get(sym)
        const alert = alertMap.get(sym)
        const alertDate = normalizeAlertDate(alert?.release_date || alert?.detected_at)

        let reportDate: string | null = null
        let reportDateSource: 'disclosure' | 'alert' | 'db' | null = null
        if (disc?.bctcDate) {
          reportDate = disc.bctcDate
          reportDateSource = 'disclosure'
        } else if (alertDate) {
          reportDate = alertDate
          reportDateSource = 'alert'
        } else if (disc?.explanationDate) {
          reportDate = disc.explanationDate
          reportDateSource = 'disclosure'
        } else if (r.updated_at) {
          reportDate = r.updated_at
          reportDateSource = 'db'
        }

        rows.push({
          ticker: sym,
          companyName: sc?.name || alert?.company_name || sym,
          exchange: (sc?.exchange || (alert?.exchange as EarningsStockRow['exchange']) || 'UPCOM'),
          icbL2,
          icbL4,
          isVN30: Boolean(sc?.isVN30),

          status: 'reported',
          reportDate,
          reportDateSource,
          fiscalDate: curSlot.date,

          smg: smgMap.get(sym) ?? null,
          marketCap: sc?.marketCap != null ? round1(sc.marketCap) : null,
          price: sc?.price != null ? Math.round(sc.price * 1000) : null,
          avgVol20dK: sc?.volume20d != null ? round1(sc.volume20d / 1000) : null,
          pe: sc?.pe != null ? round2(sc.pe) : null,
          peAdjusted: sc?.peAdjusted != null ? round2(sc.peAdjusted) : null,
          score360: sc?.score360 != null ? round1(sc.score360) : null,

          revQ: round1(revQ),
          revYoY: revYoYVal,
          revQoQ: calcRevGrowth(revQ, revPrevQ),
          revYtd: round1(revYtd),
          revYtdYoY: calcRevGrowth(revYtd, revPrevYtd),
          revPlan: round1(revPlan),
          revPlanPct,

          npQ: round1(npQ),
          npYoY: npGrowthQ.pct,
          npTrend: npGrowthQ.trend,
          npQoQ: npGrowthQoQ.pct,
          npQoQTrend: npGrowthQoQ.trend,
          npYtd: round1(npYtd),
          npYtdYoY: npGrowthYtd.pct,
          npYtdTrend: npGrowthYtd.trend,
          npPlan: round1(npPlan),
          npPlanActual: round1(npPlanActual),
          npPlanBasis,
          npPlanPct,

          grossMarginQ,
          grossMarginDeltaPct,
          cfoToNpTtm,

          bctcDocUrl: disc?.bctcUrl || alert?.doc_url || null,
          bctcDocTitle: (disc?.bctcTitle || alert?.title || '').slice(0, 140) || null,
          explanationUrl: disc?.explanationUrl || alert?.explanation_doc_url || null,
          explanationTitle: (disc?.explanationTitle || '').slice(0, 140) || null,
          alertNetProfitText: alert?.net_profit || null,
          alertGrowthText: alert?.growth_rate || null,
          alertSource: disc?.bctcSource || alert?.source || null,
        })
      }
    } catch (err) {
      console.error('[earnings-season] Error reading financial_statements.db:', err)
    }
  }

  // 2. Ghép tầng Radar sớm (những mã vừa ra PDF/CBTT hoặc alert nhưng CHƯA vào financial_statements.db)
  const radarCandidates = new Set<string>()
  for (const sym of discMap.keys()) {
    if (!seenTickers.has(sym)) radarCandidates.add(sym)
  }
  for (const sym of alertMap.keys()) {
    if (!seenTickers.has(sym)) radarCandidates.add(sym)
  }

  for (const sym of radarCandidates) {
    const disc = discMap.get(sym)
    const alert = alertMap.get(sym)
    const sc = screenerMap.get(sym)
    if (!sc && !alert && !disc) continue

    const icbInfo = icbL4Map.get(sym)
    const icbL2 = icbInfo?.l2 || sc?.icbL2 || sc?.industry || 'Khác'
    const icbL4 = icbInfo?.l4 || sc?.sector || icbL2
    if (icbL2) sectorSet.add(icbL2)

    const alertDate = normalizeAlertDate(alert?.release_date || alert?.detected_at)
    const reportDate = disc?.bctcDate || alertDate || disc?.explanationDate || null
    const reportDateSource: 'disclosure' | 'alert' | null = disc?.bctcDate || disc?.explanationDate
      ? 'disclosure'
      : alertDate
        ? 'alert'
        : null

    const plan = planMap.get(sym)

    rows.push({
      ticker: sym,
      companyName: sc?.name || alert?.company_name || sym,
      exchange: (sc?.exchange || (alert?.exchange as EarningsStockRow['exchange']) || 'UPCOM'),
      icbL2,
      icbL4,
      isVN30: Boolean(sc?.isVN30),

      status: 'radar_only',
      reportDate,
      reportDateSource,
      fiscalDate: null,

      smg: smgMap.get(sym) ?? null,
      marketCap: sc?.marketCap != null ? round1(sc.marketCap) : null,
      price: sc?.price != null ? Math.round(sc.price * 1000) : null,
      avgVol20dK: sc?.volume20d != null ? round1(sc.volume20d / 1000) : null,
      pe: sc?.pe != null ? round2(sc.pe) : null,
      peAdjusted: sc?.peAdjusted != null ? round2(sc.peAdjusted) : null,
      score360: sc?.score360 != null ? round1(sc.score360) : null,

      revQ: null,
      revYoY: null,
      revQoQ: null,
      revYtd: null,
      revYtdYoY: null,
      revPlan: round1(plan?.revPlan ?? null),
      revPlanPct: null,

      npQ: alert?.net_profit_raw != null ? round1(alert.net_profit_raw) : null,
      npYoY: null,
      npTrend: 'normal',
      npQoQ: null,
      npQoQTrend: 'normal',
      npYtd: null,
      npYtdYoY: null,
      npYtdTrend: 'normal',
      npPlan: round1(plan?.lnstPlan ?? plan?.lnttPlan ?? null),
      npPlanActual: null,
      npPlanBasis: plan?.lnstPlan ? 'lnst' : plan?.lnttPlan ? 'lntt' : null,
      npPlanPct: null,

      grossMarginQ: null,
      grossMarginDeltaPct: null,
      cfoToNpTtm: null,

      bctcDocUrl: disc?.bctcUrl || alert?.doc_url || null,
      bctcDocTitle: disc?.bctcTitle || alert?.title || null,
      explanationUrl: disc?.explanationUrl || alert?.explanation_doc_url || null,
      explanationTitle: disc?.explanationTitle || null,
      alertNetProfitText: alert?.net_profit || null,
      alertGrowthText: alert?.growth_rate || null,
      alertSource: disc?.bctcSource || alert?.source || null,
    })
  }

  // Sắp xếp mặc định giống WiData: Ngày công bố mới nhất lên đầu (ưu tiên radar/disclosure có ngày thật, sau đó vốn hóa)
  rows.sort((a, b) => {
    const aHasReal = a.reportDateSource === 'disclosure' || a.reportDateSource === 'alert' ? 1 : 0
    const bHasReal = b.reportDateSource === 'disclosure' || b.reportDateSource === 'alert' ? 1 : 0
    if (aHasReal !== bHasReal) return bHasReal - aHasReal
    const dA = a.reportDate || ''
    const dB = b.reportDate || ''
    if (dA !== dB) return dB.localeCompare(dA)
    return (b.marketCap ?? -1) - (a.marketCap ?? -1)
  })

  // Tính Summary KPI
  let reportedCount = 0
  let radarOnlyCount = 0
  let reportedMarketCap = 0
  let turnaroundCount = 0
  let beatPlanCount = 0
  let strongGrowthCount = 0
  let latestFilingDate: string | null = null

  for (const row of rows) {
    if (row.reportDate && (!latestFilingDate || row.reportDate > latestFilingDate)) {
      if (row.reportDateSource !== 'db') {
        latestFilingDate = row.reportDate
      }
    }
    if (row.status === 'radar_only') {
      radarOnlyCount++
      continue
    }
    reportedCount++
    if (row.marketCap && row.marketCap > 0) reportedMarketCap += row.marketCap

    if (row.npTrend === 'turnaround') turnaroundCount++
    if (row.npPlanPct != null && row.npPlanPct >= 100) beatPlanCount++
    if (row.revYoY != null && row.revYoY >= 15 && row.npYoY != null && row.npYoY >= 25) {
      strongGrowthCount++
    }
  }

  // Luôn đính kèm trạng thái Radar Q4/2026 để banner đầu trang hiển thị realtime dù đang xem Q3/2026
  const q4Discs =
    period.id === '2026-Q4' ? { map: discMap, recentList: periodRecentDiscs } : loadQuarterDisclosuresMap(2026, 4)
  const q4ReportedCount = period.id === '2026-Q4' ? reportedCount : q4ReportedTickers.size

  const q4RadarOnlySet = new Set<string>()
  for (const sym of q4Discs.map.keys()) {
    if (!q4ReportedTickers.has(sym)) q4RadarOnlySet.add(sym)
  }
  for (const a of validQ4Alerts) {
    const sym = String(a?.ticker || '').toUpperCase().trim()
    if (sym && !q4ReportedTickers.has(sym)) q4RadarOnlySet.add(sym)
  }

  const q4RecentMerged: EarningsSeasonPayload['q4RadarStatus']['recentDisclosures'] = []
  const seenQ4Feed = new Set<string>()
  for (const a of validQ4Alerts) {
    const sym = String(a.ticker || '').toUpperCase().trim()
    if (!sym || seenQ4Feed.has(sym)) continue
    seenQ4Feed.add(sym)
    q4RecentMerged.push({
      ticker: sym,
      companyName: a.company_name || screenerMap.get(sym)?.name || sym,
      exchange: a.exchange || screenerMap.get(sym)?.exchange || 'HOSE',
      publishedAt: normalizeAlertDate(a.release_date || a.detected_at) || '',
      title: a.title || `BCTC Quý 4/2026`,
      docType: 'BCTC_SOAT_XET',
      fileUrl: a.doc_url || null,
      source: a.source || 'Radar BCTC',
      netProfitText: a.net_profit || null,
      growthText: a.growth_rate || null,
    })
  }
  for (const d of q4Discs.recentList) {
    if (seenQ4Feed.has(d.ticker)) continue
    seenQ4Feed.add(d.ticker)
    q4RecentMerged.push({
      ...d,
      netProfitText: null,
      growthText: null,
    })
  }
  q4RecentMerged.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))

  // Bức tranh tăng trưởng LNST & Doanh thu theo ngành ICB cấp 2
  const sectorBreakdown: EarningsSectorStat[] = Array.from(sectorAccMap.entries())
    .filter(([sec, acc]) => sec !== 'Khác' && acc.reportedCount >= 2)
    .map(([sector, acc]) => {
      const npG = acc.comparableCount > 0 ? calcProfitGrowth(acc.totalNpCur, acc.totalNpPrev) : { pct: null, trend: 'normal' as ProfitTrendTag }
      return {
        sector,
        reportedCount: acc.reportedCount,
        comparableCount: acc.comparableCount,
        totalNpCur: Math.round(acc.totalNpCur),
        totalNpPrev: Math.round(acc.totalNpPrev),
        npYoY: npG.pct,
        npTrend: npG.trend,
        totalRevCur: Math.round(acc.totalRevCur),
        totalRevPrev: Math.round(acc.totalRevPrev),
        revYoY: acc.totalRevPrev > 1 ? round1(((acc.totalRevCur - acc.totalRevPrev) / acc.totalRevPrev) * 100) : null,
        strongGrowthCount: acc.strongGrowthCount,
        beatPlanCount: acc.beatPlanCount,
      }
    })
    .sort((a, b) => {
      const scoreA = a.npYoY ?? (a.npTrend === 'turnaround' ? 9999 : a.npTrend === 'to_loss' ? -9999 : -10000)
      const scoreB = b.npYoY ?? (b.npTrend === 'turnaround' ? 9999 : b.npTrend === 'to_loss' ? -9999 : -10000)
      if (scoreB !== scoreA) return scoreB - scoreA
      return b.totalNpCur - a.totalNpCur
    })

  const rawCapPct = totalMarketCapAll > 0 ? round1((reportedMarketCap / totalMarketCapAll) * 100) ?? 0 : 0
  const summary: EarningsSeasonSummary = {
    reportedCount,
    radarOnlyCount,
    totalMarketCount: Math.max(screenerStocks.length, reportedCount),
    reportedMarketCapPct: Math.min(100, Math.max(0, rawCapPct)),
    totalRevQ: Math.round(aggRevCur),
    totalRevYoY: aggRevPrev > 1 ? round1(((aggRevCur - aggRevPrev) / aggRevPrev) * 100) : null,
    comparableRevCount,
    totalNpQ: Math.round(aggNpCur),
    totalNpYoY: aggNpPrev > 1 ? round1(((aggNpCur - aggNpPrev) / aggNpPrev) * 100) : null,
    comparableNpCount,
    turnaroundCount,
    beatPlanCount,
    strongGrowthCount,
    latestFilingDate,
  }

  // Lấy mốc cập nhật mới nhất của bảng CBTT toàn thị trường để hiển thị Data Freshness Badge
  let disclosuresUpdatedAt: string | null = null
  const discDbMeta = getReadOnlyDb(DISC_DB_PATH)
  if (discDbMeta) {
    try {
      const row = discDbMeta.prepare('SELECT MAX(published_at) AS max_pub FROM disclosures').get() as
        | { max_pub?: string | null }
        | undefined
      disclosuresUpdatedAt = row?.max_pub || null
    } catch {}
  }

  return {
    period,
    availablePeriods: AVAILABLE_EARNINGS_PERIODS,
    q4RadarStatus: {
      reportedCount: q4ReportedCount,
      radarOnlyCount: q4RadarOnlySet.size,
      latestFilingDate: q4RecentMerged[0]?.publishedAt || null,
      recentDisclosures: q4RecentMerged.slice(0, 15),
    },
    summary,
    sectorBreakdown,
    rows,
    sectors: Array.from(sectorSet).sort((a, b) => a.localeCompare(b, 'vi')),
    fsUpdatedAt: latestFsUpdatedAt,
    disclosuresUpdatedAt,
    generatedAt: new Date().toISOString(),
  }
}

function sanitizeEarningsPayloadForTier(
  payload: EarningsSeasonPayload,
  isVip: boolean
): EarningsSeasonPayload {
  if (isVip) return payload
  return {
    ...payload,
    rows: payload.rows.map((r) => (r.peAdjusted == null ? r : { ...r, peAdjusted: null })),
  }
}

function getDataVersionStamp(): string {
  const files = [
    FS_DB_PATH,
    `${FS_DB_PATH}-wal`,
    DISC_DB_PATH,
    `${DISC_DB_PATH}-wal`,
    BP_DB_PATH,
  ]
  const parts: string[] = []
  for (const f of files) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ f)) {
        const st = fs.statSync(/*turbopackIgnore: true*/ f)
        parts.push(`${Math.floor(st.mtimeMs)}:${st.size}`)
      }
    } catch {}
  }
  return parts.join('|')
}

export async function getEarningsSeasonData(
  periodId?: string | null,
  options?: { liveAlerts?: boolean; forceRefresh?: boolean; isVip?: boolean }
): Promise<EarningsSeasonPayload> {
  const period = getPeriodOption(periodId)
  const stamp = getDataVersionStamp()
  const cacheKey = `${period.id}:${options?.liveAlerts ? 'live' : 'local'}:${stamp}`
  const now = Date.now()
  const ttlMs = period.id === '2026-Q4' ? 3 * 60 * 1000 : 5 * 60 * 1000
  const isVip = Boolean(options?.isVip)

  if (!options?.forceRefresh) {
    const cached = globalCache.__earningsSeasonCache?.get(cacheKey)
    if (cached && cached.expiresAt > now) {
      return sanitizeEarningsPayloadForTier(cached.payload, isVip)
    }
  }

  // Giữ kích thước RAM cache gọn khi stamp DB thay đổi liên tục trong mùa BCTC
  if (globalCache.__earningsSeasonCache && globalCache.__earningsSeasonCache.size > 16) {
    globalCache.__earningsSeasonCache.clear()
  }

  const alerts = options?.liveAlerts
    ? await fetchLiveBctcAlertsForQuarter(period.year, period.quarter)
    : getLocalBctcAlertsForQuarter(period.year, period.quarter)

  const q4Alerts =
    period.id === '2026-Q4'
      ? alerts
      : options?.liveAlerts
        ? await fetchLiveBctcAlertsForQuarter(2026, 4)
        : getLocalBctcAlertsForQuarter(2026, 4)

  const payload = buildEarningsSeasonSync(period, alerts, q4Alerts)
  globalCache.__earningsSeasonCache?.set(cacheKey, { payload, expiresAt: now + ttlMs })
  return sanitizeEarningsPayloadForTier(payload, isVip)
}

/**
 * Chọn kỳ mặc định thông minh:
 * - Khi Q4/2026 đã có >= 10 doanh nghiệp công bố (vào mùa chính thức), tự động mở thẳng Q4/2026.
 * - Trước mùa (như cuối tháng 12/2026 khi Q4 chưa đóng sổ), mặc định mở Q3/2026 đầy đủ dữ liệu
 *   nhưng vẫn gắn dải Radar Q4/2026 ngay đầu trang để chuyển 1-click.
 */
export async function getDefaultEarningsPeriodId(): Promise<string> {
  const q4 = await getEarningsSeasonData('2026-Q4', { liveAlerts: false })
  if (q4.summary.reportedCount + q4.summary.radarOnlyCount >= 10) {
    return '2026-Q4'
  }
  return '2026-Q3'
}
