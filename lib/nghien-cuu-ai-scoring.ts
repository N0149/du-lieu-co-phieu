/**
 * Hệ Điểm Định Giá Lãi Kép Duy Nhất (Benchmark: Gửi tiết kiệm 10%/năm = 100 điểm)
 *
 * Công thức gốc chuẩn hóa theo "Quy trình phân tích cổ phiếu chuyên sâu":
 *   Điểm(P) = [ Y_div(P) + Y_ret(P) * K_ROIC + R_SOTP(P) ] * G_Score * 10
 *
 * Trong đó tại thị giá P (đơn vị: nghìn VNĐ/cp):
 *   - Y_div(P)  = (dividendPerShare / P) * 100                              (%/năm)
 *   - EY(P)     = (ownerEps / P) * 100                                      (%/năm)
 *   - Y_ret(P)  = max(0, EY(P) - Y_div(P))                                  (%/năm)
 *   - R_SOTP(P) = P >= sotpPerShare ? 0
 *                 : min(8.0, ((sotpPerShare / P)^(1/5) - 1) * 100 * sotpWeight)
 *   - Điểm Phòng Thủ (Cấp 1) = [ Y_div(P) + Y_ret(P) * K_ROIC ] * G_Score * 10
 *   - Điểm Chuẩn Hóa (Cấp 2) = [ Y_div(P) + Y_ret(P) * K_ROIC + R_SOTP(P) ] * G_Score * 10
 */

export interface ScoringModelParams {
  /** Phiên bản mô hình định giá: 'v1' (3 động cơ) | 'v2' (5-Year Exit Value V2.0) | 'v2.5' (V2.5) | 'v3' (5-Year Exit Value V3.0 + G-Score 4 bậc) */
  modelVersion?: 'v1' | 'v2' | 'v2.5' | 'v3'
  /** Giá lúc nghiên cứu / lập báo cáo (k VNĐ/cp, VD: 50.0 = 50.000đ) */
  basePrice: number
  /** Cổ tức tiền mặt dự phóng hàng năm (k VNĐ/cp, VD: 5.0 = 5.000đ) */
  dividendPerShare: number
  /** Lợi nhuận thực thuộc cổ đông trên mỗi CP - Owner's EPS (k VNĐ/cp, đã trừ quỹ KTPL) */
  ownerEps: number
  /** Hệ số hiệu quả tái đầu tư lợi nhuận giữ lại (0.50 – 1.20, dùng ở V1) */
  kRoic: number
  /** Giá trị SOTP Chuẩn hóa trên mỗi cổ phiếu (k VNĐ/cp, V1) hoặc Giá Mục Tiêu 5 năm FV5/cp (V2/V3) */
  sotpPerShare: number
  /** Trọng số ghi nhận hội tụ SOTP 5 năm trong công thức báo cáo (chuẩn V1 = 0.15) */
  sotpWeight: number
  /** Hệ số quản trị & bảo toàn vốn G-Score (V1: 0.50–1.20; V2: 1.0; V3: 0.00 / 0.70 / 0.85 / 1.00) */
  gScore: number
  /** Điểm chuẩn hóa gốc (Cấp 2, sau G-Score) ghi nhận trong báo cáo tại basePrice */
  baseScore: number
  /** Điểm Gốc Cấp 2 trước G-Score (chuyên biệt V3.0) */
  rawBaseScore?: number
  /** Điểm phòng thủ gốc (Cấp 1) tại basePrice */
  defensiveBaseScore?: number
  /** Kỳ BCTC cập nhật mới nhất trong báo cáo (VD: "Q3/2026", "6T/2026", "T11/2026") */
  reportPeriod?: string
  /** Ghi chú ngắn về nguồn thông số (VD: "Chuẩn V2.5 — 5-Year Exit Value") */
  note?: string
  /** Có phải báo cáo định giá mới nhất / chính thức cho mã CK này không */
  isPrimaryForTicker?: boolean
  /** Hệ số trần R_SOTP (mặc định 8.0%/năm theo quy trình V1) */
  sotpCapPct?: number

