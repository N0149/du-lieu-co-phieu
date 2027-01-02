/**
 * Bộ phân tích thông minh báo cáo chấm điểm AI từ Gemini (Markdown -> Metadata + Tham số 3 động cơ)
 * - Ưu tiên 1: Đọc trực tiếp khối ```scoring-params {...} ``` nếu Gemini xuất ra.
 * - Ưu tiên 2 (Fallback tự động): Bóc tách bằng biểu thức chính quy chuẩn từ cấu trúc báo cáo 3 động cơ tiếng Việt.
 * - Luôn kiểm chứng chéo bằng công thức computeThreeEngineScore giống hệt web (lib/nghien-cuu-ai-scoring.ts).
 */

export function computeThreeEngineScore(params, price) {
  if (!params || !price || price <= 0) return null
  const safePrice = Math.max(Number(price), 0.01)

  // Mô hình V3.0: 5-Year Exit Value (FV5) + 1 Trục Điểm + G-Score 4 bậc (0.00 / 0.70 / 0.85 / 1.00)
  if (params.modelVersion === 'v3' && Number(params.fv5PerShare) > 0) {
    const gVal = params.gScore != null ? Number(params.gScore) : 0.85
    if (gVal <= 0) {
      return { score: 0, defensiveScore: 0, rawScore: 0, yDiv: 0, yRet: 0, retContribution: 0, rSotp: 0 }
    }
    const fv5 = Number(params.fv5PerShare)
    const defFv5 =
      Number(params.defensiveFv5PerShare) > 0
        ? Number(params.defensiveFv5PerShare)
        : params.defensiveBaseScore != null && Number(params.basePrice) > 0
          ? Number(params.basePrice) * Math.pow(1 + Number(params.defensiveBaseScore) / (1000 * Math.max(0.7, gVal)), 5)
          : fv5 * 0.75
    const rawCagr = (Math.pow(fv5 / safePrice, 0.2) - 1) * 100
    const rawDefCagr = (Math.pow(defFv5 / safePrice, 0.2) - 1) * 100
    const rawScore = Math.round(rawCagr * 10 * 10) / 10
    const rawDefScore = Math.round(rawDefCagr * 10 * 10) / 10
    const score = rawScore <= 0 ? rawScore : Math.round(rawScore * gVal * 10) / 10
    const defensiveScore = rawDefScore <= 0 ? rawDefScore : Math.round(rawDefScore * gVal * 10) / 10
    const yDiv = Number(params.dividendPerShare || 0) > 0 ? (Number(params.dividendPerShare) / safePrice) * 100 : 0
    return {
      score,
      defensiveScore,
      rawScore,
      yDiv: Math.round(yDiv * 100) / 100,
      yRet: Math.round(Math.max(0, rawDefCagr - yDiv) * 100) / 100,
      retContribution: Math.round(Math.max(0, rawDefCagr - yDiv) * 100) / 100,
      rSotp: Math.round(Math.max(0, rawCagr - rawDefCagr) * 100) / 100,
    }
  }

  // Mô hình V2.0 / V2.5: 5-Year Exit Value (FV5)
  if ((params.modelVersion === 'v2.5' || params.modelVersion === 'v2') && Number(params.fv5PerShare) > 0) {
    if (String(params.qgGrade || '').toUpperCase() === 'F') {
      return { score: 0, defensiveScore: 0, yDiv: 0, yRet: 0, retContribution: 0, rSotp: 0 }
    }
    const fv5 = Number(params.fv5PerShare)
    const defFv5 =
      Number(params.defensiveFv5PerShare) > 0
        ? Number(params.defensiveFv5PerShare)
        : params.defensiveBaseScore != null && Number(params.basePrice) > 0
          ? Number(params.basePrice) * Math.pow(1 + Number(params.defensiveBaseScore) / 1000, 5)
          : fv5 * 0.75
    const gAdj = Number(params.gScore || 1.0)
    const cagr = (Math.pow(fv5 / safePrice, 0.2) - 1) * 100 * gAdj
    const defCagr = (Math.pow(defFv5 / safePrice, 0.2) - 1) * 100 * gAdj
    const yDiv = Number(params.dividendPerShare || 0) > 0 ? (Number(params.dividendPerShare) / safePrice) * 100 : 0
    return {
      score: Math.round(cagr * 10 * 10) / 10,
      defensiveScore: Math.round(defCagr * 10 * 10) / 10,
      yDiv: Math.round(yDiv * 100) / 100,
      yRet: Math.round(Math.max(0, defCagr - yDiv) * 100) / 100,
      retContribution: Math.round(Math.max(0, defCagr - yDiv) * 100) / 100,
      rSotp: Math.round(Math.max(0, cagr - defCagr) * 100) / 100,
    }
  }

  // Mô hình V1: 3 động cơ lãi kép
  const yDiv = (Number(params.dividendPerShare || 0) / safePrice) * 100
  const earningsYield = (Number(params.ownerEps || 0) / safePrice) * 100
  const yRet = Math.max(0, earningsYield - yDiv)
  const retContribution = yRet * Number(params.kRoic || 0)
  const sotpRatio = Number(params.sotpPerShare || 0) / safePrice
  const rawSotpCagr = sotpRatio > 1 ? (Math.pow(sotpRatio, 1 / 5) - 1) * 100 : 0
  const sotpWeight = Number(params.sotpWeight ?? 0.15)
  const rSotp = Math.min(8.0, rawSotpCagr * sotpWeight)
  const gScore = Number(params.gScore || 1.0)
  const score = Math.round((yDiv + retContribution + rSotp) * gScore * 10 * 10) / 10
  const defensiveScore = Math.round((yDiv + retContribution) * gScore * 10 * 10) / 10
  return {
    score,
    defensiveScore,
    yDiv: Math.round(yDiv * 100) / 100,
    yRet: Math.round(yRet * 100) / 100,
    retContribution: Math.round(retContribution * 100) / 100,
    rSotp: Math.round(rSotp * 100) / 100,
  }
}

export function getScoreClassification(score) {
  if (score == null || isNaN(score)) return ''
  if (score > 200) return 'Siêu Hấp Dẫn'
  if (score > 150) return 'Khả Quan'
  if (score > 100) return 'Theo Dõi'
  return 'Kém Hấp Dẫn'
}

