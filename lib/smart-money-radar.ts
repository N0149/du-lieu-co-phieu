import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'
import { readLiveJsonFile } from './live-json-cache'

export type SmartMoneyTone = 'bullish' | 'neutral' | 'bearish' | 'none'

export interface BrokerRevisionEvent {
  source: string
  date: string
  recommendation: string | null
  targetPrice: number // VNĐ
  prevTargetPrice: number | null // VNĐ (cùng CTCK trước đó)
  deltaPct: number | null
  direction: 'up' | 'down' | 'flat' | 'new'
}

export interface SmartMoneyPillarBroker {
  tone: SmartMoneyTone
  shortPill: string
  headline: string
  detail: string
  reports90dCount: number
  raisedCount: number
  loweredCount: number
  flatCount: number
  buyCount: number
  holdCount: number
  sellCount: number
  avgTarget90d: number | null // VNĐ
  prevAvgTarget: number | null // VNĐ (90-270 ngày trước)
  consensusShiftPct: number | null
  upsidePct: number | null
  recentEvents: BrokerRevisionEvent[]
}

export interface SmartMoneyPillarFunds {
  tone: SmartMoneyTone
  shortPill: string
  headline: string
  detail: string
  fundCount: number
  totalFundsTracked: number
  avgWeightPct: number | null
  maxWeightPct: number | null
  marketRank: number | null
  topFunds: Array<{ code: string; issuer: string; weightPct: number }>
  snapshotDate: string | null
}

export interface InsiderHighlightItem {
  date: string
  actor: string
  position: string
  action: 'BUY' | 'SELL'
  isRegistration: boolean
  shares: number
}

export interface SmartMoneyPillarInsiders {
  tone: SmartMoneyTone
  shortPill: string
  headline: string
  detail: string
  buyCount: number
  sellCount: number
  buyShares: number
  sellShares: number
  netShares: number
  recentItems: InsiderHighlightItem[]
}

export interface SmartMoneyRadarResult {
  ticker: string
  companyName: string
  currentPriceVnd: number | null
  overallTone: SmartMoneyTone
  overallLabel: string
  activePillarsCount: number
  broker: SmartMoneyPillarBroker
  funds: SmartMoneyPillarFunds
  insiders: SmartMoneyPillarInsiders
}

// ── Cache funds_snapshot.json theo mtime (< 0.5ms) ──

interface FundIndexEntry {
  fundCount: number
  avgWeightPct: number
  maxWeightPct: number
  marketRank: number | null
  topFunds: Array<{ code: string; issuer: string; weightPct: number }>
}

const SMART_MONEY_DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const FUNDS_SNAPSHOT_FILE = path.join(/*turbopackIgnore: true*/ SMART_MONEY_DATA_DIR, 'funds_snapshot.json')
const SHAREHOLDER_CACHE_DIR = path.join(/*turbopackIgnore: true*/ SMART_MONEY_DATA_DIR, 'shareholder_cache')

let cachedFundIndex: {
  sourceRef: unknown
  totalFunds: number
  formattedDate: string | null
  bySymbol: Map<string, FundIndexEntry>
} | null = null

function getFundIndex() {
  const raw = readLiveJsonFile<any>(FUNDS_SNAPSHOT_FILE, null, 30_000)
  if (!raw) return null
  if (cachedFundIndex && cachedFundIndex.sourceRef === raw) {
    return cachedFundIndex
  }
  try {
    const funds: any[] = raw?.funds || []
    const topStocks: any[] = raw?.topStocks || []
    const rankMap = new Map<string, number>()
    topStocks.forEach((s: any, idx: number) => {
      const sym = String(s?.symbol || '').toUpperCase().trim()
      if (sym) rankMap.set(sym, Number(s.rank) || idx + 1)
    })

    const holdersMap = new Map<string, Array<{ code: string; issuer: string; weightPct: number }>>()
    let activeFunds = 0
    for (const f of funds) {
      const holdings: any[] = Array.isArray(f?.holdings) ? f.holdings : []
      if (holdings.length > 0) activeFunds++
      for (const h of holdings) {
        const sym = String(h?.symbol || '').toUpperCase().trim()
        const weight = Number(h?.weight)
        if (!sym || !Number.isFinite(weight) || weight <= 0) continue
        let arr = holdersMap.get(sym)
        if (!arr) {
          arr = []
          holdersMap.set(sym, arr)
        }
        arr.push({
          code: String(f.code || f.name || 'Quỹ'),
          issuer: String(f.issuer || ''),
          weightPct: Math.round(weight * 100) / 100,
        })
      }
    }

    const bySymbol = new Map<string, FundIndexEntry>()
    for (const [sym, arr] of holdersMap.entries()) {
      arr.sort((a, b) => b.weightPct - a.weightPct)
      const sumW = arr.reduce((s, x) => s + x.weightPct, 0)
      bySymbol.set(sym, {
        fundCount: arr.length,
        avgWeightPct: Math.round((sumW / arr.length) * 100) / 100,
        maxWeightPct: arr[0]?.weightPct ?? 0,
        marketRank: rankMap.get(sym) ?? null,
        topFunds: arr.slice(0, 4),
      })
    }

    // Xếp hạng toàn bộ cổ phiếu theo số quỹ nắm giữ (ưu tiên rankMap từ snapshot nếu có, bổ sung đầy đủ #11..#N)
    const rankedAll = Array.from(bySymbol.entries()).sort((a, b) => {
      if (b[1].fundCount !== a[1].fundCount) return b[1].fundCount - a[1].fundCount
      return b[1].avgWeightPct - a[1].avgWeightPct
    })
    rankedAll.forEach(([_sym, entry], idx) => {
      if (entry.marketRank == null) {
        entry.marketRank = idx + 1
      }
    })

    cachedFundIndex = {
      sourceRef: raw,
      totalFunds: raw?.fundsCount || activeFunds || funds.length,
      formattedDate: raw?.formattedDate || null,
      bySymbol,
    }
    return cachedFundIndex
  } catch {
    return null
  }
}

