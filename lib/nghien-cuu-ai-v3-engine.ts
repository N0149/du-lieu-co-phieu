// ─────────────────────────────────────────────────────────────────────────────
// lib/nghien-cuu-ai-v3-engine.ts
// PROPRIETARY SERVER-SIDE BLACK-BOX SCORING ENGINE (V3.0)
// Chạy hoàn toàn trên VPS — KHÔNG bao giờ xuất công thức, trần P/E ngành,
// mức chiết khấu Cash Drag hay bộ luật định giá ra ngoài cho client AI.
// ─────────────────────────────────────────────────────────────────────────────

export type V3BusinessProfile =
  | 'SUPER_GROWTH'
  | 'QUALITY_GROWTH_DEFENSIVE'
  | 'SLOW_GROWTH_DIVIDEND'
  | 'CYCLICAL_TURNAROUND'

export type V3GovernanceTier =
  | 'KNOCKOUT'
  | 'WEAK_FLAWS'
  | 'GOOD_AVERAGE'
  | 'EXCELLENT'

export type V3CashDragSeverity = 'NONE' | 'MODERATE' | 'SEVERE'

export type V3GScore = 0 | 0.7 | 0.85 | 1.0

export interface V3BlackBoxInput {
  symbol: string
  /** Thị giá hiện tại (nghìn VNĐ/cp, VD: 28.5 = 28.500đ) */
  currentPriceK: number
  /** Số lượng cổ phiếu lưu hành hiện tại (triệu CP) */
  currentSharesMillion: number
  /** Số lượng cổ phiếu pha loãng dự kiến Năm 5 (triệu CP; mặc định = currentSharesMillion) */
  year5DilutedSharesMillion?: number
  /** Phân nhóm mô hình kinh doanh */
  businessProfile: V3BusinessProfile
  /** P/E lõi Năm 5 đề xuất bởi AI (tùy chọn; máy chủ sẽ tự kiểm định theo khung nội bộ) */
  proposedExitPe?: number
  /** LNST lõi thực thuộc cổ đông từng năm Năm 1 -> Năm 5 (tỷ VNĐ, đã trừ KTPL & loại lãi tiền gửi/liên kết tách riêng) */
  yearlyCoreNpatBillion?: number[]
  /** LNST lõi thực thuộc cổ đông Năm 5 (tỷ VNĐ) */
  coreNpatYear5Billion: number
  /** LNST lõi Năm 5 kịch bản phòng thủ Cấp độ 1 (tỷ VNĐ, tùy chọn) */
  defensiveCoreNpatYear5Billion?: number
  /** Cổ tức tiền mặt dự kiến từng năm Năm 1 -> Năm 5 (VNĐ/cp, trước thuế) */
  annualCashDividendsVnd: number[]
  /** Tiền mặt ròng tự do dự kiến cuối Năm 5 (tỷ VNĐ; số âm = còn Net Debt) */
  year5FreeNetCashBillion: number
  /** Phần tiền mặt dư thừa tăng thêm trong 5 năm đọng nhàn rỗi (tỷ VNĐ, >= 0) */
  excessIdleCashIncreaseBillion?: number
  /** Mức độ tồn đọng tiền mặt kém hiệu quả */
  cashDragSeverity?: V3CashDragSeverity
  /** Tổng giá trị Tài sản ngoài lõi Năm 5 đã nhân trọng số thực thi (tỷ VNĐ) */
  nonCoreAssetsYear5WeightedBillion: number
  /** Giá trị mở khóa thêm ở kịch bản tích cực Cấp độ 3 (tỷ VNĐ, tùy chọn) */
  bullExtraCatalystBillion?: number
  /** Giá sàn kịch bản xấu ngắn hạn 12–18 tháng (nghìn VNĐ/cp, tùy chọn) */
  bearCaseFloorPriceK?: number
  /** Mức thẩm định quản trị đối với cổ đông nhỏ lẻ */
  governanceTier: V3GovernanceTier
  /** Ghi chú ngắn lý do chọn mức quản trị */
  governanceNote?: string
  /** Xác nhận đã chuẩn hóa xuyên chu kỳ (đối với nhóm chu kỳ) */
  isCyclicalMidCycleNormalized?: boolean
  /** Giá đóng cửa / ngày giao dịch của thị giá (hiển thị) */
  priceDateLabel?: string | null
}

export interface V3ScenarioMetrics {
  level: 1 | 2 | 3
  label: string
  fv5PerShareK: number
  totalFv5Billion: number
  upside5YPct: number
  cagr5Pct: number
  rawScore: number
  finalScore: number
  compound100m1Y: number
  compound100m3Y: number
  compound100m5Y: number
}

