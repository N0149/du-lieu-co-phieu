// ─────────────────────────────────────────────────────────────────────────────
// lib/mcp/customs-tools.ts
// Tra cứu Xuất nhập khẩu Hải quan (TCHQ) đầy đủ như web /xuat-nhap-khau
// nhưng khoanh vùng thông minh theo câu hỏi để tối ưu token & tốc độ (< 10ms):
//   - Cán cân XNK tách rõ Tổng thể / Khối FDI / Khu vực Trong nước (THANG, QUY, NAM, KY_1/2)
//   - 92 mặt hàng chính + 66 mặt hàng khối FDI: Trị giá USD, % YoY, % MoM, Lũy kế YTD,
//     Sản lượng (quantity) & Đơn giá xuất/nhập bình quân (USD/ĐVT)
//   - 64 Tỉnh/Thành phố (lazy-load & cache theo mtime khi hỏi địa phương)
//   - 644 hồ sơ chuỗi giá trị DN (customs_driver_profiles.json) + 57+ mã Tier A
//     tự động nối thẳng bảng số liệu Hải quan thực tế của mặt hàng gắn với mã đó
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'node:fs'
import path from 'node:path'
import { getCustomsDriverProfile, getAllDriverProfiles } from '@/lib/customs-profiles'
import {
  TIER_A_STOCKS,
  TIER_A_GROUPS,
  getStocksForCustomsCommodity,
} from '@/lib/tier-a-stocks'

export type CustomsTimeFrame = 'monthly' | 'quarterly' | 'yearly'
export type CustomsValueType = 'value' | 'yoy' | 'qoq' | 'both'

export interface CustomsQueryOptions {
  symbol?: string
  query?: string
  timeFrame?: CustomsTimeFrame
  valueType?: CustomsValueType
  subMetric?: string
  periods?: number
}

interface TradeBalancePoint {
  period_type: 'KY_1' | 'KY_2' | 'THANG' | 'QUY'
  period_date: string
  label: string
  export: number
  import: number
  balance: number
  export_fdi: number
  import_fdi: number
  balance_fdi: number
  export_domestic: number
  import_domestic: number
  balance_domestic: number
}

interface RawCustomsRow {
  period_type: 'KY_1' | 'KY_2' | 'THANG' | 'QUY'
  period_date: string
  trade_type: 'EXPORT' | 'IMPORT'
  dim_kind?: string
  name: string
  unit?: string | null
  quantity?: number | null
  value_usd?: number | null
  quantity_acc?: number | null
  value_acc?: number | null
  category?: string | null
  dataset_category?: 'main' | 'fdi' | 'province' | 'transport' | 'matrix'
}

interface IndexedSeries {
  name: string
  normName: string
  unit: string | null
  category: string | null
  datasetCategory: 'main' | 'fdi' | 'province'
  // period_type -> trade_type -> date (YYYY-MM-DD) -> RawCustomsRow
  byPeriodType: Record<string, { EXPORT: Map<string, RawCustomsRow>; IMPORT: Map<string, RawCustomsRow> }>
}

interface CommodityCache {
  mtime: number
  mainMap: Map<string, IndexedSeries>
  fdiMap: Map<string, IndexedSeries>
  latestMonthDate: string
  latestHalfMonth: { date: string; type: 'KY_1' | 'KY_2' } | null
}

interface ProvinceCache {
  mtime: number
  provinceMap: Map<string, IndexedSeries>
  latestMonthDate: string
}

interface BalanceCache {
  mtime: number
  points: TradeBalancePoint[]
}

let balanceCache: BalanceCache | null = null
let commodityCache: CommodityCache | null = null
let provinceCache: ProvinceCache | null = null

const DATA_DIR = path.join(process.cwd(), 'data')

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripHtml(text: string): string {
  return String(text || '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function fmtUsdMil(usd: number | null | undefined): string {
  if (usd == null || Number.isNaN(usd)) return '—'
  const mil = usd / 1e6
  const abs = Math.abs(mil)
  const decimals = abs >= 1000 ? 0 : abs >= 10 ? 1 : 2
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(mil)
}

function fmtUsdBil(usd: number | null | undefined, signed = false): string {
  if (usd == null || Number.isNaN(usd)) return '—'
  const bil = usd / 1e9
  const sign = signed && bil > 0 ? '+' : ''
  return `${sign}${new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(bil)}`
}

function fmtQty(qty: number | null | undefined): string {
  if (qty == null || Number.isNaN(qty)) return '—'
  const abs = Math.abs(qty)
  if (abs >= 1e6) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(qty / 1e6)}M`
  }
  if (abs >= 1e4) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(qty / 1e3)}k`
  }
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(qty)
}

function fmtPct(pct: number | null | undefined): string {
  if (pct == null || Number.isNaN(pct)) return '—'
  const sign = pct > 0 ? '+' : ''
  const decimals = Math.abs(pct) < 10 ? 1 : 1
  return `${sign}${new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(pct)}%`
}

function calcPct(curr: number | null | undefined, prev: number | null | undefined): number | null {
  if (curr == null || prev == null || prev === 0) return null
  return ((curr - prev) / Math.abs(prev)) * 100
}

function fmtDateLabel(date: string, pType: string): string {
  const [y, m] = date.split('-')
  if (!y || !m) return date
  if (pType === 'KY_1') return `K1 T${m}/${y}`
  if (pType === 'KY_2') return `K2 T${m}/${y}`
  if (pType === 'QUY') {
    const q = Math.floor((Number(m) - 1) / 3) + 1
    return `Q${q}/${y}`
  }
  return `T${m}/${y}`
}

function loadTradeBalance(): TradeBalancePoint[] {
  const fp = path.join(DATA_DIR, 'customs_trade_balance.json')
  if (!fs.existsSync(fp)) return []
  const mtime = fs.statSync(fp).mtimeMs
  if (balanceCache && balanceCache.mtime === mtime) return balanceCache.points
  const points = JSON.parse(fs.readFileSync(fp, 'utf-8')) as TradeBalancePoint[]
  balanceCache = { mtime, points }
  return points
}

function addToSeriesMap(
  targetMap: Map<string, IndexedSeries>,
  r: RawCustomsRow,
  cat: 'main' | 'fdi' | 'province'
) {
  const name = r.name?.trim()
  if (!name) return
  let s = targetMap.get(name)
  if (!s) {
    s = {
      name,
      normName: normalizeVi(name),
      unit: r.unit ?? null,
      category: r.category ?? null,
      datasetCategory: cat,
      byPeriodType: {},
    }
    targetMap.set(name, s)
  }
  if (!s.unit && r.unit) s.unit = r.unit
  if (!s.category && r.category) s.category = r.category

  const pt = r.period_type
  if (!s.byPeriodType[pt]) {
    s.byPeriodType[pt] = { EXPORT: new Map(), IMPORT: new Map() }
  }
  const dirMap = r.trade_type === 'EXPORT' ? s.byPeriodType[pt].EXPORT : s.byPeriodType[pt].IMPORT
  dirMap.set(r.period_date, r)
}

function loadCommodityCache(): CommodityCache | null {
  const commPath = path.join(DATA_DIR, 'customs_commodity_snapshot.json')
  const fullPath = path.join(DATA_DIR, 'customs_trade_snapshot.json')
  const fp = fs.existsSync(commPath) ? commPath : fullPath
  if (!fs.existsSync(fp)) return null

  const mtime = fs.statSync(fp).mtimeMs
  if (commodityCache && commodityCache.mtime === mtime) return commodityCache

  const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as { rows?: RawCustomsRow[] }
  const mainMap = new Map<string, IndexedSeries>()
  const fdiMap = new Map<string, IndexedSeries>()
  let latestMonthDate = ''
  let latestHalf: { date: string; type: 'KY_1' | 'KY_2' } | null = null

  for (const r of parsed.rows || []) {
    const cat = r.dataset_category || 'main'
    if (cat === 'main') {
      addToSeriesMap(mainMap, r, 'main')
      if (r.period_type === 'THANG' && r.period_date > latestMonthDate) {
        latestMonthDate = r.period_date
      }
      if (r.period_type === 'KY_1' || r.period_type === 'KY_2') {
        if (
          !latestHalf ||
          r.period_date > latestHalf.date ||
          (r.period_date === latestHalf.date && r.period_type === 'KY_2' && latestHalf.type === 'KY_1')
        ) {
          latestHalf = { date: r.period_date, type: r.period_type }
        }
      }
    } else if (cat === 'fdi') {
      addToSeriesMap(fdiMap, r, 'fdi')
    }
  }

  commodityCache = { mtime, mainMap, fdiMap, latestMonthDate, latestHalfMonth: latestHalf }
  return commodityCache
}

