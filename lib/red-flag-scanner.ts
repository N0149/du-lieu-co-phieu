import type { RawFinancialStatementData } from './financial-statements-db'
import type { StockEvaluationData } from './stock-evaluation-service'
import type { DividendHistoryPayload } from './dividend-history-service'
import { formatAuditorShortName } from './stock-evaluation-service'

export type RedFlagStatus = 'pass' | 'warn' | 'fail' | 'neutral'
export type RedFlagCompanyType = 'non_financial' | 'bank' | 'securities' | 'insurance'

export interface RedFlagCheckItem {
  id: string
  shortLabel: string
  title: string
  status: RedFlagStatus
  metricDisplay: string
  summary: string
  detail: string
}

export interface RedFlagScanResult {
  ticker: string
  companyName: string
  sector: string
  companyType: RedFlagCompanyType
  periodLabel: string | null
  passCount: number
  warnCount: number
  failCount: number
  neutralCount: number
  totalChecks: number
  overallLevel: 'safe' | 'caution' | 'danger'
  overallLabel: string
  checks: RedFlagCheckItem[]
}

export interface RedFlagScanInput {
  ticker: string
  companyName: string
  sector: string
  icbL1?: string | null
  fsQuarter: RawFinancialStatementData | null
  fsAnnual: RawFinancialStatementData | null
  evaluationData: StockEvaluationData | null
  dividendHistory: DividendHistoryPayload | null
  roe?: number | null
}

// ── Helpers đọc dòng BCTC (đồng bộ chuẩn với screener-data-service.ts) ──

