// ─────────────────────────────────────────────────────────────────────────────
// lib/nghien-cuu-ai-classic-engine.ts
// PROPRIETARY SERVER-SIDE BLACK-BOX SCORING ENGINE (QUY TRÌNH CŨ — V1: 3 ĐỘNG CƠ LÃI KÉP)
// Chạy hoàn toàn trên VPS — KHÔNG bao giờ xuất công thức, trọng số SOTP,
// trần R_SOTP hay hệ số bóc tách P/E lõi ra ngoài cho client AI.
// ─────────────────────────────────────────────────────────────────────────────

export type ClassicKRoicTier =
  | 'HIGH_GROWTH'      // ROE/ROIC > 20%, tăng trưởng lợi nhuận 2 chữ số
  | 'SOLID_COMPOUNDER' // ROIC 12%–20%, tài sản tạo dòng tiền vững chắc
  | 'LOW_IDLE_CASH'    // Giữ tiền gửi lãi thấp / đầu tư kém hiệu quả

export interface ClassicBlackBoxInput {
  symbol: string
  /** Thị giá hiện tại (nghìn VNĐ/cp, VD: 28.5 = 28.500đ) */
  currentPriceK: number
  /** Số lượng cổ phiếu đang lưu hành hiện tại (triệu CP) */
  currentSharesMillion: number
  /** Cổ tức tiền mặt dự kiến hàng năm (VNĐ/cp hoặc nghìn VNĐ/cp) */
  annualCashDividendVnd: number
  /** LNST Hợp nhất dự phóng hàng năm (tỷ VNĐ) — dùng tính Earnings Yield thực tế */
  projectedNetProfitBillion: number
  /** LNST cốt lõi dự phóng (đã trừ lãi tiền gửi ròng, tỷ VNĐ) — dùng tính P/E Lõi thực tế */
  coreNetProfitExInterestBillion?: number
  /** Phân nhóm hiệu quả tái đầu tư lợi nhuận giữ lại */
  kRoicTier: ClassicKRoicTier
  /** Giá trị K_ROIC đề xuất (0.50 – 1.20, tùy chọn; server sẽ kiểm soát theo khung phân nhóm) */
  proposedKRoic?: number
  /** Tiền mặt ròng Net Cash (tỷ VNĐ; số âm = Net Debt) */
  netCashBillion: number
  /** Giá trị thị trường / hợp lý công ty liên kết & đầu tư thanh khoản trả cổ tức đều (tỷ VNĐ) */
  liquidAssociatesBillion?: number
  /** Net RNAV quỹ đất dự án chờ khai thác (đã trừ nghĩa vụ nộp NSNN & GPMB, tỷ VNĐ) */
  pendingLandNetRnavBillion?: number
  /** Giá trị SOTP Chuẩn hóa toàn doanh nghiệp (đã nhân W_catalyst, tỷ VNĐ) */
  sotpNormalizedBillion?: number
  /** Giá trị SOTP Chuẩn hóa trên mỗi cổ phiếu (nghìn VNĐ/cp) */
  sotpNormalizedPerShareK?: number
  /** Giá trị RNAV Cơ sở toàn diện mở khóa 100% (trên mỗi cổ phiếu, nghìn VNĐ/cp, tùy chọn) */
  fullRnavPerShareK?: number
  /** Hệ số Quản trị & Chất lượng G-Score (0.00 – 1.20; người dùng tự đánh giá cá nhân, mặc định 1.00) */
  gScore?: number
  /** Ghi chú ngắn lý do chọn G-Score (tùy chọn) */
  governanceNote?: string
  /** Ngày giao dịch của thị giá (hiển thị) */
  priceDateLabel?: string | null
}

export interface ClassicScenarioMetrics {
  level: 1 | 2 | 3
  label: string
  cagrPct: number
  score: number
  compound100m1Y: number
  compound100m3Y: number
  compound100m5Y: number
}

export interface ClassicActionVerdict {
  code: 'CONVICTION_BUY' | 'BUY_ACCUMULATE' | 'WATCH_SMALL' | 'AVOID'
  actionLabel: string
  maxAllocation: string
  strategyNote: string
}

export interface ClassicGScoreRow {
  gScore: number
  label: string
  defensiveScore: number
  officialScore: number
  buyPrice150K: number | null
  buyPrice200K: number | null
  action: string
}