function loadProvinceCache(): ProvinceCache | null {
  const fp = path.join(DATA_DIR, 'customs_trade_snapshot.json')
  if (!fs.existsSync(fp)) return null
  const mtime = fs.statSync(fp).mtimeMs
  if (provinceCache && provinceCache.mtime === mtime) return provinceCache

  const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as { rows?: RawCustomsRow[] }
  const provinceMap = new Map<string, IndexedSeries>()
  let latestMonthDate = ''

  for (const r of parsed.rows || []) {
    if (r.dataset_category === 'province') {
      addToSeriesMap(provinceMap, r, 'province')
      if (r.period_type === 'THANG' && r.period_date > latestMonthDate) {
        latestMonthDate = r.period_date
      }
    }
  }

  provinceCache = { mtime, provinceMap, latestMonthDate }
  return provinceCache
}

// Từ điển alias chuẩn hóa -> Tên mặt hàng chính xác trong customs_commodity_snapshot.json
const COMMODITY_ALIASES: Record<string, string[]> = {
  'Sắt thép các loại': ['sat thep', 'thep', 'sat thep cac loai', 'hrc', 'ton ma', 'thep xay dung'],
  'Sản phẩm từ sắt thép': ['san pham sat thep', 'san pham tu sat thep'],
  'Phôi thép': ['phoi thep'],
  'Sắt thép phế liệu': ['thep phe lieu', 'sat thep phe lieu', 'phe lieu'],
  'Thủy sản': ['thuy san', 'hang thuy san', 'ca tra', 'tom', 'hai san'],
  'Hàng dệt, may': ['det may', 'hang det may', 'may mac', 'quan ao'],
  'Xơ, sợi dệt các loại': ['xo soi', 'soi det', 'xo soi det'],
  'Vải các loại': ['vai', 'vai cac loai'],
  'Bông các loại': ['bong', 'bong cac loai'],
  'Phân bón các loại': ['phan bon', 'phan bon cac loai'],
  'Phân Ure': ['ure', 'phan ure', 'dam ure', 'phan dam'],
  'Phân NPK': ['npk', 'phan npk'],
  'Phân DAP': ['dap', 'phan dap'],
  'Phân Kali': ['kali', 'phan kali'],
  'Phân SA': ['phan sa'],
  'Hóa chất': ['hoa chat'],
  'Sản phẩm hóa chất': ['san pham hoa chat'],
  'Cao su': ['cao su', 'mu cao su'],
  'Sản phẩm từ cao su': ['san pham cao su', 'lop xe', 'sam lop'],
  'Gỗ và sản phẩm gỗ': ['go', 'go va san pham go', 'do go', 'noi that go'],
  'Chất dẻo nguyên liệu (nhựa)': ['nhua', 'hat nhua', 'chat deo nguyen lieu', 'chat deo'],
  'Sản phẩm từ chất dẻo': ['san pham nhua', 'san pham chat deo', 'bao bi nhua'],
  'Điện thoại và linh kiện': ['dien thoai', 'dien thoai va linh kien'],
  'Máy vi tính, sản phẩm điện tử và linh kiện': ['may vi tinh', 'may tinh', 'dien tu', 'linh kien dien tu', 'ban dan'],
  'Máy móc, thiết bị, dụng cụ phụ tùng khác': ['may moc', 'may moc thiet bi'],
  'Giày dép các loại': ['giay dep', 'da giay'],
  'Gạo': ['gao', 'lua gao'],
  'Cà phê': ['ca phe'],
  'Hạt điều': ['hat dieu', 'dieu'],
  'Hạt tiêu': ['hat tieu', 'ho tieu'],
  'Hàng rau quả': ['rau qua', 'trai cay', 'sau rieng'],
  'Sắn và các sản phẩm từ sắn': ['san', 'tinh bot san'],
  'Chè': ['che', 'tra'],
  'Clanhke và xi măng': ['xi mang', 'clanhke', 'clinker'],
  'Than các loại': ['than', 'than da', 'than cac loai'],
  'Dầu thô': ['dau tho'],
  'Xăng dầu các loại': ['xang dau'],
  'Khí đốt hóa lỏng': ['khi dot', 'lpg', 'khi hoa long'],
  'Ô tô nguyên chiếc các loại': ['o to', 'o to nguyen chiec'],
  'Dây điện và dây cáp điện': ['day dien', 'cap dien', 'day cap dien'],
  'Giấy và các sản phẩm từ giấy': ['giay', 'san pham giay'],
  'Thức ăn gia súc và nguyên liệu': ['thuc an gia suc', 'thuc an chan nuoi', 'tacn'],
  'Ngô': ['ngo', 'bap'],
  'Lúa mì': ['lua mi'],
  'Đậu tương': ['dau tuong', 'dau nanh'],
  'Thịt và các sản phẩm từ thịt': ['thit'],
  'Thịt lợn và các sản phẩm từ thịt lợn': ['thit lon', 'thit heo'],
  'Dược phẩm': ['duoc pham', 'thuoc'],
  'Đồng': ['dong'],
  'Tàu thuyền các loại': ['tau thuyen', 'dong tau'],
  'Đồ chơi, dụng cụ thể thao và bộ phận': ['do choi'],
  'Sản phẩm gốm, sứ': ['gom su'],
  'Thủy tinh và các sản phẩm từ thủy tinh': ['thuy tinh'],
}

const PROVINCE_ALIASES: Record<string, string[]> = {
  'TP Hồ Chí Minh': ['tphcm', 'tp hcm', 'hcm', 'ho chi minh', 'sai gon', 'tp ho chi minh'],
  'Hà Nội': ['ha noi', 'hn'],
  'Bắc Ninh': ['bac ninh'],
  'Bình Dương': ['binh duong'],
  'Đồng Nai': ['dong nai'],
  'Hải Phòng': ['hai phong'],
  'Thái Nguyên': ['thai nguyen'],
  'Bắc Giang': ['bac giang'],
  'Bà Rịa - Vũng Tàu': ['vung tau', 'ba ria', 'brvt', 'ba ria vung tau'],
  'Long An': ['long an'],
  'Hải Dương': ['hai duong'],
  'Vĩnh Phúc': ['vinh phuc'],
  'Đà Nẵng': ['da nang'],
  'Cần Thơ': ['can tho'],
  'Quảng Ninh': ['quang ninh'],
  'Đăk Lăk': ['dak lak', 'dac lac'],
  'Đắc Nông': ['dak nong', 'dac nong'],
}

interface AggPeriodRow {
  key: string
  label: string
  sortKey: string
  valueUsd: number | null
  qty: number | null
  valueAcc: number | null
  qtyAcc: number | null
  yoyVal: number | null
  yoyQty: number | null
  momVal: number | null
  unitPrice: number | null
}

