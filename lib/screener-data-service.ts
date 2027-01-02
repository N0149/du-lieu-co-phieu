import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { getStockNowcast } from './nowcast-service'
import { getAllNghienCuuAiReports } from './nghien-cuu-ai-service'

function openReadOnlySqlite(dbPath: string): DatabaseSync {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    db.exec('PRAGMA busy_timeout = 5000;')
  } catch {}
  return db
}

export interface ScreenerStockItem {
  ticker: string
  name: string
  exchange: 'HOSE' | 'HNX' | 'UPCOM' | 'OTHER'
  sector: string
  industry?: string
  icbL1: string
  icbL2: string
  price: number | null // Giá thị trường (k VND)
  marketCap: number | null // Vốn hóa (Tỷ VND)
  pe: number | null // P/E
  peAdjusted: number | null // P/E thực tế khi loại bỏ Quỹ KTPL (sau KTPL)
  pb: number | null // P/B

  roe: number | null // ROE %
  roa: number | null // ROA %
  eps: number | null // EPS (VND)
  bvps: number | null // BVPS (VND)
  div: number | null // Cổ tức tiền mặt gần nhất (VND/cp)
  dy: number | null // Tỷ suất cổ tức % (Dividend yield)
  stockDivRate?: number | null // Tỷ lệ cổ tức bằng cổ phiếu 1 năm gần nhất (%)
  dy3yAvg?: number | null // Tỷ suất cổ tức tiền mặt trung bình 3 năm (%)
  change1w: number | null // Biến động giá 1 tuần %
  change1m: number | null // Biến động giá 1 tháng %
  change3m: number | null // Biến động giá 3 tháng %
  change6m: number | null // Biến động giá 6 tháng %
  change1y: number | null // Biến động giá 1 năm %
  change3y: number | null // Biến động giá 3 năm %
  changeYtd: number | null // Biến động giá từ đầu năm YTD %
  rsi14: number | null // RSI 14 phiên
  volume20d: number | null // Khối lượng giao dịch TB 20 phiên (cp)
  debtToEquity: number | null // Nợ phải trả / VCSH
  financialDebtToEquity?: number | null // Nợ tài chính (chịu lãi) / VCSH (lần)
  shortTermDebtToCash?: number | null // Nợ tài chính ngắn hạn / (Tiền & ĐTTC ngắn hạn) (lần)
  interestCoverageQ?: number | null // Hệ số chi trả lãi vay EBIT / Lãi vay (lần)

  // Khoản mục Cân đối kế toán (Tỷ VND)
  totalDebtQ?: number | null // Tổng nợ vay tài chính chịu lãi (Tỷ VND)
  shortTermDebtQ?: number | null // Vay và nợ thuê TC ngắn hạn (Tỷ VND)
  longTermDebtQ?: number | null // Vay và nợ thuê TC dài hạn (Tỷ VND)
  cashQ?: number | null // Tiền và tương đương tiền (Tỷ VND)
  shortTermInvestQ?: number | null // Đầu tư tài chính ngắn hạn / Tiền gửi (Tỷ VND)
  totalCashQ?: number | null // Tổng tiền mặt & tiền gửi ngắn hạn (Tỷ VND)
  receivablesQ?: number | null // Các khoản phải thu ngắn hạn (Tỷ VND)
  inventoryQ?: number | null // Hàng tồn kho (Tỷ VND)
  wipQ?: number | null // Chi phí xây dựng cơ bản dở dang (Tỷ VND)

  // Khoản mục Kết quả kinh doanh (Tỷ VND)
  interestExpenseQ?: number | null // Chi phí lãi vay (Tỷ VND)
  finExpenseQ?: number | null // Chi phí tài chính (Tỷ VND)

  netMargin: number | null // Biên LN ròng %
  grossMargin: number | null // Biên LN gộp %
  revGrowthYoY: number | null // Tăng trưởng Doanh thu YoY %
  profitGrowthYoY: number | null // Tăng trưởng LNST YoY %
  capexGrowth: number | null // Tỷ lệ TSCĐ dở dang / Tổng TS (%)
  cashRatio: number | null // Tỷ lệ Tiền mặt & Tiền gửi / Tổng TS (%)
  ktplRate: number | null // Tỷ lệ trích Quỹ Khen thưởng Phúc lợi / LNST (%) năm gần nhất
  ktplVnd: number | null // Giá trị Quỹ Khen thưởng Phúc lợi (VND) năm gần nhất
  score360: number | null // Điểm đánh giá AI 360° (thang 10)
  score360Rating: string | null // 'XUẤT SẮC' | 'TỐT' | 'KHÁ' | 'CẦN LƯU Ý'
  reportCount: number // Số lượng báo cáo phân tích
  targetPrice: number | null // Giá mục tiêu trung bình (k VND)
  upside: number | null // Tiềm năng tăng giá %
  foreignRate: number | null // % Sở hữu nước ngoài
  stateRate: number | null // % Sở hữu nhà nước
  isVN30: boolean
  isPort: boolean

  // Báo cáo tài chính (Tỷ VND)
  revQ?: number | null
  revTtm?: number | null
  revY?: number | null
  cfoInvQ?: number | null
  cfoInvTtm?: number | null
  cfoInvY?: number | null
  cfoOpQ?: number | null
  cfoOpTtm?: number | null
  cfoOpY?: number | null
  cfoFinQ?: number | null
  cfoFinTtm?: number | null
  cfoFinY?: number | null
  npQ?: number | null
  npTtm?: number | null
  npY?: number | null
  npmQ?: number | null
  npmTtm?: number | null
  npmY?: number | null
  ebtQ?: number | null
  ebtTtm?: number | null
  ebtY?: number | null
  liabQ?: number | null
  liabTtm?: number | null
  liabY?: number | null
  assetsQ?: number | null
  assetsY?: number | null
  equityQ?: number | null
  equityTtm?: number | null
  equityY?: number | null

  // Kế hoạch kinh doanh (%)
  planProfitGrowthY?: number | null
  planProfitVsPrevActualY?: number | null
  revPlanAchievementY?: number | null
  patPlanAchievementY?: number | null

  // Định giá mở rộng (EV, SPS, EV/EBIT, EV/EBITDA)
  spsQ?: number | null
  spsTtm?: number | null
  spsY?: number | null
  evD?: number | null
  evQ?: number | null
  evTtm?: number | null
  evY?: number | null
  evEbitD?: number | null
  evEbitTtm?: number | null
  evEbitY?: number | null
  evEbitdaD?: number | null
  evEbitdaTtm?: number | null
  evEbitdaY?: number | null

  // BCTC Sản xuất & Thương mại (Phi tài chính)
  cogsQ?: number | null
  cogsTtm?: number | null
  cogsY?: number | null
  grossProfitQ?: number | null
  grossProfitTtm?: number | null
  grossProfitY?: number | null
  sellingExpQ?: number | null
  adminExpQ?: number | null
  inventoryY?: number | null
  receivablesY?: number | null
  wipY?: number | null

  // BCTC Ngân hàng
  niiQ?: number | null
  niiTtm?: number | null
  niiY?: number | null
  feeIncomeQ?: number | null
  feeIncomeTtm?: number | null
  feeIncomeY?: number | null
  toiQ?: number | null
  toiTtm?: number | null
  toiY?: number | null
  provExpQ?: number | null
  provExpTtm?: number | null
  provExpY?: number | null
  preProvProfitQ?: number | null
  preProvProfitTtm?: number | null
  customerLoansQ?: number | null
  customerLoansY?: number | null
  customerDepositsQ?: number | null
  customerDepositsY?: number | null
  loanLossReserveQ?: number | null
  loanLossReserveY?: number | null

  // BCTC Chứng khoán
  brokerageRevQ?: number | null
  brokerageRevTtm?: number | null
  brokerageRevY?: number | null
  marginRevQ?: number | null
  marginRevTtm?: number | null
  marginRevY?: number | null
  fvtplRevQ?: number | null
  fvtplRevTtm?: number | null
  operExpQ?: number | null
  operExpTtm?: number | null
  marginLoansQ?: number | null
  marginLoansY?: number | null
  fvtplAssetsQ?: number | null
  fvtplAssetsY?: number | null
  investorDepositsQ?: number | null

  // BCTC Bảo hiểm
  netPremiumQ?: number | null
  netPremiumTtm?: number | null
  netPremiumY?: number | null
  claimsPaidQ?: number | null
  claimsPaidTtm?: number | null
  claimsPaidY?: number | null
  insProfitQ?: number | null
  insProfitTtm?: number | null
  finRevQ?: number | null
  finRevTtm?: number | null
  insInvestmentsQ?: number | null
  insInvestmentsY?: number | null

  // Tín hiệu liên tab (Smart Money · Red Flag · Nghiên cứu AI · Nowcast)
  fundCount?: number | null // Số quỹ mở đang nắm giữ (/quy-mo)
  fundAvgWeight?: number | null // Tỷ trọng trung bình trong các quỹ mở (%)
  brokerRaised90d?: number | null // Số CTCK nâng giá mục tiêu trong 90 ngày (/bao-cao)
  brokerLowered90d?: number | null // Số CTCK hạ giá mục tiêu trong 90 ngày
  brokerNetRev90d?: number | null // Ròng CTCK nâng trừ hạ giá mục tiêu 90 ngày
  foreignNet1dBn?: number | null // Khối ngoại mua/bán ròng phiên gần nhất (tỷ VND)
  redFlagCount?: number | null // Số cờ rủi ro BCTC nhanh (0 = An toàn, 1..5 = Có rủi ro)
  hasAiReport?: number | null // 1 nếu có báo cáo Nghiên cứu chuyên sâu AI (/nghien-cuu-ai)
  aiScore?: number | null // Điểm động 3-Engine hôm nay (VIP only, thang 100)
  aiUpside?: number | null // Upside SOTP/FV5 theo thị giá hôm nay (VIP only, %)
  nowcastScore?: number | null // Tín hiệu Nowcast thực địa (+1 Tích cực, 0 Trung tính, -1 Thận trọng)
}

const VN30_TICKERS = new Set([
  'ACB', 'BCM', 'BID', 'BVH', 'CTG', 'FPT', 'GAS', 'GVR', 'HDB', 'HPG',
  'MBB', 'MSN', 'MWG', 'PLX', 'POW', 'SAB', 'SHB', 'SSB', 'SSI', 'STB',
  'TCB', 'TPB', 'VCB', 'VHM', 'VIB', 'VIC', 'VJC', 'VNM', 'VPB', 'VRE',
])

function findRowValue(rows: any[], targetKeywords: string[]): number | null {
  if (!Array.isArray(rows)) return null
  // Ưu tiên khớp chính xác theo thứ tự ưu tiên của mảng keyword
  for (const kw of targetKeywords) {
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string') {
        const rowName = r[0].toLowerCase().trim()
        if (rowName === kw) {
          for (let i = r.length - 1; i >= 3; i--) {
            if (typeof r[i] === 'number' && !isNaN(r[i])) return r[i]
          }
        }
      }
    }
  }
  // Nếu không có khớp chính xác, tìm khớp theo contains theo thứ tự keyword
  for (const kw of targetKeywords) {
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string') {
        const rowName = r[0].toLowerCase().trim()
        if (rowName.includes(kw)) {
          for (let i = r.length - 1; i >= 3; i--) {
            if (typeof r[i] === 'number' && !isNaN(r[i])) return r[i]
          }
        }
      }
    }
  }
  return null
}

function findFsRow(rows: any[], primaryKw: string[]): any[] | null {
  if (!Array.isArray(rows)) return null
  // Ưu tiên khớp chính xác theo thứ tự keyword
  for (const kw of primaryKw) {
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string') {
        const name = r[0].toLowerCase().trim()
        if (name === kw) return r
      }
    }
  }
  // Khớp chứa (contains) theo thứ tự keyword
  for (const kw of primaryKw) {
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string') {
        const name = r[0].toLowerCase().trim()
        if (name.includes('quỹ khác') || name.includes('chênh lệch')) continue
        if (name.includes(kw)) return r
      }
    }
  }
  return null
}

function getLatestValInTy(r: any[] | null): number | null {
  if (!r) return null
  for (let i = r.length - 1; i >= 3; i--) {
    if (typeof r[i] === 'number' && !isNaN(r[i])) {
      return Math.round(r[i] / 1e8) / 10
    }
  }
  return null
}

function getTtmValInTy(r: any[] | null): number | null {
  if (!r) return null
  const nums: number[] = []
  for (let i = r.length - 1; i >= 3; i--) {
    if (typeof r[i] === 'number' && !isNaN(r[i])) {
      nums.unshift(r[i])
      if (nums.length === 4) break
    }
  }
  // Yêu cầu đủ 4 quý thực tế để tránh báo cáo 1-3 quý của mã mới lên sàn thành TTM
  if (nums.length < 4) return null
  return Math.round(nums.reduce((a, b) => a + b, 0) / 1e8) / 10
}

function getNumericSeries(r: any[] | null): number[] {
  if (!r) return []
  const nums: number[] = []
  for (let i = 3; i < r.length; i++) {
    if (typeof r[i] === 'number' && !isNaN(r[i])) {
      nums.push(r[i])
    }
  }
  return nums
}

/**
 * Tính tăng trưởng YoY (%) thực tế từ BCTC:
 * - Ưu tiên so sánh TTM 4 quý gần nhất với TTM 4 quý liền trước (khi có >= 8 quý).
 * - Fallback sang so sánh năm gần nhất với năm trước đó (khi có >= 2 năm).
 * - Yêu cầu giá trị gốc |prev| >= 1e8 VND (0,1 tỷ VND) để tránh chia cho số gần 0 gây bùng nổ outlier.
 */