export interface ClassicBlackBoxResult {
  symbol: string
  currentPriceK: number
  priceDateLabel: string | null
  currentSharesMillion: number
  marketCapBillion: number

  // Định giá chuẩn hóa (Trụ cột 4)
  coreMarketCapBillion: number
  corePe: number | null
  isNegativeCorePe: boolean
  sotpNormalizedPerShareK: number
  fullRnavPerShareK: number
  priceToSotpRatio: number | null
  sotpUpsidePct: number | null

  // 3 Động cơ & G-Score (đã tính sẵn)
  dividendPerShareK: number
  ownerEpsK: number
  yDivPct: number
  earningsYieldPct: number
  yRetPct: number
  kRoic: number
  reinvestPct: number
  rSotpPct: number
  gScore: number
  governanceNote: string

  // 3 Cấp độ điểm
  level1: ClassicScenarioMetrics
  level2: ClassicScenarioMetrics
  level3: ClassicScenarioMetrics

  // Mốc giá hành động & khuyến nghị
  buyPrice150K: number | null
  buyPrice200K: number | null
  verdict: ClassicActionVerdict
  sensitivityTable: ClassicGScoreRow[]
  auditNotes: string[]
}

// ── Hằng số bí mật (CHỈ nằm trên VPS server, không xuất ra MCP output) ──

const K_ROIC_BOUNDS: Record<ClassicKRoicTier, { defaultVal: number; min: number; max: number }> = {
  HIGH_GROWTH: { defaultVal: 1.1, min: 1.05, max: 1.2 },
  SOLID_COMPOUNDER: { defaultVal: 0.92, min: 0.85, max: 1.0 },
  LOW_IDLE_CASH: { defaultVal: 0.65, min: 0.5, max: 0.75 },
}

const SOTP_WEIGHT_OFFICIAL = 0.15
const SOTP_CAP_PCT = 8.0
const SOTP_WEIGHT_FULL_UNLOCK = 0.5
const SOTP_FULL_UNLOCK_CAP_PCT = 20.0
const CORE_EX_ASSOCIATE_WEIGHT = 0.7
const CORE_EX_PENDING_LAND_WEIGHT = 0.3

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function normalizePriceK(raw: number): number {
  if (!isFinite(raw) || raw <= 0) return 0
  return raw > 500 ? raw / 1000 : raw
}

function normalizeDividendK(raw: number): number {
  if (!isFinite(raw) || raw <= 0) return 0
  // VD: 1500 -> 1.5 (k VNĐ/cp); 1.5 -> 1.5 (k VNĐ/cp)
  return raw > 30 ? raw / 1000 : raw
}

/**
 * Khuyến nghị & Tỷ trọng phân bổ vốn theo đúng ngưỡng Quy trình cũ (V1):
 *  - <= 100 điểm: LOẠI BỎ (gửi tiết kiệm tối ưu hơn)
 *  - 101 – 150 điểm: THEO DÕI / TỶ TRỌNG NHỎ
 *  - 151 – 200 điểm: ĐẦU TƯ TÍCH SẢN KHÁ
 *  - > 200 điểm: CƠ HỘI TRỌNG ĐIỂM (CONVICTION BUY)
 */
export function evaluateClassicAction(score: number, gScore: number): ClassicActionVerdict {
  if (gScore <= 0) {
    return {
      code: 'AVOID',
      actionLabel: 'LOẠI BỎ (G-Score = 0)',
      maxAllocation: '0%',
      strategyNote: 'Vi phạm vòng lọc quản trị / bảo toàn vốn; loại bỏ khỏi danh mục.',
    }
  }
  if (score <= 100) {
    return {
      code: 'AVOID',
      actionLabel: 'LOẠI BỎ',
      maxAllocation: '0%',
      strategyNote: 'CAGR kỳ vọng ≤ 10%/năm; gửi tiết kiệm ngân hàng tối ưu hơn.',
    }
  }
  if (score <= 150) {
    return {
      code: 'WATCH_SMALL',
      actionLabel: 'THEO DÕI / TỶ TRỌNG NHỎ',
      maxAllocation: 'Tối đa 5% – 7%',
      strategyNote: 'Biên an toàn chưa đủ lớn so với rủi ro cổ phiếu; theo dõi hoặc thăm dò tỷ trọng nhỏ.',
    }
  }
  if (score <= 200) {
    return {
      code: 'BUY_ACCUMULATE',
      actionLabel: 'ĐẦU TƯ TÍCH SẢN KHÁ',
      maxAllocation: '10% – 15%',
      strategyNote: 'Hiệu suất kỳ vọng gấp 1,5 – 2,0 lần gửi tiết kiệm; phù hợp tích sản.',
    }
  }
  return {
    code: 'CONVICTION_BUY',
    actionLabel: 'CƠ HỘI TRỌNG ĐIỂM (CONVICTION BUY)',
    maxAllocation: '15% – 25%',
    strategyNote: 'Siêu rẻ về cả dòng tiền lẫn tài sản ngầm; ưu tiên phân bổ tỷ trọng vốn lớn.',
  }
}