function buildCommodityTimeline(
  series: IndexedSeries,
  direction: 'EXPORT' | 'IMPORT',
  mode: 'monthly' | 'quarterly' | 'yearly' | 'half_month'
): AggPeriodRow[] {
  if (mode === 'half_month') {
    const k1Map = series.byPeriodType['KY_1']?.[direction] || new Map<string, RawCustomsRow>()
    const k2Map = series.byPeriodType['KY_2']?.[direction] || new Map<string, RawCustomsRow>()
    const items: Array<{ date: string; pt: 'KY_1' | 'KY_2'; row: RawCustomsRow }> = []
    for (const [d, r] of k1Map.entries()) items.push({ date: d, pt: 'KY_1', row: r })
    for (const [d, r] of k2Map.entries()) items.push({ date: d, pt: 'KY_2', row: r })

    items.sort((a, b) => {
      const c = b.date.localeCompare(a.date)
      if (c !== 0) return c
      return a.pt === 'KY_2' ? -1 : 1
    })

    return items.map((it, idx) => {
      const [y, m] = it.date.split('-')
      const prevYearDate = `${Number(y) - 1}-${m}-01`
      const prevYearRow = (it.pt === 'KY_1' ? k1Map : k2Map).get(prevYearDate)
      const prevRow = items[idx + 1]?.row
      const v = it.row.value_usd ?? null
      const q = it.row.quantity ?? null
      return {
        key: `${it.date}|${it.pt}`,
        label: fmtDateLabel(it.date, it.pt),
        sortKey: `${it.date}|${it.pt}`,
        valueUsd: v,
        qty: q,
        valueAcc: it.row.value_acc ?? null,
        qtyAcc: it.row.quantity_acc ?? null,
        yoyVal: calcPct(v, prevYearRow?.value_usd),
        yoyQty: calcPct(q, prevYearRow?.quantity),
        momVal: calcPct(v, prevRow?.value_usd),
        unitPrice: v != null && q != null && q > 0 ? v / q : null,
      }
    })
  }

  const mMap = series.byPeriodType['THANG']?.[direction] || new Map<string, RawCustomsRow>()
  if (mMap.size === 0) return []

  if (mode === 'monthly') {
    const dates = Array.from(mMap.keys()).sort((a, b) => b.localeCompare(a))
    return dates.map((d, idx) => {
      const r = mMap.get(d)!
      const [y, m] = d.split('-')
      const prevYearRow = mMap.get(`${Number(y) - 1}-${m}-01`)
      const prevRow = dates[idx + 1] ? mMap.get(dates[idx + 1]) : undefined
      const v = r.value_usd ?? null
      const q = r.quantity ?? null
      return {
        key: d,
        label: fmtDateLabel(d, 'THANG'),
        sortKey: d,
        valueUsd: v,
        qty: q,
        valueAcc: r.value_acc ?? null,
        qtyAcc: r.quantity_acc ?? null,
        yoyVal: calcPct(v, prevYearRow?.value_usd),
        yoyQty: calcPct(q, prevYearRow?.quantity),
        momVal: calcPct(v, prevRow?.value_usd),
        unitPrice: v != null && q != null && q > 0 ? v / q : null,
      }
    })
  }

  if (mode === 'quarterly') {
    const qBuckets = new Map<
      string,
      { year: number; q: number; months: number[]; val: number; hasVal: boolean; qty: number; hasQty: boolean }
    >()
    for (const [d, r] of mMap.entries()) {
      const [yStr, mStr] = d.split('-')
      const year = Number(yStr)
      const month = Number(mStr)
      const q = Math.floor((month - 1) / 3) + 1
      const key = `${year}-Q${q}`
      let b = qBuckets.get(key)
      if (!b) {
        b = { year, q, months: [], val: 0, hasVal: false, qty: 0, hasQty: false }
        qBuckets.set(key, b)
      }
      b.months.push(month)
      if (r.value_usd != null) {
        b.val += r.value_usd
        b.hasVal = true
      }
      if (r.quantity != null) {
        b.qty += r.quantity
        b.hasQty = true
      }
    }
    const keys = Array.from(qBuckets.keys()).sort((a, b) => b.localeCompare(a))
    return keys.map((k, idx) => {
      const b = qBuckets.get(k)!
      const prevQ = keys[idx + 1] ? qBuckets.get(keys[idx + 1]) : undefined
      // So cùng tập tháng năm trước (kể cả quý hiện tại mới có 1-2 tháng vẫn tính được %YoY chính xác!)
      let prevVal = 0
      let prevQty = 0
      let prevValMatches = 0
      let prevQtyMatches = 0
      for (const m of b.months) {
        const pr = mMap.get(`${b.year - 1}-${String(m).padStart(2, '0')}-01`)
        if (pr?.value_usd != null) {
          prevVal += pr.value_usd
          prevValMatches++
        }
        if (pr?.quantity != null) {
          prevQty += pr.quantity
          prevQtyMatches++
        }
      }
      const v = b.hasVal ? b.val : null
      const qVal = b.hasQty ? b.qty : null
      const labelSuffix = b.months.length < 3 ? ` (${b.months.length}T)` : ''
      return {
        key: k,
        label: `Q${b.q}/${b.year}${labelSuffix}`,
        sortKey: k,
        valueUsd: v,
        qty: qVal,
        valueAcc: null,
        qtyAcc: null,
        yoyVal: prevValMatches === b.months.length ? calcPct(v, prevVal) : null,
        yoyQty: prevQtyMatches === b.months.length ? calcPct(qVal, prevQty) : null,
        momVal: prevQ && prevQ.months.length === b.months.length ? calcPct(v, prevQ.hasVal ? prevQ.val : null) : null,
        unitPrice: v != null && qVal != null && qVal > 0 ? v / qVal : null,
      }
    })
  }

  // yearly
  const yBuckets = new Map<
    number,
    { year: number; months: Set<number>; val: number; hasVal: boolean; qty: number; hasQty: boolean }
  >()
  for (const [d, r] of mMap.entries()) {
    const [yStr, mStr] = d.split('-')
    const year = Number(yStr)
    const month = Number(mStr)
    let b = yBuckets.get(year)
    if (!b) {
      b = { year, months: new Set(), val: 0, hasVal: false, qty: 0, hasQty: false }
      yBuckets.set(year, b)
    }
    b.months.add(month)
    if (r.value_usd != null) {
      b.val += r.value_usd
      b.hasVal = true
    }
    if (r.quantity != null) {
      b.qty += r.quantity
      b.hasQty = true
    }
  }
  const years = Array.from(yBuckets.keys()).sort((a, b) => b - a)
  return years.map((y) => {
    const b = yBuckets.get(y)!
    const prevY = yBuckets.get(y - 1)
    let prevComparableVal: number | null = null
    let prevComparableQty: number | null = null
    if (prevY) {
      if (b.months.size === 12 && prevY.months.size === 12) {
        prevComparableVal = prevY.hasVal ? prevY.val : null
        prevComparableQty = prevY.hasQty ? prevY.qty : null
      } else {
        // So cùng số tháng đầu năm (YTD) cho năm hiện tại chưa đủ 12 tháng
        let pv = 0
        let pq = 0
        let hasPv = false
        let hasPq = false
        for (const m of b.months) {
          const pr = mMap.get(`${y - 1}-${String(m).padStart(2, '0')}-01`)
          if (pr?.value_usd != null) {
            pv += pr.value_usd
            hasPv = true
          }
          if (pr?.quantity != null) {
            pq += pr.quantity
            hasPq = true
          }
        }
        prevComparableVal = hasPv ? pv : null
        prevComparableQty = hasPq ? pq : null
      }
    }
    const v = b.hasVal ? b.val : null
    const qVal = b.hasQty ? b.qty : null
    return {
      key: String(y),
      label: b.months.size < 12 ? `${y} (${b.months.size}T)` : String(y),
      sortKey: String(y),
      valueUsd: v,
      qty: qVal,
      valueAcc: null,
      qtyAcc: null,
      yoyVal: calcPct(v, prevComparableVal),
      yoyQty: calcPct(qVal, prevComparableQty),
      momVal: null,
      unitPrice: v != null && qVal != null && qVal > 0 ? v / qVal : null,
    }
  })
}

