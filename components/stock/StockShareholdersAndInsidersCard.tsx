'use client'

import React, { useState, useMemo, useEffect, useDeferredValue } from 'react'
import {
  Users,
  History,
  Building2,
  Landmark,
  User,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  Globe2,
  AlertCircle,
  RotateCcw,
  Download,
  X,
} from 'lucide-react'
import type { CompanyFullProfileData } from '@/lib/company-profile-types'
import { removeVietnameseAccents } from '@/lib/stock-utils'
import { cn } from '@/lib/utils'

interface StockShareholdersAndInsidersCardProps {
  symbol: string
  companyProfileData?: CompanyFullProfileData | null
  currentPrice?: number | null
  skipSelfFetch?: boolean
  className?: string
}

function fmtNum(n: number | null | undefined): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN')
}

function fmtEstValue(vol: number, priceVnd: number | null | undefined): string | null {
  if (!vol || vol <= 0 || !priceVnd || priceVnd <= 0) return null
  const bil = (vol * priceVnd) / 1_000_000_000
  if (bil >= 1) return `~${bil.toLocaleString('vi-VN', { maximumFractionDigits: bil >= 100 ? 0 : 1 })} tỷ`
  const mil = (vol * priceVnd) / 1_000_000
  if (mil >= 10) return `~${Math.round(mil).toLocaleString('vi-VN')} tr`
  return null
}

