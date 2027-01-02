'use client'

import React, { useState, useMemo, useRef, useDeferredValue } from 'react'
import dynamic from 'next/dynamic'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import {
  Coins,
  TrendingUp,
  Banknote,
  Layers,
  Award,
  ShieldCheck,
  History,
  Search,
  Download,
  X,
} from 'lucide-react'
import type { DividendHistoryPayload } from '@/lib/dividend-history-service'
import type { CompanyFullProfileData } from '@/lib/company-profile-types'
import type { CandleDataPoint } from '@/lib/stock-price-history-service'
import { StockShareholdersAndInsidersCard } from './StockShareholdersAndInsidersCard'
import { cn } from '@/lib/utils'
import { removeVietnameseAccents } from '@/lib/stock-utils'
import { ChartWatermark } from '@/components/ChartWatermark'
import { ChartDownloadButton } from '@/components/ChartDownloadButton'

const InsiderTradingPriceChart = dynamic(
  () => import('./InsiderTradingPriceChart').then((m) => m.InsiderTradingPriceChart),
  { ssr: false }
)

function sanitizeCsvCell(raw: string | number | null | undefined): string {
  const s = String(raw ?? '')
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

const RIGHTS_RE = /quyền mua|cđhh|cổ đông hiện hữu|chào bán|esop|riêng lẻ|phát hành thêm/i
const STOCK_DIV_RE = /cổ tức bằng cổ phiếu|thưởng bằng cổ|cổ phiếu thưởng/i

function formatSingleEventPart(part: string): string {
  const text = part.trim()
  if (!text) return ''

  // Khớp mẫu: "Trả cổ tức bằng tiền mặt - Đợt 2 2025 - 500 VND"
  const m1 = text.match(/^Trả cổ tức bằng tiền mặt\s*-\s*Đợt\s*(\d+)\s*(\d{4})\s*-\s*([\d,.]+)\s*VND$/i)
  if (m1) {
    const val = m1[3].replace(/,/g, '.')
    return `Cổ tức đợt ${m1[1]}/${m1[2]} bằng tiền, ${val}đ/CP`
  }

  // Khớp mẫu: "Trả cổ tức bằng tiền mặt - Cả năm 2024 - 2,000 VND"
  const m2 = text.match(/^Trả cổ tức bằng tiền mặt\s*-\s*Cả năm\s*(\d{4})\s*-\s*([\d,.]+)\s*VND$/i)
  if (m2) {
    const val = m2[2].replace(/,/g, '.')
    return `Cổ tức năm ${m2[1]} bằng tiền, ${val}đ/CP`
  }

  // Khớp mẫu quyền mua: "Phát hành cổ phiếu - Quyền mua CP cho Cổ đông hiện hữu tỉ lệ 50.0%"
  const m3 = text.match(/Quyền mua CP cho Cổ đông hiện hữu\s*tỉ lệ\s*([\d.]+)%/i)
  if (m3) {
    const pct = parseFloat(m3[1])
    let ratio = `${pct}%`
    if (Math.abs(pct - 50) < 0.1) ratio = '2:1'
    else if (Math.abs(pct - 100) < 0.1) ratio = '1:1'
    else if (Math.abs(pct - 20) < 0.1) ratio = '5:1'
    else if (Math.abs(pct - 25) < 0.1) ratio = '4:1'
    const priceMatch = text.match(/giá\s*([\d.,]+)\s*(?:đ|vnd)/i)
    return priceMatch
      ? `Phát hành CP cho CĐHH, tỷ lệ ${ratio}, giá ${priceMatch[1]}đ/CP`
      : `Phát hành CP cho CĐHH, tỷ lệ ${ratio}`
  }

  // Khớp mẫu: "Phát hành cổ phiếu - Trả Cổ tức bằng Cổ phiếu tỉ lệ 200.0%"
  const mStockIssue = text.match(/^Phát hành cổ phiếu\s*-\s*(Trả\s+)?(Cổ tức bằng Cổ phiếu|Cổ phiếu thưởng)\s*(.*)/i)
  if (mStockIssue) {
    return `${mStockIssue[2]} ${mStockIssue[3].trim()}`.trim()
  }

  // Khớp mẫu: "Trả cổ tức bằng cổ phiếu - Tỷ lệ 10%"
  const m4 = text.match(/^Trả cổ tức bằng cổ phiếu\s*-\s*(.*)/i)
  if (m4) {
    return `Cổ tức bằng cổ phiếu, ${m4[1].trim()}`
  }

  return text
    .replace(/^Trả cổ tức bằng tiền mặt - /i, 'Cổ tức bằng tiền: ')
    .replace(/^Trả cổ tức bằng cổ phiếu - /i, 'Cổ tức bằng cổ phiếu: ')
    .replace(/^Phát hành cổ phiếu - /i, 'Phát hành CP: ')
}

function formatEventTitle(
  text: string | string[],
  cashVnd: number | null,
  stockPct: number | null
): string {
  const parts = Array.isArray(text)
    ? text.map((t) => String(t || '').trim()).filter(Boolean)
    : String(text || '')
        .split(/\s+&\s+/)
        .map((t) => t.trim())
        .filter(Boolean)

  if (parts.length === 0) {
    if (cashVnd && cashVnd > 0) return `Cổ tức bằng tiền, ${cashVnd.toLocaleString('vi-VN')}đ/CP`
    if (stockPct && stockPct > 0) {
      const p = normalizeStockPct(stockPct)
      return `Cổ tức bằng cổ phiếu, tỷ lệ ${p}%`
    }
    return 'Sự kiện doanh nghiệp'
  }

  return parts.map(formatSingleEventPart).filter(Boolean).join(' & ')
}

interface StockDividendsTabProps {
  symbol: string
  companyName?: string
  dividendData: DividendHistoryPayload | null
  dividendYield?: number | null
  currentPrice?: number | null
  companyProfileData?: CompanyFullProfileData | null
  sharedCandles?: CandleDataPoint[]
  skipProfileSelfFetch?: boolean
}

function fmtNum(n: number | null | undefined, dec = 0): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })
}