  // ── Các tham số chuyên biệt cho Mô hình V2 (5-Year Exit Value) ──
  /** Tổng Giá trị Đích Năm 5 trên 1 cổ phiếu (Cấp 2 Chuẩn hóa, k VNĐ/cp) = Core_Y5 + NonCore_Y5 + Div_FV5 */
  fv5PerShare?: number
  /** Giá trị Đích Năm 5 ở Cấp độ 1 Phòng thủ Tuyệt đối (Core Only, k VNĐ/cp) */
  defensiveFv5PerShare?: number
  /** Giá sàn Kịch bản Xấu ngắn hạn (Bear Case Floor - Cấp độ 0, k VNĐ/cp) */
  bearFloorPrice?: number
  /** Hạng Chất lượng & Quản trị khách quan (Q&G Scorecard V2) */
  qgGrade?: 'A' | 'B' | 'C' | 'F'
  /** Điểm Q&G Scorecard (0.0 – 10.0) */
  qgScore?: number
}

export interface DynamicScoreBreakdown {
  /** Thị giá dùng để tính (k VNĐ/cp) */
  price: number
  /** Điểm Chuẩn Hóa Thực Tế (Cấp độ 2 - chính thức để xếp hạng) */
  score: number
  /** Điểm Phòng Thủ Tuyệt Đối (Cấp độ 1 - chỉ cổ tức + nội sinh, 0đ SOTP) */
  defensiveScore: number
  /** Động cơ 1: Tỷ suất cổ tức tiền mặt Y_div (%/năm) */
  yDivPct: number
  /** Earnings Yield thực tế trên thị giá EY (%/năm) */
  earningsYieldPct: number
  /** Tỷ suất lợi nhuận giữ lại Y_ret (%/năm) */
  yRetPct: number
  /** Động cơ 2: Lãi kép nội sinh Y_ret * K_ROIC (%/năm) */
  reinvestPct: number
  /** Động cơ 3: Phần thưởng biên an toàn tài sản R_SOTP (%/năm) */
  rSotpPct: number
  /** Tổng CAGR gốc trước G-Score (%/năm) */
  rawCagrPct: number
  /** CAGR điều chỉnh rủi ro sau G-Score (%/năm) = score / 10 */
  cagrPct: number
  /** Hệ số G-Score đã áp dụng */
  gScore: number
  /** Giá trị 100 triệu VNĐ sau 1 năm / 3 năm / 5 năm (triệu đồng) */
  compound100m1Y: number
  compound100m3Y: number
  compound100m5Y: number
  /** Tỷ lệ SOTP Chuẩn hóa / Thị giá hiện tại (lần) */
  sotpRatio: number | null
  /** Biên an toàn SOTP Upside (%) = (SOTP / P - 1) * 100 */
  sotpUpsidePct: number | null
  /** P/E Owner's Earnings thực tế tại thị giá P = P / ownerEps */
  ownerPe: number | null
  /** Xếp hạng theo điểm hiện tại */
  classification: string
  /** Giá mục tiêu để đạt 200 điểm (Siêu Hấp Dẫn / Conviction Buy), k VNĐ/cp */
  buyPrice200: number | null
  /** Giá mục tiêu để đạt 150 điểm (Khả Quan / Tích Sản), k VNĐ/cp */
  buyPrice150: number | null
  /** Mốc giá chuẩn V3.0: Mua Trọng Điểm (180đ sau G-Score) & Mua Tích Lũy (140đ sau G-Score), k VNĐ/cp */
  buyPrice180?: number | null
  buyPrice140?: number | null
  /** Điểm Gốc Cấp độ 2 (trước khi nhân G-Score, chuyên biệt V3.0) */
  rawScore?: number
  /** Điểm Gốc Cấp độ 1 (trước khi nhân G-Score, kiểm tra Core Floor > 100đ) */
  rawDefensiveScore?: number
  /** Phương pháp tính đã sử dụng: '5yr-exit-v3' | '5yr-exit-v2' | '3-engine' | 'linear-fallback' */
  method: '5yr-exit-v3' | '5yr-exit-v2' | '3-engine' | 'linear-fallback'
  /** Thông tin bổ trợ V2 / V2.5 / V3 */
  modelVersion?: 'v1' | 'v2' | 'v2.5' | 'v3'
  qgGrade?: 'A' | 'B' | 'C' | 'F'
  qgScore?: number
  fv5PerShare?: number
  bearFloorPrice?: number | null
  maxDownsidePct?: number | null
  upsideDownsideRatio?: number | null
  gradeBuyThreshold?: number | null
  gradeConvictionThreshold?: number | null
  maxBuyPriceByGrade?: number | null
}