export interface V3GScoreSensitivityRow {
  gScore: 0.7 | 0.85 | 1.0
  label: string
  finalScore: number
  maxBuyPrice140K: number | null
  maxBuyPrice180K: number | null
  action: string
  maxAllocation: string
}

export interface V3ActionVerdict {
  code: 'CONVICTION_BUY' | 'BUY' | 'HOLD_WATCH' | 'AVOID'
  actionLabel: string
  maxAllocation: string
  strategyNote: string
}

export interface V3BlackBoxResult {
  symbol: string
  currentPriceK: number
  priceDateLabel: string | null
  currentSharesMillion: number
  year5DilutedSharesMillion: number
  marketCapBillion: number
  appliedExitPe: number
  exitPeWasAdjusted: boolean
  cashDragApplied: boolean
  gScore: V3GScore
  governanceTier: V3GovernanceTier
  governanceLabel: string
  governanceNote: string

  // Cổ tức & 2 chỉ số trực diện 5 năm
  totalNetDividends5YPerShareK: number
  divFv5PerShareK: number
  netDividend5YToPricePct: number
  totalCoreNpat5YBillion: number | null
  coreNpat5YToMarketCapPct: number | null

  // 4 Kịch bản (Cấp độ 0, 1, 2, 3)
  bearCaseFloorPriceK: number | null
  maxDownsidePct: number | null
  level1: V3ScenarioMetrics
  level2: V3ScenarioMetrics
  level3: V3ScenarioMetrics

  // Mốc giá hành động & bộ lọc bổ trợ
  targetPrice5YK: number
  maxBuyPrice140K: number | null
  maxBuyPrice180K: number | null
  asymmetryRatio: number | null
  asymmetryPass: boolean | null
  coreFloorPass: boolean
  verdict: V3ActionVerdict
  sensitivityTable: V3GScoreSensitivityRow[]
  auditNotes: string[]
}

// ── Bảng tham số nội bộ (CHỈ nằm trong code server VPS, không lộ ra ngoài) ──

const PE_PROFILE_BOUNDS: Record<
  V3BusinessProfile,
  { defaultPe: number; minPe: number; maxPe: number; label: string }
> = {
  SUPER_GROWTH: {
    defaultPe: 13.5,
    minPe: 6.0,
    maxPe: 16.0,
    label: 'Tăng trưởng chất lượng cao',
  },
  QUALITY_GROWTH_DEFENSIVE: {
    defaultPe: 10.5,
    minPe: 5.0,
    maxPe: 12.5,
    label: 'Tăng trưởng khá / Phòng thủ chất lượng',
  },
  SLOW_GROWTH_DIVIDEND: {
    defaultPe: 8.0,
    minPe: 4.0,
    maxPe: 9.5,
    label: 'Tăng trưởng chậm / Tạo cổ tức ổn định',
  },
  CYCLICAL_TURNAROUND: {
    defaultPe: 7.0,
    minPe: 4.0,
    maxPe: 8.5,
    label: 'Chu kỳ / Xây lắp / Tái cấu trúc',
  },
}

const GOVERNANCE_TIER_MAP: Record<V3GovernanceTier, { gScore: V3GScore; label: string }> = {
  KNOCKOUT: { gScore: 0, label: '0,00 (Cửa tử — Loại thẳng)' },
  WEAK_FLAWS: { gScore: 0.7, label: '0,70 (Quản trị yếu / Có vết lớn)' },
  GOOD_AVERAGE: { gScore: 0.85, label: '0,85 (Khá / Trung bình tốt)' },
  EXCELLENT: { gScore: 1.0, label: '1,00 (Xuất sắc / Đồng hành)' },
}

const VN_DIVIDEND_TAX_MULTIPLIER = 0.95 // Thuế TNCN cổ tức 5%
const BENCHMARK_REINVEST_RATE = 0.1 // Tái đầu tư cổ tức ở mốc chuẩn 10%/năm

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function snapGScoreV3(raw: number | null | undefined): V3GScore {
  if (raw == null || !isFinite(raw)) return 0.85
  if (raw <= 0.15) return 0
  if (raw < 0.775) return 0.7
  if (raw < 0.925) return 0.85
  return 1.0
}

/**
 * Quy tắc áp G-Score chuẩn V3.0 (bảo vệ điểm âm & khóa cửa tử):
 *  - G = 0.00 -> khóa cứng 0.0 điểm
 *  - Điểm Gốc <= 0 & G > 0 -> giữ nguyên Điểm Gốc âm (không nhân làm đẹp điểm âm)
 *  - Điểm Gốc > 0 & G > 0 -> Điểm Gốc * G
 */