function findFsRow(
  rows: Array<[string, number, number, ...Array<number | null>]> | undefined | null,
  keywords: string[]
): Array<string | number | null> | null {
  if (!Array.isArray(rows) || rows.length === 0) return null
  for (const kw of keywords) {
    for (const r of rows) {
      if (Array.isArray(r) && r.length > 3 && typeof r[0] === 'string') {
        const name = r[0].toLowerCase().trim()
        if (name === kw) return r
      }
    }
  }
  for (const kw of keywords) {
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

function getLatestVal(r: Array<string | number | null> | null): number | null {
  if (!r) return null
  for (let i = r.length - 1; i >= 3; i--) {
    const v = r[i]
    if (typeof v === 'number' && Number.isFinite(v)) return v
  }
  return null
}

function getValAtOffsetFromEnd(
  r: Array<string | number | null> | null,
  offset: number
): number | null {
  if (!r) return null
  let found = 0
  for (let i = r.length - 1; i >= 3; i--) {
    const v = r[i]
    if (typeof v === 'number' && Number.isFinite(v)) {
      if (found === offset) return v
      found++
    }
  }
  return null
}

function getTtmSum(r: Array<string | number | null> | null): { sum: number; count: number } | null {
  if (!r) return null
  const nums: number[] = []
  for (let i = r.length - 1; i >= 3; i--) {
    const v = r[i]
    if (typeof v === 'number' && Number.isFinite(v)) {
      nums.push(v)
      if (nums.length === 4) break
    }
  }
  if (nums.length === 0) return null
  return { sum: nums.reduce((a, b) => a + b, 0), count: nums.length }
}

function getLastNYearsSum(r: Array<string | number | null> | null, years = 3): number | null {
  if (!r) return null
  const nums: number[] = []
  for (let i = r.length - 1; i >= 3; i--) {
    const v = r[i]
    if (typeof v === 'number' && Number.isFinite(v)) {
      nums.push(v)
      if (nums.length === years) break
    }
  }
  if (nums.length === 0) return null
  return nums.reduce((a, b) => a + b, 0)
}

function toTy(val: number | null): number | null {
  if (val == null || !Number.isFinite(val)) return null
  return val / 1e9
}

function fmtTy(ty: number): string {
  const abs = Math.abs(ty)
  const sign = ty < 0 ? '-' : ''
  if (abs >= 1000) {
    return `${sign}${Math.round(abs).toLocaleString('vi-VN')} tỷ`
  }
  if (abs >= 10) {
    return `${sign}${abs.toLocaleString('vi-VN', { maximumFractionDigits: 0 })} tỷ`
  }
  return `${sign}${abs.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`
}

function fmtPct(val: number, dec = 1): string {
  return `${val.toLocaleString('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`
}

function fmtX(val: number, dec = 2): string {
  return `${val.toLocaleString('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec })}x`
}

function detectCompanyType(
  sector: string,
  icbL1: string | null | undefined,
  fsQ: RawFinancialStatementData | null,
  fsA: RawFinancialStatementData | null
): RedFlagCompanyType {
  const s = `${sector || ''} ${icbL1 || ''}`.toLowerCase()
  const kqkd = fsQ?.kqkd || fsA?.kqkd || []
  const cdkt = fsQ?.cdkt || fsA?.cdkt || []

  if (
    s.includes('ngân hàng') ||
    (findFsRow(kqkd, ['thu nhập lãi thuần']) && findFsRow(cdkt, ['tiền gửi của khách hàng']))
  ) {
    return 'bank'
  }
  if (
    s.includes('chứng khoán') ||
    s.includes('môi giới') ||
    Boolean(
      findFsRow(cdkt, ['tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)', 'ghi nhận thông qua lãi']) &&
        findFsRow(kqkd, ['doanh thu nghiệp vụ môi giới chứng khoán', 'doanh thu môi giới chứng khoán'])
    )
  ) {
    return 'securities'
  }
  if (
    s.includes('bảo hiểm') ||
    Boolean(
      findFsRow(kqkd, ['doanh thu phí bảo hiểm thuần', 'doanh thu thuần từ hoạt động kinh doanh bảo hiểm']) ||
        findFsRow(cdkt, ['dự phòng nghiệp vụ bảo hiểm', 'dự phòng nghiệp vụ'])
    )
  ) {
    return 'insurance'
  }
  return 'non_financial'
}

// ── Kiểm tra chung: Phát hành hút vốn 3 năm ──

function buildDilutionCheck(
  fsA: RawFinancialStatementData | null,
  equityTy: number | null
): RedFlagCheckItem {
  const lcttA = fsA?.lctt
  const rIssue = findFsRow(lcttA, [
    'tiền thu từ phát hành cổ phiếu, nhận vốn góp của chủ sở hữu',
    'tiền thu từ phát hành cổ phiếu',
  ])
  const issue3yRaw = getLastNYearsSum(rIssue, 3)
  const issue3yTy = issue3yRaw != null ? Math.max(0, issue3yRaw / 1e9) : null

  if (issue3yTy == null || equityTy == null || equityTy <= 0) {
    return {
      id: 'dilution',
      shortLabel: 'Pha loãng',
      title: 'Rủi ro pha loãng vốn (3 năm)',
      status: 'neutral',
      metricDisplay: 'Chưa đủ dữ liệu',
      summary: 'Chưa có đủ dữ liệu LCTT 3 năm để đo dòng tiền phát hành cổ phiếu.',
      detail: 'Cần dữ liệu lưu chuyển tiền tệ tài chính 3 năm gần nhất.',
    }
  }

  const ratioPct = (issue3yTy / equityTy) * 100
  if (ratioPct < 5) {
    return {
      id: 'dilution',
      shortLabel: 'Pha loãng',
      title: 'Rủi ro pha loãng vốn (3 năm)',
      status: 'pass',
      metricDisplay: issue3yTy < 1 ? '0 tỷ' : `${fmtPct(ratioPct, 1)} VCSH`,
      summary:
        issue3yTy < 1
          ? 'Không phát hành thêm thu tiền trong 3 năm gần nhất, bảo vệ tốt quyền lợi cổ đông.'
          : `Phát hành thu tiền rất nhỏ (${fmtTy(issue3yTy)} trong 3 năm), hầu như không pha loãng.`,
      detail: `Tổng tiền thu phát hành CP 3 năm: ${fmtTy(issue3yTy)} / VCSH hiện tại ${fmtTy(equityTy)}.`,
    }
  }
  if (ratioPct <= 25) {
    return {
      id: 'dilution',
      shortLabel: 'Pha loãng',
      title: 'Rủi ro pha loãng vốn (3 năm)',
      status: 'warn',
      metricDisplay: `${fmtPct(ratioPct, 1)} VCSH`,
      summary: `Có đợt phát hành tăng vốn (${fmtTy(issue3yTy)} trong 3 năm), cần kiểm tra hiệu quả sử dụng vốn mới.`,
      detail: `Tổng tiền thu phát hành CP 3 năm đạt ${fmtTy(issue3yTy)}, tương đương ${fmtPct(ratioPct, 1)} VCSH hiện tại.`,
    }
  }
  return {
    id: 'dilution',
    shortLabel: 'Pha loãng',
    title: 'Rủi ro pha loãng vốn (3 năm)',
    status: 'fail',
    metricDisplay: `${fmtPct(ratioPct, 1)} VCSH`,
    summary: `Hút vốn cổ đông mạnh (${fmtTy(issue3yTy)} trong 3 năm), rủi ro pha loãng EPS cao.`,
    detail: `Tiền thu từ phát hành CP 3 năm bằng ${fmtPct(ratioPct, 1)} VCSH hiện tại — cần soi kỹ mục đích tăng vốn và lịch sử sử dụng vốn.`,
  }
}

// ── Kiểm tra chung: Kiểm toán & Cổ tức tiền mặt ──

function buildGovernanceDividendCheck(
  evaluationData: StockEvaluationData | null,
  dividendHistory: DividendHistoryPayload | null
): RedFlagCheckItem {
  const auditorRaw = evaluationData?.metrics?.auditor || null
  const auditorShort = formatAuditorShortName(auditorRaw)
  const isBig4 = Boolean(evaluationData?.metrics?.isBig4)

  // Cửa sổ trượt 36 tháng (tránh rơi mất năm cổ tức gần nhất ngay ngày đầu năm mới 01/01)
  const cutoff3yMs = Date.now() - 3 * 365 * 86400 * 1000
  const recentYears = new Set<number>()
  let totalCash3Y = 0
  if (dividendHistory?.events?.length) {
    for (const ev of dividendHistory.events) {
      if (ev.cashVnd != null && ev.cashVnd > 0 && ev.date) {
        const rawDate = String(ev.date).trim()
        let evMs = NaN
        let yr = NaN
        const isoMatch = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
        const vnMatch = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
        if (isoMatch) {
          yr = parseInt(isoMatch[1], 10)
          evMs = Date.UTC(yr, parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10))
        } else if (vnMatch) {
          yr = parseInt(vnMatch[3], 10)
          evMs = Date.UTC(yr, parseInt(vnMatch[2], 10) - 1, parseInt(vnMatch[1], 10))
        } else {
          yr = parseInt(rawDate.slice(0, 4), 10)
          if (Number.isFinite(yr)) evMs = Date.UTC(yr, 11, 31)
        }
        if (Number.isFinite(yr) && Number.isFinite(evMs) && evMs >= cutoff3yMs) {
          recentYears.add(yr)
          totalCash3Y += ev.cashVnd
        }
      }
    }
  }
  const cashYearsCount = recentYears.size
  const auditorLabel = auditorShort !== '—' ? auditorShort : 'Chưa rõ'
  const divLabel =
    cashYearsCount > 0 ? `${cashYearsCount} năm có tiền mặt` : 'Không chia tiền mặt'

  if (isBig4 && cashYearsCount >= 2) {
    return {
      id: 'governance',
      shortLabel: 'Kiểm toán',
      title: 'Kiểm toán & Cổ tức tiền mặt',
      status: 'pass',
      metricDisplay: `${auditorLabel} (Big4) · ${cashYearsCount}N TM`,
      summary: `Kiểm toán nhóm Big4 (${auditorLabel}) và trả cổ tức tiền mặt đều (${totalCash3Y.toLocaleString('vi-VN')}đ trong 3 năm).`,
      detail: `Độ tin cậy số liệu BCTC cao và doanh nghiệp có dòng tiền thực chia lại cho cổ đông.`,
    }
  }

  if (isBig4 || cashYearsCount >= 2) {
    return {
      id: 'governance',
      shortLabel: 'Kiểm toán',
      title: 'Kiểm toán & Cổ tức tiền mặt',
      status: 'pass',
      metricDisplay: isBig4 ? `${auditorLabel} (Big4)` : `${auditorLabel} · ${cashYearsCount}N TM`,
      summary: isBig4
        ? `Kiểm toán Big4 (${auditorLabel}) tăng độ tin cậy BCTC; cổ tức tiền mặt 3 năm gần đây: ${divLabel}.`
        : `Trả cổ tức tiền mặt đều (${totalCash3Y.toLocaleString('vi-VN')}đ / 3 năm), đơn vị kiểm toán: ${auditorLabel}.`,
      detail: isBig4
        ? `Big4 giúp giảm rủi ro sai lệch trọng yếu trên BCTC.`
        : `Duy trì cổ tức tiền mặt thường xuyên là tín hiệu dòng tiền thật.`,
    }
  }

  if (auditorShort === '—' && cashYearsCount === 0) {
    return {
      id: 'governance',
      shortLabel: 'Kiểm toán',
      title: 'Kiểm toán & Cổ tức tiền mặt',
      status: 'warn',
      metricDisplay: 'Chưa rõ KT · 0 TM',
      summary: 'Chưa ghi nhận kiểm toán Big4 và không chia cổ tức tiền mặt trong 3 năm gần nhất.',
      detail: 'Nhà đầu tư nên tự đọc kỹ ý kiến kiểm toán trong BCTC kiểm toán năm gần nhất.',
    }
  }

  return {
    id: 'governance',
    shortLabel: 'Kiểm toán',
    title: 'Kiểm toán & Cổ tức tiền mặt',
    status: cashYearsCount === 0 ? 'warn' : 'pass',
    metricDisplay: `${auditorLabel} · ${cashYearsCount}N TM`,
    summary:
      cashYearsCount === 0
        ? `Kiểm toán ngoài Big4 (${auditorLabel}) và 3 năm gần đây không chia cổ tức tiền mặt.`
        : `Kiểm toán ${auditorLabel}, có chia cổ tức tiền mặt (${totalCash3Y.toLocaleString('vi-VN')}đ trong 3 năm).`,
    detail:
      cashYearsCount === 0
        ? 'Khi doanh nghiệp không dùng Big4 và giữ lại toàn bộ tiền, cần kiểm tra kỹ thuyết minh BCTC.'
        : 'Nên theo dõi tính nhất quán của đơn vị kiểm toán và chính sách cổ tức tại ĐHĐCĐ.',
  }
}

// ── 1. DOANH NGHIỆP PHI TÀI CHÍNH ──

function scanNonFinancial(input: RedFlagScanInput, isInsurance = false): RedFlagCheckItem[] {
  const { fsQuarter: fsQ, fsAnnual: fsA, evaluationData, dividendHistory } = input
  const cdktQ = fsQ?.cdkt
  const kqkdQ = fsQ?.kqkd
  const lcttQ = fsQ?.lctt
  const cdktA = fsA?.cdkt
  const kqkdA = fsA?.kqkd
  const lcttA = fsA?.lctt

  // Lấy các chỉ tiêu lõi
  const ocfKeywords = [
    'lưu chuyển tiền tệ ròng từ các hoạt động sản xuất kinh doanh',
    'lưu chuyển tiền thuần từ các hoạt động sản xuất kinh doanh',
    'lưu chuyển tiền thuần từ hoạt động kinh doanh',
  ]
  const rOcfQ = findFsRow(lcttQ, ocfKeywords)
  const rOcfA = findFsRow(lcttA, ocfKeywords)
  const ocfTtmInfo = getTtmSum(rOcfQ)
  const ocfTy =
    ocfTtmInfo && ocfTtmInfo.count >= 4
      ? ocfTtmInfo.sum / 1e9
      : toTy(getLatestVal(rOcfA)) ?? (ocfTtmInfo ? ocfTtmInfo.sum / 1e9 : null)

  const npKeywords = [
    'lợi nhuận sau thuế thu nhập doanh nghiệp',
    'lợi nhuận sau thuế',
    'sau thuế',
  ]
  const rNpQ = findFsRow(kqkdQ, npKeywords)
  const rNpA = findFsRow(kqkdA, npKeywords)
  const npTtmInfo = getTtmSum(rNpQ)
  const npTy =
    npTtmInfo && npTtmInfo.count >= 4
      ? npTtmInfo.sum / 1e9
      : toTy(getLatestVal(rNpA)) ?? (npTtmInfo ? npTtmInfo.sum / 1e9 : null)

  const ocf3yRaw = getLastNYearsSum(rOcfA, 3)
  const np3yRaw = getLastNYearsSum(rNpA, 3)
  const ratio3y =
    ocf3yRaw != null && np3yRaw != null && np3yRaw > 0 ? ocf3yRaw / np3yRaw : null
  const ratio3yNote =
    ratio3y != null ? ` (Lũy kế 3 năm gần nhất: OCF/LNST = ${fmtX(ratio3y)})` : ''

  // Check 1: Chất lượng dòng tiền (OCF / LNST)
  let cashflowCheck: RedFlagCheckItem
  if (ocfTy == null || npTy == null) {
    cashflowCheck = {
      id: 'cashflow',
      shortLabel: 'Dòng tiền',
      title: 'Chất lượng dòng tiền (OCF/LNST)',
      status: 'neutral',
      metricDisplay: 'Chưa đủ dữ liệu',
      summary: 'Chưa đủ dữ liệu dòng tiền hoạt động kinh doanh 4 quý gần nhất.',
      detail: 'Cần đủ 4 quý LCTT kinh doanh và LNST để đánh giá.',
    }
  } else if (npTy <= 0 && ocfTy < 0) {
    cashflowCheck = {
      id: 'cashflow',
      shortLabel: 'Dòng tiền',
      title: 'Chất lượng dòng tiền (OCF/LNST)',
      status: 'fail',
      metricDisplay: `OCF ${fmtTy(ocfTy)}`,
      summary: `Kinh doanh thua lỗ (LNST ${fmtTy(npTy)}) đồng thời dòng tiền hoạt động âm (${fmtTy(ocfTy)}).`,
      detail: `Doanh nghiệp đang vừa báo lỗ vừa bị thâm hụt tiền mặt từ hoạt động cốt lõi.${ratio3yNote}`,
    }
  } else if (npTy <= 0 && ocfTy >= 0) {
    cashflowCheck = {
      id: 'cashflow',
      shortLabel: 'Dòng tiền',
      title: 'Chất lượng dòng tiền (OCF/LNST)',
      status: 'warn',
      metricDisplay: `LNST ${fmtTy(npTy)} · OCF +`,
      summary: `Báo lỗ kế toán (${fmtTy(npTy)}) nhưng dòng tiền kinh doanh vẫn dương (${fmtTy(ocfTy)}).`,
      detail: `Thường do khấu hao lớn hoặc trích lập dự phòng; cần theo dõi điểm hòa vốn lợi nhuận.${ratio3yNote}`,
    }
  } else {
    const ratio = ocfTy / npTy
    if (ratio >= 0.75) {
      cashflowCheck = {
        id: 'cashflow',
        shortLabel: 'Dòng tiền',
        title: 'Chất lượng dòng tiền (OCF/LNST)',
        status: 'pass',
        metricDisplay: `${fmtX(ratio)}`,
        summary: `Lợi nhuận chuyển hóa thành tiền thật rất tốt (OCF ${fmtTy(ocfTy)} vs LNST ${fmtTy(npTy)}).`,
        detail: `Tỷ lệ OCF/LNST 4Q đạt ${fmtX(ratio)} (chuẩn khỏe ≥ 0.75x).${ratio3yNote}`,
      }
    } else if (ratio >= 0) {
      cashflowCheck = {
        id: 'cashflow',
        shortLabel: 'Dòng tiền',
        title: 'Chất lượng dòng tiền (OCF/LNST)',
        status: 'warn',
        metricDisplay: `${fmtX(ratio)}`,
        summary: `Dòng tiền kinh doanh 4Q dương (${fmtTy(ocfTy)}) nhưng thấp hơn LNST (${fmtTy(npTy)}).`,
        detail: `Tiền có thể đang tạm nằm ở tồn kho hoặc phải thu.${ratio3yNote}`,
      }
    } else {
      cashflowCheck = {
        id: 'cashflow',
        shortLabel: 'Dòng tiền',
        title: 'Chất lượng dòng tiền (OCF/LNST)',
        status: 'fail',
        metricDisplay: `OCF ${fmtTy(ocfTy)}`,
        summary: `Cảnh báo "lãi trên giấy": Báo lãi ${fmtTy(npTy)} nhưng dòng tiền kinh doanh âm ${fmtTy(ocfTy)}.`,
        detail: `Lợi nhuận kế toán chưa thu được tiền thực về két trong 4 quý gần nhất.${ratio3yNote}`,
      }
    }
  }

  // Check 2: Áp lực nợ ngắn hạn & Khả năng trả lãi
  const rCashQ = findFsRow(cdktQ, ['tiền và các khoản tương đương tiền', 'tiền và tương đương tiền', 'tiền'])
  const rCashA = findFsRow(cdktA, ['tiền và các khoản tương đương tiền', 'tiền và tương đương tiền', 'tiền'])
  const rStInvQ = findFsRow(cdktQ, ['đầu tư tài chính ngắn hạn'])
  const rStInvA = findFsRow(cdktA, ['đầu tư tài chính ngắn hạn'])
  const rStDebtQ = findFsRow(cdktQ, ['vay và nợ thuê tài chính ngắn hạn', 'vay ngắn hạn'])
  const rStDebtA = findFsRow(cdktA, ['vay và nợ thuê tài chính ngắn hạn', 'vay ngắn hạn'])
  const rLtDebtQ = findFsRow(cdktQ, ['vay và nợ thuê tài chính dài hạn', 'vay dài hạn'])
  const rLtDebtA = findFsRow(cdktA, ['vay và nợ thuê tài chính dài hạn', 'vay dài hạn'])
  const rEquityQ = findFsRow(cdktQ, ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu', 'vốn và các quỹ'])
  const rEquityA = findFsRow(cdktA, ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu', 'vốn và các quỹ'])

  const cashTy = (toTy(getLatestVal(rCashQ)) ?? toTy(getLatestVal(rCashA)) ?? 0) +
    (toTy(getLatestVal(rStInvQ)) ?? toTy(getLatestVal(rStInvA)) ?? 0)
  const stDebtTy = toTy(getLatestVal(rStDebtQ)) ?? toTy(getLatestVal(rStDebtA)) ?? 0
  const ltDebtTy = toTy(getLatestVal(rLtDebtQ)) ?? toTy(getLatestVal(rLtDebtA)) ?? 0
  const totalDebtTy = stDebtTy + ltDebtTy
  const equityTy = toTy(getLatestVal(rEquityQ)) ?? toTy(getLatestVal(rEquityA))

  const rEbtQ = findFsRow(kqkdQ, ['tổng lợi nhuận kế toán trước thuế', 'lợi nhuận trước thuế', 'trước thuế'])
  const rEbtA = findFsRow(kqkdA, ['tổng lợi nhuận kế toán trước thuế', 'lợi nhuận trước thuế', 'trước thuế'])
  const rIntQ = findFsRow(kqkdQ, ['chi phí lãi vay', 'chi phí lãi'])
  const rIntA = findFsRow(kqkdA, ['chi phí lãi vay', 'chi phí lãi'])

  const ebtTtm = getTtmSum(rEbtQ)
  const ebtTy = ebtTtm && ebtTtm.count >= 4 ? ebtTtm.sum / 1e9 : toTy(getLatestVal(rEbtA))
  const intTtm = getTtmSum(rIntQ)
  const intTy = Math.abs(
    intTtm && intTtm.count >= 4 ? intTtm.sum / 1e9 : toTy(getLatestVal(rIntA)) ?? 0
  )
  const ebitTy = ebtTy != null ? ebtTy + intTy : null
  const interestCoverage = intTy > 0.5 && ebitTy != null ? ebitTy / intTy : null
  const stDebtToCash = stDebtTy > 0 ? (cashTy > 0 ? stDebtTy / cashTy : 99) : 0

  let liquidityCheck: RedFlagCheckItem
  if (equityTy == null) {
    liquidityCheck = {
      id: 'liquidity',
      shortLabel: 'Nợ & Lãi vay',
      title: 'Áp lực nợ ngắn hạn & Trả lãi',
      status: 'neutral',
      metricDisplay: 'Chưa đủ dữ liệu',
      summary: 'Chưa đủ dữ liệu CĐKT để đo áp lực nợ vay.',
      detail: 'Cần dữ liệu tiền mặt, nợ vay ngắn hạn và chi phí lãi vay.',
    }
  } else if (totalDebtTy <= 0.1 || (stDebtToCash <= 1.0 && (interestCoverage == null || interestCoverage >= 4))) {
    liquidityCheck = {
      id: 'liquidity',
      shortLabel: 'Nợ & Lãi vay',
      title: 'Áp lực nợ ngắn hạn & Trả lãi',
      status: 'pass',
      metricDisplay:
        totalDebtTy <= 0.1
          ? 'Không nợ vay'
          : interestCoverage != null
          ? `Trả lãi ${fmtX(interestCoverage, 1)}`
          : `Nợ NH/Tiền ${fmtX(stDebtToCash)}`,
      summary:
        totalDebtTy <= 0.1
          ? `Doanh nghiệp sạch nợ vay tài chính, sở hữu ${fmtTy(cashTy)} tiền mặt & tiền gửi.`
          : `Tiền mặt (${fmtTy(cashTy)}) phủ trọn nợ vay ngắn hạn (${fmtTy(stDebtTy)})${interestCoverage != null ? `, EBIT gấp ${fmtX(interestCoverage, 1)} lãi vay` : ''}.`,
      detail: `Tổng nợ vay TC: ${fmtTy(totalDebtTy)} | Tiền & gửi NH: ${fmtTy(cashTy)}.`,
    }
  } else if (
    (interestCoverage != null && interestCoverage < 1.8) ||
    (stDebtToCash > 2.5 && (interestCoverage == null || interestCoverage < 3))
  ) {
    liquidityCheck = {
      id: 'liquidity',
      shortLabel: 'Nợ & Lãi vay',
      title: 'Áp lực nợ ngắn hạn & Trả lãi',
      status: 'fail',
      metricDisplay:
        interestCoverage != null
          ? `Trả lãi ${fmtX(interestCoverage, 1)}`
          : `Nợ NH/Tiền ${stDebtToCash >= 99 ? '>10x' : fmtX(stDebtToCash, 1)}`,
      summary:
        interestCoverage != null && interestCoverage < 1.8
          ? `Áp lực lãi vay nặng (EBIT/Lãi vay chỉ ${fmtX(interestCoverage, 1)}), nợ ngắn hạn ${fmtTy(stDebtTy)} vs tiền ${fmtTy(cashTy)}.`
          : `Nợ vay ngắn hạn (${fmtTy(stDebtTy)}) vượt xa lượng tiền mặt sẵn có (${fmtTy(cashTy)}).`,
      detail: 'Rủi ro căng thẳng thanh khoản nếu tín dụng thắt chặt hoặc doanh thu sụt giảm.',
    }
  } else {
    const isStDebtAboveCash = stDebtToCash > 1
    liquidityCheck = {
      id: 'liquidity',
      shortLabel: 'Nợ & Lãi vay',
      title: 'Áp lực nợ ngắn hạn & Trả lãi',
      status: 'warn',
      metricDisplay:
        isStDebtAboveCash
          ? `Nợ NH/Tiền ${stDebtToCash >= 99 ? '>10x' : fmtX(stDebtToCash, 1)}`
          : interestCoverage != null
          ? `Trả lãi ${fmtX(interestCoverage, 1)}`
          : `Nợ/VCSH ${fmtX(totalDebtTy / Math.max(equityTy, 1))}`,
      summary: isStDebtAboveCash
        ? `Nợ vay ngắn hạn (${fmtTy(stDebtTy)}) cao hơn tiền mặt (${fmtTy(cashTy)})${interestCoverage != null ? `, hệ số trả lãi ${fmtX(interestCoverage, 1)}` : ''}.`
        : interestCoverage != null
        ? `Hệ số trả lãi ở mức trung bình (${fmtX(interestCoverage, 1)}), tiền mặt (${fmtTy(cashTy)}) vẫn đủ bao phủ nợ ngắn hạn (${fmtTy(stDebtTy)}).`
        : `Nợ vay ngắn hạn ${fmtTy(stDebtTy)} so với tiền mặt ${fmtTy(cashTy)}.`,
      detail: `Tổng nợ vay TC: ${fmtTy(totalDebtTy)} | Tiền & tiền gửi NH: ${fmtTy(cashTy)}. Cần theo dõi vòng quay vốn lưu động.`,
    }
  }

  // Check 3: Đòn bẩy nợ vay tài chính (Nợ TC / VCSH)
  let leverageCheck: RedFlagCheckItem
  if (equityTy == null) {
    leverageCheck = {
      id: 'leverage',
      shortLabel: 'Đòn bẩy',
      title: 'Đòn bẩy Nợ vay / VCSH',
      status: 'neutral',
      metricDisplay: 'Chưa đủ dữ liệu',
      summary: 'Chưa có đủ dữ liệu vốn chủ sở hữu.',
      detail: 'Cần dữ liệu nợ vay tài chính và VCSH.',
    }
  } else if (equityTy <= 0) {
    leverageCheck = {
      id: 'leverage',
      shortLabel: 'Đòn bẩy',
      title: 'Đòn bẩy Nợ vay / VCSH',
      status: 'fail',
      metricDisplay: 'Âm VCSH',
      summary: `Vốn chủ sở hữu âm (${fmtTy(equityTy)}) — rủi ro tài chính cực cao.`,
      detail: 'Doanh nghiệp đang lỗ lũy kế vượt vốn góp của cổ đông.',
    }
  } else {
    const dToE = totalDebtTy / equityTy
    const netDebtTy = totalDebtTy - cashTy
    if (dToE <= 0.6 || netDebtTy <= 0) {
      leverageCheck = {
        id: 'leverage',
        shortLabel: 'Đòn bẩy',
        title: 'Đòn bẩy Nợ vay / VCSH',
        status: 'pass',
        metricDisplay: netDebtTy < 0 ? `Tiền ròng ${fmtTy(-netDebtTy)}` : `${fmtX(dToE)}`,
        summary:
          netDebtTy < 0
            ? `Cơ cấu tài chính vững chắc: Tiền mặt nhiều hơn tổng nợ vay ${fmtTy(-netDebtTy)}.`
            : `Đòn bẩy nợ vay an toàn (${fmtX(dToE)} VCSH), dư địa tài chính tốt.`,
        detail: `Nợ vay TC ${fmtTy(totalDebtTy)} / VCSH ${fmtTy(equityTy)} (Tiền & gửi NH: ${fmtTy(cashTy)}).`,
      }
    } else if (dToE <= 1.3) {
      leverageCheck = {
        id: 'leverage',
        shortLabel: 'Đòn bẩy',
        title: 'Đòn bẩy Nợ vay / VCSH',
        status: 'warn',
        metricDisplay: `${fmtX(dToE)}`,
        summary: `Đòn bẩy nợ vay ở mức trung bình khá (${fmtX(dToE)} VCSH, nợ ròng ${fmtTy(netDebtTy)}).`,
        detail: 'Chấp nhận được nếu doanh nghiệp đang mở rộng nhà máy/dự án, cần theo dõi tiến độ dòng tiền.',
      }
    } else {
      leverageCheck = {
        id: 'leverage',
        shortLabel: 'Đòn bẩy',
        title: 'Đòn bẩy Nợ vay / VCSH',
        status: 'fail',
        metricDisplay: `${fmtX(dToE)}`,
        summary: `Đòn bẩy nợ vay cao (${fmtX(dToE)} VCSH), nhạy cảm lớn với biến động lãi suất.`,
        detail: `Tổng nợ vay tài chính ${fmtTy(totalDebtTy)} so với VCSH ${fmtTy(equityTy)}.`,
      }
    }
  }

  // Check 4: Rủi ro Phải thu (Chiếm dụng vốn / Doanh thu ảo)
  const rAssetsQ = findFsRow(cdktQ, ['tổng cộng tài sản', 'tổng tài sản'])
  const rAssetsA = findFsRow(cdktA, ['tổng cộng tài sản', 'tổng tài sản'])
  const assetsTy = toTy(getLatestVal(rAssetsQ)) ?? toTy(getLatestVal(rAssetsA))

  const rRecQ = findFsRow(cdktQ, [
    'các khoản phải thu ngắn hạn',
    'phải thu ngắn hạn',
    'các khoản phải thu',
  ])
  const rRecA = findFsRow(cdktA, [
    'các khoản phải thu ngắn hạn',
    'phải thu ngắn hạn',
    'các khoản phải thu',
  ])
  const recTy = toTy(getLatestVal(rRecQ)) ?? toTy(getLatestVal(rRecA))
  const recPrevYearTy = toTy(getValAtOffsetFromEnd(rRecQ, 4)) ?? toTy(getValAtOffsetFromEnd(rRecA, 1))

  let receivablesCheck: RedFlagCheckItem
  if (assetsTy == null || assetsTy <= 0 || recTy == null) {
    receivablesCheck = {
      id: 'receivables',
      shortLabel: 'Phải thu',
      title: 'Rủi ro Phải thu (Chiếm dụng vốn)',
      status: 'neutral',
      metricDisplay: 'Chưa đủ dữ liệu',
      summary: 'Chưa đủ dữ liệu khoản phải thu trên CĐKT.',
      detail: 'Cần tổng tài sản và các khoản phải thu ngắn hạn.',
    }
  } else if (isInsurance) {
    const recRatioPct = (recTy / assetsTy) * 100
    receivablesCheck = {
      id: 'receivables',
      shortLabel: 'Phải thu BH',
      title: 'Phải thu hoạt động bảo hiểm',
      status: 'neutral',
      metricDisplay: `${fmtPct(recRatioPct, 1)} TS`,
      summary: `Phải thu chiếm ${fmtPct(recRatioPct, 1)} tổng tài sản (${fmtTy(recTy)}) — đặc thù ngành bảo hiểm bao gồm phải thu tái bảo hiểm và phí bảo hiểm.`,
      detail: 'Không áp ngưỡng doanh nghiệp sản xuất cho công ty bảo hiểm; cần theo dõi riêng tỷ lệ bồi thường và dự phòng nghiệp vụ.',
    }
  } else {
    const recRatioPct = (recTy / assetsTy) * 100
    const recGrowthPct =
      recPrevYearTy != null && recPrevYearTy > 1
        ? ((recTy - recPrevYearTy) / recPrevYearTy) * 100
        : null

    if (recRatioPct > 45) {
      receivablesCheck = {
        id: 'receivables',
        shortLabel: 'Phải thu',
        title: 'Rủi ro Phải thu (Chiếm dụng vốn)',
        status: 'fail',
        metricDisplay: `${fmtPct(recRatioPct, 1)} TS`,
        summary: `Phải thu ngắn hạn chiếm tới ${fmtPct(recRatioPct, 1)} tổng tài sản (${fmtTy(recTy)}), rủi ro bị chiếm dụng vốn cao.`,
        detail: 'Cần đọc thuyết minh "Phải thu ngắn hạn khác" & "Trả trước người bán" để tránh dấu hiệu rút ruột hoặc nợ khó đòi.',
      }
    } else if (recRatioPct > 30 || (recRatioPct > 20 && recGrowthPct != null && recGrowthPct > 40)) {
      receivablesCheck = {
        id: 'receivables',
        shortLabel: 'Phải thu',
        title: 'Rủi ro Phải thu (Chiếm dụng vốn)',
        status: 'warn',
        metricDisplay: `${fmtPct(recRatioPct, 1)} TS`,
        summary:
          recGrowthPct != null && recGrowthPct > 40
            ? `Phải thu chiếm ${fmtPct(recRatioPct, 1)} tổng TS và tăng nhanh +${Math.round(recGrowthPct)}% YoY.`
            : `Phải thu ngắn hạn ở mức khá cao (${fmtPct(recRatioPct, 1)} tổng tài sản, ${fmtTy(recTy)}).`,
        detail: 'Nên kiểm tra chất lượng khách hàng và dự phòng phải thu khó đòi trên thuyết minh BCTC.',
      }
    } else {
      receivablesCheck = {
        id: 'receivables',
        shortLabel: 'Phải thu',
        title: 'Rủi ro Phải thu (Chiếm dụng vốn)',
        status: 'pass',
        metricDisplay: `${fmtPct(recRatioPct, 1)} TS`,
        summary: `Tỷ trọng phải thu ngắn hạn gọn nhẹ (${fmtPct(recRatioPct, 1)} tổng tài sản, ${fmtTy(recTy)}).`,
        detail: 'Hạn chế rủi ro doanh thu ảo và nợ xấu bị chiếm dụng bởi đối tác/bên liên quan.',
      }
    }
  }

  // Check 5: Pha loãng vốn 3 năm
  const dilutionCheck = buildDilutionCheck(fsA, equityTy)

  // Check 6: Kiểm toán & Cổ tức tiền mặt
  const govCheck = buildGovernanceDividendCheck(evaluationData, dividendHistory)

  return [cashflowCheck, liquidityCheck, leverageCheck, receivablesCheck, dilutionCheck, govCheck]
}

// ── 2. NGÂN HÀNG ──

function scanBank(input: RedFlagScanInput): RedFlagCheckItem[] {
  const { fsQuarter: fsQ, fsAnnual: fsA, evaluationData, dividendHistory } = input
  const cdktQ = fsQ?.cdkt
  const kqkdQ = fsQ?.kqkd
  const cdktA = fsA?.cdkt
  const kqkdA = fsA?.kqkd

  const assetsTy =
    toTy(getLatestVal(findFsRow(cdktQ, ['tổng cộng tài sản', 'tổng tài sản']))) ??
    toTy(getLatestVal(findFsRow(cdktA, ['tổng cộng tài sản', 'tổng tài sản'])))
  const equityTy =
    toTy(getLatestVal(findFsRow(cdktQ, ['vốn chủ sở hữu', 'vốn và các quỹ']))) ??
    toTy(getLatestVal(findFsRow(cdktA, ['vốn chủ sở hữu', 'vốn và các quỹ'])))
  // Khi CĐKT có 2 dòng trùng tên "Cho vay khách hàng" (Net sau dự phòng & Gross trước dự phòng), lấy giá trị Gross lớn hơn
  const getGrossLoansTy = (
    rows: Array<[string, number, number, ...Array<number | null>]> | undefined | null
  ): number | null => {
    if (!Array.isArray(rows)) return null
    let maxVal: number | null = null
    for (const r of rows) {
      if (!Array.isArray(r) || r.length <= 3 || typeof r[0] !== 'string') continue
      const name = r[0].toLowerCase().trim()
      if (name === 'cho vay khách hàng') {
        const v = toTy(getLatestVal(r))
        if (v != null && (maxVal == null || v > maxVal)) {
          maxVal = v
        }
      }
    }
    return maxVal ?? toTy(getLatestVal(findFsRow(rows, ['cho vay khách hàng'])))
  }
  const loansTy = getGrossLoansTy(cdktQ) ?? getGrossLoansTy(cdktA)
  const depositsTy =
    toTy(getLatestVal(findFsRow(cdktQ, ['tiền gửi của khách hàng']))) ??
    toTy(getLatestVal(findFsRow(cdktA, ['tiền gửi của khách hàng'])))
  const llrTy = Math.abs(
    toTy(getLatestVal(findFsRow(cdktQ, ['dự phòng rủi ro cho vay khách hàng']))) ??
      toTy(getLatestVal(findFsRow(cdktA, ['dự phòng rủi ro cho vay khách hàng']))) ??
      0
  )

  const provTtm = getTtmSum(findFsRow(kqkdQ, ['chi phí dự phòng rủi ro tín dụng']))
  const provTy = Math.abs(
    provTtm && provTtm.count >= 4
      ? provTtm.sum / 1e9
      : toTy(getLatestVal(findFsRow(kqkdA, ['chi phí dự phòng rủi ro tín dụng']))) ?? 0
  )
  const preProvTtm = getTtmSum(
    findFsRow(kqkdQ, [
      'lợi nhuận thuần từ hoạt động kinh doanh trước chi phí dự phòng rủi ro tín dụng',
      'lợi nhuận thuần hoạt động trước khi trích lập dự phòng tổn thất tín dụng',
    ])
  )
  const preProvTy =
    preProvTtm && preProvTtm.count >= 4
      ? preProvTtm.sum / 1e9
      : toTy(
          getLatestVal(
            findFsRow(kqkdA, [
              'lợi nhuận thuần từ hoạt động kinh doanh trước chi phí dự phòng rủi ro tín dụng',
              'lợi nhuận thuần hoạt động trước khi trích lập dự phòng tổn thất tín dụng',
            ])
          )
        )

  // 1. Bộ đệm vốn chủ
  const eqRatio = assetsTy && equityTy && assetsTy > 0 ? (equityTy / assetsTy) * 100 : null
  const capitalCheck: RedFlagCheckItem =
    eqRatio == null
      ? {
          id: 'bank_capital',
          shortLabel: 'Vốn chủ',
          title: 'Bộ đệm Vốn chủ (VCSH / Tổng TS)',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa đủ dữ liệu vốn chủ sở hữu và tổng tài sản.',
          detail: 'Chỉ báo độ dày vốn tự có của ngân hàng.',
        }
      : eqRatio >= 8
      ? {
          id: 'bank_capital',
          shortLabel: 'Vốn chủ',
          title: 'Bộ đệm Vốn chủ (VCSH / Tổng TS)',
          status: 'pass',
          metricDisplay: fmtPct(eqRatio, 1),
          summary: `Bộ đệm vốn chủ dày (${fmtPct(eqRatio, 1)} tổng tài sản), dư địa tăng trưởng tín dụng tốt.`,
          detail: `VCSH ${fmtTy(equityTy!)} trên tổng tài sản ${fmtTy(assetsTy!)}.`,
        }
      : eqRatio >= 6
      ? {
          id: 'bank_capital',
          shortLabel: 'Vốn chủ',
          title: 'Bộ đệm Vốn chủ (VCSH / Tổng TS)',
          status: 'warn',
          metricDisplay: fmtPct(eqRatio, 1),
          summary: `Tỷ lệ VCSH/Tổng TS ở mức trung bình (${fmtPct(eqRatio, 1)}), có thể cần tăng vốn nếu tín dụng tăng nhanh.`,
          detail: `VCSH ${fmtTy(equityTy!)} / Tổng TS ${fmtTy(assetsTy!)}.`,
        }
      : {
          id: 'bank_capital',
          shortLabel: 'Vốn chủ',
          title: 'Bộ đệm Vốn chủ (VCSH / Tổng TS)',
          status: 'fail',
          metricDisplay: fmtPct(eqRatio, 1),
          summary: `Bộ đệm vốn mỏng (${fmtPct(eqRatio, 1)} tổng tài sản), áp lực tăng vốn điều lệ cao.`,
          detail: 'Cần theo dõi tỷ lệ an toàn vốn CAR và kế hoạch phát hành tăng vốn.',
        }

  // 2. Thanh khoản LDR thuần
  const ldr = loansTy && depositsTy && depositsTy > 0 ? (loansTy / depositsTy) * 100 : null
  const ldrCheck: RedFlagCheckItem =
    ldr == null
      ? {
          id: 'bank_ldr',
          shortLabel: 'LDR thuần',
          title: 'Cho vay / Huy động KH (LDR thuần)',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa đủ dữ liệu cho vay và tiền gửi khách hàng.',
          detail: 'Đo mức độ phụ thuộc vào vốn liên ngân hàng / giấy tờ có giá.',
        }
      : ldr <= 98
      ? {
          id: 'bank_ldr',
          shortLabel: 'LDR thuần',
          title: 'Cho vay / Huy động KH (LDR thuần)',
          status: 'pass',
          metricDisplay: fmtPct(ldr, 1),
          summary: `Thanh khoản cân đối tốt (LDR thuần ${fmtPct(ldr, 1)}), không quá phụ thuộc vốn thị trường 2.`,
          detail: `Cho vay KH ${fmtTy(loansTy!)} / Tiền gửi KH ${fmtTy(depositsTy!)}.`,
        }
      : ldr <= 115
      ? {
          id: 'bank_ldr',
          shortLabel: 'LDR thuần',
          title: 'Cho vay / Huy động KH (LDR thuần)',
          status: 'warn',
          metricDisplay: fmtPct(ldr, 1),
          summary: `LDR thuần khá căng (${fmtPct(ldr, 1)}), ngân hàng sử dụng thêm giấy tờ có giá & vốn liên ngân hàng.`,
          detail: 'Chi phí vốn (COF) có thể nhạy cảm hơn khi lãi suất huy động tăng.',
        }
      : {
          id: 'bank_ldr',
          shortLabel: 'LDR thuần',
          title: 'Cho vay / Huy động KH (LDR thuần)',
          status: 'fail',
          metricDisplay: fmtPct(ldr, 1),
          summary: `Tỷ lệ Cho vay/Tiền gửi KH rất cao (${fmtPct(ldr, 1)}), áp lực huy động vốn lớn.`,
          detail: `Cho vay KH ${fmtTy(loansTy!)} vượt xa tiền gửi KH ${fmtTy(depositsTy!)}.`,
        }

  // 3. Bộ đệm dự phòng / Dư nợ
  const llrRatio = loansTy && loansTy > 0 && llrTy > 0 ? (llrTy / loansTy) * 100 : null
  const llrCheck: RedFlagCheckItem =
    llrRatio == null
      ? {
          id: 'bank_llr',
          shortLabel: 'Dự phòng',
          title: 'Bộ đệm Dự phòng / Dư nợ',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa tách được khoản mục dự phòng rủi ro cho vay khách hàng.',
          detail: 'Phản ánh độ dày của quỹ dự phòng nợ xấu.',
        }
      : llrRatio >= 1.5
      ? {
          id: 'bank_llr',
          shortLabel: 'Dự phòng',
          title: 'Bộ đệm Dự phòng / Dư nợ',
          status: 'pass',
          metricDisplay: fmtPct(llrRatio, 2),
          summary: `Quỹ dự phòng rủi ro dày (${fmtPct(llrRatio, 2)} dư nợ, tương đương ${fmtTy(llrTy)}), khả năng chống chịu nợ xấu tốt.`,
          detail: 'Mức dự phòng cao giúp giảm sốc lợi nhuận khi chu kỳ tín dụng gặp khó.',
        }
      : llrRatio >= 1.0
      ? {
          id: 'bank_llr',
          shortLabel: 'Dự phòng',
          title: 'Bộ đệm Dự phòng / Dư nợ',
          status: 'warn',
          metricDisplay: fmtPct(llrRatio, 2),
          summary: `Quỹ dự phòng ở mức trung bình (${fmtPct(llrRatio, 2)} dư nợ, ${fmtTy(llrTy)}).`,
          detail: 'Nên theo dõi tỷ lệ nợ nhóm 2 và nợ xấu (NPL) trên thuyết minh BCTC.',
        }
      : {
          id: 'bank_llr',
          shortLabel: 'Dự phòng',
          title: 'Bộ đệm Dự phòng / Dư nợ',
          status: 'fail',
          metricDisplay: fmtPct(llrRatio, 2),
          summary: `Bộ đệm dự phòng mỏng (${fmtPct(llrRatio, 2)} dư nợ), dễ chịu áp lực trích lập bổ sung.`,
          detail: 'Kiểm tra kỹ tỷ lệ bao phủ nợ xấu (LLCR) và trái phiếu VAMC nếu có.',
        }

  // 4. Áp lực trích lập dự phòng 4Q
  const provBurden = preProvTy && preProvTy > 0 ? (provTy / preProvTy) * 100 : null
  const provCheck: RedFlagCheckItem =
    provBurden == null
      ? {
          id: 'bank_prov',
          shortLabel: 'Chi phí RR',
          title: 'Áp lực Trích lập / LN trước DP',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa đủ dữ liệu chi phí dự phòng 4 quý gần nhất.',
          detail: 'Đo tỷ trọng lợi nhuận bị ăn mòn bởi chi phí dự phòng tín dụng.',
        }
      : provBurden <= 35
      ? {
          id: 'bank_prov',
          shortLabel: 'Chi phí RR',
          title: 'Áp lực Trích lập / LN trước DP',
          status: 'pass',
          metricDisplay: fmtPct(provBurden, 1),
          summary: `Chi phí dự phòng kiểm soát tốt (${fmtPct(provBurden, 1)} LN trước dự phòng 4 quý).`,
          detail: `Trích lập 4Q: ${fmtTy(provTy)} trên LN trước dự phòng ${fmtTy(preProvTy!)}.`,
        }
      : provBurden <= 55
      ? {
          id: 'bank_prov',
          shortLabel: 'Chi phí RR',
          title: 'Áp lực Trích lập / LN trước DP',
          status: 'warn',
          metricDisplay: fmtPct(provBurden, 1),
          summary: `Chi phí dự phòng chiếm tỷ trọng khá lớn (${fmtPct(provBurden, 1)} LN trước dự phòng).`,
          detail: 'Chất lượng tài sản đang đòi hỏi trích lập nhiều, ảnh hưởng tốc độ tăng trưởng LNST.',
        }
      : {
          id: 'bank_prov',
          shortLabel: 'Chi phí RR',
          title: 'Áp lực Trích lập / LN trước DP',
          status: 'fail',
          metricDisplay: fmtPct(provBurden, 1),
          summary: `Gánh nặng trích lập rất nặng: ăn mòn tới ${fmtPct(provBurden, 1)} lợi nhuận trước dự phòng.`,
          detail: 'Áp lực xử lý nợ xấu đang đè nặng lên kết quả kinh doanh.',
        }

  const dilutionCheck = buildDilutionCheck(fsA, equityTy)
  const govCheck = buildGovernanceDividendCheck(evaluationData, dividendHistory)

  return [capitalCheck, ldrCheck, llrCheck, provCheck, dilutionCheck, govCheck]
}

// ── 3. CÔNG TY CHỨNG KHOÁN ──

function scanSecurities(input: RedFlagScanInput): RedFlagCheckItem[] {
  const { fsQuarter: fsQ, fsAnnual: fsA, evaluationData, dividendHistory, roe } = input
  const cdktQ = fsQ?.cdkt
  const cdktA = fsA?.cdkt

  const equityTy =
    toTy(getLatestVal(findFsRow(cdktQ, ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu']))) ??
    toTy(getLatestVal(findFsRow(cdktA, ['vốn chủ sở hữu', 'nguồn vốn chủ sở hữu'])))
  const liabTy =
    toTy(getLatestVal(findFsRow(cdktQ, ['tổng nợ phải trả', 'nợ phải trả']))) ??
    toTy(getLatestVal(findFsRow(cdktA, ['tổng nợ phải trả', 'nợ phải trả'])))
  const marginTy =
    toTy(getLatestVal(findFsRow(cdktQ, ['các khoản cho vay', 'cho vay hoạt động ký quỹ']))) ??
    toTy(getLatestVal(findFsRow(cdktA, ['các khoản cho vay', 'cho vay hoạt động ký quỹ'])))
  const fvtplTy =
    toTy(
      getLatestVal(
        findFsRow(cdktQ, [
          'tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)',
          'các tài sản tài chính ghi nhận thông qua lãi lỗ',
          'ghi nhận thông qua lãi',
        ])
      )
    ) ??
    toTy(
      getLatestVal(
        findFsRow(cdktA, [
          'tài sản tài chính ghi nhận thông qua lãi/lỗ (fvtpl)',
          'các tài sản tài chính ghi nhận thông qua lãi lỗ',
          'ghi nhận thông qua lãi',
        ])
      )
    )
  const afsTy =
    toTy(
      getLatestVal(
        findFsRow(cdktQ, [
          'tài sản tài chính sẵn sàng để bán (afs)',
          'các tài sản tài chính sẵn sàng để bán',
          'sẵn sàng để bán',
        ])
      )
    ) ??
    toTy(
      getLatestVal(
        findFsRow(cdktA, [
          'tài sản tài chính sẵn sàng để bán (afs)',
          'các tài sản tài chính sẵn sàng để bán',
          'sẵn sàng để bán',
        ])
      )
    )
  const propBookTy =
    fvtplTy == null && afsTy == null ? null : (fvtplTy ?? 0) + (afsTy ?? 0)
  const hasAfs = afsTy != null && afsTy > 1

  // 1. Đòn bẩy Nợ / VCSH
  const lev = equityTy && equityTy > 0 && liabTy != null ? liabTy / equityTy : null
  const levCheck: RedFlagCheckItem =
    lev == null
      ? {
          id: 'sec_lev',
          shortLabel: 'Đòn bẩy',
          title: 'Đòn bẩy Nợ phải trả / VCSH',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa đủ dữ liệu nợ phải trả và VCSH.',
          detail: 'Đo mức độ sử dụng vốn vay của CTCK.',
        }
      : lev <= 1.6
      ? {
          id: 'sec_lev',
          shortLabel: 'Đòn bẩy',
          title: 'Đòn bẩy Nợ phải trả / VCSH',
          status: 'pass',
          metricDisplay: fmtX(lev),
          summary: `Đòn bẩy an toàn (${fmtX(lev)} VCSH), dư địa vay vốn mở rộng kinh doanh tốt.`,
          detail: `Nợ phải trả ${fmtTy(liabTy!)} / VCSH ${fmtTy(equityTy!)}.`,
        }
      : lev <= 2.6
      ? {
          id: 'sec_lev',
          shortLabel: 'Đòn bẩy',
          title: 'Đòn bẩy Nợ phải trả / VCSH',
          status: 'warn',
          metricDisplay: fmtX(lev),
          summary: `Đòn bẩy ở mức trung bình cao (${fmtX(lev)} VCSH), cần chú ý chi phí vốn khi lãi suất tăng.`,
          detail: `Nợ phải trả ${fmtTy(liabTy!)} / VCSH ${fmtTy(equityTy!)}.`,
        }
      : {
          id: 'sec_lev',
          shortLabel: 'Đòn bẩy',
          title: 'Đòn bẩy Nợ phải trả / VCSH',
          status: 'fail',
          metricDisplay: fmtX(lev),
          summary: `Đòn bẩy tài chính rất cao (${fmtX(lev)} VCSH), rủi ro cao khi thị trường đảo chiều.`,
          detail: 'CTCK dùng đòn bẩy lớn rất nhạy cảm với biến động thanh khoản thị trường.',
        }

  // 2. Rủi ro tự doanh (FVTPL + AFS) / VCSH
  const propLabel = hasAfs ? 'FVTPL + AFS' : 'FVTPL'
  const fvtplPct = equityTy && equityTy > 0 && propBookTy != null ? (propBookTy / equityTy) * 100 : null
  const fvtplCheck: RedFlagCheckItem =
    fvtplPct == null
      ? {
          id: 'sec_fvtpl',
          shortLabel: 'Tự doanh',
          title: `Danh mục Tự doanh (${propLabel}/VCSH)`,
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa ghi nhận số liệu tài sản FVTPL/AFS.',
          detail: 'Phản ánh độ nhạy lợi nhuận & VCSH theo biến động giá cổ phiếu/trái phiếu tự doanh.',
        }
      : fvtplPct <= 65
      ? {
          id: 'sec_fvtpl',
          shortLabel: 'Tự doanh',
          title: `Danh mục Tự doanh (${propLabel}/VCSH)`,
          status: 'pass',
          metricDisplay: fmtPct(fvtplPct, 0),
          summary: `Tỷ trọng ${propLabel} kiểm soát tốt (${fmtPct(fvtplPct, 0)} VCSH, ${fmtTy(propBookTy!)}).`,
          detail: 'Ít rủi ro lỗ đánh giá lại bất ngờ khi VN-Index điều chỉnh mạnh.',
        }
      : fvtplPct <= 110
      ? {
          id: 'sec_fvtpl',
          shortLabel: 'Tự doanh',
          title: `Danh mục Tự doanh (${propLabel}/VCSH)`,
          status: 'warn',
          metricDisplay: fmtPct(fvtplPct, 0),
          summary: `Danh mục ${propLabel} khá lớn (${fmtPct(fvtplPct, 0)} VCSH), cần xem tỷ trọng trái phiếu vs cổ phiếu trong thuyết minh.`,
          detail: `Quy mô ${propLabel} đạt ${fmtTy(propBookTy!)} so với VCSH ${fmtTy(equityTy!)}.`,
        }
      : {
          id: 'sec_fvtpl',
          shortLabel: 'Tự doanh',
          title: `Danh mục Tự doanh (${propLabel}/VCSH)`,
          status: 'fail',
          metricDisplay: fmtPct(fvtplPct, 0),
          summary: `Danh mục ${propLabel} rất lớn (${fmtPct(fvtplPct, 0)} VCSH), kết quả kinh doanh & VCSH biến động mạnh theo thị trường.`,
          detail: 'Nên đọc thuyết minh chi tiết cơ cấu tài sản FVTPL/AFS (cổ phiếu niêm yết, trái phiếu DN hay chứng chỉ tiền gửi).',
        }

  // 3. Quy mô Margin / VCSH (trần luật 200%)
  const marginPct = equityTy && equityTy > 0 && marginTy != null ? (marginTy / equityTy) * 100 : null
  const marginCheck: RedFlagCheckItem =
    marginPct == null
      ? {
          id: 'sec_margin',
          shortLabel: 'Margin',
          title: 'Dư nợ Margin / VCSH (Trần 200%)',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa đủ dữ liệu dư nợ cho vay ký quỹ.',
          detail: 'Theo quy định UBCKNN, dư nợ cho vay ký quỹ không vượt quá 200% VCSH.',
        }
      : marginPct <= 145
      ? {
          id: 'sec_margin',
          shortLabel: 'Margin',
          title: 'Dư nợ Margin / VCSH (Trần 200%)',
          status: 'pass',
          metricDisplay: fmtPct(marginPct, 0),
          summary: `Dư địa cho vay Margin còn dồi dào (${fmtPct(marginPct, 0)} / trần 200%, dư nợ ${fmtTy(marginTy!)}).`,
          detail: 'Chưa chịu áp lực phải tăng vốn gấp để nới room margin.',
        }
      : marginPct <= 175
      ? {
          id: 'sec_margin',
          shortLabel: 'Margin',
          title: 'Dư nợ Margin / VCSH (Trần 200%)',
          status: 'warn',
          metricDisplay: fmtPct(marginPct, 0),
          summary: `Dư nợ Margin khá cao (${fmtPct(marginPct, 0)} VCSH), đang tiến gần trần luật 200%.`,
          detail: 'CTCK có khả năng sẽ lên kế hoạch phát hành tăng vốn để mở rộng room cho vay.',
        }
      : {
          id: 'sec_margin',
          shortLabel: 'Margin',
          title: 'Dư nợ Margin / VCSH (Trần 200%)',
          status: 'fail',
          metricDisplay: fmtPct(marginPct, 0),
          summary: `Sát trần luật cho vay ký quỹ (${fmtPct(marginPct, 0)} / 200% VCSH), xác suất cao phải phát hành tăng vốn.`,
          detail: `Dư nợ cho vay đạt ${fmtTy(marginTy!)} trên VCSH ${fmtTy(equityTy!)}.`,
        }

  // 4. Hiệu quả sinh lời ROE
  const roeCheck: RedFlagCheckItem =
    roe == null
      ? {
          id: 'sec_roe',
          shortLabel: 'Hiệu quả ROE',
          title: 'Hiệu quả sinh lời (ROE)',
          status: 'neutral',
          metricDisplay: 'Chưa đủ dữ liệu',
          summary: 'Chưa có số liệu ROE 4 quý gần nhất.',
          detail: 'Đo hiệu quả sử dụng vốn cổ đông của CTCK.',
        }
      : roe >= 10
      ? {
          id: 'sec_roe',
          shortLabel: 'Hiệu quả ROE',
          title: 'Hiệu quả sinh lời (ROE)',
          status: 'pass',
          metricDisplay: fmtPct(roe, 1),
          summary: `Hiệu quả sử dụng vốn tốt (ROE ${fmtPct(roe, 1)}).`,
          detail: 'Tạo lợi nhuận vượt trội so với chi phí vốn chủ sở hữu.',
        }
      : roe >= 5
      ? {
          id: 'sec_roe',
          shortLabel: 'Hiệu quả ROE',
          title: 'Hiệu quả sinh lời (ROE)',
          status: 'warn',
          metricDisplay: fmtPct(roe, 1),
          summary: `ROE ở mức trung bình thấp (${fmtPct(roe, 1)}), có thể do vừa tăng vốn mạnh hoặc thị trường trầm lắng.`,
          detail: 'Cần theo dõi hiệu suất sử dụng vốn sau các đợt tăng vốn.',
        }
      : {
          id: 'sec_roe',
          shortLabel: 'Hiệu quả ROE',
          title: 'Hiệu quả sinh lời (ROE)',
          status: 'fail',
          metricDisplay: fmtPct(roe, 1),
          summary: `Hiệu quả sinh lời yếu (ROE ${fmtPct(roe, 1)}).`,
          detail: 'Lợi nhuận tạo ra thấp hơn nhiều so với quy mô vốn cổ đông.',
        }

  const dilutionCheck = buildDilutionCheck(fsA, equityTy)
  const govCheck = buildGovernanceDividendCheck(evaluationData, dividendHistory)

  return [levCheck, fvtplCheck, marginCheck, roeCheck, dilutionCheck, govCheck]
}

// ── HÀM CHÍNH: QUÉT 6 CỜ RỦI RO CỔ ĐÔNG ──

export function scanStockRedFlags(input: RedFlagScanInput): RedFlagScanResult {
  const companyType = detectCompanyType(input.sector, input.icbL1, input.fsQuarter, input.fsAnnual)

  let checks: RedFlagCheckItem[]
  if (companyType === 'bank') {
    checks = scanBank(input)
  } else if (companyType === 'securities') {
    checks = scanSecurities(input)
  } else {
    checks = scanNonFinancial(input, companyType === 'insurance')
  }

  const passCount = checks.filter((c) => c.status === 'pass').length
  const warnCount = checks.filter((c) => c.status === 'warn').length
  const failCount = checks.filter((c) => c.status === 'fail').length
  const neutralCount = checks.filter((c) => c.status === 'neutral').length

  let overallLevel: 'safe' | 'caution' | 'danger' = 'safe'
  let overallLabel = `Lành mạnh (${passCount}/${checks.length} đạt)`

  if (failCount >= 2 || (failCount === 1 && warnCount >= 3)) {
    overallLevel = 'danger'
    overallLabel = `Cảnh báo cao (${failCount} cờ đỏ${warnCount > 0 ? `, ${warnCount} lưu ý` : ''})`
  } else if (failCount === 1 || warnCount >= 2) {
    overallLevel = 'caution'
    overallLabel =
      failCount === 1
        ? `Cần soi kỹ (${failCount} cờ đỏ${warnCount > 0 ? `, ${warnCount} lưu ý` : ''})`
        : `Cần lưu ý (${warnCount} điểm chú ý)`
  } else if (warnCount === 1) {
    overallLevel = 'safe'
    overallLabel = `Tương đối an toàn (${passCount}/${checks.length} đạt)`
  }

  // Nhãn kỳ BCTC mới nhất
  const latestQ = input.fsQuarter?.fiscalDates?.[input.fsQuarter.fiscalDates.length - 1] || null
  const latestA = input.fsAnnual?.fiscalDates?.[input.fsAnnual.fiscalDates.length - 1] || null

  return {
    ticker: input.ticker.toUpperCase(),
    companyName: input.companyName,
    sector: input.sector,
    companyType,
    periodLabel: latestQ || latestA || null,
    passCount,
    warnCount,
    failCount,
    neutralCount,
    totalChecks: checks.length,
    overallLevel,
    overallLabel,
    checks,
  }
}
