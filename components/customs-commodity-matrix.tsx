'use client'

import { useMemo, useState, useCallback, useEffect, useRef } from 'react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Search,
  Download,
  Eye,
  EyeOff,
  Plus,
  Check,
  X,
  Sparkles,
  BarChart2,
  TrendingUp,
  TrendingDown,
  Scale,
  Building2,
  ChevronLeft,
  ChevronRight,
  Globe2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtInt, fmtNum } from '@/lib/format'
import { getStocksForCustomsCommodity } from '@/lib/tier-a-stocks'
import { TradeBalanceChart, type TradeBalancePoint } from './TradeBalanceChart'
import { ChartWatermark } from './ChartWatermark'
import { ChartDownloadButton } from './ChartDownloadButton'
import { CustomsMarketDrawer } from './CustomsMarketDrawer'

export type CustomsTradeRow = {
  period_type: 'KY_1' | 'KY_2' | 'THANG' | 'QUY'
  period_date: string // ISO YYYY-MM-DD
  trade_type: 'EXPORT' | 'IMPORT'
  status?: string
  dim_kind?: string
  name: string
  unit?: string | null
  quantity?: number | null
  value_usd?: number | null
  quantity_acc?: number | null
  value_acc?: number | null
  code?: string | null
  category?: string | null
  dataset_category?: string
}

// Bảng màu 12 màu nổi bật cho các đường/cột biểu đồ đa chuỗi
const PALETTE = [
  '#10b981', // Emerald
  '#0ea5e9', // Sky
  '#f43f5e', // Rose
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#14b8a6', // Teal
  '#f97316', // Orange
  '#6366f1', // Indigo
  '#84cc16', // Lime
  '#06b6d4', // Cyan
  '#d946ef', // Fuchsia
]

type TradeType = 'EXPORT' | 'IMPORT' | 'BALANCE'
type PeriodType = 'THANG' | 'KY' | 'QUY'
type ValueDisplayType = 'value' | 'quantity' | 'unit_price' | 'mom' | 'yoy'
type ChartType = 'line' | 'bar'
type ChartMode = 'value' | 'quantity' | 'unit_price' | 'pct'
type DatasetCategory = 'main' | 'fdi'
type ChartView = 'commodity' | 'balance'

interface PivotCell {
  exportValue: number | null
  importValue: number | null
  balanceValue: number | null
  exportQty: number | null
  importQty: number | null
  exportUnitPrice: number | null
  importUnitPrice: number | null
  unit: string | null
  exportMoM: number | null
  importMoM: number | null
  balanceMoM: number | null
  exportYoY: number | null
  importYoY: number | null
  balanceYoY: number | null
}

interface CommodityRowData {
  name: string
  unit: string | null
  category: string | null
  code: string | null
  datasetCategory: string
  values: Record<string, PivotCell>
  latestValue: number
  totalValue: number
}

interface PeriodColumn {
  key: string
  date: string
  periodType: string
  label: string
  shortLabel: string
  fullLabel: string
}

