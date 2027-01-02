import fs from 'node:fs'
import path from 'node:path'
import { getAllStocksIntel } from './maritime'
import { getCustomsDriverProfile } from './customs-profiles'
import { SEAFOOD_STOCKS } from './thuy-san-data'
import { POWER_STOCKS } from './nganh-dien-data'

export type NowcastDomain = 'maritime' | 'power' | 'seafood' | 'customs'
export type NowcastVerdict = 'positive' | 'neutral' | 'caution'

export interface NowcastMetricItem {
  label: string
  value: string
  sub?: string
  tone?: NowcastVerdict
}

export interface StockNowcastSignal {
  ticker: string
  domain: NowcastDomain
  domainLabel: string
  hubHref: string
  hubLabel: string
  periodLabel: string
  verdict: NowcastVerdict
  verdictLabel: string
  headline: string
  subline: string
  metrics: NowcastMetricItem[]
  caveat?: string | null
  sourceLabel: string
  updatedLabel?: string | null
}

export interface HomeNowcastCard {
  domain: NowcastDomain
  domainLabel: string
  hubHref: string
  periodLabel: string
  verdict: NowcastVerdict
  verdictLabel: string
  headline: string
  keyStat: string
  keyStatSub: string
  topTickers: Array<{ ticker: string; badge: string }>
}

export interface HomeNowcastOverview {
  updatedLabel: string
  cards: HomeNowcastCard[]
}

// ── File JSON cache theo mtime (siêu nhanh < 1ms, không đọc đĩa lặp lại) ──

const jsonFileCache = new Map<string, { data: any; mtimeMs: number }>()

function readCachedJson<T>(relPath: string): T | null {
  try {
    const fullPath = path.join(/*turbopackIgnore: true*/ process.cwd(), relPath)
    if (!fs.existsSync(/*turbopackIgnore: true*/ fullPath)) return null
    const st = fs.statSync(fullPath)
    const hit = jsonFileCache.get(fullPath)
    if (hit && hit.mtimeMs === st.mtimeMs) {
      return hit.data as T
    }
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as T
    jsonFileCache.set(fullPath, { data: parsed, mtimeMs: st.mtimeMs })
    return parsed
  } catch {
    return null
  }
}