function renderCommoditySection(
  series: IndexedSeries,
  opts: {
    mode: 'monthly' | 'quarterly' | 'yearly' | 'half_month'
    directionFilter: 'BOTH' | 'EXPORT' | 'IMPORT'
    periods: number
    compactForStock?: boolean
    latestHalfMonth?: { date: string; type: 'KY_1' | 'KY_2' } | null
  }
): string {
  const dirs: Array<'EXPORT' | 'IMPORT'> = []
  const hasExp = (series.byPeriodType['THANG']?.EXPORT.size || 0) > 0
  const hasImp = (series.byPeriodType['THANG']?.IMPORT.size || 0) > 0

  if (opts.directionFilter === 'EXPORT' && hasExp) dirs.push('EXPORT')
  else if (opts.directionFilter === 'IMPORT' && hasImp) dirs.push('IMPORT')
  else {
    if (hasExp) dirs.push('EXPORT')
    if (hasImp) dirs.push('IMPORT')
  }

  if (dirs.length === 0) {
    return `Không có dữ liệu ${opts.directionFilter === 'EXPORT' ? 'Xuất khẩu' : 'Nhập khẩu'} cho mặt hàng **${series.name}**.`
  }

  const scopeTag = series.datasetCategory === 'fdi' ? 'Khối FDI' : 'Toàn quốc'
  const modeLabel =
    opts.mode === 'half_month'
      ? 'Theo Kỳ 15 ngày'
      : opts.mode === 'quarterly'
        ? 'Theo Quý'
        : opts.mode === 'yearly'
          ? 'Theo Năm'
          : 'Theo Tháng'

  const sections: string[] = [
    `${opts.compactForStock ? '###' : '##'} 📦 ${series.name} (${scopeTag} · ${modeLabel})`,
  ]

  for (const dir of dirs) {
    const timeline = buildCommodityTimeline(series, dir, opts.mode)
    if (timeline.length === 0) continue

    const slice = timeline.slice(0, opts.periods)
    const hasQty = slice.some((r) => r.qty != null && r.qty > 0)
    const unitName = series.unit && series.unit !== 'USD' ? series.unit : 'ĐVT'
    const dirLabel = dir === 'EXPORT' ? 'Xuất khẩu' : 'Nhập khẩu'
    const latest = slice[0]

    const headerBits: string[] = [
      `**${dirLabel}**`,
      `Kỳ mới nhất (${latest.label}): **${fmtUsdMil(latest.valueUsd)} triệu USD**${latest.yoyVal != null ? ` (${fmtPct(latest.yoyVal)} YoY` : ''}${latest.momVal != null ? `${latest.yoyVal != null ? ', ' : ' ('}${fmtPct(latest.momVal)} so kỳ trước)` : latest.yoyVal != null ? ')' : ''}`,
    ]
    if (latest.valueAcc != null) {
      headerBits.push(`Lũy kế YTD: **${fmtUsdMil(latest.valueAcc)} tr USD**`)
    }
    if (hasQty && latest.qty != null) {
      headerBits.push(
        `Lượng: **${fmtQty(latest.qty)} ${unitName}**${latest.unitPrice != null ? ` (~${Math.round(latest.unitPrice).toLocaleString('vi-VN')} USD/${unitName})` : ''}`
      )
    }
    sections.push(`- ${headerBits.join(' | ')}`)

    // Bảng ngang gọn tiết kiệm token (hàng = chỉ tiêu, cột = kỳ)
    const colHeaders = slice.map((r) => r.label)
    const rows: string[] = [
      `| Chỉ tiêu (${dirLabel}) | ${colHeaders.join(' | ')} |`,
      `|:---|${colHeaders.map(() => ':---:').join('|')}|`,
      `| **Trị giá (tr USD · %YoY)** | ${slice
        .map((r) =>
          r.valueUsd != null
            ? `${fmtUsdMil(r.valueUsd)}${r.yoyVal != null ? ` (${fmtPct(r.yoyVal)})` : ''}`
            : '—'
        )
        .join(' | ')} |`,
    ]

    if (hasQty) {
      rows.push(
        `| Lượng (${unitName} · %YoY) | ${slice
          .map((r) =>
            r.qty != null ? `${fmtQty(r.qty)}${r.yoyQty != null ? ` (${fmtPct(r.yoyQty)})` : ''}` : '—'
          )
          .join(' | ')} |`,
        `| Đơn giá BQ (USD/${unitName}) | ${slice
          .map((r) => (r.unitPrice != null ? Math.round(r.unitPrice).toLocaleString('vi-VN') : '—'))
          .join(' | ')} |`
      )
    }

    sections.push(rows.join('\n'))

    // Kiểm tra tín hiệu sớm Kỳ 15 ngày mới hơn tháng cuối cùng
    if (opts.mode === 'monthly' && opts.latestHalfMonth && slice[0]) {
      const latestMonth = slice[0].sortKey
      if (opts.latestHalfMonth.date > latestMonth) {
        const halfRow = series.byPeriodType[opts.latestHalfMonth.type]?.[dir]?.get(opts.latestHalfMonth.date)
        if (halfRow && halfRow.value_usd != null) {
          sections.push(
            `- *Tín hiệu sớm ${fmtDateLabel(opts.latestHalfMonth.date, opts.latestHalfMonth.type)}*: **${fmtUsdMil(halfRow.value_usd)} tr USD**${halfRow.quantity != null ? ` (${fmtQty(halfRow.quantity)} ${unitName})` : ''}`
          )
        }
      }
    }
  }

  // Liên kết cổ phiếu niêm yết tương quan (chỉ hiện khi không phải đang xem hồ sơ của chính 1 mã)
  if (!opts.compactForStock) {
    const relatedStocks = getStocksForCustomsCommodity(series.name)
    if (relatedStocks.length > 0) {
      const tickersStr = relatedStocks
        .slice(0, 10)
        .map((s) => `${s.ticker}${s.correlationR ? `(r=${s.correlationR})` : ''}`)
        .join(', ')
      sections.push(`- **Cổ phiếu niêm yết tương quan cao**: ${tickersStr}`)
    }
  }

  return sections.join('\n')
}