export interface ScoreParamDiff {
  field: 'dividendPerShare' | 'ownerEps' | 'kRoic' | 'sotpPerShare' | 'sotpWeight' | 'gScore'
  label: string
  oldValue: number
  newValue: number
}

export interface ScoreUpdateEvent {
  id: string
  /** Ngày sự kiện hiển thị (DD/MM/YYYY) */
  date: string
  /** Ngày ISO (YYYY-MM-DD) để gắn đúng mốc trên biểu đồ lịch sử */
  dateIso: string
  /** Phân loại sự kiện */
  eventType:
    | 'KQKD tháng'
    | 'Pháp lý / Dự án'
    | 'Cổ tức'
    | 'Giá đầu ra / đầu vào'
    | 'ĐHĐCĐ bất thường'
    | 'Khác'
  /** Tiêu đề ngắn của sự kiện */
  title: string
  /** Link bài báo hoặc tên nguồn tài liệu (tùy chọn) */
  sourceRef?: string | null
  /** Thị giá cổ phiếu tại thời điểm cập nhật (k VNĐ/cp) */
  priceAtEvent: number
  /** Điểm theo bộ tham số CŨ tính tại cùng mức giá priceAtEvent */
  oldScoreAtSamePrice: number
  /** Điểm theo bộ tham số MỚI tính tại cùng mức giá priceAtEvent */
  newScoreAtSamePrice: number
  /** Biến động điểm nội tại thuần túy do tin mới (newScoreAtSamePrice - oldScoreAtSamePrice) */
  fundamentalDelta: number
  /** Điểm phòng thủ Cấp 1 cũ -> mới tại cùng mức giá */
  oldDefensiveScore?: number
  newDefensiveScore?: number
  /** Danh sách biến số đã thay đổi */
  paramDiffs: ScoreParamDiff[]
  /** Bộ tham số đầy đủ có hiệu lực từ ngày sự kiện này */
  newParams: ScoringModelParams
  /** Tóm tắt ngắn 1–2 câu về tác động */
  summary: string
  /** Phân tích chi tiết (Markdown) của sự kiện */
  analysisMarkdown?: string
  /** Thời điểm lưu bản ghi (ISO) */
  createdAt: string
}

export interface SlugUpdateHistory {
  ticker: string
  slug: string
  /** Mốc ban đầu trước khi có bất kỳ sự kiện điều chỉnh nào */
  initialDate: string
  initialPrice: number
  initialScore: number
  initialParams: ScoringModelParams
  /** Danh sách sự kiện sắp xếp theo thời gian tăng dần (cũ -> mới) */
  events: ScoreUpdateEvent[]
}

export interface DailyScorePoint {
  date: string // YYYY-MM-DD
  dateLabel: string // DD/MM
  price: number // k VNĐ
  score: number // Điểm Chuẩn Hóa Cấp 2 tại ngày đó
  defensiveScore: number // Điểm Phòng Thủ Cấp 1 tại ngày đó
  /** Sự kiện cập nhật nội tại xảy ra tại phiên giao dịch này (nếu có) */
  event?: {
    id: string
    date: string
    eventType: string
    title: string
    fundamentalDelta: number
  }
}