function evalClassicScoreAtPrice(
  priceK: number,
  dividendPerShareK: number,
  ownerEpsK: number,
  kRoic: number,
  sotpPerShareK: number,
  gScore: number
): number {
  const safeP = Math.max(0.01, priceK)
  const yDiv = (dividendPerShareK / safeP) * 100
  const ey = (ownerEpsK / safeP) * 100
  const yRet = Math.max(0, ey - yDiv)
  const reinvest = yRet * kRoic
  let rSotp = 0
  if (sotpPerShareK > safeP) {
    const gap = (Math.pow(sotpPerShareK / safeP, 0.2) - 1) * 100
    rSotp = Math.min(SOTP_CAP_PCT, Math.max(0, gap * SOTP_WEIGHT_OFFICIAL))
  }
  return (yDiv + reinvest + rSotp) * gScore * 10
}

/**
 * Tìm ngược mức giá P* (k VNĐ/cp) để cổ phiếu đạt đúng targetScore theo công thức 3 động cơ V1
 */
export function solveClassicTargetPrice(
  dividendPerShareK: number,
  ownerEpsK: number,
  kRoic: number,
  sotpPerShareK: number,
  gScore: number,
  targetScore: number,
  referencePriceK: number
): number | null {
  if (gScore <= 0 || targetScore <= 0) return null
  if (dividendPerShareK <= 0 && ownerEpsK <= 0 && sotpPerShareK <= 0) return null

  let lo = 0.1
  let hi = Math.max(referencePriceK * 10, sotpPerShareK * 5, 500)
  let guard = 0
  while (
    evalClassicScoreAtPrice(hi, dividendPerShareK, ownerEpsK, kRoic, sotpPerShareK, gScore) >
      targetScore &&
    guard < 12
  ) {
    hi *= 2
    guard++
  }

  if (
    evalClassicScoreAtPrice(lo, dividendPerShareK, ownerEpsK, kRoic, sotpPerShareK, gScore) <
    targetScore
  ) {
    return null
  }

  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (
      evalClassicScoreAtPrice(mid, dividendPerShareK, ownerEpsK, kRoic, sotpPerShareK, gScore) >=
      targetScore
    ) {
      lo = mid
    } else {
      hi = mid
    }
  }

  return round2((lo + hi) / 2)
}

function buildClassicScenario(
  level: 1 | 2 | 3,
  label: string,
  cagrPct: number
): ClassicScenarioMetrics {
  const safeCagr = isFinite(cagrPct) ? cagrPct : 0
  const r = safeCagr / 100
  return {
    level,
    label,
    cagrPct: round2(safeCagr),
    score: round1(safeCagr * 10),
    compound100m1Y: round1(100 * Math.pow(1 + r, 1)),
    compound100m3Y: round1(100 * Math.pow(1 + r, 3)),
    compound100m5Y: round1(100 * Math.pow(1 + r, 5)),
  }
}

/**
 * Chạy động cơ hộp đen Quy trình cũ (V1 — 3 Động cơ Lãi kép) trên VPS
 */