function renderTradeBalanceOverview(opts: {
  mode: 'monthly' | 'quarterly' | 'yearly' | 'half_month'
  periods: number
  sectorFocus?: 'ALL' | 'FDI' | 'DOMESTIC'
  topFilter?: 'ALL' | 'EXPORT' | 'IMPORT'
}): string {
  const allPoints = loadTradeBalance()
  const comm = loadCommodityCache()
  if (allPoints.length === 0) {
    return 'Chưa có dữ liệu thống kê Xuất nhập khẩu trên server.'
  }

  const lines: string[] = []
  const months = allPoints.filter((p) => p.period_type === 'THANG')

  if (opts.mode === 'half_month') {
    const halves = allPoints
      .filter((p) => p.period_type === 'KY_1' || p.period_type === 'KY_2')
      .slice(-opts.periods)
      .reverse()
    lines.push(
      `# 🚢 CÁN CÂN XUẤT NHẬP KHẨU VIỆT NAM THEO KỲ 15 NGÀY (${halves.length} kỳ gần nhất)`,
      `| Kỳ | Tổng XK | Tổng NK | Cán cân | Cán cân FDI | Cán cân Trong nước |`,
      `|:---|:---:|:---:|:---:|:---:|:---:|`,
      ...halves.map(
        (p) =>
          `| **${fmtDateLabel(p.period_date, p.period_type)}** | ${fmtUsdBil(p.export)} | ${fmtUsdBil(p.import)} | **${fmtUsdBil(p.balance, true)}** | ${fmtUsdBil(p.balance_fdi, true)} | ${fmtUsdBil(p.balance_domestic, true)} |`
      ),
      `*Đơn vị: tỷ USD.*`
    )
  } else if (opts.mode === 'quarterly' || opts.mode === 'yearly') {
    const monthByDate = new Map(months.map((m) => [m.period_date, m]))
    const buckets = new Map<
      string,
      {
        label: string
        dates: string[]
        exp: number
        imp: number
        bal: number
        expFdi: number
        impFdi: number
        balFdi: number
        expDom: number
        impDom: number
        balDom: number
      }
    >()
    for (const p of months) {
      const [yStr, mStr] = p.period_date.split('-')
      const y = Number(yStr)
      const q = Math.floor((Number(mStr) - 1) / 3) + 1
      const key = opts.mode === 'quarterly' ? `${y}-Q${q}` : String(y)
      let b = buckets.get(key)
      if (!b) {
        b = {
          label: opts.mode === 'quarterly' ? `Q${q}/${y}` : String(y),
          dates: [],
          exp: 0,
          imp: 0,
          bal: 0,
          expFdi: 0,
          impFdi: 0,
          balFdi: 0,
          expDom: 0,
          impDom: 0,
          balDom: 0,
        }
        buckets.set(key, b)
      }
      b.dates.push(p.period_date)
      b.exp += p.export
      b.imp += p.import
      b.bal += p.balance
      b.expFdi += p.export_fdi
      b.impFdi += p.import_fdi
      b.balFdi += p.balance_fdi
      b.expDom += p.export_domestic
      b.impDom += p.import_domestic
      b.balDom += p.balance_domestic
    }
    const keys = Array.from(buckets.keys()).sort((a, b) => b.localeCompare(a)).slice(0, opts.periods)
    const fullMonthsNeeded = opts.mode === 'quarterly' ? 3 : 12

    lines.push(
      `# 🚢 CÁN CÂN XUẤT NHẬP KHẨU VIỆT NAM (${opts.mode === 'quarterly' ? 'THEO QUÝ' : 'THEO NĂM'} · TỶ USD)`,
      `| Kỳ | Xuất khẩu (%YoY) | Nhập khẩu (%YoY) | Cán cân | XK / CC FDI | XK / CC Trong nước |`,
      `|:---|:---:|:---:|:---:|:---:|:---:|`,
      ...keys.map((k) => {
        const b = buckets.get(k)!
        // Đối chiếu chính xác cùng tập tháng năm trước (so 11T/2026 với đúng 11T/2025, hoặc Q4 2T với cùng 2T năm trước)
        let prevExp = 0
        let prevImp = 0
        let prevMatches = 0
        for (const d of b.dates) {
          const [yStr, mStr] = d.split('-')
          const pr = monthByDate.get(`${Number(yStr) - 1}-${mStr}-01`)
          if (pr) {
            prevExp += pr.export
            prevImp += pr.import
            prevMatches++
          }
        }
        const expYoY = prevMatches === b.dates.length ? calcPct(b.exp, prevExp) : null
        const impYoY = prevMatches === b.dates.length ? calcPct(b.imp, prevImp) : null
        const lbl = b.dates.length < fullMonthsNeeded ? `${b.label} (${b.dates.length}T)` : b.label
        return `| **${lbl}** | ${fmtUsdBil(b.exp)}${expYoY != null ? ` (${fmtPct(expYoY)})` : ''} | ${fmtUsdBil(b.imp)}${impYoY != null ? ` (${fmtPct(impYoY)})` : ''} | **${fmtUsdBil(b.bal, true)}** | ${fmtUsdBil(b.expFdi)} / ${fmtUsdBil(b.balFdi, true)} | ${fmtUsdBil(b.expDom)} / ${fmtUsdBil(b.balDom, true)} |`
      })
    )
  } else {
    // monthly (THANG)
    const monthByDate = new Map(months.map((m) => [m.period_date, m]))
    const slice = months.slice(-opts.periods).reverse()

    lines.push(
      `# 🚢 CÁN CÂN XUẤT NHẬP KHẨU VIỆT NAM (${slice.length}/${months.length} tháng gần nhất · TỶ USD)`,
      `| Tháng | Tổng XK (%YoY) | Tổng NK (%YoY) | Cán cân | Khối FDI (XK / CC) | Trong nước (XK / CC) |`,
      `|:---|:---:|:---:|:---:|:---:|:---:|`,
      ...slice.map((p) => {
        const [y, m] = p.period_date.split('-')
        const prevY = monthByDate.get(`${Number(y) - 1}-${m}-01`)
        const expYoY = calcPct(p.export, prevY?.export)
        const impYoY = calcPct(p.import, prevY?.import)
        return `| **T${m}/${y}** | ${fmtUsdBil(p.export)}${expYoY != null ? ` (${fmtPct(expYoY)})` : ''} | ${fmtUsdBil(p.import)}${impYoY != null ? ` (${fmtPct(impYoY)})` : ''} | **${fmtUsdBil(p.balance, true)}** | ${fmtUsdBil(p.export_fdi)} / ${fmtUsdBil(p.balance_fdi, true)} | ${fmtUsdBil(p.export_domestic)} / ${fmtUsdBil(p.balance_domestic, true)} |`
      })
    )

    // Tín hiệu sớm kỳ 15 ngày nếu mới hơn tháng cuối cùng
    const latestMonthDate = slice[0]?.period_date || ''
    const latestHalf = allPoints
      .filter((p) => (p.period_type === 'KY_1' || p.period_type === 'KY_2') && p.period_date > latestMonthDate)
      .slice(-1)[0]
    if (latestHalf) {
      lines.push(
        `- *Tín hiệu sớm ${fmtDateLabel(latestHalf.period_date, latestHalf.period_type)}*: XK **${fmtUsdBil(latestHalf.export)} tỷ USD** | NK **${fmtUsdBil(latestHalf.import)} tỷ USD** | Cán cân **${fmtUsdBil(latestHalf.balance, true)} tỷ USD**.`
      )
    }
  }

  // Đính kèm Top mặt hàng Xuất khẩu & Nhập khẩu lớn nhất kỳ mới nhất (cực gọn ~1 KB)
  if (comm && comm.latestMonthDate) {
    const ld = comm.latestMonthDate
    const [ly, lm] = ld.split('-')
    const prevDate = `${Number(ly) - 1}-${lm}-01`
    const srcMap = opts.sectorFocus === 'FDI' ? comm.fdiMap : comm.mainMap
    const srcLabel = opts.sectorFocus === 'FDI' ? 'Khối FDI' : 'Toàn quốc'

    const collectTop = (dir: 'EXPORT' | 'IMPORT', limit: number) => {
      const arr: Array<{ name: string; val: number; yoy: number | null; acc: number | null }> = []
      for (const s of srcMap.values()) {
        const cur = s.byPeriodType['THANG']?.[dir]?.get(ld)
        if (!cur || cur.value_usd == null || s.name === 'Hàng hóa khác') continue
        const prev = s.byPeriodType['THANG']?.[dir]?.get(prevDate)
        arr.push({
          name: s.name,
          val: cur.value_usd,
          yoy: calcPct(cur.value_usd, prev?.value_usd),
          acc: cur.value_acc ?? null,
        })
      }
      arr.sort((a, b) => b.val - a.val)
      return arr.slice(0, limit)
    }

    if (opts.topFilter !== 'IMPORT') {
      const topExp = collectTop('EXPORT', opts.topFilter === 'EXPORT' ? 20 : 10)
      if (topExp.length > 0) {
        lines.push(
          `\n### 🏆 Top ${topExp.length} mặt hàng Xuất khẩu lớn nhất T${lm}/${ly} (${srcLabel})`,
          `| # | Mặt hàng | T${lm}/${ly} (tr USD) | % YoY | Lũy kế YTD (tr USD) |`,
          `|:---:|:---|:---:|:---:|:---:|`,
          ...topExp.map(
            (it, i) =>
              `| ${i + 1} | **${it.name}** | ${fmtUsdMil(it.val)} | ${fmtPct(it.yoy)} | ${fmtUsdMil(it.acc)} |`
          )
        )
      }
    }

    if (opts.topFilter !== 'EXPORT') {
      const topImp = collectTop('IMPORT', opts.topFilter === 'IMPORT' ? 20 : 8)
      if (topImp.length > 0) {
        lines.push(
          `\n### 📥 Top ${topImp.length} mặt hàng Nhập khẩu lớn nhất T${lm}/${ly} (${srcLabel})`,
          `| # | Mặt hàng | T${lm}/${ly} (tr USD) | % YoY | Lũy kế YTD (tr USD) |`,
          `|:---:|:---|:---:|:---:|:---:|`,
          ...topImp.map(
            (it, i) =>
              `| ${i + 1} | **${it.name}** | ${fmtUsdMil(it.val)} | ${fmtPct(it.yoy)} | ${fmtUsdMil(it.acc)} |`
          )
        )
      }
    }
  }

  lines.push(
    `\n*Mở rộng tiết kiệm token: truyền \`query\` theo mặt hàng (vd: \`"thủy sản"\`, \`"sắt thép, phôi thép"\`, \`"phân bón"\`, \`"fdi điện thoại"\`), theo tỉnh/thành (vd: \`"Bắc Ninh"\`, \`"top tỉnh"\`), hoặc truyền \`symbol\` (vd: \`"VHC"\`, \`"HPG"\`, \`"TNG"\`, \`"DPM"\`) kèm tùy chọn \`timeFrame\` (\`monthly\`/\`quarterly\`/\`yearly\`) & \`periods\`.*`,
    `*Nguồn: Tổng cục Hải quan Việt Nam & dulieudautu.com.*`
  )
  return lines.join('\n')
}