export function getScoreClassification(score: number | null): string | null {
  if (score == null || !isFinite(score)) return null
  if (score >= 200) return 'Siêu Hấp Dẫn'
  if (score >= 150) return 'Khả Quan'
  if (score >= 100) return 'Theo Dõi'
  return 'Kém Hấp Dẫn'
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function getGradeThresholds(grade?: 'A' | 'B' | 'C' | 'F'): {
  buy: number
  conviction: number
  maxWeight: string
} | null {
  if (grade === 'A') return { buy: 130, conviction: 180, maxWeight: '15%–25%' }
  if (grade === 'B') return { buy: 160, conviction: 210, maxWeight: '10%–15%' }
  if (grade === 'C') return { buy: 200, conviction: 250, maxWeight: '5%–7%' }
  if (grade === 'F') return { buy: 999, conviction: 999, maxWeight: '0% (Loại)' }
  return null
}

/**
 * Tính chính xác Điểm theo thị giá P (k VNĐ/cp):
 *  - Nếu modelVersion === 'v2' (5-Year Exit Value FV5):
 *      CAGR_5(P) = ((fv5PerShare / P)^(1/5) - 1) * 100%  =>  Điểm(P) = CAGR_5(P) * 10
 *      Hạng F => 0 điểm (Loại thẳng)
 *  - Nếu modelVersion === 'v1' (hoặc không ghi):
 *      Công thức 3 động cơ gốc: [Y_div(P) + Y_ret(P) * K_ROIC + R_SOTP(P)] * G_Score * 10
 */
export function computeThreeEngineScore(
  params: ScoringModelParams,
  price: number,
  options?: {
    overrideGScore?: number
    overrideSotpWeight?: number
  }
): DynamicScoreBreakdown {
  const safeP = price > 0 ? price : params.basePrice

  // ── MÔ HÌNH V3.0: 5-YEAR EXIT VALUE (FV5) + 1 TRỤC ĐIỂM + G-SCORE 4 BẬC (0.00 / 0.70 / 0.85 / 1.00) ──
  if (
    params.modelVersion === 'v3' &&
    ((params.fv5PerShare != null && params.fv5PerShare > 0) ||
      (options?.overrideGScore ?? params.gScore ?? 0.85) <= 0)
  ) {
    const fv5 = params.fv5PerShare && params.fv5PerShare > 0 ? params.fv5PerShare : 0
    const gVal = options?.overrideGScore ?? params.gScore ?? 0.85
    const isKnockout = gVal <= 0 || fv5 <= 0

    const defFv5 =
      params.defensiveFv5PerShare && params.defensiveFv5PerShare > 0
        ? params.defensiveFv5PerShare
        : params.defensiveBaseScore != null && params.defensiveBaseScore > 0
          ? params.basePrice *
            Math.pow(1 + params.defensiveBaseScore / (1000 * Math.max(0.7, params.gScore || 1)), 5)
          : fv5 * 0.75

    const rawCagrPct = isKnockout ? 0 : (Math.pow(fv5 / safeP, 0.2) - 1) * 100
    const rawDefCagrPct = isKnockout || defFv5 <= 0 ? 0 : (Math.pow(defFv5 / safeP, 0.2) - 1) * 100

    const rawScore = round1(rawCagrPct * 10)
    const rawDefensiveScore = round1(rawDefCagrPct * 10)

    // Quy tắc bảo vệ toán học cho Điểm âm (V3.0): điểm âm không nhân G-Score để tránh trông "đẹp hơn"
    const score = isKnockout ? 0 : rawScore <= 0 ? rawScore : round1(rawScore * gVal)
    const defensiveScore = isKnockout
      ? 0
      : rawDefensiveScore <= 0
        ? rawDefensiveScore
        : round1(rawDefensiveScore * gVal)
    const cagrPct = isKnockout ? 0 : rawCagrPct <= 0 ? rawCagrPct : rawCagrPct * gVal

    const yDivPct = params.dividendPerShare > 0 ? (params.dividendPerShare / safeP) * 100 : 0
    const earningsYieldPct = params.ownerEps > 0 ? (params.ownerEps / safeP) * 100 : 0
    const yRetPct = Math.max(0, earningsYieldPct - yDivPct)
    const reinvestPct = Math.max(0, rawDefCagrPct - yDivPct)
    const rSotpPct = Math.max(0, rawCagrPct - rawDefCagrPct)

    // Mô phỏng 100 triệu theo đúng CAGR thực tế của tài sản (khớp Bảng 3 V3.0)
    const rRaw = rawCagrPct / 100
    const compound100m1Y = round1(100 * Math.pow(1 + rRaw, 1))
    const compound100m3Y = round1(100 * Math.pow(1 + rRaw, 3))
    const compound100m5Y = round1(100 * Math.pow(1 + rRaw, 5))

    const sotpRatio = fv5 > 0 ? fv5 / safeP : null
    const sotpUpsidePct = sotpRatio != null ? (sotpRatio - 1) * 100 : null
    const ownerPe = params.ownerEps > 0 ? round2(safeP / params.ownerEps) : null

    const bearFloorPrice = params.bearFloorPrice ?? null
    const maxDownsidePct =
      bearFloorPrice && bearFloorPrice > 0 ? round1(((bearFloorPrice - safeP) / safeP) * 100) : null
    const upsideDownsideRatio =
      maxDownsidePct != null && maxDownsidePct < -0.5 && sotpUpsidePct != null && sotpUpsidePct > 0
        ? round2(sotpUpsidePct / Math.abs(maxDownsidePct))
        : null

    const buyPrice140 = solveTargetPriceForScore(params, 140, options)
    const buyPrice180 = solveTargetPriceForScore(params, 180, options)

    return {
      price: round2(safeP),
      score,
      defensiveScore,
      rawScore,
      rawDefensiveScore,
      yDivPct: round2(yDivPct),
      earningsYieldPct: round2(earningsYieldPct),
      yRetPct: round2(yRetPct),
      reinvestPct: round2(reinvestPct),
      rSotpPct: round2(rSotpPct),
      rawCagrPct: round2(rawCagrPct),
      cagrPct: round2(cagrPct),
      gScore: round2(gVal),
      compound100m1Y,
      compound100m3Y,
      compound100m5Y,
      sotpRatio: sotpRatio != null ? round2(sotpRatio) : null,
      sotpUpsidePct: sotpUpsidePct != null ? round1(sotpUpsidePct) : null,
      ownerPe,
      classification: isKnockout ? 'Loại (G = 0)' : getScoreClassification(score) || 'Kém Hấp Dẫn',
      buyPrice200: solveTargetPriceForScore(params, 200, options),
      buyPrice150: solveTargetPriceForScore(params, 150, options),
      buyPrice180,
      buyPrice140,
      method: '5yr-exit-v3',
      modelVersion: 'v3',
      fv5PerShare: fv5 > 0 ? fv5 : undefined,
      bearFloorPrice,
      maxDownsidePct,
      upsideDownsideRatio,
      gradeBuyThreshold: 140,
      gradeConvictionThreshold: 180,
      maxBuyPriceByGrade: buyPrice140,
    }
  }

  // ── MÔ HÌNH V2.0 / V2.5: 5-YEAR EXIT VALUE (FV5) ──
  // Kiểm tra Hạng F (Knockout) TRƯỚC khi yêu cầu fv5PerShare > 0 để tránh rơi nhầm sang công thức V1 (VD: SDT)
  if (
    (params.modelVersion === 'v2.5' || params.modelVersion === 'v2') &&
    (params.qgGrade === 'F' || (params.fv5PerShare != null && params.fv5PerShare > 0))
  ) {
    const isGradeF = params.qgGrade === 'F'
    const fv5 = params.fv5PerShare && params.fv5PerShare > 0 ? params.fv5PerShare : 0
    const defFv5 =
      params.defensiveFv5PerShare && params.defensiveFv5PerShare > 0
        ? params.defensiveFv5PerShare
        : params.defensiveBaseScore != null && params.defensiveBaseScore > 0
          ? params.basePrice * Math.pow(1 + params.defensiveBaseScore / 1000, 5)
          : fv5 * 0.75

    // Nếu người dùng kéo thanh G-Score trong What-If simulator, cho phép nhân điều chỉnh nhẹ tương đối so với 1.0
    const gAdj = options?.overrideGScore ?? params.gScore ?? 1.0
    const rawCagrPct = isGradeF || fv5 <= 0 ? 0 : (Math.pow(fv5 / safeP, 0.2) - 1) * 100
    const rawDefCagrPct = isGradeF || defFv5 <= 0 ? 0 : (Math.pow(defFv5 / safeP, 0.2) - 1) * 100

    // Bảo vệ toán học cho Điểm âm: không nhân G < 1 làm đẹp điểm âm
    const cagrPct = isGradeF ? 0 : rawCagrPct <= 0 ? rawCagrPct : rawCagrPct * gAdj
    const defensiveCagrPct = isGradeF
      ? 0
      : rawDefCagrPct <= 0
        ? rawDefCagrPct
        : rawDefCagrPct * gAdj

    const score = isGradeF ? 0 : round1(cagrPct * 10)
    const defensiveScore = isGradeF ? 0 : round1(defensiveCagrPct * 10)

    const yDivPct = params.dividendPerShare > 0 ? (params.dividendPerShare / safeP) * 100 : 0
    const earningsYieldPct = params.ownerEps > 0 ? (params.ownerEps / safeP) * 100 : 0
    const yRetPct = Math.max(0, earningsYieldPct - yDivPct)
    // Phân rã trực quan tương thích 3 cột hiển thị trên web: Cổ tức + Nội sinh lõi + Mở khóa ngoài lõi/tăng trưởng
    const reinvestPct = isGradeF ? 0 : Math.max(0, rawDefCagrPct - yDivPct)
    const rSotpPct = isGradeF ? 0 : Math.max(0, rawCagrPct - rawDefCagrPct)

    const r = cagrPct / 100
    const compound100m1Y = round1(100 * Math.pow(1 + r, 1))
    const compound100m3Y = round1(100 * Math.pow(1 + r, 3))
    const compound100m5Y = round1(100 * Math.pow(1 + r, 5))

    const sotpRatio = fv5 > 0 ? fv5 / safeP : null
    const sotpUpsidePct = sotpRatio != null ? (sotpRatio - 1) * 100 : null
    const ownerPe = params.ownerEps > 0 ? round2(safeP / params.ownerEps) : null

    const bearFloorPrice = params.bearFloorPrice ?? null
    const maxDownsidePct =
      bearFloorPrice && bearFloorPrice > 0 ? round1(((bearFloorPrice - safeP) / safeP) * 100) : null
    const upsideDownsideRatio =
      maxDownsidePct != null && maxDownsidePct < -0.5 && sotpUpsidePct != null && sotpUpsidePct > 0
        ? round2(sotpUpsidePct / Math.abs(maxDownsidePct))
        : null

    const thresholds = getGradeThresholds(params.qgGrade)
    const maxBuyPriceByGrade =
      !isGradeF && thresholds && thresholds.buy < 900
        ? solveTargetPriceForScore(params, thresholds.buy, options)
        : null

    return {
      price: round2(safeP),
      score,
      defensiveScore,
      yDivPct: round2(yDivPct),
      earningsYieldPct: round2(earningsYieldPct),
      yRetPct: round2(yRetPct),
      reinvestPct: round2(reinvestPct),
      rSotpPct: round2(rSotpPct),
      rawCagrPct: round2(rawCagrPct),
      cagrPct: round2(cagrPct),
      gScore: round2(gAdj),
      compound100m1Y,
      compound100m3Y,
      compound100m5Y,
      sotpRatio: sotpRatio != null ? round2(sotpRatio) : null,
      sotpUpsidePct: sotpUpsidePct != null ? round1(sotpUpsidePct) : null,
      ownerPe,
      classification: isGradeF ? 'Loại (Hạng F)' : getScoreClassification(score) || 'Kém Hấp Dẫn',
      buyPrice200: isGradeF ? null : solveTargetPriceForScore(params, 200, options),
      buyPrice150: isGradeF ? null : solveTargetPriceForScore(params, 150, options),
      method: '5yr-exit-v2',
      modelVersion: params.modelVersion === 'v2.5' ? 'v2.5' : 'v2',
      qgGrade: params.qgGrade,
      qgScore: params.qgScore,
      fv5PerShare: fv5 > 0 ? fv5 : undefined,
      bearFloorPrice,
      maxDownsidePct,
      upsideDownsideRatio,
      gradeBuyThreshold: thresholds?.buy ?? null,
      gradeConvictionThreshold: thresholds?.conviction ?? null,
      maxBuyPriceByGrade,
    }
  }

  // ── MÔ HÌNH V1: 3 ĐỘNG CƠ LÃI KÉP ──
  const gScore = options?.overrideGScore ?? params.gScore
  const sotpWeight = options?.overrideSotpWeight ?? params.sotpWeight
  const sotpCap = params.sotpCapPct ?? 8.0

  // Động cơ 1: Cổ tức tiền mặt (%/năm)
  const yDivPct = (params.dividendPerShare / safeP) * 100

  // Earnings Yield thực tế (%/năm)
  const earningsYieldPct = (params.ownerEps / safeP) * 100

  // Động cơ 2: Lợi nhuận giữ lại tái đầu tư (không tính trùng cổ tức)
  const yRetPct = Math.max(0, earningsYieldPct - yDivPct)
  const reinvestPct = yRetPct * params.kRoic

  // Động cơ 3: Phần thưởng biên an toàn SOTP 5 năm (phi tuyến, dừng ở 0 khi giá >= SOTP)
  let rSotpPct = 0
  let sotpRatio: number | null = null
  let sotpUpsidePct: number | null = null
  if (params.sotpPerShare > 0) {
    sotpRatio = params.sotpPerShare / safeP
    sotpUpsidePct = (sotpRatio - 1) * 100
    if (sotpRatio > 1) {
      const annualizedGapPct = (Math.pow(sotpRatio, 0.2) - 1) * 100
      rSotpPct = Math.min(sotpCap, Math.max(0, annualizedGapPct * sotpWeight))
    } else {
      rSotpPct = 0
    }
  }

  const defensiveCagrPct = (yDivPct + reinvestPct) * gScore
  const rawCagrPct = yDivPct + reinvestPct + rSotpPct
  const cagrPct = rawCagrPct * gScore

  const defensiveScore = round1(defensiveCagrPct * 10)
  const score = round1(cagrPct * 10)

  const r = cagrPct / 100
  const compound100m1Y = round1(100 * Math.pow(1 + r, 1))
  const compound100m3Y = round1(100 * Math.pow(1 + r, 3))
  const compound100m5Y = round1(100 * Math.pow(1 + r, 5))

  const ownerPe = params.ownerEps > 0 ? round2(safeP / params.ownerEps) : null

  return {
    price: round2(safeP),
    score,
    defensiveScore,
    yDivPct: round2(yDivPct),
    earningsYieldPct: round2(earningsYieldPct),
    yRetPct: round2(yRetPct),
    reinvestPct: round2(reinvestPct),
    rSotpPct: round2(rSotpPct),
    rawCagrPct: round2(rawCagrPct),
    cagrPct: round2(cagrPct),
    gScore: round2(gScore),
    compound100m1Y,
    compound100m3Y,
    compound100m5Y,
    sotpRatio: sotpRatio != null ? round2(sotpRatio) : null,
    sotpUpsidePct: sotpUpsidePct != null ? round1(sotpUpsidePct) : null,
    ownerPe,
    classification: getScoreClassification(score) || 'Kém Hấp Dẫn',
    buyPrice200: solveTargetPriceForScore(params, 200, options),
    buyPrice150: solveTargetPriceForScore(params, 150, options),
    method: '3-engine',
  }
}

/**
 * Tìm ngược mức giá P* (k VNĐ/cp) để cổ phiếu đạt đúng mức điểm targetScore (VD: 200đ hoặc 150đ).
 * Vì Score(P) là hàm đơn điệu giảm nghiêm ngặt theo P > 0, tìm kiếm nhị phân hội tụ chính xác tuyệt đối.
 */
export function solveTargetPriceForScore(
  params: ScoringModelParams,
  targetScore: number,
  options?: {
    overrideGScore?: number
    overrideSotpWeight?: number
  }
): number | null {
  // Mô hình V2 / V2.5 / V3 (5-Year Exit Value): công thức đóng chính xác P* = FV5 / (1 + targetScore / (1000 * G))^5
  if (params.modelVersion === 'v3' || params.modelVersion === 'v2.5' || params.modelVersion === 'v2') {
    if (params.modelVersion !== 'v3' && params.qgGrade === 'F') return null
    if (!params.fv5PerShare || params.fv5PerShare <= 0) return null
    if (targetScore <= 0) return null
    const gAdj = options?.overrideGScore ?? params.gScore ?? (params.modelVersion === 'v3' ? 0.85 : 1.0)
    if (gAdj <= 0) return null
    const targetCagr = targetScore / (1000 * gAdj)
    const pStar = params.fv5PerShare / Math.pow(1 + targetCagr, 5)
    return pStar > 0 && isFinite(pStar) ? round2(pStar) : null
  }

  const gScore = options?.overrideGScore ?? params.gScore
  const sotpWeight = options?.overrideSotpWeight ?? params.sotpWeight
  const sotpCap = params.sotpCapPct ?? 8.0

  if (gScore <= 0 || targetScore <= 0) return null
  if (params.ownerEps <= 0 && params.dividendPerShare <= 0 && params.sotpPerShare <= 0) {
    return null
  }

  const evalScore = (p: number): number => {
    const yDiv = (params.dividendPerShare / p) * 100
    const ey = (params.ownerEps / p) * 100
    const yRet = Math.max(0, ey - yDiv)
    const reinvest = yRet * params.kRoic
    let rSotp = 0
    if (params.sotpPerShare > p) {
      rSotp = Math.min(sotpCap, (Math.pow(params.sotpPerShare / p, 0.2) - 1) * 100 * sotpWeight)
    }
    return (yDiv + reinvest + rSotp) * gScore * 10
  }

  let lo = 0.1
  let hi = Math.max(params.basePrice * 10, params.sotpPerShare * 5, 500)

  // Mở rộng cận trên nếu điểm tại hi vẫn lớn hơn targetScore
  let guard = 0
  while (evalScore(hi) > targetScore && guard < 12) {
    hi *= 2
    guard++
  }

  if (evalScore(lo) < targetScore) return null

  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (evalScore(mid) >= targetScore) {
      lo = mid
    } else {
      hi = mid
    }
  }

  return round2((lo + hi) / 2)
}

