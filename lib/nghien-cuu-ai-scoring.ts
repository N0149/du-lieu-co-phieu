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
  /** Giá lúc nghiên cứu / lập báo cáo (k VNĐ/cp, VD: 50.0 = 50.000đ) */
  basePrice: number
  /** Cổ tức tiền mặt dự phóng hàng năm (k VNĐ/cp, VD: 5.0 = 5.000đ) */
  dividendPerShare: number
  /** Lợi nhuận thực thuộc cổ đông trên mỗi CP - Owner's EPS (k VNĐ/cp, đã trừ quỹ KTPL) */
  ownerEps: number
  /** Hệ số hiệu quả tái đầu tư lợi nhuận giữ lại (0.50 – 1.20) */
  kRoic: number
  /** Giá trị SOTP Chuẩn hóa trên mỗi cổ phiếu (k VNĐ/cp) */
  sotpPerShare: number
  /** Trọng số ghi nhận hội tụ SOTP 5 năm trong công thức báo cáo (chuẩn quy trình = 0.15) */
  sotpWeight: number
  /** Hệ số quản trị & bảo toàn vốn G-Score (0.50 – 1.20) */
  gScore: number
  /** Điểm chuẩn hóa gốc (Cấp 2) ghi nhận trong báo cáo tại basePrice */
  baseScore: number
  /** Điểm phòng thủ gốc (Cấp 1) tại basePrice */
  defensiveBaseScore?: number
  /** Kỳ BCTC cập nhật mới nhất trong báo cáo (VD: "Q3/2026", "6T/2026", "T11/2026") */
  reportPeriod?: string
  /** Ghi chú ngắn về nguồn thông số (VD: "Cập nhật BCTC Q3/2026") */
  note?: string
  /** Có phải báo cáo định giá mới nhất / chính thức cho mã CK này không */
  isPrimaryForTicker?: boolean
  /**
   * Hệ số trần R_SOTP (mặc định 8.0%/năm theo quy trình chuẩn)
   */
  sotpCapPct?: number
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
  /** Phương pháp tính đã sử dụng: '3-engine' (chính xác) | 'linear-fallback' */
  method: '3-engine' | 'linear-fallback'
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

/**
 * Tính chính xác Điểm 3 Động Cơ theo thị giá P (k VNĐ/cp) và optional override G-Score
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