function renderProvinceSection(
  prov: IndexedSeries,
  mode: 'monthly' | 'quarterly' | 'yearly' | 'half_month',
  periods: number
): string {
  const effectiveMode = mode === 'half_month' ? 'monthly' : mode
  const expTimeline = buildCommodityTimeline(prov, 'EXPORT', effectiveMode)
  const impTimeline = buildCommodityTimeline(prov, 'IMPORT', effectiveMode)

  const impMap = new Map(impTimeline.map((r) => [r.key, r]))
  const keys = Array.from(new Set([...expTimeline.map((r) => r.key), ...impTimeline.map((r) => r.key)]))
    .sort((a, b) => b.localeCompare(a))
    .slice(0, periods)

  const expMap = new Map(expTimeline.map((r) => [r.key, r]))
  const rows = keys.map((k) => {
    const e = expMap.get(k)
    const i = impMap.get(k)
    const label = e?.label || i?.label || k
    const eVal = e?.valueUsd ?? null
    const iVal = i?.valueUsd ?? null
    const bal = eVal != null && iVal != null ? eVal - iVal : null
    return `| **${label}** | ${fmtUsdMil(eVal)}${e?.yoyVal != null ? ` (${fmtPct(e.yoyVal)})` : ''} | ${fmtUsdMil(iVal)}${i?.yoyVal != null ? ` (${fmtPct(i.yoyVal)})` : ''} | ${bal != null ? `${bal > 0 ? '+' : ''}${fmtUsdMil(bal)}` : '—'} |`
  })

  return [
    `## 📍 XUẤT NHẬP KHẨU ĐỊA PHƯƠNG: ${prov.name} (Triệu USD)`,
    `| Kỳ | Xuất khẩu (%YoY) | Nhập khẩu (%YoY) | Cán cân |`,
    `|:---|:---:|:---:|:---:|`,
    ...rows,
  ].join('\n')
}

function renderTopProvinces(): string {
  const pc = loadProvinceCache()
  if (!pc || !pc.latestMonthDate) return 'Chưa có dữ liệu XNK theo Tỉnh/Thành.'
  const ld = pc.latestMonthDate
  const [ly, lm] = ld.split('-')
  const prevDate = `${Number(ly) - 1}-${lm}-01`

  const list: Array<{ name: string; exp: number; imp: number; expYoY: number | null }> = []
  for (const p of pc.provinceMap.values()) {
    const e = p.byPeriodType['THANG']?.EXPORT?.get(ld)
    const i = p.byPeriodType['THANG']?.IMPORT?.get(ld)
    const prevE = p.byPeriodType['THANG']?.EXPORT?.get(prevDate)
    const expVal = e?.value_usd ?? 0
    const impVal = i?.value_usd ?? 0
    if (expVal > 0 || impVal > 0) {
      list.push({
        name: p.name,
        exp: expVal,
        imp: impVal,
        expYoY: calcPct(e?.value_usd, prevE?.value_usd),
      })
    }
  }
  list.sort((a, b) => b.exp - a.exp)
  const top15 = list.slice(0, 15)

  return [
    `# 📍 TOP 15 TỈNH/THÀNH DẪN ĐẦU XUẤT NHẬP KHẨU T${lm}/${ly} (Triệu USD)`,
    `| # | Tỉnh / Thành phố | Xuất khẩu | % YoY XK | Nhập khẩu | Cán cân |`,
    `|:---:|:---|:---:|:---:|:---:|:---:|`,
    ...top15.map(
      (it, idx) =>
        `| ${idx + 1} | **${it.name}** | ${fmtUsdMil(it.exp)} | ${fmtPct(it.expYoY)} | ${fmtUsdMil(it.imp)} | ${it.exp - it.imp > 0 ? '+' : ''}${fmtUsdMil(it.exp - it.imp)} |`
    ),
    `\n*Truyền tên tỉnh cụ thể vào \`query\` (vd: \`"Bắc Ninh"\`, \`"TP.HCM"\`, \`"Bình Dương"\`, \`"Hải Phòng"\`) để xem chuỗi lịch sử chi tiết.*`,
    `*Nguồn: Tổng cục Hải quan Việt Nam & dulieudautu.com.*`,
  ].join('\n')
}

function renderStockCustomsProfile(
  sym: string,
  opts: {
    mode: 'monthly' | 'quarterly' | 'yearly' | 'half_month'
    periods: number
    directionFilter: 'BOTH' | 'EXPORT' | 'IMPORT'
  }
): string {
  const prof = getCustomsDriverProfile(sym)
  const tierA = TIER_A_STOCKS.find((s) => s.ticker.toUpperCase() === sym)
  const comm = loadCommodityCache()

  if (!prof && !tierA) {
    const allProfs = getAllDriverProfiles()
    const sampleTier = TIER_A_STOCKS.slice(0, 20)
      .map((s) => s.ticker)
      .join(', ')
    return `Chưa có hồ sơ xuất nhập khẩu chi tiết cho mã **${sym}** (hiện có ${Object.keys(allProfs).length} mã hồ sơ XNK).\nCác mã xuất nhập khẩu tương quan cao tiêu biểu: **${sampleTier}**...`
  }

  const lines: string[] = [
    `# 🚢 HỒ SƠ XUẤT NHẬP KHẨU & HẢI QUAN: ${sym} — ${prof?.name || tierA?.name || sym}`,
  ]

  const metaBits: string[] = []
  if (prof?.nganh || tierA?.groupLabel) metaBits.push(`**Ngành hàng**: ${prof?.nganh || tierA?.groupLabel}`)
  if (prof?.main_market || tierA?.keyMarkets?.length) {
    metaBits.push(`**Thị trường chủ lực**: ${prof?.main_market || tierA?.keyMarkets?.join(', ')}`)
  }
  if (tierA) {
    const dirTxt =
      tierA.tradeDirection === 'EXPORT'
        ? 'Xuất khẩu chính'
        : tierA.tradeDirection === 'IMPORT'
          ? 'Nhập khẩu chính'
          : 'Xuất & Nhập khẩu'
    metaBits.push(
      `**Liên thông TCHQ**: ${dirTxt}${tierA.correlationR ? ` (tương quan r = ${tierA.correlationR}${tierA.yearsTracked ? `, ${tierA.yearsTracked} năm` : ''})` : ''}`
    )
  }
  if (metaBits.length > 0) lines.push(`- ${metaBits.join(' | ')}`)
  if (prof?.sub_head) lines.push(`- **Nguồn hồ sơ**: ${prof.sub_head}`)

  if (prof?.segments?.length) {
    lines.push(
      `\n### Các mảng sản phẩm XNK (${prof.segments.length}):`,
      ...prof.segments.map(
        (s) =>
          `- **${s.ten}**${s.pill ? ` [${s.pill}]` : ''}: ${stripHtml(s.chitiet)}${s.vaitro ? ` *(${stripHtml(s.vaitro)})*` : ''}`
      )
    )
  } else if (tierA?.description) {
    lines.push(`\n### Chuỗi giá trị XNK:\n- ${tierA.description}`)
  }

  if (prof?.markets?.length) {
    lines.push(`\n### Thị trường trọng điểm:`, ...prof.markets.map((m) => `- ${stripHtml(m)}`))
  }
  if (prof?.drivers?.length) {
    lines.push(`\n### Động lực thương mại & Thuế quan:`, ...prof.drivers.map((d) => `- ${stripHtml(d)}`))
  }
  if (prof?.reservation) lines.push(`\n- **Lưu ý phân tích**: ${stripHtml(prof.reservation)}`)
  if (prof?.no_data) lines.push(`- **Giới hạn dữ liệu TCHQ**: ${stripHtml(prof.no_data)}`)
  if (prof?.cite) lines.push(`- **Trích dẫn**: ${stripHtml(prof.cite)}`)

  // Tự động gắn bảng số liệu Hải quan thực tế cho các mặt hàng gắn với mã Tier A (tối đa 2 mặt hàng chính, gọn token)
  if (tierA && tierA.customsCommodities.length > 0 && comm) {
    const stockDir: 'BOTH' | 'EXPORT' | 'IMPORT' =
      opts.directionFilter !== 'BOTH'
        ? opts.directionFilter
        : tierA.tradeDirection === 'EXPORT'
          ? 'EXPORT'
          : tierA.tradeDirection === 'IMPORT'
            ? 'IMPORT'
            : 'BOTH'

    const matchedSeries: IndexedSeries[] = []
    for (const cName of tierA.customsCommodities) {
      const s = comm.mainMap.get(cName)
      if (s && matchedSeries.length < 2) {
        matchedSeries.push(s)
      }
    }

    if (matchedSeries.length > 0) {
      lines.push(`\n---`)
      const stockPeriods = Math.min(opts.periods, 10)
      for (const s of matchedSeries) {
        lines.push(
          renderCommoditySection(s, {
            mode: opts.mode,
            directionFilter: stockDir,
            periods: stockPeriods,
            compactForStock: true,
            latestHalfMonth: comm.latestHalfMonth,
          })
        )
      }
      if (tierA.customsCommodities.length > matchedSeries.length) {
        const rest = tierA.customsCommodities.slice(matchedSeries.length).join(', ')
        lines.push(`*Mặt hàng liên quan khác (tra riêng qua \`query\`): ${rest}.*`)
      }
    }
  }

  lines.push(`\n*Nguồn: Tổng cục Hải quan Việt Nam, BCTN doanh nghiệp & dulieudautu.com.*`)
  return lines.filter(Boolean).join('\n')
}