// ── Format helpers ──

function fmtSignedPct(val: number, dec = 1): string {
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toLocaleString('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`
}

function fmtVndK(vnd: number): string {
  const k = vnd / 1000
  return `${k.toLocaleString('vi-VN', { minimumFractionDigits: k < 100 ? 1 : 0, maximumFractionDigits: 1 })}k`
}

function fmtShares(n: number): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}tr CP`
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000).toLocaleString('vi-VN')}k CP`
  }
  return `${sign}${Math.round(abs).toLocaleString('vi-VN')} CP`
}

function parseFlexibleDateToMs(raw: string | null | undefined): number | null {
  if (!raw) return null
  const s = String(raw).trim()
  // YYYY-MM-DD...
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) {
    const t = Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
    return Number.isFinite(t) ? t : null
  }
  // DD/MM/YYYY
  const vn = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (vn) {
    const t = Date.UTC(Number(vn[3]), Number(vn[2]) - 1, Number(vn[1]))
    return Number.isFinite(t) ? t : null
  }
  return null
}

function msToVnDate(ms: number): string {
  const d = new Date(ms)
  const dd = String(d.getUTCDate()).padStart(2, '0')
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const yy = d.getUTCFullYear()
  return `${dd}/${mm}/${yy}`
}

function normalizeRecommendation(rec: string | null | undefined): 'buy' | 'hold' | 'sell' | null {
  if (!rec) return null
  const s = rec.toLowerCase().trim()
  if (/mua|khả quan|tích cực|outperform|buy|tăng tỷ trọng|overweight|accumulate/i.test(s)) return 'buy'
  if (/bán|kém khả quan|tiêu cực|underperform|sell|giảm tỷ trọng|underweight/i.test(s)) return 'sell'
  if (/trung lập|nắm giữ|phù hợp|hold|neutral|market perform|theo dõi/i.test(s)) return 'hold'
  return null
}

// ════════════════════════════════════════════════════════════════
// TRỤ 1: ĐIỀU CHỈNH GIÁ MỤC TIÊU CTCK (90 NGÀY)
// ════════════════════════════════════════════════════════════════