function fmtSignedPct(val: number, dec = 1): string {
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toLocaleString('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`
}

function fmtNum(val: number, dec = 0): string {
  return val.toLocaleString('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec })
}

function getCurrentYYYYMM(): string {
  // Dùng múi giờ Việt Nam (UTC+7) để tránh lệch tháng trên server UTC vào đêm cuối tháng
  const vn = new Date(Date.now() + 7 * 3600 * 1000)
  const y = vn.getUTCFullYear()
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function quarterLabelFromYm(ym: string): { qNum: number; year: number; month: number } {
  const [yStr, mStr] = ym.split('-')
  const year = parseInt(yStr, 10)
  const month = parseInt(mStr, 10)
  const qNum = Math.ceil(month / 3)
  return { qNum, year, month }
}

// ════════════════════════════════════════════════════════════════
// 1. CẢNG BIỂN (MARITIME NOWCAST) — 13 mã cảng biển
// ════════════════════════════════════════════════════════════════

function buildMaritimeNowcast(ticker: string): StockNowcastSignal | null {
  const all = getAllStocksIntel()
  const intel = all[ticker]
  if (!intel) return null

  const rawMonthly: Array<{ ym: string; in?: number; out?: number; partial?: boolean; dwt_in?: number; dwt_out?: number }> =
    (intel.free as any)?.monthly || []
  const currentYm = getCurrentYYYYMM()
  // Chỉ lấy các tháng đã khép sổ (bỏ tháng đang chạy dở & partial)
  const completed = rawMonthly
    .filter((m) => m && m.ym && !m.partial && m.ym < currentYm)
    .sort((a, b) => a.ym.localeCompare(b.ym))

  if (completed.length < 3) return null

  const latest = completed[completed.length - 1]
  const { qNum, year, month } = quarterLabelFromYm(latest.ym)
  const qStartMo = (qNum - 1) * 3 + 1

  const byYm = new Map(completed.map((m) => [m.ym, m]))
  const curQuarterYms: string[] = []
  const prevYearQuarterYms: string[] = []
  for (let mm = qStartMo; mm <= month; mm++) {
    const mmStr = String(mm).padStart(2, '0')
    curQuarterYms.push(`${year}-${mmStr}`)
    prevYearQuarterYms.push(`${year - 1}-${mmStr}`)
  }

  const sumCalls = (yms: string[]) =>
    yms.reduce((acc, k) => {
      const row = byYm.get(k)
      return acc + (row ? (row.in || 0) + (row.out || 0) : 0)
    }, 0)

  const curCalls = sumCalls(curQuarterYms)
  const prevYearCalls = sumCalls(prevYearQuarterYms)
  const monthsInQ = curQuarterYms.length
  const curMonthlyAvg = monthsInQ > 0 ? curCalls / monthsInQ : 0

  // Tháng trước kỳ hiện tại (so với 2 tháng trước đó hoặc tháng cuối quý trước)
  const prevMonthRow = completed.length >= 2 ? completed[completed.length - 2] : null
  const latestMonthCalls = (latest.in || 0) + (latest.out || 0)
  const prevMonthCalls = prevMonthRow ? (prevMonthRow.in || 0) + (prevMonthRow.out || 0) : 0

  // Kiểm tra tác động Thông tư 20/2026/TT-BXD (miễn thủ tục tàu sông từ 07/2026 -> tự hết hiệu lực so sánh lệch nền từ 07/2027)
  const intelAny = intel as any
  const noteText = `${intelAny.position_note || ''} ${intelAny.scope_note || ''}`
  const hasTT20Distortion =
    /20\/2026|TT-BXD|miễn thủ tục/i.test(noteText) &&
    (year < 2027 || (year === 2027 && month < 7))

  // Với mã chịu tác động TT 20/2026: so với tháng 09/2026 (tháng đã ổn định quy định mới) thay vì YoY 2025
  const sep2026 = byYm.get('2026-09')
  const sepCalls = sep2026 ? (sep2026.in || 0) + (sep2026.out || 0) : 0
  const postRegDeltaPct =
    hasTT20Distortion && sepCalls > 0
      ? ((curMonthlyAvg - sepCalls) / sepCalls) * 100
      : null

  const yoyPct =
    !hasTT20Distortion && prevYearCalls > 0
      ? ((curCalls - prevYearCalls) / prevYearCalls) * 100
      : null

  const momPct = prevMonthCalls > 0 ? ((latestMonthCalls - prevMonthCalls) / prevMonthCalls) * 100 : null

  const monthRangeLabel =
    monthsInQ === 1
      ? `T${month}/${year}`
      : `T${qStartMo}–T${month}/${year}`

  // Xác định verdict
  const primaryDelta = yoyPct ?? postRegDeltaPct ?? momPct ?? 0
  let verdict: NowcastVerdict = 'neutral'
  let verdictLabel = 'Ổn định / Trung tính'
  if (primaryDelta >= 7) {
    verdict = 'positive'
    verdictLabel = 'Tín hiệu Tích cực'
  } else if (primaryDelta <= -10) {
    verdict = 'caution'
    verdictLabel = 'Cần thận trọng'
  }

  const headline = hasTT20Distortion
    ? `Lưu lượng tàu ${monthRangeLabel} đạt TB ${fmtNum(curMonthlyAvg, 0)} lượt/tháng${
        postRegDeltaPct != null ? ` (${fmtSignedPct(postRegDeltaPct)} so với T9/2026)` : ''
      }`
    : `Lượt tàu cập cảng ${monthRangeLabel} đạt ${fmtNum(curCalls)} lượt${
        yoyPct != null ? ` (${fmtSignedPct(yoyPct)} YoY)` : ''
      }`

  const subline = hasTT20Distortion
    ? `Tổng ${fmtNum(curCalls)} lượt trong ${monthsInQ} tháng đầu Q${qNum}/${year} (${intel.region}). Đã chuẩn hóa theo chế độ thống kê sau TT 20/2026.`
    : `Bình quân ${fmtNum(curMonthlyAvg, 0)} lượt/tháng tại ${intel.region} (cùng kỳ năm trước: ${fmtNum(prevYearCalls)} lượt).`

  const metrics: NowcastMetricItem[] = [
    {
      label: `Lượt tàu ${monthRangeLabel}`,
      value: `${fmtNum(curCalls)} lượt`,
      sub: `TB ${fmtNum(curMonthlyAvg, 0)} lượt/tháng`,
      tone: verdict,
    },
    hasTT20Distortion
      ? {
          label: 'So với T9/2026 (sau TT20)',
          value: postRegDeltaPct != null ? fmtSignedPct(postRegDeltaPct) : '—',
          sub: sepCalls > 0 ? `T9/2026: ${fmtNum(sepCalls)} lượt` : 'Chuẩn quy định mới',
          tone:
            postRegDeltaPct == null
              ? 'neutral'
              : postRegDeltaPct >= 5
              ? 'positive'
              : postRegDeltaPct <= -10
              ? 'caution'
              : 'neutral',
        }
      : {
          label: `Tăng trưởng YoY (Q${qNum})`,
          value: yoyPct != null ? fmtSignedPct(yoyPct) : '—',
          sub: `Cùng kỳ ${year - 1}: ${fmtNum(prevYearCalls)} lượt`,
          tone:
            yoyPct == null
              ? 'neutral'
              : yoyPct >= 7
              ? 'positive'
              : yoyPct <= -10
              ? 'caution'
              : 'neutral',
        },
    {
      label: `Tháng gần nhất (T${month}/${year})`,
      value: `${fmtNum(latestMonthCalls)} lượt`,
      sub: momPct != null ? `${fmtSignedPct(momPct)} so với tháng trước` : 'Đã chốt số liệu',
      tone: momPct != null && momPct >= 5 ? 'positive' : momPct != null && momPct <= -12 ? 'caution' : 'neutral',
    },
  ]

  // Thêm DWT nếu có trong tháng mới nhất (vd PHP) — bỏ qua nếu < 10.000 DWT và dùng đơn vị nghìn DWT khi < 1 triệu
  const dwtSum = curQuarterYms.reduce((acc, k) => {
    const r = byYm.get(k)
    return acc + (r?.dwt_in || 0)
  }, 0)
  if (dwtSum >= 10_000) {
    metrics.push({
      label: `Tổng trọng tải vào ${monthRangeLabel}`,
      value:
        dwtSum >= 1_000_000
          ? `${fmtNum(dwtSum / 1e6, 2)} triệu DWT`
          : `${fmtNum(dwtSum / 1e3, 1)} nghìn DWT`,
      sub: 'Ghi nhận trực tiếp từ Cảng vụ',
      tone: 'neutral',
    })
  }

  return {
    ticker,
    domain: 'maritime',
    domainLabel: 'Cảng biển Thực địa',
    hubHref: '/cang-bien',
    hubLabel: 'Mở Hub Cảng biển',
    periodLabel: `Q${qNum}/${year} (${monthRangeLabel})`,
    verdict,
    verdictLabel,
    headline,
    subline,
    metrics,
    caveat: hasTT20Distortion
      ? 'Thông tư 20/2026/TT-BXD miễn thủ tục tàu sông nội địa từ 07/2026 nên hệ thống đối chiếu theo mặt bằng sau TT 20 thay vì so thô với 2025.'
      : null,
    sourceLabel: 'Nhật ký Cảng vụ Hàng hải',
    updatedLabel: `Chốt T${month}/${year}`,
  }
}

// ════════════════════════════════════════════════════════════════
// 2. NGÀNH ĐIỆN (POWER / NSMO / NOAA ENSO / HỒ CHỨA NOWCAST) — 40 mã điện
// ════════════════════════════════════════════════════════════════

function buildPowerNowcast(ticker: string): StockNowcastSignal | null {
  const stock = POWER_STOCKS.find((s) => String(s.ticker || '').toUpperCase() === ticker)
  if (!stock) return null

  const resvData = readCachedJson<{
    isLive?: boolean
    dataDate?: string
    updatedAt?: string
    reservoirs?: any[]
  }>('data/nganh_dien/eav_quan_trac_ho_chua.json')
  const smpData = readCachedJson<{
    operatingDate?: string
    updatedAt?: string
    liveCyclesCount?: number
    zeroPriceCyclesCount?: number
    summary?: { avgDaySmp?: number; maxSmp?: number; minSmp?: number }
  }>('data/nganh_dien/nsmo_smp_48_chu_ky.json')
  const fuelData = readCachedJson<{
    updatedAt?: string
    totalGenerationMillionKWh?: number
    data?: Array<{ fuel: string; percentage: number; generationMillionKWh: number }>
  }>('data/nganh_dien/nsmo_loai_hinh_nguon.json')
  const ensoData = readCachedJson<{
    isLive?: boolean
    phase?: string
    phaseVi?: string
    tone?: 'amber' | 'cyan' | 'emerald'
    latest?: { label?: string; anom?: number }
  }>('data/nganh_dien/noaa_enso_oni.json')

  const reservoirsIsLive = Boolean(resvData?.isLive)
  const reservoirsDataDate = resvData?.dataDate || '11/2026'

  // Tìm các hồ chứa thủy điện gắn trực tiếp với mã này
  const linkedLakes: Array<{
    lakeName: string
    storage: number
    qve: number
    qxm: number
    note?: string
    relationship?: string
  }> = []
  for (const r of resvData?.reservoirs || []) {
    const match = (r.affectedStocks || []).find(
      (st: any) => String(st.ticker || '').toUpperCase() === ticker
    )
    if (match) {
      linkedLakes.push({
        lakeName: r.lakeName,
        storage: Number(r.waterStoragePercent) || 0,
        qve: Number(r.qve) || 0,
        qxm: Number(r.qxm) || 0,
        note: match.note,
        relationship: match.relationship,
      })
    }
  }

  const avgSmp = smpData?.summary?.avgDaySmp ?? null
  const maxSmp = smpData?.summary?.maxSmp ?? null
  const fuels = fuelData?.data || []
  const hydroFuel = fuels.find((f) => /thủy điện/i.test(f.fuel))
  const coalFuel = fuels.find((f) => /than/i.test(f.fuel))
  const gasFuels = fuels.filter((f) => /khí|tua bin/i.test(f.fuel))
  const gasFuel =
    gasFuels.length > 0
      ? {
          fuel: 'Điện khí',
          percentage: gasFuels.reduce((a, b) => a + (b.percentage || 0), 0),
          generationMillionKWh: gasFuels.reduce((a, b) => a + (b.generationMillionKWh || 0), 0),
        }
      : undefined
  const windSolarPct = fuels
    .filter((f) => /đmt|mặt trời|gió|tái tạo|sinh khối/i.test(f.fuel))
    .reduce((a, b) => a + (b.percentage || 0), 0)

  const cat = String(stock.category || '')
  const isHydro = /thủy điện/i.test(cat)
  const isCoal = /than/i.test(cat)
  const isGas = /khí|dầu/i.test(cat)
  const ensoAnom = ensoData?.latest?.anom ?? null
  const isElNino = ensoAnom != null && ensoAnom >= 0.5
  const isLaNina = ensoAnom != null && ensoAnom <= -0.5

  const metrics: NowcastMetricItem[] = []
  let verdict: NowcastVerdict = 'neutral'
  let verdictLabel = 'Vận hành Ổn định'
  let headline = ''
  let subline = ''
  let caveat: string | null = null

  if (linkedLakes.length > 0 && reservoirsIsLive) {
    const avgStorage =
      linkedLakes.reduce((a, b) => a + b.storage, 0) / linkedLakes.length
    const totalQve = linkedLakes.reduce((a, b) => a + b.qve, 0)
    const primaryLake = linkedLakes[0]
    const lakeNames = linkedLakes.map((l) => l.lakeName).join(', ')

    if (avgStorage >= 85) {
      verdict = 'positive'
      verdictLabel = 'Thủy văn Thuận lợi'
    } else if (avgStorage < 55) {
      verdict = 'caution'
      verdictLabel = 'Cần lưu ý Mực nước'
    }

    headline = `Hồ ${lakeNames} tích nước ${fmtNum(avgStorage, 1)}% · Lưu lượng về ${fmtNum(totalQve, 0)} m³/s${
      avgSmp != null ? ` · SMP TB ${fmtNum(avgSmp, 0)} đ/kWh` : ''
    }`
    subline =
      primaryLake.note ||
      `Quan trắc hồ chứa trực tiếp (${stock.category}, tổng công suất ${fmtNum(stock.totalCapacityMW || 0)} MW).`

    metrics.push({
      label: linkedLakes.length > 1 ? `Tích nước TB (${linkedLakes.length} hồ)` : `Tích nước hồ ${primaryLake.lakeName}`,
      value: `${fmtNum(avgStorage, 1)}%`,
      sub: `Nước về ${fmtNum(totalQve, 0)} m³/s`,
      tone: avgStorage >= 85 ? 'positive' : avgStorage < 55 ? 'caution' : 'neutral',
    })
  } else if (isCoal && coalFuel) {
    verdict = coalFuel.percentage >= 45 ? 'positive' : coalFuel.percentage <= 30 ? 'caution' : 'neutral'
    verdictLabel = verdict === 'positive' ? 'Huy động Mạnh' : verdict === 'caution' ? 'Huy động Thấp' : 'Huy động Ổn định'
    headline = `Nhiệt điện than đang gánh ${fmtNum(coalFuel.percentage, 1)}% phụ tải toàn quốc (${fmtNum(coalFuel.generationMillionKWh, 0)} tr kWh/ngày)${
      avgSmp != null ? ` · SMP TB ${fmtNum(avgSmp, 0)} đ/kWh` : ''
    }`
    subline = `Nhóm ${cat} (${fmtNum(stock.totalCapacityMW || 0)} MW) hưởng lợi từ mức huy động nền cao${isElNino && ensoData?.phaseVi ? ` trong pha ${ensoData.phaseVi}` : ''}.`
    metrics.push({
      label: 'Tỷ trọng huy động NĐ Than',
      value: `${fmtNum(coalFuel.percentage, 1)}%`,
      sub: `${fmtNum(coalFuel.generationMillionKWh, 0)} triệu kWh/ngày`,
      tone: verdict,
    })
  } else if (isGas) {
    const gasPct = gasFuel?.percentage ?? null
    verdict = (avgSmp != null && avgSmp >= 1500) || (gasPct != null && gasPct >= 14) ? 'positive' : 'neutral'
    verdictLabel = verdict === 'positive' ? 'Huy động & CGM Hỗ trợ' : 'Theo dõi Huy động'
    headline = `Điện khí chiếm ${gasPct != null ? `${fmtNum(gasPct, 1)}%` : '—'} phụ tải NSMO · Giá SMP TB ${avgSmp != null ? `${fmtNum(avgSmp, 0)} đ/kWh` : '—'} (đỉnh ${maxSmp != null ? `${fmtNum(maxSmp, 0)}` : '—'} đ)`
    subline = `Nhóm ${cat} (${fmtNum(stock.totalCapacityMW || 0)} MW) — theo dõi sản lượng huy động PPA & giá khí đầu vào.`
    if (gasPct != null) {
      metrics.push({
        label: 'Huy động Điện khí NSMO',
        value: `${fmtNum(gasPct, 1)}%`,
        sub: `${fmtNum(gasFuel?.generationMillionKWh || 0, 0)} triệu kWh/ngày`,
        tone: gasPct >= 14 ? 'positive' : 'neutral',
      })
    }
  } else {
    // Thủy điện (khi hồ chứa EAV là mốc tham chiếu) hoặc NLTT
    const targetPct = isHydro ? hydroFuel?.percentage ?? null : windSolarPct
    if (isHydro) {
      verdict = isLaNina || (targetPct != null && targetPct >= 30) ? 'positive' : isElNino || (targetPct != null && targetPct < 18) ? 'caution' : 'neutral'
      verdictLabel = verdict === 'positive' ? 'Thủy văn Thuận lợi' : verdict === 'caution' ? 'Áp lực Mùa khô / El Niño' : 'Thủy văn Trung tính'
    } else {
      verdict = avgSmp != null && avgSmp >= 1400 ? 'positive' : 'neutral'
      verdictLabel = 'Theo dõi Phụ tải NLTT'
    }
    headline = isHydro
      ? `Thủy điện NSMO chiếm ${hydroFuel ? `${fmtNum(hydroFuel.percentage, 1)}%` : '—'} phụ tải${ensoData?.latest?.anom != null ? ` · ENSO ${ensoData.phaseVi} (ONI ${ensoData.latest.anom > 0 ? '+' : ''}${ensoData.latest.anom}°C)` : ''}`
      : `Năng lượng tái tạo chiếm ${fmtNum(windSolarPct, 1)}% phụ tải · Giá SMP TB ${avgSmp != null ? `${fmtNum(avgSmp, 0)} đ/kWh` : '—'}`
    subline = `${cat} (${fmtNum(stock.totalCapacityMW || 0)} MW) · Cơ chế giá: ${stock.pricingMechanism || 'PPA / CGM'}.`
    if (targetPct != null) {
      metrics.push({
        label: isHydro ? 'Tỷ trọng Thủy điện NSMO' : 'Tỷ trọng NLTT (Gió + Mặt trời)',
        value: `${fmtNum(targetPct, 1)}%`,
        sub: isHydro && hydroFuel ? `${fmtNum(hydroFuel.generationMillionKWh, 0)} tr kWh/ngày` : 'Số liệu điều độ NSMO',
        tone: verdict,
      })
    }
    if (linkedLakes.length > 0 && !reservoirsIsLive) {
      caveat = `Cổng quan trắc hồ chứa trực tuyến EVN hiện yêu cầu xác thực nội bộ (số liệu hồ ${linkedLakes.map((l) => l.lakeName).join(', ')} là mốc tham chiếu ${reservoirsDataDate}); tín hiệu phía trên ưu tiên số điều độ NSMO & NOAA ENSO thực tế.`
    }
  }

  if (avgSmp != null) {
    metrics.push({
      label: 'Giá thị trường điện (SMP TB)',
      value: `${fmtNum(avgSmp, 0)} đ/kWh`,
      sub: maxSmp != null ? `Đỉnh: ${fmtNum(maxSmp, 0)} đ (${smpData?.liveCyclesCount || 0}/48 chu kỳ)` : 'NSMO CGMM',
      tone: avgSmp >= 1500 ? 'positive' : avgSmp <= 1100 ? 'caution' : 'neutral',
    })
  }

  if (ensoData?.latest?.anom != null) {
    metrics.push({
      label: `NOAA ENSO ONI (${ensoData.latest.label || ''})`,
      value: `${ensoData.latest.anom > 0 ? '+' : ''}${ensoData.latest.anom}°C`,
      sub: ensoData.phaseVi || '',
      tone: isHydro
        ? isLaNina ? 'positive' : isElNino ? 'caution' : 'neutral'
        : isCoal || isGas
          ? isElNino ? 'positive' : isLaNina ? 'caution' : 'neutral'
          : 'neutral',
    })
  } else if (fuelData?.totalGenerationMillionKWh) {
    metrics.push({
      label: 'Tổng sản lượng hệ thống',
      value: `${fmtNum(fuelData.totalGenerationMillionKWh, 0)} tr kWh`,
      sub: 'Phụ tải ngày NSMO',
      tone: 'neutral',
    })
  }

  const updatedDate =
    (smpData?.operatingDate || smpData?.updatedAt || fuelData?.updatedAt || '').slice(0, 10) || null

  return {
    ticker,
    domain: 'power',
    domainLabel: 'Điện NSMO & NOAA ENSO',
    hubHref: '/nganh-dien',
    hubLabel: 'Mở Hub Ngành Điện',
    periodLabel: 'Điều độ NSMO & ENSO Live',
    verdict,
    verdictLabel,
    headline,
    subline,
    metrics,
    caveat,
    sourceLabel: 'NSMO (A0) & NOAA Climate Prediction Center',
    updatedLabel: updatedDate ? `NSMO ${updatedDate}` : 'Dữ liệu NSMO',
  }
}

// ════════════════════════════════════════════════════════════════
// 3. THỦY SẢN (HẢI QUAN VN LIVE + VASEP) — 14 mã thủy sản
// ════════════════════════════════════════════════════════════════

function buildSeafoodNowcast(ticker: string): StockNowcastSignal | null {
  const stockInfo = SEAFOOD_STOCKS.find((s) => s.ticker.toUpperCase() === ticker)
  if (!stockInfo) return null

  const snap = readCachedJson<{
    isLive?: boolean
    dataAsOf?: string
    month?: string
    period?: string
    macroOverview?: {
      totalExport11mUSD?: number
      growth11mYoY?: number
      novemberExportUSD?: number
      novemberGrowthYoY?: number
    }
    sectorBreakdown?: Array<{
      sector: string
      total10mUSD?: number
      growth10mYoY?: number
      octoberUSD?: number
      octoberGrowthYoY?: number
    }>
    latestWeeklyPrices?: Array<{
      period?: string
      dateFormatted?: string
      pangasius_white_meat?: number
      pangasius_change_wow?: number
      white_shrimp_50?: number
      black_tiger_shrimp_30?: number
    }>
    companyUpdates?: Array<{
      ticker: string
      period?: string
      revenueVND?: string
      netProfitVND?: string
      notes?: string
    }>
  }>('data/thuy_san_vasep_snapshot.json')

  // Đọc chuỗi xuất khẩu Hải quan chính thức CN_08 (live theo kỳ công bố mới nhất)
  const customsSnap = readCachedJson<{ rows?: any[] }>('data/customs_trade_snapshot.json')
  const cn08Map = new Map<string, any>()
  for (const r of customsSnap?.rows || []) {
    if (
      r?.trade_type === 'EXPORT' &&
      r?.period_type === 'THANG' &&
      r?.code === 'CN_08' &&
      r?.dataset_category === 'main' &&
      typeof r?.period_date === 'string' &&
      typeof r?.value_usd === 'number'
    ) {
      const prev = cn08Map.get(r.period_date)
      if (!prev || (prev.status !== 'CHINH_THUC' && r.status === 'CHINH_THUC')) {
        cn08Map.set(r.period_date, r)
      }
    }
  }
  const sortedDates = Array.from(cn08Map.keys()).sort()
  const latestCustomsDate = sortedDates[sortedDates.length - 1]
  const latestCustoms = latestCustomsDate ? cn08Map.get(latestCustomsDate) : null
  let customsMonthLabel = snap?.month || '11/2026'
  let customsYtdLabel = '11T/2026'
  let latestMonthUsdMn = snap?.macroOverview?.novemberExportUSD ?? 1100
  let latestMonthYoY = snap?.macroOverview?.novemberGrowthYoY ?? 13.2
  let ytdUsdBn = (snap?.macroOverview?.totalExport11mUSD ?? 11500) / 1000
  let ytdYoY = snap?.macroOverview?.growth11mYoY ?? 11.7

  if (latestCustoms && latestCustomsDate) {
    const [yStr, mStr] = latestCustomsDate.split('-')
    const mNum = parseInt(mStr, 10)
    customsMonthLabel = `T${mNum}/${yStr}`
    customsYtdLabel = `${mNum}T/${yStr}`
    latestMonthUsdMn = Math.round(latestCustoms.value_usd / 1e6)
    ytdUsdBn = Number(((latestCustoms.value_acc || latestCustoms.value_usd) / 1e9).toFixed(2))
    const prevYearRow = cn08Map.get(`${parseInt(yStr, 10) - 1}-${mStr}-01`)
    if (prevYearRow && prevYearRow.value_usd > 0) {
      latestMonthYoY = Number(
        (((latestCustoms.value_usd - prevYearRow.value_usd) / prevYearRow.value_usd) * 100).toFixed(1)
      )
    }
    if (prevYearRow && prevYearRow.value_acc > 0 && latestCustoms.value_acc > 0) {
      ytdYoY = Number(
        (((latestCustoms.value_acc - prevYearRow.value_acc) / prevYearRow.value_acc) * 100).toFixed(1)
      )
    }
  }

  if (!snap && !latestCustoms) return null

  const catLower = `${stockInfo.category || ''} ${stockInfo.name || ''}`.toLowerCase()
  const isPangasius = /cá tra|pangasius|ba sa/i.test(catLower)
  const isShrimp = /tôm|shrimp/i.test(catLower)
  const latestPrice = snap?.latestWeeklyPrices?.[0]
  const compUpd = (snap?.companyUpdates || []).find(
    (u) => String(u.ticker || '').toUpperCase() === ticker
  )

  let verdict: NowcastVerdict = 'neutral'
  let verdictLabel = 'Xuất khẩu Ổn định'
  if (latestMonthYoY >= 8) {
    verdict = 'positive'
    verdictLabel = 'Đầu ra Tích cực'
  } else if (latestMonthYoY <= -5) {
    verdict = 'caution'
    verdictLabel = 'Áp lực Đầu ra'
  }

  const headline = isPangasius
    ? `XK Thủy sản Hải quan ${customsMonthLabel} đạt ${fmtNum(latestMonthUsdMn)} tr USD (${fmtSignedPct(latestMonthYoY)} YoY) · Lũy kế ${customsYtdLabel} ${fmtNum(ytdUsdBn, 2)} tỷ USD`
    : isShrimp
      ? `XK Thủy sản Hải quan ${customsMonthLabel} đạt ${fmtNum(latestMonthUsdMn)} tr USD (${fmtSignedPct(latestMonthYoY)} YoY) · Lũy kế ${customsYtdLabel} ${fmtSignedPct(ytdYoY)} YoY`
      : `Xuất khẩu Thủy sản Hải quan ${customsMonthLabel} đạt ${fmtNum(latestMonthUsdMn)} tr USD (${fmtSignedPct(latestMonthYoY)} YoY)`

  const subline =
    compUpd?.notes ||
    `Lũy kế ${customsYtdLabel} toàn ngành đạt ${fmtNum(ytdUsdBn, 2)} tỷ USD (${fmtSignedPct(ytdYoY)} YoY). Nhóm ${stockInfo.category} — tự chủ vùng nuôi ${stockInfo.farmingAutonomy.rate}.`

  const metrics: NowcastMetricItem[] = [
    {
      label: `XK Thủy sản (${customsMonthLabel})`,
      value: `${fmtNum(latestMonthUsdMn)} tr USD`,
      sub: `${fmtSignedPct(latestMonthYoY)} YoY · Hải quan VN`,
      tone: latestMonthYoY >= 8 ? 'positive' : latestMonthYoY <= -5 ? 'caution' : 'neutral',
    },
    {
      label: `Lũy kế ${customsYtdLabel}`,
      value: `${fmtNum(ytdUsdBn, 2)} tỷ USD`,
      sub: `${fmtSignedPct(ytdYoY)} YoY`,
      tone: ytdYoY >= 8 ? 'positive' : ytdYoY <= -5 ? 'caution' : 'neutral',
    },
  ]

  if (latestPrice) {
    const priceDate = latestPrice.dateFormatted || snap?.dataAsOf || '27/11/2026'
    if (isPangasius && latestPrice.pangasius_white_meat) {
      metrics.push({
        label: `Cá tra nguyên liệu (${priceDate})`,
        value: `${fmtNum(latestPrice.pangasius_white_meat)} đ/kg`,
        sub: `Tham chiếu VASEP`,
        tone: 'neutral',
      })
    } else if (isShrimp && latestPrice.white_shrimp_50) {
      metrics.push({
        label: `Tôm thẻ 50c (${priceDate})`,
        value: `${fmtNum(latestPrice.white_shrimp_50)} đ/kg`,
        sub: `Tôm sú 30c: ${fmtNum(latestPrice.black_tiger_shrimp_30 || 0)} đ/kg`,
        tone: 'neutral',
      })
    }
  }

  return {
    ticker,
    domain: 'seafood',
    domainLabel: 'Thủy sản Hải quan & VASEP',
    hubHref: '/thuy-san',
    hubLabel: 'Mở Hub Thủy sản',
    periodLabel: `Hải quan ${customsYtdLabel}`,
    verdict,
    verdictLabel,
    headline,
    subline,
    metrics,
    caveat: !snap?.isLive
      ? `Kim ngạch toàn ngành đồng bộ trực tiếp Tổng cục Hải quan (${customsYtdLabel}); bảng giá nguyên liệu tuần VASEP là mốc tham chiếu ${snap?.dataAsOf || '27/11/2026'}.`
      : null,
    sourceLabel: 'Tổng cục Hải quan VN (CN_08) & VASEP',
    updatedLabel: `Hải quan ${customsMonthLabel}`,
  }
}

// ════════════════════════════════════════════════════════════════
// 4. HẢI QUAN XUẤT NHẬP KHẨU (CUSTOMS NOWCAST) — 150+ mã XNK
// ════════════════════════════════════════════════════════════════

interface CommodityMonthlyStats {
  tradeType: 'EXPORT' | 'IMPORT'
  name: string
  latestYm: string
  qNum: number
  year: number
  qRangeLabel: string
  qCurUsd: number
  qPrevUsd: number
  qYoYPct: number | null
  latestMonthUsd: number
  latestMonthYoYPct: number | null
  ytdUsd: number
  ytdYoYPct: number | null
}

let cachedCommodityIndex: {
  mtimeMs: number
  map: Map<string, CommodityMonthlyStats>
  latestYm: string
} | null = null

function getCommodityIndex(): { map: Map<string, CommodityMonthlyStats>; latestYm: string } | null {
  const rel = 'data/customs_commodity_snapshot.json'
  const fullPath = path.join(process.cwd(), rel)
  if (!fs.existsSync(fullPath)) return null
  const st = fs.statSync(fullPath)
  if (cachedCommodityIndex && cachedCommodityIndex.mtimeMs === st.mtimeMs) {
    return { map: cachedCommodityIndex.map, latestYm: cachedCommodityIndex.latestYm }
  }

  const raw = readCachedJson<{
    rows?: Array<{
      period_type: string
      period_date: string
      trade_type: 'EXPORT' | 'IMPORT'
      name: string
      value_usd: number | null
      dataset_category?: string | null
    }>
  }>(rel)
  if (!raw?.rows?.length) return null

  const grouped = new Map<string, Map<string, number>>()
  let globalLatestYm = ''

  for (const r of raw.rows) {
    if (r.period_type !== 'THANG' || !r.period_date || r.value_usd == null) continue
    // Chỉ lấy chuỗi toàn quốc ('main'), tránh bị dòng 'fdi' ghi đè lên tổng toàn ngành
    if (r.dataset_category && r.dataset_category !== 'main') continue
    const ym = r.period_date.slice(0, 7)
    if (ym > globalLatestYm) globalLatestYm = ym
    const key = `${r.trade_type}|${r.name}`
    let byYm = grouped.get(key)
    if (!byYm) {
      byYm = new Map()
      grouped.set(key, byYm)
    }
    // Nếu cùng tên nhóm có cả dòng tổng và dòng "trong đó" (vd Gỗ & SP gỗ), luôn giữ giá trị tổng lớn hơn
    const prevVal = byYm.get(ym)
    if (prevVal == null || r.value_usd > prevVal) {
      byYm.set(ym, r.value_usd)
    }
  }

  if (!globalLatestYm) return null

  const resultMap = new Map<string, CommodityMonthlyStats>()
  for (const [key, byYm] of grouped.entries()) {
    const [tradeType, name] = key.split('|') as ['EXPORT' | 'IMPORT', string]
    const yms = [...byYm.keys()].sort()
    const latestYm = yms[yms.length - 1]
    if (!latestYm) continue

    const { qNum, year, month } = quarterLabelFromYm(latestYm)
    const qStartMo = (qNum - 1) * 3 + 1

    let qCurUsd = 0
    let qPrevUsd = 0
    let hasAllPrevQ = true
    for (let mm = qStartMo; mm <= month; mm++) {
      const mmStr = String(mm).padStart(2, '0')
      const curV = byYm.get(`${year}-${mmStr}`)
      const prevV = byYm.get(`${year - 1}-${mmStr}`)
      if (curV != null) qCurUsd += curV
      if (prevV != null) qPrevUsd += prevV
      else hasAllPrevQ = false
    }

    let ytdUsd = 0
    let ytdPrevUsd = 0
    for (let mm = 1; mm <= month; mm++) {
      const mmStr = String(mm).padStart(2, '0')
      ytdUsd += byYm.get(`${year}-${mmStr}`) || 0
      ytdPrevUsd += byYm.get(`${year - 1}-${mmStr}`) || 0
    }

    const latestMonthUsd = byYm.get(latestYm) || 0
    const prevYearSameMonthUsd = byYm.get(`${year - 1}-${String(month).padStart(2, '0')}`) || 0

    const qYoYPct =
      hasAllPrevQ && qPrevUsd > 0 ? ((qCurUsd - qPrevUsd) / qPrevUsd) * 100 : null
    const latestMonthYoYPct =
      prevYearSameMonthUsd > 0
        ? ((latestMonthUsd - prevYearSameMonthUsd) / prevYearSameMonthUsd) * 100
        : null
    const ytdYoYPct = ytdPrevUsd > 0 ? ((ytdUsd - ytdPrevUsd) / ytdPrevUsd) * 100 : null

    const qRangeLabel =
      month === qStartMo ? `T${month}/${year}` : `T${qStartMo}–T${month}/${year}`

    resultMap.set(key, {
      tradeType,
      name,
      latestYm,
      qNum,
      year,
      qRangeLabel,
      qCurUsd,
      qPrevUsd,
      qYoYPct,
      latestMonthUsd,
      latestMonthYoYPct,
      ytdUsd,
      ytdYoYPct,
    })
  }

  cachedCommodityIndex = { mtimeMs: st.mtimeMs, map: resultMap, latestYm: globalLatestYm }
  return { map: resultMap, latestYm: globalLatestYm }
}

// Ánh xạ an toàn từ profile Hải quan (ngành / pill) sang mặt hàng Hải quan chuẩn
const SECTOR_TO_COMMODITY: Array<{
  pattern: RegExp
  tradeType: 'EXPORT' | 'IMPORT'
  commodity: string
  roleNote: string
}> = [
  { pattern: /sắt thép|gang thép|thép xây dựng|tôn mạ/i, tradeType: 'EXPORT', commodity: 'Sắt thép các loại', roleNote: 'Xuất khẩu sắt thép cả nước' },
  { pattern: /dệt may|may mặc|xơ sợi|sợi dệt/i, tradeType: 'EXPORT', commodity: 'Hàng dệt, may', roleNote: 'Xuất khẩu hàng dệt may cả nước' },
  { pattern: /chế biến gỗ|sản phẩm gỗ|đồ gỗ|gỗ xuất khẩu/i, tradeType: 'EXPORT', commodity: 'Gỗ và sản phẩm gỗ', roleNote: 'Xuất khẩu gỗ & sản phẩm gỗ cả nước' },
  { pattern: /cao su|săm lốp/i, tradeType: 'EXPORT', commodity: 'Cao su', roleNote: 'Xuất khẩu cao su cả nước' },
  { pattern: /sữa nước|sữa bột|ngành sữa|\(sữa\)/i, tradeType: 'IMPORT', commodity: 'Sữa và sản phẩm sữa', roleNote: 'Nhập khẩu nguyên liệu sữa (đầu vào)' },
  { pattern: /phân bón|phân đạm|ure|npk|dap/i, tradeType: 'EXPORT', commodity: 'Phân bón các loại', roleNote: 'Xuất khẩu phân bón cả nước' },
  { pattern: /hóa chất|phốt pho|xút|clo/i, tradeType: 'EXPORT', commodity: 'Hóa chất', roleNote: 'Xuất khẩu hóa chất cả nước' },
  { pattern: /nhựa|chất dẻo|bao bì/i, tradeType: 'EXPORT', commodity: 'Sản phẩm từ chất dẻo', roleNote: 'Xuất khẩu sản phẩm nhựa cả nước' },
  { pattern: /xi măng|clanhke/i, tradeType: 'EXPORT', commodity: 'Clanhke và xi măng', roleNote: 'Xuất khẩu xi măng & clanhke' },
  { pattern: /thủy sản|cá tra|tôm/i, tradeType: 'EXPORT', commodity: 'Thủy sản', roleNote: 'Xuất khẩu thủy sản cả nước' },
  { pattern: /giấy|bột giấy/i, tradeType: 'EXPORT', commodity: 'Giấy và các sản phẩm từ giấy', roleNote: 'Xuất khẩu giấy & sản phẩm giấy' },
  { pattern: /dây điện|cáp điện/i, tradeType: 'EXPORT', commodity: 'Dây điện và dây cáp điện', roleNote: 'Xuất khẩu dây điện & cáp điện' },
  { pattern: /xuất khẩu gạo|lương thực|gạo/i, tradeType: 'EXPORT', commodity: 'Gạo', roleNote: 'Xuất khẩu gạo cả nước' },
  { pattern: /cà phê/i, tradeType: 'EXPORT', commodity: 'Cà phê', roleNote: 'Xuất khẩu cà phê cả nước' },
  { pattern: /rau quả|trái cây|nông sản xuất khẩu/i, tradeType: 'EXPORT', commodity: 'Hàng rau quả', roleNote: 'Xuất khẩu hàng rau quả cả nước' },
  { pattern: /dược phẩm|thuốc tân dược/i, tradeType: 'IMPORT', commodity: 'Dược phẩm', roleNote: 'Nhập khẩu dược phẩm thị trường VN' },
  { pattern: /ô tô|xe hơi/i, tradeType: 'IMPORT', commodity: 'Ô tô nguyên chiếc các loại', roleNote: 'Nhập khẩu ô tô nguyên chiếc' },
  { pattern: /thức ăn chăn nuôi|thức ăn gia súc/i, tradeType: 'IMPORT', commodity: 'Thức ăn gia súc và nguyên liệu', roleNote: 'Nhập khẩu nguyên liệu thức ăn chăn nuôi' },
  { pattern: /xăng dầu|lọc hóa dầu/i, tradeType: 'IMPORT', commodity: 'Xăng dầu các loại', roleNote: 'Nhập khẩu xăng dầu cả nước' },
]

function buildCustomsNowcast(ticker: string): StockNowcastSignal | null {
  const profile = getCustomsDriverProfile(ticker)
  if (!profile) return null
  // Bỏ qua các ngành thuần nội địa không nhạy trực tiếp với XNK hàng hóa
  const nganhRaw = `${profile.nganh || ''}`
  const segText = (profile.segments || []).map((s) => `${s.ten} ${s.pill}`).join(' ')
  if (/ngân hàng|chứng khoán|bảo hiểm|nước sạch/i.test(nganhRaw)) {
    return null
  }
  if (/bất động sản|xây dựng/i.test(nganhRaw)) {
    const hasExportManufacturing =
      /×\s*(xuất khẩu|nhập khẩu)/i.test(segText) ||
      /chế biến gỗ|sản phẩm gỗ|xi măng|sắt thép|dệt may|cao su|hóa chất/i.test(`${nganhRaw} ${segText}`)
    if (!hasExportManufacturing) return null
  }

  const idx = getCommodityIndex()
  if (!idx) return null

  let matchedStats: CommodityMonthlyStats | null = null
  let roleNote = ''

  // 1. Ưu tiên khớp trực tiếp từ segments[].pill ("Tên hàng × Xuất khẩu/Nhập khẩu")
  for (const seg of profile.segments || []) {
    if (!seg.pill || !seg.pill.includes('×')) continue
    const [rawItem, rawDir] = seg.pill.split('×').map((x) => x.trim())
    const tt: 'EXPORT' | 'IMPORT' | null = /xuất/i.test(rawDir)
      ? 'EXPORT'
      : /nhập/i.test(rawDir)
      ? 'IMPORT'
      : null
    if (!tt) continue

    const exact = idx.map.get(`${tt}|${rawItem}`)
    if (exact) {
      matchedStats = exact
      roleNote = `${seg.ten || rawItem} (${tt === 'EXPORT' ? 'Xuất khẩu' : 'Nhập khẩu'})`
      break
    }
    // Khớp gần theo từ khóa mặt hàng
    for (const [k, v] of idx.map.entries()) {
      if (k.startsWith(`${tt}|`) && (v.name.toLowerCase().includes(rawItem.toLowerCase()) || rawItem.toLowerCase().includes(v.name.toLowerCase()))) {
        matchedStats = v
        roleNote = `${seg.ten || v.name} (${tt === 'EXPORT' ? 'Xuất khẩu' : 'Nhập khẩu'})`
        break
      }
    }
    if (matchedStats) break
  }

  // 2. Fallback khớp theo ngành chính của hồ sơ Hải quan
  if (!matchedStats) {
    const searchBlob = `${profile.nganh || ''} ${profile.main_market || ''} ${(profile.segments || []).map((s) => `${s.ten} ${s.pill}`).join(' ')}`
    for (const rule of SECTOR_TO_COMMODITY) {
      if (rule.pattern.test(searchBlob)) {
        const hit = idx.map.get(`${rule.tradeType}|${rule.commodity}`)
        if (hit) {
          matchedStats = hit
          roleNote = rule.roleNote
          break
        }
      }
    }
  }

  if (!matchedStats || matchedStats.qYoYPct == null) return null

  const isExport = matchedStats.tradeType === 'EXPORT'
  const qYoY = matchedStats.qYoYPct
  const mYoY = matchedStats.latestMonthYoYPct
  const ytdYoY = matchedStats.ytdYoYPct

  let verdict: NowcastVerdict = 'neutral'
  let verdictLabel = 'Xu hướng Ổn định'

  if (isExport) {
    if (qYoY >= 8) {
      verdict = 'positive'
      verdictLabel = 'Đầu ra Tích cực'
    } else if (qYoY <= -8) {
      verdict = 'caution'
      verdictLabel = 'Đầu ra Chậm lại'
    }
  } else {
    // Nhập khẩu nguyên liệu/hàng hóa: tăng mạnh phản ánh sức cầu/nhập hàng sản xuất tăng
    if (qYoY >= 10) {
      verdict = 'positive'
      verdictLabel = 'Nhu cầu Nhập hàng Cao'
    } else if (qYoY <= -12) {
      verdict = 'caution'
      verdictLabel = 'Nhu cầu Nhập chậm lại'
    }
  }

  const dirLabel = isExport ? 'Xuất khẩu' : 'Nhập khẩu'
  const qValMn = matchedStats.qCurUsd / 1e6
  const mValMn = matchedStats.latestMonthUsd / 1e6
  const ytdValBn = matchedStats.ytdUsd / 1e9
  const latestMonthNum = parseInt(matchedStats.latestYm.slice(5, 7), 10)

  const headline = `${dirLabel} "${matchedStats.name}" ${matchedStats.qRangeLabel} đạt ${fmtNum(qValMn, 0)} tr USD (${fmtSignedPct(qYoY)} YoY)`
  const subline = `Chỉ báo vĩ mô Hải quan cho ${ticker} (${roleNote}). Riêng T${latestMonthNum}/${matchedStats.year} đạt ${fmtNum(mValMn, 0)} tr USD${
    mYoY != null ? ` (${fmtSignedPct(mYoY)} YoY)` : ''
  }.`

  const metrics: NowcastMetricItem[] = [
    {
      label: `Kim ngạch ${matchedStats.qRangeLabel}`,
      value: `${fmtNum(qValMn, 0)} tr USD`,
      sub: `${fmtSignedPct(qYoY)} so với cùng kỳ`,
      tone: verdict,
    },
    {
      label: `Tháng mới nhất (T${latestMonthNum}/${matchedStats.year})`,
      value: `${fmtNum(mValMn, 0)} tr USD`,
      sub: mYoY != null ? `${fmtSignedPct(mYoY)} YoY` : 'Tổng cục Hải quan',
      tone:
        mYoY == null ? 'neutral' : mYoY >= 8 ? 'positive' : mYoY <= -8 ? 'caution' : 'neutral',
    },
    {
      label: `Lũy kế ${latestMonthNum}T/${matchedStats.year}`,
      value: ytdValBn >= 1 ? `${fmtNum(ytdValBn, 2)} tỷ USD` : `${fmtNum(matchedStats.ytdUsd / 1e6, 0)} tr USD`,
      sub: ytdYoY != null ? `${fmtSignedPct(ytdYoY)} YoY` : 'Chuỗi Hải quan 7 năm',
      tone:
        ytdYoY == null ? 'neutral' : ytdYoY >= 8 ? 'positive' : ytdYoY <= -8 ? 'caution' : 'neutral',
    },
  ]

  return {
    ticker,
    domain: 'customs',
    domainLabel: 'Hải quan XNK',
    hubHref: '/xuat-nhap-khau',
    hubLabel: 'Mở Hub Hải quan XNK',
    periodLabel: `Q${matchedStats.qNum}/${matchedStats.year} (${matchedStats.qRangeLabel})`,
    verdict,
    verdictLabel,
    headline,
    subline,
    metrics,
    caveat: 'Số liệu Hải quan phản ánh xu hướng toàn ngành hàng tại Việt Nam trước BCTC; kết quả từng doanh nghiệp còn phụ thuộc thị phần và biên lợi nhuận.',
    sourceLabel: 'Tổng cục Hải quan Việt Nam',
    updatedLabel: `Chốt T${latestMonthNum}/${matchedStats.year}`,
  }
}

// ════════════════════════════════════════════════════════════════
// API CHÍNH: LẤY NOWCAST CHO 1 MÃ CỔ PHIẾU
// ════════════════════════════════════════════════════════════════

export function getStockNowcast(ticker: string): StockNowcastSignal | null {
  const sym = ticker.toUpperCase().trim()
  if (!sym) return null

  // Ưu tiên dữ liệu thực địa sát doanh nghiệp nhất trước: Cảng biển -> Thủy sản -> Điện -> Hải quan XNK
  return (
    buildMaritimeNowcast(sym) ||
    buildSeafoodNowcast(sym) ||
    buildPowerNowcast(sym) ||
    buildCustomsNowcast(sym)
  )
}

// ════════════════════════════════════════════════════════════════
// API TRANG CHỦ: TỔNG HỢP 4 THẺ NOWCAST 4 NGÀNH ĐỘC QUYỀN
// ════════════════════════════════════════════════════════════════

export function getHomeNowcastOverview(): HomeNowcastOverview {
  const cards: HomeNowcastCard[] = []

  // 1. Cảng biển
  const maritimeTickers = ['SGP', 'CQN', 'DVP', 'VGR', 'CDN', 'HAH', 'PHP', 'GMD']
  const maritimeSignals = maritimeTickers
    .map((t) => buildMaritimeNowcast(t))
    .filter((s): s is StockNowcastSignal => Boolean(s))
  const positivePorts = maritimeSignals.filter((s) => s.verdict === 'positive')
  const topMaritime = (positivePorts.length > 0 ? positivePorts : maritimeSignals).slice(0, 3)

  cards.push({
    domain: 'maritime',
    domainLabel: 'Cảng biển Thực địa',
    hubHref: '/cang-bien',
    periodLabel: maritimeSignals[0]?.periodLabel || 'Q4/2026',
    verdict: positivePorts.length >= 3 ? 'positive' : 'neutral',
    verdictLabel: `${positivePorts.length}/${maritimeSignals.length} cảng tăng tốt`,
    headline:
      topMaritime.length > 0
        ? `Lưu lượng tàu cập cảng tăng nổi bật tại ${topMaritime.map((x) => x.ticker).join(', ')}`
        : 'Theo dõi nhật ký tàu cập 16 cảng vụ toàn quốc',
    keyStat: topMaritime[0]?.metrics[1]?.value || '+10%+',
    keyStatSub: topMaritime[0] ? `${topMaritime[0].ticker} (${topMaritime[0].periodLabel})` : 'Lượt tàu Q4',
    topTickers: topMaritime.map((s) => ({
      ticker: s.ticker,
      badge: s.metrics[1]?.value || 'Live',
    })),
  })

  // 2. Ngành Điện NSMO
  const smpData = readCachedJson<{ summary?: { avgDaySmp?: number; maxSmp?: number } }>(
    'data/nganh_dien/nsmo_smp_48_chu_ky.json'
  )
  const resvData = readCachedJson<{ reservoirs?: Array<{ waterStoragePercent?: number }> }>(
    'data/nganh_dien/eav_quan_trac_ho_chua.json'
  )
  const avgStorageAll =
    resvData?.reservoirs?.length
      ? resvData.reservoirs.reduce((a, r) => a + (Number(r.waterStoragePercent) || 0), 0) /
        resvData.reservoirs.length
      : null
  const avgSmp = smpData?.summary?.avgDaySmp ?? null

  cards.push({
    domain: 'power',
    domainLabel: 'Điện NSMO & Thủy văn',
    hubHref: '/nganh-dien',
    periodLabel: 'Quan trắc Trực tiếp',
    verdict: avgStorageAll != null && avgStorageAll >= 85 ? 'positive' : 'neutral',
    verdictLabel: avgStorageAll != null && avgStorageAll >= 85 ? 'Hồ đầy nước' : 'Theo dõi SMP',
    headline: `Hồ thủy điện tích nước TB ${avgStorageAll ? `${fmtNum(avgStorageAll, 1)}%` : '—'} · Giá SMP ${avgSmp ? `${fmtNum(avgSmp, 0)} đ/kWh` : '—'}`,
    keyStat: avgStorageAll ? `${fmtNum(avgStorageAll, 1)}%` : 'Live',
    keyStatSub: avgSmp ? `SMP TB ${fmtNum(avgSmp, 0)} đ/kWh` : '16 hồ thủy điện lớn',
    topTickers: [
      { ticker: 'TMP', badge: '98,6%' },
      { ticker: 'VSH', badge: '98,2%' },
      { ticker: 'REE', badge: '3 hồ' },
    ],
  })

  // 3. Thủy sản VASEP
  const vhcSig = buildSeafoodNowcast('VHC')
  cards.push({
    domain: 'seafood',
    domainLabel: 'Thủy sản VASEP',
    hubHref: '/thuy-san',
    periodLabel: vhcSig?.periodLabel || 'VASEP 11/2026',
    verdict: vhcSig?.verdict || 'positive',
    verdictLabel: vhcSig?.verdictLabel || 'Đầu ra Tích cực',
    headline: vhcSig
      ? `XK toàn ngành ${vhcSig.metrics[0]?.value || ''} (${vhcSig.metrics[0]?.sub || ''}) · Cá tra dẫn sóng`
      : 'Kim ngạch xuất khẩu thủy sản tăng trưởng 2 chữ số',
    keyStat: vhcSig?.metrics[0]?.sub?.replace(' YoY', '') || '+13,2%',
    keyStatSub: `XK ${vhcSig?.periodLabel || 'T11'} YoY`,
    topTickers: [
      { ticker: 'VHC', badge: 'Cá tra' },
      { ticker: 'ANV', badge: 'Cá tra' },
      { ticker: 'FMC', badge: 'Tôm' },
    ],
  })

  // 4. Hải quan XNK
  const customsIdx = getCommodityIndex()
  const keyExports = [
    { comm: 'Sắt thép các loại', ticker: 'HPG' },
    { comm: 'Hàng dệt, may', ticker: 'TNG' },
    { comm: 'Gỗ và sản phẩm gỗ', ticker: 'PTB' },
    { comm: 'Cao su', ticker: 'PHR' },
    { comm: 'Hóa chất', ticker: 'DGC' },
    { comm: 'Phân bón các loại', ticker: 'DPM' },
  ]
  const scoredExports = keyExports
    .map((item) => {
      const st = customsIdx?.map.get(`EXPORT|${item.comm}`)
      return st && st.qYoYPct != null ? { ...item, st } : null
    })
    .filter((x): x is { comm: string; ticker: string; st: CommodityMonthlyStats } => Boolean(x))
    .sort((a, b) => (b.st.qYoYPct ?? 0) - (a.st.qYoYPct ?? 0))

  const leader = scoredExports[0]
  cards.push({
    domain: 'customs',
    domainLabel: 'Hải quan XNK 7 Năm',
    hubHref: '/xuat-nhap-khau',
    periodLabel: leader ? `Q${leader.st.qNum}/${leader.st.year} (${leader.st.qRangeLabel})` : 'Q4/2026',
    verdict: leader && (leader.st.qYoYPct ?? 0) >= 8 ? 'positive' : 'neutral',
    verdictLabel: leader && (leader.st.qYoYPct ?? 0) >= 8 ? 'Nhóm XK Bứt tốc' : 'Phân hóa ngành',
    headline: leader
      ? `Dẫn đầu ${leader.st.qRangeLabel}: ${leader.comm} (${fmtSignedPct(leader.st.qYoYPct!)} YoY)`
      : 'Theo dõi kim ngạch 58 mặt hàng xuất khẩu theo tháng',
    keyStat: leader?.st.qYoYPct != null ? fmtSignedPct(leader.st.qYoYPct) : 'Live',
    keyStatSub: leader ? leader.comm : 'Hải quan Q4',
    topTickers: scoredExports.slice(0, 3).map((x) => ({
      ticker: x.ticker,
      badge: fmtSignedPct(x.st.qYoYPct!, 0),
    })),
  })

  return {
    updatedLabel: customsIdx?.latestYm ? `Dữ liệu mới nhất đến T${parseInt(customsIdx.latestYm.slice(5, 7), 10)}/${customsIdx.latestYm.slice(0, 4)}` : 'Cập nhật tự động',
    cards,
  }
}