export function detectReportPeriod(markdown, fallback = 'Q4/2026') {
  const probe = String(markdown || '').slice(0, 4000)
  if (/(?:q1|quý\s*(?:1|i))\s*[\/\-]?\s*2027/i.test(probe)) return 'Q1/2027'
  if (/(?:bctc|báo\s*cáo\s*tài\s*chính)[^\n]{0,40}kiểm\s*toán[^\n]{0,20}2026|fy\s*2026\s*(?:audited|kiểm\s*toán)/i.test(probe)) {
    return 'BCTC 2026'
  }
  if (/(?:q4|quý\s*(?:4|iv))\s*[\/\-]?\s*2026|cả\s*năm\s*2026|lũy\s*kế\s*12\s*tháng\s*(?:năm\s*)?2026|31\/12\/2026/i.test(probe)) {
    return 'Q4/2026'
  }
  if (/(?:q3|quý\s*(?:3|iii))\s*[\/\-]?\s*2026|9t\s*[\/\-]?\s*2026|9\s*tháng\s*(?:đầu\s*năm\s*)?2026/i.test(probe)) {
    return 'Q3/2026'
  }
  if (/bán\s*niên\s*2026|6t\s*[\/\-]?\s*2026|(?:q2|quý\s*(?:2|ii))\s*[\/\-]?\s*2026/i.test(probe)) {
    return 'BN/2026'
  }
  return fallback
}

export function slugifyVietnamese(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
    .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
    .replace(/[ìíịỉĩ]/g, 'i')
    .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
    .replace(/[ùúụủũưừứựửữ]/g, 'u')
    .replace(/[ỳýỵỷỹ]/g, 'y')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function parseVnNumber(str) {
  if (str == null) return null
  const cleaned = String(str).trim().replace(/\s+/g, '')
  if (!cleaned) return null
  // VN format like 12.650 or 12,65 or 1.250,5
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'))
  }
  if (/^\d+,\d+$/.test(cleaned)) {
    return parseFloat(cleaned.replace(',', '.'))
  }
  const n = parseFloat(cleaned.replace(/,/g, ''))
  return isNaN(n) ? null : n
}

function normalizePriceK(val) {
  if (val == null || isNaN(val) || val <= 0) return null
  return val > 500 ? Math.round((val / 1000) * 1000) / 1000 : Math.round(val * 1000) / 1000
}

/**
 * Strip ```scoring-params ... ```, ```scoring-update ... ``` AND accidental Gemini Thinking ```python ... ``` blocks
 */
export function stripScoringParamsBlock(markdown) {
  return String(markdown || '')
    .replace(/\n*```(?:scoring-params|scoring_params|scoring-update|scoring_update)\s*\n[\s\S]*?```\s*/gi, '\n')
    .replace(/\n*```(?:python|py)\s*\n[\s\S]*?```\s*/gi, '\n')
    .replace(/^\s*\n+/, '')
    .trim()
}

/**
 * Extract JSON block if present
 */
function extractJsonBlock(markdown) {
  const m = String(markdown || '').match(/```(?:scoring-params|scoring_params)\s*\n([\s\S]*?)```/i)
  if (!m) return null
  try {
    const parsed = JSON.parse(m[1].trim())
    if (parsed && typeof parsed === 'object') return parsed
  } catch {
    // Try looser JSON cleanup (trailing commas)
    try {
      const fixed = m[1].trim().replace(/,\s*}/g, '}')
      const parsed = JSON.parse(fixed)
      if (parsed && typeof parsed === 'object') return parsed
    } catch {}
  }
  return null
}

/**
 * Detect stock ticker from markdown text
 */
function detectTicker(markdown, tickerHint) {
  if (tickerHint && /^[A-Z0-9]{3}$/i.test(tickerHint.trim())) {
    return tickerHint.trim().toUpperCase()
  }
  const head = String(markdown || '').slice(0, 1500)
  const patterns = [
    /^ticker:\s*"?([A-Z0-9]{3})"?/m,
    /CỔ PHIẾU[:\s\*]+([A-Z0-9]{3})\b/i,
    /\((?:HOSE|HNX|UPCOM|UPCoM)[:\s]+([A-Z0-9]{3})\)/i,
    /chấm điểm(?:\s+chuẩn hóa)?\s+([A-Z0-9]{3})\b/i,
    /\*\*([A-Z0-9]{3})\**\s+đạt\s+[\d,\.]+\s*điểm/i,
    /^#\s*\[?([A-Z0-9]{3})\]?/m,
  ]
  for (const re of patterns) {
    const m = head.match(re)
    if (m && m[1]) return m[1].toUpperCase()
  }
  return ''
}

/**
 * Strip LaTeX wrappers like \text{...}, \mathbf{...}, \%, \times so regexes read clean text
 */