function buildBrokerRevisionPillar(
  ticker: string,
  currentPriceVnd: number | null,
  nowMs: number
): SmartMoneyPillarBroker {
  const empty: SmartMoneyPillarBroker = {
    tone: 'none',
    shortPill: 'CTCK: Chưa có BC mới',
    headline: 'Không có báo cáo phân tích cơ bản CTCK trong 90 ngày qua.',
    detail: 'Mã chưa được các công ty chứng khoán lớn cập nhật định giá gần đây.',
    reports90dCount: 0,
    raisedCount: 0,
    loweredCount: 0,
    flatCount: 0,
    buyCount: 0,
    holdCount: 0,
    sellCount: 0,
    avgTarget90d: null,
    prevAvgTarget: null,
    consensusShiftPct: null,
    upsidePct: null,
    recentEvents: [],
  }

  const dbPath = path.join(process.cwd(), 'data', 'company_reports.db')
  const db = getReadOnlyDb(dbPath)
  if (!db) return empty

  let rows: Array<{
    source: string | null
    date: string | null
    title: string | null
    recommendation: string | null
    target_price: number | null
  }> = []

  const cutoff365Ymd = new Date(nowMs - 365 * 86400 * 1000).toISOString().slice(0, 10)
  try {
    rows = db
      .prepare(
        `SELECT source, date, title, recommendation, target_price
         FROM company_reports
         WHERE symbol = ? AND target_price IS NOT NULL AND target_price > 0
           AND date >= ?
         ORDER BY date DESC
         LIMIT 150`
      )
      .all(ticker, cutoff365Ymd) as any[]
  } catch {
    return empty
  }

  // Loại bỏ báo cáo phân tích kỹ thuật ngắn hạn (T+) để không làm nhiễu giá mục tiêu cơ bản
  const fundamentalReports = rows
    .filter((r) => {
      const title = String(r.title || '')
      if (/phân tích kỹ thuật|ptkt|tín hiệu kỹ thuật|technical/i.test(title)) return false
      const ms = parseFlexibleDateToMs(r.date)
      return ms != null && ms <= nowMs + 7 * 86400 * 1000
    })
    .map((r) => {
      const rawTp = Number(r.target_price)
      const tpVnd = Math.round(rawTp < 1000 ? rawTp * 1000 : rawTp)
      const ms = parseFlexibleDateToMs(r.date)!
      return {
        source: String(r.source || 'CTCK').trim(),
        date: msToVnDate(ms),
        ms,
        recommendation: r.recommendation ? String(r.recommendation).trim() : null,
        targetPrice: tpVnd,
      }
    })

  const d90 = 90 * 86400 * 1000
  const d365 = 365 * 86400 * 1000

  const reports90d = fundamentalReports.filter((r) => nowMs - r.ms >= -7 * 86400 * 1000 && nowMs - r.ms <= d90)
  const reportsPrevWindow = fundamentalReports.filter(
    (r) => nowMs - r.ms > d90 && nowMs - r.ms <= d365
  )

  if (reports90d.length === 0) return empty

  // Lấy báo cáo mới nhất của MỖI CTCK trong 90 ngày (tránh 1 CTCK ra 3 lần bị đếm trùng)
  const latestByBroker = new Map<string, (typeof reports90d)[number]>()
  for (const r of reports90d) {
    const key = r.source.toUpperCase()
    if (!latestByBroker.has(key)) {
      latestByBroker.set(key, r)
    }
  }

  // So sánh từng CTCK với chính báo cáo liền trước đó của CTCK đó (trước mốc 90 ngày hoặc cũ hơn trong năm)
  let raisedCount = 0
  let loweredCount = 0
  let flatCount = 0
  let buyCount = 0
  let holdCount = 0
  let sellCount = 0
  const recentEvents: BrokerRevisionEvent[] = []

  for (const [brokerKey, cur] of latestByBroker.entries()) {
    const rec = normalizeRecommendation(cur.recommendation)
    if (rec === 'buy') buyCount++
    else if (rec === 'sell') sellCount++
    else if (rec === 'hold') holdCount++

    // Tìm báo cáo trước đó của cùng CTCK cách tối thiểu 20 ngày
    const prev = fundamentalReports.find(
      (r) =>
        r.source.toUpperCase() === brokerKey &&
        r.ms < cur.ms - 20 * 86400 * 1000 &&
        cur.ms - r.ms <= d365
    )

    let deltaPct: number | null = null
    let direction: 'up' | 'down' | 'flat' | 'new' = 'new'
    if (prev && prev.targetPrice > 0) {
      deltaPct = ((cur.targetPrice - prev.targetPrice) / prev.targetPrice) * 100
      if (deltaPct >= 4) {
        direction = 'up'
        raisedCount++
      } else if (deltaPct <= -4) {
        direction = 'down'
        loweredCount++
      } else {
        direction = 'flat'
        flatCount++
      }
    }

    recentEvents.push({
      source: cur.source,
      date: cur.date,
      recommendation: cur.recommendation,
      targetPrice: cur.targetPrice,
      prevTargetPrice: prev?.targetPrice ?? null,
      deltaPct: deltaPct != null ? Math.round(deltaPct * 10) / 10 : null,
      direction,
    })
  }

  recentEvents.sort((a, b) => (parseFlexibleDateToMs(b.date) || 0) - (parseFlexibleDateToMs(a.date) || 0))

  const activeTargets = [...latestByBroker.values()].map((x) => x.targetPrice)
  const avgTarget90d = Math.round(activeTargets.reduce((a, b) => a + b, 0) / activeTargets.length)

  // So sánh đồng thuận trung bình 90 ngày vs giai đoạn 90–365 ngày trước (unique per broker)
  const prevByBroker = new Map<string, number>()
  for (const r of reportsPrevWindow) {
    const key = r.source.toUpperCase()
    if (!prevByBroker.has(key)) prevByBroker.set(key, r.targetPrice)
  }
  const prevVals = [...prevByBroker.values()]
  const prevAvgTarget =
    prevVals.length > 0 ? Math.round(prevVals.reduce((a, b) => a + b, 0) / prevVals.length) : null

  const consensusShiftPct =
    prevAvgTarget && prevAvgTarget > 0
      ? Math.round(((avgTarget90d - prevAvgTarget) / prevAvgTarget) * 1000) / 10
      : null

  const upsidePct =
    currentPriceVnd && currentPriceVnd > 0
      ? Math.round(((avgTarget90d - currentPriceVnd) / currentPriceVnd) * 1000) / 10
      : null

  // Xác định tone (tránh báo bearish sai khi đại đa số CTCK giữ nguyên / khuyến nghị MUA)
  const brokerCount = latestByBroker.size
  let tone: SmartMoneyTone = 'neutral'
  if (
    (raisedCount > loweredCount && raisedCount >= 1) ||
    (loweredCount === 0 && (consensusShiftPct ?? 0) >= 5) ||
    (loweredCount <= 1 && buyCount >= 2 && buyCount >= brokerCount * 0.7 && (upsidePct ?? 0) >= 15)
  ) {
    tone = 'bullish'
  } else if (
    (loweredCount > raisedCount && loweredCount >= 2 && loweredCount * 2 > flatCount) ||
    (raisedCount === 0 && (consensusShiftPct ?? 0) <= -8 && flatCount < loweredCount * 2) ||
    sellCount > buyCount
  ) {
    tone = 'bearish'
  }

  let shortPill = `${brokerCount} CTCK · MT ${fmtVndK(avgTarget90d)}`
  if (raisedCount > loweredCount && raisedCount >= 1) {
    shortPill = `↑ ${raisedCount} CTCK nâng MT · ${fmtVndK(avgTarget90d)}`
  } else if (tone === 'bearish' && loweredCount > raisedCount) {
    shortPill = `↓ ${loweredCount} CTCK hạ MT · ${fmtVndK(avgTarget90d)}`
  } else if (upsidePct != null) {
    shortPill = `${brokerCount} CTCK · MT ${fmtVndK(avgTarget90d)} (${fmtSignedPct(upsidePct, 0)})`
  }

  const revParts: string[] = []
  if (raisedCount > 0) revParts.push(`${raisedCount} bên nâng mục tiêu`)
  if (loweredCount > 0) revParts.push(`${loweredCount} bên hạ mục tiêu`)
  if (flatCount > 0) revParts.push(`${flatCount} bên giữ nguyên`)

  const headline =
    revParts.length > 0
      ? `${brokerCount} CTCK cập nhật 90N (${revParts.join(', ')}) · MT TB ${fmtVndK(avgTarget90d)}`
      : `${brokerCount} CTCK định giá trong 90N · Giá mục tiêu TB ${fmtVndK(avgTarget90d)}${
          upsidePct != null ? ` (${fmtSignedPct(upsidePct, 1)} so với thị giá)` : ''
        }`

  const detail = [
    `Khuyến nghị: ${buyCount} Mua / ${holdCount} Giữ / ${sellCount} Bán`,
    consensusShiftPct != null
      ? `Đồng thuận MT ${fmtSignedPct(consensusShiftPct, 1)} so với kỳ trước`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return {
    tone,
    shortPill,
    headline,
    detail,
    reports90dCount: brokerCount,
    raisedCount,
    loweredCount,
    flatCount,
    buyCount,
    holdCount,
    sellCount,
    avgTarget90d,
    prevAvgTarget,
    consensusShiftPct,
    upsidePct,
    recentEvents: recentEvents.slice(0, 5),
  }
}

// ════════════════════════════════════════════════════════════════
// TRỤ 2: VỊ THẾ 73 QUỸ MỞ (SMART MONEY FUNDS)
// ════════════════════════════════════════════════════════════════

function buildFundsPillar(ticker: string): SmartMoneyPillarFunds {
  const idx = getFundIndex()
  const entry = idx?.bySymbol.get(ticker)

  const totalTracked = idx?.totalFunds || 73

  if (!idx || !entry || entry.fundCount === 0) {
    return {
      tone: 'none',
      shortPill: 'Quỹ mở: Chưa có Top Hold',
      headline: `Chưa nằm trong danh mục Top Holdings của ${totalTracked} quỹ mở.`,
      detail: 'Các quỹ mở chủ yếu công bố Top 10 khoản đầu tư lớn nhất theo báo cáo tháng.',
      fundCount: 0,
      totalFundsTracked: totalTracked,
      avgWeightPct: null,
      maxWeightPct: null,
      marketRank: null,
      topFunds: [],
      snapshotDate: idx?.formattedDate || null,
    }
  }

  let tone: SmartMoneyTone = 'neutral'
  if (entry.fundCount >= 10 || (entry.fundCount >= 5 && entry.avgWeightPct >= 4)) {
    tone = 'bullish'
  }

  const rankTag = entry.marketRank && entry.marketRank <= 20 ? ` · Top #${entry.marketRank}` : ''
  const shortPill = `${entry.fundCount} Quỹ Mở · TB ${entry.avgWeightPct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
  const headline = `${entry.fundCount}/${idx.totalFunds} quỹ mở đang nắm giữ (tỷ trọng TB ${entry.avgWeightPct.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%${rankTag})`
  const topList = entry.topFunds
    .slice(0, 3)
    .map((f) => `${f.code} (${f.weightPct}%)`)
    .join(', ')
  const detail = `Tỷ trọng lớn nhất tại: ${topList}.`

  return {
    tone,
    shortPill,
    headline,
    detail,
    fundCount: entry.fundCount,
    totalFundsTracked: idx.totalFunds,
    avgWeightPct: entry.avgWeightPct,
    maxWeightPct: entry.maxWeightPct,
    marketRank: entry.marketRank,
    topFunds: entry.topFunds,
    snapshotDate: idx.formattedDate,
  }
}

// ════════════════════════════════════════════════════════════════
// TRỤ 3: GIAO DỊCH NỘI BỘ & CỔ ĐÔNG LỚN (90 NGÀY)
// ════════════════════════════════════════════════════════════════

const NON_OPEN_MARKET_DISCLOSURE_RE =
  /\besop\b|cổ phiếu thưởng|cổ phiếu quỹ|chào bán.{0,25}riêng lẻ|phát hành.{0,25}người lao động/i

function parseSharesFromDisclosureTitle(title: string): number {
  const scaledMatch = title.match(/(\d+(?:[.,]\d+)?)\s*(triệu|nghìn|ngàn)\s*(?:cp|cổ phiếu)/i)
  if (scaledMatch) {
    const num = parseFloat(scaledMatch[1].replace(',', '.'))
    const unit = scaledMatch[2].toLowerCase()
    const mult = unit === 'triệu' ? 1_000_000 : 1_000
    return Number.isFinite(num) ? Math.round(num * mult) : 0
  }
  const m = title.match(/([\d.,]+)\s*(?:cp|cổ phiếu)/i)
  if (!m) return 0
  const digits = m[1].replace(/[.,]/g, '')
  const val = parseInt(digits, 10)
  return Number.isFinite(val) ? val : 0
}

function normalizeActorKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\b(ong|ba|ctcp|tnhh|cong ty|co phan|to chuc|nguoi|lien quan|den|cua)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function actorsMatch(a: string, b: string): boolean {
  const ka = normalizeActorKey(a)
  const kb = normalizeActorKey(b)
  if (!ka || !kb) return false
  if (ka === kb) return true
  if (ka.length >= 5 && kb.length >= 5 && (ka.includes(kb) || kb.includes(ka))) return true
  const tokA = new Set(ka.split(' ').filter((t) => t.length >= 2))
  const tokB = kb.split(' ').filter((t) => t.length >= 2)
  if (tokA.size === 0 || tokB.length === 0) return false
  let overlap = 0
  for (const t of tokB) {
    if (tokA.has(t)) overlap++
  }
  const minTokens = Math.min(tokA.size, tokB.length)
  return overlap >= Math.max(2, Math.ceil(minTokens * 0.6))
}

function buildInsidersPillar(ticker: string, nowMs: number): SmartMoneyPillarInsiders {
  const d90 = 90 * 86400 * 1000
  const d30 = 30 * 86400 * 1000
  const d45 = 45 * 86400 * 1000
  const items: Array<InsiderHighlightItem & { ms: number }> = []
  const executedEvents: Array<{ actor: string; action: 'BUY' | 'SELL'; ms: number; shares: number }> = []
  const seenKeys = new Set<string>()

  // 1. Đọc từ data/shareholder_cache/{SYMBOL}.json (cache RAM theo mtimeMs)
  const cleanTicker = ticker.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
  const cachePath = cleanTicker
    ? path.join(/*turbopackIgnore: true*/ SHAREHOLDER_CACHE_DIR, `${cleanTicker}.json`)
    : ''
  const raw = cachePath ? readLiveJsonFile<any>(cachePath, null, 60_000) : null
  if (raw) {
    try {
      // Schema A: insiderTrades
      if (Array.isArray(raw?.insiderTrades)) {
        for (const it of raw.insiderTrades) {
          const ms = parseFlexibleDateToMs(it.tradeDate)
          if (ms == null || nowMs - ms > d90 || ms > nowMs + 7 * 86400 * 1000) continue
          const actRaw = String(it.action || '').toUpperCase()
          const action: 'BUY' | 'SELL' | null =
            actRaw === 'BUY' ? 'BUY' : actRaw === 'SELL' ? 'SELL' : null
          if (!action) continue
          const traded = Number(it.volumeTraded) || 0
          const registered = Number(it.volumeRegistered) || 0
          const isRegistration = traded <= 0
          const actor = String(it.traderName || 'Người nội bộ').trim()

          // Nếu đăng ký đã quá hạn > 30 ngày nhưng chưa khớp CP nào -> bỏ qua để không thổi phồng netShares
          if (isRegistration && nowMs - ms > d30) continue

          const shares = traded > 0 ? traded : registered
          if (shares <= 0) continue

          if (!isRegistration) {
            executedEvents.push({ actor, action, ms, shares })
          }

          const posParts = [it.traderPosition, it.leaderName ? `liên quan ${it.leaderPosition || ''} ${it.leaderName}`.trim() : '']
            .filter(Boolean)
            .join(' · ')
          const dedupKey = `${msToVnDate(ms)}|${action}|${shares}|${actor.slice(0, 12).toLowerCase()}`
          if (seenKeys.has(dedupKey)) continue
          seenKeys.add(dedupKey)

          items.push({
            ms,
            date: msToVnDate(ms),
            actor,
            position: posParts || 'Người nội bộ / CĐL',
            action,
            isRegistration,
            shares,
          })
        }
      }

      // Schema B: giao_dich_noi_bo
      if (Array.isArray(raw?.giao_dich_noi_bo)) {
        for (const it of raw.giao_dich_noi_bo) {
          const ms = parseFlexibleDateToMs(it.real_end_date || it.published_date || it.plan_begin_date)
          if (ms == null || nowMs - ms > d90 || ms > nowMs + 7 * 86400 * 1000) continue
          const rBuy = Number(it.real_buy) || 0
          const rSell = Number(it.real_sell) || 0
          const pBuy = Number(it.plan_buy) || 0
          const pSell = Number(it.plan_sell) || 0

          let action: 'BUY' | 'SELL' | null = null
          let shares = 0
          let isRegistration = false
          if (rBuy > 0) {
            action = 'BUY'
            shares = rBuy
          } else if (rSell > 0) {
            action = 'SELL'
            shares = rSell
          } else if (pBuy > 0) {
            action = 'BUY'
            shares = pBuy
            isRegistration = true
          } else if (pSell > 0) {
            action = 'SELL'
            shares = pSell
            isRegistration = true
          }
          if (!action || shares <= 0) continue

          const actor = String(it.transaction_name || 'Người nội bộ').trim()
          if (isRegistration && nowMs - ms > d30) continue
          if (!isRegistration) {
            executedEvents.push({ actor, action, ms, shares })
          }

          const dedupKey = `${msToVnDate(ms)}|${action}|${shares}|${actor.slice(0, 12).toLowerCase()}`
          if (seenKeys.has(dedupKey)) continue
          seenKeys.add(dedupKey)

          items.push({
            ms,
            date: msToVnDate(ms),
            actor,
            position: String(it.transaction_position || 'Người nội bộ / CĐL').trim(),
            action,
            isRegistration,
            shares,
          })
        }
      }
    } catch {}
  }

  // 2. Bổ sung công bố mới nhất trong 90 ngày từ corporate_disclosures.db (bắt ngay giao dịch vừa đăng ký!)
  const discDbPath = path.join(process.cwd(), 'data', 'corporate_disclosures.db')
  const discDb = getReadOnlyDb(discDbPath)
  const pendingDiscRegs: Array<InsiderHighlightItem & { ms: number }> = []
  if (discDb) {
    try {
      const cutoffDate = new Date(nowMs - d90).toISOString().slice(0, 10)
      const rows = discDb
        .prepare(
          `SELECT published_at, title
           FROM disclosures
           WHERE symbol = ? AND published_at >= ?
             AND (title LIKE '%đăng ký mua%' OR title LIKE '%đăng ký bán%' OR title LIKE '%đã mua%' OR title LIKE '%đã bán%' OR title LIKE '%không mua%' OR title LIKE '%không bán%')
           ORDER BY published_at DESC
           LIMIT 40`
        )
        .all(ticker, cutoffDate) as Array<{ published_at: string; title: string }>

      for (const r of rows) {
        const title = String(r.title || '')
        if (NON_OPEN_MARKET_DISCLOSURE_RE.test(title)) continue

        const isBuy = /đăng ký mua|đã mua|không mua/i.test(title)
        const isSell = /đăng ký bán|đã bán|không bán/i.test(title)
        if (!isBuy && !isSell) continue
        // Bỏ qua tiêu đề mơ hồ chứa cả mua và bán cùng lúc
        if (isBuy && isSell) continue
        const action: 'BUY' | 'SELL' = isBuy ? 'BUY' : 'SELL'

        const ms = parseFlexibleDateToMs(r.published_at)
        if (ms == null || ms > nowMs + 7 * 86400 * 1000) continue

        const isRegistration = /đăng ký/i.test(title) && !/đã mua|đã bán|kết quả|không mua|không bán/i.test(title)
        const shares = parseSharesFromDisclosureTitle(title)

        // Tách tên người giao dịch gọn từ tiêu đề "SYM: Tên - Chức vụ - đăng ký mua..."
        const cleanTitle = title.replace(new RegExp(`^${ticker}\\s*:\\s*`, 'i'), '').trim()
        const actorMatch = cleanTitle
          .split(/đăng ký mua|đăng ký bán|đã mua|đã bán|không mua|không bán|báo cáo kết quả/i)[0]
          ?.trim()
        const actor = actorMatch && actorMatch.length <= 70 ? actorMatch.replace(/[-–—\s]+$/, '') : 'Nội bộ / CĐL'

        if (!isRegistration) {
          // Ghi nhận mọi kết quả thực hiện (kể cả 0 CP / mua bán bất thành) để tự động hủy bản đăng ký trước đó
          executedEvents.push({ actor, action, ms, shares })
          if (shares <= 0) continue

          const sameExists = items.some(
            (ex) =>
              !ex.isRegistration &&
              ex.action === action &&
              (ex.shares === shares || actorsMatch(ex.actor, actor)) &&
              Math.abs(ex.ms - ms) <= 7 * 86400 * 1000
          )
          if (sameExists) continue

          items.push({
            ms,
            date: msToVnDate(ms),
            actor,
            position: 'Công bố Sở GDCK',
            action,
            isRegistration: false,
            shares,
          })
        } else {
          if (shares <= 0) continue
          if (nowMs - ms > d30) continue
          pendingDiscRegs.push({
            ms,
            date: msToVnDate(ms),
            actor,
            position: 'Công bố Sở GDCK',
            action,
            isRegistration: true,
            shares,
          })
        }
      }
    } catch {}
  }

  // Hợp nhất đăng ký từ disclosures nếu chưa có bản trùng trong shareholder_cache
  for (const reg of pendingDiscRegs) {
    const dup = items.some(
      (ex) =>
        ex.action === reg.action &&
        (ex.shares === reg.shares || actorsMatch(ex.actor, reg.actor)) &&
        Math.abs(ex.ms - reg.ms) <= 7 * 86400 * 1000
    )
    if (!dup) items.push(reg)
  }

  // Khử trùng lặp đăng ký đã có kết quả thực hiện sau đó trong vòng 45 ngày (kể cả khớp 1 phần hoặc 0 CP)
  const dedupedItems = items.filter((it) => {
    if (!it.isRegistration) return true
    const superseded = executedEvents.some(
      (ev) =>
        ev.action === it.action &&
        ev.ms >= it.ms - 7 * 86400 * 1000 &&
        ev.ms <= it.ms + d45 &&
        actorsMatch(ev.actor, it.actor)
    )
    return !superseded
  })

  items.length = 0
  items.push(...dedupedItems)

  if (items.length === 0) {
    return {
      tone: 'none',
      shortPill: 'Nội bộ: Không có GD 90N',
      headline: 'Không ghi nhận giao dịch mua/bán nội bộ đáng chú ý trong 90 ngày qua.',
      detail: 'Chưa có thông báo đăng ký hoặc kết quả giao dịch cổ đông nội bộ gần đây.',
      buyCount: 0,
      sellCount: 0,
      buyShares: 0,
      sellShares: 0,
      netShares: 0,
      recentItems: [],
    }
  }

  items.sort((a, b) => b.ms - a.ms)

  let buyCount = 0
  let sellCount = 0
  let buyShares = 0
  let sellShares = 0
  for (const it of items) {
    if (it.action === 'BUY') {
      buyCount++
      buyShares += it.shares
    } else {
      sellCount++
      sellShares += it.shares
    }
  }
  const netShares = buyShares - sellShares

  let tone: SmartMoneyTone = 'neutral'
  if (buyShares >= 10_000 && buyShares > sellShares * 1.5) {
    tone = 'bullish'
  } else if (sellShares >= 10_000 && sellShares > buyShares * 1.5) {
    tone = 'bearish'
  }

  const shortPill =
    tone === 'bullish'
      ? `Nội bộ Mua ròng +${fmtShares(netShares)}`
      : tone === 'bearish'
      ? `Nội bộ Bán ròng ${fmtShares(netShares)}`
      : `Nội bộ: ${buyCount} Mua / ${sellCount} Bán`

  const headline =
    tone === 'bullish'
      ? `Nội bộ & CĐL mua ròng +${fmtShares(netShares)} trong 90 ngày (${buyCount} lượt mua / ${sellCount} lượt bán)`
      : tone === 'bearish'
      ? `Nội bộ & CĐL bán ròng ${fmtShares(netShares)} trong 90 ngày (${sellCount} lượt bán / ${buyCount} lượt mua)`
      : `Ghi nhận ${buyCount} lượt mua (${fmtShares(buyShares)}) và ${sellCount} lượt bán (${fmtShares(sellShares)}) trong 90 ngày`

  // Ưu tiên hiển thị giao dịch nổi bật nhất (khối lượng lớn nhất theo chiều dòng tiền ròng)
  const dominantAction: 'BUY' | 'SELL' = netShares >= 0 ? 'BUY' : 'SELL'
  const dominantItems = items.filter((i) => i.action === dominantAction)
  const topEv =
    dominantItems.length > 0
      ? [...dominantItems].sort((a, b) => b.shares - a.shares)[0]
      : items[0]
  const detail = topEv
    ? `Nổi bật (${topEv.date}): ${topEv.actor} ${topEv.isRegistration ? 'đăng ký ' : ''}${topEv.action === 'BUY' ? 'mua' : 'bán'} ${fmtShares(topEv.shares)}.`
    : ''

  return {
    tone,
    shortPill,
    headline,
    detail,
    buyCount,
    sellCount,
    buyShares,
    sellShares,
    netShares,
    recentItems: items.slice(0, 5).map(({ ms: _ms, ...rest }) => rest),
  }
}

// ════════════════════════════════════════════════════════════════
// HÀM CHÍNH: RADAR DÒNG TIỀN THÔNG MINH 90 NGÀY
// ════════════════════════════════════════════════════════════════

export function getSmartMoneyRadar(
  ticker: string,
  companyName: string,
  currentPriceVnd: number | null = null
): SmartMoneyRadarResult | null {
  const sym = ticker.toUpperCase().trim()
  if (!sym) return null

  const nowMs = Date.now()
  const broker = buildBrokerRevisionPillar(sym, currentPriceVnd, nowMs)
  const funds = buildFundsPillar(sym)
  const insiders = buildInsidersPillar(sym, nowMs)

  const pillars = [broker, funds, insiders]
  const activePillarsCount = pillars.filter((p) => p.tone !== 'none').length
  if (activePillarsCount === 0) return null

  const bullishCount = pillars.filter((p) => p.tone === 'bullish').length
  const bearishCount = pillars.filter((p) => p.tone === 'bearish').length

  let overallTone: SmartMoneyTone = 'neutral'
  let overallLabel = 'Trung tính / Theo dõi'

  if (bullishCount >= 2 && bearishCount === 0) {
    overallTone = 'bullish'
    overallLabel = `Đồng thuận Tích cực (${bullishCount}/3 trụ)`
  } else if (bullishCount >= 2 && bearishCount === 1) {
    overallTone = 'bullish'
    overallLabel = 'Thiên hướng Tích cực (2/3 trụ)'
  } else if (bullishCount === 1 && bearishCount === 0) {
    overallTone = 'bullish'
    overallLabel = 'Thiên hướng Tích cực'
  } else if (bearishCount >= 2 && bullishCount === 0) {
    overallTone = 'bearish'
    overallLabel = `Áp lực Thận trọng (${bearishCount}/3 trụ)`
  } else if (bearishCount >= 2 && bullishCount === 1) {
    overallTone = 'bearish'
    overallLabel = 'Thiên hướng Thận trọng (2/3 trụ)'
  } else if (bearishCount >= 1 && bullishCount === 0) {
    overallTone = 'bearish'
    overallLabel = 'Tín hiệu Thận trọng'
  } else if (bullishCount >= 1 && bearishCount >= 1) {
    overallTone = 'neutral'
    overallLabel = 'Phân hóa (Trái chiều)'
  }

  return {
    ticker: sym,
    companyName,
    currentPriceVnd,
    overallTone,
    overallLabel,
    activePillarsCount,
    broker,
    funds,
    insiders,
  }
}