function normalizeStockPct(val: number | null | undefined): number {
  if (val == null || isNaN(val) || val <= 0) return 0
  // Nguồn dữ liệu đã lưu theo đơn vị % (VD: 0.408 = 0.408%, 0.99 = 0.99%, 10 = 10%, 100 = 100%) -> KHÔNG nhân 100
  return val < 1 ? Math.round(val * 100) / 100 : Math.round(val * 10) / 10
}

function formatDateVn(dStr: string | null | undefined): string {
  if (!dStr || dStr === '—') return '—'
  const clean = dStr.trim()
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) return clean
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return clean
}

export function StockDividendsTab({
  symbol,
  companyName,
  dividendData,
  dividendYield,
  currentPrice,
  companyProfileData,
  sharedCandles,
  skipProfileSelfFetch,
}: StockDividendsTabProps) {
  const [filterType, setFilterType] = useState<'all' | 'cash' | 'stock'>('all')
  const [divSearch, setDivSearch] = useState<string>('')
  const deferredDivSearch = useDeferredValue(divSearch)
  const cashChartRef = useRef<HTMLDivElement>(null)
  const stockChartRef = useRef<HTMLDivElement>(null)

  // 1. Chuẩn hóa & bóc tách danh sách sự kiện cổ tức (mới nhất lên đầu)
  const processedEvents = useMemo(() => {
    if (!dividendData?.events || dividendData.events.length === 0) return []

    return [...dividendData.events]
      .filter((e) => {
        const hasCash = e.cashVnd != null && e.cashVnd > 0
        const hasStock = e.stockPct != null && e.stockPct > 0
        const hasTexts = Array.isArray(e.texts) && e.texts.length > 0
        return hasCash || hasStock || hasTexts
      })
      .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0))
      .map((e, idx) => {
        const hasCash = e.cashVnd != null && e.cashVnd > 0
        const stockPctNorm = normalizeStockPct(e.stockPct)
        const hasStock = stockPctNorm > 0

        const textsArr = Array.isArray(e.texts) ? e.texts.filter(Boolean) : []
        const isRightsIssue =
          e.eventType === 'rights' ||
          textsArr.some((t) => RIGHTS_RE.test(t) && !STOCK_DIV_RE.test(t))

        let eventType: 'cash' | 'stock' | 'rights' = 'cash'
        let typeBadge = 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
        let typeLabel = 'Tiền mặt'

        if (isRightsIssue) {
          eventType = 'rights'
          typeBadge = 'bg-amber-500/15 text-amber-400 border-amber-500/30'
          typeLabel = 'Tăng vốn'
        } else if (hasCash && hasStock) {
          eventType = 'cash'
          typeBadge = 'bg-sky-500/15 text-sky-400 border-sky-500/30'
          typeLabel = 'Tiền & Cổ phiếu'
        } else if (hasStock) {
          eventType = 'stock'
          typeBadge = 'bg-blue-500/15 text-blue-400 border-blue-500/30'
          typeLabel = 'Cổ phiếu'
        }

        // Tiêu đề sự kiện đầy đủ (giữ đủ cả 2 vế khi 1 ngày có nhiều sự kiện)
        const displayTitle = e.eventTitle || formatEventTitle(textsArr, e.cashVnd, stockPctNorm)

        // Ngày thực hiện chi trả / thanh toán thực tế (không tự cộng giả lập nếu nguồn chưa công bố)
        const displayExecDate = e.execDate || '—'

        return {
          id: `${e.date}-${idx}`,
          date: e.date,
          execDate: displayExecDate,
          title: displayTitle,
          eventType,
          typeLabel,
          typeBadge,
          cashVnd: e.cashVnd || 0,
          stockPct: stockPctNorm,
          year: e.date.slice(0, 4),
        }
      })
  }, [dividendData])

  // Kiểm tra mã có ngày thực hiện (execDate) nào không; nếu không (>96% mã) tự chuyển cột phải sang "Mức chi trả"
  const hasAnyExecDate = useMemo(
    () => processedEvents.some((e) => e.execDate && e.execDate !== '—'),
    [processedEvents]
  )

  // Lọc theo bộ lọc loại sự kiện + ô tìm kiếm nhanh (không dấu)
  const filteredEvents = useMemo(() => {
    const q = removeVietnameseAccents(deferredDivSearch.trim().toLowerCase())
    return processedEvents.filter((e) => {
      if (filterType === 'cash' && !(e.cashVnd > 0)) return false
      if (filterType === 'stock' && !(e.stockPct > 0 || e.eventType === 'rights')) return false
      if (q) {
        const hay = removeVietnameseAccents(
          `${e.title} ${e.typeLabel} ${formatDateVn(e.date)} ${e.year}`.toLowerCase()
        )
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [processedEvents, filterType, deferredDivSearch])

  const handleExportDividendCsv = () => {
    if (!filteredEvents.length) return
    const headers = [
      'Ngày GD KHQ',
      'Loại sự kiện',
      'Nội dung sự kiện',
      'Tiền mặt (đ/CP)',
      'Cổ phiếu (%)',
      'Ngày thực hiện',
    ].map(sanitizeCsvCell)
    const rows = filteredEvents.map((e) => [
      sanitizeCsvCell(formatDateVn(e.date)),
      sanitizeCsvCell(e.typeLabel),
      sanitizeCsvCell(e.title),
      sanitizeCsvCell(e.cashVnd > 0 ? e.cashVnd : ''),
      sanitizeCsvCell(e.stockPct > 0 ? e.stockPct : ''),
      sanitizeCsvCell(e.execDate !== '—' ? formatDateVn(e.execDate) : ''),
    ])
    const csvBody = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${symbol}_lich_su_co_tuc.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  // 2. Dữ liệu biểu đồ tổng hợp theo năm (tối đa 6 năm gần nhất, làm tròn tổng stockTotal tránh số lẻ floating-point)
  const chartAnnualData = useMemo(() => {
    if (!processedEvents.length) return []

    const yearMap = new Map<string, { year: string; cashTotal: number; stockTotal: number }>()

    for (const e of processedEvents) {
      if (!e.year || e.year.length < 4) continue
      const cur = yearMap.get(e.year) || { year: e.year, cashTotal: 0, stockTotal: 0 }

      if (e.cashVnd > 0) {
        cur.cashTotal += e.cashVnd
      }
      if (e.stockPct > 0) {
        cur.stockTotal = Math.round((cur.stockTotal + e.stockPct) * 100) / 100
      }
      yearMap.set(e.year, cur)
    }

    const allYears = Array.from(yearMap.values()).sort((a, b) => (a.year > b.year ? 1 : -1))

    if (allYears.length > 6) {
      return allYears.slice(-6)
    }
    return allYears
  }, [processedEvents])

  // 3. Các chỉ số KPI tổng hợp và phân tích chính sách
  const stats = useMemo(() => {
    const totalEvents = processedEvents.length
    const cashEvents = processedEvents.filter((e) => e.cashVnd > 0)
    const stockOrRightsEvents = processedEvents.filter((e) => e.stockPct > 0 || e.eventType === 'rights')
    const rightsEvents = processedEvents.filter((e) => e.eventType === 'rights')
    const cumulativeCash = processedEvents.reduce((acc, e) => acc + (e.cashVnd || 0), 0)

    // Năm gần nhất có chi trả tiền mặt (ưu tiên năm mới nhất có cashTotal > 0 để không hiển thị 0đ khi năm hiện tại mới chia CP)
    const latestYear = chartAnnualData.length > 0 ? chartAnnualData[chartAnnualData.length - 1] : null
    const latestCashYearObj = [...chartAnnualData].reverse().find((c) => c.cashTotal > 0) || null
    const latestCashYear = latestCashYearObj?.cashTotal || 0
    const latestCashYearLabel = latestCashYearObj?.year || latestYear?.year || ''

    // Đếm số năm trả tiền mặt trong 6 năm gần nhất
    const recentCashYearsCount = chartAnnualData.filter((c) => c.cashTotal > 0).length
    const totalRecentYears = chartAnnualData.length

    return {
      totalEvents,
      cashCount: cashEvents.length,
      stockOrRightsCount: stockOrRightsEvents.length,
      rightsCount: rightsEvents.length,
      latestYear: latestCashYearLabel,
      latestCashYear,
      cumulativeCash,
      cashConsistency: `${recentCashYearsCount}/${totalRecentYears || 1}`,
      isRegular: recentCashYearsCount >= Math.min(4, totalRecentYears),
    }
  }, [processedEvents, chartAnnualData])

  // Tỷ suất cổ tức tiền mặt thực tế: ưu tiên 12T gần nhất; nếu chưa chốt đợt mới trong 12T chỉ fallback năm gần nhất trong vòng 24T
  const effectiveDyInfo = useMemo<{ value: number | null; sourceLabel: string }>(() => {
    const now = new Date()
    const currentYearNum = now.getFullYear()

    if (currentPrice && currentPrice > 0 && processedEvents.length > 0) {
      const oneYearAgo = new Date(now)
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1)
      const cutoff = oneYearAgo.toISOString().slice(0, 10)
      let cashTtm = 0
      for (const ev of processedEvents) {
        if (ev.cashVnd > 0 && ev.date >= cutoff) {
          cashTtm += ev.cashVnd
        }
      }
      if (cashTtm > 0) {
        const rawDy = (cashTtm / currentPrice) * 100
        if (Number.isFinite(rawDy) && rawDy > 0 && rawDy <= 100) {
          return { value: rawDy, sourceLabel: '12T gần nhất' }
        }
      }

      // Nếu 12T chưa chốt đợt mới, kiểm tra năm dương lịch gần nhất (trong vòng 2 năm gần đây) có trả tiền mặt
      const latestCashYearNum = parseInt(stats.latestYear || '0', 10)
      if (stats.latestCashYear > 0 && latestCashYearNum >= currentYearNum - 2) {
        const rawDy = (stats.latestCashYear / currentPrice) * 100
        if (Number.isFinite(rawDy) && rawDy > 0 && rawDy <= 100) {
          return { value: rawDy, sourceLabel: `Năm ${stats.latestYear}` }
        }
      }

      // Đã có lịch sử cổ tức nhưng 2+ năm không trả tiền mặt (VD: VIC) -> không fallback sang manifest cũ gây hiểu lầm
      return { value: null, sourceLabel: 'Không trả tiền 2 năm gần nhất' }
    }

    if (dividendYield != null && dividendYield > 0 && dividendYield <= 100) {
      return { value: dividendYield, sourceLabel: 'Trên thị giá hiện tại' }
    }
    return { value: null, sourceLabel: 'Chưa có cổ tức tiền mặt' }
  }, [processedEvents, dividendYield, currentPrice, stats.latestCashYear, stats.latestYear])

  const effectiveDy = effectiveDyInfo.value

  // Đánh giá chính sách phân phối
  const policyAssessment = useMemo(() => {
    const dy = effectiveDy || 0
    if (stats.cashCount === 0 && stats.stockOrRightsCount === 0) {
      return {
        badge: 'Chưa ghi nhận chi trả cổ tức',
        badgeColor: 'bg-muted text-muted-foreground border-border',
        desc: `Chưa ghi nhận sự kiện chi trả cổ tức tiền mặt hay phát hành cổ phiếu thưởng trong lịch sử dữ liệu hiện có.`,
      }
    }
    if (stats.cashCount === 0 || (stats.stockOrRightsCount > stats.cashCount && dy < 3)) {
      return {
        badge: 'Ưu tiên Tăng trưởng & Mở rộng',
        badgeColor: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
        desc: `Doanh nghiệp ưu tiên giữ lại dòng tiền và chi trả cổ phiếu thưởng / tăng vốn để đầu tư phát triển quy mô, phù hợp trường phái đầu tư tăng trưởng (Growth Stock).`,
      }
    }
    if (dy >= 6) {
      return {
        badge: 'Cổ tức Tiền mặt Hấp dẫn',
        badgeColor: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        desc: `Tỷ suất cổ tức ${dy.toFixed(1)}% vượt trội so với mặt bằng lãi suất tiết kiệm ngân hàng. Dòng tiền chi trả dồi dào, phù hợp trường phái phòng thủ tích sản.`,
      }
    }
    return {
      badge: 'Cân bằng Chi trả & Tái đầu tư',
      badgeColor: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      desc: `Duy trì chi trả cổ tức tiền mặt song song với tái đầu tư mở rộng chuỗi hoạt động kinh doanh cốt lõi.`,
    }
  }, [effectiveDy, stats.stockOrRightsCount, stats.cashCount])

  // Chuyển đổi tab con bên cột Cổ tức: Bảng sự kiện ('table') hoặc Biểu đồ & Nhận định ('charts')
  const [dividendSubTab, setDividendSubTab] = useState<'table' | 'charts'>('table')

  // Thống kê nhanh dữ liệu nội bộ cho KPI Card đầu tiên (đồng bộ 100% logic với StockShareholdersAndInsidersCard)
  const insiderSummary = useMemo(() => {
    const trades = (companyProfileData?.insiderTrades || []).filter(
      (t) => (t.volumeTraded || 0) > 0 || (t.volumeRegistered || 0) > 0
    )
    let buyVol = 0
    let sellVol = 0
    let buyCount = 0
    let sellCount = 0
    let planCount = 0

    for (const t of trades) {
      if (t.volumeTraded === 0 && t.volumeRegistered > 0) {
        planCount++
      } else if (t.action === 'BUY' && t.volumeTraded > 0) {
        buyCount++
        buyVol += t.volumeTraded
      } else if (t.action === 'SELL' && t.volumeTraded > 0) {
        sellCount++
        sellVol += t.volumeTraded
      }
    }

    const netVol = buyVol - sellVol
    const latestTrade = trades[0]

    return {
      totalTrades: trades.length,
      buyCount,
      sellCount,
      planCount,
      buyVol,
      sellVol,
      netVol,
      latestTrade,
    }
  }, [companyProfileData])

  const hasEvents = processedEvents.length > 0

  return (
    <div className="space-y-4 w-full">
      {/* ── 1. CÁC THẺ KPI TỔNG HỢP: ƯU TIÊN NỘI BỘ LÊN ĐẦU & CHỈ SỐ CỔ TỨC ── */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {/* THẺ 1: GIAO DỊCH NỘI BỘ (ĐƯA LÊN TRƯỚC HÀNG ĐẦU) */}
        <div className="rounded-xl border border-border/70 bg-card/90 p-3 sm:p-3.5 shadow-2xs hover:border-border transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Giao dịch nội bộ</span>
            <div className="flex size-6 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <History className="size-3" />
            </div>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="font-mono text-xl sm:text-2xl font-black text-foreground">
              {insiderSummary.totalTrades > 0 ? insiderSummary.totalTrades : '—'}
            </span>
            <span className="text-xs font-bold text-muted-foreground">giao dịch</span>
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground truncate">
            {insiderSummary.totalTrades > 0 ? (
              insiderSummary.netVol !== 0 ? (
                <span className={insiderSummary.netVol > 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                  {insiderSummary.netVol > 0 ? 'Mua ròng: +' : 'Bán ròng: '}{fmtNum(insiderSummary.netVol)} CP
                </span>
              ) : (
                <span>{insiderSummary.buyCount} mua · {insiderSummary.sellCount} bán</span>
              )
            ) : (
              'Chưa ghi nhận GD'
            )}
          </p>
        </div>

        {/* THẺ 2: TỶ SUẤT CỔ TỨC (DY) */}
        <div className="rounded-xl border border-border/70 bg-card/90 p-3 sm:p-3.5 shadow-2xs hover:border-border transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tỷ suất cổ tức (DY)</span>
            <div className="flex size-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <TrendingUp className="size-3" />
            </div>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="font-mono text-xl sm:text-2xl font-black text-emerald-500 dark:text-emerald-400">
              {effectiveDy != null && effectiveDy > 0 ? `${effectiveDy.toFixed(1)}%` : '—'}
            </span>
            <span className="text-[11px] font-semibold text-muted-foreground">/ năm</span>
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground truncate">
            {effectiveDy != null
              ? `${effectiveDyInfo.sourceLabel}${currentPrice ? ` · Giá ${fmtNum(currentPrice)}đ` : ''}`
              : effectiveDyInfo.sourceLabel}
          </p>
        </div>

        {/* THẺ 3: CỔ TỨC TIỀN MẶT GẦN NHẤT */}
        <div className="rounded-xl border border-border/70 bg-card/90 p-3 sm:p-3.5 shadow-2xs hover:border-border transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cổ tức tiền {stats.latestYear || 'gần nhất'}</span>
            <div className="flex size-6 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Banknote className="size-3" />
            </div>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="font-mono text-xl sm:text-2xl font-black text-foreground">
              {stats.latestCashYear > 0 ? fmtNum(stats.latestCashYear) : '—'}
            </span>
            {stats.latestCashYear > 0 && (
              <span className="text-xs font-bold text-muted-foreground">đ/CP</span>
            )}
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground truncate">
            {stats.latestCashYear > 0 ? `Đã chi trả năm ${stats.latestYear}` : 'Chưa chi trả tiền mặt'}
          </p>
        </div>

        {/* THẺ 4: TỔNG ĐỢT SỰ KIỆN CỔ TỨC & TĂNG VỐN */}
        <div className="rounded-xl border border-border/70 bg-card/90 p-3 sm:p-3.5 shadow-2xs hover:border-border transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tổng đợt sự kiện</span>
            <div className="flex size-6 items-center justify-center rounded-lg bg-purple-500/15 text-purple-400">
              <Layers className="size-3" />
            </div>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="font-mono text-xl sm:text-2xl font-black text-purple-400">
              {stats.totalEvents}
            </span>
            <span className="text-xs font-bold text-muted-foreground">lần</span>
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground truncate">
            {stats.cashCount} lần tiền · {stats.stockOrRightsCount} lần CP/vốn
          </p>
        </div>
      </div>

      {/* ── 2. BỐ CỤC 2 CỘT CẠNH NHAU GỌN GÀNG: TRÁI (5/12) GIAO DỊCH NỘI BỘ · PHẢI (7/12) LỊCH SỬ CỔ TỨC ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* ── CỘT 1 (BÊN TRÁI, 5/12): GIAO DỊCH NỘI BỘ & CỔ ĐÔNG LỚN ── */}
        <div className="lg:col-span-5 min-w-0 w-full flex flex-col lg:h-[640px]">
          <StockShareholdersAndInsidersCard
            symbol={symbol}
            companyProfileData={companyProfileData}
            currentPrice={currentPrice}
            skipSelfFetch={skipProfileSelfFetch}
            className="h-full"
          />
        </div>

        {/* ── CỘT 2 (BÊN PHẢI, 7/12): LỊCH SỬ CỔ TỨC & BIỂU ĐỒ NHẬN ĐỊNH ── */}
        <div className="lg:col-span-7 min-w-0 w-full flex flex-col lg:h-[640px] rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
          {/* Header Bảng Cổ Tức với Tabs chuyển đổi, Bộ Lọc, Tìm kiếm & CSV */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-3.5 border-b border-border/60 bg-muted/20 shrink-0">
            {/* Tabs chuyển đổi giữa Bảng Sự Kiện và Biểu Đồ & Nhận Định */}
            <div className="flex items-center rounded-xl bg-muted/70 p-1 border border-border/60 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDividendSubTab('table')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer text-xs font-bold',
                  dividendSubTab === 'table'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Coins className="size-3.5 text-sky-400" />
                <span>Lịch Sử Cổ Tức</span>
                {processedEvents.length > 0 && (
                  <span className="rounded-full bg-sky-500/15 text-sky-400 px-1.5 py-0.2 text-[10px] font-mono">
                    {processedEvents.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDividendSubTab('charts')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer text-xs font-bold',
                  dividendSubTab === 'charts'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <TrendingUp className="size-3.5 text-emerald-400" />
                <span>Biểu Đồ &amp; Nhận Định</span>
              </button>
            </div>

            {/* Phía bên phải của Header: Bộ lọc cho Bảng hoặc Huy hiệu cho Biểu đồ */}
            {dividendSubTab === 'table' ? (
              hasEvents && (
                <div className="flex items-center rounded-lg bg-muted/60 p-0.5 border border-border/50 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setFilterType('all')}
                    className={cn(
                      'px-2 py-0.5 rounded-md transition-all cursor-pointer whitespace-nowrap',
                      filterType === 'all'
                        ? 'bg-background text-foreground shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    Tất cả ({processedEvents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterType('cash')}
                    className={cn(
                      'px-2 py-0.5 rounded-md transition-all cursor-pointer whitespace-nowrap',
                      filterType === 'cash'
                        ? 'bg-background text-foreground shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    Tiền mặt ({stats.cashCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterType('stock')}
                    className={cn(
                      'px-2 py-0.5 rounded-md transition-all cursor-pointer whitespace-nowrap',
                      filterType === 'stock'
                        ? 'bg-background text-foreground shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    CP &amp; Vốn ({stats.stockOrRightsCount})
                  </button>
                </div>
              )
            ) : (
              <span className={cn('text-[10px] font-bold px-2.5 py-0.5 rounded-full border', policyAssessment.badgeColor)}>
                {policyAssessment.badge}
              </span>
            )}

            {/* Thanh tìm kiếm nhanh theo năm / nội dung + Xuất CSV (chỉ hiện ở tab Bảng khi có sự kiện) */}
            {dividendSubTab === 'table' && hasEvents && (
              <div className="flex items-center gap-1.5 w-full pt-0.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
                  <input
                    type="text"
                    value={divSearch}
                    onChange={(e) => setDivSearch(e.target.value)}
                    placeholder="Tìm theo năm (VD: 2026) hoặc nội dung sự kiện..."
                    className="h-7 w-full rounded-lg border border-border/70 bg-background/80 pl-7 pr-6 text-[11px] text-foreground placeholder:text-muted-foreground/70 outline-none focus:border-primary/60"
                  />
                  {divSearch && (
                    <button
                      type="button"
                      onClick={() => setDivSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Xóa từ khóa"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleExportDividendCsv}
                  disabled={filteredEvents.length === 0}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-border/70 bg-background/80 hover:bg-muted text-[11px] font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  title="Xuất lịch sử cổ tức ra file Excel CSV"
                >
                  <Download className="size-3" />
                  <span>CSV</span>
                </button>
              </div>
            )}
          </div>

          {/* Nội dung Tab con Cổ Tức */}
          {!hasEvents ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <div className="size-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-3">
                <Coins className="size-6" />
              </div>
              <h4 className="text-sm font-bold text-foreground">Chưa có dữ liệu cổ tức</h4>
              <p className="mt-1 text-xs text-muted-foreground max-w-xs">
                Mã <span className="font-mono font-bold text-foreground">{symbol}</span> chưa ghi nhận sự kiện chi trả cổ tức trong hệ thống.
              </p>
            </div>
          ) : dividendSubTab === 'table' ? (
            /* TAB 1: BẢNG SỰ KIỆN CỔ TỨC (TỰ ĐỘNG CHUYỂN CỘT PHẢI SANG MỨC CHI TRẢ KHI KHÔNG CÓ NGÀY THỰC HIỆN) */
            <div className="flex-1 flex flex-col overflow-hidden min-h-0">
              <div className="flex-1 overflow-y-auto max-h-[480px] lg:max-h-none scrollbar-thin scrollbar-thumb-muted-foreground/20 hover:scrollbar-thumb-muted-foreground/40 min-h-0">
                <table className="w-full table-fixed text-left border-collapse text-xs">
                  <colgroup>
                    <col style={{ width: '88px' }} />
                    <col style={{ width: 'auto' }} />
                    <col style={{ width: hasAnyExecDate ? '94px' : '102px' }} />
                  </colgroup>
                  <thead className="sticky top-0 z-20 bg-card border-b border-border/80">
                    <tr className="bg-muted/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground h-9">
                      <th
                        className="py-2.5 px-2.5 sm:px-3 whitespace-nowrap"
                        title="Ngày Giao dịch Không hưởng quyền (mua cổ phiếu từ ngày này trở đi sẽ không nhận quyền cổ tức)"
                      >
                        <span className="underline decoration-dotted underline-offset-2 cursor-help">GD KHQ</span>
                      </th>
                      <th
                        className="py-2.5 px-2 sm:px-2.5 whitespace-nowrap"
                        title="Chi tiết sự kiện cổ tức & phát hành (CĐHH = Cổ đông hiện hữu)"
                      >
                        SỰ KIỆN
                      </th>
                      <th className="py-2.5 px-2.5 sm:px-3 whitespace-nowrap text-right">
                        {hasAnyExecDate ? 'THỰC HIỆN' : 'MỨC CHI TRẢ'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filteredEvents.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-10 text-center text-xs text-muted-foreground">
                          Không tìm thấy sự kiện nào khớp với &ldquo;{divSearch.trim()}&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      filteredEvents.map((evt) => (
                        <tr
                          key={evt.id}
                          className="hover:bg-muted/40 transition-colors group cursor-default"
                        >
                          {/* Ngày GD KHQ */}
                          <td className="py-2.5 px-2.5 sm:px-3 font-mono text-[11px] sm:text-[11.5px] font-medium text-foreground/85 whitespace-nowrap align-middle">
                            {formatDateVn(evt.date)}
                          </td>

                          {/* Sự kiện */}
                          <td className="py-2.5 px-2 sm:px-2.5 align-middle">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="font-semibold text-foreground text-xs leading-snug group-hover:text-primary transition-colors break-words"
                                title={evt.title}
                              >
                                {evt.title}
                              </span>
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase shrink-0',
                                  evt.typeBadge
                                )}
                              >
                                {evt.typeLabel}
                              </span>
                            </div>
                          </td>

                          {/* Cột phải: Ngày thực hiện (nếu có dữ liệu) HOẶC Mức chi trả nổi bật */}
                          <td className="py-2.5 px-2.5 sm:px-3 font-mono text-[11px] sm:text-[11.5px] font-medium text-muted-foreground whitespace-nowrap text-right align-middle">
                            {hasAnyExecDate ? (
                              evt.execDate !== '—' ? (
                                <span className="text-foreground/85">{formatDateVn(evt.execDate)}</span>
                              ) : (
                                <span className="text-muted-foreground/40">—</span>
                              )
                            ) : (
                              <div className="flex flex-col items-end leading-tight gap-0.5">
                                {evt.cashVnd > 0 && (
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    {fmtNum(evt.cashVnd)}đ
                                  </span>
                                )}
                                {evt.stockPct > 0 && (
                                  <span className="font-bold text-sky-600 dark:text-sky-400">
                                    +{evt.stockPct}% CP
                                  </span>
                                )}
                                {evt.cashVnd <= 0 && evt.stockPct <= 0 && (
                                  <span className="text-muted-foreground/50">—</span>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer bảng tóm tắt */}
              <div className="flex items-center justify-between px-3.5 py-2 border-t border-border/60 bg-muted/20 text-[11px] text-muted-foreground shrink-0">
                <span>Hiển thị <strong>{filteredEvents.length}</strong> / {processedEvents.length} sự kiện</span>
                <span className="font-mono text-[10.5px] hidden sm:inline">Cuộn danh sách để xem thêm các năm trước ↓</span>
              </div>
            </div>
          ) : (
            /* TAB 2: BIỂU ĐỒ & NHẬN ĐỊNH CHÍNH SÁCH */
            <div className="flex-1 flex flex-col justify-between p-3.5 sm:p-4 overflow-y-auto space-y-3 min-h-0 scrollbar-thin">
              {/* Biểu đồ 1: Cổ tức bằng tiền (đ) */}
              <div className="rounded-xl border border-border/70 bg-card p-3 shadow-2xs flex flex-col h-[205px] shrink-0">
                <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-border/40 shrink-0">
                  <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <Banknote className="size-3.5" />
                    <span>Cổ tức bằng tiền mặt (VNĐ/CP)</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground font-semibold">
                      Theo năm
                    </span>
                    <ChartDownloadButton
                      targetRef={cashChartRef}
                      title={`${symbol} · Cổ tức bằng tiền mặt`}
                      subtitle={companyName || 'Đơn vị: VNĐ/CP theo năm'}
                      fileName={`${symbol}-co-tuc-tien-mat`}
                    />
                  </div>
                </div>

                <div ref={cashChartRef} className="relative flex-1 w-full min-h-0">
                  <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartAnnualData}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148, 163, 184, 0.18)"
                      />
                      <XAxis
                        dataKey="year"
                        axisLine={{ stroke: 'rgba(148, 163, 184, 0.3)' }}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                      />
                      <YAxis
                        width={44}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        tickFormatter={(v) =>
                          v >= 1000
                            ? `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`
                            : `${v}`
                        }
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null
                          const d = payload[0].payload
                          return (
                            <div className="rounded-xl border border-border/80 bg-background/95 p-2.5 shadow-lg backdrop-blur-md">
                              <p className="font-mono text-xs font-bold text-muted-foreground">
                                Năm {d.year}
                              </p>
                              <p className="mt-0.5 font-mono text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                                Cổ tức tiền: {fmtNum(d.cashTotal)} đ/CP
                              </p>
                            </div>
                          )
                        }}
                      />
                      <Bar
                        dataKey="cashTotal"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={38}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Biểu đồ 2: Cổ tức bằng CP (%) */}
              <div className="rounded-xl border border-border/70 bg-card p-3 shadow-2xs flex flex-col h-[185px] shrink-0">
                <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-border/40 shrink-0">
                  <h4 className="text-xs font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                    <Award className="size-3.5" />
                    <span>Cổ tức bằng cổ phiếu &amp; Thưởng (%)</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground font-semibold">
                      Theo năm
                    </span>
                    <ChartDownloadButton
                      targetRef={stockChartRef}
                      title={`${symbol} · Cổ tức cổ phiếu & Thưởng`}
                      subtitle={companyName || 'Đơn vị: % theo năm'}
                      fileName={`${symbol}-co-tuc-co-phieu`}
                    />
                  </div>
                </div>

                <div ref={stockChartRef} className="relative flex-1 w-full min-h-0">
                  <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartAnnualData}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148, 163, 184, 0.18)"
                      />
                      <XAxis
                        dataKey="year"
                        axisLine={{ stroke: 'rgba(148, 163, 184, 0.3)' }}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                      />
                      <YAxis
                        width={40}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        domain={[0, (dataMax: number) => Math.max(1, dataMax)]}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null
                          const d = payload[0].payload
                          return (
                            <div className="rounded-xl border border-border/80 bg-background/95 p-2.5 shadow-lg backdrop-blur-md">
                              <p className="font-mono text-xs font-bold text-muted-foreground">
                                Năm {d.year}
                              </p>
                              <p className="mt-0.5 font-mono text-xs font-extrabold text-sky-600 dark:text-sky-400">
                                Cổ tức cổ phiếu: {d.stockTotal}%
                              </p>
                            </div>
                          )
                        }}
                      />
                      <Bar
                        dataKey="stockTotal"
                        fill="#38bdf8"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={38}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Thẻ Phân Tích Thông Minh */}
              <div className="rounded-xl border border-border/70 bg-card p-3 shadow-2xs flex flex-col justify-between shrink-0">
                <div className="flex items-center justify-between pb-1.5 border-b border-border/50">
                  <h4 className="text-xs sm:text-sm font-extrabold text-foreground tracking-tight flex items-center gap-1.5">
                    <ShieldCheck className="size-4 text-emerald-500 dark:text-emerald-400" />
                    <span>Nhận Định Chính Sách Cổ Tức</span>
                  </h4>
                  <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border', policyAssessment.badgeColor)}>
                    {policyAssessment.badge}
                  </span>
                </div>

                {/* 4 Chỉ số nhanh */}
                <div className="grid grid-cols-2 gap-2 my-2">
                  <div className="rounded-lg bg-muted/40 p-2 border border-border/50">
                    <span
                      className="text-[10px] font-medium text-muted-foreground block"
                      title="Tổng cộng mệnh giá tiền mặt chi trả qua các kỳ (chưa điều chỉnh pha loãng / chia tách cổ phiếu)"
                    >
                      Lũy kế tiền mặt (chưa ĐC chia tách)
                    </span>
                    <span className="font-mono text-xs sm:text-sm font-bold text-foreground">
                      {fmtNum(stats.cumulativeCash)} <span className="text-[10px] font-normal text-muted-foreground">đ/CP</span>
                    </span>
                  </div>
                  <div className="rounded-lg bg-muted/40 p-2 border border-border/50">
                    <span className="text-[10px] font-medium text-muted-foreground block">Mức độ chi trả đều đặn</span>
                    <span className="font-mono text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {stats.cashConsistency} <span className="text-[10px] font-normal text-muted-foreground">năm gần nhất</span>
                    </span>
                  </div>
                  <div className="rounded-lg bg-muted/40 p-2 border border-border/50">
                    <span className="text-[10px] font-medium text-muted-foreground block">Tỷ suất cổ tức vs LS tiết kiệm</span>
                    <span className="font-mono text-xs font-bold text-foreground">
                      {effectiveDy ? `${effectiveDy.toFixed(1)}%` : '—'} <span className="text-[10px] font-normal text-muted-foreground">vs ~5.0%/năm</span>
                    </span>
                  </div>
                  <div className="rounded-lg bg-muted/40 p-2 border border-border/50">
                    <span className="text-[10px] font-medium text-muted-foreground block">Cơ cấu chính sách vốn</span>
                    <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">
                      {stats.cashCount} tiền · {stats.stockOrRightsCount} CP/vốn
                    </span>
                  </div>
                </div>

                {/* Lời nhận định */}
                <p className="text-[11px] text-muted-foreground leading-relaxed bg-muted/20 rounded-md p-1.5 border border-border/40">
                  {policyAssessment.desc}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 3. BIỂU ĐỒ GIÁ & ĐIỂM MUA/BÁN NỘI BỘ TRỰC QUAN (TÁI SỬ DỤNG NẾN 5 NĂM DÙNG CHUNG) ── */}
      {insiderSummary.totalTrades > 0 && (
        <InsiderTradingPriceChart
          symbol={symbol}
          trades={companyProfileData?.insiderTrades}
          sharedCandles={sharedCandles}
        />
      )}
    </div>
  )
}
