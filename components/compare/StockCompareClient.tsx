'use client'

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import {
  GitCompareArrows,
  Plus,
  X,
  Search,
  Download,
  Share2,
  Check,
  TrendingUp,
  BarChart3,
  Radar as RadarIcon,
  AlertCircle,
  RotateCcw,
  Trophy,
  Sparkles,
  ExternalLink,
  Crown,
  Activity,
  Users,
  ShieldAlert,
  ShieldCheck,
  Radio,
  Flame,
  Landmark,
  Lock,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts'
import { StockLink } from '@/components/stock-link'
import { removeVietnameseAccents, type LiteStockItem } from '@/lib/stock-utils'
import { useAuth } from '@/lib/use-auth'
import { cn } from '@/lib/utils'
import type {
  ComparePeriod,
  CompareRange,
  CompareStockItem,
  StockComparePayload,
} from '@/lib/stock-compare-service'

interface StockCompareClientProps {
  initialPayload: StockComparePayload
}

const SLOT_COLORS = [
  { hex: '#10b981', badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500 dark:bg-emerald-400' },
  { hex: '#0ea5e9', badge: 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300', dot: 'bg-sky-500 dark:bg-sky-400' },
  { hex: '#f59e0b', badge: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300', dot: 'bg-amber-500 dark:bg-amber-400' },
  { hex: '#8b5cf6', badge: 'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300', dot: 'bg-violet-500 dark:bg-violet-400' },
]

const PRESET_GROUPS: Array<{ label: string; symbols: string[] }> = [
  { label: 'Thép', symbols: ['HPG', 'HSG', 'NKG'] },
  { label: 'Ngân hàng', symbols: ['VCB', 'ACB', 'MBB', 'CTG'] },
  { label: 'Bán lẻ', symbols: ['MWG', 'FRT', 'DGW', 'PNJ'] },
  { label: 'Cảng biển', symbols: ['GMD', 'HAH', 'VSC', 'PHP'] },
  { label: 'Công nghệ', symbols: ['FPT', 'CMG', 'CTR', 'FOX'] },
  { label: 'Thủy sản', symbols: ['VHC', 'ANV', 'FMC', 'IDI'] },
]

const RANGE_OPTIONS: Array<{ id: CompareRange; label: string }> = [
  { id: '3m', label: '3T' },
  { id: '6m', label: '6T' },
  { id: '1y', label: '1N' },
  { id: '3y', label: '3N' },
  { id: '5y', label: '5N' },
]

type FinancialMetricKey = 'revenue' | 'netProfit' | 'roe' | 'grossMargin' | 'netMargin'

const FINANCIAL_METRICS: Array<{ key: FinancialMetricKey; label: string; unit: string; chart: 'bar' | 'line' }> = [
  { key: 'revenue', label: 'Doanh thu', unit: 'tỷ', chart: 'bar' },
  { key: 'netProfit', label: 'Lãi ròng', unit: 'tỷ', chart: 'bar' },
  { key: 'roe', label: 'ROE', unit: '%', chart: 'line' },
  { key: 'grossMargin', label: 'Biên LN gộp', unit: '%', chart: 'line' },
  { key: 'netMargin', label: 'Biên LN ròng', unit: '%', chart: 'line' },
]

function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })
}

function fmtPct(v: number | null | undefined, showSign = false): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const sign = showSign && v > 0 ? '+' : ''
  return `${sign}${v.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
}

type BetterMode = 'higher' | 'lower_positive' | 'lower_nonneg' | 'none'

interface MetricRowDef {
  id: string
  label: string
  hint?: string
  better: BetterMode
  vipOnly?: boolean
  hasVipData?: (s: CompareStockItem) => boolean
  showAvg?: boolean
  getValue: (s: CompareStockItem) => number | null
  format: (v: number | null, s: CompareStockItem) => string
  formatAvg?: (v: number | null) => string
  colorBySign?: boolean
}

interface MetricGroupDef {
  id: string
  shortLabel: string
  title: string
  rows: MetricRowDef[]
}

const METRIC_GROUPS: MetricGroupDef[] = [
  {
    id: 'valuation',
    shortLabel: 'Định giá',
    title: 'Định giá & Quy mô',
    rows: [
      {
        id: 'price',
        label: 'Thị giá (k VNĐ)',
        better: 'none',
        showAvg: false,
        getValue: (s) => s.price,
        format: (v) => (v != null ? `${fmtNum(v, v < 100 ? 2 : 1)} k₫` : '—'),
      },
      {
        id: 'marketCap',
        label: 'Vốn hóa (Tỷ VNĐ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.marketCap,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'pe',
        label: 'P/E niêm yết (lần)',
        better: 'lower_positive',
        showAvg: true,
        getValue: (s) => s.pe,
        format: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : v != null && v < 0 ? 'Âm' : '—'),
        formatAvg: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'peAdjusted',
        label: 'P/E Thực (sau Quỹ KTPL)',
        hint: 'Đặc quyền Hội viên VIP: P/E điều chỉnh sau khi trừ phần lợi nhuận trích Quỹ Khen thưởng Phúc lợi ngoài cổ đông',
        better: 'lower_positive',
        vipOnly: true,
        showAvg: true,
        getValue: (s) => s.peAdjusted ?? s.pe,
        format: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
        formatAvg: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'ktplRate',
        label: 'Tỷ lệ trích Quỹ KTPL (%)',
        hint: 'Đặc quyền Hội viên VIP: Tỷ lệ LNST trích Quỹ KTPL & thưởng BĐH — càng thấp càng có lợi cho cổ đông thiểu số',
        better: 'lower_nonneg',
        vipOnly: true,
        showAvg: true,
        getValue: (s) => s.ktplRate,
        format: (v) => (v != null ? fmtPct(v) : '—'),
        formatAvg: (v) => fmtPct(v),
      },
      {
        id: 'pb',
        label: 'P/B (lần)',
        better: 'lower_positive',
        showAvg: true,
        getValue: (s) => s.pb,
        format: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
        formatAvg: (v) => (v != null && v > 0 ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'eps',
        label: 'EPS (VNĐ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.eps,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'bvps',
        label: 'BVPS (VNĐ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.bvps,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
    ],
  },
  {
    id: 'profitability',
    shortLabel: 'Sinh lời',
    title: 'Hiệu quả Sinh lời & Biên lợi nhuận',
    rows: [
      {
        id: 'roe',
        label: 'ROE (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.roe,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
        colorBySign: true,
      },
      {
        id: 'roa',
        label: 'ROA (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.roa,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
        colorBySign: true,
      },
      {
        id: 'grossMargin',
        label: 'Biên lợi nhuận gộp (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.grossMargin,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
      },
      {
        id: 'netMargin',
        label: 'Biên lợi nhuận ròng (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.netMargin,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
        colorBySign: true,
      },
    ],
  },
  {
    id: 'growth',
    shortLabel: 'Tăng trưởng',
    title: 'Kết quả Kinh doanh & Tăng trưởng',
    rows: [
      {
        id: 'revenue',
        label: 'Doanh thu thuần (Tỷ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.revenue,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'netProfit',
        label: 'Lợi nhuận sau thuế CĐ mẹ (Tỷ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.netProfit,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
        colorBySign: true,
      },
      {
        id: 'revenueGrowthYoY',
        label: 'Tăng trưởng Doanh thu YoY (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.revenueGrowthYoY,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'netProfitGrowthYoY',
        label: 'Tăng trưởng Lãi ròng YoY (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.netProfitGrowthYoY,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'planProfitGrowthY',
        label: 'Kế hoạch tăng trưởng LN năm (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.planProfitGrowthY,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
        colorBySign: true,
      },
    ],
  },
  {
    id: 'health',
    shortLabel: 'Tài chính',
    title: 'Sức khỏe Tài chính & Bảng Cân đối',
    rows: [
      {
        id: 'assets',
        label: 'Tổng tài sản (Tỷ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.assets,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'equity',
        label: 'Vốn chủ sở hữu (Tỷ)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.equity,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'debtToEquity',
        label: 'Nợ phải trả / VCSH (lần)',
        better: 'lower_nonneg',
        showAvg: true,
        getValue: (s) => s.debtToEquity,
        format: (v) => (v != null ? `${fmtNum(v, 2)}x` : '—'),
        formatAvg: (v) => (v != null ? `${fmtNum(v, 2)}x` : '—'),
      },
      {
        id: 'equityToAssets',
        label: 'Tỷ lệ VCSH / Tổng tài sản (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.equityToAssets,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
      },
      {
        id: 'inventory',
        label: 'Hàng tồn kho (Tỷ)',
        better: 'none',
        showAvg: true,
        getValue: (s) => s.inventory,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'receivables',
        label: 'Khoản phải thu (Tỷ)',
        better: 'none',
        showAvg: true,
        getValue: (s) => s.receivables,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
    ],
  },
  {
    id: 'dividend',
    shortLabel: 'Cổ tức & Giá',
    title: 'Cổ tức & Hiệu suất Giá',
    rows: [
      {
        id: 'div',
        label: 'Cổ tức tiền mặt (VNĐ/cp)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.div,
        format: (v) => (v != null && v > 0 ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null && v > 0 ? fmtNum(v, 0) : '—'),
      },
      {
        id: 'dy',
        label: 'Tỷ suất cổ tức hiện tại (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.dy,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
      },
      {
        id: 'dy3yAvg',
        label: 'Tỷ suất cổ tức TB 3 năm (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.dy3yAvg,
        format: (v) => fmtPct(v),
        formatAvg: (v) => fmtPct(v),
      },
      {
        id: 'changeYtd',
        label: 'Biến động YTD (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.changeYtd,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'change1y',
        label: 'Biến động 1 năm (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.change1y,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'change3y',
        label: 'Biến động 3 năm (%)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.change3y,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
        colorBySign: true,
      },
      {
        id: 'rsi14',
        label: 'RSI (14 phiên)',
        better: 'none',
        showAvg: true,
        getValue: (s) => s.rsi14,
        format: (v) => (v != null ? fmtNum(v, 1) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 1) : '—'),
      },
      {
        id: 'volume20d',
        label: 'KLGD TB 20 phiên (cp)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => s.volume20d,
        format: (v) => (v != null ? fmtNum(v, 0) : '—'),
        formatAvg: (v) => (v != null ? fmtNum(v, 0) : '—'),
      },
    ],
  },
  {
    id: 'signals',
    shortLabel: 'Tín hiệu & Dòng tiền',
    title: 'Dòng Tiền Thông Minh, Cờ Rủi Ro & Nghiên Cứu AI',
    rows: [
      {
        id: 'redFlagFailCount',
        label: 'Cờ đỏ rủi ro BCTC',
        hint: 'Số cờ rủi ro mức độ nặng phát hiện tự động từ dòng tiền CFO, đòn bẩy, kiểm toán, pha loãng & cổ tức (càng thấp càng an toàn)',
        better: 'lower_nonneg',
        showAvg: true,
        getValue: (s) => (s.redFlag ? s.redFlag.failCount : null),
        format: (v, s) => {
          if (!s.redFlag || v == null) return '—'
          if (v === 0 && s.redFlag.warnCount === 0) return '0 (An toàn)'
          if (v === 0) return `0 (${s.redFlag.warnCount} lưu ý)`
          return `${v} cờ đỏ`
        },
        formatAvg: (v) => (v != null ? `${fmtNum(v, 1)} cờ` : '—'),
      },
      {
        id: 'fundCount',
        label: 'Số Quỹ mở nắm giữ',
        hint: 'Số quỹ mở tại Việt Nam đang nắm giữ cổ phiếu trong danh mục Top Holdings (/quy-mo)',
        better: 'higher',
        showAvg: true,
        getValue: (s) => (s.smartMoney ? s.smartMoney.fundCount : null),
        format: (v, s) => {
          if (v == null) return '—'
          if (v === 0) return '0 quỹ'
          const w = s.smartMoney?.avgFundWeightPct
          return w != null ? `${v} quỹ (${fmtNum(w, 1)}%)` : `${v} quỹ`
        },
        formatAvg: (v) => (v != null ? `${fmtNum(v, 1)} quỹ` : '—'),
      },
      {
        id: 'brokerUpsidePct',
        label: 'Upside đồng thuận CTCK (90N)',
        hint: 'Biên độ tăng giá so với giá mục tiêu bình quân các CTCK phát hành trong 90 ngày gần nhất',
        better: 'higher',
        showAvg: true,
        colorBySign: true,
        getValue: (s) => s.smartMoney?.brokerUpsidePct ?? null,
        format: (v, s) => {
          if (v == null) return '—'
          const tpK = s.smartMoney?.brokerAvgTargetVnd ? Math.round(s.smartMoney.brokerAvgTargetVnd / 100) / 10 : null
          return tpK != null ? `${fmtPct(v, true)} (${fmtNum(tpK, 1)}k)` : fmtPct(v, true)
        },
        formatAvg: (v) => fmtPct(v, true),
      },
      {
        id: 'brokerRaised90d',
        label: 'CTCK nâng giá mục tiêu (90N)',
        hint: 'Số CTCK nâng giá mục tiêu so với lần khuyến nghị liền trước trong 90 ngày qua',
        better: 'higher',
        showAvg: true,
        getValue: (s) => (s.smartMoney ? s.smartMoney.brokerRaised90d : null),
        format: (v, s) => {
          if (!s.smartMoney || v == null) return '—'
          const low = s.smartMoney.brokerLowered90d
          if (v === 0 && low === 0) return '0'
          return low > 0 ? `+${v} / -${low}` : `+${v} nâng`
        },
        formatAvg: (v) => (v != null ? fmtNum(v, 1) : '—'),
      },
      {
        id: 'aiScore',
        label: 'Điểm Nghiên cứu AI (3-Engine)',
        hint: 'Đặc quyền Hội viên VIP: Điểm định giá động hàng ngày tại thị giá hôm nay (/nghien-cuu-ai)',
        better: 'higher',
        vipOnly: true,
        hasVipData: (s) => Boolean(s.aiResearch),
        showAvg: true,
        getValue: (s) => s.aiResearch?.currentScore ?? null,
        format: (v, s) =>
          v != null
            ? `${fmtNum(v, 1)}đ${s.aiResearch?.currentClassification ? ` (${s.aiResearch.currentClassification})` : ''}`
            : '—',
        formatAvg: (v) => (v != null ? `${fmtNum(v, 1)}đ` : '—'),
      },
      {
        id: 'aiUpside',
        label: 'Upside SOTP / RNAV (AI)',
        hint: 'Đặc quyền Hội viên VIP: Tiềm năng tăng giá so với định giá tài sản SOTP/FV5 trong Nghiên cứu AI',
        better: 'higher',
        vipOnly: true,
        hasVipData: (s) => Boolean(s.aiResearch),
        showAvg: true,
        colorBySign: true,
        getValue: (s) => s.aiResearch?.upside ?? null,
        format: (v) => fmtPct(v, true),
        formatAvg: (v) => fmtPct(v, true),
      },
    ],
  },
]

const TOTAL_METRIC_COUNT = METRIC_GROUPS.reduce((sum, g) => sum + g.rows.length, 0)

function findBestTickerForRow(stocks: CompareStockItem[], row: MetricRowDef, isVip: boolean): string | null {
  if (row.better === 'none' || stocks.length < 2) return null
  if (row.vipOnly && !isVip) return null
  const candidates: Array<{ ticker: string; val: number }> = []
  for (const s of stocks) {
    const val = row.getValue(s)
    if (val == null || !Number.isFinite(val)) continue
    if (row.better === 'lower_positive' && val <= 0) continue
    if (row.better === 'lower_nonneg' && val < 0) continue
    candidates.push({ ticker: s.ticker, val })
  }
  if (candidates.length < 2) return null
  candidates.sort((a, b) => (row.better === 'higher' ? b.val - a.val : a.val - b.val))
  if (candidates[0].val === candidates[1].val) return null
  return candidates[0].ticker
}

function calcGroupAverageForRow(stocks: CompareStockItem[], row: MetricRowDef, isVip: boolean): number | null {
  if (!row.showAvg || stocks.length < 2) return null
  if (row.vipOnly && !isVip) return null
  const vals: number[] = []
  for (const s of stocks) {
    const val = row.getValue(s)
    if (val == null || !Number.isFinite(val)) continue
    if (row.better === 'lower_positive' && val <= 0) continue
    vals.push(val)
  }
  if (vals.length < 2) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

export function StockCompareClient({ initialPayload }: StockCompareClientProps) {
  const { isVip: clientIsVip } = useAuth()
  const [payload, setPayload] = useState<StockComparePayload>(initialPayload)
  const [symbols, setSymbols] = useState<string[]>(initialPayload.symbols)
  const [period, setPeriod] = useState<ComparePeriod>(initialPayload.period)
  const [range, setRange] = useState<CompareRange>(initialPayload.range)
  const [finMetric, setFinMetric] = useState<FinancialMetricKey>('revenue')
  const [showVnIndex, setShowVnIndex] = useState<boolean>(true)
  const [activeTableGroup, setActiveTableGroup] = useState<string>('all')

  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [inputNotice, setInputNotice] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  const effectiveIsVip = Boolean(payload.isVip || clientIsVip)

  // Search autocomplete backed by cached /api/stocks/lite
  const [allStocksLite, setAllStocksLite] = useState<LiteStockItem[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const searchBoxRef = useRef<HTMLDivElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const validTickerSet = useMemo(() => {
    const set = new Set<string>()
    for (const s of allStocksLite) {
      if (s?.t) set.add(s.t.toUpperCase())
    }
    return set
  }, [allStocksLite])

  useEffect(() => {
    let cancelled = false
    fetch('/api/stocks/lite')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setAllStocksLite(data.items)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Hủy request đang chạy khi unmount component
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const syncUrlParams = useCallback(
    (nextSymbols: string[], nextPeriod: ComparePeriod, nextRange: CompareRange) => {
      if (typeof window === 'undefined') return
      const url = new URL(window.location.href)
      url.searchParams.set('ma', nextSymbols.join(','))
      if (nextPeriod !== 'annual') url.searchParams.set('period', nextPeriod)
      else url.searchParams.delete('period')
      if (nextRange !== '1y') url.searchParams.set('range', nextRange)
      else url.searchParams.delete('range')
      window.history.replaceState({}, '', url.pathname + url.search)
    },
    []
  )

  const fetchCompareData = useCallback(
    async (nextSymbols: string[], nextPeriod: ComparePeriod, nextRange: CompareRange) => {
      if (nextSymbols.length === 0) return
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setLoading(true)
      setFetchError(null)
      setInputNotice(null)

      try {
        const params = new URLSearchParams({
          symbols: nextSymbols.join(','),
          period: nextPeriod,
          range: nextRange,
        })
        const res = await fetch(`/api/compare?${params.toString()}`, { signal: controller.signal })
        const json = await res.json().catch(() => null)
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `HTTP ${res.status}`)
        }
        setPayload(json)
        setSymbols(json.symbols || nextSymbols)
        syncUrlParams(json.symbols || nextSymbols, nextPeriod, nextRange)
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        console.error('[StockCompare] Fetch error:', err)
        setFetchError(err?.message || 'Không thể tải dữ liệu so sánh cổ phiếu. Vui lòng thử lại.')
      } finally {
        if (abortRef.current === controller) {
          setLoading(false)
        }
      }
    },
    [syncUrlParams]
  )

  // Tự động nạp lại bản VIP nếu người dùng đăng nhập Hội viên VIP phía client sau khi SSR đã trả bản Free
  useEffect(() => {
    if (clientIsVip && !payload.isVip && symbols.length > 0) {
      fetchCompareData(symbols, period, range)
    }
  }, [clientIsVip, payload.isVip, symbols, period, range, fetchCompareData])

  const handleUpdateSymbols = useCallback(
    (nextSymbols: string[]) => {
      const cleaned = Array.from(new Set(nextSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean))).slice(0, 4)
      if (cleaned.length === 0) return
      setSymbols(cleaned)
      fetchCompareData(cleaned, period, range)
    },
    [fetchCompareData, period, range]
  )

  const handleAddSymbol = useCallback(
    (ticker: string) => {
      const sym = ticker.trim().toUpperCase()
      if (!/^[A-Z0-9]{2,6}$/.test(sym)) {
        setInputNotice('Mã cổ phiếu không hợp lệ (2–6 ký tự chữ/số).')
        return
      }
      if (validTickerSet.size > 0 && !validTickerSet.has(sym)) {
        setInputNotice(`Không tìm thấy mã "${sym}" trên sàn HOSE/HNX/UPCOM.`)
        return
      }
      if (symbols.includes(sym)) {
        setInputNotice(`Mã ${sym} đã có trong danh sách so sánh.`)
        setSearchInput('')
        setDropdownOpen(false)
        return
      }
      if (symbols.length >= 4) {
        setInputNotice('Tối đa so sánh cùng lúc 4 cổ phiếu.')
        setSearchInput('')
        setDropdownOpen(false)
        return
      }
      setInputNotice(null)
      setSearchInput('')
      setDropdownOpen(false)
      handleUpdateSymbols([...symbols, sym])
    },
    [symbols, validTickerSet, handleUpdateSymbols]
  )

  const handleRemoveSymbol = useCallback(
    (ticker: string) => {
      if (symbols.length <= 1) return
      handleUpdateSymbols(symbols.filter((s) => s !== ticker))
    },
    [symbols, handleUpdateSymbols]
  )

  const handleChangePeriod = useCallback(
    (nextPeriod: ComparePeriod) => {
      if (nextPeriod === period) return
      setPeriod(nextPeriod)
      fetchCompareData(symbols, nextPeriod, range)
    },
    [fetchCompareData, symbols, period, range]
  )

  const handleChangeRange = useCallback(
    (nextRange: CompareRange) => {
      if (nextRange === range) return
      setRange(nextRange)
      fetchCompareData(symbols, period, nextRange)
    },
    [fetchCompareData, symbols, period, range]
  )

  const suggestions = useMemo(() => {
    const q = removeVietnameseAccents(searchInput.trim().toLowerCase())
    if (!q || allStocksLite.length === 0) return []
    const exactStarts: LiteStockItem[] = []
    const others: LiteStockItem[] = []
    for (const s of allStocksLite) {
      if (symbols.includes(s.t.toUpperCase())) continue
      const tLow = s.t.toLowerCase()
      if (tLow.startsWith(q)) {
        exactStarts.push(s)
      } else {
        const hay = removeVietnameseAccents(`${s.t} ${s.n} ${s.s2 || s.s || ''}`.toLowerCase())
        if (hay.includes(q)) others.push(s)
      }
      if (exactStarts.length + others.length >= 24) break
    }
    return [...exactStarts, ...others].slice(0, 8)
  }, [searchInput, allStocksLite, symbols])

  const stocks = payload.stocks || []

  // Cố định màu theo ticker (ưu tiên vị trí trong stocks hiện có để không lệch màu khi đổi mã)
  const colorMap = useMemo(() => {
    const m = new Map<string, (typeof SLOT_COLORS)[number]>()
    symbols.forEach((sym, idx) => {
      m.set(sym, SLOT_COLORS[idx % SLOT_COLORS.length])
    })
    stocks.forEach((s, idx) => {
      if (!m.has(s.ticker)) m.set(s.ticker, SLOT_COLORS[idx % SLOT_COLORS.length])
    })
    return m
  }, [symbols, stocks])

  // Kiểm tra xem nhóm đang so sánh có dữ liệu Biên LN gộp hay không (Ngân hàng không có chỉ tiêu này)
  const hasAnyGrossMargin = useMemo(() => {
    return stocks.some((s) => (s.history || []).some((h) => h.grossMargin != null))
  }, [stocks])

  useEffect(() => {
    if (finMetric === 'grossMargin' && !hasAnyGrossMargin) {
      setFinMetric('netMargin')
    }
  }, [finMetric, hasAnyGrossMargin])

  const availableFinancialMetrics = useMemo(
    () => FINANCIAL_METRICS.filter((m) => m.key !== 'grossMargin' || hasAnyGrossMargin),
    [hasAnyGrossMargin]
  )

  // Price chart data flattened for Recharts (bao gồm đường chuẩn VN-Index)
  const priceChartData = useMemo(() => {
    return (payload.priceSeries || []).map((pt) => ({
      date: pt.date,
      shortDate: pt.date.slice(0, 5),
      ...pt.values,
      _raw: pt.rawPrices,
    }))
  }, [payload.priceSeries])

  // Tổng hợp hiệu suất cuối kỳ so với đầu kỳ + Alpha so với VN-Index
  const latestPerformance = useMemo(() => {
    if (priceChartData.length === 0) return null
    const last = priceChartData[priceChartData.length - 1] as Record<string, any>
    const vniPct = typeof last?.VNINDEX === 'number' ? last.VNINDEX : null
    return {
      vniPct,
      byTicker: stocks.map((s) => {
        const pct = typeof last?.[s.ticker] === 'number' ? (last[s.ticker] as number) : null
        const alpha = pct != null && vniPct != null ? pct - vniPct : null
        return { ticker: s.ticker, pct, alpha }
      }),
    }
  }, [priceChartData, stocks])

  // Radar chart data (5 dimensions)
  const radarChartData = useMemo(() => {
    const dims: Array<{ subject: string; key: keyof CompareStockItem['radar'] }> = [
      { subject: 'Định giá', key: 'valuation' },
      { subject: 'Sinh lời', key: 'profitability' },
      { subject: 'Tăng trưởng', key: 'growth' },
      { subject: 'Tài chính', key: 'health' },
      { subject: 'Cổ tức & Giá', key: 'dividend' },
    ]
    return dims.map((d) => {
      const row: Record<string, string | number> = { subject: d.subject }
      for (const s of stocks) {
        row[s.ticker] = s.radar[d.key]
      }
      return row
    })
  }, [stocks])

  // Multi-period financial comparison chart data — SẮP XẾP CHUẨN THEO NGÀY ISO (h.date)
  const financialChartData = useMemo(() => {
    const labelToDate = new Map<string, string>()
    const perStockByLabel = new Map<string, Map<string, number | null>>()

    for (const s of stocks) {
      const m = new Map<string, number | null>()
      for (const h of s.history || []) {
        const prevDate = labelToDate.get(h.label)
        if (!prevDate || (h.date && h.date > prevDate)) {
          labelToDate.set(h.label, h.date || h.label)
        }
        m.set(h.label, h[finMetric])
      }
      perStockByLabel.set(s.ticker, m)
    }

    const sortedLabels = Array.from(labelToDate.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([label]) => label)

    const recentLabels = sortedLabels.slice(-8)
    return recentLabels.map((label) => {
      const row: Record<string, string | number | null> = { label }
      for (const s of stocks) {
        row[s.ticker] = perStockByLabel.get(s.ticker)?.get(label) ?? null
      }
      return row
    })
  }, [stocks, finMetric])

  const activeFinMeta =
    availableFinancialMetrics.find((m) => m.key === finMetric) || availableFinancialMetrics[0]

  // 4 Thẻ tóm tắt "Ai dẫn đầu từng hạng mục"
  const categoryLeaders = useMemo(() => {
    if (stocks.length < 2) return null

    const pickMinPos = (fn: (s: CompareStockItem) => number | null) => {
      const valid = stocks
        .map((s) => ({ s, v: fn(s) }))
        .filter((x): x is { s: CompareStockItem; v: number } => x.v != null && x.v > 0)
        .sort((a, b) => a.v - b.v)
      return valid[0] || null
    }
    const pickMax = (fn: (s: CompareStockItem) => number | null) => {
      const valid = stocks
        .map((s) => ({ s, v: fn(s) }))
        .filter((x): x is { s: CompareStockItem; v: number } => x.v != null && Number.isFinite(x.v))
        .sort((a, b) => b.v - a.v)
      return valid[0] || null
    }

    const cheapest = pickMinPos((s) => (effectiveIsVip && s.peAdjusted && s.peAdjusted > 0 ? s.peAdjusted : s.pe))
    const bestRoe = pickMax((s) => s.roe)
    const bestGrowth = pickMax((s) => s.netProfitGrowthYoY)
    const bestDiv = pickMax((s) => (s.dy != null && s.dy > 0 ? s.dy : null))

    return { cheapest, bestRoe, bestGrowth, bestDiv }
  }, [stocks, effectiveIsVip])

  const visibleTableGroups = useMemo(
    () => (activeTableGroup === 'all' ? METRIC_GROUPS : METRIC_GROUPS.filter((g) => g.id === activeTableGroup)),
    [activeTableGroup]
  )

  const handleCopyShareLink = useCallback(() => {
    if (typeof window === 'undefined') return
    syncUrlParams(symbols, period, range)
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => {
        setCopiedLink(true)
        setTimeout(() => setCopiedLink(false), 2000)
      })
      .catch(() => {})
  }, [symbols, period, range, syncUrlParams])

  const handleExportCsv = useCallback(() => {
    if (stocks.length === 0) return
    const escapeCell = (v: unknown) => {
      const str = v == null ? '' : String(v)
      return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
    }
    const header = [
      'Nhom chi tieu',
      'Chi tieu',
      ...stocks.map((s) => s.ticker),
      ...(stocks.length >= 2 ? ['TB Nhom'] : []),
    ]
    const lines = [header.map(escapeCell).join(',')]

    for (const grp of METRIC_GROUPS) {
      for (const r of grp.rows) {
        const vals = stocks.map((s) => {
          if (r.vipOnly && !effectiveIsVip) return 'Khoa VIP'
          return r.format(r.getValue(s), s)
        })
        const avgVal = calcGroupAverageForRow(stocks, r, effectiveIsVip)
        const avgStr = r.vipOnly && !effectiveIsVip ? 'Khoa VIP' : avgVal != null && r.formatAvg ? r.formatAvg(avgVal) : '—'
        lines.push([grp.title, r.label, ...vals, ...(stocks.length >= 2 ? [avgStr] : [])].map(escapeCell).join(','))
      }
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `SoSanh_${stocks.map((s) => s.ticker).join('_')}_${period}_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [stocks, effectiveIsVip, period])

  const leaderStock = useMemo(() => {
    if (stocks.length < 2) return null
    return [...stocks].sort((a, b) => b.radar.overall - a.radar.overall)[0]
  }, [stocks])

  const suggestedPeers = (payload.suggestedPeers || []).filter((p) => !symbols.includes(p.t.toUpperCase()))

  return (
    <div className="mx-auto max-w-[1600px] px-3 sm:px-5 py-5 space-y-5">
      {/* 1. Header + Action Buttons */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <GitCompareArrows className="size-4.5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              So Sánh Cổ Phiếu Trực Tiếp
            </h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              2–4 mã song song · Đối chiếu VN-Index
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Đặt lên bàn cân định giá, P/E thực sau Quỹ KTPL, hiệu quả sinh lời, tăng trưởng BCTC nhiều kỳ và hiệu suất giá tương đối so với VN-Index.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer"
          >
            {copiedLink ? <Check className="size-3.5 text-emerald-500" /> : <Share2 className="size-3.5" />}
            <span>{copiedLink ? 'Đã copy link' : 'Chia sẻ link'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={stocks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="size-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Selector Panel + Peer Suggestions + Presets */}
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3.5 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Selected ticker pills */}
          <div className="flex flex-wrap items-center gap-2">
            {symbols.map((sym, idx) => {
              const color = colorMap.get(sym) || SLOT_COLORS[idx % SLOT_COLORS.length]
              return (
                <div
                  key={sym}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold',
                    color.badge
                  )}
                >
                  <span className={cn('size-2 rounded-full', color.dot)} />
                  <span className="font-mono tracking-wide">{sym}</span>
                  {symbols.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSymbol(sym)}
                      title={`Bỏ mã ${sym}`}
                      className="rounded-full p-0.5 hover:bg-foreground/10 transition-colors cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              )
            })}

            {/* Add Ticker Search Box */}
            {symbols.length < 4 && (
              <div ref={searchBoxRef} className="relative min-w-[230px] sm:min-w-[270px]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchInput}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setSearchInput(e.target.value)
                      setInputNotice(null)
                      setDropdownOpen(true)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (suggestions.length > 0) {
                          handleAddSymbol(suggestions[0].t)
                        } else if (searchInput.trim()) {
                          handleAddSymbol(searchInput.trim())
                        }
                      }
                    }}
                    placeholder={`Thêm mã thứ ${symbols.length + 1} (vd: VNM, SSI, DGC)...`}
                    className="h-9 w-full rounded-xl border border-border bg-background pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-emerald-500/60 focus:outline-none"
                  />
                  {searchInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddSymbol(suggestions[0]?.t || searchInput)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-emerald-500/20 p-1 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                      title="Thêm mã"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  )}
                </div>

                {dropdownOpen && suggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-10 z-40 max-h-64 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-xl">
                    {suggestions.map((item) => (
                      <button
                        key={item.t}
                        type="button"
                        onClick={() => handleAddSymbol(item.t)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-muted transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{item.t}</span>
                            <span className="rounded bg-muted px-1 py-0.2 font-mono text-[9.5px] text-muted-foreground">
                              {item.e}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">{item.n}</div>
                        </div>
                        <span className="shrink-0 text-[10px] text-muted-foreground">{item.s2 || item.s}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Period Toggle */}
          <div className="flex items-center gap-2 self-start lg:self-auto">
            <span className="text-[11px] text-muted-foreground">Kỳ BCTC:</span>
            <div className="inline-flex rounded-xl border border-border bg-background p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleChangePeriod('annual')}
                className={cn(
                  'rounded-lg px-3 py-1 font-semibold transition-colors cursor-pointer',
                  period === 'annual' ? 'bg-emerald-500 text-slate-950' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Theo Năm
              </button>
              <button
                type="button"
                onClick={() => handleChangePeriod('quarter')}
                className={cn(
                  'rounded-lg px-3 py-1 font-semibold transition-colors cursor-pointer',
                  period === 'quarter' ? 'bg-emerald-500 text-slate-950' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Theo Quý
              </button>
            </div>
          </div>
        </div>

        {inputNotice && (
          <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertCircle className="size-3.5 shrink-0" />
            <span>{inputNotice}</span>
          </div>
        )}

        {/* Gợi ý 1 chạm đối thủ cùng ngành */}
        {symbols.length < 4 && suggestedPeers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground mr-1">
              <Users className="size-3 text-sky-500 dark:text-sky-400" />
              Thêm nhanh đối thủ cùng ngành ({stocks[0]?.icbL2}):
            </span>
            {suggestedPeers.map((peer) => (
              <button
                key={peer.t}
                type="button"
                onClick={() => handleAddSymbol(peer.t)}
                title={`Thêm ${peer.t} - ${peer.n}`}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/25 bg-sky-500/8 px-2.5 py-1 text-[11px] font-mono font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors cursor-pointer"
              >
                <Plus className="size-3" />
                <span>{peer.t}</span>
              </button>
            ))}
          </div>
        )}

        {/* Preset comparisons */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground mr-1">
            <Sparkles className="size-3 text-amber-500 dark:text-amber-400" />
            Cặp ngành nổi bật:
          </span>
          {PRESET_GROUPS.map((preset) => {
            const isActive = preset.symbols.join(',') === symbols.join(',')
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleUpdateSymbols(preset.symbols)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                  isActive
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-muted/30 text-muted-foreground hover:border-border hover:text-foreground'
                )}
              >
                <span className="font-semibold">{preset.label}:</span>{' '}
                <span className="font-mono text-[10.5px] opacity-85">{preset.symbols.join(' · ')}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchCompareData(symbols, period, range)}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/20 px-3 py-1 font-semibold hover:bg-rose-500/30 cursor-pointer"
          >
            <RotateCcw className="size-3" /> Thử lại
          </button>
        </div>
      )}

      {/* 3. Summary Cards Row */}
      <div
        className={cn(
          'grid grid-cols-1 sm:grid-cols-2 gap-3 transition-opacity',
          stocks.length >= 4 ? 'lg:grid-cols-4' : stocks.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2',
          loading && 'opacity-65'
        )}
      >
        {stocks.map((s) => {
          const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
          const isLeader = leaderStock?.ticker === s.ticker
          const peReal = effectiveIsVip ? (s.peAdjusted ?? s.pe) : s.pe
          return (
            <div
              key={s.ticker}
              className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 relative overflow-hidden shadow-2xs"
            >
              <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color.hex }} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StockLink
                      href={`/stock/${s.ticker}`}
                      ticker={s.ticker}
                      className="font-mono text-lg font-extrabold text-foreground hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors inline-flex items-center gap-1"
                    >
                      <span>{s.ticker}</span>
                      <ExternalLink className="size-3 opacity-60" />
                    </StockLink>
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {s.exchange}
                    </span>
                    {isLeader && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        <Trophy className="size-2.5" /> Điểm cao nhất
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground" title={s.name}>
                    {s.name}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground/80 truncate">
                    {s.icbL2} · {s.sector}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Điểm tổng</div>
                  <div className="font-mono text-xl font-extrabold" style={{ color: color.hex }}>
                    {s.radar.overall}
                    <span className="text-[11px] font-normal text-muted-foreground">/100</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/40 border border-border/60 p-2.5 text-center">
                <div>
                  <div className="text-[10px] text-muted-foreground">Giá (k₫)</div>
                  <div className="font-mono text-xs font-bold text-foreground">
                    {s.price != null ? fmtNum(s.price, s.price < 100 ? 2 : 1) : '—'}
                  </div>
                  <div
                    className={cn(
                      'font-mono text-[10px]',
                      (s.change1y ?? 0) > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : (s.change1y ?? 0) < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-muted-foreground'
                    )}
                  >
                    1Y: {fmtPct(s.change1y, true)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">
                    {effectiveIsVip ? 'P/E Thực' : 'P/E'}
                  </div>
                  <div className="font-mono text-xs font-bold text-foreground">
                    {peReal != null && peReal > 0 ? `${fmtNum(peReal, 1)}x` : peReal != null && peReal < 0 ? 'Âm' : '—'}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    {effectiveIsVip ? (
                      <>KTPL: {s.ktplRate != null ? `${fmtNum(s.ktplRate, 1)}%` : '—'}</>
                    ) : s.hasKtplInfo ? (
                      <Link href="/nang-cap" className="text-amber-600 dark:text-amber-400 hover:underline font-semibold">
                        👑 KTPL VIP
                      </Link>
                    ) : (
                      <>KTPL: —</>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">ROE / Cổ tức</div>
                  <div className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {fmtPct(s.roe)}
                  </div>
                  <div className="font-mono text-[10px] text-amber-600 dark:text-amber-300">
                    DY: {fmtPct(s.dy)}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 3B. Dải 4 Thẻ Tóm Tắt "Ai Dẫn Đầu Từng Hạng Mục" */}
      {categoryLeaders && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-border bg-card/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-medium text-muted-foreground">Định giá rẻ nhất</div>
              <div className="font-mono text-sm font-extrabold text-foreground">
                {categoryLeaders.cheapest ? categoryLeaders.cheapest.s.ticker : '—'}
              </div>
            </div>
            <span className="rounded-lg bg-emerald-500/12 border border-emerald-500/25 px-2 py-0.5 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {categoryLeaders.cheapest ? `P/E ${fmtNum(categoryLeaders.cheapest.v, 1)}x` : '—'}
            </span>
          </div>

          <div className="rounded-xl border border-border bg-card/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-medium text-muted-foreground">Sinh lời cao nhất</div>
              <div className="font-mono text-sm font-extrabold text-foreground">
                {categoryLeaders.bestRoe ? categoryLeaders.bestRoe.s.ticker : '—'}
              </div>
            </div>
            <span className="rounded-lg bg-sky-500/12 border border-sky-500/25 px-2 py-0.5 font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
              {categoryLeaders.bestRoe ? `ROE ${fmtPct(categoryLeaders.bestRoe.v)}` : '—'}
            </span>
          </div>

          <div className="rounded-xl border border-border bg-card/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-medium text-muted-foreground">Tăng trưởng lãi mạnh nhất</div>
              <div className="font-mono text-sm font-extrabold text-foreground">
                {categoryLeaders.bestGrowth ? categoryLeaders.bestGrowth.s.ticker : '—'}
              </div>
            </div>
            <span
              className={cn(
                'rounded-lg border px-2 py-0.5 font-mono text-xs font-bold',
                (categoryLeaders.bestGrowth?.v ?? 0) >= 0
                  ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/12 border-rose-500/25 text-rose-600 dark:text-rose-400'
              )}
            >
              {categoryLeaders.bestGrowth ? fmtPct(categoryLeaders.bestGrowth.v, true) : '—'}
            </span>
          </div>

          <div className="rounded-xl border border-border bg-card/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-medium text-muted-foreground">Cổ tức tiền mặt cao nhất</div>
              <div className="font-mono text-sm font-extrabold text-foreground">
                {categoryLeaders.bestDiv ? categoryLeaders.bestDiv.s.ticker : '—'}
              </div>
            </div>
            <span className="rounded-lg bg-amber-500/12 border border-amber-500/25 px-2 py-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
              {categoryLeaders.bestDiv ? `DY ${fmtPct(categoryLeaders.bestDiv.v)}` : 'Không chia'}
            </span>
          </div>
        </div>
      )}

      {/* 4. Relative Price Performance Chart (% Rebased to 0% + VN-Index Benchmark) */}
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <TrendingUp className="size-4 text-emerald-500 dark:text-emerald-400" />
              <span>Hiệu Suất Giá Tương Đối (% quy chuẩn về 0% đầu kỳ)</span>
            </h2>
            <p className="text-[11px] text-muted-foreground">
              So sánh trực tiếp tỷ suất sinh lời tích lũy giữa các mã và mức chênh lệch (Alpha) so với thị trường chung VN-Index.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {payload.hasVnIndex && (
              <button
                type="button"
                onClick={() => setShowVnIndex((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
                  showVnIndex
                    ? 'border-slate-400/50 bg-slate-500/15 text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
                )}
                title="Bật/tắt đường đối chiếu chỉ số VN-Index"
              >
                <Activity className="size-3.5" />
                <span>VN-Index</span>
              </button>
            )}

            <div className="inline-flex rounded-xl border border-border bg-background p-0.5 text-xs">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeRange(opt.id)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-mono font-semibold transition-colors cursor-pointer',
                    range === opt.id ? 'bg-emerald-500 text-slate-950' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hiệu suất tích lũy & Alpha so với VN-Index */}
        {latestPerformance && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {latestPerformance.byTicker.map(({ ticker, pct, alpha }) => {
              const color = colorMap.get(ticker) || SLOT_COLORS[0]
              return (
                <span
                  key={ticker}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1 font-mono"
                >
                  <span className={cn('size-2 rounded-full', color.dot)} />
                  <b className="text-foreground">{ticker}:</b>
                  <span
                    className={cn(
                      'font-bold',
                      (pct ?? 0) > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : (pct ?? 0) < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-muted-foreground'
                    )}
                  >
                    {fmtPct(pct, true)}
                  </span>
                  {showVnIndex && alpha != null && (
                    <span className="text-[10px] text-muted-foreground">
                      ({alpha > 0 ? '+' : ''}
                      {alpha.toFixed(1)}% vs VNI)
                    </span>
                  )}
                </span>
              )
            })}
            {showVnIndex && latestPerformance.vniPct != null && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-400/50 bg-muted/20 px-2.5 py-1 font-mono">
                <span className="h-0.5 w-3 bg-slate-400" />
                <b className="text-muted-foreground">VN-Index:</b>
                <span
                  className={cn(
                    'font-bold',
                    latestPerformance.vniPct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {fmtPct(latestPerformance.vniPct, true)}
                </span>
              </span>
            )}
          </div>
        )}

        <div className="h-[290px] w-full">
          {priceChartData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={priceChartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  minTickGap={34}
                  axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`}
                  width={54}
                  axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                />
                <ReferenceLine y={0} stroke="rgba(148,163,184,0.4)" strokeDasharray="4 4" />
                <Tooltip
                  content={({ active, payload: tp }) => {
                    if (!active || !tp || tp.length === 0) return null
                    const row = tp[0]?.payload as any
                    return (
                      <div className="rounded-xl border border-border bg-card/95 p-2.5 text-xs shadow-xl backdrop-blur">
                        <div className="mb-1.5 font-mono text-[11px] font-semibold text-muted-foreground">
                          Ngày {row?.date}
                        </div>
                        <div className="space-y-1">
                          {tp.map((entry: any) => {
                            const sym = String(entry.dataKey)
                            const isVni = sym === 'VNINDEX'
                            const pctVal = typeof entry.value === 'number' ? entry.value : null
                            const rawPx = row?._raw?.[sym]
                            return (
                              <div key={sym} className="flex items-center justify-between gap-4">
                                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-foreground">
                                  <span
                                    className="size-2 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  {isVni ? 'VN-Index' : sym}
                                </span>
                                <span className="font-mono text-right">
                                  <span
                                    className={cn(
                                      'font-bold',
                                      (pctVal ?? 0) > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : (pctVal ?? 0) < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-muted-foreground'
                                    )}
                                  >
                                    {pctVal != null ? `${pctVal > 0 ? '+' : ''}${pctVal.toFixed(1)}%` : '—'}
                                  </span>
                                  {rawPx != null && (
                                    <span className="ml-1.5 text-[10.5px] text-muted-foreground">
                                      ({isVni ? `${fmtNum(rawPx, 1)} đ` : `${fmtNum(rawPx, 1)}k`})
                                    </span>
                                  )}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  }}
                />
                {showVnIndex && payload.hasVnIndex && (
                  <Line
                    key="VNINDEX"
                    type="monotone"
                    dataKey="VNINDEX"
                    name="VN-Index"
                    stroke="#94a3b8"
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                    dot={false}
                    activeDot={{ r: 3.5 }}
                    connectNulls
                  />
                )}
                {stocks.map((s) => {
                  const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                  return (
                    <Line
                      key={s.ticker}
                      type="monotone"
                      dataKey={s.ticker}
                      stroke={color.hex}
                      strokeWidth={2.2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      connectNulls
                    />
                  )
                })}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Chưa có đủ dữ liệu lịch sử giá để vẽ biểu đồ so sánh.
            </div>
          )}
        </div>
      </div>

      {/* 5. Radar + Multi-period Financial Trend Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: 5-Axis Radar Chart */}
        <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 shadow-xs">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <RadarIcon className="size-4 text-sky-500 dark:text-sky-400" />
              <span>Bản Đồ Sức Mạnh 5 Trục (Thang 0–100)</span>
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Chấm điểm minh bạch từ định giá, ROE, tăng trưởng BCTC, an toàn tài chính &amp; cổ tức.
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarChartData}>
                <PolarGrid stroke="rgba(148,163,184,0.22)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--card)',
                    borderColor: 'var(--border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--foreground)',
                  }}
                />
                {stocks.map((s) => {
                  const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                  return (
                    <Radar
                      key={s.ticker}
                      name={s.ticker}
                      dataKey={s.ticker}
                      stroke={color.hex}
                      fill={color.hex}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  )
                })}
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-border/60 pt-2.5">
            {stocks.map((s) => {
              const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
              return (
                <span
                  key={s.ticker}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-mono font-bold',
                    color.badge
                  )}
                >
                  <span className={cn('size-2 rounded-full', color.dot)} />
                  {s.ticker}: {s.radar.overall}/100
                </span>
              )
            })}
          </div>
        </div>

        {/* Right: Multi-period Financial Trend */}
        <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <BarChart3 className="size-4 text-amber-500 dark:text-amber-400" />
                <span>
                  Xu Hướng {activeFinMeta.label} ({period === 'annual' ? 'Theo Năm' : 'Theo Quý · TTM'})
                </span>
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Đơn vị: {activeFinMeta.unit === 'tỷ' ? 'Tỷ VNĐ' : '%'} · Tự động sắp xếp theo mốc thời gian BCTC 16 năm.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-background p-0.5 text-[11px]">
              {availableFinancialMetrics.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setFinMetric(m.key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                    finMetric === m.key
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[280px] w-full">
            {financialChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                {activeFinMeta.chart === 'bar' ? (
                  <BarChart data={financialChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: 'var(--foreground)',
                      }}
                      formatter={(val: any) => (val != null ? `${fmtNum(Number(val), 0)} tỷ` : '—')}
                    />
                    {stocks.map((s) => {
                      const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                      return (
                        <Bar
                          key={s.ticker}
                          dataKey={s.ticker}
                          name={s.ticker}
                          fill={color.hex}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={32}
                        />
                      )
                    })}
                  </BarChart>
                ) : (
                  <LineChart data={financialChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v) => `${v}%`} width={48} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: 'var(--foreground)',
                      }}
                      formatter={(val: any) => (val != null ? `${fmtNum(Number(val), 1)}%` : '—')}
                    />
                    {stocks.map((s) => {
                      const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                      return (
                        <Line
                          key={s.ticker}
                          type="monotone"
                          dataKey={s.ticker}
                          name={s.ticker}
                          stroke={color.hex}
                          strokeWidth={2.2}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                      )
                    })}
                  </LineChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Chưa có đủ dữ liệu BCTC nhiều kỳ cho các mã đang chọn.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5B. Cross-Tab Signals Side-by-Side (Red Flag · Smart Money · Nowcast · Commodities · AI Research) */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Radio className="size-4 text-emerald-500 dark:text-emerald-400" />
              <span>Đối Chiếu Tín Hiệu Liên Tab (Rủi Ro · Dòng Tiền · Thực Địa · Hàng Hóa · AI)</span>
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Tổng hợp song song dữ liệu từ Quét 6 Cờ Rủi Ro, Quỹ Mở, CTCK 90 ngày, Nowcast, Hàng Hóa &amp; Nghiên cứu AI.
            </p>
          </div>
        </div>

        <div
          className={cn(
            'grid grid-cols-1 gap-3',
            stocks.length === 2
              ? 'md:grid-cols-2'
              : stocks.length === 3
              ? 'md:grid-cols-3'
              : 'md:grid-cols-2 xl:grid-cols-4'
          )}
        >
          {stocks.map((s) => {
            const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
            const rf = s.redFlag
            const sm = s.smartMoney
            const nc = s.nowcast
            const cm = s.commodity
            const ai = s.aiResearch

            return (
              <div
                key={s.ticker}
                className="rounded-xl border border-border/80 bg-muted/20 p-3 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={cn('size-2.5 rounded-full shrink-0', color.dot)} />
                    <StockLink
                      href={`/stock/${s.ticker}`}
                      ticker={s.ticker}
                      className="font-mono text-sm font-black text-foreground hover:text-emerald-500"
                    >
                      {s.ticker}
                    </StockLink>
                  </div>
                  {rf && (
                    <span
                      title={rf.topIssue || `Đạt ${rf.passCount} tiêu chí an toàn`}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold',
                        rf.failCount > 0
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : rf.warnCount > 0
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      )}
                    >
                      {rf.failCount > 0 || rf.warnCount > 0 ? (
                        <ShieldAlert className="size-3 shrink-0" />
                      ) : (
                        <ShieldCheck className="size-3 shrink-0" />
                      )}
                      <span>
                        {rf.failCount > 0
                          ? `${rf.failCount} cờ đỏ`
                          : rf.warnCount > 0
                          ? `${rf.warnCount} lưu ý`
                          : '0 cờ đỏ'}
                      </span>
                    </span>
                  )}
                </div>

                {/* Smart Money: Quỹ mở + CTCK */}
                <div className="space-y-1.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Landmark className="size-3 text-sky-500" />
                      Quỹ mở nắm giữ
                    </span>
                    <span className="font-mono font-bold text-foreground">
                      {sm ? `${sm.fundCount} quỹ` : '—'}
                      {sm?.avgFundWeightPct != null && sm.fundCount > 0 && (
                        <span className="ml-1 font-normal text-muted-foreground">
                          ({fmtNum(sm.avgFundWeightPct, 1)}%)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">CTCK 90N / Upside</span>
                    <span className="font-mono font-bold">
                      {sm?.brokerUpsidePct != null ? (
                        <span
                          className={
                            sm.brokerUpsidePct > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {fmtPct(sm.brokerUpsidePct, true)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                      {sm && (sm.brokerRaised90d > 0 || sm.brokerLowered90d > 0) && (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          ({sm.brokerRaised90d > 0 ? `+${sm.brokerRaised90d}` : '0'}/
                          {sm.brokerLowered90d > 0 ? `-${sm.brokerLowered90d}` : '0'})
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Nowcast */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Radio className="size-3 text-cyan-500" />
                      Nowcast
                    </span>
                    {nc ? (
                      <Link
                        href={nc.hubHref}
                        prefetch={false}
                        title={nc.headline}
                        className={cn(
                          'inline-flex items-center gap-1 rounded border px-1.5 py-0.2 text-[10.5px] font-bold hover:opacity-85',
                          nc.verdict === 'positive'
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                            : nc.verdict === 'caution'
                            ? 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                            : 'border-sky-500/35 bg-sky-500/12 text-sky-600 dark:text-sky-300'
                        )}
                      >
                        {nc.domainLabel} · {nc.verdictLabel}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground/70 text-[11px]">—</span>
                    )}
                  </div>

                  {/* Hàng hóa */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Flame className="size-3 text-orange-500" />
                      Hàng hóa
                    </span>
                    {cm ? (
                      <Link
                        href={`/stock/${s.ticker}#overview-signals`}
                        prefetch={false}
                        title={`${cm.overallLabel} (${cm.count} mặt hàng): ${cm.topName}`}
                        className={cn(
                          'inline-flex items-center gap-1 rounded border px-1.5 py-0.2 text-[10.5px] font-bold truncate max-w-[165px] hover:opacity-85',
                          cm.overallTone === 'positive'
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                            : cm.overallTone === 'negative'
                            ? 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                            : 'border-orange-500/35 bg-orange-500/12 text-orange-600 dark:text-orange-300'
                        )}
                      >
                        <span className="truncate">{cm.topName}</span>
                        {cm.topPct != null && (
                          <span className="font-mono shrink-0">
                            {cm.topPct > 0 ? '+' : ''}
                            {cm.topPct.toFixed(1)}%
                          </span>
                        )}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground/70 text-[11px]">—</span>
                    )}
                  </div>

                  {/* Nghiên cứu AI */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Sparkles className="size-3 text-violet-500" />
                      Nghiên cứu AI
                    </span>
                    {ai ? (
                      effectiveIsVip && ai.currentScore != null ? (
                        <Link
                          href={`/nghien-cuu-ai/${ai.slug}`}
                          prefetch={false}
                          className="inline-flex items-center gap-1 rounded border border-violet-500/35 bg-violet-500/12 px-1.5 py-0.2 font-mono text-[10.5px] font-bold text-violet-600 dark:text-violet-300 hover:bg-violet-500/20"
                        >
                          <span>{fmtNum(ai.currentScore, 1)}đ</span>
                          {ai.upside != null && (
                            <span className="text-[10px]">
                              ({ai.upside > 0 ? '+' : ''}
                              {Math.round(ai.upside)}%)
                            </span>
                          )}
                        </Link>
                      ) : (
                        <Link
                          href={`/nghien-cuu-ai/${ai.slug}`}
                          prefetch={false}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.2 text-[10.5px] font-bold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20"
                        >
                          <Lock className="size-2.5" />
                          <span>Bài AI (VIP)</span>
                        </Link>
                      )
                    ) : (
                      <span className="text-muted-foreground/70 text-[11px]">—</span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 6. Comprehensive Side-by-Side Comparison Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Bảng Đối Chiếu Chi Tiết {TOTAL_METRIC_COUNT} Chỉ Tiêu Tài Chính &amp; Định Giá
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Ô viền xanh lá đánh dấu doanh nghiệp dẫn đầu từng tiêu chí · Kèm cột Trung bình nhóm đang so sánh.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTableGroup('all')}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                activeTableGroup === 'all'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-background border border-border text-muted-foreground hover:text-foreground'
              )}
            >
              Tất cả
            </button>
            {METRIC_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveTableGroup(g.id)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  activeTableGroup === g.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-background border border-border text-muted-foreground hover:text-foreground'
                )}
              >
                {g.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="sticky left-0 z-10 bg-muted/95 backdrop-blur py-3 pl-4 pr-3 min-w-[230px]">
                  Chỉ tiêu
                </th>
                {stocks.map((s) => {
                  const color = colorMap.get(s.ticker) || SLOT_COLORS[0]
                  return (
                    <th key={s.ticker} className="py-3 px-4 text-right min-w-[136px]">
                      <div className="inline-flex items-center justify-end gap-1.5 font-mono text-sm font-bold text-foreground">
                        <span className={cn('size-2 rounded-full', color.dot)} />
                        <StockLink
                          href={`/stock/${s.ticker}`}
                          ticker={s.ticker}
                          className="hover:text-emerald-600 dark:hover:text-emerald-400"
                        >
                          {s.ticker}
                        </StockLink>
                      </div>
                      <div className="text-[10px] font-normal normal-case text-muted-foreground">
                        {s.periodLabel}
                      </div>
                    </th>
                  )
                })}
                {stocks.length >= 2 && (
                  <th className="py-3 px-4 text-right min-w-[116px] border-l border-border/60">
                    <div className="text-xs font-bold text-foreground">TB Nhóm</div>
                    <div className="text-[10px] font-normal normal-case text-muted-foreground">
                      {stocks.length} mã
                    </div>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {visibleTableGroups.map((group) => (
                <React.Fragment key={group.id}>
                  <tr className="bg-muted/25">
                    <td
                      colSpan={stocks.length + (stocks.length >= 2 ? 2 : 1)}
                      className="py-2 pl-4 pr-3 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400"
                    >
                      {group.title}
                    </td>
                  </tr>
                  {group.rows.map((row) => {
                    const bestTicker = findBestTickerForRow(stocks, row, effectiveIsVip)
                    const groupAvg = calcGroupAverageForRow(stocks, row, effectiveIsVip)
                    return (
                      <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                        <td
                          className="sticky left-0 z-10 bg-card py-2.5 pl-4 pr-3 font-medium text-foreground/90"
                          title={row.hint}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <span>{row.label}</span>
                            {row.vipOnly && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 border border-amber-500/30 px-1 py-0.2 text-[9px] font-bold text-amber-600 dark:text-amber-400">
                                <Crown className="size-2.5" /> VIP
                              </span>
                            )}
                          </span>
                        </td>
                        {stocks.map((s) => {
                          if (row.vipOnly && !effectiveIsVip) {
                            const hasVip = row.hasVipData ? row.hasVipData(s) : s.hasKtplInfo
                            return (
                              <td key={s.ticker} className="py-2.5 px-4 text-right font-mono">
                                {hasVip ? (
                                  <Link
                                    href="/nang-cap"
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors"
                                  >
                                    <Crown className="size-2.5" />
                                    <span>Khóa VIP</span>
                                  </Link>
                                ) : (
                                  <span className="text-muted-foreground/60">—</span>
                                )}
                              </td>
                            )
                          }

                          const rawVal = row.getValue(s)
                          const isBest = bestTicker === s.ticker
                          const text = row.format(rawVal, s)
                          return (
                            <td key={s.ticker} className="py-2.5 px-4 text-right font-mono tabular-nums">
                              <span
                                className={cn(
                                  'inline-block rounded-md px-2 py-0.5',
                                  isBest
                                    ? 'border border-emerald-500/40 bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-300'
                                    : row.colorBySign && rawVal != null
                                      ? rawVal > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : rawVal < 0
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-foreground'
                                      : 'text-foreground'
                                )}
                              >
                                {text}
                              </span>
                            </td>
                          )
                        })}
                        {stocks.length >= 2 && (
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-muted-foreground border-l border-border/50">
                            {row.vipOnly && !effectiveIsVip
                              ? '🔒'
                              : groupAvg != null && row.formatAvg
                                ? row.formatAvg(groupAvg)
                                : '—'}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