export function applyV3GScore(rawScore: number, gScore: number): number {
  if (gScore <= 0) return 0
  if (rawScore <= 0) return round1(rawScore)
  return round1(rawScore * gScore)
}

/**
 * Tính giá mua tối đa để đạt đúng targetFinalScore sau G-Score (VD: 140đ chuẩn Mua, 180đ Mua Trọng Điểm)
 * r_required = (targetFinalScore / 1000) / G-Score
 * MaxBuyPrice = FV5_per_share / (1 + r_required)^5
 */
export function computeV3TargetBuyPrice(
  fv5PerShareK: number,
  gScore: number,
  targetFinalScore: number
): number | null {
  if (fv5PerShareK <= 0 || gScore <= 0 || targetFinalScore <= 0) return null
  const rReq = targetFinalScore / (1000 * gScore)
  const pMax = fv5PerShareK / Math.pow(1 + rReq, 5)
  return pMax > 0 && isFinite(pMax) ? round2(pMax) : null
}

/**
 * Khuyến nghị & Tỷ trọng phân bổ vốn chuẩn V3.0 (kèm kiểm tra Core Floor Cấp độ 1 > 100đ)
 */
export function evaluateV3Action(
  finalScore: number,
  gScore: number,
  coreFloorPass: boolean
): V3ActionVerdict {
  if (gScore <= 0) {
    return {
      code: 'AVOID',
      actionLabel: 'KHÔNG MUA / LOẠI',
      maxAllocation: '0%',
      strategyNote: 'Dính Cửa tử quản trị (G = 0,00); loại thẳng khỏi danh mục.',
    }
  }
  if (finalScore < 100) {
    return {
      code: 'AVOID',
      actionLabel: 'KHÔNG MUA / LOẠI',
      maxAllocation: '0%',
      strategyNote: 'Suất sinh lời kỳ vọng sau rủi ro quản trị thấp hơn mốc gửi tiết kiệm 10%/năm.',
    }
  }
  if (finalScore < 140) {
    return {
      code: 'HOLD_WATCH',
      actionLabel: 'THEO DÕI / NẮM GIỮ (Hold/Watch)',
      maxAllocation: gScore >= 0.85 ? 'Giữ hoặc 0% mua mới' : '0% mua mới',
      strategyNote: 'Tốt hơn gửi tiết kiệm nhưng chưa đủ biên an toàn mua mới; chờ giá chiết khấu sâu hơn hoặc catalyst mới.',
    }
  }
  if (finalScore < 180) {
    const rawAlloc = gScore >= 0.85 ? '10% – 15%' : 'Tối đa 7%'
    const cappedAlloc =
      gScore >= 0.85 && !coreFloorPass ? 'Tối đa 10% (giới hạn an toàn cốt lõi)' : rawAlloc
    return {
      code: 'BUY',
      actionLabel: 'MUA TÍCH LŨY (Buy)',
      maxAllocation: cappedAlloc,
      strategyNote: 'Biên an toàn đạt chuẩn; giải ngân từng phần và theo sát BCTC từng quý.',
    }
  }
  const rawAlloc = gScore >= 0.85 ? '15% – 25%' : 'Tối đa 10%'
  const cappedAlloc =
    gScore >= 0.85 && !coreFloorPass ? 'Tối đa 10% (giới hạn an toàn cốt lõi)' : rawAlloc
  return {
    code: 'CONVICTION_BUY',
    actionLabel: 'MUA TRỌNG ĐIỂM (Conviction Buy)',
    maxAllocation: cappedAlloc,
    strategyNote: 'Chiết khấu sâu so với giá trị nội tại 5 năm; ưu tiên giải ngân trọng điểm.',
  }
}

function buildScenario(
  level: 1 | 2 | 3,
  label: string,
  fv5PerShareK: number,
  currentPriceK: number,
  currentSharesMillion: number,
  gScore: V3GScore
): V3ScenarioMetrics {
  const safeFv5 = Math.max(0.01, fv5PerShareK)
  const ratio = safeFv5 / currentPriceK
  const upside5YPct = round1((ratio - 1) * 100)
  const cagr5Pct = round2((Math.pow(ratio, 0.2) - 1) * 100)
  const rawScore = round1(cagr5Pct * 10)
  const finalScore = applyV3GScore(rawScore, gScore)
  const r = cagr5Pct / 100

  return {
    level,
    label,
    fv5PerShareK: round2(safeFv5),
    totalFv5Billion: round1(safeFv5 * currentSharesMillion),
    upside5YPct,
    cagr5Pct,
    rawScore,
    finalScore,
    compound100m1Y: round1(100 * Math.pow(1 + r, 1)),
    compound100m3Y: round1(100 * Math.pow(1 + r, 3)),
    compound100m5Y: round1(100 * Math.pow(1 + r, 5)),
  }
}