export function runClassicBlackBoxEngine(input: ClassicBlackBoxInput): ClassicBlackBoxResult {
  const sym = input.symbol.toUpperCase().trim()
  const currentPriceK = normalizePriceK(Number(input.currentPriceK))
  const currentSharesMillion = Number(input.currentSharesMillion)

  if (!isFinite(currentPriceK) || currentPriceK <= 0) {
    throw new Error('Thị giá hiện tại (currentPriceK) phải lớn hơn 0.')
  }
  if (!isFinite(currentSharesMillion) || currentSharesMillion <= 0) {
    throw new Error('Số lượng cổ phiếu lưu hành (currentSharesMillion) phải lớn hơn 0.')
  }

  const marketCapBillion = round1(currentPriceK * currentSharesMillion)
  const auditNotes: string[] = []

  // 1. Tính P/E Lõi Thực Tế (Trụ cột 4)
  const netCash = isFinite(Number(input.netCashBillion)) ? Number(input.netCashBillion) : 0
  const assoc = Math.max(0, Number(input.liquidAssociatesBillion || 0))
  const pendingLand = Math.max(0, Number(input.pendingLandNetRnavBillion || 0))
  const coreMarketCapBillion = round1(
    marketCapBillion -
      netCash -
      CORE_EX_ASSOCIATE_WEIGHT * assoc -
      CORE_EX_PENDING_LAND_WEIGHT * pendingLand
  )
  const coreNpatExInt =
    input.coreNetProfitExInterestBillion != null && isFinite(input.coreNetProfitExInterestBillion)
      ? Number(input.coreNetProfitExInterestBillion)
      : Number(input.projectedNetProfitBillion || 0)
  const isNegativeCorePe = coreMarketCapBillion < 0
  const corePe =
    coreNpatExInt > 0 ? round2(coreMarketCapBillion / coreNpatExInt) : null

  // 2. Xác định SOTP Chuẩn hóa & RNAV Cơ sở trên 1 cổ phiếu
  let sotpNormalizedPerShareK = 0
  if (input.sotpNormalizedPerShareK != null && input.sotpNormalizedPerShareK > 0) {
    sotpNormalizedPerShareK = normalizePriceK(input.sotpNormalizedPerShareK)
  } else if (input.sotpNormalizedBillion != null && input.sotpNormalizedBillion > 0) {
    sotpNormalizedPerShareK = input.sotpNormalizedBillion / currentSharesMillion
  } else {
    sotpNormalizedPerShareK = currentPriceK
    auditNotes.push('Chưa khai báo SOTP Chuẩn hóa riêng; tạm tính bằng thị giá hiện tại.')
  }
  sotpNormalizedPerShareK = round2(sotpNormalizedPerShareK)

  const fullRnavPerShareK =
    input.fullRnavPerShareK != null && input.fullRnavPerShareK > 0
      ? round2(Math.max(sotpNormalizedPerShareK, normalizePriceK(input.fullRnavPerShareK)))
      : sotpNormalizedPerShareK

  const priceToSotpRatio =
    sotpNormalizedPerShareK > 0 ? round2(currentPriceK / sotpNormalizedPerShareK) : null
  const sotpUpsidePct =
    sotpNormalizedPerShareK > 0
      ? round1(((sotpNormalizedPerShareK - currentPriceK) / currentPriceK) * 100)
      : null

  // 3. Khóa kỷ luật K_ROIC theo phân nhóm
  const kBounds = K_ROIC_BOUNDS[input.kRoicTier] || K_ROIC_BOUNDS.SOLID_COMPOUNDER
  let kRoic =
    input.proposedKRoic != null && isFinite(input.proposedKRoic) && input.proposedKRoic > 0
      ? Number(input.proposedKRoic)
      : kBounds.defaultVal
  if (kRoic > kBounds.max) {
    kRoic = kBounds.max
    auditNotes.push(`Hệ số hiệu quả tái đầu tư đã được chuẩn hóa về biên trên phù hợp nhóm doanh nghiệp.`)
  } else if (kRoic < kBounds.min) {
    kRoic = kBounds.min
  }
  kRoic = round2(kRoic)

  // 4. Tính 3 Động cơ tạo lãi kép
  const dividendPerShareK = round2(normalizeDividendK(Number(input.annualCashDividendVnd || 0)))
  const netProfit = Math.max(0, Number(input.projectedNetProfitBillion || 0))
  const ownerEpsK = round2(netProfit / currentSharesMillion)

  const yDivPct = (dividendPerShareK / currentPriceK) * 100
  const earningsYieldPct = (ownerEpsK / currentPriceK) * 100
  const yRetPct = Math.max(0, earningsYieldPct - yDivPct)
  const reinvestPct = yRetPct * kRoic

  let rSotpPct = 0
  if (sotpNormalizedPerShareK > currentPriceK) {
    const gapPct = (Math.pow(sotpNormalizedPerShareK / currentPriceK, 0.2) - 1) * 100
    rSotpPct = Math.min(SOTP_CAP_PCT, Math.max(0, gapPct * SOTP_WEIGHT_OFFICIAL))
  }

  let rSotpFullPct = rSotpPct
  if (fullRnavPerShareK > currentPriceK) {
    const gapFullPct = (Math.pow(fullRnavPerShareK / currentPriceK, 0.2) - 1) * 100
    rSotpFullPct = Math.min(
      SOTP_FULL_UNLOCK_CAP_PCT,
      Math.max(rSotpPct, gapFullPct * SOTP_WEIGHT_FULL_UNLOCK)
    )
  }

  // 5. G-Score cá nhân (0.00 – 1.20)
  const gScoreRaw =
    input.gScore != null && isFinite(input.gScore) ? Number(input.gScore) : 1.0
  const gScore = round2(Math.max(0, Math.min(1.2, gScoreRaw)))

  const cagrL1 = (yDivPct + reinvestPct) * gScore
  const cagrL2 = (yDivPct + reinvestPct + rSotpPct) * gScore
  const cagrL3 = (yDivPct + reinvestPct + rSotpFullPct) * gScore

  const level1 = buildClassicScenario(
    1,
    `1. ${sym} — Cấp độ Phòng thủ Tuyệt đối (Core Only)`,
    cagrL1
  )
  const level2 = buildClassicScenario(
    2,
    `2. ${sym} — Cấp độ Chuẩn hóa Thực tế (ĐIỂM XẾP HẠNG CHÍNH THỨC)`,
    cagrL2
  )
  const level3 = buildClassicScenario(
    3,
    `3. ${sym} — Cấp độ Mở khóa Toàn diện (RNAV Cơ sở)`,
    cagrL3
  )

  // 6. Ngưỡng giá hành động & Bảng nhạy G-Score
  const buyPrice150K = solveClassicTargetPrice(
    dividendPerShareK,
    ownerEpsK,
    kRoic,
    sotpNormalizedPerShareK,
    gScore,
    150,
    currentPriceK
  )
  const buyPrice200K = solveClassicTargetPrice(
    dividendPerShareK,
    ownerEpsK,
    kRoic,
    sotpNormalizedPerShareK,
    gScore,
    200,
    currentPriceK
  )
  const verdict = evaluateClassicAction(level2.score, gScore)

  const gTiers = [
    { g: 0.7, label: 'G = 0,70 (Thận trọng / Quản trị yếu)' },
    { g: 0.85, label: 'G = 0,85 (Khá / Điểm trừ nhẹ)' },
    { g: 1.0, label: 'G = 1,00 (Minh bạch / Chuẩn mực)' },
    { g: 1.15, label: 'G = 1,15 (Xuất sắc / Đồng hành)' },
  ]
  const sensitivityTable: ClassicGScoreRow[] = gTiers.map(({ g, label }) => {
    const defS = round1((yDivPct + reinvestPct) * g * 10)
    const offS = round1((yDivPct + reinvestPct + rSotpPct) * g * 10)
    return {
      gScore: g,
      label,
      defensiveScore: defS,
      officialScore: offS,
      buyPrice150K: solveClassicTargetPrice(
        dividendPerShareK,
        ownerEpsK,
        kRoic,
        sotpNormalizedPerShareK,
        g,
        150,
        currentPriceK
      ),
      buyPrice200K: solveClassicTargetPrice(
        dividendPerShareK,
        ownerEpsK,
        kRoic,
        sotpNormalizedPerShareK,
        g,
        200,
        currentPriceK
      ),
      action: evaluateClassicAction(offS, g).actionLabel,
    }
  })

  return {
    symbol: sym,
    currentPriceK: round2(currentPriceK),
    priceDateLabel: input.priceDateLabel ?? null,
    currentSharesMillion: round2(currentSharesMillion),
    marketCapBillion,
    coreMarketCapBillion,
    corePe,
    isNegativeCorePe,
    sotpNormalizedPerShareK,
    fullRnavPerShareK,
    priceToSotpRatio,
    sotpUpsidePct,
    dividendPerShareK,
    ownerEpsK,
    yDivPct: round2(yDivPct),
    earningsYieldPct: round2(earningsYieldPct),
    yRetPct: round2(yRetPct),
    kRoic,
    reinvestPct: round2(reinvestPct),
    rSotpPct: round2(rSotpPct),
    gScore,
    governanceNote: (input.governanceNote || '').trim(),
    level1,
    level2,
    level3,
    buyPrice150K,
    buyPrice200K,
    verdict,
    sensitivityTable,
    auditNotes,
  }
}