function calcPctChange(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (current == null || previous == null || previous === 0) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

export function CustomsCommodityMatrix({
  rows,
  tradeBalanceData = [],
  initialSearch = '',
  onSwitchToTierA,
}: {
  rows: CustomsTradeRow[]
  tradeBalanceData?: TradeBalancePoint[]
  initialSearch?: string
  onSwitchToTierA?: (commodityName?: string) => void
}) {
  // Bộ lọc chính: Mặc định lọc sẵn Cán cân xuất nhập khẩu
  const [tradeType, setTradeType] = useState<TradeType>('BALANCE')
  const [periodType, setPeriodType] = useState<PeriodType>('THANG')
  const [datasetCategory, setDatasetCategory] = useState<DatasetCategory>('main')
  const [valueType, setValueType] = useState<ValueDisplayType>('value')
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL')
  const [search, setSearch] = useState<string>(initialSearch)

  // Cập nhật khi initialSearch thay đổi từ bên ngoài (ví dụ bấm từ Tier A card)
  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch)
      setPage(1)
    }
  }, [initialSearch])

  // Mặc định mở Biểu đồ Cán cân thương mại Tổng thể
  const [chartView, setChartView] = useState<ChartView>('balance')
  const [chartType, setChartType] = useState<ChartType>('line')
  const [chartRange, setChartRange] = useState<string>('3y')
  const [isChartVisible, setIsChartVisible] = useState<boolean>(true)
  const [chartMode, setChartMode] = useState<ChartMode>('value')

  const [selectedCommodities, setSelectedCommodities] = useState<string[]>([
    'Hàng dệt, may',
  ])
  const [marketDrawerCommodity, setMarketDrawerCommodity] = useState<string | null>(null)


  // Phân trang bảng ma trận
  const [page, setPage] = useState<number>(1)
  const pageSize = 30
  const commodityChartRef = useRef<HTMLDivElement>(null)

  // Tính nhãn kỳ báo cáo mới nhất tự động từ dữ liệu thực (tránh hardcode ngày cũ)
  const latestPeriodInfo = useMemo(() => {
    let latestMonthDate = ''
    let latestKyDate = ''
    let latestKyType: 'KY_1' | 'KY_2' = 'KY_1'

    for (const r of rows) {
      if (r.dim_kind && r.dim_kind !== 'commodity') continue
      if (r.period_type === 'THANG') {
        if (r.period_date > latestMonthDate) {
          latestMonthDate = r.period_date
        }
      } else if (r.period_type === 'KY_1' || r.period_type === 'KY_2') {
        if (
          r.period_date > latestKyDate ||
          (r.period_date === latestKyDate && r.period_type === 'KY_2' && latestKyType === 'KY_1')
        ) {
          latestKyDate = r.period_date
          latestKyType = r.period_type
        }
      }
    }

    const formatMonth = (iso: string) => {
      if (!iso) return { short: 'Mới nhất', full: 'tháng mới nhất' }
      const [y, m] = iso.split('-')
      const mNum = Number(m)
      return { short: `T${mNum}/${y}`, full: `Tháng ${mNum}/${y}` }
    }

    const formatKy = (iso: string, pt: 'KY_1' | 'KY_2') => {
      if (!iso) return { short: 'Mới nhất', btn: 'Kỳ mới nhất', full: 'kỳ 15 ngày mới nhất' }
      const [y, m] = iso.split('-')
      const mNum = Number(m)
      const kNum = pt === 'KY_2' ? 2 : 1
      return {
        short: `K${kNum} ${mNum}/${y}`,
        btn: `Kỳ ${kNum} T${mNum}/${y}`,
        full: `Kỳ ${kNum} ${mNum}/${y}`,
      }
    }

    return {
      month: formatMonth(latestMonthDate),
      ky: formatKy(latestKyDate, latestKyType),
    }
  }, [rows])

  // Danh mục nhóm ngành có trong dữ liệu
  const categoryOptions = useMemo(() => {
    const cats = new Set<string>()
    for (const r of rows) {
      if (r.category) cats.add(r.category)
    }
    return Array.from(cats).sort()
  }, [rows])

  // Lọc và khử trùng lặp (deduplicate) raw rows theo Khung thời gian & Phân loại dữ liệu
  // Xử lý triệt để: (1) kỳ trùng cả SO_BO và CHINH_THUC -> ưu tiên CHINH_THUC;
  // (2) dòng con bị trùng tên dòng tổng (VD: "Gỗ và sản phẩm gỗ" có 2 dòng $1.597M & $1.106M) -> giữ dòng tổng lớn hơn, tránh ghi đè thiếu -31% ở chế độ Tháng và cộng đúp +70% ở chế độ Quý.
  const relevantRows = useMemo(() => {
    const dedupMap = new Map<string, CustomsTradeRow>()
    for (const r of rows) {
      // Chỉ lấy cấp mặt hàng (dim_kind == 'commodity' hoặc null/undefined), loại bỏ tỉnh/thành & vận tải
      if (r.dim_kind && r.dim_kind !== 'commodity') continue

      const dsCat = r.dataset_category ?? 'main'
      if (dsCat !== datasetCategory) continue

      const name = r.name?.trim()
      if (!name) continue

      const key = `${name}|${r.period_date}|${r.period_type}|${r.trade_type}|${dsCat}`
      const prev = dedupMap.get(key)
      if (!prev) {
        dedupMap.set(key, r)
      } else {
        const curOfficial = r.status === 'CHINH_THUC'
        const prevOfficial = prev.status === 'CHINH_THUC'
        if (curOfficial && !prevOfficial) {
          dedupMap.set(key, r)
        } else if (curOfficial === prevOfficial && (r.value_usd ?? -1) > (prev.value_usd ?? -1)) {
          dedupMap.set(key, r)
        }
      }
    }

    const base = Array.from(dedupMap.values())

    if (periodType === 'THANG') {
      return base.filter((r) => r.period_type === 'THANG')
    }
    if (periodType === 'KY') {
      return base.filter((r) => r.period_type === 'KY_1' || r.period_type === 'KY_2')
    }

    // periodType === 'QUY': Nếu có sẵn dòng QUY thì dùng trực tiếp, nếu không thì cộng gộp từ THANG
    const explicitQuarters = base.filter((r) => r.period_type === 'QUY')
    if (explicitQuarters.length > 0) {
      return explicitQuarters
    }

    const qMap = new Map<
      string,
      {
        row: CustomsTradeRow
        hasValue: boolean
        hasQty: boolean
      }
    >()

    for (const r of base) {
      if (r.period_type !== 'THANG') continue
      const [yStr, mStr] = r.period_date.split('-')
      const mNum = Number(mStr)
      if (!yStr || !Number.isFinite(mNum)) continue
      const q = Math.floor((mNum - 1) / 3) + 1
      const qMonth = String((q - 1) * 3 + 1).padStart(2, '0')
      const qDate = `${yStr}-${qMonth}-01`
      const dsCat = r.dataset_category ?? 'main'
      const aggKey = `${r.name?.trim() ?? ''}|${r.trade_type}|${dsCat}|${qDate}`

      let entry = qMap.get(aggKey)
      if (!entry) {
        entry = {
          row: {
            ...r,
            period_type: 'QUY',
            period_date: qDate,
            value_usd: 0,
            quantity: 0,
            value_acc: null,
            quantity_acc: null,
          },
          hasValue: false,
          hasQty: false,
        }
        qMap.set(aggKey, entry)
      }

      if (r.value_usd != null) {
        entry.row.value_usd = (entry.row.value_usd ?? 0) + r.value_usd
        entry.hasValue = true
      }
      if (r.quantity != null) {
        entry.row.quantity = (entry.row.quantity ?? 0) + r.quantity
        entry.hasQty = true
      }
      if (!entry.row.unit && r.unit) entry.row.unit = r.unit
      if (!entry.row.category && r.category) entry.row.category = r.category
    }

    return Array.from(qMap.values()).map((e) => ({
      ...e.row,
      value_usd: e.hasValue ? e.row.value_usd : null,
      quantity: e.hasQty ? e.row.quantity : null,
    }))
  }, [rows, periodType, datasetCategory])

  // Danh sách các mốc thời gian (cột), sắp xếp theo thời gian tăng dần (từ trái qua phải)
  const periodColumns = useMemo(() => {
    const periodMap = new Map<string, PeriodColumn>()

    for (const r of relevantRows) {
      const key = `${r.period_date}|${r.period_type}`
      if (!periodMap.has(key)) {
        const [y, m] = r.period_date.split('-')
        const yShort = y.slice(2)
        let label = `${m}-${y}`
        let shortLabel = `${m}/${yShort}`
        let fullLabel = `Tháng ${m}/${y}`

        if (r.period_type === 'KY_1') {
          label = `${m}-${y} (K1)`
          shortLabel = `${m}/${yShort} (K1)`
          fullLabel = `Kỳ 1 Tháng ${m}/${y}`
        } else if (r.period_type === 'KY_2') {
          label = `${m}-${y} (K2)`
          shortLabel = `${m}/${yShort} (K2)`
          fullLabel = `Kỳ 2 Tháng ${m}/${y}`
        } else if (r.period_type === 'QUY') {
          const q = Math.floor((Number(m) - 1) / 3) + 1
          label = `Q${q}-${y}`
          shortLabel = `Q${q}/${yShort}`
          fullLabel = `Quý ${q}/${y}`
        }

        periodMap.set(key, {
          key,
          date: r.period_date,
          periodType: r.period_type,
          label,
          shortLabel,
          fullLabel,
        })
      }
    }

    // Sort theo date và period_type
    const rank: Record<string, number> = { KY_1: 1, KY_2: 2, THANG: 3, QUY: 4 }
    return Array.from(periodMap.values()).sort((a, b) => {
      const d = a.date.localeCompare(b.date)
      if (d !== 0) return d
      return (rank[a.periodType] ?? 0) - (rank[b.periodType] ?? 0)
    })
  }, [relevantRows])

  // Danh sách cột hiển thị trên bảng: Từ trái qua phải theo thời gian (cũ -> mới, khớp với biểu đồ ở trên)
  const displayColumns = useMemo(() => {
    return periodColumns
  }, [periodColumns])

  const tableContainerRef = useRef<HTMLDivElement>(null)
  // Chiều rộng cố định của 3 cột ghim (Freeze Pane):
  // Cột 1 (#): 44px + Cột 2 (Mặt hàng): 280px + Cột 3 (ĐVT): 60px = 384px
  const STICKY_PANE_WIDTH = 384
  const [colWidth, setColWidth] = useState<number>(116)

  // Tự động căn chỉnh độ rộng cột ngày tháng chia đều cho khung nhìn còn lại,
  // và cuộn kịch sang phải để kỳ mới nhất luôn hiển thị trọn vẹn 100% không bị cắt cụt số ở cả 2 mép
  useEffect(() => {
    const el = tableContainerRef.current
    if (!el) return

    const updateLayoutAndScroll = () => {
      if (!el) return
      const clientWidth = el.clientWidth
      const availableWidth = clientWidth - STICKY_PANE_WIDTH
      if (availableWidth <= 0) return

      // Tính toán số cột hiển thị vừa vặn trong khoảng nhìn (mỗi cột khoảng 112px - 124px)
      const targetWidth = 114
      const numCols = Math.max(1, Math.floor(availableWidth / targetWidth))
      const calculatedWidth = Math.round((availableWidth / numCols) * 10) / 10
      setColWidth((prev) => (Math.abs(calculatedWidth - prev) >= 0.5 ? calculatedWidth : prev))

      // Cuộn kịch sang phải để hiển thị kỳ gần nhất (VD: Kỳ 1 Tháng 9/2026)
      requestAnimationFrame(() => {
        if (!el) return
        el.scrollLeft = el.scrollWidth - el.clientWidth
      })
    }

    updateLayoutAndScroll()
    const rAF = requestAnimationFrame(updateLayoutAndScroll)
    const t1 = setTimeout(updateLayoutAndScroll, 100)
    const t2 = setTimeout(updateLayoutAndScroll, 350)

    window.addEventListener('resize', updateLayoutAndScroll)

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      updateLayoutAndScroll()
    }) : null
    if (ro) ro.observe(el)

    return () => {
      cancelAnimationFrame(rAF)
      clearTimeout(t1)
      clearTimeout(t2)
      window.removeEventListener('resize', updateLayoutAndScroll)
      if (ro) ro.disconnect()
    }
  }, [displayColumns.length, displayColumns[displayColumns.length - 1]?.key, periodType])

  // Pivot dữ liệu: Map từng Mặt hàng -> Dữ liệu theo từng kỳ
  const pivotData = useMemo(() => {
    const map = new Map<string, CommodityRowData>()

    for (const r of relevantRows) {
      const name = r.name?.trim()
      if (!name) continue

      let item = map.get(name)
      if (!item) {
        item = {
          name,
          unit: r.unit ?? null,
          category: r.category ?? null,
          code: r.code ?? null,
          datasetCategory: r.dataset_category ?? 'main',
          values: {},
          latestValue: 0,
          totalValue: 0,
        }
        map.set(name, item)
      } else {
        if (!item.unit && r.unit) item.unit = r.unit
        if (!item.category && r.category) item.category = r.category
      }

      const pKey = `${r.period_date}|${r.period_type}`
      if (!item.values[pKey]) {
        item.values[pKey] = {
          exportValue: null,
          importValue: null,
          balanceValue: null,
          exportQty: null,
          importQty: null,
          exportUnitPrice: null,
          importUnitPrice: null,
          unit: r.unit ?? null,
          exportMoM: null,
          importMoM: null,
          balanceMoM: null,
          exportYoY: null,
          importYoY: null,
          balanceYoY: null,
        }

      }

      const cell = item.values[pKey]
      const isMain = (r.dataset_category ?? 'main') === 'main'

      if (r.trade_type === 'EXPORT') {
        if (cell.exportValue == null || isMain) {
          cell.exportValue = r.value_usd ?? null
          cell.exportQty = r.quantity ?? null
          cell.exportUnitPrice =
            r.value_usd != null && r.quantity != null && r.quantity > 0
              ? r.value_usd / r.quantity
              : null
        }
      } else if (r.trade_type === 'IMPORT') {
        if (cell.importValue == null || isMain) {
          cell.importValue = r.value_usd ?? null
          cell.importQty = r.quantity ?? null
          cell.importUnitPrice =
            r.value_usd != null && r.quantity != null && r.quantity > 0
              ? r.value_usd / r.quantity
              : null
        }
      }

      // Tính cán cân
      const exp = cell.exportValue ?? 0
      const imp = cell.importValue ?? 0
      if (cell.exportValue != null || cell.importValue != null) {
        cell.balanceValue = exp - imp
      }
    }

    // Tính MoM % & YoY % theo chuỗi thời gian tăng dần
    const colKeySet = new Set(periodColumns.map((c) => c.key))

    for (const item of map.values()) {
      let latestVal = 0
      let totalVal = 0

      for (let i = 0; i < periodColumns.length; i++) {
        const curCol = periodColumns[i]
        const curKey = curCol.key
        const curCell = item.values[curKey]
        if (!curCell) continue

        const prevCol = i > 0 ? periodColumns[i - 1] : null
        const prevKey = prevCol ? prevCol.key : null
        const prevCell = prevKey ? item.values[prevKey] : null

        // Cho phép so sánh kỳ liền trước giữa KY_1 <-> KY_2 trong khung Kỳ 15 ngày,
        // và cùng loại kỳ cho THANG / QUY
        const isComparablePrev =
          !prevCol ||
          curCol.periodType === prevCol.periodType ||
          ((curCol.periodType === 'KY_1' || curCol.periodType === 'KY_2') &&
            (prevCol.periodType === 'KY_1' || prevCol.periodType === 'KY_2'))

        if (isComparablePrev) {
          curCell.exportMoM = calcPctChange(curCell.exportValue, prevCell?.exportValue)
          curCell.importMoM = calcPctChange(curCell.importValue, prevCell?.importValue)
          curCell.balanceMoM = calcPctChange(curCell.balanceValue, prevCell?.balanceValue)
        } else {
          curCell.exportMoM = null
          curCell.importMoM = null
          curCell.balanceMoM = null
        }

        // Tính YoY theo đúng mốc thời gian cùng kỳ năm trước (không bị lệch nếu khuyết tháng)
        const [yStr, mStr, dStr] = curCol.date.split('-')
        const prevYearNum = Number(yStr) - 1
        const yoyKey =
          Number.isFinite(prevYearNum) && mStr && dStr
            ? `${prevYearNum}-${mStr}-${dStr}|${curCol.periodType}`
            : null
        const yoyCell = yoyKey && colKeySet.has(yoyKey) ? item.values[yoyKey] : null

        if (yoyCell) {
          curCell.exportYoY = calcPctChange(curCell.exportValue, yoyCell.exportValue)
          curCell.importYoY = calcPctChange(curCell.importValue, yoyCell.importValue)
          curCell.balanceYoY = calcPctChange(curCell.balanceValue, yoyCell.balanceValue)
        } else {
          curCell.exportYoY = null
          curCell.importYoY = null
          curCell.balanceYoY = null
        }


        const val =
          tradeType === 'EXPORT'
            ? curCell.exportValue
            : tradeType === 'IMPORT'
              ? curCell.importValue
              : curCell.balanceValue

        if (val != null) {
          totalVal += Math.abs(val)
          latestVal = val
        }
      }

      item.latestValue = latestVal
      item.totalValue = totalVal
    }

    return Array.from(map.values())
  }, [relevantRows, periodColumns, tradeType])

  // Lọc theo tìm kiếm & danh mục
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pivotData.filter((r) => {
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false
      if (q && !r.name.toLowerCase().includes(q)) return false
      return true
    }).sort((a, b) => Math.abs(b.latestValue) - Math.abs(a.latestValue))
  }, [pivotData, search, selectedCategory])

  // Tổng cộng toàn bộ mặt hàng theo từng cột thời gian
  const columnTotals = useMemo(() => {
    const totals: Record<string, { value: number; count: number }> = {}
    for (const col of periodColumns) {
      totals[col.key] = { value: 0, count: 0 }
    }

    for (const row of filteredRows) {
      for (const col of periodColumns) {
        const cell = row.values[col.key]
        if (!cell) continue
        const val =
          tradeType === 'EXPORT'
            ? cell.exportValue
            : tradeType === 'IMPORT'
              ? cell.importValue
              : cell.balanceValue
        if (val != null) {
          totals[col.key].value += val
          totals[col.key].count += 1
        }
      }
    }
    return totals
  }, [filteredRows, periodColumns, tradeType])

  // Map cán cân thương mại toàn quốc từ TCHQ theo key (period_date|period_type)
  // Tự động cộng gộp theo Quý từ các tháng (THANG) để dòng ★ TỔNG TOÀN QUỐC / KHỐI FDI hoạt động cả ở khung Quý
  const tradeBalanceMap = useMemo(() => {
    const map = new Map<string, TradeBalancePoint>()
    for (const p of tradeBalanceData) {
      map.set(`${p.period_date}|${p.period_type}`, p)
    }

    const qAgg = new Map<string, TradeBalancePoint>()
    for (const p of tradeBalanceData) {
      if (p.period_type !== 'THANG') continue
      const [yStr, mStr] = p.period_date.split('-')
      const mNum = Number(mStr)
      if (!yStr || !Number.isFinite(mNum)) continue
      const q = Math.floor((mNum - 1) / 3) + 1
      const qMonth = String((q - 1) * 3 + 1).padStart(2, '0')
      const qDate = `${yStr}-${qMonth}-01`
      const qKey = `${qDate}|QUY`
      if (map.has(qKey)) continue

      let acc = qAgg.get(qKey)
      if (!acc) {
        acc = {
          period_type: 'QUY',
          period_date: qDate,
          label: `Q${q}/${yStr}`,
          export: 0,
          import: 0,
          balance: 0,
          export_fdi: 0,
          import_fdi: 0,
          balance_fdi: 0,
          export_domestic: 0,
          import_domestic: 0,
          balance_domestic: 0,
        }
        qAgg.set(qKey, acc)
      }
      acc.export += p.export ?? 0
      acc.import += p.import ?? 0
      acc.balance += p.balance ?? 0
      acc.export_fdi += p.export_fdi ?? 0
      acc.import_fdi += p.import_fdi ?? 0
      acc.balance_fdi += p.balance_fdi ?? 0
      acc.export_domestic += p.export_domestic ?? 0
      acc.import_domestic += p.import_domestic ?? 0
      acc.balance_domestic += p.balance_domestic ?? 0
    }
    for (const [k, v] of qAgg.entries()) {
      map.set(k, v)
    }

    return map
  }, [tradeBalanceData])

  // Màu sắc gán cho từng mặt hàng đang chọn
  const commodityColorMap = useMemo(() => {
    const map = new Map<string, string>()
    selectedCommodities.forEach((name, idx) => {
      map.set(name, PALETTE[idx % PALETTE.length])
    })
    return map
  }, [selectedCommodities])

  const commodityUnitMap = useMemo(() => {
    const map = new Map<string, string | null>()
    for (const r of pivotData) {
      map.set(r.name, r.unit)
    }
    return map
  }, [pivotData])

  // Danh sách các năm có trong dữ liệu (sắp xếp giảm dần)
  const availableYears = useMemo(() => {
    const yrs = new Set<string>()
    for (const c of periodColumns) {
      const y = c.date.slice(0, 4)
      if (y) yrs.add(y)
    }
    return Array.from(yrs).sort().reverse()
  }, [periodColumns])

  // Chuẩn bị dữ liệu cho biểu đồ Recharts (lọc theo chartRange)
  const chartData = useMemo(() => {
    if (periodColumns.length === 0) return []

    // Lọc các cột thời gian theo khung chọn (quy đổi chính xác số kỳ theo THANG / KY / QUY)
    const periodsPerYear = periodType === 'KY' ? 24 : periodType === 'QUY' ? 4 : 12
    let targetCols = periodColumns
    if (chartRange === 'ytd') {
      const maxYear = periodColumns.length > 0 ? periodColumns[periodColumns.length - 1].date.slice(0, 4) : '2026'
      targetCols = periodColumns.filter((c) => c.date.startsWith(maxYear))
      if (targetCols.length === 0) targetCols = periodColumns.slice(-periodsPerYear)
    } else if (chartRange === '3m') {
      targetCols = periodColumns.slice(-Math.max(1, Math.round(periodsPerYear * 0.25)))
    } else if (chartRange === '6m') {
      targetCols = periodColumns.slice(-Math.max(2, Math.round(periodsPerYear * 0.5)))
    } else if (chartRange === '1y' || chartRange === 'recent12') {
      targetCols = periodColumns.slice(-periodsPerYear)
    } else if (chartRange === '2y') {
      targetCols = periodColumns.slice(-(periodsPerYear * 2))
    } else if (chartRange === '3y') {
      targetCols = periodColumns.slice(-(periodsPerYear * 3))
    } else if (chartRange === '5y') {
      targetCols = periodColumns.slice(-(periodsPerYear * 5))
    } else if (chartRange !== 'all') {
      targetCols = periodColumns.filter((c) => c.date.startsWith(chartRange))
    }


    if (targetCols.length === 0) return []


    const baseValues: Record<string, number | null> = {}
    if (chartMode === 'pct') {
      for (const name of selectedCommodities) {
        const row = pivotData.find((r) => r.name === name)
        if (row) {
          for (const col of targetCols) {
            const cell = row.values[col.key]
            const val =
              tradeType === 'EXPORT'
                ? cell?.exportValue
                : tradeType === 'IMPORT'
                  ? cell?.importValue
                  : cell?.balanceValue
            if (val != null && val !== 0) {
              baseValues[name] = val
              break
            }
          }
        }
      }
    }

    return targetCols.map((col) => {
      const pt: Record<string, any> = {
        key: col.key,
        label: col.shortLabel ?? col.label,
        fullLabel: col.fullLabel,
        date: col.date,
      }

      for (const name of selectedCommodities) {
        const row = pivotData.find((r) => r.name === name)
        const cell = row?.values[col.key]

        if (chartMode === 'quantity') {
          const qtyVal =
            tradeType === 'EXPORT'
              ? cell?.exportQty
              : tradeType === 'IMPORT'
                ? cell?.importQty
                : cell?.exportQty != null || cell?.importQty != null
                  ? (cell?.exportQty ?? 0) - (cell?.importQty ?? 0)
                  : null
          pt[name] = qtyVal != null ? Math.round(qtyVal) : null
        } else if (chartMode === 'unit_price') {
          const upVal =
            tradeType === 'EXPORT'
              ? cell?.exportUnitPrice
              : tradeType === 'IMPORT'
                ? cell?.importUnitPrice
                : cell?.exportUnitPrice ?? cell?.importUnitPrice ?? null
          pt[name] = upVal != null && Number.isFinite(upVal) ? Number(upVal.toFixed(1)) : null
        } else {
          const rawVal =
            tradeType === 'EXPORT'
              ? cell?.exportValue
              : tradeType === 'IMPORT'
                ? cell?.importValue
                : cell?.balanceValue

          if (rawVal != null) {
            if (chartMode === 'pct') {
              const base = baseValues[name]
              if (base && base !== 0) {
                pt[name] = Number((((rawVal - base) / Math.abs(base)) * 100).toFixed(1))
              } else {
                pt[name] = 0
              }
            } else {
              pt[name] = Number((rawVal / 1e6).toFixed(1))
            }
          } else {
            pt[name] = null
          }
        }
      }

      return pt
    })
  }, [periodColumns, selectedCommodities, pivotData, tradeType, chartMode, chartRange, periodType])

  // Khoảng cách nhãn trục X thông minh để nhãn đồ thị không bao giờ bị đè dính lên nhau
  const xAxisInterval = useMemo(() => {
    const len = chartData.length
    if (len <= 14) return 0
    if (len <= 24) return 1
    if (len <= 48) return 3
    if (len <= 72) return 5
    return Math.ceil(len / 12)
  }, [chartData.length])

  // Bật/tắt chọn mặt hàng vào biểu đồ -> tự động bật biểu đồ mặt hàng
  const toggleCommodity = useCallback((name: string) => {
    setChartView('commodity')
    setIsChartVisible(true)
    setSelectedCommodities((prev) => {
      if (prev.includes(name)) {
        return prev.filter((item) => item !== name)
      } else {
        if (prev.length >= 10) {
          return [...prev.slice(1), name]
        }
        return [...prev, name]
      }
    })
  }, [])

  // Nút chọn Top 5 mặt hàng lớn nhất
  const selectTop5 = useCallback(() => {
    setChartView('commodity')
    setIsChartVisible(true)
    const top5 = filteredRows.slice(0, 5).map((r) => r.name)
    setSelectedCommodities(top5)
  }, [filteredRows])

  // Nút bỏ chọn tất cả
  const clearAllSelected = useCallback(() => {
    setSelectedCommodities([])
  }, [])

  // Xuất file CSV
  const exportToCsv = useCallback(() => {
    if (filteredRows.length === 0) return

    const typeTitle =
      tradeType === 'EXPORT'
        ? 'XUAT_KHAU'
        : tradeType === 'IMPORT'
          ? 'NHAP_KHAU'
          : 'CAN_CAN'

    const headers = ['Mặt hàng', 'ĐVT', 'Nhóm ngành', ...displayColumns.map((c) => c.label)]
    const rowsCsv = filteredRows.map((r) => {
      const rowCells = [
        `"${r.name.replace(/"/g, '""')}"`,
        `"${(r.unit ?? '').replace(/"/g, '""')}"`,
        `"${(r.category ?? '').replace(/"/g, '""')}"`,
      ]

      for (const col of displayColumns) {
        const cell = r.values[col.key]
        if (!cell) {
          rowCells.push('')
          continue
        }

        if (valueType === 'value') {
          const val =
            tradeType === 'EXPORT'
              ? cell.exportValue
              : tradeType === 'IMPORT'
                ? cell.importValue
                : cell.balanceValue
          rowCells.push(val != null ? (val / 1e6).toFixed(2) : '')
        } else if (valueType === 'quantity') {
          const qty =
            tradeType === 'EXPORT'
              ? cell.exportQty
              : tradeType === 'IMPORT'
                ? cell.importQty
                : cell.exportQty != null || cell.importQty != null
                  ? (cell.exportQty ?? 0) - (cell.importQty ?? 0)
                  : null
          rowCells.push(qty != null ? String(qty) : '')
        } else if (valueType === 'unit_price') {
          const up =
            tradeType === 'EXPORT'
              ? cell.exportUnitPrice
              : tradeType === 'IMPORT'
                ? cell.importUnitPrice
                : cell.exportUnitPrice ?? cell.importUnitPrice ?? null
          rowCells.push(up != null ? up.toFixed(1) : '')
        } else if (valueType === 'mom') {
          const mom =
            tradeType === 'EXPORT'
              ? cell.exportMoM
              : tradeType === 'IMPORT'
                ? cell.importMoM
                : cell.balanceMoM
          rowCells.push(mom != null ? `${mom.toFixed(1)}%` : '')
        } else if (valueType === 'yoy') {
          const yoy =
            tradeType === 'EXPORT'
              ? cell.exportYoY
              : tradeType === 'IMPORT'
                ? cell.importYoY
                : cell.balanceYoY
          rowCells.push(yoy != null ? `${yoy.toFixed(1)}%` : '')
        }
      }

      return rowCells.join(',')
    })

    const csvContent = '\uFEFF' + [headers.join(','), ...rowsCsv].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Thong_ke_${typeTitle}_theo_mat_hang_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, [filteredRows, displayColumns, tradeType, valueType])

  // Phân trang (clamp safePage tránh trang trống khi bộ lọc co lại)
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, safePage, pageSize])

  // Tiêu đề bảng hiện tại
  const tableTitle = useMemo(() => {
    const typeStr =
      tradeType === 'EXPORT'
        ? 'XUẤT KHẨU'
        : tradeType === 'IMPORT'
          ? 'NHẬP KHẨU'
          : 'CÁN CÂN THƯƠNG MẠI'
    const unitStr =
      valueType === 'value'
        ? '(TRIỆU USD)'
        : valueType === 'quantity'
          ? '(SẢN LƯỢNG)'
          : valueType === 'unit_price'
            ? '(ĐƠN GIÁ BQ · USD/ĐVT)'
            : valueType === 'yoy'
              ? '(TĂNG TRƯỞNG YoY %)'
              : '(TĂNG TRƯỞNG MoM %)'
    return `${typeStr} THEO MẶT HÀNG ${unitStr}`
  }, [tradeType, valueType])

  // Top 5 Mặt hàng Xuất khẩu Bứt phá & Sụt giảm mạnh nhất theo YoY trong kỳ mới nhất (chỉ xét mặt hàng >= $50M USD để loại nhiễu)
  const topMoversLatest = useMemo(() => {
    const latestCol = periodColumns[periodColumns.length - 1]
    if (!latestCol) return null
    const minThresholdUsd = periodType === 'KY' ? 25_000_000 : periodType === 'QUY' ? 150_000_000 : 50_000_000

    const candidates: Array<{ name: string; valueM: number; yoy: number }> = []
    for (const item of pivotData) {
      const cell = item.values[latestCol.key]
      if (
        cell &&
        cell.exportValue != null &&
        cell.exportValue >= minThresholdUsd &&
        cell.exportYoY != null &&
        Number.isFinite(cell.exportYoY)
      ) {
        candidates.push({
          name: item.name,
          valueM: Math.round(cell.exportValue / 1e6),
          yoy: Number(cell.exportYoY.toFixed(1)),
        })
      }
    }
    if (candidates.length === 0) return null

    const gainers = [...candidates]
      .filter((c) => c.yoy > 0)
      .sort((a, b) => b.yoy - a.yoy)
      .slice(0, 5)
    const decliners = [...candidates]
      .filter((c) => c.yoy < 0)
      .sort((a, b) => a.yoy - b.yoy)
      .slice(0, 5)

    return { periodLabel: latestCol.fullLabel, gainers, decliners }
  }, [pivotData, periodColumns, periodType])

  const handleFocusCommodityMover = useCallback((name: string) => {
    setTradeType('EXPORT')
    setChartView('commodity')
    setIsChartVisible(true)
    setSelectedCommodities([name])
    setSearch(name)
  }, [])

  return (
    <div className="space-y-4">
      {/* ── TOP MẶT HÀNG XUẤT KHẨU BỨT PHÁ / ÁP LỰC GIẢM YOY KỲ MỚI NHẤT ── */}
      {topMoversLatest && (topMoversLatest.gainers.length > 0 || topMoversLatest.decliners.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {topMoversLatest.gainers.length > 0 && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-500">
                  <TrendingUp className="size-3.5" />
                  <span>Top Mặt Hàng XK Bứt Phá YoY ({topMoversLatest.periodLabel})</span>
                </span>
                <span className="text-[10px] text-muted-foreground">Bấm để vẽ biểu đồ</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {topMoversLatest.gainers.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => handleFocusCommodityMover(m.name)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-card px-2.5 py-1 text-[11px] hover:border-emerald-500/60 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                    title={`Trị giá ${topMoversLatest.periodLabel}: $${m.valueM.toLocaleString('vi-VN')} triệu USD`}
                  >
                    <span className="font-medium text-foreground max-w-[165px] truncate">{m.name}</span>
                    <span className="font-mono font-bold text-emerald-500">+{m.yoy}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {topMoversLatest.decliners.length > 0 && (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-rose-500">
                  <TrendingDown className="size-3.5" />
                  <span>Top Mặt Hàng XK Sụt Giảm YoY ({topMoversLatest.periodLabel})</span>
                </span>
                <span className="text-[10px] text-muted-foreground">Bấm để vẽ biểu đồ</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {topMoversLatest.decliners.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => handleFocusCommodityMover(m.name)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-card px-2.5 py-1 text-[11px] hover:border-rose-500/60 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title={`Trị giá ${topMoversLatest.periodLabel}: $${m.valueM.toLocaleString('vi-VN')} triệu USD`}
                  >
                    <span className="font-medium text-foreground max-w-[165px] truncate">{m.name}</span>
                    <span className="font-mono font-bold text-rose-500">{m.yoy}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── DUY NHẤT 1 BIỂU ĐỒ TẠI MỘT THỜI ĐIỂM (CÁN CÂN HOẶC THEO MẶT HÀNG) ── */}
      {isChartVisible && (
        <div>
          {/* Chuyển đổi giữa 2 chế độ biểu đồ */}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1 text-xs">
              <button
                type="button"
                onClick={() => setChartView('commodity')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all',
                  chartView === 'commodity'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <BarChart2 className="size-3.5 text-primary" />
                <span>Biểu đồ So sánh theo Mặt hàng</span>
              </button>
              <button
                type="button"
                onClick={() => setChartView('balance')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all',
                  chartView === 'balance'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Scale className="size-3.5 text-amber-500" />
                <span>Cán cân thương mại Tổng thể</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsChartVisible(false)}
              className="inline-flex h-7.5 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <EyeOff className="size-3.5" />
              <span>Ẩn đồ thị</span>
            </button>
          </div>

          {/* CHẾ ĐỘ 1: BIỂU ĐỒ CÁN CÂN THƯƠNG MẠI (DẠNG CỘT SẠCH SẼ) */}
          {chartView === 'balance' && (
            <TradeBalanceChart data={tradeBalanceData} />
          )}

          {/* CHẾ ĐỘ 2: BIỂU ĐỒ SO SÁNH THEO MẶT HÀNG (DẠNG CỘT MẶC ĐỊNH) */}
          {chartView === 'commodity' && (
            <div className="rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs">
              {/* Header biểu đồ mặt hàng */}
              <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-primary animate-pulse" />
                    <h3 className="text-sm font-semibold text-foreground sm:text-base">
                      {selectedCommodities.length === 0
                        ? `Biểu đồ ${tradeType === 'EXPORT' ? 'Xuất khẩu' : tradeType === 'IMPORT' ? 'Nhập khẩu' : 'Cán cân'} theo Mặt hàng`
                        : selectedCommodities.length === 1
                          ? `[VN] - ${tradeType === 'EXPORT' ? 'Xuất khẩu' : tradeType === 'IMPORT' ? 'Nhập khẩu' : 'Cán cân'} ${selectedCommodities[0]}`
                          : `Biến động ${selectedCommodities.length} mặt hàng ${tradeType === 'EXPORT' ? 'Xuất khẩu' : tradeType === 'IMPORT' ? 'Nhập khẩu' : 'Cán cân'}`}
                    </h3>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    (
                    {chartMode === 'value'
                      ? 'Trị giá Triệu USD'
                      : chartMode === 'quantity'
                        ? 'Sản lượng theo ĐVT'
                        : chartMode === 'unit_price'
                          ? 'Đơn giá bình quân (USD/ĐVT)'
                          : '% Biến động'}{' '}
                    · Khung {periodType === 'THANG' ? 'Tháng' : periodType === 'QUY' ? 'Quý' : 'Kỳ 15 ngày'})
                  </span>
                </div>

                {/* Điều khiển biểu đồ */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Chuyển đổi Dạng Cột / Dạng Đường */}
                  <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setChartType('line')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors',
                        chartType === 'line'
                          ? 'bg-background text-foreground shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <TrendingUp className="size-3" />
                      <span>Đường</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartType('bar')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors',
                        chartType === 'bar'
                          ? 'bg-background text-foreground shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <BarChart2 className="size-3" />
                      <span>Cột</span>
                    </button>
                  </div>

                  {/* Nút chuyển Giá trị ($) / Sản lượng / Đơn giá / % Biến động */}
                  <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setChartMode('value')}
                      className={cn(
                        'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                        chartMode === 'value'
                          ? 'bg-background text-foreground shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                      title="Trị giá tính bằng Triệu USD"
                    >
                      $ Trị giá
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode('quantity')}
                      className={cn(
                        'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                        chartMode === 'quantity'
                          ? 'bg-background text-foreground shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                      title="Sản lượng xuất/nhập khẩu theo ĐVT (Tấn, Chiếc...)"
                    >
                      Sản lượng
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode('unit_price')}
                      className={cn(
                        'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                        chartMode === 'unit_price'
                          ? 'bg-background text-amber-400 shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                      title="Đơn giá xuất/nhập khẩu bình quân = Trị giá / Sản lượng (USD/ĐVT)"
                    >
                      Đơn giá
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode('pct')}
                      className={cn(
                        'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                        chartMode === 'pct'
                          ? 'bg-background text-foreground shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                      title="% Biến động so với đầu kỳ"
                    >
                      %
                    </button>
                  </div>

                  {selectedCommodities.length === 1 && (
                    <button
                      type="button"
                      onClick={() => setMarketDrawerCommodity(selectedCommodities[0])}
                      className="inline-flex h-7.5 items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-xs font-semibold text-sky-400 transition-colors hover:bg-sky-500/20 cursor-pointer"
                      title="Xem phân bổ thị trường (Mỹ, EU, Trung Quốc, Nhật, Hàn...) của mặt hàng đang chọn"
                    >
                      <Globe2 className="size-3.5" />
                      <span>Thị trường</span>
                    </button>
                  )}

                  {/* Lọc khung thời gian biểu đồ (Chuẩn WiData: 3Y, 1Y, 6M, YTD, 2Y, 5Y, Tất cả) */}
                  <div className="flex flex-wrap items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                    {[
                      { key: '3y', label: '3Y' },
                      { key: '1y', label: '1Y' },
                      { key: '6m', label: '6M' },
                      { key: 'ytd', label: 'YTD' },
                      { key: '2y', label: '2Y' },
                      { key: '5y', label: '5Y' },
                      { key: 'all', label: 'Tất cả' },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setChartRange(opt.key)}
                        className={cn(
                          'rounded-md px-2 py-1 font-medium transition-colors',
                          chartRange === opt.key
                            ? 'bg-background text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={selectTop5}
                    className="h-7.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Top 5
                  </button>

                  {selectedCommodities.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllSelected}
                      className="h-7.5 rounded-lg border border-border bg-background px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-rose-500"
                    >
                      Bỏ chọn
                    </button>
                  )}

                  {chartData.length > 0 && selectedCommodities.length > 0 && (
                    <ChartDownloadButton
                      targetRef={commodityChartRef}
                      title={
                        selectedCommodities.length === 1
                          ? `${tradeType === 'EXPORT' ? 'Xuất khẩu' : tradeType === 'IMPORT' ? 'Nhập khẩu' : 'Cán cân'} ${selectedCommodities[0]}`
                          : `So sánh ${selectedCommodities.length} mặt hàng ${tradeType === 'EXPORT' ? 'Xuất khẩu' : tradeType === 'IMPORT' ? 'Nhập khẩu' : 'Cán cân'}`
                      }
                      subtitle={`Nguồn: Tổng cục Hải quan · ${chartMode === 'value' ? 'Triệu USD' : chartMode === 'quantity' ? 'Sản lượng' : chartMode === 'unit_price' ? 'Đơn giá BQ (USD/ĐVT)' : '% Biến động'} · Khung ${periodType === 'THANG' ? 'Tháng' : periodType === 'QUY' ? 'Quý' : 'Kỳ 15 ngày'}`}
                      fileName={`xnk-mat-hang-${periodType.toLowerCase()}-${new Date().toISOString().slice(0, 10)}`}
                      size="xs"
                    />
                  )}
                </div>
              </div>

              {/* Series Legend Pills */}
              {selectedCommodities.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-1.5">
                  {selectedCommodities.map((name) => {
                    const color = commodityColorMap.get(name) ?? '#10b981'
                    return (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs backdrop-blur"
                      >
                        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                        <span className="max-w-[160px] truncate sm:max-w-[240px]">{name}</span>
                        <button
                          type="button"
                          onClick={() => toggleCommodity(name)}
                          className="ml-0.5 text-muted-foreground hover:text-foreground"
                          title="Bỏ khỏi đồ thị"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    )
                  })}
                </div>
              )}

              {/* Vùng vẽ đồ thị Recharts (luôn hiện khung lưới, hiển thị overlay khi chưa tích chọn) */}
              {chartData.length > 0 && (
                <div ref={commodityChartRef} className="relative h-68 w-full sm:h-80">
                  <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === 'bar' ? (
                      <BarChart data={chartData} margin={{ top: 10, right: 16, left: -4, bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={{ stroke: '#ffffff', opacity: 0.1 }}
                          interval={xAxisInterval}
                          angle={0}
                          textAnchor="middle"
                          height={24}
                          tick={{ fontSize: 11, fill: '#9EACB9' }}
                          dy={6}
                        />
                        <YAxis
                          tickFormatter={(v) => (chartMode === 'pct' ? `${v}%` : fmtInt(v))}
                          tickLine={false}
                          axisLine={false}
                          width={52}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          content={<MatrixChartTooltip chartMode={chartMode} colorMap={commodityColorMap} unitMap={commodityUnitMap} />}
                          cursor={{ fill: 'currentColor', opacity: 0.05 }}
                        />
                        <ReferenceLine y={0} stroke="currentColor" strokeOpacity={0.25} />
                        {selectedCommodities.map((name) => (
                          <Bar
                            key={name}
                            dataKey={name}
                            name={name}
                            fill={commodityColorMap.get(name) ?? '#10b981'}
                            radius={[3, 3, 0, 0]}
                            maxBarSize={36}
                          />
                        ))}
                      </BarChart>
                    ) : selectedCommodities.length === 1 ? (
                      <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -4, bottom: 24 }}>
                        <defs>
                          <linearGradient id="wiDataAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="5%"
                              stopColor={commodityColorMap.get(selectedCommodities[0]) ?? '#10b981'}
                              stopOpacity={0.32}
                            />
                            <stop
                              offset="95%"
                              stopColor={commodityColorMap.get(selectedCommodities[0]) ?? '#10b981'}
                              stopOpacity={0.0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={{ stroke: '#ffffff', opacity: 0.1 }}
                          interval={xAxisInterval}
                          angle={0}
                          textAnchor="middle"
                          height={24}
                          tick={{ fontSize: 11, fill: '#9EACB9' }}
                          dy={6}
                        />
                        <YAxis
                          tickFormatter={(v) => (chartMode === 'pct' ? `${v}%` : fmtInt(v))}
                          tickLine={false}
                          axisLine={false}
                          width={52}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          content={<MatrixChartTooltip chartMode={chartMode} colorMap={commodityColorMap} unitMap={commodityUnitMap} />}
                          cursor={{ stroke: 'currentColor', strokeDasharray: '3 3', opacity: 0.3 }}
                        />
                        <ReferenceLine y={0} stroke="currentColor" strokeOpacity={0.25} />
                        <Area
                          type="monotone"
                          dataKey={selectedCommodities[0]}
                          name={selectedCommodities[0]}
                          stroke={commodityColorMap.get(selectedCommodities[0]) ?? '#10b981'}
                          strokeWidth={2.5}
                          fill="url(#wiDataAreaGrad)"
                          dot={{ r: 3, strokeWidth: 1.5, fill: commodityColorMap.get(selectedCommodities[0]) ?? '#10b981' }}
                          activeDot={{ r: 6, fill: commodityColorMap.get(selectedCommodities[0]) ?? '#10b981', stroke: '#fff', strokeWidth: 2 }}
                          connectNulls
                        />
                      </AreaChart>
                    ) : (
                      <LineChart data={chartData} margin={{ top: 10, right: 16, left: -4, bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={{ stroke: '#ffffff', opacity: 0.1 }}
                          interval={xAxisInterval}
                          angle={0}
                          textAnchor="middle"
                          height={24}
                          tick={{ fontSize: 11, fill: '#9EACB9' }}
                          dy={6}
                        />
                        <YAxis
                          tickFormatter={(v) => (chartMode === 'pct' ? `${v}%` : fmtInt(v))}
                          tickLine={false}
                          axisLine={false}
                          width={52}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          content={<MatrixChartTooltip chartMode={chartMode} colorMap={commodityColorMap} unitMap={commodityUnitMap} />}
                          cursor={{ stroke: 'currentColor', strokeDasharray: '3 3', opacity: 0.3 }}
                        />
                        <ReferenceLine y={0} stroke="currentColor" strokeOpacity={0.25} />
                        {selectedCommodities.map((name) => (
                          <Line
                            key={name}
                            type="monotone"
                            dataKey={name}
                            name={name}
                            stroke={commodityColorMap.get(name) ?? '#10b981'}
                            strokeWidth={2.2}
                            dot={{ r: 3, strokeWidth: 1.5 }}
                            activeDot={{ r: 5 }}
                            connectNulls
                          />
                        ))}
                      </LineChart>
                    )}
                  </ResponsiveContainer>

                  {selectedCommodities.length === 0 && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <div className="rounded-xl border border-dashed border-border/80 bg-background/90 px-4 py-3 text-center shadow-xs backdrop-blur-xs">
                        <BarChart2 className="size-6 mx-auto text-primary/70 mb-1.5" />
                        <p className="text-xs font-semibold text-foreground">Chưa có mặt hàng nào được chọn</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Tích vào ô kiểm bên trái từng mặt hàng dưới bảng hoặc bấm nút <b className="text-primary font-medium">Top 5</b> để vẽ đồ thị
                        </p>
                      </div>
                    </div>
                  )}

                  {selectedCommodities.length > 0 &&
                    (chartMode === 'quantity' || chartMode === 'unit_price') &&
                    !chartData.some((pt) => selectedCommodities.some((n) => pt[n] != null)) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <div className="max-w-md rounded-xl border border-dashed border-amber-500/40 bg-background/92 px-4 py-3 text-center shadow-xs backdrop-blur-xs">
                          <p className="text-xs font-semibold text-amber-400">
                            Mặt hàng đang chọn không báo cáo sản lượng theo ĐVT
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            TCHQ chỉ công bố sản lượng (Tấn/Chiếc) cho các nhóm hàng hóa cơ bản như{' '}
                            <b className="text-foreground">Sắt thép, Phân bón, Cao su, Gạo, Cà phê, Xơ sợi, Xi măng, Dầu thô…</b>
                          </p>
                        </div>
                      </div>
                    )}
                </div>
              )}

            </div>
          )}
        </div>
      )}

      {/* ── THANH CÔNG CỤ BỘ LỌC (TOOLBAR) ─────────────────────────────────── */}
      <div className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4 shadow-xs">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {/* Ô tìm kiếm */}
          <div className="flex min-w-[220px] flex-1 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm kiếm mặt hàng…"
              className="h-9 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Bộ điều khiển nhanh */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Loại giao dịch: Xuất khẩu / Nhập khẩu / Cán cân */}
            <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTradeType('EXPORT')}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  tradeType === 'EXPORT'
                    ? 'bg-background text-emerald-600 dark:text-emerald-400 shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Xuất khẩu
              </button>
              <button
                type="button"
                onClick={() => setTradeType('IMPORT')}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  tradeType === 'IMPORT'
                    ? 'bg-background text-rose-600 dark:text-rose-400 shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Nhập khẩu
              </button>
              <button
                type="button"
                onClick={() => setTradeType('BALANCE')}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  tradeType === 'BALANCE'
                    ? 'bg-background text-amber-600 dark:text-amber-400 shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Cán cân (XK-NK)
              </button>
            </div>

            {/* Khung thời gian: Tháng / Kỳ / Quý */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Khung:</span>
              <select
                value={periodType}
                onChange={(e) => {
                  setPeriodType(e.target.value as PeriodType)
                  setPage(1)
                }}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground outline-none focus:border-ring"
              >
                <option value="THANG">Monthly (Tháng - Đến {latestPeriodInfo.month.short})</option>
                <option value="KY">Kỳ 15 ngày (Mới nhất: {latestPeriodInfo.ky.short})</option>
                <option value="QUY">Quý (Quarterly)</option>
              </select>
            </div>

            {/* Nút bấm nhanh chuyển đổi xem theo kỳ 15 ngày hoặc xem cả tháng */}
            {periodType === 'THANG' ? (
              <button
                type="button"
                onClick={() => {
                  setPeriodType('KY')
                  setPage(1)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                title={`Bấm để xem số liệu chi tiết từng kỳ 15 ngày (Mới nhất: ${latestPeriodInfo.ky.full})`}
              >
                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Xem kỳ 15 ngày ({latestPeriodInfo.ky.btn})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPeriodType('THANG')
                  setPage(1)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 transition-colors"
                title={`Bấm để xem số liệu tổng hợp cả tháng (Đến ${latestPeriodInfo.month.full})`}
              >
                <span className="size-1.5 rounded-full bg-sky-400" />
                <span>Xem cả Tháng ({latestPeriodInfo.month.short})</span>
              </button>
            )}

            {/* Kiểu giá trị: Trị giá / Lượng / MoM% / YoY% */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Kiểu giá trị:</span>
              <select
                value={valueType}
                onChange={(e) => setValueType(e.target.value as ValueDisplayType)}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground outline-none focus:border-ring"
              >
                <option value="value">Trị giá (Triệu USD)</option>
                <option value="quantity">Sản lượng (ĐVT)</option>
                <option value="unit_price">Đơn giá BQ (USD/ĐVT)</option>
                <option value="mom">Tăng trưởng MoM (%)</option>
                <option value="yoy">Tăng trưởng cùng kỳ YoY (%)</option>
              </select>
            </div>


            {/* Nhóm ngành */}
            {categoryOptions.length > 0 && (
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value)
                  setPage(1)
                }}
                className="h-8 max-w-[150px] truncate rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground outline-none focus:border-ring"
              >
                <option value="ALL">Tất cả nhóm ngành</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            {/* Phân loại FDI/Main */}
            <select
              value={datasetCategory}
              onChange={(e) => {
                setDatasetCategory(e.target.value as DatasetCategory)
                setPage(1)
              }}
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground outline-none focus:border-ring"
            >
              <option value="main">Tổng thể (Mặt hàng)</option>
              <option value="fdi">Khối FDI</option>
            </select>
          </div>
        </div>

        {/* Hàng 2: Tiêu đề + Nút Xuất Excel + Nút Ẩn/Hiện đồ thị */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
              {tableTitle}
            </span>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {filteredRows.length} mặt hàng
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Nút điều hướng các kỳ thời gian */}
            <div className="flex items-center rounded-lg border border-border bg-background p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  if (tableContainerRef.current) {
                    tableContainerRef.current.scrollBy({ left: -colWidth * 2, behavior: 'smooth' })
                  }
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                title="Xem các kỳ cũ hơn"
              >
                <ChevronLeft className="size-3.5" />
                <span className="hidden sm:inline">Kỳ cũ hơn</span>
              </button>
              <div className="h-4 w-px bg-border/80" />
              <button
                type="button"
                onClick={() => {
                  if (tableContainerRef.current) {
                    tableContainerRef.current.scrollBy({ left: colWidth * 2, behavior: 'smooth' })
                  }
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                title="Xem các kỳ mới hơn"
              >
                <span className="hidden sm:inline">Kỳ mới hơn</span>
                <ChevronRight className="size-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={exportToCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
            >
              <Download className="size-3.5 text-muted-foreground" />
              <span>Xuất CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isChartVisible) {
                  setIsChartVisible(true)
                  if (chartView === 'commodity' && selectedCommodities.length === 0) {
                    selectTop5()
                  }
                } else if (chartView === 'commodity' && selectedCommodities.length === 0) {
                  selectTop5()
                } else {
                  setIsChartVisible(false)
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              {isChartVisible && (chartView === 'balance' || selectedCommodities.length > 0) ? (
                <>
                  <EyeOff className="size-3.5 text-muted-foreground" />
                  <span>Ẩn đồ thị</span>
                </>
              ) : (
                <>
                  <Eye className="size-3.5 text-muted-foreground" />
                  <span>Hiện đồ thị</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── BẢNG MA TRẬN THEO THÁNG (PIVOT TABLE) ───────────────────────────── */}
      <div className="overflow-hidden rounded-xl border border-white/8 bg-[#212631] shadow-[0_4px_20px_rgba(0,0,0,0.25)]">
        <div
          ref={tableContainerRef}
          className="overflow-x-auto scroll-smooth [scroll-padding-left:384px] [scroll-snap-type:x_proximity]"
        >
          <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr className="bg-[#1a1d26] text-[#9EACB9]">
                <th className="sticky left-0 z-20 w-11 min-w-[44px] max-w-[44px] bg-[#1a1d26] px-2 py-3 text-center font-medium border-b border-white/8">
                  #
                </th>
                <th className="sticky left-[44px] z-20 w-[280px] min-w-[280px] max-w-[280px] bg-[#1a1d26] px-3 py-3 text-left font-semibold uppercase tracking-wider text-[#F0F3F6] border-b border-white/8">
                  Mặt hàng
                </th>
                <th className="sticky left-[324px] z-20 w-[60px] min-w-[60px] max-w-[60px] bg-[#1a1d26] px-1 py-3 text-center font-medium uppercase tracking-wider text-[#9EACB9] border-b border-r border-white/8 shadow-[3px_0_6px_-2px_rgba(0,0,0,0.4)]">
                  ĐVT
                </th>
                {displayColumns.map((col) => (
                  <th
                    key={col.key}
                    style={{ width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` }}
                    className="snap-start whitespace-nowrap px-3 py-3 text-right tabular-nums font-semibold uppercase tracking-wider text-[#F0F3F6] border-b border-white/8"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {/* 1. TỔNG TOÀN QUỐC / KHỐI FDI THEO HẢI QUAN (ĐƯA LÊN TRÊN ĐẦU) */}
              {filteredRows.length > 0 && valueType === 'value' && tradeBalanceData.length > 0 && !search && (
                <tr className="bg-sky-500/10 font-semibold text-xs">
                  <td className="sticky left-0 z-10 w-11 min-w-[44px] max-w-[44px] bg-[#16222f] px-2 py-2.5 text-center text-sky-400 font-bold border-b border-white/8">
                    ★
                  </td>
                  <td className="sticky left-[44px] z-10 w-[280px] min-w-[280px] max-w-[280px] bg-[#16222f] px-3 py-2.5 text-sky-300 border-b border-white/8">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <span className="font-bold">
                        {datasetCategory === 'fdi'
                          ? 'TỔNG KHỐI FDI (Theo TCHQ)'
                          : 'TỔNG TOÀN QUỐC (Theo TCHQ)'}
                      </span>
                      <span className="rounded bg-sky-500/20 px-1 py-0.5 text-[9px] text-sky-300 font-normal">
                        {datasetCategory === 'fdi' ? 'Doanh nghiệp FDI' : 'Toàn bộ hàng hóa'}
                      </span>
                    </div>
                  </td>
                  <td className="sticky left-[324px] z-10 w-[60px] min-w-[60px] max-w-[60px] bg-[#16222f] px-1 py-2.5 text-center text-[11px] text-[#9EACB9] border-b border-r border-white/8 shadow-[3px_0_6px_-2px_rgba(0,0,0,0.4)]">
                    Tr.USD
                  </td>
                  {displayColumns.map((col) => {
                    const tbPoint = tradeBalanceMap.get(col.key)
                    if (!tbPoint) {
                      return (
                        <td
                          key={col.key}
                          style={{ width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` }}
                          className="px-3 py-2.5 text-right text-muted-foreground/50 border-b border-white/8 whitespace-nowrap"
                        >
                          —
                        </td>
                      )
                    }
                    const isFdi = datasetCategory === 'fdi'
                    const val =
                      tradeType === 'EXPORT'
                        ? isFdi
                          ? tbPoint.export_fdi
                          : tbPoint.export
                        : tradeType === 'IMPORT'
                          ? isFdi
                            ? tbPoint.import_fdi
                            : tbPoint.import
                          : isFdi
                            ? tbPoint.balance_fdi
                            : tbPoint.balance
                    const inMillions = val / 1e6
                    const isNegative = inMillions < 0

                    return (
                      <td
                        key={col.key}
                        style={{ width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` }}
                        className={cn(
                          'px-3 py-2.5 text-right tabular-nums font-bold text-sky-200 border-b border-white/8 whitespace-nowrap',
                          tradeType === 'BALANCE' && (isNegative ? 'text-rose-400' : 'text-emerald-400'),
                        )}
                        title={`Số liệu chính thức Tổng cục Hải quan (${isFdi ? 'Khối FDI' : 'Toàn quốc'}): ${fmtNum(inMillions, 1)} triệu USD (${fmtNum(inMillions / 1000, 2)} tỷ USD)`}
                      >
                        {fmtNum(inMillions, 1)}
                      </td>
                    )
                  })}
                </tr>
              )}

              {/* 2. TỔNG CỘNG CÁC MẶT HÀNG ĐANG THEO DÕI */}
              {filteredRows.length > 0 && valueType === 'value' && (
                <tr className="bg-emerald-500/5 font-semibold">
                  <td className="sticky left-0 z-10 w-11 min-w-[44px] max-w-[44px] bg-[#1e2330] px-2 py-2.5 text-center text-emerald-400 font-bold border-b border-white/8">
                    ∑
                  </td>
                  <td className="sticky left-[44px] z-10 w-[280px] min-w-[280px] max-w-[280px] bg-[#1e2330] px-3 py-2.5 text-emerald-400 font-bold border-b border-white/8 whitespace-nowrap truncate">
                    TỔNG CỘNG ({filteredRows.length} mặt hàng)
                  </td>
                  <td className="sticky left-[324px] z-10 w-[60px] min-w-[60px] max-w-[60px] bg-[#1e2330] px-1 py-2.5 text-center text-[11px] text-[#9EACB9] border-b border-r border-white/8 shadow-[3px_0_6px_-2px_rgba(0,0,0,0.4)]">
                    Tr.USD
                  </td>
                  {displayColumns.map((col) => {
                    const tot = columnTotals[col.key]?.value ?? 0
                    return (
                      <td
                        key={col.key}
                        style={{ width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` }}
                        className={cn(
                          'px-3 py-2.5 text-right tabular-nums font-bold border-b border-white/8 whitespace-nowrap',
                          tradeType === 'BALANCE'
                            ? tot >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                            : 'text-[#F0F3F6]',
                        )}
                      >
                        {fmtNum(tot / 1e6, 1)}
                      </td>
                    )
                  })}
                </tr>
              )}

              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={displayColumns.length + 3}
                    className="px-4 py-12 text-center text-sm text-[#9EACB9]"
                  >
                    Không tìm thấy mặt hàng nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, idx) => {
                  const isSelected = selectedCommodities.includes(row.name)
                  const seriesColor = commodityColorMap.get(row.name)

                  return (
                    <tr
                      key={row.name}
                      onClick={() => toggleCommodity(row.name)}
                      className={cn(
                        'group cursor-pointer transition-colors',
                        isSelected
                          ? 'bg-primary/15 hover:bg-primary/20 font-medium'
                          : 'hover:bg-white/[0.04]',
                      )}
                    >
                      <td
                        className={cn(
                          'sticky left-0 z-10 w-11 min-w-[44px] max-w-[44px] px-2 py-2.5 text-center cursor-pointer transition-colors border-b border-white/5',
                          isSelected ? 'bg-[#1e2330]' : 'bg-[#1a1d26] group-hover:bg-[#252b3b]',
                        )}
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleCommodity(row.name)
                        }}
                      >
                        <div className="flex items-center justify-center pointer-events-none">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            readOnly
                            tabIndex={-1}
                            className="size-4 rounded border-border text-primary transition-all"
                            style={isSelected && seriesColor ? { accentColor: seriesColor } : undefined}
                            title={isSelected ? 'Bỏ chọn khỏi biểu đồ' : 'Tích chọn để vẽ biểu đồ mặt hàng này'}
                          />
                        </div>
                      </td>

                      <td
                        className={cn(
                          'sticky left-[44px] z-10 w-[280px] min-w-[280px] max-w-[280px] px-3 py-2.5 font-medium transition-colors border-b border-white/5',
                          isSelected
                            ? 'bg-[#1e2330] text-foreground font-semibold'
                            : 'bg-[#1a1d26] group-hover:bg-[#252b3b] text-foreground',
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isSelected && (
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: seriesColor }}
                            />
                          )}
                          <span className="truncate" title={row.name}>{row.name}</span>
                          <div className="ml-auto flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setMarketDrawerCommodity(row.name)
                              }}
                              className="inline-flex items-center justify-center rounded border border-sky-500/20 bg-sky-500/10 p-1 text-sky-400 opacity-75 transition-all hover:opacity-100 hover:bg-sky-500/20 cursor-pointer"
                              title={`Xem phân bổ thị trường (Mỹ, EU, Trung Quốc, Nhật...) của ${row.name}`}
                            >
                              <Globe2 className="size-3" />
                            </button>
                            {(() => {
                              const matched = getStocksForCustomsCommodity(row.name)
                              if (matched.length === 0) return null
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onSwitchToTierA?.(row.name)
                                  }}
                                  className="inline-flex shrink-0 items-center gap-0.5 rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/20 cursor-pointer"
                                  title={`Có ${matched.length} mã niêm yết liên quan: ${matched.map((s) => s.ticker).join(', ')}. Bấm để xem phân loại.`}
                                >
                                  <Building2 className="size-2.5" />
                                  <span>{matched.length} mã</span>
                                </button>
                              )
                            })()}
                          </div>
                        </div>
                      </td>

                      <td
                        className={cn(
                          'sticky left-[324px] z-10 w-[60px] min-w-[60px] max-w-[60px] px-1 py-2.5 text-center text-muted-foreground border-b border-r border-white/5 shadow-[3px_0_6px_-2px_rgba(0,0,0,0.4)] text-[11px] truncate',
                          isSelected ? 'bg-[#1e2330]' : 'bg-[#1a1d26] group-hover:bg-[#252b3b]',
                        )}
                        title={row.unit ?? '—'}
                      >
                        {row.unit ?? '—'}
                      </td>

                      {displayColumns.map((col) => {
                        const cell = row.values[col.key]
                        return (
                          <td
                            key={col.key}
                            style={{ width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` }}
                            className="px-3 py-2.5 text-right tabular-nums text-foreground border-b border-white/5 whitespace-nowrap"
                          >
                            <CellDisplay
                              cell={cell}
                              tradeType={tradeType}
                              valueType={valueType}
                            />
                          </td>
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        {filteredRows.length > pageSize && (
          <div className="flex flex-col gap-2 border-t border-border bg-card px-4 py-2.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              Hiển thị {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredRows.length)} trên{' '}
              {filteredRows.length} mặt hàng
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
                disabled={safePage === 1}
                className={cn(
                  'rounded-md border border-border px-2.5 py-1 font-medium transition-colors hover:text-foreground',
                  safePage === 1 && 'cursor-not-allowed opacity-40',
                )}
              >
                ← Trước
              </button>
              <span className="font-medium text-foreground">
                Trang {safePage}/{totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className={cn(
                  'rounded-md border border-border px-2.5 py-1 font-medium transition-colors hover:text-foreground',
                  safePage === totalPages && 'cursor-not-allowed opacity-40',
                )}
              >
                Sau →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Phân bổ Thị trường / Quốc gia theo Mặt hàng */}
      <CustomsMarketDrawer
        commodity={marketDrawerCommodity}
        initialTradeType={tradeType === 'IMPORT' ? 'IMPORT' : 'EXPORT'}
        onClose={() => setMarketDrawerCommodity(null)}
      />
    </div>
  )
}

function CellDisplay({
  cell,
  tradeType,
  valueType,
}: {
  cell?: PivotCell
  tradeType: TradeType
  valueType: ValueDisplayType
}) {
  if (!cell) return <span className="text-muted-foreground/50">—</span>

  if (valueType === 'value') {
    const val =
      tradeType === 'EXPORT'
        ? cell.exportValue
        : tradeType === 'IMPORT'
          ? cell.importValue
          : cell.balanceValue

    if (val == null) return <span className="text-muted-foreground/50">—</span>

    const inMillions = val / 1e6
    const isNegative = inMillions < 0

    return (
      <span
        className={cn(
          tradeType === 'BALANCE' && isNegative && 'text-rose-600 dark:text-rose-400 font-medium',
          tradeType === 'BALANCE' && !isNegative && val > 0 && 'text-emerald-600 dark:text-emerald-400 font-medium',
        )}
      >
        {fmtNum(inMillions, 1)}
      </span>
    )
  }

  if (valueType === 'quantity') {
    const qty =
      tradeType === 'EXPORT'
        ? cell.exportQty
        : tradeType === 'IMPORT'
          ? cell.importQty
          : cell.exportQty != null || cell.importQty != null
            ? (cell.exportQty ?? 0) - (cell.importQty ?? 0)
            : null
    if (qty == null) return <span className="text-muted-foreground/50">—</span>
    return (
      <span
        className={cn(
          tradeType === 'BALANCE' && qty < 0 && 'text-rose-600 dark:text-rose-400 font-medium',
          tradeType === 'BALANCE' && qty > 0 && 'text-emerald-600 dark:text-emerald-400 font-medium',
        )}
      >
        {fmtInt(qty)}
      </span>
    )
  }

  if (valueType === 'unit_price') {
    const up =
      tradeType === 'EXPORT'
        ? cell.exportUnitPrice
        : tradeType === 'IMPORT'
          ? cell.importUnitPrice
          : cell.exportUnitPrice ?? cell.importUnitPrice ?? null
    if (up == null || !Number.isFinite(up)) return <span className="text-muted-foreground/50">—</span>
    return (
      <span
        className="text-amber-300 font-medium"
        title={`Đơn giá bình quân: $${fmtNum(up, 2)} / ${cell.unit || 'ĐVT'}`}
      >
        ${fmtNum(up, up >= 100 ? 0 : 1)}
      </span>
    )
  }

  if (valueType === 'mom') {
    const mom =
      tradeType === 'EXPORT'
        ? cell.exportMoM
        : tradeType === 'IMPORT'
          ? cell.importMoM
          : cell.balanceMoM

    if (mom == null) return <span className="text-muted-foreground/50">—</span>

    const isUp = mom >= 0
    const isExtreme = Math.abs(mom) > 999
    const labelText = isExtreme ? (isUp ? '>999%' : '<-999%') : `${isUp ? '+' : ''}${mom.toFixed(1)}%`
    return (
      <span
        title={isExtreme ? `Biến động thực: ${isUp ? '+' : ''}${mom.toFixed(1)}% (nền kỳ trước nhỏ hoặc đổi dấu)` : undefined}
        className={cn(
          'inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-medium',
          isUp
            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
        )}
      >
        {labelText}
      </span>
    )
  }

  if (valueType === 'yoy') {
    const yoy =
      tradeType === 'EXPORT'
        ? cell.exportYoY
        : tradeType === 'IMPORT'
          ? cell.importYoY
          : cell.balanceYoY

    if (yoy == null) return <span className="text-muted-foreground/50">—</span>

    const isUp = yoy >= 0
    const isExtreme = Math.abs(yoy) > 999
    const labelText = isExtreme ? (isUp ? '>999%' : '<-999%') : `${isUp ? '+' : ''}${yoy.toFixed(1)}%`
    return (
      <span
        title={isExtreme ? `Biến động thực: ${isUp ? '+' : ''}${yoy.toFixed(1)}% (nền cùng kỳ nhỏ hoặc đổi dấu)` : undefined}
        className={cn(
          'inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-medium',
          isUp
            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
        )}
      >
        {labelText}
      </span>
    )
  }

  return null
}


function MatrixChartTooltip({
  active,
  payload,
  label,
  chartMode,
  colorMap,
  unitMap,
}: {
  active?: boolean
  payload?: any[]
  label?: string
  chartMode: ChartMode
  colorMap: Map<string, string>
  unitMap: Map<string, string | null>
}) {
  if (!active || !payload || payload.length === 0) return null

  const fullLabel = payload[0]?.payload?.fullLabel ?? label

  return (
    <div className="min-w-[200px] rounded-lg border border-border bg-card/95 p-3 text-xs shadow-xl backdrop-blur">
      <p className="mb-2 font-semibold text-foreground border-b border-border/70 pb-1">
        {fullLabel}
      </p>
      <div className="space-y-1.5 max-h-56 overflow-y-auto">
        {payload.map((entry) => {
          if (entry.value == null) return null
          const color = colorMap.get(entry.name) ?? entry.color ?? entry.fill
          const unit = unitMap.get(entry.name) || 'ĐVT'
          const formattedVal =
            chartMode === 'pct'
              ? `${entry.value >= 0 ? '+' : ''}${entry.value}%`
              : chartMode === 'quantity'
                ? `${fmtInt(entry.value)} ${unit}`
                : chartMode === 'unit_price'
                  ? `$${fmtNum(entry.value, 1)} / ${unit}`
                  : `${fmtNum(entry.value, 1)} triệu USD`

          return (
            <div key={entry.name} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="max-w-[160px] truncate">{entry.name}</span>
              </span>
              <span className="font-medium tabular-nums text-foreground">
                {formattedVal}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