function calcRealYoYGrowth(qRow: any[] | null, aRow: any[] | null): number | null {
  const qNums = getNumericSeries(qRow)
  if (qNums.length >= 8) {
    const currTtm = qNums.slice(-4).reduce((acc, v) => acc + v, 0)
    const prevTtm = qNums.slice(-8, -4).reduce((acc, v) => acc + v, 0)
    if (Math.abs(prevTtm) >= 1e8) {
      const pct = ((currTtm - prevTtm) / Math.abs(prevTtm)) * 100
      if (Number.isFinite(pct) && pct >= -500 && pct <= 2000) {
        return Math.round(pct * 10) / 10
      }
    }
  }

  const aNums = getNumericSeries(aRow)
  if (aNums.length >= 2) {
    const curr = aNums[aNums.length - 1]
    const prev = aNums[aNums.length - 2]
    if (Math.abs(prev) >= 1e8) {
      const pct = ((curr - prev) / Math.abs(prev)) * 100
      if (Number.isFinite(pct) && pct >= -500 && pct <= 2000) {
        return Math.round(pct * 10) / 10
      }
    }
  }

  return null
}

/**
 * Tính RSI 14 phiên theo chuẩn Wilder từ chuỗi giá đóng cửa lịch sử.
 */
function calcWilderRsi14(closes: number[]): number | null {
  if (closes.length < 15) return null
  const period = 14
  const slice = closes.slice(-Math.min(closes.length, 120))
  if (slice.length < period + 1) return null

  let gainSum = 0
  let lossSum = 0
  for (let i = 1; i <= period; i++) {
    const diff = slice[i] - slice[i - 1]
    if (diff > 0) gainSum += diff
    else lossSum += -diff
  }

  let avgGain = gainSum / period
  let avgLoss = lossSum / period

  for (let i = period + 1; i < slice.length; i++) {
    const diff = slice[i] - slice[i - 1]
    const gain = diff > 0 ? diff : 0
    const loss = diff < 0 ? -diff : 0
    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
  }

  if (avgGain === 0 && avgLoss === 0) return 50
  if (avgLoss === 0) return 100
  const rs = avgGain / avgLoss
  const rsi = 100 - 100 / (1 + rs)
  return Math.round(rsi * 10) / 10
}

/**
 * Làm gọn payload JSON truyền từ server xuống client bằng cách lược bỏ các thuộc tính null,
 * đồng thời che các trường đặc quyền VIP nếu người dùng không phải VIP.
 */
export function prepareClientScreenerStocks(
  stocks: ScreenerStockItem[],
  isVip: boolean,
): ScreenerStockItem[] {
  return stocks.map((item) => {
    const compact: Record<string, any> = {}
    for (const [k, v] of Object.entries(item)) {
      if (v === null || v === undefined) continue
      if (
        !isVip &&
        (k === 'peAdjusted' ||
          k === 'ktplRate' ||
          k === 'ktplVnd' ||
          k === 'score360' ||
          k === 'score360Rating' ||
          k === 'aiScore' ||
          k === 'aiUpside')
      ) {
        continue
      }
      compact[k] = v
    }
    return compact as ScreenerStockItem
  })
}

let cachedScreenerStocks: ScreenerStockItem[] | null = null
let cachedSourceSignature = ''
let lastStatCheckTime = 0
const STAT_CHECK_INTERVAL_MS = 30 * 1000 // Kiểm tra mtime tối đa mỗi 30 giây (0ms RAM giữa các lần)

function computeScreenerSourceSignature(baseDir: string): string {
  const trackedPaths = [
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'longlive_manifest.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'stock_exchanges.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'stock_price_changes.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'financial_statements.db'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'dividend_history.db'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'stock_evaluations.db'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'company_reports.db'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'reports-snapshot.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'agm_ktpl_snapshot.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'company_profiles.db'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'business_plans.db'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'screener_stocks_snapshot.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'funds_snapshot.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'nghien_cuu_ai_snapshot.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'foreign_flow_snapshot.json'),
    path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'price_history'),
  ]
  return trackedPaths
    .map((p) => {
      try {
        const st = fs.statSync(p)
        return `${Math.trunc(st.mtimeMs)}:${st.size}`
      } catch {
        return '0'
      }
    })
    .join('|')
}

function isFinancialSectorStock(s: ScreenerStockItem): boolean {
  const sec = (s.sector || '').toLowerCase()
  const l1 = (s.icbL1 || '').toLowerCase()
  const l2 = (s.icbL2 || '').toLowerCase()
  return (
    l1.includes('ngân hàng') ||
    l1.includes('tài chính') ||
    l2.includes('ngân hàng') ||
    l2.includes('bảo hiểm') ||
    l2.includes('dịch vụ tài chính') ||
    sec.includes('ngân hàng') ||
    sec.includes('chứng khoán') ||
    sec.includes('bảo hiểm')
  )
}

/**
 * Bổ sung đồng bộ các chỉ số liên tab cho toàn bộ 1.560+ mã bộ lọc trong ~8-15ms (và cache trong RAM):
 * - Quỹ mở nắm giữ (/quy-mo): fundCount, fundAvgWeight
 * - CTCK nâng/hạ giá mục tiêu 90 ngày (/bao-cao): brokerRaised90d, brokerLowered90d, brokerNetRev90d
 * - Khối ngoại mua/bán ròng 1D (/thi-truong): foreignNet1dBn
 * - Cờ rủi ro BCTC nhanh (0..5 cờ): redFlagCount
 * - Nghiên cứu AI 3-Engine (/nghien-cuu-ai): hasAiReport, aiScore (VIP), aiUpside (VIP)
 * - Tín hiệu Nowcast thực địa (+1/0/-1): nowcastScore
 */
function attachCrossTabSignalsToScreener(
  items: ScreenerStockItem[],
  baseDir: string,
): ScreenerStockItem[] {
  // 1. Quỹ mở (funds_snapshot.json)
  const fundMap = new Map<string, { count: number; avgWeight: number }>()
  try {
    const fundsPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'funds_snapshot.json')
    if (fs.existsSync(fundsPath)) {
      const raw = JSON.parse(fs.readFileSync(fundsPath, 'utf-8'))
      const acc = new Map<string, number[]>()
      for (const f of raw?.funds || []) {
        const seenInFund = new Set<string>()
        const holdingsList = Array.isArray(f?.holdings)
          ? f.holdings
          : Array.isArray(f?.topHoldings)
          ? f.topHoldings
          : []
        for (const h of holdingsList) {
          if (h?.assetType === 'bond') continue
          const sym = String(h?.symbol || '').toUpperCase().trim()
          const w = Number(h?.weight)
          if (!sym || !/^[A-Z0-9]{2,6}$/.test(sym) || seenInFund.has(sym)) continue
          seenInFund.add(sym)
          const arr = acc.get(sym) || []
          if (Number.isFinite(w) && w > 0) arr.push(w)
          else arr.push(0)
          acc.set(sym, arr)
        }
      }
      for (const [sym, weights] of acc.entries()) {
        const posW = weights.filter((w) => w > 0)
        const avg = posW.length > 0 ? posW.reduce((a, b) => a + b, 0) / posW.length : 0
        fundMap.set(sym, {
          count: weights.length,
          avgWeight: Math.round(avg * 10) / 10,
        })
      }
    }
  } catch {}

  // 2. CTCK nâng/hạ giá mục tiêu trong 90 ngày gần nhất (company_reports.db)
  const brokerRevMap = new Map<string, { raised: number; lowered: number }>()
  try {
    const ctckDbPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'company_reports.db')
    if (fs.existsSync(ctckDbPath)) {
      let db: DatabaseSync | null = null
      try {
        db = openReadOnlySqlite(ctckDbPath)
        const nowMs = Date.now()
        const cutoff90Iso = new Date(nowMs - 90 * 86400 * 1000).toISOString().slice(0, 10)
        const cutoff365Iso = new Date(nowMs - 365 * 86400 * 1000).toISOString().slice(0, 10)
        const rows = db
          .prepare(
            `SELECT symbol, source, date, target_price FROM company_reports
             WHERE target_price IS NOT NULL AND target_price > 0 AND date >= ?
             ORDER BY symbol ASC, date DESC, id DESC`,
          )
          .all(cutoff365Iso) as Array<{
          symbol: string
          source: string
          date: string
          target_price: number
        }>

        const bySymSource = new Map<string, Array<{ date: string; tp: number }>>()
        for (const r of rows) {
          const sym = String(r.symbol || '').toUpperCase().trim()
          const src = String(r.source || '').toUpperCase().trim()
          const tp = Number(r.target_price)
          if (!sym || !src || !Number.isFinite(tp) || tp <= 0) continue
          const key = `${sym}|${src}`
          const list = bySymSource.get(key)
          if (list) {
            if (list.length < 2) list.push({ date: r.date, tp })
          } else {
            bySymSource.set(key, [{ date: r.date, tp }])
          }
        }

        for (const [key, list] of bySymSource.entries()) {
          if (list.length < 2) continue
          const latest = list[0]
          const prev = list[1]
          if (latest.date < cutoff90Iso) continue
          const deltaPct = ((latest.tp - prev.tp) / prev.tp) * 100
          const sym = key.split('|')[0]
          const cur = brokerRevMap.get(sym) || { raised: 0, lowered: 0 }
          if (deltaPct >= 2.0) cur.raised++
          else if (deltaPct <= -2.0) cur.lowered++
          brokerRevMap.set(sym, cur)
        }
      } finally {
        try {
          db?.close()
        } catch {}
      }
    }
  } catch {}

  // 3. Khối ngoại mua/bán ròng 1D (foreign_flow_snapshot.json)
  const foreignMap = new Map<string, number>()
  try {
    const ffPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'foreign_flow_snapshot.json')
    if (fs.existsSync(ffPath)) {
      const raw = JSON.parse(fs.readFileSync(ffPath, 'utf-8'))
      for (const list of [raw?.topBuy || [], raw?.topSell || []]) {
        for (const row of list) {
          const sym = String(row?.symbol || '').toUpperCase().trim()
          const net = Number(row?.netValBn)
          if (sym && Number.isFinite(net)) {
            foreignMap.set(sym, Math.round(net * 10) / 10)
          }
        }
      }
    }
  } catch {}

  // 4. Nghiên cứu chuyên sâu AI (0ms RAM cache)
  const aiMap = new Map<string, { score: number | null; upside: number | null }>()
  try {
    const reports = getAllNghienCuuAiReports()
    for (const r of reports) {
      const sym = String(r.ticker || '').toUpperCase().trim()
      if (!sym || sym === 'MACRO') continue
      const score = r.currentScore ?? r.score ?? null
      const upside = r.upside ?? null
      const existing = aiMap.get(sym)
      if (!existing || (r.isPrimaryForTicker && score != null)) {
        aiMap.set(sym, {
          score: score != null && Number.isFinite(score) ? Math.round(score * 10) / 10 : null,
          upside: upside != null && Number.isFinite(upside) ? Math.round(upside * 10) / 10 : null,
        })
      }
    }
  } catch {}

  return items.map((s) => {
    const sym = s.ticker.toUpperCase()
    const fund = fundMap.get(sym)
    const rev = brokerRevMap.get(sym)
    const foreignNet1dBn = foreignMap.has(sym) ? foreignMap.get(sym)! : null
    const ai = aiMap.get(sym)

    // Tính nhanh số cờ rủi ro BCTC (0..5) từ dữ liệu đã có sẵn trên item
    const isFin = isFinancialSectorStock(s)
    let flags = 0
    if (!isFin) {
      if (
        s.npTtm != null &&
        s.npTtm > 0 &&
        s.cfoOpTtm != null &&
        (s.cfoOpTtm < 0 || s.cfoOpTtm / s.npTtm < 0.3)
      ) {
        flags++
      }
      if (
        (s.financialDebtToEquity != null && s.financialDebtToEquity > 2.0) ||
        (s.shortTermDebtToCash != null &&
          s.shortTermDebtToCash > 3.0 &&
          s.interestCoverageQ != null &&
          s.interestCoverageQ < 1.5)
      ) {
        flags++
      }
      if (
        s.receivablesQ != null &&
        s.assetsQ != null &&
        s.assetsQ > 0 &&
        s.receivablesQ / s.assetsQ > 0.35
      ) {
        flags++
      }
    }
    if (s.ktplRate != null && s.ktplRate >= 10) {
      flags++
    }
    if ((s.roe != null && s.roe < 0) || (s.npTtm != null && s.npTtm < 0)) {
      flags++
    }

    let nowcastScore: number | null = null
    try {
      const nc = getStockNowcast(sym)
      if (nc) {
        nowcastScore = nc.verdict === 'positive' ? 1 : nc.verdict === 'caution' ? -1 : 0
      }
    } catch {}

    const brokerRaised90d = rev ? rev.raised : 0
    const brokerLowered90d = rev ? rev.lowered : 0
    const brokerNetRev90d = rev ? rev.raised - rev.lowered : null

    return {
      ...s,
      fundCount: fund ? fund.count : 0,
      fundAvgWeight: fund ? fund.avgWeight : null,
      brokerRaised90d,
      brokerLowered90d,
      brokerNetRev90d,
      foreignNet1dBn,
      redFlagCount: flags,
      hasAiReport: ai ? 1 : 0,
      aiScore: ai?.score ?? null,
      aiUpside: ai?.upside ?? null,
      nowcastScore,
    }
  })
}