function fmtVnd(priceK: number | null): string {
  if (priceK == null || !isFinite(priceK)) return '—'
  return `${Math.round(priceK * 1000).toLocaleString('vi-VN')} đ/cp`
}

function fmtNumVn(val: number, decimals = 1): string {
  return val.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

/**
 * Kết xuất Bảng kết quả chuẩn Quy trình cũ (V1) — KHÔNG lộ công thức/trọng số nội bộ
 */
export function formatClassicBlackBoxMarkdown(res: ClassicBlackBoxResult): string {
  const lines: string[] = []
  const priceDateStr = res.priceDateLabel ? ` (${res.priceDateLabel})` : ''
  const corePeStr = res.isNegativeCorePe
    ? `**Âm (${res.corePe != null ? `${fmtNumVn(res.corePe, 2)}x` : 'Vốn hóa lõi < 0'})** — *Mua cổ phiếu được tặng kèm mảng lõi + tiền/tài sản dư*`
    : res.corePe != null
      ? `**${fmtNumVn(res.corePe, 2)}x**`
      : '—'

  lines.push(`# 🎯 KẾT QUẢ CHẤM ĐIỂM ĐỊNH GIÁ ĐỘC QUYỀN DULIEUDAUTU.COM: ${res.symbol}`)
  lines.push(`*Tính toán trực tiếp bởi Hệ thống Định giá Lãi kép Độc quyền dulieudautu.com (Mốc chuẩn: Gửi tiết kiệm lãi kép 10,0%/năm = 100 điểm)*\n`)

  lines.push(`## 📌 TÓM TẮT ĐIỂM SỐ & KHUYẾN NGHỊ`)
  lines.push(
    `- **Thị giá tham chiếu${priceDateStr}:** **${fmtVnd(res.currentPriceK)}** | **Vốn hóa:** **${Math.round(res.marketCapBillion).toLocaleString('vi-VN')} tỷ VNĐ** (${fmtNumVn(res.currentSharesMillion, 2)} triệu CP)`
  )
  lines.push(
    `- **P/E Lõi Thực Tế (Ex-Cash & Tài sản ẩn):** ${corePeStr} | **Vốn hóa Lõi:** ${Math.round(res.coreMarketCapBillion).toLocaleString('vi-VN')} tỷ VNĐ`
  )
  lines.push(
    `- **SOTP Chuẩn hóa:** **${fmtVnd(res.sotpNormalizedPerShareK)}**${res.priceToSotpRatio != null ? ` (Giá / SOTP = **${fmtNumVn(res.priceToSotpRatio, 2)}x**` : ''}${res.sotpUpsidePct != null ? `, Upside **${res.sotpUpsidePct >= 0 ? '+' : ''}${fmtNumVn(res.sotpUpsidePct, 1)}%**)` : res.priceToSotpRatio != null ? ')' : ''}`
  )
  lines.push(
    `- **Tỷ suất cổ tức tiền mặt:** **${fmtNumVn(res.yDivPct, 2)}%/năm** | **\`G-Score\` áp dụng:** **${fmtNumVn(res.gScore, 2)}**${res.governanceNote ? ` *(${res.governanceNote})*` : ''}`
  )
  lines.push(
    `- **🏆 ĐIỂM XẾP HẠNG CHUẨN HÓA (Cấp độ 2):** **${fmtNumVn(res.level2.score, 1)} ĐIỂM** (CAGR **${fmtNumVn(res.level2.cagrPct, 2)}%/năm**)`
  )
  lines.push(
    `- **Điểm Phòng thủ Tuyệt đối (Cấp 1):** **${fmtNumVn(res.level1.score, 1)} điểm** | **Điểm Mở khóa Toàn diện (Cấp 3):** **${fmtNumVn(res.level3.score, 1)} điểm**`
  )
  lines.push(
    `- **Vùng giá hành động (theo \`G-Score\` ${fmtNumVn(res.gScore, 2)}):** Tích sản khá (**≥150đ**): **≤ ${fmtVnd(res.buyPrice150K)}** | Trọng điểm (**>200đ**): **≤ ${fmtVnd(res.buyPrice200K)}**`
  )
  lines.push(
    `- **➡️ KHUYẾN NGHỊ:** **${res.verdict.actionLabel}** | **Tỷ trọng vốn khuyến nghị:** **${res.verdict.maxAllocation}**`
  )
  lines.push(`  - *${res.verdict.strategyNote}*`)

  // Bảng quy đổi nhanh G-Score (để khách tự điều chỉnh theo nhận định cá nhân)
  lines.push(`\n### 🛡️ BẢNG QUY ĐỔI NHANH THEO \`G-SCORE\` CÁ NHÂN`)
  lines.push(
    `| Mức \`G-Score\` | Điểm Phòng Thủ (C1) | Điểm Chuẩn Hóa (C2) | Giá Tích Sản (150đ) | Giá Trọng Điểm (200đ) | Khuyến Nghị |`
  )
  lines.push(`|:---|---:|---:|---:|---:|:---|`)
  for (const row of res.sensitivityTable) {
    const mark = Math.abs(row.gScore - res.gScore) < 0.03 ? ' ◄' : ''
    lines.push(
      `| **${row.label}${mark}** | ${fmtNumVn(row.defensiveScore, 1)}đ | **${fmtNumVn(row.officialScore, 1)}đ** | ${fmtVnd(row.buyPrice150K)} | ${fmtVnd(row.buyPrice200K)} | ${row.action} |`
    )
  }

  // Bảng Tổng Hợp Duy Nhất bắt buộc cuối bài
  lines.push(
    `\n### 💰 MÔ PHỎNG LÃI KÉP 100 TRIỆU ĐỒNG TRONG 5 NĂM (GỬI TIẾT KIỆM VS. ĐẦU TƯ ${res.symbol})`
  )
  lines.push(
    `| Kịch Bản | Sau 1 Năm | Sau 3 Năm | Sau 5 Năm | CAGR 5 Năm | Điểm Quy Chuẩn | Ghi Chú |`
  )
  lines.push(`|:---|---:|---:|---:|---:|---:|:---|`)
  lines.push(
    `| **0. Gửi Tiết kiệm 10%/năm (Đáo hạn gộp gốc + lãi)** | 110,0 tr | 133,1 tr | 161,1 tr | 10,00%/năm | **100,0 ĐIỂM** | Mốc chuẩn so sánh |`
  )
  lines.push(
    `| **${res.level1.label}** | ${fmtNumVn(res.level1.compound100m1Y, 1)} tr | ${fmtNumVn(res.level1.compound100m3Y, 1)} tr | ${fmtNumVn(res.level1.compound100m5Y, 1)} tr | ${fmtNumVn(res.level1.cagrPct, 2)}%/năm | **${fmtNumVn(res.level1.score, 1)} ĐIỂM** | Cổ tức + nội sinh, 0đ tài sản ẩn |`
  )
  lines.push(
    `| **${res.level2.label}** | ${fmtNumVn(res.level2.compound100m1Y, 1)} tr | ${fmtNumVn(res.level2.compound100m3Y, 1)} tr | ${fmtNumVn(res.level2.compound100m5Y, 1)} tr | ${fmtNumVn(res.level2.cagrPct, 2)}%/năm | **${fmtNumVn(res.level2.score, 1)} ĐIỂM** | CHÍNH THỨC · SOTP ${fmtVnd(res.sotpNormalizedPerShareK)} |`
  )
  lines.push(
    `| **${res.level3.label}** | ${fmtNumVn(res.level3.compound100m1Y, 1)} tr | ${fmtNumVn(res.level3.compound100m3Y, 1)} tr | ${fmtNumVn(res.level3.compound100m5Y, 1)} tr | ${fmtNumVn(res.level3.cagrPct, 2)}%/năm | **${fmtNumVn(res.level3.score, 1)} ĐIỂM** | Hội tụ RNAV ${fmtVnd(res.fullRnavPerShareK)} |`
  )

  if (res.auditNotes.length > 0) {
    lines.push(`\n> **Ghi chú kiểm định tự động từ hệ thống:**`)
    for (const note of res.auditNotes) {
      lines.push(`> - ${note}`)
    }
  }

  lines.push(
    `\n*(Gợi ý cho AI trình bày: Giữ nguyên chính xác mọi điểm số, P/E Lõi, Giá/SOTP, mốc giá 150đ/200đ và Bảng Mô phỏng 100 triệu đồng trên khi trả lời nhà đầu tư; kết hợp với phân tích 5 trụ cột từ BCTC/BCTN/AGM để tạo báo cáo hoàn chỉnh.)*`
  )

  return lines.join('\n')
}