/**
 * Fallback tuyến tính cho các báo cáo chưa có bộ tham số 3 động cơ chi tiết
 */
export function computeFallbackScore(
  baseScore: number | null,
  basePrice: number | null,
  currentPrice: number | null
): { currentScore: number | null; scoreDelta: number | null } {
  if (baseScore == null) return { currentScore: null, scoreDelta: null }
  if (!basePrice || !currentPrice || currentPrice <= 0 || basePrice <= 0) {
    return { currentScore: baseScore, scoreDelta: 0 }
  }
  const adjusted = round1(baseScore * (basePrice / currentPrice))
  const delta = round1(adjusted - baseScore)
  return { currentScore: adjusted, scoreDelta: delta }
}

/**
 * Hàm tính nhanh điểm Chuẩn Hóa Cấp 2 & Cấp 1 cho chuỗi lịch sử giá theo ngày.
 * Nếu có updateHistory, biểu đồ tự động dùng đúng bộ tham số của từng giai đoạn lịch sử
 * (ngày trước sự kiện dùng tham số cũ, từ ngày sự kiện trở đi chuyển sang tham số mới -> thể hiện rõ bước nhảy điểm).
 */
export function computeDailyScoreSeries(
  params: ScoringModelParams | null,
  baseScore: number | null,
  basePrice: number | null,
  candles: { date: string; close: number }[],
  options?: {
    overrideGScore?: number
    overrideSotpWeight?: number
    updateHistory?: SlugUpdateHistory | null
  }
): DailyScorePoint[] {
  if (!candles || candles.length === 0) return []

  const history = options?.updateHistory
  const sortedEvents =
    history && Array.isArray(history.events) && history.events.length > 0
      ? [...history.events].sort((a, b) => a.dateIso.localeCompare(b.dateIso))
      : []

  // Gắn mỗi sự kiện vào phiên giao dịch đầu tiên >= event.dateIso (để cuối tuần/ngày lễ vẫn hiện chấm mốc!)
  const eventByCandleDate = new Map<string, ScoreUpdateEvent>()
  if (sortedEvents.length > 0) {
    for (const ev of sortedEvents) {
      const targetCandle = candles.find((c) => c.date >= ev.dateIso)
      if (targetCandle) {
        // Nếu cùng 1 ngày có nhiều sự kiện, ưu tiên sự kiện mới hơn
        eventByCandleDate.set(targetCandle.date, ev)
      }
    }
  }

  const resolveParamsForDate = (isoDate: string): ScoringModelParams | null => {
    if (!history || sortedEvents.length === 0) return params
    let active: ScoringModelParams = history.initialParams
    for (const ev of sortedEvents) {
      if (isoDate >= ev.dateIso && ev.newParams) {
        active = ev.newParams
      } else {
        break
      }
    }
    return active
  }

  const result: DailyScorePoint[] = []
  for (const c of candles) {
    if (!c.close || c.close <= 0) continue
    // Chuẩn hóa đơn vị về k VNĐ (nếu giá > 500 tức đang ở VNĐ)
    const priceK = c.close > 500 ? c.close / 1000 : c.close

    let score: number | null = null
    let defensiveScore: number | null = null
    const effectiveParams = resolveParamsForDate(c.date)

    if (effectiveParams) {
      const bd = computeThreeEngineScore(effectiveParams, priceK, options)
      score = bd.score
      defensiveScore = bd.defensiveScore
    } else if (baseScore != null && basePrice && basePrice > 0) {
      score = round1(baseScore * (basePrice / priceK))
      defensiveScore = score
    }

    if (score == null) continue

    const parts = c.date.split('-')
    const dateLabel = parts.length === 3 ? `${parts[2]}/${parts[1]}` : c.date
    const ev = eventByCandleDate.get(c.date)

    result.push({
      date: c.date,
      dateLabel,
      price: round2(priceK),
      score,
      defensiveScore: defensiveScore ?? score,
      ...(ev
        ? {
            event: {
              id: ev.id,
              date: ev.date,
              eventType: ev.eventType,
              title: ev.title,
              fundamentalDelta: ev.fundamentalDelta,
            },
          }
        : {}),
    })
  }

  return result
}