export function getEnrichedScreenerStocks(options?: {
  forceRebuildFromDb?: boolean
}): ScreenerStockItem[] {
  const forceRebuildFromDb = Boolean(options?.forceRebuildFromDb)
  const now = Date.now()
  const baseDir = process.cwd()

  if (!forceRebuildFromDb && cachedScreenerStocks) {
    if (now - lastStatCheckTime < STAT_CHECK_INTERVAL_MS) {
      return cachedScreenerStocks
    }
    lastStatCheckTime = now
    const sig = computeScreenerSourceSignature(baseDir)
    if (sig === cachedSourceSignature) {
      return cachedScreenerStocks
    }
  }

  const nextSignature = computeScreenerSourceSignature(baseDir)

  // Fast-path siêu tốc (~25ms thay vì 2–15s đọc 6 SQLite + 1.500 file price_history):
  // Luôn ưu tiên screener_stocks_snapshot.json đã biên dịch sẵn (được local-sync cập nhật hàng ngày),
  // chỉ build lại từ SQLite khi chạy script sync-screener-snapshot (forceRebuildFromDb=true),
  // khi thiếu snapshot, hoặc khi financial_statements.db mới hơn snapshot > 1 giờ.
  // Giá, vốn hóa, P/E, P/B, ROE, P/E sau KTPL, Upside và % biến động giá luôn được đè tươi từ manifest + price_changes.
  const fsDbCheckPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'financial_statements.db')
  const snapshotPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'screener_stocks_snapshot.json')
  if (!forceRebuildFromDb && fs.existsSync(snapshotPath)) {
    try {
      const snapStat = fs.statSync(snapshotPath)
      let fsDbMtime = 0
      try {
        fsDbMtime = fs.statSync(fsDbCheckPath).mtimeMs
      } catch {}
      const snapshotIsFreshEnough = fsDbMtime === 0 || snapStat.mtimeMs + 3_600_000 >= fsDbMtime

      if (snapshotIsFreshEnough) {
        const snapItems = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8')) as ScreenerStockItem[]
        if (Array.isArray(snapItems) && snapItems.length > 0) {
          const manifestFallbackPath = path.join(
            /*turbopackIgnore: true*/ baseDir,
            'data',
            'longlive_manifest.json',
          )
          const manifestByTicker = new Map<string, any>()
          if (fs.existsSync(manifestFallbackPath)) {
            try {
              const m = JSON.parse(fs.readFileSync(manifestFallbackPath, 'utf-8'))
              for (const it of m.items || []) {
                if (it?.t) manifestByTicker.set(String(it.t).toUpperCase(), it)
              }
            } catch {}
          }

          let priceChangesOverlay: Record<string, any> = {}
          const pcOverlayPath = path.join(
            /*turbopackIgnore: true*/ baseDir,
            'data',
            'stock_price_changes.json',
          )
          if (fs.existsSync(pcOverlayPath)) {
            try {
              priceChangesOverlay = JSON.parse(fs.readFileSync(pcOverlayPath, 'utf-8')) || {}
            } catch {}
          }

          const merged: ScreenerStockItem[] = []
          for (const item of snapItems) {
            const sym = item.ticker.toUpperCase()
            const m = manifestByTicker.get(sym)
            // Loại bỏ mã đã hủy niêm yết / đình chỉ giao dịch nếu manifest đánh dấu
            if (m?.st && m.st !== 'active') continue

            const pc = priceChangesOverlay[sym]
            const px = m?.px != null && Number.isFinite(Number(m.px)) ? Number(m.px) : item.price
            const cap =
              m?.cap != null && Number.isFinite(Number(m.cap)) ? Number(m.cap) : item.marketCap

            // Đồng bộ chuẩn outlier với full-build (PE <= 500, PB <= 100, |ROE| <= 200) và fallback BCTC cho Bảo hiểm
            const earningsTtm = item.npmTtm ?? item.npTtm ?? null
            let pe: number | null = item.pe ?? null
            if (m) {
              const rawPe = m.pe != null ? Number(m.pe) : null
              if (rawPe != null && Number.isFinite(rawPe) && rawPe > 0 && rawPe <= 500) {
                pe = rawPe
              } else if (rawPe != null && rawPe <= 0) {
                pe = null
              } else if (cap != null && cap > 0 && earningsTtm != null && earningsTtm > 0) {
                const calcPe = Math.round((cap / earningsTtm) * 10) / 10
                pe = Number.isFinite(calcPe) && calcPe > 0 && calcPe <= 500 ? calcPe : null
              } else {
                pe = null
              }
            }

            let pb: number | null = item.pb ?? null
            if (m) {
              const rawPb = m.pb != null ? Number(m.pb) : null
              if (rawPb != null && Number.isFinite(rawPb) && rawPb > 0 && rawPb <= 100) {
                pb = rawPb
              } else if (rawPb != null && rawPb <= 0) {
                pb = null
              } else {
                pb = item.pb != null && item.pb > 0 && item.pb <= 100 ? item.pb : null
              }
            }

            let roe: number | null = item.roe ?? null
            if (m) {
              const rawRoe = m.roe != null ? Number(m.roe) : null
              if (rawRoe != null && Number.isFinite(rawRoe) && Math.abs(rawRoe) <= 200) {
                roe = rawRoe
              } else if (earningsTtm != null && item.equityQ != null && item.equityQ > 0) {
                const calcRoe = Math.round((earningsTtm / item.equityQ) * 1000) / 10
                roe = Number.isFinite(calcRoe) && Math.abs(calcRoe) <= 200 ? calcRoe : null
              } else {
                roe = null
              }
            }

            // Tính lại EPS, BVPS, DY, Upside, P/E sau KTPL, EV & SPS theo giá/vốn hóa mới nhất
            const eps = px && pe && pe > 0 ? Math.round((px * 1000) / pe) : null
            const bvps = px && pb && pb > 0 ? Math.round((px * 1000) / pb) : null

            let dy: number | null = item.dy ?? 0
            if (item.div != null && item.div > 0 && px && px > 0) {
              const rawDy = Math.round((item.div / (px * 1000)) * 1000) / 10
              dy = rawDy >= 0 && rawDy <= 100 ? rawDy : null
            }

            let dy3yAvg = item.dy3yAvg ?? null
            if (dy3yAvg != null && item.price && item.price > 0 && px && px > 0 && Math.abs(px - item.price) > 0.001) {
              const scaled = Math.round(dy3yAvg * (item.price / px) * 10) / 10
              dy3yAvg = Number.isFinite(scaled) && scaled >= 0 && scaled <= 100 ? scaled : dy3yAvg
            }

            const peAdjusted =
              pe != null &&
              pe > 0 &&
              item.ktplRate != null &&
              item.ktplRate >= 0 &&
              item.ktplRate < 100
                ? Math.round((pe / (1 - item.ktplRate / 100)) * 10) / 10
                : null

            let upside = item.upside ?? null
            if (item.targetPrice && px && px > 0) {
              const rawUp = Math.round(((item.targetPrice - px) / px) * 1000) / 10
              if (Number.isFinite(rawUp) && rawUp > -90 && rawUp < 500) {
                upside = rawUp
              }
            }

            // Cập nhật EV & EV/EBIT(DA) khi vốn hóa thay đổi
            let evD = item.evD ?? null
            let evQ = item.evQ ?? null
            let evTtm = item.evTtm ?? null
            let evEbitD = item.evEbitD ?? null
            let evEbitTtm = item.evEbitTtm ?? null
            let evEbitdaD = item.evEbitdaD ?? null
            let evEbitdaTtm = item.evEbitdaTtm ?? null
            if (evD != null && item.marketCap != null && cap != null && Math.abs(cap - item.marketCap) > 0.5) {
              const nextEv = Math.round(evD + (cap - item.marketCap))
              const ratio = evD > 0 && nextEv > 0 ? nextEv / evD : null
              evD = nextEv
              evQ = nextEv
              evTtm = nextEv
              if (ratio != null) {
                if (evEbitD != null) {
                  evEbitD = Math.round(evEbitD * ratio * 10) / 10
                  evEbitTtm = evEbitD
                }
                if (evEbitdaD != null) {
                  evEbitdaD = Math.round(evEbitdaD * ratio * 10) / 10
                  evEbitdaTtm = evEbitdaD
                }
              }
            }

            const shares = px && px > 0 && cap && cap > 0 ? (cap * 1_000_000_000) / (px * 1000) : null
            const spsQ = shares && item.revQ ? Math.round((item.revQ * 1_000_000_000) / shares) : (item.spsQ ?? null)
            const spsTtm = shares && item.revTtm ? Math.round((item.revTtm * 1_000_000_000) / shares) : (item.spsTtm ?? null)
            const spsY = shares && item.revY ? Math.round((item.revY * 1_000_000_000) / shares) : (item.spsY ?? null)

            merged.push({
              ...item,
              price: px,
              marketCap: cap,
              pe,
              peAdjusted,
              pb,
              roe,
              eps,
              bvps,
              dy,
              dy3yAvg,
              upside,
              evD,
              evQ,
              evTtm,
              evEbitD,
              evEbitTtm,
              evEbitdaD,
              evEbitdaTtm,
              spsQ,
              spsTtm,
              spsY,
              change1w: pc?.change1w ?? item.change1w ?? null,
              change1m: pc?.change1m ?? item.change1m ?? null,
              change3m: pc?.change3m ?? item.change3m ?? null,
              change6m: pc?.change6m ?? item.change6m ?? null,
              change1y: pc?.change1y ?? item.change1y ?? null,
              change3y: pc?.change3y ?? item.change3y ?? null,
              changeYtd: pc?.changeYtd ?? item.changeYtd ?? null,
            })
          }

          const enrichedMerged = attachCrossTabSignalsToScreener(merged, baseDir)
          cachedScreenerStocks = enrichedMerged
          cachedSourceSignature = nextSignature
          lastStatCheckTime = now
          return enrichedMerged
        }
      }
    } catch (err) {
      console.warn('Lỗi đọc screener_stocks_snapshot.json fast-path:', err)
    }
  }

  // 1. Tải Manifest gốc (1.530+ mã)
  const manifestPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'longlive_manifest.json')
  if (!fs.existsSync(manifestPath)) {
    return []
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
  const rawItems: any[] = manifest.items || []

  // 2. Ánh xạ sàn giao dịch (HOSE, HNX, UPCOM) từ SSI
  let exchangeMap: Record<string, 'HOSE' | 'HNX' | 'UPCOM'> = {}
  const exchangePath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'stock_exchanges.json')
  if (fs.existsSync(exchangePath)) {
    try {
      exchangeMap = JSON.parse(fs.readFileSync(exchangePath, 'utf-8'))
    } catch {}
  }

  // 3. XỬ LÝ LỊCH SỬ CỔ TỨC THỰC TẾ & CHÍNH XÁC từ dividend_history.db (tiền mặt 1Y, cổ phiếu 1Y, TB tiền mặt 3Y)
  const dividendMap = new Map<
    string,
    { cashVnd: number; hasCash: boolean; stockPct1y: number | null; cash3yAnnualAvg: number }
  >()
  const divDbPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'dividend_history.db')
  if (fs.existsSync(divDbPath)) {
    let divDb: DatabaseSync | null = null
    try {
      divDb = openReadOnlySqlite(divDbPath)
      const rows = divDb
        .prepare('SELECT symbol, events_json FROM dividend_history')
        .all() as any[]

      const dOneYearAgo = new Date()
      dOneYearAgo.setFullYear(dOneYearAgo.getFullYear() - 1)
      const oneYearAgoDate = dOneYearAgo.toISOString().slice(0, 10)

      const dThreeYearsAgo = new Date()
      dThreeYearsAgo.setFullYear(dThreeYearsAgo.getFullYear() - 3)
      const threeYearsAgoDate = dThreeYearsAgo.toISOString().slice(0, 10)

      for (const r of rows) {
        try {
          const events = JSON.parse(r.events_json)
          if (!Array.isArray(events)) continue

          let totalCash1y = 0
          let totalStockPct1y = 0
          let totalCash3y = 0

          for (const e of events) {
            if (!e?.date) continue
            const dt = String(e.date)
            if (dt >= oneYearAgoDate) {
              if (typeof e.cashVnd === 'number' && e.cashVnd > 0) totalCash1y += e.cashVnd
              if (typeof e.stockPct === 'number' && e.stockPct > 0) totalStockPct1y += e.stockPct
            }
            if (dt >= threeYearsAgoDate) {
              if (typeof e.cashVnd === 'number' && e.cashVnd > 0) totalCash3y += e.cashVnd
            }
          }

          dividendMap.set(r.symbol.toUpperCase(), {
            cashVnd: Math.round(totalCash1y),
            hasCash: totalCash1y > 0,
            stockPct1y: totalStockPct1y > 0 ? Math.round(totalStockPct1y * 10) / 10 : null,
            cash3yAnnualAvg: totalCash3y > 0 ? totalCash3y / 3 : 0,
          })
        } catch {}
      }
    } catch (err) {
      console.warn('Lỗi đọc dividend_history.db:', err)
    } finally {
      try {
        divDb?.close()
      } catch {}
    }
  }

  // 3.1. XỬ LÝ BIẾN ĐỘNG GIÁ THỰC TẾ (1W, 1M, 3M, 6M, 1Y, 3Y, YTD) từ stock_price_changes.json
  const priceChangesMap: Record<
    string,
    {
      change1w: number | null
      change1m: number | null
      change3m: number | null
      change6m: number | null
      change1y: number | null
      change3y: number | null
      changeYtd: number | null
    }
  > = {}
  const priceChangesPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'stock_price_changes.json')
  if (fs.existsSync(priceChangesPath)) {
    try {
      const pcData = JSON.parse(fs.readFileSync(priceChangesPath, 'utf-8'))
      Object.assign(priceChangesMap, pcData)
    } catch (err) {
      console.warn('Lỗi đọc stock_price_changes.json:', err)
    }
  }

  // 3.2. TÍNH RSI 14 PHIÊN & THANH KHOẢN TB 20 PHIÊN THỰC TẾ từ data/price_history/*.json
  const technicalsMap = new Map<string, { rsi14: number | null; volume20d: number | null }>()
  const priceHistoryDir = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'price_history')
  if (fs.existsSync(priceHistoryDir)) {
    try {
      const files = fs.readdirSync(priceHistoryDir)
      for (const file of files) {
        if (!file.endsWith('.json')) continue
        const sym = file.slice(0, -5).toUpperCase()
        try {
          const parsed = JSON.parse(
            fs.readFileSync(path.join(/*turbopackIgnore: true*/ priceHistoryDir, file), 'utf-8'),
          )
          const pts = Array.isArray(parsed?.points) ? parsed.points : null
          if (!pts || pts.length === 0) continue

          const closes: number[] = []
          for (let i = Math.max(0, pts.length - 120); i < pts.length; i++) {
            const c = pts[i]?.close
            if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
              closes.push(c)
            }
          }
          const rsi14 = calcWilderRsi14(closes)

          let volSum = 0
          let volCount = 0
          for (let i = Math.max(0, pts.length - 20); i < pts.length; i++) {
            const v = pts[i]?.volume
            if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
              volSum += v
              volCount++
            }
          }
          const volume20d = volCount > 0 ? Math.round(volSum / volCount) : null

          technicalsMap.set(sym, { rsi14, volume20d })
        } catch {}
      }
    } catch (err) {
      console.warn('Lỗi đọc data/price_history:', err)
    }
  }

  // 4. XỬ LÝ BÁO CÁO TÀI CHÍNH THỰC TẾ từ financial_statements.db (1.368 mã)
  interface FinancialMetrics {
    debtToEquity: number | null
    financialDebtToEquity: number | null
    shortTermDebtToCash: number | null
    interestCoverageQ: number | null
    totalDebtQ: number | null
    shortTermDebtQ: number | null
    longTermDebtQ: number | null
    cashQ: number | null
    shortTermInvestQ: number | null
    totalCashQ: number | null
    interestExpenseQ: number | null
    finExpenseQ: number | null
    cashRatio: number | null
    capexGrowth: number | null
    netMargin: number | null
    grossMargin: number | null
    roa: number | null
    revGrowthYoY: number | null
    profitGrowthYoY: number | null

    cfoInvQ: number | null
    cfoInvTtm: number | null
    cfoInvY: number | null
    cfoOpQ: number | null
    cfoOpTtm: number | null
    cfoOpY: number | null
    cfoFinQ: number | null
    cfoFinTtm: number | null
    cfoFinY: number | null
    npQ: number | null
    npTtm: number | null
    npY: number | null
    npmQ: number | null
    npmTtm: number | null
    npmY: number | null
    ebtQ: number | null
    ebtTtm: number | null
    ebtY: number | null
    liabQ: number | null
    liabTtm: number | null
    liabY: number | null
    assetsQ: number | null
    assetsY: number | null
    equityQ: number | null
    equityTtm: number | null
    equityY: number | null

    revQ: number | null
    revTtm: number | null
    revY: number | null
    netDebtQ: number | null
    netDebtA: number | null
    ebitTtm: number | null
    ebitY: number | null
    ebitdaTtm: number | null
    ebitdaY: number | null

    // Sản xuất & Thương mại
    cogsQ: number | null
    cogsTtm: number | null
    cogsY: number | null
    grossProfitQ: number | null
    grossProfitTtm: number | null
    grossProfitY: number | null
    sellingExpQ: number | null
    adminExpQ: number | null
    inventoryQ: number | null
    inventoryY: number | null
    receivablesQ: number | null
    receivablesY: number | null
    wipQ: number | null
    wipY: number | null

    // Ngân hàng
    niiQ: number | null
    niiTtm: number | null
    niiY: number | null
    feeIncomeQ: number | null
    feeIncomeTtm: number | null
    feeIncomeY: number | null
    toiQ: number | null
    toiTtm: number | null
    toiY: number | null
    provExpQ: number | null
    provExpTtm: number | null
    provExpY: number | null
    preProvProfitQ: number | null
    preProvProfitTtm: number | null
    customerLoansQ: number | null
    customerLoansY: number | null
    customerDepositsQ: number | null
    customerDepositsY: number | null
    loanLossReserveQ: number | null
    loanLossReserveY: number | null

    // Chứng khoán
    brokerageRevQ: number | null
    brokerageRevTtm: number | null
    brokerageRevY: number | null
    marginRevQ: number | null
    marginRevTtm: number | null
    marginRevY: number | null
    fvtplRevQ: number | null
    fvtplRevTtm: number | null
    operExpQ: number | null
    operExpTtm: number | null
    marginLoansQ: number | null
    marginLoansY: number | null
    fvtplAssetsQ: number | null
    fvtplAssetsY: number | null
    investorDepositsQ: number | null

    // Bảo hiểm
    netPremiumQ: number | null
    netPremiumTtm: number | null
    netPremiumY: number | null
    claimsPaidQ: number | null
    claimsPaidTtm: number | null
    claimsPaidY: number | null
    insProfitQ: number | null
    insProfitTtm: number | null
    finRevQ: number | null
    finRevTtm: number | null
    insInvestmentsQ: number | null
    insInvestmentsY: number | null
  }
  const financialMap = new Map<string, FinancialMetrics>()
  const fsDbPath = path.join(baseDir, 'data', 'financial_statements.db')
  if (fs.existsSync(fsDbPath)) {
    let fsDb: DatabaseSync | null = null
    try {
      fsDb = openReadOnlySqlite(fsDbPath)

      const fsQuarterRows = fsDb
        .prepare(
          "SELECT symbol, cdkt, kqkd, lctt FROM financial_statements WHERE period_type='quarter'",
        )
        .all() as any[]
      const fsAnnualRows = fsDb
        .prepare(
          "SELECT symbol, cdkt, kqkd, lctt FROM financial_statements WHERE period_type='annual'",
        )
        .all() as any[]

      const annualMap = new Map<string, any>()
      for (const aRow of fsAnnualRows) {
        annualMap.set((aRow.symbol || '').toUpperCase().trim(), aRow)
      }

      for (const row of fsQuarterRows) {
        try {
          const sym = (row.symbol || '').toUpperCase().trim()
          const aRow = annualMap.get(sym)

          const cdkt = JSON.parse(row.cdkt || '[]')
          const kqkd = JSON.parse(row.kqkd || '[]')
          const lctt = JSON.parse(row.lctt || '[]')

          const cdktA = aRow ? JSON.parse(aRow.cdkt || '[]') : []
          const kqkdA = aRow ? JSON.parse(aRow.kqkd || '[]') : []
          const lcttA = aRow ? JSON.parse(aRow.lctt || '[]') : []

          const ts = findRowValue(cdkt, ['tổng cộng tài sản', 'tổng tài sản', 'tong cong tai san'])
          const no = findRowValue(cdkt, ['nợ phải trả', 'no phai tra', 'tổng nợ phải trả'])
          const vcsh = findRowValue(cdkt, ['vốn chủ sở hữu', 'von chu so huu', 'nguồn vốn chủ sở hữu'])
          const tien = findRowValue(cdkt, ['tiền và các khoản tương đương tiền', 'tiền']) || 0
          const dtt = findRowValue(cdkt, ['đầu tư tài chính ngắn hạn']) || 0
          const dodang = findRowValue(cdkt, ['chi phí xây dựng cơ bản dở dang', 'chi phí sản xuất, kinh doanh dở dang dài hạn']) || 0

          const dt = findRowValue(kqkd, [
            'doanh thu thuần',
            'doanh thu bán hàng và cung cấp dịch vụ',
            'tổng thu nhập hoạt động',
            'doanh thu thuần hoạt động kinh doanh bảo hiểm',
            'thu nhập lãi thuần',
          ])
          const ln = findRowValue(kqkd, ['lợi nhuận sau thuế', 'lợi nhuận sau thuế thu nhập doanh nghiệp', 'lợi nhuận sau thuế của cổ đông công ty mẹ'])
          const lngop = findRowValue(kqkd, ['lợi nhuận gộp', 'lợi nhuận gộp về bán hàng và cung cấp dịch vụ'])

          let debtToEquity: number | null = null
          let cashRatio: number | null = null
          let capexGrowth: number | null = null
          let netMargin: number | null = null
          let grossMargin: number | null = null

          if (no != null && vcsh != null && vcsh !== 0) {
            debtToEquity = Math.round((no / vcsh) * 100) / 100
          }
          if (ts != null && ts > 0) {
            cashRatio = Math.round(((tien + dtt) / ts) * 1000) / 10
            capexGrowth = Math.round((dodang / ts) * 1000) / 10
          }
          if (dt != null && dt > 0) {
            if (ln != null) netMargin = Math.round((ln / dt) * 1000) / 10
            if (lngop != null) grossMargin = Math.round((lngop / dt) * 1000) / 10
          }

          // Dòng tiền đầu tư
          const rCfoInvQ = findFsRow(lctt, ['lưu chuyển tiền thuần từ hoạt động đầu tư'])
          const rCfoInvA = findFsRow(lcttA, ['lưu chuyển tiền thuần từ hoạt động đầu tư'])
          const cfoInvQ = getLatestValInTy(rCfoInvQ)
          const cfoInvTtm = getTtmValInTy(rCfoInvQ)
          const cfoInvY = getLatestValInTy(rCfoInvA)

          // Dòng tiền kinh doanh
          const opKeywords = [
            'lưu chuyển tiền tệ ròng từ các hoạt động sản xuất kinh doanh',
            'lưu chuyển tiền thuần từ các hoạt động sản xuất kinh doanh',
            'lưu chuyển tiền thuần từ hoạt động kinh doanh',
          ]
          const rCfoOpQ = findFsRow(lctt, opKeywords)
          const rCfoOpA = findFsRow(lcttA, opKeywords)
          const cfoOpQ = getLatestValInTy(rCfoOpQ)
          const cfoOpTtm = getTtmValInTy(rCfoOpQ)
          const cfoOpY = getLatestValInTy(rCfoOpA)

          // Dòng tiền tài chính
          const rCfoFinQ = findFsRow(lctt, ['lưu chuyển tiền thuần từ hoạt động tài chính'])
          const rCfoFinA = findFsRow(lcttA, ['lưu chuyển tiền thuần từ hoạt động tài chính'])
          const cfoFinQ = getLatestValInTy(rCfoFinQ)
          const cfoFinTtm = getTtmValInTy(rCfoFinQ)
          const cfoFinY = getLatestValInTy(rCfoFinA)

          // Lợi nhuận sau thuế
          const rNpQ = findFsRow(kqkd, ['sau thuế'])
          const rNpA = findFsRow(kqkdA, ['sau thuế'])
          const npQ = getLatestValInTy(rNpQ)
          const npTtm = getTtmValInTy(rNpQ)
          const npY = getLatestValInTy(rNpA)

          // Lợi nhuận sau thuế công ty mẹ
          const meKeywords = [
            'lợi nhuận sau thuế của cổ đông công ty mẹ',
            'cổ đông của công ty mẹ',
            'lợi nhuận của cổ đông của công ty mẹ',
            'công ty mẹ',
          ]
          const rNpmQ = findFsRow(kqkd, meKeywords)
          const rNpmA = findFsRow(kqkdA, meKeywords)
          const npmQ = getLatestValInTy(rNpmQ) ?? npQ
          const npmTtm = getTtmValInTy(rNpmQ) ?? npTtm
          const npmY = getLatestValInTy(rNpmA) ?? npY

          // Lợi nhuận trước thuế
          const ebtKeywords = ['trước thuế']
          const rEbtQ = findFsRow(kqkd, ebtKeywords)
          const rEbtA = findFsRow(kqkdA, ebtKeywords)
          const ebtQ = getLatestValInTy(rEbtQ)
          const ebtTtm = getTtmValInTy(rEbtQ)
          const ebtY = getLatestValInTy(rEbtA)

          // Nợ phải trả
          const liabKeywords = ['tổng nợ phải trả', 'nợ phải trả', 'tổng các khoản nợ phải trả']
          const rLiabQ = findFsRow(cdkt, liabKeywords)
          const rLiabA = findFsRow(cdktA, liabKeywords)
          const liabQ = getLatestValInTy(rLiabQ)
          const liabTtm = liabQ
          const liabY = getLatestValInTy(rLiabA)

          // Tổng tài sản
          const assetKeywords = ['tổng cộng tài sản', 'tổng tài sản']
          const rAssetsQ = findFsRow(cdkt, assetKeywords)
          const rAssetsA = findFsRow(cdktA, assetKeywords)
          const assetsQ = getLatestValInTy(rAssetsQ)
          const assetsY = getLatestValInTy(rAssetsA)

          // Vốn chủ sở hữu
          const equityKeywords = ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu', 'vốn và các quỹ']
          const rEquityQ = findFsRow(cdkt, equityKeywords)
          const rEquityA = findFsRow(cdktA, equityKeywords)
          const equityQ = getLatestValInTy(rEquityQ)
          const equityTtm = equityQ
          const equityY = getLatestValInTy(rEquityA)

          // Doanh thu thuần
          const revKeywords = ['doanh thu thuần', 'thu nhập lãi thuần', 'doanh thu bán hàng và cung cấp dịch vụ']
          const rRevQ = findFsRow(kqkd, revKeywords)
          const rRevA = findFsRow(kqkdA, revKeywords)
          const revQ = getLatestValInTy(rRevQ)
          const revTtm = getTtmValInTy(rRevQ)
          const revY = getLatestValInTy(rRevA)

          // Tiền & nợ vay để tính Net Debt, Nợ tài chính/VCSH, Nợ ngắn hạn/Tiền
          const rTienQ = findFsRow(cdkt, ['tiền và các khoản tương đương tiền', 'tiền và tương đương tiền', 'tiền'])
          const rDttQ = findFsRow(cdkt, ['đầu tư tài chính ngắn hạn'])
          const rVayNganQ = findFsRow(cdkt, ['vay và nợ thuê tài chính ngắn hạn', 'vay ngắn hạn'])
          const rVayDaiQ = findFsRow(cdkt, ['vay và nợ thuê tài chính dài hạn', 'vay dài hạn'])
          const vayNganValQ = getLatestValInTy(rVayNganQ) || 0
          const vayDaiValQ = getLatestValInTy(rVayDaiQ) || 0
          const cashValQ = (getLatestValInTy(rTienQ) || 0) + (getLatestValInTy(rDttQ) || 0)
          const debtValQ = vayNganValQ + vayDaiValQ
          const netDebtQ = debtValQ - cashValQ

          const rTienA = findFsRow(cdktA, ['tiền và các khoản tương đương tiền', 'tiền và tương đương tiền', 'tiền'])
          const rDttA = findFsRow(cdktA, ['đầu tư tài chính ngắn hạn'])
          const rVayNganA = findFsRow(cdktA, ['vay và nợ thuê tài chính ngắn hạn', 'vay ngắn hạn'])
          const rVayDaiA = findFsRow(cdktA, ['vay và nợ thuê tài chính dài hạn', 'vay dài hạn'])
          const vayNganValA = getLatestValInTy(rVayNganA) || 0
          const vayDaiValA = getLatestValInTy(rVayDaiA) || 0
          const cashValA = (getLatestValInTy(rTienA) || 0) + (getLatestValInTy(rDttA) || 0)
          const debtValA = vayNganValA + vayDaiValA
          const netDebtA = debtValA - cashValA

          // 1. Nợ phải trả lãi (Nợ tài chính) & Tiền mặt
          const equityUse = equityQ ?? equityY
          const totalDebtQ = debtValQ > 0 ? debtValQ : debtValA
          const shortTermDebtQ = vayNganValQ > 0 ? vayNganValQ : vayNganValA
          const longTermDebtQ = vayDaiValQ > 0 ? vayDaiValQ : vayDaiValA
          const cashQ = (getLatestValInTy(rTienQ) ?? getLatestValInTy(rTienA)) ?? 0
          const shortTermInvestQ = (getLatestValInTy(rDttQ) ?? getLatestValInTy(rDttA)) ?? 0
          const totalCashQ = cashValQ > 0 ? cashValQ : cashValA

          let financialDebtToEquity: number | null = null
          if (equityUse != null && equityUse !== 0) {
            financialDebtToEquity = Math.round((totalDebtQ / equityUse) * 100) / 100
          }

          // 2. Nợ tài chính ngắn hạn / (Tiền & ĐTTC ngắn hạn)
          let shortTermDebtToCash: number | null = null
          if (shortTermDebtQ > 0) {
            shortTermDebtToCash = totalCashQ > 0 ? Math.round((shortTermDebtQ / totalCashQ) * 100) / 100 : 999
          } else if (rVayNganQ || rVayNganA) {
            shortTermDebtToCash = 0
          }

          // Chi phí lãi vay & Khấu hao
          const rInterestQ = findFsRow(kqkd, ['chi phí lãi vay', 'chi phí lãi'])
          const rInterestA = findFsRow(kqkdA, ['chi phí lãi vay', 'chi phí lãi'])
          const interestTtm = Math.abs(getTtmValInTy(rInterestQ) || 0)
          const interestY = Math.abs(getLatestValInTy(rInterestA) || 0)
          const interestExpenseQ = Math.abs(getLatestValInTy(rInterestQ) ?? getLatestValInTy(rInterestA) ?? 0)

          const rFinExpQ = findFsRow(kqkd, ['chi phí tài chính'])
          const rFinExpA = findFsRow(kqkdA, ['chi phí tài chính'])
          const finExpenseQ = Math.abs(getLatestValInTy(rFinExpQ) ?? getLatestValInTy(rFinExpA) ?? 0)

          // 3. Hệ số chi trả lãi vay (Interest Coverage = EBIT / Chi phí lãi vay)
          const ebitValQ = (ebtQ || 0) + interestExpenseQ
          let interestCoverageQ: number | null = null
          if (interestExpenseQ > 0) {
            interestCoverageQ = Math.round((ebitValQ / interestExpenseQ) * 100) / 100
          }

          const rDeprQ = findFsRow(lctt, ['khấu hao tscđ và bđsđt', 'khấu hao'])
          const rDeprA = findFsRow(lcttA, ['khấu hao tscđ và bđsđt', 'khấu hao'])
          const deprTtm = Math.abs(getTtmValInTy(rDeprQ) || 0)
          const deprY = Math.abs(getLatestValInTy(rDeprA) || 0)

          const ebitTtm = (ebtTtm || 0) + interestTtm
          const ebitY = (ebtY || 0) + interestY
          const ebitdaTtm = ebitTtm + deprTtm
          const ebitdaY = ebitY + deprY

          // --- BCTC CHUYÊN BIỆT THEO LOẠI HÌNH DOANH NGHIỆP ---

          // 1. Sản xuất & Thương mại (Phi tài chính)
          const rCogsQ = findFsRow(kqkd, ['giá vốn hàng bán'])
          const rCogsA = findFsRow(kqkdA, ['giá vốn hàng bán'])
          const cogsQ = rCogsQ ? Math.abs(getLatestValInTy(rCogsQ) || 0) : null
          const cogsTtm = rCogsQ ? Math.abs(getTtmValInTy(rCogsQ) || 0) : null
          const cogsY = rCogsA ? Math.abs(getLatestValInTy(rCogsA) || 0) : null

          const rGrossQ = findFsRow(kqkd, ['lợi nhuận gộp về bán hàng và cung cấp dịch vụ', 'lợi nhuận gộp'])
          const rGrossA = findFsRow(kqkdA, ['lợi nhuận gộp về bán hàng và cung cấp dịch vụ', 'lợi nhuận gộp'])
          const grossProfitQ = getLatestValInTy(rGrossQ)
          const grossProfitTtm = getTtmValInTy(rGrossQ)
          const grossProfitY = getLatestValInTy(rGrossA)

          const rSellingQ = findFsRow(kqkd, ['chi phí bán hàng'])
          const sellingExpQ = rSellingQ ? Math.abs(getLatestValInTy(rSellingQ) || 0) : null

          const rAdminQ = findFsRow(kqkd, ['chi phí quản lý doanh nghiệp'])
          const adminExpQ = rAdminQ ? Math.abs(getLatestValInTy(rAdminQ) || 0) : null

          const rInventoryQ = findFsRow(cdkt, ['hàng tồn kho, ròng', 'hàng tồn kho'])
          const rInventoryA = findFsRow(cdktA, ['hàng tồn kho, ròng', 'hàng tồn kho'])
          const inventoryQ = getLatestValInTy(rInventoryQ)
          const inventoryY = getLatestValInTy(rInventoryA)

          const rReceivablesQ = findFsRow(cdkt, ['các khoản phải thu ngắn hạn', 'các khoản phải thu', 'phải thu ngắn hạn', 'phải thu khách hàng'])
          const rReceivablesA = findFsRow(cdktA, ['các khoản phải thu ngắn hạn', 'các khoản phải thu', 'phải thu ngắn hạn', 'phải thu khách hàng'])
          const receivablesQ = getLatestValInTy(rReceivablesQ)
          const receivablesY = getLatestValInTy(rReceivablesA)

          const rWipQ = findFsRow(cdkt, ['chi phí xây dựng cơ bản dở dang', 'xây dựng cơ bản đang dở dang', 'tài sản dở dang dài hạn'])
          const rWipA = findFsRow(cdktA, ['chi phí xây dựng cơ bản dở dang', 'xây dựng cơ bản đang dở dang', 'tài sản dở dang dài hạn'])
          const wipQ = getLatestValInTy(rWipQ)
          const wipY = getLatestValInTy(rWipA)

          // 2. Ngân hàng
          const rNiiQ = findFsRow(kqkd, ['thu nhập lãi thuần'])
          const rNiiA = findFsRow(kqkdA, ['thu nhập lãi thuần'])
          const niiQ = getLatestValInTy(rNiiQ)
          const niiTtm = getTtmValInTy(rNiiQ)
          const niiY = getLatestValInTy(rNiiA)

          const rFeeQ = findFsRow(kqkd, ['lãi/lỗ thuần từ hoạt động dịch vụ', 'lãi thuần từ hoạt động dịch vụ', 'thu nhập từ dịch vụ'])
          const rFeeA = findFsRow(kqkdA, ['lãi/lỗ thuần từ hoạt động dịch vụ', 'lãi thuần từ hoạt động dịch vụ', 'thu nhập từ dịch vụ'])
          const feeIncomeQ = getLatestValInTy(rFeeQ)
          const feeIncomeTtm = getTtmValInTy(rFeeQ)
          const feeIncomeY = getLatestValInTy(rFeeA)

          const rToiQ = findFsRow(kqkd, ['tổng thu nhập hoạt động'])
          const rToiA = findFsRow(kqkdA, ['tổng thu nhập hoạt động'])
          const toiQ = getLatestValInTy(rToiQ)
          const toiTtm = getTtmValInTy(rToiQ)
          const toiY = getLatestValInTy(rToiA)

          const rProvQ = findFsRow(kqkd, ['chi phí dự phòng rủi ro tín dụng', 'trích lập dự phòng tổn thất tín dụng'])
          const rProvA = findFsRow(kqkdA, ['chi phí dự phòng rủi ro tín dụng', 'trích lập dự phòng tổn thất tín dụng'])
          const provExpQ = rProvQ ? Math.abs(getLatestValInTy(rProvQ) || 0) : null
          const provExpTtm = rProvQ ? Math.abs(getTtmValInTy(rProvQ) || 0) : null
          const provExpY = rProvA ? Math.abs(getLatestValInTy(rProvA) || 0) : null

          const rPreProvQ = findFsRow(kqkd, ['lợi nhuận thuần từ hoạt động kinh doanh trước chi phí dự phòng rủi ro tín dụng', 'lợi nhuận thuần hoạt động trước khi trích lập dự phòng tổn thất tín dụng'])
          const preProvProfitQ = getLatestValInTy(rPreProvQ)
          const preProvProfitTtm = getTtmValInTy(rPreProvQ)

          const rLoansQ = findFsRow(cdkt, ['cho vay khách hàng'])
          const rLoansA = findFsRow(cdktA, ['cho vay khách hàng'])
          const customerLoansQ = getLatestValInTy(rLoansQ)
          const customerLoansY = getLatestValInTy(rLoansA)

          const rDepositsQ = findFsRow(cdkt, ['tiền gửi của khách hàng'])
          const rDepositsA = findFsRow(cdktA, ['tiền gửi của khách hàng'])
          const customerDepositsQ = getLatestValInTy(rDepositsQ)
          const customerDepositsY = getLatestValInTy(rDepositsA)

          const rLoanLossQ = findFsRow(cdkt, ['dự phòng rủi ro cho vay khách hàng'])
          const rLoanLossA = findFsRow(cdktA, ['dự phòng rủi ro cho vay khách hàng'])
          const loanLossReserveQ = rLoanLossQ ? Math.abs(getLatestValInTy(rLoanLossQ) || 0) : null
          const loanLossReserveY = rLoanLossA ? Math.abs(getLatestValInTy(rLoanLossA) || 0) : null

          // 3. Chứng khoán
          const rBrokerQ = findFsRow(kqkd, ['doanh thu nghiệp vụ môi giới chứng khoán', 'doanh thu môi giới chứng khoán'])
          const rBrokerA = findFsRow(kqkdA, ['doanh thu nghiệp vụ môi giới chứng khoán', 'doanh thu môi giới chứng khoán'])
          const brokerageRevQ = getLatestValInTy(rBrokerQ)
          const brokerageRevTtm = getTtmValInTy(rBrokerQ)
          const brokerageRevY = getLatestValInTy(rBrokerA)

          const rMarginQ = findFsRow(kqkd, ['lãi từ các khoản cho vay và phải thu'])
          const rMarginA = findFsRow(kqkdA, ['lãi từ các khoản cho vay và phải thu'])
          const marginRevQ = getLatestValInTy(rMarginQ)
          const marginRevTtm = getTtmValInTy(rMarginQ)
          const marginRevY = getLatestValInTy(rMarginA)

          const rFvtplRevQ = findFsRow(kqkd, ['lãi từ các tài sản tài chính ghi nhận thông qua lãi/lỗ', 'lãi bán các tài sản tài chính fvtpl'])
          const fvtplRevQ = getLatestValInTy(rFvtplRevQ)
          const fvtplRevTtm = getTtmValInTy(rFvtplRevQ)

          const rOperExpQ = findFsRow(kqkd, ['chi phí hoạt động'])
          const operExpQ = rOperExpQ ? Math.abs(getLatestValInTy(rOperExpQ) || 0) : null
          const operExpTtm = rOperExpQ ? Math.abs(getTtmValInTy(rOperExpQ) || 0) : null

          const rMarginLoansQ = findFsRow(cdkt, ['các khoản cho vay', 'cho vay hoạt động ký quỹ'])
          const rMarginLoansA = findFsRow(cdktA, ['các khoản cho vay', 'cho vay hoạt động ký quỹ'])
          const marginLoansQ = getLatestValInTy(rMarginLoansQ)
          const marginLoansY = getLatestValInTy(rMarginLoansA)

          const rFvtplAssetsQ = findFsRow(cdkt, ['tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)', 'các tài sản tài chính ghi nhận thông qua lãi lỗ'])
          const rFvtplAssetsA = findFsRow(cdktA, ['tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)', 'các tài sản tài chính ghi nhận thông qua lãi lỗ'])
          const fvtplAssetsQ = getLatestValInTy(rFvtplAssetsQ)
          const fvtplAssetsY = getLatestValInTy(rFvtplAssetsA)

          const rInvDepQ = findFsRow(cdkt, ['tiền gửi của nhà đầu tư về giao dịch chứng khoán'])
          const investorDepositsQ = getLatestValInTy(rInvDepQ)

          // 4. Bảo hiểm
          const rNetPremQ = findFsRow(kqkd, ['doanh thu thuần từ hoạt động kinh doanh bảo hiểm', 'doanh thu phí bảo hiểm thuần', 'thu phí bảo hiểm gốc'])
          const rNetPremA = findFsRow(kqkdA, ['doanh thu thuần từ hoạt động kinh doanh bảo hiểm', 'doanh thu phí bảo hiểm thuần', 'thu phí bảo hiểm gốc'])
          const netPremiumQ = getLatestValInTy(rNetPremQ)
          const netPremiumTtm = getTtmValInTy(rNetPremQ)
          const netPremiumY = getLatestValInTy(rNetPremA)

          const rClaimsQ = findFsRow(kqkd, ['tổng chi bồi thường bảo hiểm', 'chi bồi thường bảo hiểm gốc và chi trả đáo hạn', 'bồi thường thuộc trách nhiệm giữ lại'])
          const rClaimsA = findFsRow(kqkdA, ['tổng chi bồi thường bảo hiểm', 'chi bồi thường bảo hiểm gốc và chi trả đáo hạn', 'bồi thường thuộc trách nhiệm giữ lại'])
          const claimsPaidQ = rClaimsQ ? Math.abs(getLatestValInTy(rClaimsQ) || 0) : null
          const claimsPaidTtm = rClaimsQ ? Math.abs(getTtmValInTy(rClaimsQ) || 0) : null
          const claimsPaidY = rClaimsA ? Math.abs(getLatestValInTy(rClaimsA) || 0) : null

          const rInsProfitQ = findFsRow(kqkd, ['lợi nhuận thuần hoạt động kinh doanh bảo hiểm', 'lợi nhuận gộp hoạt động kinh doanh bảo hiểm'])
          const insProfitQ = getLatestValInTy(rInsProfitQ)
          const insProfitTtm = getTtmValInTy(rInsProfitQ)

          const rFinRevQ = findFsRow(kqkd, ['doanh thu hoạt động tài chính'])
          const finRevQ = getLatestValInTy(rFinRevQ)
          const finRevTtm = getTtmValInTy(rFinRevQ)

          const rInsInvQ = findFsRow(cdkt, ['đầu tư nắm giữ đến ngày đáo hạn', 'đầu tư tài chính ngắn hạn'])
          const rInsInvA = findFsRow(cdktA, ['đầu tư nắm giữ đến ngày đáo hạn', 'đầu tư tài chính ngắn hạn'])
          const insInvestmentsQ = getLatestValInTy(rInsInvQ)
          const insInvestmentsY = getLatestValInTy(rInsInvA)

          // Tính ROA thực tế (%) từ BCTC (ưu tiên LNST TTM / Tổng TS quý gần nhất)
          let roa: number | null = null
          if (npTtm != null && assetsQ != null && assetsQ > 0) {
            const rawRoa = (npTtm / assetsQ) * 100
            if (Number.isFinite(rawRoa) && Math.abs(rawRoa) <= 200) {
              roa = Math.round(rawRoa * 10) / 10
            }
          } else if (npY != null && assetsY != null && assetsY > 0) {
            const rawRoa = (npY / assetsY) * 100
            if (Number.isFinite(rawRoa) && Math.abs(rawRoa) <= 200) {
              roa = Math.round(rawRoa * 10) / 10
            }
          }

          // Biên LN ròng & Biên LN gộp thực tế theo TTM (tránh outlier từ quý doanh thu siêu nhỏ < 1 tỷ)
          let realNetMargin: number | null = null
          if (revTtm != null && revTtm >= 1 && npTtm != null) {
            const m = (npTtm / revTtm) * 100
            if (Number.isFinite(m) && m >= -500 && m <= 500) realNetMargin = Math.round(m * 10) / 10
          } else if (revY != null && revY >= 1 && npY != null) {
            const m = (npY / revY) * 100
            if (Number.isFinite(m) && m >= -500 && m <= 500) realNetMargin = Math.round(m * 10) / 10
          } else if (netMargin != null && dt != null && dt >= 1e9 && netMargin >= -500 && netMargin <= 500) {
            realNetMargin = netMargin
          }

          let realGrossMargin: number | null = null
          if (revTtm != null && revTtm >= 1 && grossProfitTtm != null) {
            const m = (grossProfitTtm / revTtm) * 100
            if (Number.isFinite(m) && m >= -200 && m <= 100) realGrossMargin = Math.round(m * 10) / 10
          } else if (revY != null && revY >= 1 && grossProfitY != null) {
            const m = (grossProfitY / revY) * 100
            if (Number.isFinite(m) && m >= -200 && m <= 100) realGrossMargin = Math.round(m * 10) / 10
          } else if (grossMargin != null && dt != null && dt >= 1e9 && grossMargin >= -200 && grossMargin <= 100) {
            realGrossMargin = grossMargin
          }

          // Tăng trưởng Doanh thu YoY & LNST YoY thực tế từ chuỗi BCTC (TTM YoY hoặc Annual YoY)
          const revGrowthYoY = calcRealYoYGrowth(rToiQ ?? rRevQ, rToiA ?? rRevA)
          const profitGrowthYoY = calcRealYoYGrowth(rNpQ, rNpA)

          financialMap.set(sym, {
            debtToEquity,
            financialDebtToEquity,
            shortTermDebtToCash,
            interestCoverageQ,
            totalDebtQ,
            shortTermDebtQ,
            longTermDebtQ,
            cashQ,
            shortTermInvestQ,
            totalCashQ,
            interestExpenseQ,
            finExpenseQ,
            cashRatio,
            capexGrowth,
            netMargin: realNetMargin,
            grossMargin: realGrossMargin,
            roa,
            revGrowthYoY,
            profitGrowthYoY,

            cfoInvQ,
            cfoInvTtm,
            cfoInvY,
            cfoOpQ,
            cfoOpTtm,
            cfoOpY,
            cfoFinQ,
            cfoFinTtm,
            cfoFinY,
            npQ,
            npTtm,
            npY,
            npmQ,
            npmTtm,
            npmY,
            ebtQ,
            ebtTtm,
            ebtY,
            liabQ,
            liabTtm,
            liabY,
            assetsQ,
            assetsY,
            equityQ,
            equityTtm,
            equityY,

            revQ,
            revTtm,
            revY,
            netDebtQ,
            netDebtA,
            ebitTtm,
            ebitY,
            ebitdaTtm,
            ebitdaY,

            // Sản xuất & Thương mại
            cogsQ,
            cogsTtm,
            cogsY,
            grossProfitQ,
            grossProfitTtm,
            grossProfitY,
            sellingExpQ,
            adminExpQ,
            inventoryQ,
            inventoryY,
            receivablesQ,
            receivablesY,
            wipQ,
            wipY,

            // Ngân hàng
            niiQ,
            niiTtm,
            niiY,
            feeIncomeQ,
            feeIncomeTtm,
            feeIncomeY,
            toiQ,
            toiTtm,
            toiY,
            provExpQ,
            provExpTtm,
            provExpY,
            preProvProfitQ,
            preProvProfitTtm,
            customerLoansQ,
            customerLoansY,
            customerDepositsQ,
            customerDepositsY,
            loanLossReserveQ,
            loanLossReserveY,

            // Chứng khoán
            brokerageRevQ,
            brokerageRevTtm,
            brokerageRevY,
            marginRevQ,
            marginRevTtm,
            marginRevY,
            fvtplRevQ,
            fvtplRevTtm,
            operExpQ,
            operExpTtm,
            marginLoansQ,
            marginLoansY,
            fvtplAssetsQ,
            fvtplAssetsY,
            investorDepositsQ,

            // Bảo hiểm
            netPremiumQ,
            netPremiumTtm,
            netPremiumY,
            claimsPaidQ,
            claimsPaidTtm,
            claimsPaidY,
            insProfitQ,
            insProfitTtm,
            finRevQ,
            finRevTtm,
            insInvestmentsQ,
            insInvestmentsY,
          })
        } catch {}
      }
    } catch (err) {
      console.warn('Lỗi đọc financial_statements.db:', err)
    } finally {
      try {
        fsDb?.close()
      } catch {}
    }
  }

  // 5. Đánh giá 360 & P/E forward từ stock_evaluations.db
  const evalMap = new Map<string, { score: number | null; rating: string | null }>()
  const evalDbPath = path.join(baseDir, 'data', 'stock_evaluations.db')
  if (fs.existsSync(evalDbPath)) {
    let evalDb: DatabaseSync | null = null
    try {
      evalDb = openReadOnlySqlite(evalDbPath)
      const rows = evalDb
        .prepare('SELECT symbol, score360_total, score360_rating FROM stock_evaluations')
        .all() as any[]
      for (const r of rows) {
        evalMap.set(r.symbol.toUpperCase(), {
          score: r.score360_total,
          rating: r.score360_rating,
        })
      }
    } catch (err) {
      console.warn('Lỗi đọc stock_evaluations.db:', err)
    } finally {
      try {
        evalDb?.close()
      } catch {}
    }
  }

  // 6. Báo cáo phân tích & Hồ sơ doanh nghiệp (KTPL, giá mục tiêu đồng thuận CTCK, upside)
  // Kết hợp reports-snapshot.json (Admin) + company_reports.db (CTCK 12 tháng gần nhất)
  const reportsByTicker = new Map<
    string,
    { count: number; targetPrice: number | null; upside: number | null; bonusWelfareRate: number | null }
  >()
  const reportsPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'reports-snapshot.json')
  if (fs.existsSync(reportsPath)) {
    try {
      const repList = JSON.parse(fs.readFileSync(reportsPath, 'utf-8')) as any[]
      for (const r of repList) {
        const sym = (r.ticker || '').toUpperCase().trim()
        if (!sym) continue
        const existing = reportsByTicker.get(sym) || {
          count: 0,
          targetPrice: null,
          upside: null,
          bonusWelfareRate: null,
        }
        existing.count += 1
        const rawTp = typeof r.targetPrice === 'number' && r.targetPrice > 0 ? r.targetPrice : null
        const tpK = rawTp != null ? (rawTp > 500 ? rawTp / 1000 : rawTp) : null
        if (tpK != null && (existing.targetPrice == null || tpK > existing.targetPrice)) {
          existing.targetPrice = Math.round(tpK * 10) / 10
        }
        if (r.bonusWelfareRate != null && r.bonusWelfareRate !== undefined) {
          existing.bonusWelfareRate = Number(r.bonusWelfareRate)
        }
        reportsByTicker.set(sym, existing)
      }
    } catch (err) {
      console.warn('Lỗi đọc reports-snapshot.json:', err)
    }
  }

  // 6a. Đồng thuận giá mục tiêu & số lượng báo cáo từ company_reports.db (báo cáo CTCK)
  const ctckDbPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'company_reports.db')
  if (fs.existsSync(ctckDbPath)) {
    let ctckDb: DatabaseSync | null = null
    try {
      ctckDb = openReadOnlySqlite(ctckDbPath)
      const dOneYearAgo = new Date()
      dOneYearAgo.setFullYear(dOneYearAgo.getFullYear() - 1)
      const oneYearAgoStr = dOneYearAgo.toISOString().slice(0, 10)

      const ctckRows = ctckDb
        .prepare(
          'SELECT symbol, source, date, target_price FROM company_reports WHERE date >= ? ORDER BY date DESC',
        )
        .all(oneYearAgoStr) as any[]

      // Tính số lượng báo cáo 12T và giá mục tiêu trung bình theo từng CTCK (mỗi CTCK lấy báo cáo mới nhất)
      const ctckAgg = new Map<string, { count: number; bySource: Map<string, number> }>()
      for (const r of ctckRows) {
        const sym = String(r.symbol || '').toUpperCase().trim()
        if (!sym) continue
        let entry = ctckAgg.get(sym)
        if (!entry) {
          entry = { count: 0, bySource: new Map() }
          ctckAgg.set(sym, entry)
        }
        entry.count += 1
        const tp = Number(r.target_price)
        if (Number.isFinite(tp) && tp > 0) {
          const src = String(r.source || 'UNKNOWN').toUpperCase().trim()
          if (!entry.bySource.has(src)) {
            const tpK = tp > 500 ? tp / 1000 : tp
            if (tpK > 0.1 && tpK < 1000) {
              entry.bySource.set(src, tpK)
            }
          }
        }
      }

      for (const [sym, agg] of ctckAgg.entries()) {
        const existing = reportsByTicker.get(sym) || {
          count: 0,
          targetPrice: null,
          upside: null,
          bonusWelfareRate: null,
        }
        existing.count += agg.count
        if (agg.bySource.size > 0) {
          const vals = Array.from(agg.bySource.values())
          const avgTp = vals.reduce((a, b) => a + b, 0) / vals.length
          existing.targetPrice = Math.round(avgTp * 10) / 10
        }
        reportsByTicker.set(sym, existing)
      }
    } catch (err) {
      console.warn('Lỗi đọc company_reports.db:', err)
    } finally {
      try {
        ctckDb?.close()
      } catch {}
    }
  }

  // 6b. Snapshot KTPL từ Nghị quyết ĐHĐCĐ mới nhất (2026) — chuẩn hóa đồng nhất về đơn vị VND
  const agmKtplMap = new Map<string, { ktplRate: number; ktplVnd: number | null; lnstVnd: number | null }>()
  const agmKtplPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'agm_ktpl_snapshot.json')
  if (fs.existsSync(agmKtplPath)) {
    try {
      const agmKtplData = JSON.parse(fs.readFileSync(agmKtplPath, 'utf-8'))
      for (const [sym, info] of Object.entries(agmKtplData as Record<string, any>)) {
        if (info && typeof info.ktplRate === 'number') {
          agmKtplMap.set(sym.toUpperCase(), {
            ktplRate: info.ktplRate,
            ktplVnd: typeof info.ktplVnd === 'number' ? info.ktplVnd : null,
            lnstVnd: typeof info.lnstVnd === 'number' ? info.lnstVnd : null,
          })
        }
      }
    } catch (err) {
      console.warn('Lỗi đọc agm_ktpl_snapshot.json:', err)
    }
  }

  // Chuẩn hóa giá trị KTPL về duy nhất đơn vị VND (khắc phục bảng nghị quyết ghi bằng Triệu / Tỷ VND)
  const normalizeKtplVnd = (
    rawKtpl: number | null | undefined,
    rawLnst: number | null | undefined,
    ktplRate: number | null | undefined,
    npYTy: number | null | undefined,
  ): number | null => {
    if (typeof rawKtpl !== 'number' || !Number.isFinite(rawKtpl) || rawKtpl <= 0) return null
    if (rawKtpl >= 1e7) return Math.round(rawKtpl)
    if (ktplRate === 0 && rawKtpl < 1e6) return null
    if (rawLnst === 100 && typeof ktplRate === 'number' && ktplRate > 0 && Math.abs(rawKtpl - ktplRate) < 0.05) {
      return npYTy && npYTy > 0 ? Math.round(npYTy * 1e9 * (ktplRate / 100)) : null
    }
    if (typeof rawLnst === 'number' && rawLnst > 0 && npYTy && npYTy > 0) {
      const ratio = rawLnst / npYTy
      if (ratio >= 0.1 && ratio <= 15) return Math.round(rawKtpl * 1e9) // Tỷ VND
      if (ratio > 15 && ratio <= 15000) return Math.round(rawKtpl * 1e6) // Triệu VND
      if (ratio > 15000 && ratio <= 1.5e7) return Math.round(rawKtpl * 1e3) // Nghìn VND
    }
    if (typeof rawLnst === 'number' && rawLnst > 0) {
      if (rawLnst < 5000) return Math.round(rawKtpl * 1e9)
      if (rawLnst < 5e8) return Math.round(rawKtpl * 1e6)
    }
    if (npYTy && npYTy > 0 && typeof ktplRate === 'number' && ktplRate > 0) {
      const expectedVnd = npYTy * 1e9 * (ktplRate / 100)
      const candidates = [rawKtpl, rawKtpl * 1e3, rawKtpl * 1e6, rawKtpl * 1e9]
      let best = candidates[0]
      let bestDiff = Infinity
      for (const c of candidates) {
        const diff = Math.abs(Math.log10(c / expectedVnd))
        if (diff < bestDiff) {
          bestDiff = diff
          best = c
        }
      }
      if (bestDiff < 0.7) return Math.round(best)
    }
    return Math.round(rawKtpl * 1e6)
  }

  // 7. Cơ cấu sở hữu từ company_profiles.db (sanitize về [0, 100]%)
  const profileMap = new Map<string, { foreign: number | null; state: number | null }>()
  const profileDbPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'company_profiles.db')
  if (fs.existsSync(profileDbPath)) {
    let profileDb: DatabaseSync | null = null
    try {
      profileDb = openReadOnlySqlite(profileDbPath)
      const rows = profileDb
        .prepare('SELECT symbol, foreign_rate, state_rate FROM company_profiles')
        .all() as any[]
      for (const r of rows) {
        const rawForeign = typeof r.foreign_rate === 'number' && Number.isFinite(r.foreign_rate) ? r.foreign_rate : null
        const rawState = typeof r.state_rate === 'number' && Number.isFinite(r.state_rate) ? r.state_rate : null
        profileMap.set(r.symbol.toUpperCase(), {
          foreign: rawForeign != null && rawForeign >= 0 && rawForeign <= 100 ? Number(rawForeign.toFixed(1)) : null,
          state: rawState != null && rawState > 0 && rawState <= 100 ? Number(rawState.toFixed(1)) : null,
        })
      }
    } catch (err) {
      console.warn('Lỗi đọc company_profiles.db:', err)
    } finally {
      try {
        profileDb?.close()
      } catch {}
    }
  }

  // 7b. Kế hoạch kinh doanh từ business_plans.db (1.530 mã)
  interface PlanMetrics {
    planProfitGrowthY: number | null
    planProfitVsPrevActualY: number | null
    revPlanAchievementY: number | null
    patPlanAchievementY: number | null
  }
  const planMap = new Map<string, PlanMetrics>()
  const bpDbPath = path.join(/*turbopackIgnore: true*/ baseDir, 'data', 'business_plans.db')
  if (fs.existsSync(bpDbPath)) {
    let bpDb: DatabaseSync | null = null
    try {
      bpDb = openReadOnlySqlite(bpDbPath)
      const rows = bpDb
        .prepare('SELECT symbol, plan_data FROM business_plans')
        .all() as any[]
      for (const r of rows) {
        try {
          const data = JSON.parse(r.plan_data)
          if (!Array.isArray(data) || data.length === 0) continue
          const sorted = [...data].sort((a, b) => a.year - b.year)

          const latestYearItem = sorted[sorted.length - 1]
          const prevYearItem = sorted.length >= 2 ? sorted[sorted.length - 2] : null

          let completedYearItem = null
          for (let i = sorted.length - 1; i >= 0; i--) {
            const q0 = sorted[i].quarter?.find((q: any) => q.quarter === 0)
            if (q0 && (q0.isa3_percent != null || q0.isa22_percent != null)) {
              completedYearItem = sorted[i]
              break
            }
          }

          const q0Completed = completedYearItem?.quarter?.find((q: any) => q.quarter === 0)

          let planProfitGrowthY: number | null = null
          if (latestYearItem && prevYearItem && latestYearItem.isa22 && prevYearItem.isa22 && prevYearItem.isa22 > 0) {
            const v = Math.round(((latestYearItem.isa22 - prevYearItem.isa22) / Math.abs(prevYearItem.isa22)) * 1000) / 10
            if (Number.isFinite(v) && v >= -500 && v <= 2000) planProfitGrowthY = v
          }

          let planProfitVsPrevActualY: number | null = null
          const prevActualPat = q0Completed?.isa22_report
          if (latestYearItem && latestYearItem.isa22 && prevActualPat && prevActualPat > 0) {
            const v = Math.round(((latestYearItem.isa22 - prevActualPat) / Math.abs(prevActualPat)) * 1000) / 10
            if (Number.isFinite(v) && v >= -500 && v <= 2000) planProfitVsPrevActualY = v
          }

          let revPlanAchievementY: number | null = null
          if (q0Completed && q0Completed.isa3_percent != null && q0Completed.isa3_percent > 0 && q0Completed.isa3_percent <= 1000) {
            revPlanAchievementY = Math.round(q0Completed.isa3_percent * 10) / 10
          } else if (completedYearItem && completedYearItem.isa3 && q0Completed && q0Completed.isa3_report) {
            const v = Math.round((q0Completed.isa3_report / completedYearItem.isa3) * 1000) / 10
            if (Number.isFinite(v) && v > 0 && v <= 1000) revPlanAchievementY = v
          }

          let patPlanAchievementY: number | null = null
          if (q0Completed && q0Completed.isa22_percent != null && q0Completed.isa22_percent > 0 && q0Completed.isa22_percent <= 1000) {
            patPlanAchievementY = Math.round(q0Completed.isa22_percent * 10) / 10
          } else if (completedYearItem && completedYearItem.isa22 && q0Completed && q0Completed.isa22_report) {
            const v = Math.round((q0Completed.isa22_report / completedYearItem.isa22) * 1000) / 10
            if (Number.isFinite(v) && v > 0 && v <= 1000) patPlanAchievementY = v
          }

          planMap.set(r.symbol.toUpperCase(), {
            planProfitGrowthY,
            planProfitVsPrevActualY,
            revPlanAchievementY,
            patPlanAchievementY,
          })
        } catch {}
      }
    } catch (err) {
      console.warn('Lỗi đọc business_plans.db:', err)
    } finally {
      try {
        bpDb?.close()
      } catch {}
    }
  }

  // 8. Tổng hợp dữ liệu (100% số liệu thật, loại bỏ mã hủy niêm yết / đình chỉ giao dịch)
  const activeRawItems = rawItems.filter((s) => !s?.st || s.st === 'active')
  const enriched: ScreenerStockItem[] = activeRawItems.map((s) => {
    const sym = (s.t || '').toUpperCase().trim()
    const exchange = exchangeMap[sym] || (s.e ? (s.e.toUpperCase() as any) : 'UPCOM')
    const ev = evalMap.get(sym)
    const rep = reportsByTicker.get(sym)
    const prof = profileMap.get(sym)
    const fMetrics = financialMap.get(sym)
    const bp = planMap.get(sym)
    const tech = technicalsMap.get(sym)

    // Thị giá (k VND) & Vốn hóa
    const px = s.px != null && Number.isFinite(Number(s.px)) ? Number(s.px) : null
    const cap = s.cap != null && Number.isFinite(Number(s.cap)) ? Number(s.cap) : null

    // XÁC ĐỊNH CỔ TỨC TIỀN MẶT & CỔ PHIẾU CHÍNH XÁC (Y = Trailing 12M):
    let exactCashDiv = 0
    const divInfo = dividendMap.get(sym)
    if (divInfo) {
      exactCashDiv = divInfo.cashVnd
    } else {
      const dvy = s.dvy != null ? Number(s.dvy) : null
      if (dvy && dvy >= 2025 && s.div != null && Number(s.div) > 0) {
        exactCashDiv = Number(s.div)
      } else {
        exactCashDiv = 0
      }
    }

    // Tính Tỷ suất cổ tức (DY %) chuẩn theo thị giá hiện tại (loại bỏ outlier lỗi giá penny > 100%)
    let exactDy: number | null = 0
    if (exactCashDiv > 0 && px && px > 0) {
      const rawDy = Math.round((exactCashDiv / (px * 1000)) * 1000) / 10
      exactDy = rawDy >= 0 && rawDy <= 100 ? rawDy : null
    }

    // Tỷ suất cổ tức TB 3 năm thực tế từ dividend_history.db
    let dy3yAvg: number | null = null
    if (divInfo && divInfo.cash3yAnnualAvg > 0 && px && px > 0) {
      const rawDy3y = Math.round((divInfo.cash3yAnnualAvg / (px * 1000)) * 1000) / 10
      if (rawDy3y >= 0 && rawDy3y <= 100) dy3yAvg = rawDy3y
    }

    // Biến động giá thực tế (1W, 1M, 3M, 6M, 1Y, 3Y, YTD) — không bịa fallback m1 = w1 * 2.2
    const pc = priceChangesMap[sym]
    const w1 = pc?.change1w ?? (s.w1 != null ? Number(s.w1) : null)
    const m1 = pc?.change1m ?? null
    const m3 = pc?.change3m ?? null
    const m6 = pc?.change6m ?? null
    const y1 = pc?.change1y ?? null
    const y3 = pc?.change3y ?? null
    const ytd = pc?.changeYtd ?? null

    // RSI 14 phiên (Wilder) & Khối lượng TB 20 phiên thực tế từ data/price_history/*.json
    const rsi14 = tech?.rsi14 ?? null
    const vol20d = tech?.volume20d ?? null

    // Định giá & sinh lời thực tế (fallback từ BCTC TTM khi manifest thiếu — khắc phục toàn bộ 13 mã Bảo hiểm)
    const earningsTtm = fMetrics?.npmTtm ?? fMetrics?.npTtm ?? null
    const rawRoe = s.roe != null ? Number(s.roe) : null
    let roe = rawRoe != null && Number.isFinite(rawRoe) && Math.abs(rawRoe) <= 200 ? rawRoe : null
    if (roe == null && earningsTtm != null && fMetrics?.equityQ != null && fMetrics.equityQ > 0) {
      const calcRoe = Math.round((earningsTtm / fMetrics.equityQ) * 1000) / 10
      if (Number.isFinite(calcRoe) && Math.abs(calcRoe) <= 200) roe = calcRoe
    }

    const rawPe = s.pe != null ? Number(s.pe) : null
    let pe = rawPe != null && Number.isFinite(rawPe) && rawPe > 0 && rawPe <= 500 ? rawPe : null
    if (pe == null && rawPe == null && cap != null && cap > 0 && earningsTtm != null && earningsTtm > 0) {
      const calcPe = Math.round((cap / earningsTtm) * 10) / 10
      if (Number.isFinite(calcPe) && calcPe > 0 && calcPe <= 500) pe = calcPe
    }

    const rawPb = s.pb != null ? Number(s.pb) : null
    const pb = rawPb != null && Number.isFinite(rawPb) && rawPb > 0 && rawPb <= 100 ? rawPb : null

    // Phân loại nhóm Tài chính (Ngân hàng / Bảo hiểm) — EV/EBITDA vô nghĩa với Ngân hàng & Bảo hiểm
    const sectorStr = `${s.s || ''} ${s.s2 || ''} ${s.g || ''}`.toLowerCase()
    const nameLower = String(s.n || '').toLowerCase()
    const isPureBank =
      (String(s.s2 || '').toLowerCase() === 'ngân hàng' ||
        String(s.s || '').toLowerCase() === 'ngân hàng') &&
      !nameLower.includes('công ty tài chính')
    const isBankOrIns =
      isPureBank ||
      sectorStr.includes('ngân hàng') ||
      sectorStr.includes('bảo hiểm') ||
      fMetrics?.toiQ != null ||
      fMetrics?.niiQ != null ||
      fMetrics?.netPremiumQ != null

    // Số liệu chuẩn xác 100% từ BCTC thực tế (KHÔNG fallback giả lập)
    const roa = fMetrics?.roa ?? null
    const debtToEquity = fMetrics?.debtToEquity ?? null
    const cashRatio = fMetrics?.cashRatio ?? null
    const capexGrowth = fMetrics?.capexGrowth ?? null
    const netMargin =
      fMetrics?.toiTtm != null && fMetrics.toiTtm > 0 && fMetrics?.npTtm != null
        ? Math.round((fMetrics.npTtm / fMetrics.toiTtm) * 1000) / 10
        : fMetrics?.toiQ != null && fMetrics.toiQ > 0 && fMetrics?.npQ != null
          ? Math.round((fMetrics.npQ / fMetrics.toiQ) * 1000) / 10
          : (fMetrics?.netMargin ?? null)
    const grossMargin = fMetrics?.grossMargin ?? null
    const revGrowthYoY = fMetrics?.revGrowthYoY ?? null
    const profitGrowthYoY = fMetrics?.profitGrowthYoY ?? null

    // Tiềm năng tăng giá (Upside %) luôn tính theo giá thị trường mới nhất
    let upside: number | null = null
    if (rep?.targetPrice && px && px > 0) {
      const rawUp = Math.round(((rep.targetPrice - px) / px) * 1000) / 10
      if (Number.isFinite(rawUp) && rawUp > -90 && rawUp < 500) {
        upside = rawUp
      }
    }

    const agmKtpl = agmKtplMap.get(sym)
    const finalKtplRate = agmKtpl?.ktplRate ?? rep?.bonusWelfareRate ?? null
    const finalKtplVnd = agmKtpl
      ? normalizeKtplVnd(agmKtpl.ktplVnd, agmKtpl.lnstVnd, finalKtplRate, fMetrics?.npY ?? null)
      : null

    // Chỉ tính P/E sau KTPL cho mã có dữ liệu tỷ lệ KTPL xác thực từ ĐHĐCĐ/Báo cáo (tránh gán nhầm P/E gốc)
    const peAdjusted =
      pe != null && pe > 0 && finalKtplRate != null && finalKtplRate >= 0 && finalKtplRate < 100
        ? Math.round((pe / (1 - finalKtplRate / 100)) * 10) / 10
        : null

    // Định giá mở rộng: Doanh thu / cổ phiếu, EV, EV/EBIT, EV/EBITDA (loại trừ EV cho Ngân hàng & Bảo hiểm)
    const shares = px && px > 0 && cap && cap > 0 ? (cap * 1_000_000_000) / (px * 1000) : null

    const spsQ = shares && fMetrics?.revQ ? Math.round((fMetrics.revQ * 1_000_000_000) / shares) : null
    const spsTtm = shares && fMetrics?.revTtm ? Math.round((fMetrics.revTtm * 1_000_000_000) / shares) : null
    const spsY = shares && fMetrics?.revY ? Math.round((fMetrics.revY * 1_000_000_000) / shares) : null

    const netDebtQ = fMetrics?.netDebtQ ?? 0
    const netDebtA = fMetrics?.netDebtA ?? netDebtQ
    const evD = !isBankOrIns && cap != null ? Math.round(cap + netDebtQ) : null
    const evQ = evD
    const evTtm = evD
    const evY = !isBankOrIns && cap != null ? Math.round(cap + netDebtA) : null

    const ebitTtm = fMetrics?.ebitTtm
    const ebitY = fMetrics?.ebitY
    const ebitdaTtm = fMetrics?.ebitdaTtm
    const ebitdaY = fMetrics?.ebitdaY

    const evEbitD = !isBankOrIns && evD != null && ebitTtm && ebitTtm > 0 ? Math.round((evD / ebitTtm) * 10) / 10 : null
    const evEbitTtm = evEbitD
    const evEbitY = !isBankOrIns && evY != null && ebitY && ebitY > 0 ? Math.round((evY / ebitY) * 10) / 10 : null

    const evEbitdaD = !isBankOrIns && evD != null && ebitdaTtm && ebitdaTtm > 0 ? Math.round((evD / ebitdaTtm) * 10) / 10 : null
    const evEbitdaTtm = evEbitdaD
    const evEbitdaY = !isBankOrIns && evY != null && ebitdaY && ebitdaY > 0 ? Math.round((evY / ebitdaY) * 10) / 10 : null

    return {
      ticker: sym,
      name: s.n || sym,
      exchange: exchange === 'HOSE' || exchange === 'HNX' || exchange === 'UPCOM' ? exchange : 'UPCOM',
      sector: s.s || 'Khác',
      industry: s.s2 || s.s || 'Khác',
      icbL1: s.g || 'Khác',
      icbL2: s.s2 || s.s || 'Khác',
      price: px,
      marketCap: cap,
      pe,
      peAdjusted,

      pb,
      roe,
      roa,
      eps: px && pe && pe > 0 ? Math.round((px * 1000) / pe) : null,
      bvps: px && pb && pb > 0 ? Math.round((px * 1000) / pb) : null,
      div: exactCashDiv,
      dy: exactDy,
      stockDivRate: divInfo?.stockPct1y ?? null,
      dy3yAvg,
      change1w: w1,
      change1m: m1,
      change3m: m3,
      change6m: m6,
      change1y: y1,
      change3y: y3,
      changeYtd: ytd,
      rsi14,
      volume20d: vol20d,
      debtToEquity,
      financialDebtToEquity: fMetrics?.financialDebtToEquity ?? null,
      shortTermDebtToCash: fMetrics?.shortTermDebtToCash ?? null,
      interestCoverageQ: fMetrics?.interestCoverageQ ?? null,

      // Khoản mục CĐKT cốt lõi (Tỷ VND)
      totalDebtQ: fMetrics?.totalDebtQ ?? null,
      shortTermDebtQ: fMetrics?.shortTermDebtQ ?? null,
      longTermDebtQ: fMetrics?.longTermDebtQ ?? null,
      cashQ: fMetrics?.cashQ ?? null,
      shortTermInvestQ: fMetrics?.shortTermInvestQ ?? null,
      totalCashQ: fMetrics?.totalCashQ ?? null,
      receivablesQ: fMetrics?.receivablesQ ?? null,
      inventoryQ: fMetrics?.inventoryQ ?? null,
      wipQ: fMetrics?.wipQ ?? null,

      // Khoản mục KQKD cốt lõi (Tỷ VND)
      interestExpenseQ: fMetrics?.interestExpenseQ ?? null,
      finExpenseQ: fMetrics?.finExpenseQ ?? null,

      netMargin,
      grossMargin,
      revGrowthYoY,
      profitGrowthYoY,
      capexGrowth,
      cashRatio,
      ktplRate: finalKtplRate,
      ktplVnd: finalKtplVnd,
      score360: ev?.score ?? null,
      score360Rating: ev?.rating ?? null,
      reportCount: rep?.count || 0,
      targetPrice: rep?.targetPrice ?? null,
      upside,
      foreignRate: prof?.foreign ?? null,
      stateRate: prof?.state ?? null,
      isVN30: VN30_TICKERS.has(sym),
      isPort: Boolean(s.port),

      // Báo cáo tài chính
      revQ: fMetrics?.revQ ?? null,
      revTtm: fMetrics?.revTtm ?? null,
      revY: fMetrics?.revY ?? null,
      cfoInvQ: fMetrics?.cfoInvQ ?? null,
      cfoInvTtm: fMetrics?.cfoInvTtm ?? null,
      cfoInvY: fMetrics?.cfoInvY ?? null,
      cfoOpQ: fMetrics?.cfoOpQ ?? null,
      cfoOpTtm: fMetrics?.cfoOpTtm ?? null,
      cfoOpY: fMetrics?.cfoOpY ?? null,
      cfoFinQ: fMetrics?.cfoFinQ ?? null,
      cfoFinTtm: fMetrics?.cfoFinTtm ?? null,
      cfoFinY: fMetrics?.cfoFinY ?? null,
      npQ: fMetrics?.npQ ?? null,
      npTtm: fMetrics?.npTtm ?? null,
      npY: fMetrics?.npY ?? null,
      npmQ: fMetrics?.npmQ ?? null,
      npmTtm: fMetrics?.npmTtm ?? null,
      npmY: fMetrics?.npmY ?? null,
      ebtQ: fMetrics?.ebtQ ?? null,
      ebtTtm: fMetrics?.ebtTtm ?? null,
      ebtY: fMetrics?.ebtY ?? null,
      liabQ: fMetrics?.liabQ ?? null,
      liabTtm: fMetrics?.liabTtm ?? null,
      liabY: fMetrics?.liabY ?? null,
      assetsQ: fMetrics?.assetsQ ?? null,
      assetsY: fMetrics?.assetsY ?? null,
      equityQ: fMetrics?.equityQ ?? null,
      equityTtm: fMetrics?.equityTtm ?? null,
      equityY: fMetrics?.equityY ?? null,

      // Kế hoạch kinh doanh
      planProfitGrowthY: bp?.planProfitGrowthY ?? null,
      planProfitVsPrevActualY: bp?.planProfitVsPrevActualY ?? null,
      revPlanAchievementY: bp?.revPlanAchievementY ?? null,
      patPlanAchievementY: bp?.patPlanAchievementY ?? null,

      // Định giá mở rộng
      spsQ,
      spsTtm,
      spsY,
      evD,
      evQ,
      evTtm,
      evY,
      evEbitD,
      evEbitTtm,
      evEbitY,
      evEbitdaD,
      evEbitdaTtm,
      evEbitdaY,

      // BCTC Sản xuất & Thương mại (Phi tài chính)
      cogsQ: fMetrics?.cogsQ ?? null,
      cogsTtm: fMetrics?.cogsTtm ?? null,
      cogsY: fMetrics?.cogsY ?? null,
      grossProfitQ: fMetrics?.grossProfitQ ?? null,
      grossProfitTtm: fMetrics?.grossProfitTtm ?? null,
      grossProfitY: fMetrics?.grossProfitY ?? null,
      sellingExpQ: fMetrics?.sellingExpQ ?? null,
      adminExpQ: fMetrics?.adminExpQ ?? null,
      inventoryY: fMetrics?.inventoryY ?? null,
      receivablesY: fMetrics?.receivablesY ?? null,
      wipY: fMetrics?.wipY ?? null,

      // BCTC Ngân hàng (chỉ gán cho nhóm Ngân hàng thuần để tránh CTTC như EVF/TIN làm méo NIM, LDR)
      niiQ: isPureBank ? (fMetrics?.niiQ ?? null) : null,
      niiTtm: isPureBank ? (fMetrics?.niiTtm ?? null) : null,
      niiY: isPureBank ? (fMetrics?.niiY ?? null) : null,
      feeIncomeQ: isPureBank ? (fMetrics?.feeIncomeQ ?? null) : null,
      feeIncomeTtm: isPureBank ? (fMetrics?.feeIncomeTtm ?? null) : null,
      feeIncomeY: isPureBank ? (fMetrics?.feeIncomeY ?? null) : null,
      toiQ: isPureBank ? (fMetrics?.toiQ ?? null) : null,
      toiTtm: isPureBank ? (fMetrics?.toiTtm ?? null) : null,
      toiY: isPureBank ? (fMetrics?.toiY ?? null) : null,
      provExpQ: isPureBank ? (fMetrics?.provExpQ ?? null) : null,
      provExpTtm: isPureBank ? (fMetrics?.provExpTtm ?? null) : null,
      provExpY: isPureBank ? (fMetrics?.provExpY ?? null) : null,
      preProvProfitQ: isPureBank ? (fMetrics?.preProvProfitQ ?? null) : null,
      preProvProfitTtm: isPureBank ? (fMetrics?.preProvProfitTtm ?? null) : null,
      customerLoansQ: isPureBank ? (fMetrics?.customerLoansQ ?? null) : null,
      customerLoansY: isPureBank ? (fMetrics?.customerLoansY ?? null) : null,
      customerDepositsQ: isPureBank ? (fMetrics?.customerDepositsQ ?? null) : null,
      customerDepositsY: isPureBank ? (fMetrics?.customerDepositsY ?? null) : null,
      loanLossReserveQ: isPureBank ? (fMetrics?.loanLossReserveQ ?? null) : null,
      loanLossReserveY: isPureBank ? (fMetrics?.loanLossReserveY ?? null) : null,

      // BCTC Chứng khoán
      brokerageRevQ: fMetrics?.brokerageRevQ ?? null,
      brokerageRevTtm: fMetrics?.brokerageRevTtm ?? null,
      brokerageRevY: fMetrics?.brokerageRevY ?? null,
      marginRevQ: fMetrics?.marginRevQ ?? null,
      marginRevTtm: fMetrics?.marginRevTtm ?? null,
      marginRevY: fMetrics?.marginRevY ?? null,
      fvtplRevQ: fMetrics?.fvtplRevQ ?? null,
      fvtplRevTtm: fMetrics?.fvtplRevTtm ?? null,
      operExpQ: fMetrics?.operExpQ ?? null,
      operExpTtm: fMetrics?.operExpTtm ?? null,
      marginLoansQ: fMetrics?.marginLoansQ ?? null,
      marginLoansY: fMetrics?.marginLoansY ?? null,
      fvtplAssetsQ: fMetrics?.fvtplAssetsQ ?? null,
      fvtplAssetsY: fMetrics?.fvtplAssetsY ?? null,
      investorDepositsQ: fMetrics?.investorDepositsQ ?? null,

      // BCTC Bảo hiểm
      netPremiumQ: fMetrics?.netPremiumQ ?? null,
      netPremiumTtm: fMetrics?.netPremiumTtm ?? null,
      netPremiumY: fMetrics?.netPremiumY ?? null,
      claimsPaidQ: fMetrics?.claimsPaidQ ?? null,
      claimsPaidTtm: fMetrics?.claimsPaidTtm ?? null,
      claimsPaidY: fMetrics?.claimsPaidY ?? null,
      insProfitQ: fMetrics?.insProfitQ ?? null,
      insProfitTtm: fMetrics?.insProfitTtm ?? null,
      finRevQ: fMetrics?.finRevQ ?? null,
      finRevTtm: fMetrics?.finRevTtm ?? null,
      insInvestmentsQ: fMetrics?.insInvestmentsQ ?? null,
      insInvestmentsY: fMetrics?.insInvestmentsY ?? null,
    }
  })

  const finalEnriched = attachCrossTabSignalsToScreener(enriched, baseDir)
  cachedScreenerStocks = finalEnriched
  cachedSourceSignature = nextSignature
  lastStatCheckTime = now
  return finalEnriched
}