function matchCommodities(
  partNorm: string,
  srcMap: Map<string, IndexedSeries>
): IndexedSeries[] {
  // 1. Khớp chính xác tên mặt hàng
  for (const s of srcMap.values()) {
    if (s.normName === partNorm) return [s]
  }

  // 2. Khớp theo từ điển alias (ưu tiên cụm khớp dài nhất)
  let bestCanonical: string | null = null
  let bestLen = 0
  for (const [canonical, aliases] of Object.entries(COMMODITY_ALIASES)) {
    for (const alias of aliases) {
      const matched =
        partNorm === alias ||
        ` ${partNorm} `.includes(` ${alias} `) ||
        (alias.length >= 4 && partNorm.includes(alias))
      if (matched && alias.length > bestLen) {
        bestLen = alias.length
        bestCanonical = canonical
      }
    }
  }
  if (bestCanonical && srcMap.has(bestCanonical)) {
    return [srcMap.get(bestCanonical)!]
  }

  // 3. Khớp nhóm ngành Tier A (vd: "nhóm phân bón", "ngành dệt may")
  const matchedGroup = TIER_A_GROUPS.find((g) => {
    const gn = normalizeVi(g.label)
    return gn === partNorm || partNorm.includes(gn)
  })
  if (matchedGroup) {
    const found: IndexedSeries[] = []
    for (const cName of matchedGroup.customsCommodities) {
      const s = srcMap.get(cName)
      if (s && found.length < 3) found.push(s)
    }
    if (found.length > 0) return found
  }

  // 4. Khớp chuỗi con trong tên mặt hàng (ưu tiên khớp ngắn nhất / sát nhất, tối đa 2 mặt hàng)
  const subMatches: IndexedSeries[] = []
  for (const s of srcMap.values()) {
    if (s.normName.includes(partNorm) || (s.normName.length >= 4 && partNorm.includes(s.normName))) {
      subMatches.push(s)
    }
  }
  if (subMatches.length > 0) {
    subMatches.sort((a, b) => a.name.length - b.name.length)
    return subMatches.slice(0, 2)
  }

  return []
}

function matchProvince(partNorm: string, provMap: Map<string, IndexedSeries>): IndexedSeries | null {
  for (const [canonical, aliases] of Object.entries(PROVINCE_ALIASES)) {
    if (aliases.some((a) => partNorm === a || ` ${partNorm} `.includes(` ${a} `))) {
      return provMap.get(canonical) || null
    }
  }
  for (const p of provMap.values()) {
    if (p.normName === partNorm || (partNorm.length >= 4 && p.normName.includes(partNorm))) {
      return p
    }
  }
  return null
}

/**
 * Tóm tắt siêu gọn 1–2 dòng số liệu Hải quan thực tế của mã Tier A để gắn vào tra_cuu_ho_so_tai_chinh
 */
export function getCompactStockCustomsPulse(ticker: string): string | null {
  const sym = ticker.trim().toUpperCase()
  const tierA = TIER_A_STOCKS.find((s) => s.ticker.toUpperCase() === sym)
  if (!tierA || tierA.customsCommodities.length === 0) return null

  const comm = loadCommodityCache()
  if (!comm) return null

  const dir: 'EXPORT' | 'IMPORT' = tierA.tradeDirection === 'IMPORT' ? 'IMPORT' : 'EXPORT'
  const dirLabel = dir === 'EXPORT' ? 'XK' : 'NK'
  const bits: string[] = []

  for (const cName of tierA.customsCommodities.slice(0, 2)) {
    const s = comm.mainMap.get(cName)
    if (!s) continue
    const tl = buildCommodityTimeline(s, dir, 'monthly')
    const latest = tl[0]
    if (!latest || latest.valueUsd == null) continue
    bits.push(
      `**${cName}** (${dirLabel} ${latest.label}): ${fmtUsdMil(latest.valueUsd)} tr USD${latest.yoyVal != null ? ` (${fmtPct(latest.yoyVal)} YoY)` : ''}${latest.qty != null ? `, ${fmtQty(latest.qty)} ${s.unit || ''}` : ''}`
    )
  }

  if (bits.length === 0) return null
  return `- **Tín hiệu Hải quan TCHQ mới nhất${tierA.correlationR ? ` (tương quan r=${tierA.correlationR})` : ''}**: ${bits.join(' | ')}. *(Gọi \`du_lieu_thi_truong_va_vi_mo(linhVuc="XUAT_NHAP_KHAU", symbol="${sym}")\` để xem bảng chi tiết nhiều kỳ)*`
}

