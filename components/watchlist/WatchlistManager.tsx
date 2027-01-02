'use client'

import { useState, useEffect, useMemo, useTransition, useRef } from 'react'
import Link from 'next/link'
import {
  Star,
  Plus,
  Trash2,
  Search,
  Sparkles,
  LogIn,
  Loader2,
  AlertCircle,
  FolderHeart,
  SlidersHorizontal,
  ChevronDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ListPlus,
  Check,
  X,
  RotateCcw,
  Download,
  TrendingUp,
  Crown,
  Target,
  StickyNote,
  FolderPlus,
  Pencil,
  Newspaper,
  FileText,
  Table2,
  GitCompareArrows,
  Copy,
  Undo2,
  ShieldAlert,
  ShieldCheck,
  Radio,
  Flame,
  Lock,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { getGuestWatchlist, addGuestTicker, removeGuestTicker, addBulkGuestTickers } from '@/lib/guest-watchlist'
import {
  getUserWatchlist,
  addTickerToWatchlist,
  removeTickerFromWatchlist,
  syncGuestWatchlist,
  addBulkTickersToWatchlist,
  createWatchlistGroup,
  renameWatchlistGroup,
  deleteWatchlistGroup,
  updateWatchlistItemMeta,
  type WatchlistGroup,
  type WatchlistItem,
} from '@/lib/watchlist-service'
import { WatchlistNewsFeedTab } from '@/components/watchlist/WatchlistNewsFeedTab'
import { WatchlistReportsTab } from '@/components/watchlist/WatchlistReportsTab'
import {
  WatchlistSignalsStrip,
  type WatchlistSignalFilter,
} from '@/components/watchlist/WatchlistSignalsStrip'
import type {
  WatchlistSignalsPayload,
  WatchlistStockSignals,
} from '@/lib/watchlist-signals-types'
import { AuthModal } from '@/components/auth/AuthModal'
import { useAuth } from '@/lib/use-auth'
import { fmtPrice, fmtNum, fmtPct, fmtBillion } from '@/lib/format'
import { cn } from '@/lib/utils'

export type CriteriaKey =
  | 'd1'
  | 'val'
  | 'cap'
  | 'pe'
  | 'peAdj'
  | 'ktpl'
  | 'pb'
  | 'm1'
  | 'm3'
  | 'ytd'
  | 'w1'
  | 'm6'
  | 'y1'
  | 'roe'
  | 'dy'
  | 'rec'
  | 'upside'
  | 'kqkd'
  | 'redFlag'
  | 'nowcast'
  | 'commodity'
  | 'aiScore'
  | 'targetPrice'
  | 'note'

export interface CriteriaItem {
  key: CriteriaKey
  label: string
  shortLabel: string
  group: 'valuation' | 'price' | 'performance' | 'signals' | 'personal'
  description: string
}

export const ALL_CRITERIA: CriteriaItem[] = [
  // Định giá & Quy mô
  { key: 'cap', label: 'Vốn Hóa (tỷ)', shortLabel: 'Vốn Hóa', group: 'valuation', description: 'Vốn hóa thị trường (tỷ VNĐ)' },
  { key: 'pe', label: 'P/E', shortLabel: 'P/E', group: 'valuation', description: 'Hệ số Giá / Lợi nhuận mỗi cổ phiếu (báo cáo)' },
  { key: 'peAdj', label: 'P/E Thực (KTPL)', shortLabel: 'P/E Thực', group: 'valuation', description: 'P/E thực tế sau khi trừ Quỹ Khen thưởng Phúc lợi (VIP)' },
  { key: 'ktpl', label: 'Quỹ KTPL (%)', shortLabel: 'KTPL %', group: 'valuation', description: 'Tỷ lệ trích Quỹ Khen thưởng Phúc lợi từ LNST (VIP)' },
  { key: 'pb', label: 'P/B', shortLabel: 'P/B', group: 'valuation', description: 'Hệ số Giá / Giá trị sổ sách' },
  // Biến động giá & Thanh khoản
  { key: 'd1', label: 'Hôm nay (1D)', shortLabel: '1D', group: 'price', description: 'Biến động giá phiên giao dịch gần nhất (%)' },
  { key: 'val', label: 'GTGD (tỷ)', shortLabel: 'GTGD', group: 'price', description: 'Giá trị giao dịch phiên gần nhất (tỷ VNĐ)' },
  { key: 'w1', label: '1 Tuần', shortLabel: '1 Tuần', group: 'price', description: 'Hiệu suất biến động giá 1 tuần gần nhất (%)' },
  { key: 'm1', label: '1 Tháng', shortLabel: '1 Tháng', group: 'price', description: 'Hiệu suất biến động giá 1 tháng gần nhất (%)' },
  { key: 'm3', label: '3 Tháng', shortLabel: '3 Tháng', group: 'price', description: 'Hiệu suất biến động giá 3 tháng gần nhất (%)' },
  { key: 'm6', label: '6 Tháng', shortLabel: '6 Tháng', group: 'price', description: 'Hiệu suất biến động giá 6 tháng gần nhất (%)' },
  { key: 'y1', label: '1 Năm', shortLabel: '1 Năm', group: 'price', description: 'Hiệu suất biến động giá 1 năm qua (%)' },
  { key: 'ytd', label: 'YTD', shortLabel: 'YTD', group: 'price', description: 'Hiệu suất biến động giá từ đầu năm đến nay (%)' },
  // Hiệu quả, Cổ tức & CTCK
  { key: 'roe', label: 'ROE', shortLabel: 'ROE', group: 'performance', description: 'Tỷ suất sinh lời trên vốn chủ sở hữu (%)' },
  { key: 'dy', label: 'Cổ Tức', shortLabel: 'Cổ Tức', group: 'performance', description: 'Tỷ suất cổ tức tiền mặt hàng năm (%)' },
  { key: 'rec', label: 'Khuyến nghị CTCK', shortLabel: 'CTCK', group: 'performance', description: 'Khuyến nghị chủ đạo gần nhất từ các CTCK' },
  { key: 'upside', label: 'Upside CTCK', shortLabel: 'Upside', group: 'performance', description: 'Biên định giá so với giá mục tiêu đồng thuận CTCK (%)' },
  // Radar tín hiệu liên tab
  { key: 'kqkd', label: 'KQKD mới nhất', shortLabel: 'KQKD', group: 'signals', description: 'Tăng trưởng LNST YoY & tiến độ kế hoạch kỳ BCTC gần nhất' },
  { key: 'redFlag', label: 'Cờ rủi ro BCTC', shortLabel: 'Rủi ro', group: 'signals', description: 'Quét 6 cờ rủi ro tài chính, dòng tiền, kiểm toán & cổ tức' },
  { key: 'nowcast', label: 'Nowcast thực địa', shortLabel: 'Nowcast', group: 'signals', description: 'Tín hiệu sớm trước BCTC từ Cảng biển, Điện, Thủy sản & Hải quan' },
  { key: 'commodity', label: 'Hàng hóa tác động', shortLabel: 'Hàng hóa', group: 'signals', description: 'Biến động giá hàng hóa đầu ra/đầu vào tác động biên lợi nhuận' },
  { key: 'aiScore', label: 'Nghiên cứu AI', shortLabel: 'Điểm AI', group: 'signals', description: 'Điểm động 3-Engine & bài định giá chuyên sâu RNAV/SOTP' },
  // Cá nhân hóa
  { key: 'targetPrice', label: 'Vùng mua cá nhân', shortLabel: 'Vùng mua', group: 'personal', description: 'Giá mục tiêu / vùng mua tự đặt (tự báo khi thị giá chạm ngưỡng)' },
  { key: 'note', label: 'Ghi chú', shortLabel: 'Ghi chú', group: 'personal', description: 'Ghi chú luận điểm đầu tư cá nhân cho từng mã' },
]

export const DEFAULT_COLUMNS: CriteriaKey[] = ['d1', 'cap', 'peAdj', 'ytd', 'upside', 'kqkd', 'redFlag', 'targetPrice']
export const DEFAULT_FREE_COLUMNS: CriteriaKey[] = ['d1', 'cap', 'pe', 'ytd', 'upside', 'kqkd', 'redFlag', 'targetPrice']
export const RADAR_COLUMNS: CriteriaKey[] = ['d1', 'kqkd', 'redFlag', 'nowcast', 'commodity', 'aiScore', 'upside']

const REC_BADGE_CLASS: Record<string, string> = {
  MUA: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400',
  'KHẢ QUAN': 'border-teal-500/35 bg-teal-500/15 text-teal-300',
  'NẮM GIỮ': 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  BÁN: 'border-rose-500/35 bg-rose-500/15 text-rose-400',
}

export type StockInfo = {
  ticker: string
  watchlistId: string | null
  name: string
  exchange: string
  price: number | null
  d1?: number | null
  val?: number | null
  cap?: number | null
  pe?: number | null
  peAdj?: number | null
  ktpl?: number | null
  hasKtpl?: boolean
  pb?: number | null
  w1?: number | null
  m1?: number | null
  m3?: number | null
  m6?: number | null
  y1?: number | null
  ytd?: number | null
  roe?: number | null
  dy?: number | null
  targetPriceVnd?: number | null
  consensusSources?: number
  rec?: string | null
  upside?: number | null
  targetPrice?: number | null
  note?: string | null
  hitBuyZone: boolean
  signals?: WatchlistStockSignals | null
  // Giá trị số/chuỗi chuẩn hóa phục vụ sắp xếp & xuất CSV cho 5 cột tín hiệu liên tab
  kqkd?: number | null
  redFlag?: number | null
  nowcast?: number | null
  commodity?: number | null
  aiScore?: number | null
}

function renderCriteriaCell(
  s: StockInfo,
  key: CriteriaKey,
  isVip: boolean,
  onOpenMetaEditor: (stock: StockInfo) => void
) {
  switch (key) {
    case 'd1': {
      if (s.d1 == null) return <span className="text-[#64748b]">—</span>
      const isPos = s.d1 > 0
      const isNeg = s.d1 < 0
      return (
        <span
          className={cn(
            'font-mono text-xs font-bold',
            isPos ? 'text-emerald-400' : isNeg ? 'text-rose-400' : 'text-amber-300'
          )}
        >
          {isPos ? '+' : ''}
          {fmtNum(s.d1, 2)}%
        </span>
      )
    }
    case 'val':
      return s.val != null ? (
        <span className="font-mono text-[#cbd5e1]">
          {s.val >= 100 ? fmtNum(s.val, 0) : fmtNum(s.val, 1)} tỷ
        </span>
      ) : (
        <span className="text-[#64748b]">—</span>
      )
    case 'cap':
      return (
        <span className="font-mono text-[#F0F3F6] font-medium">
          {s.cap != null ? fmtBillion(s.cap) : '—'}
        </span>
      )
    case 'pe':
      return (
        <span className="font-mono text-[#F0F3F6]">
          {s.pe != null ? fmtNum(s.pe, 1) : '—'}
        </span>
      )
    case 'peAdj':
      if (!isVip) {
        return (
          <Link
            href="/nang-cap"
            className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
            title="Đặc quyền Hội viên VIP: P/E thực tế sau khi trừ Quỹ KTPL"
          >
            <Crown className="size-2.5" /> VIP
          </Link>
        )
      }
      return (
        <span
          className="font-mono font-semibold text-amber-300"
          title={
            s.ktpl != null && s.ktpl > 0
              ? `P/E báo cáo: ${s.pe != null ? fmtNum(s.pe, 1) : '—'}x · Quỹ KTPL: ${fmtNum(s.ktpl, 1)}%`
              : `P/E báo cáo: ${s.pe != null ? fmtNum(s.pe, 1) : '—'}x`
          }
        >
          {s.peAdj != null ? fmtNum(s.peAdj, 1) : s.pe != null ? fmtNum(s.pe, 1) : '—'}
        </span>
      )
    case 'ktpl':
      if (!isVip) {
        return s.hasKtpl ? (
          <Link
            href="/nang-cap"
            className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
            title="Đặc quyền Hội viên VIP: Tỷ lệ trích Quỹ KTPL từ LNST"
          >
            <Crown className="size-2.5" /> VIP
          </Link>
        ) : (
          <span className="text-[#64748b]">—</span>
        )
      }
      return s.ktpl != null ? (
        <span className={cn('font-mono text-xs font-semibold', s.ktpl >= 10 ? 'text-rose-400' : s.ktpl > 0 ? 'text-amber-300' : 'text-emerald-400')}>
          {fmtNum(s.ktpl, 1)}%
        </span>
      ) : (
        <span className="text-[#64748b]">—</span>
      )
    case 'pb':
      return (
        <span className="font-mono text-[#9EACB9]">
          {s.pb != null ? fmtNum(s.pb, 1) : '—'}
        </span>
      )
    case 'w1':
    case 'm1':
    case 'm3':
    case 'm6':
    case 'y1':
    case 'ytd': {
      const val = s[key]
      if (val == null) return <span className="text-[#64748b]">—</span>
      const isPos = val > 0
      const isNeg = val < 0
      return (
        <span
          className={cn(
            'font-mono text-xs font-semibold inline-flex items-center gap-0.5',
            isPos ? 'text-emerald-400' : isNeg ? 'text-rose-400' : 'text-[#8b949e]'
          )}
        >
          {isPos ? '+' : ''}
          {fmtNum(val, 1)}%
        </span>
      )
    }
    case 'roe':
      return s.roe != null ? (
        <span className={cn('font-mono font-semibold', s.roe >= 15 ? 'text-emerald-400 font-bold' : 'text-[#F0F3F6]')}>
          {fmtNum(s.roe, 1)}%
        </span>
      ) : (
        <span className="text-[#64748b]">—</span>
      )
    case 'dy':
      return (
        <span className="font-mono text-[#F0F3F6]">
          {s.dy != null ? `${fmtNum(s.dy, 1)}%` : '—'}
        </span>
      )
    case 'rec':
      return s.rec ? (
        <span
          className={cn(
            'inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap',
            REC_BADGE_CLASS[s.rec] || 'border-white/10 bg-white/5 text-[#cbd5e1]'
          )}
          title={s.consensusSources ? `Đồng thuận từ ${s.consensusSources} CTCK` : undefined}
        >
          {s.rec}
        </span>
      ) : (
        <span className="text-[#64748b]">—</span>
      )
    case 'upside':
      return s.upside != null ? (
        <span
          className={cn(
            'font-mono font-bold',
            s.upside > 0 ? 'text-emerald-400' : s.upside < 0 ? 'text-rose-400' : 'text-[#8b949e]'
          )}
          title={
            s.targetPriceVnd
              ? `Giá MT đồng thuận (${s.consensusSources || 1} CTCK): ${s.targetPriceVnd.toLocaleString('vi-VN')} đ${s.rec ? ` · ${s.rec}` : ''}`
              : undefined
          }
        >
          {fmtPct(s.upside, 1)}
        </span>
      ) : (
        <span className="text-[#64748b] font-normal">—</span>
      )
    case 'kqkd': {
      const e = s.signals?.earnings
      if (!e) return <span className="text-[#64748b]">—</span>
      const isTurnaround = e.npTrend === 'turnaround'
      const isToLoss = e.npTrend === 'to_loss'
      const mainLabel = isTurnaround
        ? 'Lỗ→Lãi'
        : isToLoss
        ? 'Lãi→Lỗ'
        : e.npYoY != null
        ? `${e.npYoY > 0 ? '+' : ''}${fmtNum(e.npYoY, 1)}%`
        : e.status === 'radar_only'
        ? 'Đã ra BC'
        : '—'
      const mainTone = isTurnaround
        ? 'text-emerald-400'
        : isToLoss
        ? 'text-rose-400'
        : e.npYoY != null
        ? e.npYoY > 0
          ? 'text-emerald-400'
          : e.npYoY < 0
          ? 'text-rose-400'
          : 'text-[#cbd5e1]'
        : 'text-sky-300'
      const tooltipParts = [
        `${e.periodShortLabel}${e.reportDate ? ` (${e.reportDate.slice(0, 10)})` : ''}`,
        e.npQ != null ? `LNST: ${fmtNum(e.npQ, 0)} tỷ` : null,
        e.npYoY != null ? `LNST YoY: ${e.npYoY > 0 ? '+' : ''}${fmtNum(e.npYoY, 1)}%` : null,
        e.revYoY != null ? `DT YoY: ${e.revYoY > 0 ? '+' : ''}${fmtNum(e.revYoY, 1)}%` : null,
        e.npPlanPct != null ? `Hoàn thành KH: ${fmtNum(e.npPlanPct, 0)}%` : null,
      ].filter(Boolean)
      return (
        <Link
          href="/ket-qua-kinh-doanh"
          prefetch={false}
          title={tooltipParts.join(' · ')}
          className="inline-flex flex-col items-end leading-tight hover:opacity-85 transition-opacity"
        >
          <span className={cn('font-mono text-xs font-bold whitespace-nowrap', mainTone)}>
            {mainLabel}
          </span>
          <span className="text-[10px] font-mono text-[#8B949E] whitespace-nowrap">
            {e.periodShortLabel}
            {e.npPlanPct != null ? ` · KH ${Math.round(e.npPlanPct)}%` : ''}
          </span>
        </Link>
      )
    }
    case 'redFlag': {
      const rf = s.signals?.redFlag
      if (!rf) return <span className="text-[#64748b]">—</span>
      const isDanger = rf.failCount > 0
      const isWarn = !isDanger && rf.warnCount > 0
      return (
        <Link
          href={`/stock/${s.ticker}#overview-signals`}
          prefetch={false}
          title={
            rf.topIssue
              ? `${rf.failCount} cờ đỏ, ${rf.warnCount} lưu ý — ${rf.topIssue}`
              : `Đạt ${rf.passCount} tiêu chí an toàn BCTC`
          }
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap transition-opacity hover:opacity-85',
            isDanger
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              : isWarn
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
          )}
        >
          {isDanger || isWarn ? (
            <ShieldAlert className="size-3 shrink-0" />
          ) : (
            <ShieldCheck className="size-3 shrink-0" />
          )}
          <span>
            {isDanger
              ? `${rf.failCount} cờ đỏ`
              : isWarn
              ? `${rf.warnCount} lưu ý`
              : 'An toàn'}
          </span>
        </Link>
      )
    }
    case 'nowcast': {
      const nc = s.signals?.nowcast
      if (!nc) return <span className="text-[#64748b]">—</span>
      const badgeCls =
        nc.verdict === 'positive'
          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          : nc.verdict === 'caution'
          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
          : 'border-sky-500/35 bg-sky-500/12 text-sky-300'
      return (
        <Link
          href={nc.hubHref}
          prefetch={false}
          title={`${nc.domainLabel} (${nc.periodLabel}): ${nc.headline}`}
          className="inline-flex flex-col items-end leading-tight hover:opacity-85 transition-opacity"
        >
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap',
              badgeCls
            )}
          >
            <Radio className="size-2.5 shrink-0" />
            <span>{nc.verdictLabel}</span>
          </span>
          <span className="mt-0.5 text-[10px] text-[#8B949E] whitespace-nowrap">
            {nc.domainLabel}
          </span>
        </Link>
      )
    }
    case 'commodity': {
      const cm = s.signals?.commodity
      if (!cm) return <span className="text-[#64748b]">—</span>
      const badgeCls =
        cm.overallTone === 'positive'
          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
          : cm.overallTone === 'negative'
          ? 'border-rose-500/40 bg-rose-500/12 text-rose-300'
          : 'border-orange-500/35 bg-orange-500/10 text-orange-300'
      return (
        <Link
          href={`/stock/${s.ticker}#overview-signals`}
          prefetch={false}
          title={`${cm.overallLabel} (${cm.count} mặt hàng) · Nổi bật: ${cm.topName}${cm.topPct != null ? ` (${cm.topLabel} ${cm.topPct > 0 ? '+' : ''}${cm.topPct.toFixed(1)}%)` : ''}`}
          className="inline-flex flex-col items-end leading-tight hover:opacity-85 transition-opacity max-w-[155px]"
        >
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap',
              badgeCls
            )}
          >
            <Flame className="size-2.5 shrink-0" />
            <span className="truncate max-w-[92px]">{cm.topName}</span>
            {cm.topPct != null && (
              <span className="font-mono">
                {cm.topPct > 0 ? '+' : ''}
                {cm.topPct.toFixed(1)}%
              </span>
            )}
          </span>
          <span className="mt-0.5 text-[10px] text-[#8B949E] whitespace-nowrap">
            {cm.overallLabel}
            {cm.count > 1 ? ` · ${cm.count} MH` : ''}
          </span>
        </Link>
      )
    }
    case 'aiScore': {
      const ai = s.signals?.aiResearch
      if (!ai) return <span className="text-[#64748b]">—</span>
      if (!isVip) {
        return (
          <Link
            href={`/nghien-cuu-ai/${ai.slug}`}
            prefetch={false}
            title="Có báo cáo Nghiên cứu chuyên sâu AI (nâng cấp VIP để xem điểm 3-Engine & định giá RNAV)"
            className="inline-flex items-center gap-1 rounded-md border border-violet-500/35 bg-violet-500/12 px-1.5 py-0.5 text-[10.5px] font-bold text-violet-300 hover:bg-violet-500/20 whitespace-nowrap transition-colors"
          >
            <Lock className="size-2.5 shrink-0" />
            <span>Bài AI (VIP)</span>
          </Link>
        )
      }
      const score = ai.currentScore
      const scoreCls =
        score != null && score >= 80
          ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
          : score != null && score >= 70
          ? 'border-violet-500/45 bg-violet-500/15 text-violet-300'
          : 'border-amber-500/40 bg-amber-500/12 text-amber-300'
      return (
        <Link
          href={`/nghien-cuu-ai/${ai.slug}`}
          prefetch={false}
          title={`${ai.currentClassification || 'Nghiên cứu AI'}${ai.reportPeriod ? ` (${ai.reportPeriod})` : ''}${ai.upside != null ? ` · Upside SOTP: ${ai.upside > 0 ? '+' : ''}${ai.upside.toFixed(1)}%` : ''}`}
          className="inline-flex flex-col items-end leading-tight hover:opacity-85 transition-opacity"
        >
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap',
              scoreCls
            )}
          >
            <Sparkles className="size-2.5 shrink-0" />
            <span>{score != null ? `${score.toFixed(1)}đ` : 'Xem AI'}</span>
          </span>
          {(ai.upside != null || ai.currentClassification) && (
            <span className="mt-0.5 text-[10px] font-mono text-[#8B949E] whitespace-nowrap">
              {ai.upside != null
                ? `SOTP ${ai.upside > 0 ? '+' : ''}${Math.round(ai.upside)}%`
                : ai.currentClassification}
            </span>
          )}
        </Link>
      )
    }
    case 'targetPrice': {
      const diffPct =
        s.targetPrice != null && s.price != null && s.price > 0
          ? ((s.price - s.targetPrice) / s.targetPrice) * 100
          : null
      return (
        <button
          type="button"
          onClick={() => onOpenMetaEditor(s)}
          className="group/tp inline-flex flex-col items-end text-right cursor-pointer"
          title="Bấm để đặt hoặc sửa giá vùng mua / mục tiêu cá nhân"
        >
          {s.targetPrice != null ? (
            <>
              <span
                className={cn(
                  'font-mono font-bold text-xs flex items-center gap-1',
                  s.hitBuyZone ? 'text-emerald-400' : 'text-sky-300 group-hover/tp:text-white'
                )}
              >
                {s.hitBuyZone && <span title="Thị giá đang ở trong vùng mua mục tiêu!">🎯</span>}
                {s.targetPrice.toLocaleString('vi-VN')}
              </span>
              {diffPct != null && (
                <span
                  className={cn(
                    'text-[10px] font-mono',
                    s.hitBuyZone ? 'text-emerald-400 font-semibold' : 'text-[#8b949e]'
                  )}
                >
                  {s.hitBuyZone
                    ? `Chạm vùng (${diffPct.toFixed(1)}%)`
                    : `Còn +${diffPct.toFixed(1)}%`}
                </span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1 rounded border border-dashed border-white/15 px-1.5 py-0.5 text-[10px] text-[#64748b] group-hover/tp:border-emerald-500/40 group-hover/tp:text-emerald-400 transition-colors">
              <Target className="size-2.5" /> Đặt giá
            </span>
          )}
        </button>
      )
    }
    case 'note':
      return (
        <button
          type="button"
          onClick={() => onOpenMetaEditor(s)}
          className="inline-flex items-center justify-end gap-1 max-w-[160px] text-right cursor-pointer group/nt"
          title={s.note ? `${s.note} (Bấm để sửa)` : 'Thêm ghi chú đầu tư'}
        >
          {s.note ? (
            <span className="truncate rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] text-[#cbd5e1] group-hover/nt:border-emerald-500/40 group-hover/nt:text-white">
              {s.note}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] text-[#64748b] group-hover/nt:text-emerald-400">
              <StickyNote className="size-3" /> Ghi chú
            </span>
          )}
        </button>
      )
    default:
      return <span className="text-[#64748b]">—</span>
  }
}

type SortField = 'ticker' | 'price' | CriteriaKey
type ViewTab = 'table' | 'news' | 'reports'

type WatchlistManagerProps = {
  allManifestStocks: {
    t: string
    n: string
    e: string
    px: number | null
    d1?: number | null
    val?: number | null
    cap?: number | null
    pe?: number | null
    peAdj?: number | null
    ktpl?: number | null
    hasKtpl?: boolean
    pb?: number | null
    roe?: number | null
    dy?: number | null
    w1?: number | null
    m1?: number | null
    m3?: number | null
    m6?: number | null
    y1?: number | null
    ytd?: number | null
  }[]
  consensusStocks?: Record<
    string,
    { targetPriceVnd: number; upside: number; sources: number; dominantLabel: string | null }
  >
  initialWatchlists?: WatchlistGroup[]
  initialItems?: WatchlistItem[]
  initialTickers?: string[]
  initialUser?: { email: string; id: string } | null
  initialIsVip?: boolean
  initialSignals?: WatchlistSignalsPayload | null
}

export function WatchlistManager({
  allManifestStocks: initialManifestStocks,
  consensusStocks: initialConsensusStocks = {},
  initialWatchlists = [],
  initialItems = [],
  initialTickers = [],
  initialUser = null,
  initialIsVip = false,
  initialSignals = null,
}: WatchlistManagerProps) {
  const { isVip: clientIsVip } = useAuth()
  const isVip = Boolean(initialIsVip) || clientIsVip

  const [allManifestStocks, setAllManifestStocks] = useState(initialManifestStocks)
  const [consensusStocks, setConsensusStocks] = useState(initialConsensusStocks)
  const universeLoadedRef = useRef(initialManifestStocks.length >= 300)

  const [user, setUser] = useState<any>(initialUser)
  const [watchlists, setWatchlists] = useState<WatchlistGroup[]>(initialWatchlists)
  const [items, setItems] = useState<WatchlistItem[]>(() => {
    if (initialItems.length > 0) return initialItems
    return initialTickers.map((t, i) => ({
      id: `init-${t}-${i}`,
      watchlist_id: initialWatchlists[0]?.id || 'default',
      ticker: t.toUpperCase(),
      note: null,
      target_price: null,
      created_at: new Date().toISOString(),
    }))
  })
  const [activeGroupId, setActiveGroupId] = useState<string>('ALL')
  const [activeView, setActiveView] = useState<ViewTab>('table')
  const [loading, setLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filterQuery, setFilterQuery] = useState('')
  const [visibleColumns, setVisibleColumns] = useState<CriteriaKey[]>(
    initialIsVip ? DEFAULT_COLUMNS : DEFAULT_FREE_COLUMNS
  )
  const [colPickerOpen, setColPickerOpen] = useState(false)
  const [swapMenuCol, setSwapMenuCol] = useState<CriteriaKey | null>(null)
  const [sortField, setSortField] = useState<SortField | null>(null)
  const [sortAsc, setSortAsc] = useState(true)
  const [, startTransition] = useTransition()
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [searchFocused, setSearchFocused] = useState(false)
  const searchContainerRef = useRef<HTMLDivElement | null>(null)
  const skipNextSelfEventRef = useRef(false)
  const itemsRef = useRef<WatchlistItem[]>(items)

  // Chọn 2-4 mã để So sánh nhanh (/so-sanh)
  const [compareSelection, setCompareSelection] = useState<string[]>([])
  const [copiedNotice, setCopiedNotice] = useState(false)

  // Hoàn tác xóa nhanh (Undo toast 5s)
  const [undoDelete, setUndoDelete] = useState<{
    item: WatchlistItem
    timerId: number
  } | null>(null)

  // Quản lý tạo/đổi tên nhóm danh mục
  const [groupModalMode, setGroupModalMode] = useState<null | { type: 'create' } | { type: 'rename'; group: WatchlistGroup }>(null)
  const [groupNameInput, setGroupNameInput] = useState('')
  const [groupSubmitting, setGroupSubmitting] = useState(false)

  // Sửa Ghi chú & Giá mục tiêu cá nhân
  const [editingMeta, setEditingMeta] = useState<StockInfo | null>(null)
  const [metaTargetInput, setMetaTargetInput] = useState('')
  const [metaNoteInput, setMetaNoteInput] = useState('')
  const [metaSaving, setMetaSaving] = useState(false)

  // Nhập danh sách mã hàng loạt
  const [bulkModalOpen, setBulkModalOpen] = useState(false)
  const [bulkInput, setBulkInput] = useState('')
  const [bulkSubmitting, setBulkSubmitting] = useState(false)
  const [bulkMessage, setBulkMessage] = useState('')

  // 5 lớp tín hiệu liên tab (Red Flag + Nowcast + KQKD + Hàng hóa + Nghiên cứu AI)
  const [signalsMap, setSignalsMap] = useState<Record<string, WatchlistStockSignals>>(
    () => initialSignals?.signals || {}
  )
  const [signalsPeriodLabel, setSignalsPeriodLabel] = useState<string | null>(
    () => initialSignals?.periodLabel || null
  )
  const [signalsLoading, setSignalsLoading] = useState(false)
  const [signalFilter, setSignalFilter] = useState<WatchlistSignalFilter>('all')
  const requestedSignalsRef = useRef<Set<string>>(
    new Set(Object.keys(initialSignals?.signals || {}).map((t) => t.toUpperCase()))
  )

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    if (initialUser) setUser(initialUser)
  }, [initialUser])

  // Nạp ngầm toàn bộ danh mục 1.560+ mã + giá mục tiêu CTCK sau khi SSR paint
  // để tìm kiếm/thêm mã mới tức thì mà không phải nhúng ~400KB JSON vào HTML ban đầu
  useEffect(() => {
    if (!user || universeLoadedRef.current) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch('/api/watchlist/universe', { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (controller.signal.aborted || !json?.success) return
          if (Array.isArray(json.stocks) && json.stocks.length > 0) {
            setAllManifestStocks(json.stocks)
            universeLoadedRef.current = true
          }
          if (json.consensus && typeof json.consensus === 'object') {
            setConsensusStocks(json.consensus)
          }
        })
        .catch(() => {})
    }, 120)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [user])

  useEffect(() => {
    if (initialWatchlists.length > 0 && watchlists.length === 0) {
      setWatchlists(initialWatchlists)
    }
  }, [initialWatchlists, watchlists.length])

  useEffect(() => {
    if (initialItems.length > 0 && itemsRef.current.length === 0) {
      setItems(initialItems)
    }
  }, [initialItems])

  // Đóng dropdown tìm kiếm khi click ngoài hoặc bấm Esc
  useEffect(() => {
    if (!searchFocused) return
    const handleMouseDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchFocused(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchFocused(false)
    }
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [searchFocused])

  // Khôi phục cấu hình cột từ localStorage
  useEffect(() => {
    try {
      const savedCols = localStorage.getItem('app_watchlist_columns')
      if (savedCols) {
        const parsed = JSON.parse(savedCols)
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validKeys = ALL_CRITERIA.map((c) => c.key)
          const clean = parsed.filter((k: any) => validKeys.includes(k))
          if (clean.length > 0) setVisibleColumns(clean)
        }
      }
    } catch {}
  }, [])

  // Map nhanh danh mục manifest theo ticker
  const stockMap = useMemo(() => {
    const map = new Map<string, (typeof allManifestStocks)[0]>()
    for (const s of allManifestStocks) {
      map.set(s.t.toUpperCase(), s)
    }
    return map
  }, [allManifestStocks])

  // Nhóm mục tiêu khi thêm mã mới
  const targetGroupIdForAdd = useMemo(() => {
    if (activeGroupId !== 'ALL') return activeGroupId
    return watchlists[0]?.id || null
  }, [activeGroupId, watchlists])

  // Tập items hiển thị theo nhóm đang chọn (khi 'ALL' sẽ gộp trùng theo ticker, ưu tiên bản ghi có target/note)
  const scopedItems = useMemo(() => {
    if (activeGroupId !== 'ALL') {
      return items.filter((it) => it.watchlist_id === activeGroupId)
    }
    const map = new Map<string, WatchlistItem>()
    for (const it of items) {
      const tk = it.ticker.toUpperCase()
      const prev = map.get(tk)
      if (!prev) {
        map.set(tk, it)
      } else {
        map.set(tk, {
          ...prev,
          target_price: prev.target_price ?? it.target_price,
          note: prev.note || it.note,
        })
      }
    }
    return Array.from(map.values())
  }, [items, activeGroupId])

  const scopedTickers = useMemo(() => scopedItems.map((it) => it.ticker.toUpperCase()), [scopedItems])

  // Tự động đồng bộ tín hiệu liên tab cho các mã mới thêm vào danh mục (chỉ gọi phần còn thiếu)
  useEffect(() => {
    if (!user || scopedTickers.length === 0) return
    const missing = scopedTickers.filter((t) => !requestedSignalsRef.current.has(t))
    if (missing.length === 0) return

    missing.forEach((t) => requestedSignalsRef.current.add(t))
    const controller = new AbortController()
    setSignalsLoading(true)

    fetch(`/api/watchlist/signals?symbols=${encodeURIComponent(missing.join(','))}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (controller.signal.aborted || !json?.success) return
        if (json.periodLabel) setSignalsPeriodLabel(json.periodLabel)
        if (json.signals && typeof json.signals === 'object') {
          setSignalsMap((prev) => ({ ...prev, ...json.signals }))
        }
      })
      .catch(() => {
        // Nếu lỗi mạng thì bỏ khỏi set để có thể thử lại lần sau
        missing.forEach((t) => requestedSignalsRef.current.delete(t))
      })
      .finally(() => {
        if (!controller.signal.aborted) setSignalsLoading(false)
      })

    return () => controller.abort()
  }, [user, scopedTickers])

  // Đếm số mã theo từng nhóm
  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const it of items) {
      counts[it.watchlist_id] = (counts[it.watchlist_id] || 0) + 1
    }
    return counts
  }, [items])

  const totalUniqueTickersCount = useMemo(
    () => new Set(items.map((it) => it.ticker.toUpperCase())).size,
    [items]
  )

  const { validBulkTickers, invalidBulkTickers } = useMemo(() => {
    if (!bulkInput.trim()) return { validBulkTickers: [] as string[], invalidBulkTickers: [] as string[] }
    const tokens = bulkInput
      .toUpperCase()
      .split(/[\s,;\n\r\t|]+/)
      .map((t) => t.replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, ''))
      .filter((t) => t.length >= 2 && t.length <= 10)
    const unique = Array.from(new Set(tokens))
    const valid: string[] = []
    const invalid: string[] = []
    for (const tk of unique) {
      if (stockMap.size === 0 ? /^[A-Z0-9]{2,6}$/.test(tk) : stockMap.has(tk)) {
        valid.push(tk)
      } else {
        invalid.push(tk)
      }
    }
    return { validBulkTickers: valid, invalidBulkTickers: invalid }
  }, [bulkInput, stockMap])

  // Đồng bộ session & danh mục ngầm phía client
  const syncClientState = async (forceFetchFromServer = false) => {
    const supabase = createClient()
    if (!supabase) {
      const guest = getGuestWatchlist()
      if (guest.length > 0) {
        setItems(
          guest.map((t, i) => ({
            id: `guest-${t}-${i}`,
            watchlist_id: 'guest',
            ticker: t,
            note: null,
            target_price: null,
            created_at: new Date().toISOString(),
          }))
        )
      }
      return
    }

    const { data: { session } } = await supabase.auth.getSession()
    const currentUser = session?.user ?? null
    if (currentUser) setUser(currentUser)

    if (currentUser) {
      const guestList = getGuestWatchlist()
      if (guestList.length > 0) {
        await syncGuestWatchlist(guestList)
        localStorage.removeItem('dulieudautu_guest_watchlist')
        const res = await getUserWatchlist()
        setWatchlists(res.watchlists)
        setItems(res.items)
      } else if (forceFetchFromServer || itemsRef.current.length === 0) {
        const res = await getUserWatchlist()
        setWatchlists(res.watchlists)
        setItems(res.items)
      }
    }
  }

  useEffect(() => {
    syncClientState(false)
    const handleUpdate = () => {
      if (skipNextSelfEventRef.current) {
        skipNextSelfEventRef.current = false
        return
      }
      syncClientState(true)
    }
    window.addEventListener('watchlist-updated', handleUpdate)
    return () => window.removeEventListener('watchlist-updated', handleUpdate)
  }, [])

  const handleToggleColumn = (key: CriteriaKey) => {
    setVisibleColumns((prev) => {
      let next: CriteriaKey[]
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev
        next = prev.filter((k) => k !== key)
      } else {
        next = [...prev, key]
      }
      try {
        localStorage.setItem('app_watchlist_columns', JSON.stringify(next))
      } catch {}
      return next
    })
  }

  const handleResetColumns = () => {
    const defaults = isVip ? DEFAULT_COLUMNS : DEFAULT_FREE_COLUMNS
    setVisibleColumns(defaults)
    try {
      localStorage.setItem('app_watchlist_columns', JSON.stringify(defaults))
    } catch {}
  }

  const isRadarPresetActive = useMemo(
    () =>
      ['kqkd', 'redFlag', 'nowcast', 'commodity', 'aiScore'].every((k) =>
        visibleColumns.includes(k as CriteriaKey)
      ),
    [visibleColumns]
  )

  const handleToggleRadarPreset = () => {
    const next = isRadarPresetActive
      ? isVip
        ? DEFAULT_COLUMNS
        : DEFAULT_FREE_COLUMNS
      : RADAR_COLUMNS
    setVisibleColumns(next)
    try {
      localStorage.setItem('app_watchlist_columns', JSON.stringify(next))
    } catch {}
  }

  const handleSelectAllColumns = () => {
    const all = ALL_CRITERIA.map((c) => c.key)
    setVisibleColumns(all)
    try {
      localStorage.setItem('app_watchlist_columns', JSON.stringify(all))
    } catch {}
  }

  const handleSwapColumn = (oldKey: CriteriaKey, newKey: CriteriaKey) => {
    if (oldKey === newKey) {
      setSwapMenuCol(null)
      return
    }
    setVisibleColumns((prev) => {
      let next: CriteriaKey[]
      if (prev.includes(newKey)) {
        next = prev.map((k) => (k === oldKey ? newKey : k === newKey ? oldKey : k))
      } else {
        next = prev.map((k) => (k === oldKey ? newKey : k))
      }
      try {
        localStorage.setItem('app_watchlist_columns', JSON.stringify(next))
      } catch {}
      return next
    })
    setSwapMenuCol(null)
  }

  // Thêm 1 mã vào danh mục hiện tại
  const handleAddTicker = (tickerToAdd: string) => {
    const clean = tickerToAdd.trim().toUpperCase()
    if (!clean) return
    if (scopedTickers.includes(clean)) return

    setQuery('')
    setSearchFocused(false)
    setActionError(null)

    const previous = items
    const optimisticItem: WatchlistItem = {
      id: `opt-${clean}-${Date.now()}`,
      watchlist_id: targetGroupIdForAdd || 'default',
      ticker: clean,
      note: null,
      target_price: null,
      created_at: new Date().toISOString(),
    }
    setItems([optimisticItem, ...previous])

    startTransition(async () => {
      if (user) {
        const res = await addTickerToWatchlist(clean, undefined, undefined, targetGroupIdForAdd)
        if (!res.success) {
          setItems(previous)
          setActionError(`Không thể thêm ${clean}: ${res.error || 'Lỗi kết nối máy chủ.'}`)
          return
        }
        if (res.watchlistId) {
          setItems((curr) =>
            curr.map((it) => (it.id === optimisticItem.id ? { ...it, watchlist_id: res.watchlistId! } : it))
          )
          if (watchlists.length === 0) {
            const refreshed = await getUserWatchlist()
            setWatchlists(refreshed.watchlists)
            setItems(refreshed.items)
          }
        }
      } else {
        addGuestTicker(clean)
      }
      skipNextSelfEventRef.current = true
      window.dispatchEvent(new Event('watchlist-updated'))
    })
  }

  // Xóa 1 mã (có Undo toast 5 giây + rollback nếu lỗi)
  const handleRemoveTicker = (tickerToRemove: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    const clean = tickerToRemove.trim().toUpperCase()
    setActionError(null)

    const groupScope = activeGroupId !== 'ALL' ? activeGroupId : null
    const removedItem = scopedItems.find((it) => it.ticker.toUpperCase() === clean)
    const previous = items
    setItems(
      groupScope
        ? previous.filter((it) => !(it.ticker.toUpperCase() === clean && it.watchlist_id === groupScope))
        : previous.filter((it) => it.ticker.toUpperCase() !== clean)
    )
    setCompareSelection((prev) => prev.filter((t) => t !== clean))

    if (removedItem) {
      if (undoDelete) window.clearTimeout(undoDelete.timerId)
      const timerId = window.setTimeout(() => setUndoDelete(null), 5500)
      setUndoDelete({ item: removedItem, timerId })
    }

    startTransition(async () => {
      if (user) {
        const res = await removeTickerFromWatchlist(clean, groupScope)
        if (!res.success) {
          setItems(previous)
          setActionError(`Không thể xóa ${clean}: ${res.error || 'Lỗi kết nối máy chủ.'}`)
          return
        }
      } else {
        removeGuestTicker(clean)
      }
      skipNextSelfEventRef.current = true
      window.dispatchEvent(new Event('watchlist-updated'))
    })
  }

  const handleUndoDelete = () => {
    if (!undoDelete) return
    window.clearTimeout(undoDelete.timerId)
    const restored = undoDelete.item
    setUndoDelete(null)
    setItems((prev) => [restored, ...prev])

    startTransition(async () => {
      if (user) {
        await addTickerToWatchlist(
          restored.ticker,
          restored.note ?? undefined,
          restored.target_price ?? undefined,
          restored.watchlist_id !== 'default' ? restored.watchlist_id : null
        )
      } else {
        addGuestTicker(restored.ticker)
      }
      skipNextSelfEventRef.current = true
      window.dispatchEvent(new Event('watchlist-updated'))
    })
  }

  // Nhập hàng loạt
  const handleBulkSubmit = async () => {
    if (validBulkTickers.length === 0) return
    setBulkSubmitting(true)
    setBulkMessage('')
    try {
      if (user) {
        const res = await addBulkTickersToWatchlist(validBulkTickers, targetGroupIdForAdd)
        if (res.success) {
          setBulkMessage(`✓ Đã thêm thành công ${res.count} mã hợp lệ vào Watchlist!`)
          const refreshed = await getUserWatchlist()
          setWatchlists(refreshed.watchlists)
          setItems(refreshed.items)
          setTimeout(() => {
            setBulkModalOpen(false)
            setBulkInput('')
            setBulkMessage('')
          }, 1100)
        } else {
          setBulkMessage(`Lỗi: ${res.error || 'Không thể lưu danh mục.'}`)
        }
      } else {
        addBulkGuestTickers(validBulkTickers)
        setBulkMessage(`✓ Đã lưu ${validBulkTickers.length} mã vào Watchlist tạm!`)
        setTimeout(() => {
          setBulkModalOpen(false)
          setBulkInput('')
          setBulkMessage('')
        }, 1100)
      }
      skipNextSelfEventRef.current = true
      window.dispatchEvent(new Event('watchlist-updated'))
    } catch {
      setBulkMessage('Đã xảy ra sự cố khi thêm mã.')
    } finally {
      setBulkSubmitting(false)
    }
  }

  // Tạo / Đổi tên danh mục con
  const handleSaveGroup = async () => {
    if (!groupModalMode || !groupNameInput.trim()) return
    setGroupSubmitting(true)
    setActionError(null)
    try {
      if (groupModalMode.type === 'create') {
        const res = await createWatchlistGroup(groupNameInput)
        if (!res.success || !res.group) {
          setActionError(res.error || 'Không thể tạo danh mục mới.')
        } else {
          setWatchlists((prev) => [...prev, res.group!])
          setActiveGroupId(res.group.id)
          setGroupModalMode(null)
          setGroupNameInput('')
        }
      } else {
        const res = await renameWatchlistGroup(groupModalMode.group.id, groupNameInput)
        if (!res.success) {
          setActionError(res.error || 'Không thể đổi tên danh mục.')
        } else {
          setWatchlists((prev) =>
            prev.map((g) =>
              g.id === groupModalMode.group.id ? { ...g, name: groupNameInput.trim().slice(0, 40) } : g
            )
          )
          setGroupModalMode(null)
          setGroupNameInput('')
        }
      }
    } finally {
      setGroupSubmitting(false)
    }
  }

  const handleDeleteGroup = async (group: WatchlistGroup) => {
    if (watchlists.length <= 1) return
    const ok = window.confirm(
      `Xóa danh mục "${group.name}" và các cổ phiếu bên trong danh mục này?`
    )
    if (!ok) return
    setActionError(null)
    const res = await deleteWatchlistGroup(group.id)
    if (!res.success) {
      setActionError(res.error || 'Không thể xóa danh mục.')
      return
    }
    setWatchlists((prev) => prev.filter((g) => g.id !== group.id))
    setItems((prev) => prev.filter((it) => it.watchlist_id !== group.id))
    if (activeGroupId === group.id) setActiveGroupId('ALL')
  }

  // Mở modal chỉnh sửa Ghi chú & Giá mục tiêu
  const handleOpenMetaEditor = (stock: StockInfo) => {
    setEditingMeta(stock)
    setMetaTargetInput(stock.targetPrice != null ? String(Math.round(stock.targetPrice)) : '')
    setMetaNoteInput(stock.note || '')
  }

  const handleSaveMeta = async () => {
    if (!editingMeta) return
    setMetaSaving(true)
    setActionError(null)
    const cleanNumStr = metaTargetInput.replace(/[^\d]/g, '')
    const parsedTarget = cleanNumStr ? Number(cleanNumStr) : null
    const cleanNote = metaNoteInput.trim() ? metaNoteInput.trim().slice(0, 500) : null
    const wlScope = activeGroupId !== 'ALL' ? activeGroupId : null

    try {
      const res = await updateWatchlistItemMeta(editingMeta.ticker, cleanNote, parsedTarget, wlScope)
      if (!res.success) {
        setActionError(res.error || 'Không thể lưu ghi chú & giá mục tiêu.')
        return
      }
      setItems((prev) =>
        prev.map((it) => {
          const sameTicker = it.ticker.toUpperCase() === editingMeta.ticker.toUpperCase()
          const sameGroup = !wlScope || it.watchlist_id === wlScope
          if (sameTicker && sameGroup) {
            return { ...it, note: cleanNote, target_price: parsedTarget }
          }
          return it
        })
      )
      setEditingMeta(null)
    } finally {
      setMetaSaving(false)
    }
  }

  // Toggle chọn so sánh (2-4 mã)
  const toggleCompareTicker = (ticker: string) => {
    setCompareSelection((prev) => {
      if (prev.includes(ticker)) return prev.filter((t) => t !== ticker)
      if (prev.length >= 4) return [...prev.slice(1), ticker]
      return [...prev, ticker]
    })
  }

  // Sao chép danh sách mã
  const handleCopyTickers = async () => {
    if (scopedTickers.length === 0) return
    try {
      await navigator.clipboard.writeText(scopedTickers.join(', '))
      setCopiedNotice(true)
      setTimeout(() => setCopiedNotice(false), 2000)
    } catch {}
  }

  // Gợi ý tìm kiếm thêm mã mới
  const searchResults = useMemo(() => {
    if (!query.trim()) return []
    const q = query.trim().toUpperCase()
    const qLower = query.trim().toLowerCase()
    return allManifestStocks
      .filter((s) => s.t.toUpperCase().includes(q) || s.n.toLowerCase().includes(qLower))
      .sort((a, b) => {
        const aT = a.t.toUpperCase()
        const bT = b.t.toUpperCase()
        if (aT === q && bT !== q) return -1
        if (bT === q && aT !== q) return 1
        if (aT.startsWith(q) && !bT.startsWith(q)) return -1
        if (bT.startsWith(q) && !aT.startsWith(q)) return 1
        return aT.localeCompare(bT)
      })
      .slice(0, 8)
  }, [query, allManifestStocks])

  // Sắp xếp
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field === 'ticker' || field === 'pe' || field === 'peAdj' || field === 'pb')
    }
  }

  // Dữ liệu chi tiết bảng Watchlist
  const watchlistDetails = useMemo(() => {
    let list: StockInfo[] = scopedItems.map((it) => {
      const t = it.ticker.toUpperCase()
      const manifest = stockMap.get(t)
      const consensus = consensusStocks[t]
      const sig = signalsMap[t] ?? null
      const price = manifest?.px != null ? manifest.px * 1000 : null
      const targetPrice = it.target_price ?? null
      const hitBuyZone = Boolean(targetPrice != null && price != null && price > 0 && price <= targetPrice)

      const kqkdSort =
        sig?.earnings?.npYoY != null
          ? sig.earnings.npYoY
          : sig?.earnings?.npTrend === 'turnaround'
          ? 9999
          : sig?.earnings?.npTrend === 'to_loss'
          ? -9999
          : null
      const redFlagSort = sig?.redFlag ? sig.redFlag.failCount * 10 + sig.redFlag.warnCount : null
      const nowcastSort = sig?.nowcast
        ? sig.nowcast.verdict === 'positive'
          ? 2
          : sig.nowcast.verdict === 'neutral'
          ? 1
          : 0
        : null
      const commoditySort =
        sig?.commodity?.topPct != null
          ? sig.commodity.overallTone === 'positive'
            ? Math.abs(sig.commodity.topPct)
            : sig.commodity.overallTone === 'negative'
            ? -Math.abs(sig.commodity.topPct)
            : 0
          : null
      const aiScoreSort = sig?.aiResearch
        ? isVip && sig.aiResearch.currentScore != null
          ? sig.aiResearch.currentScore
          : 0
        : null

      return {
        ticker: t,
        watchlistId: it.watchlist_id || null,
        name: manifest?.n || 'Cổ phiếu niêm yết',
        exchange: manifest?.e || 'UPCOM',
        price,
        d1: manifest?.d1 ?? null,
        val: manifest?.val ?? null,
        cap: manifest?.cap ?? null,
        pe: manifest?.pe ?? null,
        peAdj: isVip ? (manifest?.peAdj ?? manifest?.pe ?? null) : null,
        ktpl: isVip ? (manifest?.ktpl ?? null) : null,
        hasKtpl: Boolean(manifest?.hasKtpl),
        pb: manifest?.pb ?? null,
        w1: manifest?.w1 ?? null,
        m1: manifest?.m1 ?? null,
        m3: manifest?.m3 ?? null,
        m6: manifest?.m6 ?? null,
        y1: manifest?.y1 ?? null,
        ytd: manifest?.ytd ?? null,
        roe: manifest?.roe ?? null,
        dy: manifest?.dy ?? null,
        targetPriceVnd: consensus?.targetPriceVnd ?? null,
        consensusSources: consensus?.sources,
        rec: consensus?.dominantLabel ?? null,
        upside: consensus?.upside ?? null,
        targetPrice,
        note: it.note ?? null,
        hitBuyZone,
        signals: sig,
        kqkd: kqkdSort,
        redFlag: redFlagSort,
        nowcast: nowcastSort,
        commodity: commoditySort,
        aiScore: aiScoreSort,
      }
    })

    if (signalFilter !== 'all') {
      list = list.filter((s) => {
        const sig = s.signals
        if (!sig) return false
        switch (signalFilter) {
          case 'redFlag':
            return Boolean(sig.redFlag && (sig.redFlag.failCount > 0 || sig.redFlag.warnCount > 0))
          case 'kqkd':
            return Boolean(sig.earnings)
          case 'nowcast':
            return Boolean(sig.nowcast)
          case 'commodity':
            return Boolean(sig.commodity)
          case 'aiScore':
            return Boolean(sig.aiResearch)
          default:
            return true
        }
      })
    }

    if (filterQuery.trim()) {
      const fq = filterQuery.trim().toLowerCase()
      list = list.filter(
        (s) =>
          s.ticker.toLowerCase().includes(fq) ||
          s.name.toLowerCase().includes(fq) ||
          (s.note && s.note.toLowerCase().includes(fq))
      )
    }

    if (sortField) {
      list = [...list].sort((a, b) => {
        const valA: any = a[sortField]
        const valB: any = b[sortField]

        if (valA == null) return 1
        if (valB == null) return -1

        if (typeof valA === 'string') {
          return sortAsc ? valA.localeCompare(valB, 'vi') : valB.localeCompare(valA, 'vi')
        }
        return sortAsc ? valA - valB : valB - valA
      })
    }

    return list
  }, [scopedItems, stockMap, consensusStocks, signalsMap, signalFilter, isVip, filterQuery, sortField, sortAsc])

  // Tổng quan định giá, vùng mua & hiệu suất
  const portfolioSummary = useMemo(() => {
    if (watchlistDetails.length === 0) return null
    const validPe = watchlistDetails
      .map((s) => (isVip ? (s.peAdj ?? s.pe) : s.pe))
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 150)
    const validRoe = watchlistDetails
      .map((s) => s.roe)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    const upYtd = watchlistDetails.filter((s) => s.ytd != null && s.ytd > 0).length
    const downYtd = watchlistDetails.filter((s) => s.ytd != null && s.ytd < 0).length
    const buyZoneHits = watchlistDetails.filter((s) => s.hitBuyZone)
    const topYtd =
      [...watchlistDetails]
        .filter((s) => typeof s.ytd === 'number' && Number.isFinite(s.ytd))
        .sort((a, b) => (b.ytd ?? -999) - (a.ytd ?? -999))[0] ?? null

    return {
      count: watchlistDetails.length,
      avgPeAdj: validPe.length > 0 ? validPe.reduce((a, b) => a + b, 0) / validPe.length : null,
      avgRoe: validRoe.length > 0 ? validRoe.reduce((a, b) => a + b, 0) / validRoe.length : null,
      upYtd,
      downYtd,
      topYtd,
      buyZoneHits,
    }
  }, [watchlistDetails, isVip])

  const handleExportCsv = () => {
    if (watchlistDetails.length === 0) return
    const escapeCell = (v: unknown) => `"${(v == null ? '' : String(v)).replace(/"/g, '""')}"`
    const colDefs = visibleColumns
      .filter((k) => isVip || (k !== 'peAdj' && k !== 'ktpl'))
      .map((k) => ALL_CRITERIA.find((c) => c.key === k))
      .filter(Boolean) as CriteriaItem[]
    const headers = ['Mã CP', 'Sàn', 'Tên doanh nghiệp', 'Thị giá (VNĐ)', ...colDefs.map((c) => c.label)]
    const formatCsvCell = (s: StockInfo, key: CriteriaKey): string | number => {
      if (key === 'kqkd') {
        const e = s.signals?.earnings
        if (!e) return ''
        if (e.npTrend === 'turnaround') return `${e.periodShortLabel}: Lo->Lai`
        if (e.npTrend === 'to_loss') return `${e.periodShortLabel}: Lai->Lo`
        return e.npYoY != null ? `${e.periodShortLabel}: ${e.npYoY.toFixed(1)}%` : e.periodShortLabel
      }
      if (key === 'redFlag') {
        const rf = s.signals?.redFlag
        if (!rf) return ''
        return rf.failCount > 0
          ? `${rf.failCount} co do`
          : rf.warnCount > 0
          ? `${rf.warnCount} luu y`
          : 'An toan'
      }
      if (key === 'nowcast') {
        const nc = s.signals?.nowcast
        return nc ? `${nc.domainLabel}: ${nc.verdictLabel}` : ''
      }
      if (key === 'commodity') {
        const cm = s.signals?.commodity
        return cm ? `${cm.topName} (${cm.overallLabel})` : ''
      }
      if (key === 'aiScore') {
        const ai = s.signals?.aiResearch
        if (!ai) return ''
        return isVip && ai.currentScore != null ? `${ai.currentScore.toFixed(1)}d` : 'Co bai AI (VIP)'
      }
      const v = s[key]
      return v != null ? (v as string | number) : ''
    }

    const csvRows = watchlistDetails.map((s) => [
      s.ticker,
      s.exchange,
      s.name,
      s.price != null ? Math.round(s.price) : '',
      ...colDefs.map((c) => formatCsvCell(s, c.key)),
    ])
    const lines = [headers.map(escapeCell).join(','), ...csvRows.map((r) => r.map(escapeCell).join(','))]
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `watchlist-danh-muc-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const activeGroupObj = watchlists.find((g) => g.id === activeGroupId) || null

  return (
    <div className="space-y-4">
      {/* Banner trạng thái tài khoản */}
      {!user ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-amber-400" />
            <span>
              Bạn đang dùng <strong>Danh mục lưu tạm</strong>. Đăng nhập để sao lưu trên đám mây &amp; đồng bộ tự động.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-black transition-transform hover:scale-105 active:scale-95 cursor-pointer shadow-xs"
          >
            <LogIn className="size-3" />
            <span>Đăng nhập ngay</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-1.5 text-xs text-emerald-300">
          <div className="flex items-center gap-2">
            <Sparkles className="size-3.5 text-emerald-400" />
            <span>
              Đang đồng bộ với tài khoản: <strong>{user.email}</strong>
            </span>
          </div>
          <span className="text-[11px] text-[#9EACB9]">
            {totalUniqueTickersCount} mã · {Math.max(1, watchlists.length)} danh mục
          </span>
        </div>
      )}

      {/* Thanh Danh Mục Con (Multi-Watchlist Group Tabs) */}
      {user && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveGroupId('ALL')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap cursor-pointer border',
                activeGroupId === 'ALL'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-white/8 bg-[#14171f] text-[#9EACB9] hover:text-white hover:border-white/20'
              )}
            >
              <span>Tất cả</span>
              <span className="rounded-full bg-white/10 px-1.5 py-0.2 font-mono text-[10px]">
                {totalUniqueTickersCount}
              </span>
            </button>

            {watchlists.map((g) => {
              const isActive = activeGroupId === g.id
              const cnt = groupCounts[g.id] || 0
              return (
                <div key={g.id} className="inline-flex items-center group/grp">
                  <button
                    type="button"
                    onClick={() => setActiveGroupId(g.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border',
                      isActive
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : 'border-white/8 bg-[#14171f] text-[#9EACB9] hover:text-white hover:border-white/20'
                    )}
                  >
                    <span>{g.name}</span>
                    <span className="rounded-full bg-white/10 px-1.5 py-0.2 font-mono text-[10px]">
                      {cnt}
                    </span>
                  </button>
                </div>
              )
            })}

            <button
              type="button"
              onClick={() => {
                setGroupNameInput('')
                setGroupModalMode({ type: 'create' })
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-white/20 bg-white/[0.02] px-2.5 py-1.5 text-xs font-semibold text-[#9EACB9] hover:border-emerald-500/50 hover:text-emerald-400 transition-colors whitespace-nowrap cursor-pointer"
              title="Tạo danh mục con mới (VD: Đang nắm giữ, Chờ mua, Cổ tức cao...)"
            >
              <FolderPlus className="size-3.5" />
              <span>Tạo danh mục</span>
            </button>
          </div>

          {/* Nút Đổi tên / Xóa cho nhóm đang chọn */}
          {activeGroupObj && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setGroupNameInput(activeGroupObj.name)
                  setGroupModalMode({ type: 'rename', group: activeGroupObj })
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#14171f] px-2 py-1 text-[11px] font-medium text-[#9EACB9] hover:text-white hover:border-white/20 cursor-pointer"
                title="Đổi tên danh mục này"
              >
                <Pencil className="size-3" />
                <span>Đổi tên</span>
              </button>
              {watchlists.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteGroup(activeGroupObj)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/20 bg-rose-500/5 px-2 py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  title="Xóa danh mục này"
                >
                  <Trash2 className="size-3" />
                  <span>Xóa nhóm</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Thanh chuyển chế độ xem: Bảng giá | Tin tức & CBTT | Báo cáo CTCK */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#14171f] p-1">
          <button
            type="button"
            onClick={() => setActiveView('table')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer',
              activeView === 'table'
                ? 'bg-emerald-500 text-black shadow-sm'
                : 'text-[#9EACB9] hover:text-white'
            )}
          >
            <Table2 className="size-3.5" />
            <span>Bảng giá &amp; Định giá</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('news')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer',
              activeView === 'news'
                ? 'bg-emerald-500 text-black shadow-sm'
                : 'text-[#9EACB9] hover:text-white'
            )}
          >
            <Newspaper className="size-3.5" />
            <span>Tin tức &amp; CBTT</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer',
              activeView === 'reports'
                ? 'bg-emerald-500 text-black shadow-sm'
                : 'text-[#9EACB9] hover:text-white'
            )}
          >
            <FileText className="size-3.5" />
            <span>Báo cáo CTCK</span>
          </button>
        </div>

        {/* Nút So sánh 2-4 mã đã chọn */}
        {activeView === 'table' && compareSelection.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs">
            <span className="font-mono font-bold text-emerald-300">
              Đã chọn: {compareSelection.join(', ')}
            </span>
            {compareSelection.length >= 2 ? (
              <Link
                href={`/so-sanh?ma=${encodeURIComponent(compareSelection.join(','))}`}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-bold text-black hover:bg-emerald-400 transition-colors"
              >
                <GitCompareArrows className="size-3.5" />
                <span>So sánh ({compareSelection.length} mã)</span>
              </Link>
            ) : (
              <span className="text-[11px] text-[#9EACB9]">Chọn thêm 1–3 mã để so sánh</span>
            )}
            <button
              type="button"
              onClick={() => setCompareSelection([])}
              className="rounded p-0.5 text-[#9EACB9] hover:text-white cursor-pointer"
              title="Bỏ chọn"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Thông báo lỗi thao tác */}
      {actionError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-rose-400" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-0.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            aria-label="Đóng thông báo lỗi"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Toast Hoàn tác Xóa (Undo) */}
      {undoDelete && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-[#1a1f2c] px-4 py-2 text-xs text-white shadow-lg">
          <span>
            Đã xóa <strong className="font-mono text-amber-300">{undoDelete.item.ticker}</strong> khỏi danh mục.
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
          >
            <Undo2 className="size-3" />
            <span>Hoàn tác</span>
          </button>
        </div>
      )}

      {/* TAB 2: TIN TỨC & CBTT WATCHLIST */}
      {activeView === 'news' && <WatchlistNewsFeedTab tickers={scopedTickers} />}

      {/* TAB 3: BÁO CÁO CTCK WATCHLIST */}
      {activeView === 'reports' && <WatchlistReportsTab tickers={scopedTickers} />}

      {/* TAB 1: BẢNG GIÁ & ĐỊNH GIÁ */}
      {activeView === 'table' && (
        <>
          {/* Dải KPI Tổng Quan */}
          {portfolioSummary && allManifestStocks.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/8 bg-[#14171f] p-3.5">
                <div className="text-[11px] font-semibold text-[#9EACB9]">Quy mô Watchlist</div>
                <div className="mt-1 font-mono text-xl font-black text-white">
                  {portfolioSummary.count} <span className="text-xs font-sans font-semibold text-emerald-400">mã</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#8B949E]">
                  YTD: <span className="text-emerald-400 font-semibold">{portfolioSummary.upYtd} tăng</span> ·{' '}
                  <span className="text-rose-400 font-semibold">{portfolioSummary.downYtd} giảm</span>
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#14171f] p-3.5">
                <div className="text-[11px] font-semibold text-[#9EACB9]">
                  {isVip ? 'P/E Thực TB (trừ KTPL)' : 'P/E Bình Quân Danh Mục'}
                </div>
                <div className="mt-1 font-mono text-xl font-black text-amber-300">
                  {portfolioSummary.avgPeAdj != null ? `${fmtNum(portfolioSummary.avgPeAdj, 1)}x` : '—'}
                </div>
                <div className="mt-0.5 text-[11px] text-[#8B949E]">
                  ROE TB: <strong className="text-emerald-400 font-mono">{portfolioSummary.avgRoe != null ? `${fmtNum(portfolioSummary.avgRoe, 1)}%` : '—'}</strong>
                </div>
              </div>

              <div
                className={cn(
                  'rounded-xl border p-3.5',
                  portfolioSummary.buyZoneHits.length > 0
                    ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                    : 'border-white/8 bg-[#14171f]'
                )}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EACB9]">
                  <span>Chạm Vùng Mua Cá Nhân</span>
                  <Target className="size-3.5 text-emerald-400" />
                </div>
                <div className="mt-1 font-mono text-xl font-black text-emerald-400">
                  {portfolioSummary.buyZoneHits.length}{' '}
                  <span className="text-xs font-sans font-semibold text-[#9EACB9]">mã</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#8B949E] truncate">
                  {portfolioSummary.buyZoneHits.length > 0
                    ? portfolioSummary.buyZoneHits.map((s) => s.ticker).slice(0, 6).join(', ')
                    : 'Bấm "Đặt giá" ở bảng để bật cảnh báo'}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
                  <span>Dẫn Đầu YTD</span>
                  <TrendingUp className="size-3.5 text-emerald-400" />
                </div>
                {portfolioSummary.topYtd ? (
                  <Link
                    href={`/stock/${portfolioSummary.topYtd.ticker}`}
                    className="mt-1 flex items-baseline gap-2 group"
                  >
                    <span className="font-mono text-xl font-black text-white group-hover:text-emerald-400">
                      {portfolioSummary.topYtd.ticker}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-sm font-bold',
                        (portfolioSummary.topYtd.ytd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      )}
                    >
                      {(portfolioSummary.topYtd.ytd ?? 0) > 0 ? '+' : ''}
                      {fmtNum(portfolioSummary.topYtd.ytd ?? 0, 1)}%
                    </span>
                  </Link>
                ) : (
                  <div className="mt-1 font-mono text-xl font-black text-[#64748b]">—</div>
                )}
                <div className="mt-0.5 text-[11px] text-[#8B949E] truncate">
                  {portfolioSummary.topYtd?.name || 'Hiệu suất tốt nhất từ đầu năm'}
                </div>
              </div>
            </div>
          )}

          {/* Radar Tín Hiệu Liên Tab (Red Flag + KQKD + Nowcast + Hàng hóa + Nghiên cứu AI) */}
          {scopedTickers.length > 0 && allManifestStocks.length > 0 && (
            <WatchlistSignalsStrip
              tickers={scopedTickers}
              signalsMap={signalsMap}
              periodLabel={signalsPeriodLabel}
              loading={signalsLoading}
              activeFilter={signalFilter}
              onFilterChange={setSignalFilter}
              isRadarPresetActive={isRadarPresetActive}
              onToggleRadarPreset={handleToggleRadarPreset}
            />
          )}

          {/* Thanh công cụ */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#14171f] p-2.5">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              {/* Ô tìm kiếm thêm mã mới */}
              <div ref={searchContainerRef} className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[#64748b]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  placeholder={`+ Thêm mã${activeGroupObj ? ` vào "${activeGroupObj.name}"` : ' (vd: FPT, HPG...)'}`}
                  className="w-full rounded-lg border border-white/10 bg-[#0e1117] py-1.5 pl-8.5 pr-8 text-xs text-white placeholder-[#64748b] outline-none transition-colors focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#64748b] hover:text-white cursor-pointer"
                  >
                    ×
                  </button>
                )}

                {searchFocused && searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-white/10 bg-[#14171f] p-1 shadow-2xl z-40 space-y-0.5 max-h-60 overflow-y-auto">
                    {searchResults.map((s) => {
                      const isAlreadyAdded = scopedTickers.includes(s.t.toUpperCase())
                      return (
                        <button
                          key={s.t}
                          type="button"
                          onClick={() => handleAddTicker(s.t)}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-white/5 cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-white">{s.t}</span>
                            <span className="text-[10px] rounded bg-white/10 px-1 text-[#9EACB9]">{s.e}</span>
                            <span className="truncate max-w-[140px] text-[#9EACB9]">{s.n}</span>
                          </div>
                          {isAlreadyAdded ? (
                            <span className="text-[10px] text-[#64748b] shrink-0">Đã có</span>
                          ) : (
                            <span className="flex items-center gap-0.5 font-semibold text-emerald-400 text-[11px] shrink-0">
                              <Plus className="size-3" /> Thêm
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Nhập hàng loạt */}
              <button
                type="button"
                onClick={() => {
                  setBulkModalOpen(true)
                  setBulkMessage('')
                }}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer shrink-0"
                title="Dán danh sách mã cổ phiếu hàng loạt (copy từ Excel, Zalo, ghi chú...)"
              >
                <ListPlus className="size-3.5" />
                <span>Nhập hàng loạt</span>
              </button>

              {/* Ô lọc nhanh nội bộ */}
              {scopedTickers.length > 5 && (
                <div className="relative w-full sm:w-52">
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Lọc mã, tên, ghi chú..."
                    className="w-full rounded-lg border border-white/8 bg-white/5 py-1.5 px-2.5 text-xs text-[#F0F3F6] placeholder-[#64748b] outline-none transition-colors focus:border-emerald-500/40"
                  />
                  {filterQuery && (
                    <button
                      type="button"
                      onClick={() => setFilterQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#64748b] hover:text-white cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Công cụ Copy, Xuất CSV & Tùy chỉnh cột */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyTickers}
                disabled={scopedTickers.length === 0}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0e1117] px-2.5 py-1.5 text-xs font-semibold text-[#9EACB9] hover:text-white hover:border-white/20 transition-all disabled:opacity-40 cursor-pointer"
                title="Sao chép danh sách mã cổ phiếu"
              >
                {copiedNotice ? (
                  <>
                    <Check className="size-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Chép mã</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={watchlistDetails.length === 0}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0e1117] px-2.5 py-1.5 text-xs font-semibold text-[#9EACB9] hover:text-white hover:border-white/20 transition-all disabled:opacity-40 cursor-pointer"
                title="Xuất danh mục theo dõi ra file CSV"
              >
                <Download className="size-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Xuất CSV</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setColPickerOpen(!colPickerOpen)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-xs',
                    colPickerOpen
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                      : 'border-white/10 bg-[#0e1117] text-[#9EACB9] hover:text-white hover:border-white/20'
                  )}
                  title="Tùy chỉnh các cột so sánh cổ phiếu"
                >
                  <SlidersHorizontal className="size-3.5 text-emerald-400" />
                  <span>Cột</span>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-mono font-bold text-emerald-400">
                    {visibleColumns.length}
                  </span>
                </button>

                {colPickerOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setColPickerOpen(false)} />
                    <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl border border-white/15 bg-[#141822] p-3.5 shadow-2xl z-50 text-left animate-in fade-in duration-150">
                      <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="size-4 text-emerald-400" />
                          <div>
                            <h4 className="text-xs font-bold text-white">Tùy chọn cột hiển thị</h4>
                            <p className="text-[10px] text-[#9EACB9]">Bật/tắt các tiêu chí phân tích</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setColPickerOpen(false)}
                          className="rounded p-1 text-[#64748b] hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between py-2 border-b border-white/8 text-[11px]">
                        <button
                          type="button"
                          onClick={handleResetColumns}
                          className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                        >
                          <RotateCcw className="size-3" />
                          <span>Mặc định (8 cột)</span>
                        </button>
                        <div className="flex items-center gap-2 text-[#9EACB9]">
                          <button
                            type="button"
                            onClick={handleSelectAllColumns}
                            className="hover:text-white cursor-pointer"
                          >
                            Tất cả
                          </button>
                          <span>·</span>
                          <span className="font-mono text-emerald-400 font-bold">
                            {visibleColumns.length}/{ALL_CRITERIA.length}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 space-y-3 max-h-72 overflow-y-auto pr-1">
                        {(
                          [
                            { id: 'signals', label: 'Radar tín hiệu liên tab' },
                            { id: 'personal', label: 'Cá nhân hóa & Cảnh báo' },
                            { id: 'valuation', label: 'Quy mô & Định giá' },
                            { id: 'price', label: 'Biến động giá & Thanh khoản' },
                            { id: 'performance', label: 'Hiệu quả, Cổ tức & CTCK' },
                          ] as const
                        ).map((grp) => (
                          <div key={grp.id}>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1 px-1">
                              {grp.label}
                            </div>
                            <div className="space-y-0.5">
                              {ALL_CRITERIA.filter((c) => c.group === grp.id).map((item) => {
                                const isSelected = visibleColumns.includes(item.key)
                                return (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => handleToggleColumn(item.key)}
                                    className={cn(
                                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer text-left',
                                      isSelected
                                        ? 'bg-emerald-500/15 text-emerald-300 font-medium'
                                        : 'text-[#9EACB9] hover:bg-white/5 hover:text-white'
                                    )}
                                  >
                                    <div className="flex items-center gap-2">
                                      <div
                                        className={cn(
                                          'flex size-4 items-center justify-center rounded border transition-colors',
                                          isSelected
                                            ? 'border-emerald-500 bg-emerald-500 text-black'
                                            : 'border-white/20 bg-white/5'
                                        )}
                                      >
                                        {isSelected && <Check className="size-3 stroke-[3]" />}
                                      </div>
                                      <span>{item.label}</span>
                                    </div>
                                    <span className="text-[10px] text-[#64748b]">{item.shortLabel}</span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <span className="rounded-lg bg-white/5 px-2.5 py-1 text-xs font-mono font-semibold text-[#9EACB9] border border-white/8">
                {watchlistDetails.length}/{scopedTickers.length} mã
              </span>
            </div>
          </div>

          {/* Bảng Watchlist */}
          {loading || (scopedTickers.length > 0 && allManifestStocks.length === 0) ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
              <Loader2 className="size-8 animate-spin text-emerald-400" />
              <p className="text-xs">Đang nạp danh mục theo dõi...</p>
            </div>
          ) : watchlistDetails.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-card/40 p-12 text-center">
              <FolderHeart className="mx-auto size-12 text-[#64748b] mb-3 opacity-60" />
              <h3 className="text-base font-bold text-white">
                {filterQuery || signalFilter !== 'all'
                  ? 'Không tìm thấy mã nào khớp bộ lọc'
                  : activeGroupObj
                    ? `Danh mục "${activeGroupObj.name}" đang trống`
                    : 'Danh mục của bạn đang trống'}
              </h3>
              <p className="mt-1 text-xs text-[#9EACB9] max-w-sm mx-auto">
                {filterQuery || signalFilter !== 'all'
                  ? 'Hãy xóa bộ lọc tín hiệu hoặc ô tìm kiếm để xem lại toàn bộ danh mục.'
                  : 'Hãy nhập mã vào ô tìm kiếm phía trên để bắt đầu theo dõi.'}
              </p>
              {signalFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSignalFilter('all')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                >
                  <X className="size-3.5" />
                  <span>Xóa bộ lọc tín hiệu</span>
                </button>
              )}
              {!filterQuery && signalFilter === 'all' && (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {['FPT', 'MWG', 'HPG', 'VCB', 'SSI', 'GMD', 'LHG'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleAddTicker(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-mono text-emerald-400 hover:bg-emerald-500/15 transition-colors cursor-pointer"
                    >
                      <Plus className="size-3" /> {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#12161f] shadow-lg">
              <div className={cn('overflow-x-auto', swapMenuCol && 'min-h-[300px]')}>
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#0e1117] text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider select-none">
                      <th className="py-2.5 pl-3 pr-1.5 w-9 text-center" title="Chọn 2–4 mã để so sánh trực tiếp">
                        <GitCompareArrows className="size-3.5 mx-auto text-[#64748b]" />
                      </th>
                      <th
                        onClick={() => handleSort('ticker')}
                        className="sticky left-0 z-20 bg-[#0e1117] py-2.5 px-3 cursor-pointer hover:text-white transition-colors shadow-[2px_0_6px_rgba(0,0,0,0.25)]"
                      >
                        <div className="flex items-center gap-1">
                          <span>Mã CK</span>
                          {sortField === 'ticker' ? (
                            sortAsc ? <ArrowUp className="size-3 text-emerald-400" /> : <ArrowDown className="size-3 text-emerald-400" />
                          ) : (
                            <ArrowUpDown className="size-3 opacity-40" />
                          )}
                        </div>
                      </th>
                      <th className="py-2.5 px-2 w-16 text-center">Sàn</th>
                      <th className="py-2.5 px-3 min-w-[165px]">Tên Doanh Nghiệp</th>
                      <th
                        onClick={() => handleSort('price')}
                        className="py-2.5 px-3 text-right cursor-pointer hover:text-white transition-colors whitespace-nowrap"
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Thị Giá (đ)</span>
                          {sortField === 'price' ? (
                            sortAsc ? <ArrowUp className="size-3 text-emerald-400" /> : <ArrowDown className="size-3 text-emerald-400" />
                          ) : (
                            <ArrowUpDown className="size-3 opacity-40" />
                          )}
                        </div>
                      </th>

                      {visibleColumns.map((colKey) => {
                        const crit = ALL_CRITERIA.find((c) => c.key === colKey)
                        const isSorted = sortField === colKey
                        const isSwapOpen = swapMenuCol === colKey

                        return (
                          <th
                            key={colKey}
                            className="py-2.5 px-3 text-right group/th relative whitespace-nowrap"
                          >
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleSort(colKey)}
                                className="flex items-center gap-1 cursor-pointer hover:text-white transition-colors"
                                title={`Sắp xếp theo ${crit?.label || colKey}`}
                              >
                                <span>{crit?.shortLabel || colKey}</span>
                                {isSorted ? (
                                  sortAsc ? (
                                    <ArrowUp className="size-3 text-emerald-400" />
                                  ) : (
                                    <ArrowDown className="size-3 text-emerald-400" />
                                  )
                                ) : (
                                  <ArrowUpDown className="size-3 opacity-30 group-hover/th:opacity-80" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setSwapMenuCol(isSwapOpen ? null : colKey)
                                }}
                                className={cn(
                                  'rounded p-0.5 transition-colors cursor-pointer',
                                  isSwapOpen
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'text-[#64748b] hover:bg-white/10 hover:text-white opacity-40 group-hover/th:opacity-100'
                                )}
                                title="Đổi tiêu chí cột này"
                              >
                                <ChevronDown className="size-3" />
                              </button>
                            </div>

                            {isSwapOpen && (
                              <>
                                <div
                                  className="fixed inset-0 z-40"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSwapMenuCol(null)
                                  }}
                                />
                                <div className="absolute right-0 top-full mt-1 w-48 rounded-xl border border-white/15 bg-[#161b26] p-1.5 shadow-2xl z-50 text-left font-normal normal-case animate-in fade-in duration-100">
                                  <div className="px-2 py-1 text-[10px] font-bold text-[#8b949e] border-b border-white/8 mb-1">
                                    Đổi cột thành:
                                  </div>
                                  <div className="max-h-56 overflow-y-auto space-y-0.5">
                                    {ALL_CRITERIA.map((item) => (
                                      <button
                                        key={item.key}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleSwapColumn(colKey, item.key)
                                        }}
                                        className={cn(
                                          'w-full flex items-center justify-between rounded-md px-2 py-1.5 text-xs text-left cursor-pointer transition-colors',
                                          colKey === item.key
                                            ? 'bg-emerald-500/20 text-emerald-400 font-bold'
                                            : 'text-[#9EACB9] hover:bg-white/5 hover:text-white'
                                        )}
                                      >
                                        <span>{item.label}</span>
                                        {colKey === item.key && <Check className="size-3 text-emerald-400" />}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </>
                            )}
                          </th>
                        )
                      })}

                      <th className="py-2.5 pr-3 pl-2 text-center w-20">Thao tác</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/5">
                    {watchlistDetails.map((s) => {
                      const isCompareChecked = compareSelection.includes(s.ticker)
                      return (
                        <tr
                          key={s.ticker}
                          className={cn(
                            'group transition-colors',
                            s.hitBuyZone
                              ? 'bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08]'
                              : 'hover:bg-white/[0.04]'
                          )}
                        >
                          {/* Checkbox so sánh nhanh */}
                          <td className="py-2.5 pl-3 pr-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={isCompareChecked}
                              onChange={() => toggleCompareTicker(s.ticker)}
                              aria-label={`Chọn ${s.ticker} để so sánh`}
                              className="size-3.5 accent-emerald-500 rounded cursor-pointer"
                            />
                          </td>

                          {/* Mã CK (Sticky khi cuộn ngang trên mobile) */}
                          <td
                            className={cn(
                              'sticky left-0 z-10 py-2.5 px-3 shadow-[2px_0_6px_rgba(0,0,0,0.2)] transition-colors',
                              s.hitBuyZone
                                ? 'bg-[#121c1a] group-hover:bg-[#14221f]'
                                : 'bg-[#12161f] group-hover:bg-[#191e29]'
                            )}
                          >
                            <Link
                              href={`/stock/${s.ticker}`}
                              prefetch={false}
                              className="flex items-center gap-1.5 font-mono font-black text-sm text-white group-hover:text-emerald-400 transition-colors"
                            >
                              <Star className="size-3 fill-amber-400 text-amber-400 shrink-0" />
                              <span>{s.ticker}</span>
                            </Link>
                          </td>

                          {/* Sàn */}
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 text-[10px] font-mono font-bold',
                                s.exchange === 'HOSE'
                                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                                  : s.exchange === 'HNX'
                                    ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                              )}
                            >
                              {s.exchange}
                            </span>
                          </td>

                          {/* Tên công ty + preview ghi chú ngắn */}
                          <td className="py-2.5 px-3">
                            <Link
                              href={`/stock/${s.ticker}`}
                              prefetch={false}
                              className="block truncate max-w-[220px] text-xs text-[#9EACB9] hover:text-white transition-colors"
                              title={s.name}
                            >
                              {s.name}
                            </Link>
                            {s.note && !visibleColumns.includes('note') && (
                              <button
                                type="button"
                                onClick={() => handleOpenMetaEditor(s)}
                                className="mt-0.5 block truncate max-w-[220px] text-[10.5px] text-sky-300/80 hover:text-sky-300 text-left cursor-pointer"
                                title={s.note}
                              >
                                📝 {s.note}
                              </button>
                            )}
                          </td>

                          {/* Thị giá */}
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-white text-[13px] whitespace-nowrap">
                            {s.price != null ? fmtPrice(s.price) : '—'}
                          </td>

                          {/* Các cột chỉ số động */}
                          {visibleColumns.map((colKey) => (
                            <td key={colKey} className="py-2.5 px-3 text-right whitespace-nowrap">
                              {renderCriteriaCell(s, colKey, isVip, handleOpenMetaEditor)}
                            </td>
                          ))}

                          {/* Nút Sửa ghi chú/giá mục tiêu & Xóa */}
                          <td className="py-2.5 pr-3 pl-2 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenMetaEditor(s)}
                                title={`Đặt giá vùng mua & ghi chú cho ${s.ticker}`}
                                className={cn(
                                  'flex size-7 items-center justify-center rounded-lg transition-colors cursor-pointer',
                                  s.targetPrice != null || s.note
                                    ? 'text-sky-400 bg-sky-500/10 hover:bg-sky-500/20'
                                    : 'text-[#64748b] hover:bg-white/10 hover:text-white'
                                )}
                              >
                                <Target className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleRemoveTicker(s.ticker, e)}
                                title={`Xóa ${s.ticker} khỏi danh mục`}
                                className="flex size-7 items-center justify-center rounded-lg text-[#64748b] hover:bg-rose-500/10 hover:text-rose-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Chỉnh sửa Giá mục tiêu vùng mua & Ghi chú cá nhân */}
      {editingMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#12161f] p-5 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-3 border-b border-white/8">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                  <Target className="size-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Ghi chú &amp; Vùng mua · <span className="font-mono text-emerald-400">{editingMeta.ticker}</span>
                  </h3>
                  <p className="text-[11px] text-[#9EACB9] truncate max-w-[260px]">
                    Thị giá hiện tại: {editingMeta.price != null ? fmtPrice(editingMeta.price) : '—'}
                    {editingMeta.targetPriceVnd
                      ? ` · CTCK: ${editingMeta.targetPriceVnd.toLocaleString('vi-VN')} đ`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingMeta(null)}
                className="rounded-lg p-1.5 text-[#64748b] hover:bg-white/5 hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#cbd5e1] mb-1">
                  Giá mục tiêu vùng mua (VNĐ)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={metaTargetInput}
                  onChange={(e) => setMetaTargetInput(e.target.value.replace(/[^\d.,]/g, ''))}
                  placeholder="VD: 25000 (để trống nếu không đặt)"
                  className="w-full rounded-xl border border-white/10 bg-[#0a0d14] px-3 py-2 font-mono text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50"
                />
                {(() => {
                  const num = Number(metaTargetInput.replace(/[^\d]/g, ''))
                  if (!num || !editingMeta.price) return null
                  const diff = ((editingMeta.price - num) / num) * 100
                  return (
                    <p className={cn('mt-1 text-[11px]', diff <= 0 ? 'text-emerald-400 font-semibold' : 'text-[#9EACB9]')}>
                      {diff <= 0
                        ? `🎯 Thị giá đang thấp hơn/bằng vùng mua (${diff.toFixed(1)}%) — Sẽ bật cảnh báo xanh!`
                        : `Thị giá đang cao hơn vùng mua +${diff.toFixed(1)}%`}
                    </p>
                  )
                })()}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#cbd5e1] mb-1">
                  Ghi chú luận điểm đầu tư (tối đa 500 ký tự)
                </label>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={metaNoteInput}
                  onChange={(e) => setMetaNoteInput(e.target.value)}
                  placeholder="VD: Chờ KQKD Q4 ra, biên LNG cải thiện, tích lũy dưới vùng 25.000đ..."
                  className="w-full rounded-xl border border-white/10 bg-[#0a0d14] p-3 text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50 resize-y"
                />
                <div className="mt-0.5 text-right text-[10px] text-[#64748b]">
                  {metaNoteInput.length}/500
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/8">
                <button
                  type="button"
                  onClick={() => setEditingMeta(null)}
                  className="rounded-lg px-3 py-1.5 text-xs text-[#9EACB9] hover:bg-white/5 hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={metaSaving}
                  onClick={handleSaveMeta}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  {metaSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tạo / Đổi tên Danh mục con */}
      {groupModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#12161f] p-5 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-3 border-b border-white/8">
              <h3 className="text-sm font-bold text-white">
                {groupModalMode.type === 'create' ? 'Tạo danh mục theo dõi mới' : 'Đổi tên danh mục'}
              </h3>
              <button
                type="button"
                onClick={() => setGroupModalMode(null)}
                className="rounded-lg p-1 text-[#64748b] hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                maxLength={40}
                autoFocus
                value={groupNameInput}
                onChange={(e) => setGroupNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveGroup()
                }}
                placeholder="VD: Đang nắm giữ, Chờ mua, Cổ tức cao..."
                className="w-full rounded-xl border border-white/10 bg-[#0a0d14] px-3 py-2 text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGroupModalMode(null)}
                  className="rounded-lg px-3 py-1.5 text-xs text-[#9EACB9] hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!groupNameInput.trim() || groupSubmitting}
                  onClick={handleSaveGroup}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  {groupSubmitting ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                  <span>{groupModalMode.type === 'create' ? 'Tạo danh mục' : 'Lưu tên'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal nhập danh sách mã hàng loạt */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#12161f] p-5 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-3 border-b border-white/8">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  <ListPlus className="size-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Nhập hàng loạt{activeGroupObj ? ` vào "${activeGroupObj.name}"` : ''}
                  </h3>
                  <p className="text-[11px] text-[#9EACB9]">Thêm nhanh từ 1 đến hơn 100 mã cổ phiếu cùng lúc</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748b] hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3">
              <p className="text-xs text-[#9EACB9]">
                Dán danh sách các mã cổ phiếu cách nhau bằng dấu cách, dấu phẩy hoặc xuống dòng (copy từ Excel, Zalo, ghi chú...):
              </p>

              <textarea
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                placeholder={'Ví dụ:\nAAM ABT ADS AIC BIO BLI BMI BTD BTU BVH\nhoặc mỗi dòng một mã...'}
                rows={6}
                className="w-full rounded-xl border border-white/10 bg-[#0a0d14] p-3 font-mono text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50 resize-y"
              />

              {(validBulkTickers.length > 0 || invalidBulkTickers.length > 0) && (
                <div className="rounded-xl border border-white/8 bg-white/5 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                    <span>Đã nhận diện: {validBulkTickers.length} mã hợp lệ</span>
                    <span className="text-[10px] text-[#9EACB9] font-normal">
                      (Đã đối chiếu sàn &amp; lọc trùng)
                    </span>
                  </div>
                  {validBulkTickers.length > 0 && (
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
                      {validBulkTickers.slice(0, 36).map((t) => (
                        <span
                          key={t}
                          className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-300"
                        >
                          {t}
                        </span>
                      ))}
                      {validBulkTickers.length > 36 && (
                        <span className="text-[10px] text-[#9EACB9] self-center">
                          +{validBulkTickers.length - 36} mã nữa...
                        </span>
                      )}
                    </div>
                  )}
                  {invalidBulkTickers.length > 0 && (
                    <div className="border-t border-white/8 pt-2 text-[11px] text-amber-300/90">
                      <span className="font-semibold">
                        Bỏ qua {invalidBulkTickers.length} từ không phải mã niêm yết:{' '}
                      </span>
                      <span className="font-mono text-[10px] text-[#9EACB9]">
                        {invalidBulkTickers.slice(0, 12).join(', ')}
                        {invalidBulkTickers.length > 12 ? ` (+${invalidBulkTickers.length - 12})` : ''}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {bulkMessage && (
                <div
                  className={cn(
                    'text-xs font-semibold rounded-lg p-2.5 text-center',
                    bulkMessage.includes('thành công') || bulkMessage.includes('Đã lưu')
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                  )}
                >
                  {bulkMessage}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/8">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="rounded-lg px-3 py-1.5 text-xs text-[#9EACB9] hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={validBulkTickers.length === 0 || bulkSubmitting}
                  onClick={handleBulkSubmit}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-black transition-transform hover:scale-105 active:scale-95 disabled:opacity-50 disabled:pointer-events-none cursor-pointer shadow-sm"
                >
                  {bulkSubmitting ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Check className="size-3.5" />
                      <span>Thêm {validBulkTickers.length > 0 ? `${validBulkTickers.length} mã` : ''} vào Watchlist</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal đăng nhập */}
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  )
}