function sanitizeCsvCell(raw: string | number | null | undefined): string {
  const s = String(raw ?? '')
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

function formatTradeDate(dStr: string | null | undefined): string {
  if (!dStr) return '—'
  const str = dStr.trim()
  if (str.includes('/')) return str
  if (str.includes('-')) {
    const parts = str.split('T')[0].split('-')
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
  }
  return str
}

const ORG_REGEX =
  /công ty|tổng công ty|tập đoàn|\bctcp\b|\btnhh\b|\bubnd\b|ủy ban|nhà nước|bộ tài chính|bộ công thương|bộ quốc phòng|bộ giao thông|bộ xây dựng|bộ nông nghiệp|công đoàn|hiệp hội|quỹ|\bfund\b|\betf\b|ngân hàng|\bbank\b|\bltd\b|\blimited\b|\bpte\b|\bplc\b|\binc\b|\bllc\b|\bjsc\b|\bco\.?\s*,|\bcompany\b|\bcorp\b|\bcorporation\b|\bgroup\b|\bholding|\bcapital\b|\binvest|\basset\b|\bmanagement\b|\bpartners\b|\bventure|\bsecurities\b|chứng khoán|bảo hiểm|\binsurance\b|\btrust\b|\bpension\b|\bgovernment\b|\bministry\b|\bscic\b|\bgic\b|\bvanguard\b|\bnorges\b|\bishares\b|\bpyn\b|\btemasek\b|\bifc\b|dragon capital|vinacapital|\benterprise\b|\bassociation\b|\bfinance\b|\bfinancial\b|\bvietnam\b.*\b(fund|etf|ltd|holdings?|partners|opportunity|equity|securities)\b/i

// Phân biệt cá nhân hay tổ chức dựa trên tên (bao quát cơ quan Nhà nước, CTCP/TNHH, quỹ nội & ngoại)
function isOrganization(name: string): boolean {
  if (!name) return false
  return ORG_REGEX.test(name)
}

// Lấy chữ cái đại diện tên
function getInitials(name: string): string {
  if (!name) return 'CD'
  const words = name.trim().split(/\s+/)
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

export function StockShareholdersAndInsidersCard({
  symbol,
  companyProfileData: initialData,
  currentPrice,
  skipSelfFetch = false,
  className,
}: StockShareholdersAndInsidersCardProps) {
  const [profileData, setProfileData] = useState<CompanyFullProfileData | null>(initialData || null)
  const [loading, setLoading] = useState<boolean>(!initialData && !skipSelfFetch)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState<number>(0)
  
  // Tab chính: Mặc định ưu tiên Giao dịch nội bộ ('trades') trước Cổ đông lớn ('shareholders')
  const [activeTab, setActiveTab] = useState<'shareholders' | 'trades'>('trades')
  
  // Bộ lọc cổ đông: Tất cả | Cá nhân | Tổ chức
  const [shFilter, setShFilter] = useState<'all' | 'individual' | 'org'>('all')
  
  // Bộ lọc giao dịch nội bộ: Tất cả | Mua | Bán | Đăng ký
  const [tradeFilter, setTradeFilter] = useState<'all' | 'buy' | 'sell' | 'plan'>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const deferredSearch = useDeferredValue(searchQuery)

  // Tự động nạp dữ liệu từ API nếu chưa có qua props (tránh double-fetch khi parent đã quản lý fetch)
  useEffect(() => {
    setShFilter('all')
    setTradeFilter('all')
    setSearchQuery('')
    if (initialData) {
      setProfileData(initialData)
      setLoading(false)
      setFetchError(null)
      return
    }
    if (skipSelfFetch && retryTick === 0) {
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setProfileData(null)
    setLoading(true)
    setFetchError(null)
    fetch(`/api/stock/${encodeURIComponent(symbol)}/profile`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((res) => {
        if (!controller.signal.aborted && res?.data) {
          setProfileData(res.data)
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return
        console.error('[StockShareholdersAndInsidersCard] Lỗi tải dữ liệu:', err)
        setFetchError('Không thể tải dữ liệu cổ đông & giao dịch nội bộ.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [symbol, initialData, skipSelfFetch, retryTick])

  // 1. Phân loại danh sách cổ đông
  const rawShareholders = profileData?.ownership?.shareholders || []
  
  const normQuery = useMemo(
    () => removeVietnameseAccents(deferredSearch.trim().toLowerCase()),
    [deferredSearch]
  )

  const filteredShareholders = useMemo(() => {
    return rawShareholders.filter((sh) => {
      const isOrg = isOrganization(sh.name)
      if (shFilter === 'individual' && isOrg) return false
      if (shFilter === 'org' && !isOrg) return false
      if (normQuery) {
        const hay = removeVietnameseAccents(`${sh.name} ${sh.updated || ''}`.toLowerCase())
        if (!hay.includes(normQuery)) return false
      }
      return true
    })
  }, [rawShareholders, shFilter, normQuery])

  // Tính toán tỷ trọng các nhóm cổ đông quan trọng (tách riêng Nhà nước, không đổ state vào Cá nhân/Lãnh đạo)
  const ownershipGroups = useMemo(() => {
    const foreign = profileData?.ownership?.foreign ?? 0
    const state = profileData?.ownership?.state ?? 0
    const reportedOther = profileData?.ownership?.other

    let leadershipRate = 0
    let orgRate = 0

    for (const sh of rawShareholders) {
      if (isOrganization(sh.name)) {
        orgRate += sh.rate || 0
      } else {
        leadershipRate += sh.rate || 0
      }
    }

    const roundedLead = Math.min(100, Math.round(leadershipRate * 100) / 100)
    const roundedOrg = Math.min(100, Math.round(orgRate * 100) / 100)
    const roundedState = Math.min(100, Math.round(state * 100) / 100)
    const roundedForeign = Math.min(100, Math.round(foreign * 100) / 100)
    const totalMajor = Math.min(100, roundedLead + roundedOrg)
    // Khi có danh sách cổ đông lớn: ước tính phần còn lại ngoài danh sách chốt; tránh lấy (100 - foreign - state) gây phồng free-float
    const otherRate =
      rawShareholders.length > 0 && totalMajor > 0
        ? Math.max(0, Math.round((100 - totalMajor) * 100) / 100)
        : reportedOther != null && reportedOther >= 0 && reportedOther <= 100
          ? Math.round(reportedOther * 100) / 100
          : Math.max(0, Math.round((100 - roundedForeign - roundedState) * 100) / 100)

    return {
      leadershipRate: roundedLead,
      orgRate: roundedOrg,
      stateRate: roundedState,
      foreignRate: roundedForeign,
      otherRate,
    }
  }, [profileData, rawShareholders])

  // 2. Xử lý danh sách giao dịch nội bộ (lọc sạch dòng rác 0/0 phòng trường hợp data chưa qua sanitize)
  const rawTrades = useMemo(
    () =>
      (profileData?.insiderTrades || []).filter(
        (t) => (t.volumeTraded || 0) > 0 || (t.volumeRegistered || 0) > 0
      ),
    [profileData?.insiderTrades]
  )

  const tradeStats = useMemo(() => {
    let buyVol = 0
    let sellVol = 0
    let buyCount = 0
    let sellCount = 0
    let planCount = 0

    for (const t of rawTrades) {
      if (t.volumeTraded === 0 && t.volumeRegistered > 0) {
        planCount++
      } else if (t.action === 'BUY' && t.volumeTraded > 0) {
        buyVol += t.volumeTraded
        buyCount++
      } else if (t.action === 'SELL' && t.volumeTraded > 0) {
        sellVol += t.volumeTraded
        sellCount++
      }
    }

    return {
      buyVol,
      sellVol,
      buyCount,
      sellCount,
      planCount,
      netVol: buyVol - sellVol,
      totalCount: rawTrades.length,
    }
  }, [rawTrades])

  const filteredTrades = useMemo(() => {
    return rawTrades.filter((t) => {
      const isPlan = t.volumeTraded === 0 && t.volumeRegistered > 0
      if (tradeFilter === 'buy' && !(t.action === 'BUY' && t.volumeTraded > 0)) return false
      if (tradeFilter === 'sell' && !(t.action === 'SELL' && t.volumeTraded > 0)) return false
      if (tradeFilter === 'plan' && !isPlan) return false
      if (normQuery) {
        const hay = removeVietnameseAccents(
          `${t.traderName || ''} ${t.traderPosition || ''} ${t.leaderName || ''} ${t.leaderPosition || ''} ${t.tradeDate || ''}`.toLowerCase()
        )
        if (!hay.includes(normQuery)) return false
      }
      return true
    })
  }, [rawTrades, tradeFilter, normQuery])

  const handleExportCsv = () => {
    let headers: string[]
    let rows: string[][]
    let fileName: string

    if (activeTab === 'shareholders') {
      if (!filteredShareholders.length) return
      headers = ['Tên cổ đông', 'Phân loại', 'Số CP', 'Tỷ lệ (%)', 'Cập nhật'].map(sanitizeCsvCell)
      rows = filteredShareholders.map((sh) => [
        sanitizeCsvCell(sh.name),
        sanitizeCsvCell(isOrganization(sh.name) ? 'Tổ chức' : 'Cá nhân'),
        sanitizeCsvCell(sh.shares),
        sanitizeCsvCell(sh.rate > 0 ? sh.rate.toFixed(2) : ''),
        sanitizeCsvCell(sh.updated || ''),
      ])
      fileName = `${symbol}_co_dong_lon.csv`
    } else {
      if (!filteredTrades.length) return
      headers = [
        'Ngày',
        'Người giao dịch',
        'Chức vụ',
        'Loại',
        'KL thực hiện (CP)',
        'KL đăng ký (CP)',
        'Giá trị ước tính (tỷ đ)',
        'Tỷ lệ sau GD (%)',
      ].map(sanitizeCsvCell)
      rows = filteredTrades.map((t) => {
        const isPlan = t.volumeTraded === 0 && t.volumeRegistered > 0
        const vol = isPlan ? t.volumeRegistered : t.volumeTraded
        const estBil =
          currentPrice && currentPrice > 0 && vol > 0
            ? ((vol * currentPrice) / 1_000_000_000).toFixed(2)
            : ''
        const actionLabel = isPlan
          ? t.action === 'BUY'
            ? 'Đăng ký mua'
            : 'Đăng ký bán'
          : t.action === 'BUY'
            ? 'Mua'
            : 'Bán'
        return [
          sanitizeCsvCell(formatTradeDate(t.tradeDate)),
          sanitizeCsvCell(t.traderName),
          sanitizeCsvCell(t.traderPosition || t.leaderPosition || ''),
          sanitizeCsvCell(actionLabel),
          sanitizeCsvCell(t.volumeTraded),
          sanitizeCsvCell(t.volumeRegistered),
          sanitizeCsvCell(estBil),
          sanitizeCsvCell(t.ownershipRate != null ? t.ownershipRate.toFixed(2) : ''),
        ]
      })
      fileName = `${symbol}_giao_dich_noi_bo.csv`
    }

    const csvBody = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden h-auto lg:h-[640px]',
        className
      )}
    >
      {/* ── HEADER: SWITCHER CỔ ĐÔNG LỚN vs GIAO DỊCH NỘI BỘ & BỘ LỌC ── */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 sm:p-3.5 border-b border-border/60 bg-muted/20 shrink-0">
        {/* Nút chuyển đổi Tab chính (Ưu tiên Giao Dịch Nội Bộ lên trước) */}
        <div className="flex items-center rounded-xl bg-muted/70 p-1 border border-border/60 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('trades')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer text-xs font-bold',
              activeTab === 'trades'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <History className="size-3.5 text-amber-500" />
            <span>Giao Dịch Nội Bộ</span>
            {rawTrades.length > 0 && (
              <span className="rounded-full bg-amber-500/15 text-amber-500 px-1.5 py-0.2 text-[10px] font-mono">
                {rawTrades.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shareholders')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer text-xs font-bold',
              activeTab === 'shareholders'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Users className="size-3.5 text-primary" />
            <span>Cổ Đông Lớn</span>
            {rawShareholders.length > 0 && (
              <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.2 text-[10px] font-mono">
                {rawShareholders.length}
              </span>
            )}
          </button>
        </div>

        {/* Nút lọc phụ theo từng tab */}
        {activeTab === 'shareholders' ? (
          <div className="flex items-center rounded-lg bg-muted/60 p-0.5 border border-border/50 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setShFilter('all')}
              className={cn(
                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                shFilter === 'all'
                  ? 'bg-background text-foreground shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => setShFilter('individual')}
              className={cn(
                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                shFilter === 'individual'
                  ? 'bg-background text-foreground shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Cá nhân
            </button>
            <button
              type="button"
              onClick={() => setShFilter('org')}
              className={cn(
                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                shFilter === 'org'
                  ? 'bg-background text-foreground shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Tổ chức
            </button>
          </div>
        ) : (
          <div className="flex items-center rounded-lg bg-muted/60 p-0.5 border border-border/50 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setTradeFilter('all')}
              className={cn(
                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                tradeFilter === 'all'
                  ? 'bg-background text-foreground shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => setTradeFilter('buy')}
              className={cn(
                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                tradeFilter === 'buy'
                  ? 'bg-emerald-500/20 text-emerald-400 font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Mua ({tradeStats.buyCount})
            </button>
            <button
              type="button"
              onClick={() => setTradeFilter('sell')}
              className={cn(
                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                tradeFilter === 'sell'
                  ? 'bg-rose-500/20 text-rose-400 font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Bán ({tradeStats.sellCount})
            </button>
            {tradeStats.planCount > 0 && (
              <button
                type="button"
                onClick={() => setTradeFilter('plan')}
                className={cn(
                  'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                  tradeFilter === 'plan'
                    ? 'bg-amber-500/20 text-amber-400 font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Đăng ký ({tradeStats.planCount})
              </button>
            )}
          </div>
        )}

        {/* Thanh tìm kiếm nhanh + Xuất CSV */}
        <div className="flex items-center gap-1.5 w-full pt-0.5">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'trades'
                  ? 'Tìm tên lãnh đạo, chức vụ, năm...'
                  : 'Tìm tên cổ đông lớn...'
              }
              className="h-7 w-full rounded-lg border border-border/70 bg-background/80 pl-7 pr-6 text-[11px] text-foreground placeholder:text-muted-foreground/70 outline-none focus:border-primary/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Xóa từ khóa"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={activeTab === 'trades' ? filteredTrades.length === 0 : filteredShareholders.length === 0}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-border/70 bg-background/80 hover:bg-muted text-[11px] font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            title={activeTab === 'trades' ? 'Xuất danh sách giao dịch nội bộ ra CSV' : 'Xuất danh sách cổ đông lớn ra CSV'}
          >
            <Download className="size-3" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* ── NỘI DUNG CHÍNH (THEO TAB) ── */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-3">
          <div className="size-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-xs text-muted-foreground">Đang tải danh sách cổ đông & giao dịch {symbol}...</p>
        </div>
      ) : fetchError ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5">
          <AlertCircle className="size-8 text-rose-400" />
          <p className="text-xs font-semibold text-foreground">{fetchError}</p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Thử lại
          </button>
        </div>
      ) : activeTab === 'shareholders' ? (
        /* ══════════════════════════════════════════════════════════ */
        /* TAB 1: CỔ ĐÔNG LỚN & NHÓM CỔ ĐÔNG QUAN TRỌNG (CHUẨN ẢNH MẪU) */
        /* ══════════════════════════════════════════════════════════ */
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          
          {/* Cột trái mini: NHÓM CỔ ĐÔNG QUAN TRỌNG */}
          <div className="w-full md:w-[170px] lg:w-[185px] shrink-0 border-b md:border-b-0 md:border-r border-border/60 bg-muted/10 p-3 sm:p-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground pb-1 border-b border-border/40">
                Nhóm Cổ Đông Quan Trọng
              </div>

              <div className="space-y-2.5">
                {/* Nhà nước (tách riêng khi doanh nghiệp có vốn Nhà nước) */}
                {ownershipGroups.stateRate > 0 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                      <Landmark className="size-3 text-rose-400" />
                      <span>Nhà nước</span>
                    </span>
                    <span className="font-mono font-bold text-foreground">
                      {ownershipGroups.stateRate.toFixed(2)}%
                    </span>
                  </div>
                )}

                {/* Cá nhân / Ban lãnh đạo */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                    <User className="size-3 text-amber-400" />
                    <span>Cá nhân / LĐ</span>
                  </span>
                  <span className="font-mono font-bold text-foreground">
                    {ownershipGroups.leadershipRate > 0 ? `${ownershipGroups.leadershipRate.toFixed(2)}%` : '—'}
                  </span>
                </div>

                {/* Tổ chức */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                    <Building2 className="size-3 text-sky-400" />
                    <span>Tổ chức</span>
                  </span>
                  <span className="font-mono font-bold text-foreground">
                    {ownershipGroups.orgRate > 0 ? `${ownershipGroups.orgRate.toFixed(2)}%` : '—'}
                  </span>
                </div>

                {/* Nước ngoài */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                    <Globe2 className="size-3 text-emerald-400" />
                    <span>Nước ngoài</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-500 dark:text-emerald-400">
                    {ownershipGroups.foreignRate > 0 ? `${ownershipGroups.foreignRate.toFixed(2)}%` : '—'}
                  </span>
                </div>

                {/* Cổ đông khác (ngoài danh sách lớn) */}
                <div className="flex items-center justify-between text-xs pt-1 border-t border-border/40">
                  <span className="text-muted-foreground/80 font-medium text-[11px]">
                    Cổ đông khác
                  </span>
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {ownershipGroups.otherRate > 0 ? `${ownershipGroups.otherRate.toFixed(2)}%` : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Chú thích thông minh */}
            <div className="pt-3 border-t border-border/40 text-[10.5px] text-muted-foreground leading-relaxed hidden md:block">
              <span className="font-semibold text-foreground/90">Lưu ý:</span> Tỷ lệ được tổng hợp từ dữ liệu công bố thông tin và danh sách chốt cổ đông gần nhất của {symbol}.
            </div>
          </div>

          {/* Cột phải: BẢNG CỔ ĐÔNG LỚN */}
          <div className="flex-1 overflow-y-auto overflow-x-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 hover:scrollbar-thumb-muted-foreground/40 min-h-0">
            {filteredShareholders.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <Users className="size-8 mb-2 opacity-40" />
                <p className="text-xs">Chưa ghi nhận cổ đông lớn phù hợp với bộ lọc.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <colgroup>
                  <col className="w-auto" />
                  <col className="w-[105px]" />
                  <col className="w-[85px]" />
                  <col className="w-[90px]" />
                </colgroup>
                <thead className="sticky top-0 z-20 bg-card border-b border-border/80">
                  <tr className="bg-muted/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground h-9">
                    <th className="py-2.5 px-3 sm:px-3.5 whitespace-nowrap">
                      TÊN
                    </th>
                    <th className="py-2.5 px-2 whitespace-nowrap text-right">
                      SỐ CP
                    </th>
                    <th className="py-2.5 px-2 whitespace-nowrap text-right">
                      TỶ LỆ (%)
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">
                      CẬP NHẬT
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredShareholders.map((sh, idx) => {
                    const isOrg = isOrganization(sh.name)
                    return (
                      <tr
                        key={idx}
                        className="hover:bg-muted/40 transition-colors group cursor-default h-11"
                      >
                        {/* Avatar & Tên Cổ đông */}
                        <td className="py-2 px-3 sm:px-3.5 align-middle">
                          <div className="flex items-center gap-2.5">
                            {/* Avatar icon */}
                            <div
                              className={cn(
                                'flex size-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold border',
                                isOrg
                                  ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                              )}
                            >
                              {isOrg ? (
                                <Landmark className="size-3.5" />
                              ) : (
                                <span>{getInitials(sh.name)}</span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 leading-tight">
                              <p className="font-bold text-foreground text-xs group-hover:text-primary transition-colors truncate" title={sh.name}>
                                {sh.name}
                              </p>
                              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                                {isOrg ? 'Tổ chức / Quỹ đầu tư' : 'Cổ đông cá nhân / Lãnh đạo'}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Số CP */}
                        <td className="py-2 px-2 font-mono text-xs font-semibold text-foreground/90 whitespace-nowrap text-right align-middle">
                          {sh.shares}
                        </td>

                        {/* Tỷ lệ % */}
                        <td className="py-2 px-2 font-mono text-xs font-bold text-emerald-500 dark:text-emerald-400 whitespace-nowrap text-right align-middle">
                          {sh.rate > 0 ? `${sh.rate.toFixed(2)}%` : '—'}
                        </td>

                        {/* Ngày cập nhật */}
                        <td className="py-2 px-3 font-mono text-[10.5px] text-muted-foreground whitespace-nowrap text-right align-middle">
                          {sh.updated || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        /* ══════════════════════════════════════════════════════════ */
        /* TAB 2: GIAO DỊCH NGƯỜI NỘI BỘ (INSIDER TRADES)            */
        /* ══════════════════════════════════════════════════════════ */
        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          {/* Thanh tóm tắt Mua / Bán */}
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-border/50 bg-muted/15 text-xs shrink-0">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1 text-emerald-500 font-semibold text-[11px]">
                <ArrowUpRight className="size-3.5" />
                <span>Mua: <b>+{fmtNum(tradeStats.buyVol)}</b> CP</span>
              </span>
              <span className="flex items-center gap-1 text-rose-500 font-semibold text-[11px]">
                <ArrowDownRight className="size-3.5" />
                <span>Bán: <b>-{fmtNum(tradeStats.sellVol)}</b> CP</span>
              </span>
            </div>

            <div className="font-mono text-[11px] font-bold">
              {tradeStats.netVol >= 0 ? (
                <span className="text-emerald-400">Mua ròng: +{fmtNum(tradeStats.netVol)} CP</span>
              ) : (
                <span className="text-rose-400">Bán ròng: {fmtNum(tradeStats.netVol)} CP</span>
              )}
            </div>
          </div>

          {/* Bảng giao dịch (Mobile dùng danh sách card thoáng 2 dòng, Desktop dùng bảng 5 cột) */}
          <div className="flex-1 overflow-y-auto overflow-x-auto max-h-[480px] lg:max-h-none scrollbar-thin scrollbar-thumb-muted-foreground/20 hover:scrollbar-thumb-muted-foreground/40 min-h-0">
            {filteredTrades.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <History className="size-8 mb-2 opacity-40" />
                <p className="text-xs">Chưa có giao dịch nội bộ phù hợp với bộ lọc này.</p>
              </div>
            ) : (
              <>
                {/* MOBILE CARD LIST (< 640px): Đọc trọn vẹn tên người giao dịch, không bị bóp cột */}
                <div className="sm:hidden divide-y divide-border/40">
                  {filteredTrades.map((t, idx) => {
                    const isBuy = t.action === 'BUY'
                    const isPlan = t.volumeTraded === 0 && t.volumeRegistered > 0
                    const displayVol = isPlan ? t.volumeRegistered : t.volumeTraded
                    const estVal = fmtEstValue(displayVol, currentPrice)
                    const posText =
                      t.traderPosition || (t.leaderPosition ? `${t.leaderPosition} (${t.leaderName})` : t.leaderName)
                    const partialPct =
                      !isPlan && t.volumeRegistered > 0 && t.volumeTraded > 0 && t.volumeTraded !== t.volumeRegistered
                        ? Math.round((t.volumeTraded / t.volumeRegistered) * 100)
                        : null

                    return (
                      <div key={idx} className="p-3 space-y-1.5 hover:bg-muted/30 transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-foreground text-xs leading-snug break-words">
                              {t.traderName}
                            </p>
                            {posText && (
                              <p className="text-[10.5px] text-muted-foreground leading-snug mt-0.5 line-clamp-1">
                                {posText}
                              </p>
                            )}
                          </div>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase shrink-0',
                              isPlan
                                ? isBuy
                                  ? 'border-amber-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                                  : 'border-amber-500/40 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                                : isBuy
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            )}
                          >
                            {isPlan ? (isBuy ? 'ĐK MUA' : 'ĐK BÁN') : isBuy ? 'MUA' : 'BÁN'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-muted-foreground">{formatTradeDate(t.tradeDate)}</span>
                          <div className="flex items-center gap-2">
                            <span className={cn('font-bold', isBuy ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>
                              {fmtNum(displayVol)} CP
                            </span>
                            {estVal && <span className="text-[10px] text-muted-foreground">({estVal})</span>}
                            {partialPct != null && (
                              <span className="text-[10px] text-amber-500">ĐK {partialPct}%</span>
                            )}
                            {t.ownershipRate != null && t.ownershipRate > 0 && (
                              <span className="text-[10px] text-muted-foreground">
                                · {t.ownershipRate < 0.01 ? t.ownershipRate.toFixed(3) : t.ownershipRate.toFixed(2)}%
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* DESKTOP TABLE (>= 640px) */}
                <table className="hidden sm:table w-full table-fixed text-left border-collapse text-xs">
                  <colgroup>
                    <col style={{ width: '78px' }} />
                    <col style={{ width: 'auto' }} />
                    <col style={{ width: '58px' }} />
                    <col style={{ width: '92px' }} />
                    <col style={{ width: '74px' }} />
                  </colgroup>
                  <thead className="sticky top-0 z-20 bg-card border-b border-border/80">
                    <tr className="bg-muted/50 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground h-9">
                      <th className="py-2.5 px-2.5 whitespace-nowrap">NGÀY</th>
                      <th className="py-2.5 px-2 whitespace-nowrap">NGƯỜI GIAO DỊCH</th>
                      <th className="py-2.5 px-1.5 whitespace-nowrap text-center">LOẠI</th>
                      <th className="py-2.5 px-2 whitespace-nowrap text-right">KHỐI LƯỢNG</th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap text-right">SAU GD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filteredTrades.map((t, idx) => {
                      const isBuy = t.action === 'BUY'
                      const isPlan = t.volumeTraded === 0 && t.volumeRegistered > 0
                      const displayVol = isPlan ? t.volumeRegistered : t.volumeTraded
                      const estVal = fmtEstValue(displayVol, currentPrice)

                      return (
                        <tr
                          key={idx}
                          className="hover:bg-muted/40 transition-colors group cursor-default"
                        >
                          {/* Ngày */}
                          <td className="py-2 px-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap align-middle">
                            {formatTradeDate(t.tradeDate)}
                          </td>

                          {/* Người giao dịch & chức vụ */}
                          <td className="py-2 px-2 align-middle min-w-0">
                            <div className="leading-snug min-w-0">
                              <p className="font-semibold text-foreground text-xs truncate" title={t.traderName}>
                                {t.traderName}
                              </p>
                              {(t.traderPosition || t.leaderPosition || t.leaderName) && (
                                <p className="text-[10px] text-muted-foreground truncate mt-0.5" title={t.traderPosition || t.leaderPosition || t.leaderName}>
                                  {t.traderPosition || (t.leaderPosition ? `${t.leaderPosition} (${t.leaderName})` : t.leaderName)}
                                </p>
                              )}
                            </div>
                          </td>

                          {/* Loại giao dịch */}
                          <td className="py-2 px-1.5 text-center align-middle whitespace-nowrap">
                            {isPlan ? (
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase',
                                  isBuy
                                    ? 'border-amber-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                                    : 'border-amber-500/40 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                                )}
                              >
                                {isBuy ? 'ĐK MUA' : 'ĐK BÁN'}
                              </span>
                            ) : isBuy ? (
                              <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                                MUA
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-rose-600 dark:text-rose-400">
                                BÁN
                              </span>
                            )}
                          </td>

                          {/* Khối lượng + giá trị ước tính / tiến độ thực hiện */}
                          <td className="py-2 px-2 font-mono text-xs font-bold whitespace-nowrap text-right align-middle">
                            <div className={isBuy ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                              {fmtNum(displayVol)}
                            </div>
                            <div className="text-[9.5px] font-normal text-muted-foreground">
                              {!isPlan &&
                              t.volumeRegistered > 0 &&
                              t.volumeTraded > 0 &&
                              t.volumeTraded !== t.volumeRegistered ? (
                                <span
                                  title={`Đăng ký: ${fmtNum(t.volumeRegistered)} CP · Thực hiện: ${Math.round((t.volumeTraded / t.volumeRegistered) * 100)}%${estVal ? ` · Ước tính ${estVal}` : ''}`}
                                >
                                  ĐK {Math.round((t.volumeTraded / t.volumeRegistered) * 100)}%
                                  {estVal ? ` · ${estVal}` : ''}
                                </span>
                              ) : (
                                estVal || null
                              )}
                            </div>
                          </td>

                          {/* Tỷ lệ sau GD (ownershipRate đã ở đơn vị %, không nhân 100) */}
                          <td className="py-2 px-2.5 font-mono text-[11.5px] text-muted-foreground whitespace-nowrap text-right align-middle">
                            {t.ownershipRate != null && t.ownershipRate > 0 ? (
                              <span title={t.volumeAfter ? `${fmtNum(t.volumeAfter)} CP` : undefined}>
                                {t.ownershipRate < 0.01 ? t.ownershipRate.toFixed(3) : t.ownershipRate.toFixed(2)}%
                              </span>
                            ) : t.volumeAfter != null && t.volumeAfter > 0 ? (
                              <span title={`${fmtNum(t.volumeAfter)} CP`}>{fmtNum(t.volumeAfter)}</span>
                            ) : t.volumeAfter === 0 || t.ownershipRate === 0 ? (
                              <span className="text-muted-foreground/80">0%</span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── FOOTER THÔNG TIN ── */}
      <div className="flex items-center justify-between px-3.5 py-2 border-t border-border/60 bg-muted/20 text-[11px] text-muted-foreground shrink-0">
        <span>
          {activeTab === 'shareholders'
            ? `Hiển thị ${filteredShareholders.length} / ${rawShareholders.length} cổ đông`
            : `Hiển thị ${filteredTrades.length} / ${rawTrades.length} giao dịch`}
        </span>
        <span className="font-mono text-[10.5px]">100% dữ liệu quản trị doanh nghiệp</span>
      </div>
    </div>
  )
}