/**
 * Chạy toàn bộ động cơ hộp đen V3.0 trên VPS
 */
export function runV3BlackBoxEngine(input: V3BlackBoxInput): V3BlackBoxResult {
  const sym = input.symbol.toUpperCase().trim()
  const currentPriceK = Number(input.currentPriceK)
  const currentSharesMillion = Number(input.currentSharesMillion)

  if (!isFinite(currentPriceK) || currentPriceK <= 0) {
    throw new Error('Thị giá hiện tại (currentPriceK) phải lớn hơn 0.')
  }
  if (!isFinite(currentSharesMillion) || currentSharesMillion <= 0) {
    throw new Error('Số lượng cổ phiếu lưu hành (currentSharesMillion) phải lớn hơn 0.')
  }

  const year5DilutedSharesMillion =
    input.year5DilutedSharesMillion && input.year5DilutedSharesMillion > 0
      ? Math.max(input.year5DilutedSharesMillion, currentSharesMillion * 0.5)
      : currentSharesMillion

  const marketCapBillion = round1(currentPriceK * currentSharesMillion)
  const auditNotes: string[] = []

  // 1. Khóa trần P/E Lõi Hợp lý Năm 5 (chống thổi phồng điểm)
  const peBounds = PE_PROFILE_BOUNDS[input.businessProfile] || PE_PROFILE_BOUNDS.QUALITY_GROWTH_DEFENSIVE
  let appliedExitPe =
    input.proposedExitPe != null && isFinite(input.proposedExitPe) && input.proposedExitPe > 0
      ? Number(input.proposedExitPe)
      : peBounds.defaultPe
  let exitPeWasAdjusted = false
  if (appliedExitPe > peBounds.maxPe) {
    appliedExitPe = peBounds.maxPe
    exitPeWasAdjusted = true
    auditNotes.push(
      `Hệ thống đã tự động kiểm soát lại bội số định giá Năm 5 về ngưỡng kỷ luật phù hợp nhóm ngành (${appliedExitPe.toFixed(1)}x).`
    )
  } else if (appliedExitPe < peBounds.minPe) {
    appliedExitPe = peBounds.minPe
    exitPeWasAdjusted = true
  }
  appliedExitPe = round2(appliedExitPe)

  // 2. Chuẩn hóa cổ tức tiền mặt 5 năm -> Div_FV5 (sau thuế 5% + lãi kép tái đầu tư 10%/năm)
  const rawDivs = Array.isArray(input.annualCashDividendsVnd) ? input.annualCashDividendsVnd : []
  const divs5: number[] = []
  for (let i = 0; i < 5; i++) {
    const v = Number(rawDivs[i] ?? rawDivs[rawDivs.length - 1] ?? 0)
    // Tự chuẩn hóa nếu AI lỡ truyền đơn vị nghìn đồng thay vì VNĐ (vd 2.5 thay vì 2500)
    const normalizedVnd = !isFinite(v) || v < 0 ? 0 : v > 0 && v < 30 ? v * 1000 : v
    divs5.push(normalizedVnd)
  }

  let totalNetDivsPerShareK = 0
  let divFv5PerShareK = 0
  for (let i = 0; i < 5; i++) {
    const t = i + 1 // Năm 1..5
    const netDivK = (divs5[i] * VN_DIVIDEND_TAX_MULTIPLIER) / 1000
    totalNetDivsPerShareK += netDivK
    divFv5PerShareK += netDivK * Math.pow(1 + BENCHMARK_REINVEST_RATE, 5 - t)
  }
  totalNetDivsPerShareK = round2(totalNetDivsPerShareK)
  divFv5PerShareK = round2(divFv5PerShareK)
  const netDividend5YToPricePct = round1((totalNetDivsPerShareK / currentPriceK) * 100)

  // 3. Tổng LNST Lõi 5 năm / Vốn hóa
  let totalCoreNpat5YBillion: number | null = null
  if (Array.isArray(input.yearlyCoreNpatBillion) && input.yearlyCoreNpatBillion.length > 0) {
    const valid = input.yearlyCoreNpatBillion.slice(0, 5).map((n) => (isFinite(Number(n)) ? Number(n) : 0))
    if (valid.length === 5) {
      totalCoreNpat5YBillion = round1(valid.reduce((a, b) => a + b, 0))
    }
  }
  const coreNpat5YToMarketCapPct =
    totalCoreNpat5YBillion != null && marketCapBillion > 0
      ? round1((totalCoreNpat5YBillion / marketCapBillion) * 100)
      : null

  // 4. Kiểm soát Cash Drag cho tiền mặt dư thừa nhàn rỗi Năm 5
  const year5NetCash = isFinite(Number(input.year5FreeNetCashBillion))
    ? Number(input.year5FreeNetCashBillion)
    : 0
  const idleCashInc = Math.max(0, Number(input.excessIdleCashIncreaseBillion || 0))
  const severity: V3CashDragSeverity =
    input.cashDragSeverity ?? (idleCashInc > 0 ? 'MODERATE' : 'NONE')

  let effectiveNetCashY5 = year5NetCash
  let cashDragApplied = false
  if (year5NetCash > 0 && idleCashInc > 0 && severity !== 'NONE') {
    const retentionFactor = severity === 'SEVERE' ? 0.5 : 0.7
    const penalizedPortion = Math.min(year5NetCash, idleCashInc)
    const discountAmount = penalizedPortion * (1 - retentionFactor)
    effectiveNetCashY5 = year5NetCash - discountAmount
    cashDragApplied = discountAmount > 0.01
    if (cashDragApplied) {
      auditNotes.push(
        `Đã áp dụng điều chỉnh hiệu quả sử dụng vốn cho phần tiền mặt dư thừa tồn đọng không tái đầu tư / không chia cổ tức.`
      )
    }
  }

  const nonCoreOtherY5 = isFinite(Number(input.nonCoreAssetsYear5WeightedBillion))
    ? Math.max(0, Number(input.nonCoreAssetsYear5WeightedBillion))
    : 0

  if (input.businessProfile === 'CYCLICAL_TURNAROUND' && input.isCyclicalMidCycleNormalized === false) {
    auditNotes.push(
      `Lưu ý kỷ luật ngành chu kỳ: Cần đảm bảo LNST Năm 5 đã được chuẩn hóa xuyên chu kỳ, không dùng lợi nhuận tại đỉnh chu kỳ.`
    )
  }

  // 5. Tính FV5 trên 1 cổ phiếu cho 3 Cấp độ (Cấp 1, Cấp 2, Cấp 3)
  const coreNpatY5 = Number(input.coreNpatYear5Billion)
  const defCoreNpatY5 =
    input.defensiveCoreNpatYear5Billion != null && isFinite(input.defensiveCoreNpatYear5Billion)
      ? Math.min(coreNpatY5, Number(input.defensiveCoreNpatYear5Billion))
      : coreNpatY5

  // Cấp độ 1: Phòng thủ Tuyệt đối (Core Only — 0đ tài sản ẩn/tiền mặt dư thừa, nhưng nếu còn Net Debt vẫn trừ)
  const netDebtFloor = Math.min(0, year5NetCash)
  const fv5L1PerShareK =
    (Math.max(0, defCoreNpatY5) * appliedExitPe + netDebtFloor) / year5DilutedSharesMillion +
    divFv5PerShareK

  // Cấp độ 2: Chuẩn hóa Thực tế (ĐIỂM XẾP HẠNG CHÍNH THỨC)
  const nonCoreY5Total = effectiveNetCashY5 + nonCoreOtherY5
  const fv5L2PerShareK =
    (Math.max(0, coreNpatY5) * appliedExitPe + nonCoreY5Total) / year5DilutedSharesMillion +
    divFv5PerShareK

  // Cấp độ 3: Mở khóa Toàn diện (Bull / Full Catalyst)
  const bullExitPe = round2(Math.min(peBounds.maxPe + 1.5, appliedExitPe + 1.5))
  const bullExtra = Math.max(0, Number(input.bullExtraCatalystBillion || 0))
  const rawFv5L3 =
    bullExtra > 0
      ? (Math.max(0, coreNpatY5) * bullExitPe +
          Math.max(year5NetCash, effectiveNetCashY5) +
          nonCoreOtherY5 +
          bullExtra) /
          year5DilutedSharesMillion +
        divFv5PerShareK
      : (Math.max(0, coreNpatY5) * bullExitPe +
          Math.max(year5NetCash, effectiveNetCashY5) +
          nonCoreOtherY5 * 1.35) /
          year5DilutedSharesMillion +
        divFv5PerShareK
  const fv5L3PerShareK = Math.max(fv5L2PerShareK * 1.12, rawFv5L3)

  // 6. Áp G-Score & Tạo đủ 3 kịch bản
  const govInfo = GOVERNANCE_TIER_MAP[input.governanceTier] || GOVERNANCE_TIER_MAP.GOOD_AVERAGE
  const gScore = govInfo.gScore

  const level1 = buildScenario(
    1,
    `Cấp độ 1: ${sym} — Phòng thủ Tuyệt đối (Core Only)`,
    fv5L1PerShareK,
    currentPriceK,
    currentSharesMillion,
    gScore
  )
  const level2 = buildScenario(
    2,
    `Cấp độ 2: ${sym} — Chuẩn hóa Thực tế (ĐIỂM XẾP HẠNG CHÍNH THỨC)`,
    fv5L2PerShareK,
    currentPriceK,
    currentSharesMillion,
    gScore
  )
  const level3 = buildScenario(
    3,
    `Cấp độ 3: ${sym} — Mở khóa Toàn diện (Bull / Full Catalyst)`,
    fv5L3PerShareK,
    currentPriceK,
    currentSharesMillion,
    gScore
  )

  // 7. Bear Case Floor (Cấp độ 0) & 2 Bộ lọc Bổ trợ
  const bearFloorK =
    input.bearCaseFloorPriceK != null && isFinite(input.bearCaseFloorPriceK) && input.bearCaseFloorPriceK > 0
      ? round2(
          input.bearCaseFloorPriceK > 500
            ? input.bearCaseFloorPriceK / 1000
            : input.bearCaseFloorPriceK
        )
      : null
  const maxDownsidePct =
    bearFloorK != null ? round1(((bearFloorK - currentPriceK) / currentPriceK) * 100) : null
  const asymmetryRatio =
    maxDownsidePct != null && maxDownsidePct < -0.5 && level2.upside5YPct > 0
      ? round2(level2.upside5YPct / Math.abs(maxDownsidePct))
      : null
  const asymmetryPass = asymmetryRatio != null ? asymmetryRatio >= 3.0 : null
  const coreFloorPass = level1.rawScore > 100

  // 8. Giá Mua Tối Đa & Khuyến nghị hành động
  const maxBuyPrice140K = computeV3TargetBuyPrice(level2.fv5PerShareK, gScore, 140)
  const maxBuyPrice180K = computeV3TargetBuyPrice(level2.fv5PerShareK, gScore, 180)
  const verdict = evaluateV3Action(level2.finalScore, gScore, coreFloorPass)

  // 9. Bảng quy đổi nhanh G-Score (0.70 / 0.85 / 1.00)
  const sensitivityTiers: Array<{ g: 0.7 | 0.85 | 1.0; label: string }> = [
    { g: 0.7, label: 'G = 0,70 (Thận trọng / Có vết)' },
    { g: 0.85, label: 'G = 0,85 (Khá / Chuẩn phổ biến)' },
    { g: 1.0, label: 'G = 1,00 (Xuất sắc / Đồng hành)' },
  ]
  const sensitivityTable: V3GScoreSensitivityRow[] = sensitivityTiers.map(({ g, label }) => {
    const fs = applyV3GScore(level2.rawScore, g)
    const act = evaluateV3Action(fs, g, coreFloorPass)
    return {
      gScore: g,
      label,
      finalScore: fs,
      maxBuyPrice140K: computeV3TargetBuyPrice(level2.fv5PerShareK, g, 140),
      maxBuyPrice180K: computeV3TargetBuyPrice(level2.fv5PerShareK, g, 180),
      action: act.actionLabel,
      maxAllocation: act.maxAllocation,
    }
  })

  if (year5DilutedSharesMillion > currentSharesMillion * 1.005) {
    const dilPct = round1(((year5DilutedSharesMillion - currentSharesMillion) / currentSharesMillion) * 100)
    auditNotes.push(`Đã phản ánh pha loãng số lượng cổ phiếu Năm 5 (+${dilPct}%).`)
  }

  return {
    symbol: sym,
    currentPriceK: round2(currentPriceK),
    priceDateLabel: input.priceDateLabel ?? null,
    currentSharesMillion: round2(currentSharesMillion),
    year5DilutedSharesMillion: round2(year5DilutedSharesMillion),
    marketCapBillion,
    appliedExitPe,
    exitPeWasAdjusted,
    cashDragApplied,
    gScore,
    governanceTier: input.governanceTier,
    governanceLabel: govInfo.label,
    governanceNote: (input.governanceNote || '').trim(),
    totalNetDividends5YPerShareK: totalNetDivsPerShareK,
    divFv5PerShareK,
    netDividend5YToPricePct,
    totalCoreNpat5YBillion,
    coreNpat5YToMarketCapPct,
    bearCaseFloorPriceK: bearFloorK,
    maxDownsidePct,
    level1,
    level2,
    level3,
    targetPrice5YK: level2.fv5PerShareK,
    maxBuyPrice140K,
    maxBuyPrice180K,
    asymmetryRatio,
    asymmetryPass,
    coreFloorPass,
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
 * Kết xuất Bảng kết quả chuẩn V3.0 (CHỈ xuất kết quả cuối cùng, KHÔNG lộ công thức/tham số bí mật)
 */
export function formatV3BlackBoxMarkdown(res: V3BlackBoxResult): string {
  const lines: string[] = []
  const priceDateStr = res.priceDateLabel ? ` (${res.priceDateLabel})` : ''
  const downsideStr =
    res.bearCaseFloorPriceK != null && res.maxDownsidePct != null
      ? `${fmtVnd(res.bearCaseFloorPriceK)} (${fmtNumVn(res.maxDownsidePct, 1)}%)`
      : 'Chưa khai báo giá sàn Bear Case'

  lines.push(`# 🎯 KẾT QUẢ CHẤM ĐIỂM ĐỊNH GIÁ ĐỘC QUYỀN DULIEUDAUTU.COM: ${res.symbol}`)
  lines.push(`*Tính toán trực tiếp bởi Hệ thống Định giá Độc quyền dulieudautu.com (Mốc chuẩn: Gửi tiết kiệm 10,0%/năm = 100 điểm)*\n`)

  // Khối Kết luận chuẩn
  lines.push(`## 📌 KẾT LUẬN & KHUYẾN NGHỊ HÀNH ĐỘNG`)
  lines.push(
    `- **Thị giá tham chiếu${priceDateStr}:** **${fmtVnd(res.currentPriceK)}** | **Vốn hóa:** **${Math.round(res.marketCapBillion).toLocaleString('vi-VN')} tỷ VNĐ** (${fmtNumVn(res.currentSharesMillion, 2)} triệu CP)`
  )
  lines.push(
    `- **Điểm Gốc Cấp độ 2 (Trước G-Score):** **${fmtNumVn(res.level2.rawScore, 1)} ĐIỂM** (CAGR 5 năm: ${fmtNumVn(res.level2.cagr5Pct, 2)}%/năm)`
  )
  lines.push(
    `- **Hệ số Quản trị \`G-Score\` áp dụng:** **${fmtNumVn(res.gScore, 2)}** — ${res.governanceLabel}${res.governanceNote ? ` *(${res.governanceNote})*` : ''}`
  )
  lines.push(
    `- **🏆 ĐIỂM XẾP HẠNG CUỐI CÙNG:** **${fmtNumVn(res.level2.finalScore, 1)} ĐIỂM**`
  )
  lines.push(
    `- **Giá Mục Tiêu 5 Năm (tổng giá trị gồm cổ tức quy đổi):** **${fmtVnd(res.targetPrice5YK)}** (${res.level2.upside5YPct >= 0 ? '+' : ''}${fmtNumVn(res.level2.upside5YPct, 1)}%)`
  )
  lines.push(
    `- **Giá Mua Tối Đa Đạt Chuẩn MUA (140đ sau G-Score):** **${fmtVnd(res.maxBuyPrice140K)}** | **Mốc Mua Trọng Điểm (180đ):** **${fmtVnd(res.maxBuyPrice180K)}**`
  )
  lines.push(
    `- **Bear Case Floor ngắn hạn (Cấp độ 0):** **${downsideStr}**${res.asymmetryRatio != null ? ` | **Tỷ lệ Bất đối xứng (Upside 5N / |Downside|):** **${fmtNumVn(res.asymmetryRatio, 2)}x** (${res.asymmetryPass ? '✅ Đạt chuẩn ≥ 3,0x' : '⚠️ Dưới chuẩn 3,0x'})` : ''}`
  )
  lines.push(
    `- **An toàn Cốt lõi Cấp độ 1 (Core Floor):** Điểm Gốc **${fmtNumVn(res.level1.rawScore, 1)}đ** (${res.coreFloorPass ? '✅ Vượt mốc 100đ' : '⚠️ Chưa vượt mốc 100đ — giới hạn tỷ trọng tối đa 10%'})`
  )
  lines.push(
    `- **➡️ KHUYẾN NGHỊ:** **${res.verdict.actionLabel}** | **Tỷ trọng tối đa:** **${res.verdict.maxAllocation}**`
  )
  lines.push(`  - *${res.verdict.strategyNote}*`)

  // 2 Chỉ số trực diện 5 năm
  lines.push(`\n### 📊 2 CHỈ SỐ HOÀN VỐN TRỰC DIỆN TRONG 5 NĂM`)
  lines.push(
    `- **Tổng LNST Lõi Thực 5 năm / Vốn hóa Hiện tại:** ${res.coreNpat5YToMarketCapPct != null ? `**${fmtNumVn(res.coreNpat5YToMarketCapPct, 1)}%** (${Math.round(res.totalCoreNpat5YBillion!).toLocaleString('vi-VN')} tỷ VNĐ)` : '*(Chưa đủ chuỗi LNST 5 năm để tổng hợp)*'}`
  )
  lines.push(
    `- **Tổng Cổ tức Tiền mặt Ròng 5 năm (sau thuế) / Thị giá Hiện tại:** **${fmtNumVn(res.netDividend5YToPricePct, 1)}%** (${fmtVnd(res.totalNetDividends5YPerShareK)} ròng/cp)`
  )

  // Bảng 2: Quy đổi nhanh theo 3 mức G-Score
  lines.push(`\n### 🛡️ BẢNG QUY ĐỔI NHANH THEO KHẨU VỊ QUẢN TRỊ (\`G-SCORE\`)`)
  lines.push(
    `| Mức \`G-Score\` | Điểm Cuối Cùng | Giá Mua Tối Đa (140đ) | Mốc Trọng Điểm (180đ) | Khuyến Nghị | Tỷ Trọng Tối Đa |`
  )
  lines.push(`|:---|---:|---:|---:|:---|:---|`)
  for (const row of res.sensitivityTable) {
    const isCurrent = Math.abs(row.gScore - res.gScore) < 0.01
    const tag = isCurrent ? `**${row.label} ◄**` : row.label
    lines.push(
      `| ${tag} | **${fmtNumVn(row.finalScore, 1)}đ** | ${fmtVnd(row.maxBuyPrice140K)} | ${fmtVnd(row.maxBuyPrice180K)} | ${row.action} | ${row.maxAllocation} |`
    )
  }

  // Bảng 3: Mô phỏng lãi kép 100 triệu trong 5 năm
  lines.push(
    `\n### 💰 MÔ PHỎNG LÃI KÉP 100 TRIỆU ĐỒNG TRONG 5 NĂM: GỬI TIẾT KIỆM 10%/NĂM VS. ĐẦU TƯ ${res.symbol}`
  )
  lines.push(
    `| Kịch Bản | Sau 1 Năm | Sau 3 Năm | Sau 5 Năm | CAGR 5 Năm | Điểm Gốc | Điểm Sau G-Score | Ghi Chú |`
  )
  lines.push(`|:---|---:|---:|---:|---:|---:|---:|:---|`)
  lines.push(
    `| **0. Gửi Tiết kiệm 10%/năm (Gộp gốc + lãi)** | 110,0 tr | 133,1 tr | 161,1 tr | 10,00%/năm | **100,0** | **100,0** | Mốc chuẩn so sánh |`
  )

  if (res.bearCaseFloorPriceK != null && res.maxDownsidePct != null) {
    const bear1Y = round1(100 * (1 + res.maxDownsidePct / 100))
    lines.push(
      `| **Cấp độ 0: ${res.symbol} — Kịch bản Xấu (Bear Floor)** | ${fmtNumVn(bear1Y, 1)} tr | — | — | — | — | — | Sàn ${fmtVnd(res.bearCaseFloorPriceK)} (${fmtNumVn(res.maxDownsidePct, 1)}%) |`
    )
  } else {
    lines.push(
      `| **Cấp độ 0: ${res.symbol} — Kịch bản Xấu (Bear Floor)** | — | — | — | — | — | — | Chưa khai báo giá sàn ngắn hạn |`
    )
  }

  for (const sc of [res.level1, res.level2, res.level3]) {
    const note =
      sc.level === 1
        ? `Core Only · ${res.coreFloorPass ? 'Đạt Core Floor >100đ' : 'Dưới 100đ'}`
        : sc.level === 2
          ? `CHÍNH THỨC · Mục tiêu ${fmtVnd(sc.fv5PerShareK)}`
          : `Mở khóa toàn diện · Mục tiêu ${fmtVnd(sc.fv5PerShareK)}`
    lines.push(
      `| **${sc.label}** | ${fmtNumVn(sc.compound100m1Y, 1)} tr | ${fmtNumVn(sc.compound100m3Y, 1)} tr | ${fmtNumVn(sc.compound100m5Y, 1)} tr | ${fmtNumVn(sc.cagr5Pct, 2)}%/năm | **${fmtNumVn(sc.rawScore, 1)}** | **${fmtNumVn(sc.finalScore, 1)}** | ${note} |`
    )
  }

  if (res.auditNotes.length > 0) {
    lines.push(`\n> **Ghi chú kiểm định tự động từ hệ thống:**`)
    for (const note of res.auditNotes) {
      lines.push(`> - ${note}`)
    }
  }

  lines.push(
    `\n*(Gợi ý cho AI trình bày: Giữ nguyên chính xác mọi điểm số, mức giá mục tiêu, giá mua tối đa và 2 bảng kết quả trên khi trả lời nhà đầu tư; kết hợp với phân tích 5 trụ cột từ BCTC/BCTN/AGM để tạo báo cáo hoàn chỉnh.)*`
  )

  return lines.join('\n')
}