export async function handleXuatNhapKhau(opts: CustomsQueryOptions): Promise<string> {
  const sym = (opts.symbol || '').trim().toUpperCase()
  const rawQuery = (opts.query || '').trim()
  const rawSub = (opts.subMetric || '').trim()
  const combinedHints = normalizeVi(`${rawQuery} ${rawSub}`)

  // 1. Xác định khung thời gian (monthly / quarterly / yearly / half_month)
  let mode: 'monthly' | 'quarterly' | 'yearly' | 'half_month' = opts.timeFrame || 'monthly'
  if (/\b(ky 1|ky 2|15 ngay|nua thang|ky 15)\b/.test(combinedHints)) {
    mode = 'half_month'
  } else if (!opts.timeFrame) {
    if (/\b(theo nam|hang nam|cac nam|yearly)\b/.test(combinedHints)) mode = 'yearly'
    else if (/\b(theo quy|hang quy|cac quy|quarterly)\b/.test(combinedHints)) mode = 'quarterly'
  }

  // 2. Xác định hướng thương mại & khối FDI
  let directionFilter: 'BOTH' | 'EXPORT' | 'IMPORT' = 'BOTH'
  const subNorm = normalizeVi(rawSub)
  if (/\b(xuat khau|xk|export)\b/.test(subNorm) && !/\b(nhap khau|nk|import)\b/.test(subNorm)) {
    directionFilter = 'EXPORT'
  } else if (/\b(nhap khau|nk|import)\b/.test(subNorm) && !/\b(xuat khau|xk|export)\b/.test(subNorm)) {
    directionFilter = 'IMPORT'
  } else if (/\b(xuat khau)\b/.test(combinedHints) && !/\b(nhap khau|can can)\b/.test(combinedHints)) {
    directionFilter = 'EXPORT'
  } else if (/\b(nhap khau)\b/.test(combinedHints) && !/\b(xuat khau|can can)\b/.test(combinedHints)) {
    directionFilter = 'IMPORT'
  }

  const wantsFdi = /\bfdi\b/.test(combinedHints)
  const periods = opts.periods ? Math.min(Math.max(1, opts.periods), 30) : mode === 'yearly' ? 10 : 12

  // 3. Nếu có truyền symbol -> Hồ sơ chuỗi giá trị DN + bảng Hải quan thực tế mặt hàng liên quan
  if (sym) {
    return renderStockCustomsProfile(sym, { mode, periods, directionFilter })
  }

  // 4. Không có query -> Bảng tổng quan Cán cân XNK (tách Tổng / FDI / Trong nước) + Top mặt hàng
  if (!rawQuery) {
    return renderTradeBalanceOverview({
      mode,
      periods,
      sectorFocus: wantsFdi ? 'FDI' : 'ALL',
      topFilter: directionFilter === 'EXPORT' ? 'EXPORT' : directionFilter === 'IMPORT' ? 'IMPORT' : 'ALL',
    })
  }

  const qNormFull = normalizeVi(rawQuery)

  // 5. Câu hỏi tổng quan / top mặt hàng / cán cân
  if (
    /^(can can|can can xnk|can can thuong mai|tong quan|xuat nhap khau|xnk|fdi)$/.test(qNormFull) ||
    /\b(top xuat khau|top mat hang xuat|top nhap khau|top mat hang nhap)\b/.test(qNormFull)
  ) {
    const topFilter = /\b(top xuat|xuat khau)\b/.test(qNormFull)
      ? 'EXPORT'
      : /\b(top nhap|nhap khau)\b/.test(qNormFull)
        ? 'IMPORT'
        : 'ALL'
    return renderTradeBalanceOverview({
      mode,
      periods,
      sectorFocus: wantsFdi ? 'FDI' : 'ALL',
      topFilter,
    })
  }

  // 6. Câu hỏi Top Tỉnh/Thành
  if (/\b(top tinh|tinh thanh|dia phuong|cac tinh)\b/.test(qNormFull)) {
    return renderTopProvinces()
  }

  // 7. Nếu query là 1 mã cổ phiếu 3 ký tự khớp hồ sơ DN (AI truyền nhầm mã vào query thay vì symbol)
  const rawUpper = rawQuery.toUpperCase()
  if (/^[A-Z0-9]{3}$/.test(rawUpper)) {
    const prof = getCustomsDriverProfile(rawUpper)
    const tierA = TIER_A_STOCKS.find((s) => s.ticker === rawUpper)
    if (prof || tierA) {
      return renderStockCustomsProfile(rawUpper, { mode, periods, directionFilter })
    }
  }

  // 8. Làm sạch từ bổ ngữ khỏi query nhưng GIỮ dấu phẩy để hỗ trợ hỏi 2–3 mặt hàng/tỉnh cùng lúc
  const cleanedRaw = rawQuery
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(
      /\b(xuat khau|nhap khau|xuat nhap khau|kim ngach|san luong|khoi fdi|fdi|theo thang|theo quy|theo nam|hang thang|hang quy|hang nam|ky 1|ky 2|15 ngay|tinh|thanh pho|tp)\b/g,
      ' '
    )
    .replace(/[^a-z0-9\s,;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const parts = (cleanedRaw || rawQuery)
    .split(/[,;]+/)
    .map((p) => normalizeVi(p))
    .filter(Boolean)
    .slice(0, 3)

  const comm = loadCommodityCache()
  const matchedCommodities: IndexedSeries[] = []
  const seenComm = new Set<string>()

  if (comm) {
    const primaryMap = wantsFdi ? comm.fdiMap : comm.mainMap
    for (const part of parts) {
      let found = matchCommodities(part, primaryMap)
      if (found.length === 0 && wantsFdi) {
        found = matchCommodities(part, comm.mainMap)
      }
      for (const s of found) {
        if (!seenComm.has(s.name) && matchedCommodities.length < 3) {
          seenComm.add(s.name)
          matchedCommodities.push(s)
        }
      }
    }
  }

  if (matchedCommodities.length > 0 && comm) {
    const effectivePeriods = matchedCommodities.length > 1 ? Math.min(periods, 8) : periods
    const blocks = matchedCommodities.map((s) =>
      renderCommoditySection(s, {
        mode,
        directionFilter,
        periods: effectivePeriods,
        latestHalfMonth: comm.latestHalfMonth,
      })
    )
    blocks.push(
      `\n*Tùy chọn: \`timeFrame\` (\`monthly\`/\`quarterly\`/\`yearly\`), \`subMetric\` (\`"xuất khẩu"\`/\`"nhập khẩu"\`/\`"fdi"\`/\`"kỳ 15 ngày"\`), \`periods\` (tối đa 30).*`,
      `*Nguồn: Tổng cục Hải quan Việt Nam & dulieudautu.com.*`
    )
    return blocks.join('\n\n')
  }

  // 9. Kiểm tra xem có phải tên Tỉnh/Thành phố không (lazy-load province cache)
  const pc = loadProvinceCache()
  if (pc) {
    const matchedProvs: IndexedSeries[] = []
    const seenProv = new Set<string>()
    // Dùng rawQuery gốc cho tỉnh (vì có thể chứa "tp hcm" đã bị bỏ "tp")
    const provParts = rawQuery
      .split(/[,;]+/)
      .map((p) => normalizeVi(p))
      .filter(Boolean)
      .slice(0, 3)

    for (const part of provParts) {
      const found = matchProvince(part, pc.provinceMap)
      if (found && !seenProv.has(found.name)) {
        seenProv.add(found.name)
        matchedProvs.push(found)
      }
    }

    if (matchedProvs.length > 0) {
      const effectivePeriods = matchedProvs.length > 1 ? Math.min(periods, 8) : periods
      const blocks = matchedProvs.map((p) => renderProvinceSection(p, mode, effectivePeriods))
      blocks.push('*Nguồn: Tổng cục Hải quan Việt Nam & dulieudautu.com.*')
      return blocks.join('\n\n')
    }
  }

  // 10. Không khớp -> trả danh mục gọn các mặt hàng nổi bật để AI chọn đúng tên ngay
  const sampleCommodities = comm
    ? Array.from(comm.mainMap.keys()).slice(0, 35).join(' · ')
    : ''

  return [
    `Không tìm thấy mặt hàng hoặc tỉnh/thành khớp \`${rawQuery}\` trong dữ liệu Hải quan.`,
    sampleCommodities ? `- **Một số mặt hàng có sẵn (${comm?.mainMap.size || 0} mặt hàng)**: ${sampleCommodities}...` : '',
    `- **Gợi ý**: Truyền tên mặt hàng cụ thể (vd: \`"thủy sản"\`, \`"sắt thép"\`, \`"phân bón"\`, \`"gỗ"\`, \`"dệt may"\`, \`"cao su"\`, \`"gạo"\`, \`"cà phê"\`), tên tỉnh (vd: \`"Bắc Ninh"\`, \`"TP.HCM"\`), hoặc bỏ trống \`query\` để xem Cán cân XNK & Top mặt hàng.`,
  ]
    .filter(Boolean)
    .join('\n')
}