function cleanLatexToPlain(text) {
  return String(text || '')
    .replace(/\\(?:text|mathbf|mathrm|textbf)\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1 / $2)')
    .replace(/\\%/g, '%')
    .replace(/\\times/g, 'x')
    .replace(/\\rightarrow|\\implies/g, '=>')
    .replace(/[\*`$\\{}]/g, ' ')
    .replace(/[ \t]+/g, ' ')
}

/**
 * Smart regex fallback extractor for 3-engine parameters from Vietnamese Gemini reports
 */
function extractRegexParams(markdown, priceHint) {
  const text = stripScoringParamsBlock(markdown)
  const plain = cleanLatexToPlain(text).replace(/\s+/g, ' ')

  // 1. Base price (k VND)
  let basePrice = normalizePriceK(priceHint)
  if (!basePrice) {
    const pm =
      plain.match(/(?:thị giá(?:\s+tham chiếu)?|tại(?:\s+mức)?\s+(?:thị\s+)?giá)\s*[:=]?\s*([\d\.,]+)\s*(?:đồng|VNĐ|VND|đ\/cp|k)/i) ||
      plain.match(/giá\s+([\d\.,]+)\s*(?:đồng\/cp|VNĐ\/cp|đ\/cp)/i)
    if (pm) basePrice = normalizePriceK(parseVnNumber(pm[1]))
  }

  // 2. Official score (Level 2)
  let baseScore = null
  const sm =
    plain.match(/(?:Cấp độ 2|Cấp độ Chuẩn hóa Thực tế)[^\|]{0,120}\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*([\d,\.]+)\s*(?:ĐIỂM|điểm)/i) ||
    plain.match(/ĐIỂM XẾP HẠNG CHUẨN HÓA[^0-9]{0,50}([\d,\.]+)\s*(?:\/\s*100)?\s*(?:điểm|ĐIỂM)/i) ||
    plain.match(/đạt\s+([\d,\.]+)\s*(?:điểm|ĐIỂM)/i)
  if (sm) baseScore = parseVnNumber(sm[1])

  // 3. Defensive score (Level 1)
  let defensiveBaseScore = null
  const dm =
    plain.match(/(?:Cấp độ 1|Cấp độ Phòng thủ Tuyệt đối)[^\|]{0,120}\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*([\d,\.]+)\s*(?:ĐIỂM|điểm)/i) ||
    plain.match(/Điểm Phòng [Tt]hủ\s*\(Cấp\s*1\)[^0-9]{0,60}=\s*([\d,\.]+)\s*(?:điểm|ĐIỂM)/i)
  if (dm) defensiveBaseScore = parseVnNumber(dm[1])

  // 4. Dividend yield or DPS
  let dividendPerShare = null
  const yDivM = plain.match(/Y\s*_\s*div\s*=[^=\n]{0,60}=\s*([\d,\.]+)\s*%/i) ||
    plain.match(/Y\s*_\s*div\s*=\s*([\d,\.]+)\s*%/i) ||
    plain.match(/Động cơ 1[^\n]{0,160}=\s*([\d,\.]+)\s*%\s*\/\s*năm/i)
  if (yDivM && basePrice) {
    const yDivPct = parseVnNumber(yDivM[1])
    if (yDivPct != null && yDivPct >= 0 && yDivPct < 50) {
      dividendPerShare = Math.round(((yDivPct / 100) * basePrice) * 1000) / 1000
    }
  }
  const dpsM = plain.match(/(?:cổ tức tiền mặt|bình quân 5 năm)[^0-9]{0,60}([\d\.,]+)\s*(?:đồng|VNĐ|đ)(?:\/cp|\/năm)/i)
  if (dpsM && dividendPerShare == null) {
    const rawDps = parseVnNumber(dpsM[1])
    if (rawDps != null) {
      dividendPerShare = rawDps > 50 ? Math.round((rawDps / 1000) * 1000) / 1000 : rawDps
    }
  }

  // 5. Earnings Yield -> ownerEps
  let ownerEps = null
  const eyM =
    plain.match(/Earnings Yield[^=%]{0,90}=\s*(?:\([^)]+\)\s*=\s*)?([\d,\.]+)\s*%/i) ||
    plain.match(/Earnings Yield[^%]{0,120}=\s*([\d,\.]+)\s*%/i)
  if (eyM && basePrice) {
    const eyPct = parseVnNumber(eyM[1])
    if (eyPct != null && eyPct > 0 && eyPct < 100) {
      ownerEps = Math.round(((eyPct / 100) * basePrice) * 1000) / 1000
    }
  }

  // 6. K_ROIC
  let kRoic = null
  const kM = plain.match(/K\s*_\s*ROIC\s*\)?\s*[:=]\s*([\d,\.]+)/i)
  if (kM) {
    const kv = parseVnNumber(kM[1])
    if (kv != null && kv > 0 && kv <= 2) kRoic = kv
  }

  // 7. SOTP per share
  let sotpPerShare = null
  const ratioM =
    plain.match(/SOTP Chuẩn hóa\s*\/\s*Vốn hóa[^=\n]{0,40}=\s*(?:[\d\.,]+\s*\/\s*[\d\.,]+\s*=\s*)?(?:\([^)]+\)\s*=\s*)?([\d,\.]+)\s*(?:x|lần|=>|\b)/i) ||
    plain.match(/SOTP Chuẩn hóa gấp\s*([\d,\.]+)\s*(?:x|lần)/i)
  if (ratioM && basePrice) {
    const r = parseVnNumber(ratioM[1])
    if (r && r > 0.3 && r < 10) {
      sotpPerShare = Math.round(basePrice * r * 1000) / 1000
    }
  }
  if (!sotpPerShare) {
    const sotpM = plain.match(/SOTP Chuẩn hóa\s*[:=]?\s*([\d\.,]+)\s*(?:đồng|VNĐ|đ)\/cp/i)
    if (sotpM) sotpPerShare = normalizePriceK(parseVnNumber(sotpM[1]))
  }
  if (!sotpPerShare) {
    // Table row: | Giá trị trên mỗi cổ phiếu | Thận trọng | Cơ sở | Lạc quan | ... | Chuẩn hóa |
    const tblM = plain.match(/Giá trị (?:hợp lý|trên mỗi cổ phiếu)[^\|]*\|\s*[\d\.,]+\s*\|\s*([\d\.,]+)/i)
    if (tblM) sotpPerShare = normalizePriceK(parseVnNumber(tblM[1]))
  }

  // 8. G-Score
  let gScore = null
  const gM =
    plain.match(/G\s*-?\s*Score\s*(?:tham khảo\s*)?(?:đề xuất|khách quan|chọn|đánh giá)?\s*[:=]\s*([\d,\.]+)/i) ||
    plain.match(/G\s*-?\s*Score[^0-9]{0,45}mức\s*([\d,\.]+)/i) ||
    plain.match(/Cấp độ 2[^\|]{0,90}G\s*=\s*([\d,\.]+)/i) ||
    plain.match(/Đề xuất\s*\(\s*G\s*=\s*([\d,\.]+)\s*\)/i)
  if (gM) {
    const gv = parseVnNumber(gM[1])
    if (gv != null && gv >= 0.4 && gv <= 1.3) gScore = gv
  }

  const sotpWeight = 0.15

  const hasEnough =
    basePrice != null &&
    ownerEps != null &&
    kRoic != null &&
    sotpPerShare != null &&
    gScore != null

  const detectedPeriod = detectReportPeriod(markdown, 'Q4/2026')
  if (!hasEnough) {
    return {
      source: 'partial-regex',
      params: {
        basePrice: basePrice ?? 0,
        dividendPerShare: dividendPerShare ?? 0,
        ownerEps: ownerEps ?? 0,
        kRoic: kRoic ?? 0.85,
        sotpPerShare: sotpPerShare ?? (basePrice ?? 0),
        sotpWeight,
        gScore: gScore ?? 1.0,
        baseScore: baseScore ?? 0,
        defensiveBaseScore: defensiveBaseScore ?? 0,
        reportPeriod: detectedPeriod,
      },
      complete: false,
    }
  }

  const prelim = {
    basePrice,
    dividendPerShare: dividendPerShare ?? 0,
    ownerEps,
    kRoic,
    sotpPerShare,
    sotpWeight,
    gScore,
    baseScore: baseScore ?? 0,
    defensiveBaseScore: defensiveBaseScore ?? 0,
    reportPeriod: detectedPeriod,
  }
  const calc = computeThreeEngineScore(prelim, prelim.basePrice)
  if (!prelim.baseScore && calc) prelim.baseScore = calc.score
  if (!prelim.defensiveBaseScore && calc) prelim.defensiveBaseScore = calc.defensiveScore

  return {
    source: 'regex',
    params: prelim,
    complete: true,
  }
}

/**
 * Extract summary snippet (first meaningful paragraph ~260 chars)
 */
export function extractSummary(markdown) {
  const clean = stripScoringParamsBlock(markdown)
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/^#+\s+.*$/gm, '')
    .replace(/\|.*\|/g, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\$\$?[\s\S]*?\$\$?/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 50)

  const first = clean[0] || ''
  return first.length > 280 ? first.slice(0, 277).trim() + '...' : first
}

/**
 * Nhận diện xem báo cáo có thuộc chuẩn V3.0 (5-Year Exit Value + 1 Trục điểm + G-Score 4 bậc, bỏ Hạng A/B/C/F) không
 */
export function isV3ReportText(markdown) {
  const s = String(markdown || '')
  return /phiên bản 3\.0|\bv3\.0\b|điểm gốc cấp độ 2|điểm xếp hạng cuối cùng|g-score ước tính|140đ sau g-score|giá mua tối đa đạt chuẩn \(140đ/i.test(s)
}

/**
 * Nhận diện xem báo cáo có thuộc chuẩn V2.0/V2.5 (5-Year Exit Value FV5 + Q&G Scorecard A/B/C/F) không
 */
export function isV2ReportText(markdown) {
  const s = String(markdown || '')
  return /5-year exit value|phiên bản 2\.|quy trình[^\n]{0,40}v2|q&g scorecard|hạng chất lượng|giá mục tiêu 5 năm|bear case downside|fv_?5\s*=/i.test(s)
}

/**
 * Regex fallback chuyên biệt cho báo cáo chuẩn V3.0 (5-Year Exit Value + G-Score 4 bậc)
 */
function extractV3RegexParams(markdown, priceHint) {
  const text = stripScoringParamsBlock(markdown)
  const plain = cleanLatexToPlain(text).replace(/\s+/g, ' ')

  let basePrice = normalizePriceK(priceHint)
  if (!basePrice) {
    const pm =
      plain.match(/(?:thị giá(?:\s+phiên gần nhất|\s+tham chiếu)?|tại(?:\s+mức)?\s+(?:thị\s+)?giá)\s*[:=]?\s*([\d\.,]+)\s*(?:đồng|VNĐ|VND|đ\/cp|k)/i) ||
      plain.match(/giá\s+([\d\.,]+)\s*(?:đồng\/cp|VNĐ\/cp|đ\/cp)/i)
    if (pm) basePrice = normalizePriceK(parseVnNumber(pm[1]))
  }

  // G-Score 4 bậc (0.00 / 0.70 / 0.85 / 1.00)
  let gScore = 0.85
  const gM =
    plain.match(/G\s*-?\s*Score\s*(?:ước tính|áp dụng|đề xuất)?\s*[:=]\s*([\d,\.]+)/i) ||
    plain.match(/G\s*=\s*(0[,\.]00?|0[,\.]70?|0[,\.]85|1[,\.]00?)/i)
  if (gM) {
    const gv = parseVnNumber(gM[1])
    if (gv != null && gv >= 0 && gv <= 1.2) gScore = gv
  }

  // Điểm Gốc Cấp 2 (trước G-Score)
  let rawBaseScore = null
  const rsm = plain.match(/Điểm Gốc\s*(?:Cấp độ 2)?\s*(?:\(Trước G-Score\))?\s*[:=]?\s*(-?[\d,\.]+)\s*(?:ĐIỂM|điểm)/i)
  if (rsm) rawBaseScore = parseVnNumber(rsm[1])

  // Điểm Xếp hạng Cuối cùng (sau G-Score)
  let baseScore = null
  const sm =
    plain.match(/ĐIỂM XẾP HẠNG CUỐI CÙNG[^-0-9]{0,40}(-?[\d,\.]+)\s*(?:ĐIỂM|điểm)/i) ||
    plain.match(/Cấp độ 2[^\|]{0,100}\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*(-?[\d,\.]+)/i)
  if (sm) baseScore = parseVnNumber(sm[1])
  if (baseScore == null && rawBaseScore != null) {
    baseScore = gScore <= 0 ? 0 : rawBaseScore <= 0 ? rawBaseScore : Math.round(rawBaseScore * gScore * 10) / 10
  }

  // Điểm Phòng thủ Cấp 1
  let defensiveBaseScore = null
  const dm =
    plain.match(/Cấp độ 1[^\|]{0,100}\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*(-?[\d,\.]+)/i) ||
    plain.match(/Điểm Gốc Cấp độ 1[^-0-9]{0,40}(-?[\d,\.]+)/i)
  if (dm) defensiveBaseScore = parseVnNumber(dm[1])

  // Giá Mục Tiêu 5 Năm (FV5/cp)
  let fv5PerShare = null
  const fvM =
    plain.match(/Giá Mục Tiêu 5 Năm[^0-9]{0,60}([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|VNĐ\/cp)/i) ||
    plain.match(/Tổng Giá trị Đích Năm 5[^~≈]{0,100}[~≈]\s*([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|VNĐ\/cp)/i)
  if (fvM) fv5PerShare = normalizePriceK(parseVnNumber(fvM[1]))
  if (!fv5PerShare && basePrice && rawBaseScore != null) {
    fv5PerShare = Math.round(basePrice * Math.pow(1 + rawBaseScore / 1000, 5) * 1000) / 1000
  } else if (!fv5PerShare && basePrice && baseScore != null && gScore > 0) {
    const inferredRaw = baseScore <= 0 ? baseScore : baseScore / gScore
    fv5PerShare = Math.round(basePrice * Math.pow(1 + inferredRaw / 1000, 5) * 1000) / 1000
  }

  let defensiveFv5PerShare = null
  const defFvM = plain.match(/Cấp độ 1[^~≈]{0,220}FV\s*_?\s*5[^~≈]{0,60}[~≈]\s*([\d\.,]+)\s*(?:đ\/cp|đồng\/cp)/i)
  if (defFvM) defensiveFv5PerShare = normalizePriceK(parseVnNumber(defFvM[1]))
  if (!defensiveFv5PerShare && basePrice && defensiveBaseScore != null && gScore > 0) {
    const inferredRawDef = defensiveBaseScore <= 0 ? defensiveBaseScore : defensiveBaseScore / gScore
    defensiveFv5PerShare = Math.round(basePrice * Math.pow(1 + inferredRawDef / 1000, 5) * 1000) / 1000
  }

  let bearFloorPrice = null
  const bfM =
    plain.match(/(?:Giá sàn Kịch bản Xấu|Giá trị Sàn|Bear Case Floor|Sàn ngắn hạn)[^0-9]{0,50}(?:[~≈]\s*)?([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|VNĐ\/cp|đ\b)/i)
  if (bfM) bearFloorPrice = normalizePriceK(parseVnNumber(bfM[1]))

  let dividendPerShare = 0
  const divM = plain.match(/cổ tức[^0-9]{0,50}([\d\.,]+)\s*(?:đ\/cp|đồng\/cp)\/năm/i)
  if (divM) {
    const d = parseVnNumber(divM[1])
    if (d != null) dividendPerShare = d > 50 ? Math.round((d / 1000) * 1000) / 1000 : d
  }

  let ownerEps = 0
  const epsM = plain.match(/EPS\s*(?:thực|Thực thuộc Cổ đông)[^\|]*\|\s*([\d\.,]+)/i)
  if (epsM) {
    const e = parseVnNumber(epsM[1])
    if (e != null) ownerEps = e > 200 ? Math.round((e / 1000) * 1000) / 1000 : e
  }

  const complete = Boolean(basePrice && fv5PerShare && baseScore != null)
  const params = {
    modelVersion: 'v3',
    basePrice: basePrice ?? 0,
    dividendPerShare,
    ownerEps,
    kRoic: 1.0,
    sotpPerShare: fv5PerShare ?? (basePrice ?? 0),
    sotpWeight: 0.15,
    gScore,
    fv5PerShare: fv5PerShare ?? 0,
    defensiveFv5PerShare: defensiveFv5PerShare ?? 0,
    bearFloorPrice: bearFloorPrice ?? undefined,
    rawBaseScore: rawBaseScore ?? undefined,
    baseScore: baseScore ?? 0,
    defensiveBaseScore: defensiveBaseScore ?? 0,
    reportPeriod: detectReportPeriod(markdown, 'Q4/2026'),
  }

  return {
    source: complete ? 'v3-regex' : 'v3-partial-regex',
    params,
    complete,
  }
}

/**
 * Regex fallback chuyên biệt cho báo cáo chuẩn V2.0 / V2.5 (5-Year Exit Value)
 */
function extractV2RegexParams(markdown, priceHint) {
  const text = stripScoringParamsBlock(markdown)
  const plain = cleanLatexToPlain(text).replace(/\s+/g, ' ')

  // 1. Thị giá (k VNĐ)
  let basePrice = normalizePriceK(priceHint)
  if (!basePrice) {
    const pm =
      plain.match(/(?:thị giá(?:\s+phiên gần nhất|\s+tham chiếu)?|tại(?:\s+mức)?\s+(?:thị\s+)?giá)\s*[:=]?\s*([\d\.,]+)\s*(?:đồng|VNĐ|VND|đ\/cp|k)/i) ||
      plain.match(/giá\s+([\d\.,]+)\s*(?:đồng\/cp|VNĐ\/cp|đ\/cp)/i)
    if (pm) basePrice = normalizePriceK(parseVnNumber(pm[1]))
  }

  // 2. Điểm Xếp hạng Chuẩn hóa Cấp 2
  let baseScore = null
  const sm =
    plain.match(/ĐIỂM XẾP HẠNG CHUẨN HÓA[^0-9]{0,40}([\d,\.]+)\s*(?:ĐIỂM|điểm)/i) ||
    plain.match(/Cấp độ 2[^\|]{0,90}\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*([\d,\.]+)\s*(?:ĐIỂM|điểm)/i) ||
    plain.match(/đạt\s+([\d,\.]+)\s*(?:ĐIỂM|điểm)/i)
  if (sm) baseScore = parseVnNumber(sm[1])

  // 3. Điểm Phòng thủ Tuyệt đối Cấp 1
  let defensiveBaseScore = null
  const dm =
    plain.match(/Cấp độ 1[^\|]{0,90}\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*[^\|]+\|\s*([\d,\.]+)\s*(?:ĐIỂM|điểm)/i) ||
    plain.match(/Điểm Phòng thủ(?:\s+Tuyệt đối)?(?:\s+Cấp\s*1)?[^0-9]{0,50}(?:đạt|=)\s*([\d,\.]+)\s*(?:điểm|ĐIỂM)/i)
  if (dm) defensiveBaseScore = parseVnNumber(dm[1])

  // 4. Giá Mục Tiêu 5 Năm (FV5/cp)
  let fv5PerShare = null
  const fvM =
    plain.match(/Giá Mục Tiêu 5 Năm[^0-9]{0,60}([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|VNĐ\/cp)/i) ||
    plain.match(/Tổng Giá trị Đích Năm 5[^~≈]{0,100}[~≈]\s*([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|VNĐ\/cp)/i)
  if (fvM) fv5PerShare = normalizePriceK(parseVnNumber(fvM[1]))
  // Fallback chuẩn xác tuyệt đối từ basePrice & baseScore: FV5 = P0 * (1 + Score/1000)^5
  if (!fv5PerShare && basePrice && baseScore != null && baseScore > 0) {
    fv5PerShare = Math.round(basePrice * Math.pow(1 + baseScore / 1000, 5) * 1000) / 1000
  }

  // 5. FV5 Phòng thủ Cấp 1 (Core Only)
  let defensiveFv5PerShare = null
  const defFvM = plain.match(/Cấp độ 1[^~≈]{0,220}FV\s*_?\s*5[^~≈]{0,60}[~≈]\s*([\d\.,]+)\s*(?:đ\/cp|đồng\/cp)/i)
  if (defFvM) defensiveFv5PerShare = normalizePriceK(parseVnNumber(defFvM[1]))
  if (!defensiveFv5PerShare && basePrice && defensiveBaseScore != null && defensiveBaseScore > 0) {
    defensiveFv5PerShare = Math.round(basePrice * Math.pow(1 + defensiveBaseScore / 1000, 5) * 1000) / 1000
  }

  // 6. Giá sàn Bear Case ngắn hạn (Cấp độ 0)
  let bearFloorPrice = null
  const bfM =
    plain.match(/(?:Giá sàn Kịch bản Xấu|Giá trị Sàn|Sàn ngắn hạn)[^0-9]{0,50}(?:[~≈]\s*)?([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|VNĐ\/cp|đ\b)/i) ||
    plain.match(/Bear Case[^0-9]{0,90}Giá sàn[^0-9]{0,30}([\d\.,]+)\s*(?:đ\/cp|đồng\/cp|đ\b)/i)
  if (bfM) bearFloorPrice = normalizePriceK(parseVnNumber(bfM[1]))

  // 7. Hạng Chất lượng & Quản trị (A/B/C/F) + Điểm Q&G (0..10)
  let qgGrade = 'B'
  let qgScore = null
  const qgM =
    plain.match(/Hạng\s*(?:Chất lượng\s*)?([ABCF])\s*\(?\s*[-–]?\s*([\d,\.]+)\s*\/\s*10/i) ||
    plain.match(/XẾP HẠNG:\s*HẠNG\s*([ABCF])/i)
  if (qgM) {
    qgGrade = qgM[1].toUpperCase()
    if (qgM[2]) qgScore = parseVnNumber(qgM[2])
  }
  if (qgScore == null) {
    const qgsM = plain.match(/TỔNG ĐIỂM Q&G[^0-9]{0,30}([\d,\.]+)\s*\/\s*10/i)
    if (qgsM) qgScore = parseVnNumber(qgsM[1])
  }

  // 8. Cổ tức tiền mặt BQ & Owner EPS (để hiển thị bổ trợ)
  let dividendPerShare = 0
  const divM =
    plain.match(/cổ tức[^0-9]{0,50}([\d\.,]+)\s*(?:đ\/cp|đồng\/cp)\/năm/i) ||
    plain.match(/Cổ tức tiền mặt dự kiến[^\|]*\|\s*([\d\.,]+)/i)
  if (divM) {
    const d = parseVnNumber(divM[1])
    if (d != null) dividendPerShare = d > 50 ? Math.round((d / 1000) * 1000) / 1000 : d
  }

  let ownerEps = 0
  const epsM =
    plain.match(/EPS Thực thuộc Cổ đông[^\|]*\|\s*([\d\.,]+)/i) ||
    plain.match(/Core Owner'?s Earnings[^~≈]{0,40}[~≈]\s*[\d\.,]+\s*tỷ[^0-9]{0,15}([\d\.,]+)\s*đ\/cp/i)
  if (epsM) {
    const e = parseVnNumber(epsM[1])
    if (e != null) ownerEps = e > 200 ? Math.round((e / 1000) * 1000) / 1000 : e
  }

  const complete = Boolean(basePrice && fv5PerShare && baseScore != null)
  const isV25 = /v2\.5|phiên bản 2\.5|cash drag/i.test(text)
  const params = {
    modelVersion: isV25 ? 'v2.5' : 'v2',
    basePrice: basePrice ?? 0,
    dividendPerShare,
    ownerEps,
    kRoic: 1.0,
    sotpPerShare: fv5PerShare ?? (basePrice ?? 0),
    sotpWeight: 0.15,
    gScore: 1.0,
    fv5PerShare: fv5PerShare ?? 0,
    defensiveFv5PerShare: defensiveFv5PerShare ?? 0,
    bearFloorPrice: bearFloorPrice ?? undefined,
    qgGrade,
    qgScore: qgScore ?? undefined,
    baseScore: baseScore ?? 0,
    defensiveBaseScore: defensiveBaseScore ?? 0,
    reportPeriod: detectReportPeriod(markdown, 'Q4/2026'),
  }

  return {
    source: complete ? 'v2-regex' : 'v2-partial-regex',
    params,
    complete,
  }
}

/**
 * Full report parse & verification (hỗ trợ cả V2 5-Year Exit Value và V1 3 động cơ)
 */
export function parseGeminiReport(markdown, options = {}) {
  const { tickerHint = '', priceHint = null } = options
  const jsonBlock = extractJsonBlock(markdown)
  const ticker = (jsonBlock?.ticker ? String(jsonBlock.ticker).toUpperCase().trim() : '') || detectTicker(markdown, tickerHint)
  const jsonModelVer = String(jsonBlock?.modelVersion || '').toLowerCase()
  const detectedV3 = jsonModelVer === 'v3' || jsonModelVer === 'v3.0' || (!jsonModelVer && isV3ReportText(markdown))
  const detectedV2 =
    !detectedV3 &&
    jsonModelVer !== 'v1' &&
    (Boolean(
      jsonBlock &&
        (['v2', 'v2.5'].includes(jsonModelVer) || Number(jsonBlock.fv5PerShare) > 0)
    ) ||
      (!jsonModelVer && isV2ReportText(markdown)))
  const detectedV25 =
    !detectedV3 &&
    (jsonModelVer === 'v2.5' || /v2\.5|phiên bản 2\.5|cash drag/i.test(String(markdown || '')))

  let params = null
  let paramSource = 'none'
  let complete = false

  if (jsonBlock) {
    const bp = normalizePriceK(Number(jsonBlock.basePrice ?? priceHint))
    const dpsRaw = Number(jsonBlock.dividendPerShare ?? 0)
    const epsRaw = Number(jsonBlock.ownerEps ?? 0)
    const dps = dpsRaw > 50 ? Math.round((dpsRaw / 1000) * 1000) / 1000 : dpsRaw
    const eps = epsRaw > 200 ? Math.round((epsRaw / 1000) * 1000) / 1000 : epsRaw
    const reportPeriod = String(jsonBlock.reportPeriod || detectReportPeriod(markdown, options.defaultReportPeriod || 'Q4/2026'))

    if (detectedV3 && Number(jsonBlock.fv5PerShare) > 0) {
      const fv5 = normalizePriceK(Number(jsonBlock.fv5PerShare))
      const defFv5 = jsonBlock.defensiveFv5PerShare ? normalizePriceK(Number(jsonBlock.defensiveFv5PerShare)) : 0
      const bearFloor = jsonBlock.bearFloorPrice ? normalizePriceK(Number(jsonBlock.bearFloorPrice)) : undefined
      const gScore = jsonBlock.gScore != null ? Number(jsonBlock.gScore) : 0.85
      const rawBaseScore = jsonBlock.rawBaseScore != null ? Number(jsonBlock.rawBaseScore) : undefined
      const baseScore = Number(jsonBlock.baseScore ?? 0)
      const defensiveBaseScore = Number(jsonBlock.defensiveBaseScore ?? 0)

      params = {
        modelVersion: 'v3',
        basePrice: bp || 0,
        dividendPerShare: dps,
        ownerEps: eps,
        kRoic: 1.0,
        sotpPerShare: fv5 || 0,
        sotpWeight: 0.15,
        gScore,
        fv5PerShare: fv5 || 0,
        defensiveFv5PerShare:
          defFv5 ||
          (bp && defensiveBaseScore > 0 && gScore > 0
            ? Math.round(bp * Math.pow(1 + defensiveBaseScore / (1000 * gScore), 5) * 1000) / 1000
            : 0),
        bearFloorPrice: bearFloor,
        rawBaseScore,
        baseScore,
        defensiveBaseScore,
        reportPeriod,
      }
      paramSource = 'v3-json-block'
      complete = Boolean(bp > 0 && fv5 > 0)
    } else if (detectedV2 && Number(jsonBlock.fv5PerShare) > 0) {
      const fv5 = normalizePriceK(Number(jsonBlock.fv5PerShare))
      const defFv5 = jsonBlock.defensiveFv5PerShare ? normalizePriceK(Number(jsonBlock.defensiveFv5PerShare)) : 0
      const bearFloor = jsonBlock.bearFloorPrice ? normalizePriceK(Number(jsonBlock.bearFloorPrice)) : undefined
      const qgGrade = String(jsonBlock.qgGrade || 'B').toUpperCase()
      const qgScore = jsonBlock.qgScore != null ? Number(jsonBlock.qgScore) : undefined
      const baseScore = Number(jsonBlock.baseScore ?? 0)
      const defensiveBaseScore = Number(jsonBlock.defensiveBaseScore ?? 0)

      params = {
        modelVersion: detectedV25 ? 'v2.5' : 'v2',
        basePrice: bp || 0,
        dividendPerShare: dps,
        ownerEps: eps,
        kRoic: 1.0,
        sotpPerShare: fv5 || 0,
        sotpWeight: 0.15,
        gScore: 1.0,
        fv5PerShare: fv5 || 0,
        defensiveFv5PerShare:
          defFv5 || (bp && defensiveBaseScore > 0 ? Math.round(bp * Math.pow(1 + defensiveBaseScore / 1000, 5) * 1000) / 1000 : 0),
        bearFloorPrice: bearFloor,
        qgGrade,
        qgScore,
        baseScore,
        defensiveBaseScore,
        reportPeriod,
      }
      paramSource = 'v2-json-block'
      complete = Boolean(bp > 0 && fv5 > 0)
    } else {
      const kRoic = Number(jsonBlock.kRoic ?? 0.85)
      const sotp = normalizePriceK(Number(jsonBlock.sotpPerShare ?? bp))
      const sotpWeight = Number(jsonBlock.sotpWeight ?? 0.15)
      const gScore = Number(jsonBlock.gScore ?? 1.0)
      const baseScore = Number(jsonBlock.baseScore ?? 0)
      const defensiveBaseScore = Number(jsonBlock.defensiveBaseScore ?? 0)

      params = {
        modelVersion: 'v1',
        basePrice: bp || 0,
        dividendPerShare: dps,
        ownerEps: eps,
        kRoic,
        sotpPerShare: sotp || 0,
        sotpWeight,
        gScore,
        baseScore,
        defensiveBaseScore,
        reportPeriod,
      }
      paramSource = 'json-block'
      complete = bp > 0 && eps > 0 && sotp > 0 && gScore > 0
    }
  } else if (detectedV3) {
    const rx = extractV3RegexParams(markdown, priceHint)
    params = rx.params
    paramSource = rx.source
    complete = rx.complete
  } else if (detectedV2) {
    const rx = extractV2RegexParams(markdown, priceHint)
    params = rx.params
    paramSource = rx.source
    complete = rx.complete
  } else {
    const rx = extractRegexParams(markdown, priceHint)
    params = rx.params
    paramSource = rx.source
    complete = rx.complete
  }

  const calc = params && params.basePrice > 0 ? computeThreeEngineScore(params, params.basePrice) : null
  if (params && calc && !params.baseScore) params.baseScore = calc.score
  if (params && calc && !params.defensiveBaseScore) params.defensiveBaseScore = calc.defensiveScore
  const scoreDiff = calc && params?.baseScore ? Math.abs(calc.score - params.baseScore) : null
  const verified = Boolean(complete && calc && (scoreDiff == null || scoreDiff <= 0.6))

  const cleanMarkdown = stripScoringParamsBlock(markdown)
  const tableCount = (cleanMarkdown.match(/\n\|[-:\s|]+\|\n/g) || []).length

  return {
    ticker,
    modelVersion: detectedV3 ? 'v3' : detectedV2 ? (detectedV25 ? 'v2.5' : 'v2') : 'v1',
    cleanMarkdown,
    summary: extractSummary(cleanMarkdown),
    tableCount,
    charCount: cleanMarkdown.length,
    params,
    paramSource,
    complete,
    calc,
    scoreDiff: scoreDiff != null ? Math.round(scoreDiff * 100) / 100 : null,
    verified,
  }
}

const PARAM_LABELS = {
  dividendPerShare: 'Cổ tức tiền/cp (k)',
  ownerEps: 'Owner EPS (k)',
  kRoic: 'K_ROIC',
  sotpPerShare: 'SOTP chuẩn hóa (k)',
  sotpWeight: 'Trọng số SOTP',
  gScore: 'G-Score',
}

/**
 * So sánh 2 bộ tham số 3 động cơ -> danh sách biến số thay đổi
 */
export function diffScoringParams(oldParams, newParams) {
  const fields = ['dividendPerShare', 'ownerEps', 'kRoic', 'sotpPerShare', 'sotpWeight', 'gScore']
  const diffs = []
  for (const field of fields) {
    const oldVal = Number(oldParams?.[field] ?? 0)
    const newVal = Number(newParams?.[field] ?? oldVal)
    if (Math.abs(newVal - oldVal) >= 0.0005) {
      diffs.push({
        field,
        label: PARAM_LABELS[field] || field,
        oldValue: Math.round(oldVal * 1000) / 1000,
        newValue: Math.round(newVal * 1000) / 1000,
      })
    }
  }
  return diffs
}

/**
 * Phân tích câu trả lời cập nhật sự kiện (Anchor & Adjust) từ Gemini
 */
export function parseEventUpdateResponse(markdown, currentParams, priceAtEvent) {
  const cleanedRaw = String(markdown || '').replace(/\n*```(?:python|py)\s*\n[\s\S]*?```\s*/gi, '\n')
  const jsonMatch =
    cleanedRaw.match(/```(?:scoring-update|scoring_update|scoring-params|scoring_params|json)\s*\n([\s\S]*?)```/i)
  let jsonObj = null
  if (jsonMatch) {
    try {
      jsonObj = JSON.parse(jsonMatch[1].trim().replace(/,\s*}/g, '}'))
    } catch {}
  }

  const refPrice = Number(priceAtEvent || currentParams?.basePrice || 0)
  const merged = {
    ...currentParams,
    basePrice: refPrice || Number(currentParams?.basePrice || 0),
  }

  if (jsonObj && typeof jsonObj === 'object') {
    const numOrKeep = (val, fallback, divIfLarge = 0) => {
      if (val == null || val === '' || isNaN(Number(val))) return fallback
      const n = Number(val)
      return divIfLarge > 0 && n > divIfLarge ? Math.round((n / 1000) * 1000) / 1000 : n
    }
    merged.dividendPerShare = numOrKeep(jsonObj.dividendPerShare, merged.dividendPerShare, 50)
    merged.ownerEps = numOrKeep(jsonObj.ownerEps, merged.ownerEps, 200)
    merged.kRoic = numOrKeep(jsonObj.kRoic, merged.kRoic, 0)
    merged.sotpPerShare = numOrKeep(jsonObj.sotpPerShare, merged.sotpPerShare, 500)
    merged.sotpWeight = numOrKeep(jsonObj.sotpWeight, merged.sotpWeight ?? 0.15, 0)
    merged.gScore = numOrKeep(jsonObj.gScore, merged.gScore, 0)
    if (jsonObj.reportPeriod) merged.reportPeriod = String(jsonObj.reportPeriod)
  }

  const oldCalc = computeThreeEngineScore(currentParams, refPrice)
  const newCalc = computeThreeEngineScore(merged, refPrice)
  const oldScore = oldCalc?.score ?? Number(currentParams?.baseScore || 0)
  const newScore = newCalc?.score ?? oldScore
  const fundamentalDelta = Math.round((newScore - oldScore) * 10) / 10

  merged.baseScore = newScore
  merged.defensiveBaseScore = newCalc?.defensiveScore ?? merged.defensiveBaseScore ?? 0

  const paramDiffs = diffScoringParams(currentParams, merged)
  const cleanAnalysis = stripScoringParamsBlock(cleanedRaw)
    .replace(/\n*```json\s*\n[\s\S]*?```\s*/gi, '\n')
    .trim()

  return {
    hasJsonBlock: Boolean(jsonObj),
    title: jsonObj?.title ? String(jsonObj.title).trim() : '',
    eventType: jsonObj?.eventType ? String(jsonObj.eventType).trim() : '',
    summary: jsonObj?.summary ? String(jsonObj.summary).trim() : extractSummary(cleanAnalysis),
    priceAtEvent: refPrice,
    oldScoreAtSamePrice: oldScore,
    newScoreAtSamePrice: newScore,
    oldDefensiveScore: oldCalc?.defensiveScore ?? currentParams?.defensiveBaseScore ?? 0,
    newDefensiveScore: newCalc?.defensiveScore ?? merged.defensiveBaseScore ?? 0,
    fundamentalDelta,
    paramDiffs,
    newParams: merged,
    analysisMarkdown: cleanAnalysis,
  }
}

/**
 * Tạo khối Markdown "Nhật ký cập nhật sự kiện & Quá trình thay đổi điểm" đặt ngay đầu file .md & .docx gốc
 */
export function buildLivingDocumentEventHeader(historyRecord) {
  if (!historyRecord || !Array.isArray(historyRecord.events) || historyRecord.events.length === 0) {
    return ''
  }

  // Sắp xếp tăng dần cho bảng tổng hợp hành trình, và giảm dần (mới nhất trên cùng) cho phần chi tiết
  const ascEvents = [...historyRecord.events].sort(
    (a, b) => a.dateIso.localeCompare(b.dateIso) || (a.createdAt || '').localeCompare(b.createdAt || '')
  )
  const descEvents = [...ascEvents].reverse()
  const latest = descEvents[0]
  const totalDelta = Math.round(ascEvents.reduce((s, e) => s + Number(e.fundamentalDelta || 0), 0) * 10) / 10
  const fmtDelta = (d) => `${d > 0 ? '+' : ''}${Number(d).toFixed(1)}`

  const lines = [
    '<!-- EVENT_LOG_START -->',
    `## ⚡ NHẬT KÝ CẬP NHẬT SỰ KIỆN & QUÁ TRÌNH THAY ĐỔI ĐIỂM (${historyRecord.ticker})`,
    '',
    `> **Cập nhật gần nhất (${latest.date}):** ${latest.title} · Điểm sau cập nhật tại giá ${latest.priceAtEvent}k: **${latest.newScoreAtSamePrice.toFixed(1)} điểm** *(tác động tin mới: **${fmtDelta(latest.fundamentalDelta)} điểm**; tổng biến động nội tại qua ${ascEvents.length} sự kiện: **${fmtDelta(totalDelta)} điểm** so với giả định gốc ${historyRecord.initialScore.toFixed(1)} điểm ngày ${historyRecord.initialDate})*.`,
    '',
    '### Bảng Quá Trình Thay Đổi Điểm Theo Thời Gian',
    '',
    '| Mốc thời gian | Sự kiện / Cập nhật | Phân loại | Giá (k₫) | Điểm cũ → Mới (cùng giá) | Δ Điểm nội tại | Biến số điều chỉnh |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    `| ${historyRecord.initialDate} | Báo cáo định giá gốc 5 trụ cột | Gốc | ${historyRecord.initialPrice} | **${historyRecord.initialScore.toFixed(1)}đ** | — | Khởi tạo 6 biến gốc |`,
  ]

  for (const ev of ascEvents) {
    const diffsText =
      ev.paramDiffs && ev.paramDiffs.length > 0
        ? ev.paramDiffs.map((d) => `${d.label}: ${d.oldValue} → ${d.newValue}`).join('; ')
        : 'Giữ nguyên tham số'
    const safeTitle = String(ev.title || '').replace(/\|/g, '/')
    lines.push(
      `| ${ev.date} | ${safeTitle} | ${ev.eventType} | ${ev.priceAtEvent} | ${ev.oldScoreAtSamePrice.toFixed(1)} → **${ev.newScoreAtSamePrice.toFixed(1)}đ** | **${fmtDelta(ev.fundamentalDelta)}đ** | ${diffsText} |`
    )
  }

  lines.push('', '### Chi Tiết Các Bản Cập Nhật (Mới nhất ở trên cùng)', '')

  descEvents.forEach((ev, idx) => {
    lines.push(`#### ${idx + 1}. [${ev.date}] ${ev.title} (${ev.eventType}) — Δ ${fmtDelta(ev.fundamentalDelta)} điểm`)
    if (ev.sourceRef) {
      lines.push(`- **Nguồn tin:** ${ev.sourceRef}`)
    }
    if (ev.paramDiffs && ev.paramDiffs.length > 0) {
      lines.push(
        `- **Thay đổi tham số:** ${ev.paramDiffs.map((d) => `**${d.label}** (${d.oldValue} → ${d.newValue})`).join(' · ')}`
      )
    }
    lines.push(
      `- **Tác động điểm tại cùng thị giá ${ev.priceAtEvent}k:** ${ev.oldScoreAtSamePrice.toFixed(1)}đ → **${ev.newScoreAtSamePrice.toFixed(1)}đ** (**${fmtDelta(ev.fundamentalDelta)} điểm**)`
    )
    lines.push('')
    if (ev.analysisMarkdown) {
      lines.push(ev.analysisMarkdown.trim())
    } else if (ev.summary) {
      lines.push(ev.summary.trim())
    }
    lines.push('')
  })

  lines.push('---', '', '## 📄 BÁO CÁO PHÂN TÍCH CHUYÊN SÂU GỐC (5 TRỤ CỘT)', '<!-- EVENT_LOG_END -->', '')
  return lines.join('\n')
}

