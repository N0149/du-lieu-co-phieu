'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { sanitizeHtml } from '@/lib/sanitize-html'
import {
  Sparkles,
  Search,
  TrendingUp,
  Award,
  Calendar,
  ExternalLink,
  X,
  Check,
  BookOpen,
  LayoutGrid,
  Table as TableIcon,
  ShieldAlert,
  RefreshCw,
  Zap,
  Crown,
  LineChart,
  Scale,
  Sliders,
  Layers,
  Download,
  RotateCcw,
  Star,
  Target,
} from 'lucide-react'
import type { NghienCuuAiReport, NghienCuuAiDetail, NghienCuuAiKpis } from '@/lib/nghien-cuu-ai-service'
import { computeThreeEngineScore } from '@/lib/nghien-cuu-ai-scoring'
import { ScoreSparkline } from './ScoreSparkline'
import { ScoreUpdateTimeline } from './ScoreUpdateTimeline'
import { useAuth } from '@/lib/use-auth'
import { createClient } from '@/lib/supabase/client'
import { getGuestWatchlist } from '@/lib/guest-watchlist'
import { WatchlistStarButton } from '@/components/watchlist/WatchlistStarButton'
import { AuthGate } from '@/components/auth/AuthGate'
import { VipUpgradeModal } from '@/components/auth/VipUpgradeModal'
import { ProtectedReportContent } from '@/components/security/ProtectedReportContent'
import { cn } from '@/lib/utils'

// Lazy-load bảng so sánh đa mã (1.078 dòng) — chỉ tải JS khi hội viên VIP mở chế độ So sánh
const DailyScoreComparePanel = dynamic(
  () => import('./DailyScoreComparePanel').then((m) => m.DailyScoreComparePanel),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-2xl border border-white/10 bg-[#1a1f2c] p-12 text-center text-xs text-[#9EACB9]">
        Đang tải Biểu đồ so sánh điểm đa mã...
      </div>
    ),
  }
)

interface Props {
  initialReports: NghienCuuAiReport[]
  kpis: NghienCuuAiKpis
  initialTradingDate?: string | null
  initialFetchedAt?: string | null
}

type FilterTier =
  | 'all'
  | 'buy_zone'
  | 'super'
  | 'favorable'
  | 'watchlist'
  | 'my_watchlist'
  | 'v1'
  | 'v2_v3'
  | 'updated'
type SortMode =
  | 'score_desc'
  | 'defensive_desc'
  | 'daily_delta_desc'
  | 'delta_desc'
  | 'ydiv_desc'
  | 'upside_desc'
  | 'date_desc'
  | 'ticker_asc'
type ViewMode = 'table' | 'grid' | 'compare'
type PriceMode = 'current' | 'research'

const VIP_ONLY_SORTS = new Set<SortMode>([
  'score_desc',
  'defensive_desc',
  'daily_delta_desc',
  'delta_desc',
  'ydiv_desc',
  'upside_desc',
])

const VIP_ONLY_TIERS = new Set<FilterTier>(['buy_zone', 'super', 'favorable', 'watchlist'])

function escapeCsvCell(val: unknown): string {
  const s = val == null ? '' : String(val)
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function isV2OrV3Report(r: NghienCuuAiReport): boolean {
  const mv = r.modelVersion ?? r.currentBreakdown?.modelVersion ?? r.scoringParams?.modelVersion
  if (mv === 'v3' || mv === 'v2.5' || mv === 'v2') return true
  if (mv === 'v1') return false
  const t = (r.title || '').toLowerCase()
  return /\bv2(?:\.5)?\b|\bv3(?:\.0)?\b/.test(t)
}

function isV1Report(r: NghienCuuAiReport): boolean {
  const t = (r.ticker || '').toUpperCase().trim()
  if (!t || t === 'MACRO') return false
  return !isV2OrV3Report(r)
}

function isReportInBuyZone(r: NghienCuuAiReport, priceMode: PriceMode): boolean {
  const bd = priceMode === 'current' ? (r.currentBreakdown ?? r.baseBreakdown) : r.baseBreakdown
  const px = priceMode === 'current' ? r.currentPrice : r.price
  if (!bd || px == null || px <= 0) return false
  if (bd.classification?.startsWith('Loại')) return false
  if (bd.modelVersion === 'v3') {
    return bd.buyPrice140 != null && px <= bd.buyPrice140
  }
  if (bd.modelVersion === 'v2.5' || bd.modelVersion === 'v2') {
    const thresholdPx = bd.maxBuyPriceByGrade ?? bd.buyPrice200
    return thresholdPx != null && px <= thresholdPx
  }
  // Chuẩn V1 (3 động cơ): thị giá ≤ mốc giá Siêu Hấp Dẫn (≥ 200 điểm)
  return bd.buyPrice200 != null && px <= bd.buyPrice200
}

export function NghienCuuAiExplorer({
  initialReports,
  kpis: initialKpis,
  initialTradingDate,
  initialFetchedAt,
}: Props) {
  const searchParams = useSearchParams()
  const { isVip, isLoggedIn, isAdmin } = useAuth()
  const [reports, setReports] = useState<NghienCuuAiReport[]>(initialReports)
  const [serverKpis, setServerKpis] = useState<NghienCuuAiKpis>(initialKpis)
  const [hasVipPayload, setHasVipPayload] = useState<boolean>(
    () => initialReports.some((r) => r.currentScore != null || r.score != null)
  )
  const [loadingVipData, setLoadingVipData] = useState(false)
  const [vipLoadError, setVipLoadError] = useState<string | null>(null)
  const [vipRetryTick, setVipRetryTick] = useState(0)
  const [refreshError, setRefreshError] = useState<string | null>(null)
  const [tradingDate, setTradingDate] = useState<string | null>(
    initialTradingDate ?? initialKpis.latestTradingDate ?? null
  )
  const [fetchedAt, setFetchedAt] = useState<string | null>(
    initialFetchedAt ?? initialKpis.fetchedAt ?? null
  )
  const [refreshing, setRefreshing] = useState(false)

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') ?? '')
  const [tierFilter, setTierFilter] = useState<FilterTier>(() => {
    const t = searchParams.get('tier') as FilterTier | null
    if (
      t &&
      ['all', 'buy_zone', 'super', 'favorable', 'watchlist', 'my_watchlist', 'v1', 'v2_v3', 'updated'].includes(t)
    ) {
      return t
    }
    return 'all'
  })
  const [userWatchlist, setUserWatchlist] = useState<Set<string>>(() => new Set())
  const [sortMode, setSortMode] = useState<SortMode>('date_desc')
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const v = searchParams.get('view') as ViewMode | null
    if (v === 'table' || v === 'grid' || v === 'compare') return v
    return 'grid'
  })
  const [priceMode, setPriceMode] = useState<PriceMode>(() =>
    searchParams.get('mode') === 'research' ? 'research' : 'current'
  )
  const [primaryOnly, setPrimaryOnly] = useState<boolean>(true)

  // Danh sách mã được chọn để so sánh trực tiếp (tối đa 6 mã)
  const [compareSlugs, setCompareSlugs] = useState<string[]>([])

  // Modal đọc toàn văn & Modal VIP
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)
  const [detailData, setDetailData] = useState<NghienCuuAiDetail | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [simPrice, setSimPrice] = useState<number | null>(null)
  const [simGScore, setSimGScore] = useState<number | null>(null)

  const [vipModalOpen, setVipModalOpen] = useState(false)
  const [vipModalConfig, setVipModalConfig] = useState<{
    title?: string
    subtitle?: string
  }>({})

  // Khi hội viên VIP mở trang (vốn render ISR bản preview nhẹ), tự động nạp bản dữ liệu đầy đủ có điểm & lịch sử 60 phiên
  useEffect(() => {
    if (!isVip || hasVipPayload) return
    const controller = new AbortController()
    setLoadingVipData(true)
    setVipLoadError(null)
    fetch('/api/nghien-cuu-ai?includeHistory=1', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) {
          const errBody = await res.json().catch(() => null)
          throw new Error(errBody?.error || `Máy chủ phản hồi lỗi HTTP ${res.status}`)
        }
        return res.json()
      })
      .then((data) => {
        if (controller.signal.aborted) return
        if (!data || !Array.isArray(data.reports)) {
          throw new Error('Dữ liệu Nghiên cứu AI không hợp lệ')
        }
        setReports(data.reports)
        if (data.kpis) setServerKpis(data.kpis)
        if (data.latestTradingDate) setTradingDate(data.latestTradingDate)
        if (data.fetchedAt) setFetchedAt(data.fetchedAt)
        if (data.isVipPayload) {
          setHasVipPayload(true)
          setVipLoadError(null)
          setSortMode((prev) => (prev === 'date_desc' ? 'score_desc' : prev))
        } else {
          setVipLoadError('Phiên đăng nhập chưa đồng bộ quyền VIP. Vui lòng thử tải lại.')
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Lỗi nạp dữ liệu VIP Nghiên cứu AI:', err)
          setVipLoadError(
            err instanceof Error
              ? err.message
              : 'Không thể nạp bảng điểm VIP lúc này. Vui lòng thử lại.'
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingVipData(false)
      })
    return () => controller.abort()
  }, [isVip, hasVipPayload, vipRetryTick])

  // Nạp danh mục theo dõi (Watchlist) của người dùng để lọc nhanh các mã đang quan tâm
  useEffect(() => {
    let cancelled = false
    async function loadWatchlist() {
      try {
        const supabase = createClient()
        if (supabase) {
          const {
            data: { session },
          } = await supabase.auth.getSession()
          if (session?.user) {
            const { data } = await supabase
              .from('watchlist_items')
              .select('ticker')
              .eq('user_id', session.user.id)
            if (!cancelled) {
              setUserWatchlist(
                new Set(
                  (data || [])
                    .map((row: any) => String(row.ticker || '').toUpperCase().trim())
                    .filter(Boolean)
                )
              )
            }
            return
          }
        }
      } catch {}
      if (!cancelled) {
        setUserWatchlist(new Set(getGuestWatchlist()))
      }
    }
    loadWatchlist()
    const onUpdated = () => {
      void loadWatchlist()
    }
    window.addEventListener('watchlist-updated', onUpdated)
    return () => {
      cancelled = true
      window.removeEventListener('watchlist-updated', onUpdated)
    }
  }, [isLoggedIn])

  // Nếu user không phải VIP nhưng URL có ?tier=super hoặc ?view=compare -> đưa về trạng thái an toàn
  useEffect(() => {
    if (!isVip) {
      if (VIP_ONLY_TIERS.has(tierFilter)) setTierFilter('all')
      if (VIP_ONLY_SORTS.has(sortMode)) setSortMode('date_desc')
      if (viewMode === 'compare') setViewMode('grid')
    }
  }, [isVip, tierFilter, sortMode, viewMode])

  // Đồng bộ bộ lọc lên URL (history.replaceState, không gây re-render router)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (searchQuery.trim()) url.searchParams.set('q', searchQuery.trim())
    else url.searchParams.delete('q')
    if (tierFilter !== 'all') url.searchParams.set('tier', tierFilter)
    else url.searchParams.delete('tier')
    if (viewMode !== 'grid') url.searchParams.set('view', viewMode)
    else url.searchParams.delete('view')
    if (priceMode !== 'current') url.searchParams.set('mode', priceMode)
    else url.searchParams.delete('mode')
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [searchQuery, tierFilter, viewMode, priceMode])

  // Đếm số lượng tài liệu theo từng mã (để hiện badge khi đang bật chế độ 1 bản mới nhất)
  const tickerDocCountMap = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of reports) {
      if (r.ticker) {
        m.set(r.ticker, (m.get(r.ticker) ?? 0) + 1)
      }
    }
    return m
  }, [reports])

  // Làm mới giá & điểm trực tiếp từ API (chỉ Admin mới ép ?refresh=1, tránh bão request ngoại tuyến)
  const handleRefreshLivePrices = async () => {
    if (refreshing) return
    setRefreshing(true)
    setRefreshError(null)
    try {
      const qs = new URLSearchParams()
      qs.set('includeHistory', isVip ? '1' : '0')
      if (isAdmin) qs.set('refresh', '1')
      const res = await fetch(`/api/nghien-cuu-ai?${qs.toString()}`, {
        cache: 'no-store',
      })
      if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        throw new Error(errBody?.error || `Cập nhật giá thất bại (HTTP ${res.status})`)
      }
      const data = await res.json()
      if (Array.isArray(data.reports)) {
        setReports(data.reports)
      }
      if (data.kpis) setServerKpis(data.kpis)
      if (data.latestTradingDate) setTradingDate(data.latestTradingDate)
      if (data.fetchedAt) setFetchedAt(data.fetchedAt)
      if (data.isVipPayload) {
        setHasVipPayload(true)
        setVipLoadError(null)
      }
    } catch (e) {
      console.error('Lỗi cập nhật giá theo ngày:', e)
      setRefreshError(
        e instanceof Error ? e.message : 'Không thể làm mới giá theo ngày. Vui lòng thử lại.'
      )
    } finally {
      setRefreshing(false)
    }
  }

  // Chọn / bỏ chọn mã để so sánh ngang hàng
  const handleToggleCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((s) => s !== slug)
      }
      if (prev.length >= 6) {
        return [...prev.slice(1), slug]
      }
      return [...prev, slug]
    })
  }

  // Mở modal đọc bài
  const handleOpenReport = useCallback(async (slug: string) => {
    setSelectedSlug(slug)
    setLoadingDetail(true)
    setDetailData(null)
    setDetailError(null)
    setSimPrice(null)
    setSimGScore(null)

    try {
      const res = await fetch(`/api/nghien-cuu-ai/${encodeURIComponent(slug)}`)
      const data = await res.json().catch(() => null)
      if (res.ok && data) {
        setDetailData(data as NghienCuuAiDetail)
        if (data.currentPrice || data.price) {
          setSimPrice(data.currentPrice ?? data.price)
        }
        if (data.scoringParams?.gScore != null) {
          setSimGScore(data.scoringParams.gScore)
        }
      } else if (res.status === 429) {
        setDetailError(
          data?.message ||
            'Bạn đã đạt giới hạn đọc báo cáo trong 24 giờ để bảo vệ bản quyền dữ liệu. Vui lòng thử lại vào ngày mai.'
        )
      } else {
        setDetailError(data?.error || 'Không thể tải nội dung báo cáo này.')
      }
    } catch (e) {
      console.error('Lỗi tải bài viết:', e)
      setDetailError('Lỗi kết nối khi tải báo cáo. Vui lòng thử lại.')
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  // Nếu khách vừa đăng nhập / nâng VIP xong trong lúc đang mở bản xem trước -> tự tải lại toàn văn bài viết
  useEffect(() => {
    if (isVip && selectedSlug && (detailData as any)?.isLockedPreview) {
      handleOpenReport(selectedSlug)
    }
  }, [isVip, selectedSlug, detailData, handleOpenReport])

  const handleCloseModal = useCallback(() => {
    setSelectedSlug(null)
    setDetailData(null)
    setDetailError(null)
    setSimPrice(null)
    setSimGScore(null)
  }, [])

  // Hỗ trợ nhấn Escape để đóng Modal & khóa scroll nền
  useEffect(() => {
    if (!selectedSlug) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseModal()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [selectedSlug, handleCloseModal])

  const handleResetFilters = useCallback(() => {
    setSearchQuery('')
    setTierFilter('all')
    setSortMode(isVip ? 'score_desc' : 'date_desc')
    setPrimaryOnly(true)
  }, [isVip])

  const getActiveScore = (r: NghienCuuAiReport): number | null => {
    return priceMode === 'current' ? (r.currentScore ?? r.score) : r.score
  }

  const getActiveBreakdown = (r: NghienCuuAiReport) => {
    return priceMode === 'current' ? (r.currentBreakdown ?? r.baseBreakdown) : r.baseBreakdown
  }

  // Nguồn danh sách theo toggle "Mỗi mã 1 bản mới nhất" vs "Tất cả tài liệu"
  const scopedReports = useMemo(() => {
    if (primaryOnly) {
      return reports.filter((r) => r.isPrimaryForTicker)
    }
    return reports
  }, [reports, primaryOnly])

  // Tính KPI động theo chế độ giá & scope (non-VIP dùng thống kê tổng hợp từ server, không lộ từng mã)
  const currentKpis = useMemo(() => {
    const baseList = scopedReports
    const total = baseList.length
    const v1Count = baseList.filter((r) => isV1Report(r)).length
    const v2v3Count = baseList.filter((r) => isV2OrV3Report(r)).length
    const updatedCount = baseList.filter((r) => Boolean(r.latestUpdate)).length
    const myWatchlistCount = baseList.filter(
      (r) => r.ticker && userWatchlist.has(r.ticker.toUpperCase())
    ).length

    if (!isVip || !hasVipPayload) {
      return {
        total,
        allDocsCount: reports.length,
        primaryCount: reports.filter((r) => r.isPrimaryForTicker).length,
        superAttractive: serverKpis.superAttractive,
        favorable: serverKpis.favorable,
        watchlist: serverKpis.watchlist,
        buyZoneCount: 0,
        v1Count,
        v2v3Count,
        myWatchlistCount,
        updatedCount,
        maxScore: '🔒',
        topReport: undefined as NghienCuuAiReport | undefined,
        scoreUpToday: 0,
        scoreDownToday: 0,
      }
    }

    const scores = baseList.map((r) => getActiveScore(r)).filter((s): s is number => s != null)

    const superAttractive = baseList.filter((r) => {
      const sc = getActiveScore(r)
      return sc != null && sc >= 200
    }).length

    const favorable = baseList.filter((r) => {
      const sc = getActiveScore(r)
      return sc != null && sc >= 150 && sc < 200
    }).length

    const watchlist = baseList.filter((r) => {
      const sc = getActiveScore(r)
      return sc != null && sc >= 100 && sc < 150
    }).length

    const buyZoneCount = baseList.filter((r) => isReportInBuyZone(r, priceMode)).length

    const maxScoreVal = scores.length > 0 ? Math.max(...scores) : 0
    const maxScore = maxScoreVal > 0 ? maxScoreVal.toFixed(1) : '—'
    const topReport = baseList.find((r) => getActiveScore(r)?.toFixed(1) === maxScore)

    // Đếm số mã tăng điểm hôm nay (giá giảm → biên an toàn tăng)
    const scoreUpToday = baseList.filter(
      (r) => r.dailyScoreDelta != null && r.dailyScoreDelta >= 0.1
    ).length
    const scoreDownToday = baseList.filter(
      (r) => r.dailyScoreDelta != null && r.dailyScoreDelta <= -0.1
    ).length

    return {
      total,
      allDocsCount: reports.length,
      primaryCount: reports.filter((r) => r.isPrimaryForTicker).length,
      superAttractive,
      favorable,
      watchlist,
      buyZoneCount,
      v1Count,
      v2v3Count,
      myWatchlistCount,
      updatedCount,
      maxScore,
      topReport,
      scoreUpToday,
      scoreDownToday,
    }
  }, [scopedReports, reports, priceMode, isVip, hasVipPayload, serverKpis, userWatchlist])

  // Lọc và sắp xếp
  const filteredReports = useMemo(() => {
    let list = [...scopedReports]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (r) =>
          (r.ticker && r.ticker.toLowerCase().includes(q)) ||
          r.title.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q)
      )
    }

    if (isVip && tierFilter === 'buy_zone') {
      list = list.filter((r) => isReportInBuyZone(r, priceMode))
    } else if (isVip && tierFilter === 'super') {
      list = list.filter((r) => {
        const sc = getActiveScore(r)
        return sc != null && sc >= 200
      })
    } else if (isVip && tierFilter === 'favorable') {
      list = list.filter((r) => {
        const sc = getActiveScore(r)
        return sc != null && sc >= 150 && sc < 200
      })
    } else if (isVip && tierFilter === 'watchlist') {
      list = list.filter((r) => {
        const sc = getActiveScore(r)
        return sc != null && sc >= 100 && sc < 150
      })
    } else if (tierFilter === 'my_watchlist') {
      list = list.filter((r) => r.ticker && userWatchlist.has(r.ticker.toUpperCase()))
    } else if (tierFilter === 'v1') {
      list = list.filter((r) => isV1Report(r))
    } else if (tierFilter === 'v2_v3') {
      list = list.filter((r) => isV2OrV3Report(r))
    } else if (tierFilter === 'updated') {
      list = list.filter((r) => Boolean(r.latestUpdate))
    }

    const effectiveSort: SortMode = !isVip && VIP_ONLY_SORTS.has(sortMode) ? 'date_desc' : sortMode

    if (effectiveSort === 'score_desc') {
      list.sort((a, b) => (getActiveScore(b) ?? -999) - (getActiveScore(a) ?? -999))
    } else if (effectiveSort === 'defensive_desc') {
      list.sort(
        (a, b) =>
          (getActiveBreakdown(b)?.defensiveScore ?? -999) -
          (getActiveBreakdown(a)?.defensiveScore ?? -999)
      )
    } else if (effectiveSort === 'daily_delta_desc') {
      list.sort((a, b) => (b.dailyScoreDelta ?? -999) - (a.dailyScoreDelta ?? -999))
    } else if (effectiveSort === 'delta_desc') {
      list.sort((a, b) => (b.scoreDelta ?? -999) - (a.scoreDelta ?? -999))
    } else if (effectiveSort === 'ydiv_desc') {
      list.sort(
        (a, b) =>
          (getActiveBreakdown(b)?.yDivPct ?? -999) - (getActiveBreakdown(a)?.yDivPct ?? -999)
      )
    } else if (effectiveSort === 'upside_desc') {
      list.sort(
        (a, b) =>
          (getActiveBreakdown(b)?.sotpUpsidePct ?? -999) -
          (getActiveBreakdown(a)?.sotpUpsidePct ?? -999)
      )
    } else if (effectiveSort === 'date_desc') {
      const parseD = (s: string) => {
        const parts = s.split('/')
        if (parts.length === 3) return new Date(+parts[2], +parts[1] - 1, +parts[0]).getTime()
        return 0
      }
      list.sort((a, b) => parseD(b.date) - parseD(a.date))
    } else if (effectiveSort === 'ticker_asc') {
      list.sort((a, b) => (a.ticker || 'ZZZ').localeCompare(b.ticker || 'ZZZ'))
    }

    return list
  }, [scopedReports, searchQuery, tierFilter, sortMode, priceMode, isVip, userWatchlist])

  // Xuất CSV bảng điểm (VIP) chuẩn RFC-4180 UTF-8 BOM
  const handleExportCsv = useCallback(() => {
    if (!isVip || filteredReports.length === 0) return
    const headers = [
      'Mã CK',
      'Mô hình',
      'Kỳ BCTC',
      'Ngày NC',
      'Điểm Hôm Nay (C2)',
      'Đổi 1P',
      'Đổi Từ NC',
      'Phòng Thủ (C1)',
      'Cổ tức Y_div (%)',
      'Tái đầu tư (%)',
      'SOTP/FV5 Bonus (%)',
      'G-Score',
      'Giá Hôm Nay (k)',
      '% 1P',
      'Giá NC (k)',
      'SOTP/FV5 (k)',
      'Upside (%)',
      'Giá Mua >=200đ (k)',
      '100tr -> 5N (tr)',
    ]
    const rows = filteredReports.map((r) => {
      const bd = getActiveBreakdown(r)
      const refVal = bd?.fv5PerShare ?? r.scoringParams?.sotpPerShare ?? ''
      return [
        r.ticker || 'MACRO',
        (bd?.modelVersion ?? r.modelVersion ?? 'v1').toUpperCase(),
        r.reportPeriod || '',
        r.date || '',
        getActiveScore(r) ?? '',
        r.dailyScoreDelta ?? '',
        r.scoreDelta ?? '',
        bd?.defensiveScore ?? '',
        bd?.yDivPct ?? '',
        bd?.reinvestPct ?? '',
        bd?.rSotpPct ?? '',
        bd?.gScore ?? '',
        r.currentPrice ?? '',
        r.priceChangePct1D ?? '',
        r.price ?? '',
        refVal,
        bd?.sotpUpsidePct ?? '',
        bd?.buyPrice200 ?? '',
        bd?.compound100m5Y ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    })
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nghien-cuu-ai-${(tradingDate || 'hom-nay').replace(/\//g, '-')}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }, [isVip, filteredReports, tradingDate, priceMode])

  // Tính mô phỏng What-If trong Modal đọc báo cáo
  const modalSimBreakdown = useMemo(() => {
    if (!detailData?.scoringParams) return null
    const px = simPrice ?? detailData.currentPrice ?? detailData.price ?? 0
    if (px <= 0) return null
    return computeThreeEngineScore(detailData.scoringParams, px, {
      overrideGScore: simGScore ?? detailData.scoringParams.gScore,
    })
  }, [detailData, simPrice, simGScore])

  const sanitizeReportTitle = (title: string) => {
    const clean = title.replace(/\.docx$/i, '').trim()
    if (isVip) return clean
    return clean.replace(/(?:điểm\s*)?[-–:]\s*(\d{2,3}(?:[.,]\d+)?)/gi, '· Định giá: 🔒 ??? Điểm')
  }

  // Format giờ cập nhật (VN time)
  const fetchedTimeLabel = useMemo(() => {
    if (!fetchedAt) return null
    try {
      const d = new Date(fetchedAt)
      if (isNaN(d.getTime())) return null
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    } catch {
      return null
    }
  }, [fetchedAt])

  // Badge điểm + biến động ngày + biến động từ lúc NC
  const renderScoreBadge = (report: NghienCuuAiReport, compact = false) => {
    const hasScore = Boolean(
      report.hasScore ?? (report.currentScore != null || report.score != null)
    )

    if (!hasScore) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-xs font-semibold text-purple-400 border border-purple-500/30">
          Chuyên Đề
        </span>
      )
    }

    if (!isVip) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setVipModalConfig({
              title: `Mở Khóa Điểm Định Giá & Tín Hiệu ${report.ticker || ''} (VIP)`,
              subtitle: `Khám phá chính xác điểm số định giá lãi kép cập nhật hàng ngày của ${report.ticker || 'cổ phiếu'} và khuyến nghị Mua/Bán độc quyền từ mô hình AI chuyên sâu.`,
            })
            setVipModalOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-amber-600/10 px-2.5 py-0.5 text-xs font-bold text-amber-300 hover:brightness-110 shadow-xs cursor-pointer group transition-all"
          title="Nâng cấp Hội viên VIP để mở khóa Điểm định giá và Khuyến nghị Mua/Bán"
        >
          <Crown className="size-3 text-amber-300 group-hover:scale-110 transition-transform" />
          <span className="font-mono tracking-wider font-black">🔒 ??? ĐIỂM</span>
          {!compact && <span className="text-[10px] text-amber-200/90 font-medium">· VIP</span>}
        </button>
      )
    }

    const score = getActiveScore(report)
    if (score == null) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-mono text-[#9EACB9] border border-white/10">
          {loadingVipData ? 'Đang tải...' : '—'}
        </span>
      )
    }
    const dailyDelta = report.dailyScoreDelta
    const deltaResearch = report.scoreDelta

    const dailyPill =
      priceMode === 'current' && dailyDelta != null && Math.abs(dailyDelta) >= 0.1 ? (
        <span
          className={cn(
            'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold',
            dailyDelta > 0
              ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
              : 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
          )}
          title={`Biến động điểm hôm nay so với phiên liền trước: ${dailyDelta > 0 ? '+' : ''}${dailyDelta.toFixed(1)} điểm`}
        >
          1P: {dailyDelta > 0 ? `+${dailyDelta.toFixed(1)}` : dailyDelta.toFixed(1)}
        </span>
      ) : null

    const researchPill =
      !compact && priceMode === 'current' && deltaResearch != null && Math.abs(deltaResearch) >= 0.1 ? (
        <span
          className={cn(
            'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold',
            deltaResearch > 0
              ? 'bg-emerald-500/15 text-emerald-300/90 border border-emerald-500/25'
              : 'bg-amber-500/15 text-amber-300/90 border border-amber-500/25'
          )}
          title={`Biến động điểm so với lúc nghiên cứu: ${deltaResearch > 0 ? '+' : ''}${deltaResearch.toFixed(1)} điểm`}
        >
          NC: {deltaResearch > 0 ? `+${deltaResearch.toFixed(1)}` : deltaResearch.toFixed(1)}
        </span>
      ) : null

    const activeClass =
      priceMode === 'current'
        ? (report.currentBreakdown?.classification ?? report.currentClassification ?? report.classification)
        : (report.baseBreakdown?.classification ?? report.classification)
    const isKnockoutClass = Boolean(activeClass && activeClass.startsWith('Loại'))

    const tone = isKnockoutClass
      ? {
          wrap: 'bg-rose-600/20 text-rose-300 border-rose-500/50',
          sub: 'text-rose-200/90',
          label: activeClass!,
          icon: <ShieldAlert className="size-3.5 shrink-0" />,
        }
      : score >= 200
        ? {
            wrap: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.18)]',
            sub: 'text-emerald-300/80',
            label: 'Siêu Hấp Dẫn',
            icon: <Award className="size-3.5 shrink-0" />,
          }
        : score >= 150
          ? {
              wrap: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
              sub: 'text-blue-300/80',
              label: 'Khả Quan',
              icon: <TrendingUp className="size-3.5 shrink-0" />,
            }
          : score >= 100
            ? {
                wrap: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
                sub: 'text-amber-300/80',
                label: 'Theo Dõi',
                icon: null,
              }
            : {
                wrap: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
                sub: 'text-rose-300/80',
                label: 'Thua Tiết Kiệm',
                icon: <ShieldAlert className="size-3.5 shrink-0" />,
              }

    return (
      <div className="flex flex-wrap items-center justify-end gap-1">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border',
            tone.wrap
          )}
        >
          {tone.icon}
          <span className="font-mono">{score.toFixed(1)}đ</span>
          {!compact && <span className={cn('text-[10px] font-normal', tone.sub)}>· {tone.label}</span>}
        </span>
        {dailyPill}
        {researchPill}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* ═══ 1. BANNER & KPI STRIP ═══ */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#1a1f2e] via-[#141824] to-[#0f121a] p-5 sm:p-6 shadow-2xl">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 size-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-20 size-60 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="max-w-3xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-400">
                <Sparkles className="size-3.5 animate-pulse" />
                <span>Hệ Điểm Định Giá Lãi Kép 3 Động Cơ · Cập Nhật Hàng Ngày</span>
              </span>

              {tradingDate && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-[11px] font-mono text-[#cbd5e1]">
                  <span className="relative flex size-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full size-1.5 bg-emerald-500"></span>
                  </span>
                  <span>
                    Giá phiên <b className="text-emerald-400">{tradingDate}</b>
                    {fetchedTimeLabel ? ` · ${fetchedTimeLabel}` : ''}
                  </span>
                </span>
              )}

              <button
                type="button"
                onClick={handleRefreshLivePrices}
                disabled={refreshing || loadingVipData}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition-colors cursor-pointer disabled:opacity-60"
                title={
                  isAdmin
                    ? 'Admin: Ép tải lại thị giá đóng cửa / khớp lệnh trực tiếp từ 24hMoney & Entrade'
                    : 'Đồng bộ thị giá mới nhất từ bộ nhớ đệm hệ thống'
                }
              >
                <RefreshCw className={cn('size-3', (refreshing || loadingVipData) && 'animate-spin')} />
                <span>
                  {loadingVipData
                    ? 'Đang nạp dữ liệu VIP...'
                    : refreshing
                      ? 'Đang cập nhật...'
                      : 'Cập nhật giá'}
                </span>
              </button>

              {isVip && filteredReports.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:text-white transition-colors cursor-pointer"
                  title="Xuất bảng điểm đang lọc ra file CSV (hỗ trợ mở trực tiếp bằng Excel)"
                >
                  <Download className="size-3" />
                  <span>Xuất CSV</span>
                </button>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Kho Nghiên Cứu Chuyên Sâu AI &amp; Bảng Điểm Theo Ngày
            </h1>

            <p className="text-xs sm:text-sm leading-relaxed text-[#9EACB9]">
              Điểm của từng cổ phiếu được tính lại <b className="text-white">chính xác theo thị giá từng ngày</b> bằng mô hình chuẩn{' '}
              <span className="font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                V1 (3 động cơ) &amp; V2.5 / V3.0 (5-Year Exit Value FV5)
              </span>
              , trong đó <b className="text-emerald-400">Gửi tiết kiệm lãi kép 10%/năm = 100 điểm</b>. Khi thị giá giảm, cả tỷ suất cổ tức, lãi kép nội sinh và biên an toàn SOTP/FV5 đều tự động điều chỉnh tức thì.
            </p>

            {isVip && (currentKpis.scoreUpToday > 0 || currentKpis.scoreDownToday > 0) && (
              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-[#9EACB9]">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  ▲ {currentKpis.scoreUpToday} mã tăng điểm hôm nay (giá rẻ hơn)
                </span>
                <span className="text-white/20">|</span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                  ▼ {currentKpis.scoreDownToday} mã giảm điểm hôm nay (giá tăng)
                </span>
              </div>
            )}
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="rounded-xl border border-white/8 bg-[#1f2433]/70 p-3.5 backdrop-blur-sm text-center">
              <div className="text-[11px] font-medium text-[#9EACB9]">
                {primaryOnly ? 'Mã Định Giá' : 'Tổng Tài Liệu'}
              </div>
              <div className="mt-1 text-2xl font-extrabold text-white font-mono">
                {currentKpis.total}
              </div>
              <div className="mt-0.5 text-[10px] text-emerald-400">
                {primaryOnly ? `${currentKpis.allDocsCount} tài liệu gốc` : 'Đã đồng bộ'}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 backdrop-blur-sm text-center">
              <div className="text-[11px] font-medium text-emerald-300">Siêu Hấp Dẫn</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-400 font-mono">
                {currentKpis.superAttractive}
              </div>
              <div className="mt-0.5 text-[10px] text-emerald-400/80">≥ 200 điểm</div>
            </div>

            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5 backdrop-blur-sm text-center">
              <div className="text-[11px] font-medium text-blue-300">Khả Quan</div>
              <div className="mt-1 text-2xl font-extrabold text-blue-400 font-mono">
                {currentKpis.favorable}
              </div>
              <div className="mt-0.5 text-[10px] text-blue-400/80">150 – 199.9đ</div>
            </div>

            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 backdrop-blur-sm text-center">
              <div className="text-[11px] font-medium text-amber-300">Điểm Cao Nhất</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-400 font-mono">
                {isVip ? currentKpis.maxScore : '🔒 24x.x'}
              </div>
              <div className="mt-0.5 text-[10px] text-amber-300/80 font-mono flex items-center justify-center gap-1">
                {isVip ? (
                  currentKpis.topReport?.ticker || 'ABT'
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setVipModalConfig({
                        title: 'Mở Khóa Siêu Cổ Phiếu Điểm Cao Nhất (VIP)',
                        subtitle:
                          'Xem mã cổ phiếu đạt điểm số cao nhất danh mục theo giá hôm nay và toàn bộ phân tích định giá độc quyền.',
                      })
                      setVipModalOpen(true)
                    }}
                    className="hover:underline cursor-pointer flex items-center gap-0.5"
                  >
                    <Crown className="size-2.5" />
                    <span>Mở khóa VIP</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ 2. THANH CÔNG CỤ TÌM KIẾM, CHẾ ĐỘ XEM, CHẾ ĐỘ GIÁ & BỘ LỌC ═══ */}
      <section className="space-y-3 rounded-xl border border-white/8 bg-[#1c212d] p-3.5 shadow-lg">
        {/* Hàng 1: Search, Mode Chế độ Giá & 3 Chế độ Hiển Thị */}
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#9EACB9]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã CK (ABT, CAT, CLX, LHG, MWG, FMC...), tiêu đề, từ khóa..."
              className="w-full rounded-lg border border-white/10 bg-[#161a23] pl-10 pr-8 py-2 text-xs sm:text-sm text-white placeholder-[#64748B] focus:border-emerald-500 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#9EACB9] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Toggle Chế độ Giá */}
            <div className="inline-flex rounded-lg border border-white/10 bg-[#161a23] p-1">
              <button
                onClick={() => setPriceMode('current')}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                  priceMode === 'current'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-[#9EACB9] hover:text-white'
                )}
                title="Tính điểm 3 động cơ theo thị giá hôm nay"
              >
                <Zap className="size-3.5" />
                <span>Giá Hôm Nay</span>
              </button>

              <button
                onClick={() => setPriceMode('research')}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                  priceMode === 'research'
                    ? 'bg-white/15 text-white shadow-md border border-white/20'
                    : 'text-[#9EACB9] hover:text-white'
                )}
                title="Xem điểm gốc lúc lập báo cáo nghiên cứu"
              >
                <Calendar className="size-3.5" />
                <span>Lúc Nghiên Cứu</span>
              </button>
            </div>

            {/* 3 View Modes rõ ràng */}
            <div className="inline-flex rounded-lg border border-white/10 bg-[#161a23] p-1">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  viewMode === 'grid'
                    ? 'bg-white/15 text-white'
                    : 'text-[#9EACB9] hover:text-white'
                )}
                title="Xem dạng lưới thẻ chi tiết"
              >
                <LayoutGrid className="size-3.5" />
                <span className="hidden sm:inline">Thẻ</span>
              </button>

              <button
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  viewMode === 'table'
                    ? 'bg-white/15 text-white'
                    : 'text-[#9EACB9] hover:text-white'
                )}
                title="Bảng xếp hạng & so sánh toàn bộ chỉ số theo ngày"
              >
                <TableIcon className="size-3.5" />
                <span>Bảng So Sánh</span>
              </button>

              <button
                onClick={() => {
                  if (!isVip) {
                    setVipModalConfig({
                      title: 'Mở Khóa Biểu Đồ Điểm Theo Ngày & Ma Trận So Sánh (VIP)',
                      subtitle:
                        'Theo dõi diễn biến điểm số hàng ngày của từng cổ phiếu, so sánh trực diện tối đa 6 mã và tùy chỉnh G-Score cá nhân.',
                    })
                    setVipModalOpen(true)
                    return
                  }
                  setViewMode('compare')
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  viewMode === 'compare'
                    ? 'bg-emerald-600/80 text-white'
                    : 'text-emerald-300 hover:bg-emerald-500/10'
                )}
                title="Biểu đồ biến động điểm theo ngày & Ma trận so sánh ngang hàng"
              >
                <LineChart className="size-3.5" />
                <span>Biểu Đồ &amp; So Sánh</span>
                {compareSlugs.length > 0 && (
                  <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] font-mono">
                    {compareSlugs.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Hàng 2: Bộ lọc phân loại, Toggle Bản mới nhất & Sắp xếp */}
        {viewMode !== 'compare' && (
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-2 border-t border-white/5">
            {/* Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setTierFilter('all')}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer',
                  tierFilter === 'all'
                    ? 'bg-white/15 text-white border border-white/20'
                    : 'bg-white/5 text-[#9EACB9] hover:bg-white/10'
                )}
              >
                Tất cả ({currentKpis.total})
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isVip) {
                    setVipModalConfig({
                      title: 'Mở Khóa Bộ Lọc Siêu Cổ Phiếu ≥ 200 Điểm (VIP)',
                      subtitle:
                        'Nâng cấp Hội viên VIP để lọc ngay các cổ phiếu đạt mức Siêu Hấp Dẫn (≥ 200 điểm) theo thị giá hôm nay.',
                    })
                    setVipModalOpen(true)
                    return
                  }
                  setTierFilter('super')
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer',
                  tierFilter === 'super'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    : 'bg-white/5 text-[#9EACB9] hover:bg-white/10'
                )}
              >
                {isVip ? '⭐' : '🔒'} Siêu hấp dẫn ({currentKpis.superAttractive})
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isVip) {
                    setVipModalConfig({
                      title: 'Mở Khóa Bộ Lọc Nhóm Khả Quan 150–199.9đ (VIP)',
                      subtitle:
                        'Nâng cấp Hội viên VIP để lọc danh sách cổ phiếu nhóm Khả Quan cập nhật theo giá đóng cửa hôm nay.',
                    })
                    setVipModalOpen(true)
                    return
                  }
                  setTierFilter('favorable')
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer',
                  tierFilter === 'favorable'
                    ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                    : 'bg-white/5 text-[#9EACB9] hover:bg-white/10'
                )}
              >
                {isVip ? '🟢' : '🔒'} Khả quan ({currentKpis.favorable})
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isVip) {
                    setVipModalConfig({
                      title: 'Mở Khóa Bộ Lọc Nhóm Theo Dõi 100–149.9đ (VIP)',
                      subtitle:
                        'Nâng cấp Hội viên VIP để lọc và theo dõi các cổ phiếu có mức điểm 100 – 149.9 điểm.',
                    })
                    setVipModalOpen(true)
                    return
                  }
                  setTierFilter('watchlist')
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer',
                  tierFilter === 'watchlist'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    : 'bg-white/5 text-[#9EACB9] hover:bg-white/10'
                )}
              >
                {isVip ? '🟡' : '🔒'} Theo dõi ({currentKpis.watchlist})
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isVip) {
                    setVipModalConfig({
                      title: 'Mở Khóa Bộ Lọc Cổ Phiếu Đang Trong Vùng Mua (VIP)',
                      subtitle:
                        'Lọc tức thì các cổ phiếu đang có thị giá hôm nay nằm dưới mức giá mua chuẩn (≤ giá 200 điểm theo Hệ 3 động cơ V1).',
                    })
                    setVipModalOpen(true)
                    return
                  }
                  setTierFilter('buy_zone')
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all shrink-0 cursor-pointer border',
                  tierFilter === 'buy_zone'
                    ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50 shadow-xs'
                    : 'bg-emerald-500/10 text-emerald-300/90 border-emerald-500/25 hover:bg-emerald-500/20'
                )}
                title="Các cổ phiếu đang giao dịch tại hoặc thấp hơn ngưỡng giá Mua chuẩn (V1 ≤ Giá 200đ)"
              >
                <Target className="size-3.5" />
                <span>{isVip ? `Vùng Mua (${currentKpis.buyZoneCount})` : '🔒 Vùng Mua'}</span>
              </button>

              <button
                type="button"
                onClick={() => setTierFilter('my_watchlist')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer border',
                  tierFilter === 'my_watchlist'
                    ? 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                    : 'bg-white/5 text-[#9EACB9] border-white/10 hover:bg-white/10 hover:text-amber-300'
                )}
                title="Chỉ hiển thị các mã có trong Danh mục theo dõi (Watchlist) của bạn"
              >
                <Star className={cn('size-3.5', tierFilter === 'my_watchlist' && 'fill-amber-400 text-amber-400')} />
                <span>Watchlist ({currentKpis.myWatchlistCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setTierFilter('v1')}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer border',
                  tierFilter === 'v1'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/45'
                    : 'bg-white/5 text-[#9EACB9] border-white/10 hover:bg-white/10'
                )}
                title="Tập trung vào các báo cáo chuẩn hệ điểm V1 (3 động cơ lãi kép ổn định)"
              >
                📘 Chuẩn V1 ({currentKpis.v1Count})
              </button>

              <button
                type="button"
                onClick={() => setTierFilter('v2_v3')}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer',
                  tierFilter === 'v2_v3'
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
                    : 'bg-white/5 text-[#9EACB9] hover:bg-white/10'
                )}
                title="Các báo cáo V2.5 & V3.0 (đang tiếp tục hoàn thiện)"
              >
                🧪 V2.5 / V3 ({currentKpis.v2v3Count})
              </button>

              {currentKpis.updatedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTierFilter('updated')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer',
                    tierFilter === 'updated'
                      ? 'bg-purple-500/25 text-purple-200 border border-purple-400/50'
                      : 'bg-purple-500/10 text-purple-300 border border-purple-500/25 hover:bg-purple-500/20'
                  )}
                >
                  ⚡ Có cập nhật tin ({currentKpis.updatedCount})
                </button>
              )}

              {/* Toggle 1 bản mới nhất mỗi mã vs Toàn bộ tài liệu */}
              <button
                type="button"
                onClick={() => setPrimaryOnly((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all shrink-0 cursor-pointer border',
                  primaryOnly
                    ? 'bg-purple-500/15 text-purple-300 border-purple-500/35'
                    : 'bg-white/5 text-[#9EACB9] border-white/10 hover:bg-white/10'
                )}
                title="Khử trùng lặp báo cáo cũ để mỗi cổ phiếu chỉ hiện 1 bản định giá mới nhất, giúp dễ so sánh ngang hàng"
              >
                <Layers className="size-3.5" />
                <span>
                  {primaryOnly
                    ? `Mỗi mã 1 bản mới (${currentKpis.primaryCount})`
                    : `Hiện đủ ${currentKpis.allDocsCount} tài liệu`}
                </span>
              </button>
            </div>

            {/* Sắp xếp */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-[#64748B]">Sắp xếp:</span>
              <select
                value={sortMode}
                onChange={(e) => {
                  const next = e.target.value as SortMode
                  if (!isVip && VIP_ONLY_SORTS.has(next)) {
                    setVipModalConfig({
                      title: 'Mở Khóa Xếp Hạng Cổ Phiếu Theo Điểm Định Giá (VIP)',
                      subtitle:
                        'Nâng cấp Hội viên VIP để sắp xếp toàn bộ danh mục theo Điểm hôm nay, Điểm phòng thủ, Tỷ suất cổ tức và Biên an toàn SOTP/FV5.',
                    })
                    setVipModalOpen(true)
                    return
                  }
                  setSortMode(next)
                }}
                className="rounded-lg border border-white/10 bg-[#161a23] px-2.5 py-1.5 text-xs text-white focus:outline-hidden cursor-pointer"
              >
                <option value="score_desc">
                  {isVip
                    ? priceMode === 'current'
                      ? 'Điểm hôm nay cao nhất (Cấp 2)'
                      : 'Điểm gốc cao nhất'
                    : '🔒 Điểm hôm nay cao nhất (VIP)'}
                </option>
                <option value="defensive_desc">
                  {isVip ? 'Điểm phòng thủ cao nhất (Cấp 1)' : '🔒 Điểm phòng thủ cao nhất (VIP)'}
                </option>
                <option value="daily_delta_desc">
                  {isVip ? 'Tăng điểm mạnh nhất hôm nay (1P)' : '🔒 Tăng điểm mạnh nhất hôm nay (VIP)'}
                </option>
                <option value="delta_desc">
                  {isVip ? 'Tăng điểm mạnh nhất từ lúc NC' : '🔒 Tăng điểm mạnh nhất từ lúc NC (VIP)'}
                </option>
                <option value="ydiv_desc">
                  {isVip ? 'Tỷ suất cổ tức Y_div cao nhất' : '🔒 Tỷ suất cổ tức cao nhất (VIP)'}
                </option>
                <option value="upside_desc">
                  {isVip ? 'Biên an toàn SOTP / FV5 cao nhất' : '🔒 Biên an toàn cao nhất (VIP)'}
                </option>
                <option value="date_desc">Ngày báo cáo mới nhất</option>
                <option value="ticker_asc">Mã CK (A - Z)</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Thông báo lỗi nạp dữ liệu VIP / làm mới giá kèm nút Thử lại */}
      {(vipLoadError || refreshError) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="size-4 shrink-0 text-amber-400" />
            <span className="truncate">
              {vipLoadError
                ? `Chưa nạp được bảng điểm VIP (${vipLoadError})`
                : refreshError}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (vipLoadError) {
                  setVipLoadError(null)
                  setVipRetryTick((t) => t + 1)
                } else {
                  handleRefreshLivePrices()
                }
              }}
              disabled={loadingVipData || refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn('size-3.5', (loadingVipData || refreshing) && 'animate-spin')} />
              <span>Thử tải lại</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVipLoadError(null)
                setRefreshError(null)
              }}
              aria-label="Đóng thông báo lỗi"
              className="rounded-lg p-1 text-amber-300/80 hover:bg-amber-500/20 hover:text-white transition-colors cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ═══ 3. NỘI DUNG CHÍNH: BIỂU ĐỒ SO SÁNH / THẺ / BẢNG XẾP HẠNG ═══ */}
      {viewMode === 'compare' && isVip ? (
        <DailyScoreComparePanel
          reports={reports}
          selectedSlugs={compareSlugs}
          onToggleSlug={handleToggleCompare}
          onSetSlugs={setCompareSlugs}
          onOpenReport={handleOpenReport}
        />
      ) : filteredReports.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#1c212d] p-12 text-center text-[#9EACB9]">
          <BookOpen className="mx-auto size-10 text-[#64748B] mb-3" />
          <p className="text-base font-semibold text-white">Không tìm thấy báo cáo phù hợp</p>
          <p className="text-xs text-[#9EACB9] mt-1">
            Vui lòng thử từ khóa tìm kiếm hoặc bộ lọc khác.
          </p>
          {(searchQuery.trim() !== '' || tierFilter !== 'all' || !primaryOnly) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* ──── DẠNG LƯỚI THẺ (GRID NÂNG CẤP) ──── */
        <div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(isVip ? filteredReports : filteredReports.slice(0, 6)).map((report, idx) => {
              const bd = getActiveBreakdown(report)
              const isPinned = compareSlugs.includes(report.slug)
              const docCount = report.ticker ? tickerDocCountMap.get(report.ticker) ?? 1 : 1
              const buy200 = bd?.buyPrice200
              const px = report.currentPrice
              const belowBuy200 = buy200 != null && px != null && px <= buy200

              return (
                <div
                  key={`${report.slug}-${idx}`}
                  className={cn(
                    'group relative flex flex-col justify-between rounded-xl border bg-[#212631] p-4 sm:p-5 transition-all duration-200 hover:bg-[#252b38] hover:shadow-[0_8px_30px_rgba(0,0,0,0.3)]',
                    isPinned
                      ? 'border-emerald-500/60 ring-1 ring-emerald-500/30'
                      : 'border-white/8 hover:border-emerald-500/40'
                  )}
                >
                  <div>
                    {/* Header card: Ticker, Period & Score Badge */}
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-base font-black text-white group-hover:text-emerald-400 transition-colors">
                          {report.ticker || 'CHUYÊN ĐỀ'}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-[#9EACB9]">
                          {report.reportPeriod || report.date}
                        </span>
                        {primaryOnly && docCount > 1 && (
                          <span
                            className="rounded bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-cyan-300"
                            title={`Mã này có ${docCount} tài liệu (tắt lọc "Mỗi mã 1 bản mới" để xem cả bản cũ)`}
                          >
                            {docCount} bản
                          </span>
                        )}
                      </div>

                      <div>{renderScoreBadge(report, false)}</div>
                    </div>

                    {/* Title */}
                    <h3 className="text-sm font-bold text-[#F0F3F6] line-clamp-1 group-hover:text-white transition-colors mb-2">
                      {sanitizeReportTitle(report.title)}
                    </h3>

                    {/* Thanh bóc tách 3 động cơ + Sparkline (cho VIP) */}
                    {isVip && bd ? (
                      <div className="rounded-lg border border-white/6 bg-[#181c26] p-2.5 mb-3 space-y-2">
                        {/* 3 động cơ mini */}
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          <div className="rounded bg-emerald-500/8 px-1.5 py-1">
                            <div className="text-[9px] text-[#9EACB9]">Cổ tức Y_div</div>
                            <div className="font-mono text-xs font-bold text-emerald-300">
                              {bd.yDivPct.toFixed(1)}%
                            </div>
                          </div>
                          <div className="rounded bg-sky-500/8 px-1.5 py-1">
                            <div className="text-[9px] text-[#9EACB9]">Tái ĐT (×K)</div>
                            <div className="font-mono text-xs font-bold text-sky-300">
                              {bd.reinvestPct.toFixed(1)}%
                            </div>
                          </div>
                          <div className="rounded bg-amber-500/8 px-1.5 py-1">
                            <div className="text-[9px] text-[#9EACB9]">SOTP (×G={bd.gScore})</div>
                            <div className="font-mono text-xs font-bold text-amber-300">
                              +{bd.rSotpPct.toFixed(1)}%
                            </div>
                          </div>
                        </div>

                        {/* Hàng Phòng thủ + SOTP Upside + Sparkline */}
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5 text-[11px]">
                          <div className="space-y-0.5">
                            <div className="text-[#9EACB9]">
                              Phòng thủ C1:{' '}
                              <b className="font-mono text-cyan-300">
                                {bd.defensiveScore.toFixed(1)}đ
                              </b>
                            </div>
                            <div className="text-[#9EACB9]">
                              {bd.modelVersion === 'v3' || bd.modelVersion === 'v2.5' || bd.modelVersion === 'v2' ? 'Mục tiêu 5N ' : 'SOTP '}
                              <b className="font-mono text-white">
                                {(bd.fv5PerShare ?? report.scoringParams?.sotpPerShare)?.toFixed(1)}k
                              </b>
                              {bd.sotpUpsidePct != null && (
                                <span
                                  className={cn(
                                    'ml-1 font-mono font-semibold',
                                    bd.sotpUpsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  )}
                                >
                                  ({bd.sotpUpsidePct > 0 ? '+' : ''}
                                  {bd.sotpUpsidePct.toFixed(0)}%)
                                </span>
                              )}
                            </div>
                            {bd.modelVersion === 'v3' && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="rounded bg-cyan-500/20 border border-cyan-500/35 px-1.5 py-0.2 font-mono font-bold text-cyan-300">
                                  V3.0 · G {bd.gScore.toFixed(2)}
                                </span>
                                {bd.buyPrice140 != null && (
                                  <span className="font-mono text-emerald-300/90" title="Giá mua tối đa đạt chuẩn 140đ sau G-Score">
                                    Mua ≤ {bd.buyPrice140.toFixed(1)}k
                                  </span>
                                )}
                                {bd.maxDownsidePct != null && (
                                  <span className="font-mono text-rose-300/90" title="Bear Case Floor ngắn hạn">
                                    Sàn {bd.bearFloorPrice?.toFixed(1)}k ({bd.maxDownsidePct.toFixed(0)}%)
                                  </span>
                                )}
                              </div>
                            )}
                            {(bd.modelVersion === 'v2.5' || bd.modelVersion === 'v2') && bd.qgGrade && (
                              <div className="flex items-center gap-1.5 text-[10px]">
                                <span className="rounded bg-emerald-500/20 border border-emerald-500/35 px-1.5 py-0.2 font-mono font-bold text-emerald-300">
                                  {bd.modelVersion.toUpperCase()} · Hạng {bd.qgGrade}
                                  {bd.qgScore != null ? ` (${bd.qgScore.toFixed(1)})` : ''}
                                </span>
                                {bd.maxDownsidePct != null && (
                                  <span className="font-mono text-rose-300/90" title="Bear Case Floor ngắn hạn">
                                    Sàn {bd.bearFloorPrice?.toFixed(1)}k ({bd.maxDownsidePct.toFixed(0)}%)
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <ScoreSparkline
                            points={report.recentScoreHistory}
                            width={104}
                            height={30}
                          />
                        </div>

                        {/* Nhãn cập nhật sự kiện mới nhất (nếu có) */}
                        {report.latestUpdate && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-purple-500/25 bg-purple-500/10 px-2 py-1 text-[10.5px]">
                            <span className="truncate text-purple-200 font-medium">
                              ⚡ {report.latestUpdate.date.slice(0, 5)}: {report.latestUpdate.title}
                            </span>
                            <span
                              className={cn(
                                'shrink-0 font-mono font-bold',
                                report.latestUpdate.fundamentalDelta >= 0
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              )}
                            >
                              {report.latestUpdate.fundamentalDelta > 0 ? '+' : ''}
                              {report.latestUpdate.fundamentalDelta.toFixed(1)}đ
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-[#9EACB9] line-clamp-3 mb-3">
                        {report.summary ? (
                          isVip ? (
                            report.summary
                          ) : (
                            <>
                              <span>{report.summary.slice(0, 110)}... </span>
                              <span className="text-amber-400 font-bold inline-flex items-center gap-0.5 ml-0.5">
                                [👑 Mở khóa VIP]
                              </span>
                            </>
                          )
                        ) : (
                          'Báo cáo phân tích chuyên sâu 5 trụ cột và định giá.'
                        )}
                      </p>
                    )}
                  </div>

                  {/* Bottom footer: Price, Buy Target & Action Buttons */}
                  <div className="pt-2.5 border-t border-white/5 flex flex-col gap-2 mt-auto">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <div className="text-[#9EACB9] flex items-center gap-1.5 flex-wrap">
                          <span>Giá hôm nay:</span>
                          <b className="font-mono text-emerald-400">
                            {report.currentPrice ? `${report.currentPrice.toFixed(2)}k` : '—'}
                          </b>
                          {report.priceChangePct1D != null && report.priceChangePct1D !== 0 && (
                            <span
                              className={cn(
                                'font-mono text-[10px] font-bold',
                                report.priceChangePct1D > 0 ? 'text-emerald-400' : 'text-rose-400'
                              )}
                            >
                              {report.priceChangePct1D > 0 ? '+' : ''}
                              {report.priceChangePct1D.toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#64748B] flex items-center gap-2 flex-wrap">
                          {report.price != null && (
                            <span>
                              Lúc NC: <span className="font-mono">{report.price.toFixed(1)}k</span>
                              {(report.score != null || report.hasScore) && (
                                <span>
                                  {' '}
                                  ({isVip && report.score != null ? `${report.score.toFixed(1)}đ` : '🔒 ???'})
                                </span>
                              )}
                            </span>
                          )}
                          {isVip && buy200 && (
                            <span
                              className={cn(
                                'font-mono text-[10px] px-1.5 py-0.2 rounded',
                                belowBuy200
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-white/5 text-[#9EACB9]'
                              )}
                              title="Mức giá tối đa để cổ phiếu đạt mốc Siêu Hấp Dẫn (≥200 điểm)"
                            >
                              200đ ≤ {buy200.toFixed(1)}k
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isVip && report.scoringParams && (
                          <button
                            type="button"
                            onClick={() => handleToggleCompare(report.slug)}
                            className={cn(
                              'rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors border cursor-pointer',
                              isPinned
                                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                : 'bg-white/5 hover:bg-white/10 border-white/10 text-[#9EACB9] hover:text-white'
                            )}
                            title={isPinned ? 'Bỏ khỏi danh sách so sánh' : 'Thêm vào so sánh biểu đồ'}
                          >
                            <Scale className="size-3.5" />
                          </button>
                        )}

                        {report.ticker && report.ticker !== 'MACRO' && (
                          <WatchlistStarButton
                            ticker={report.ticker}
                            size="sm"
                            className="rounded-lg px-2 py-1.5"
                          />
                        )}

                        {report.ticker && report.ticker !== 'MACRO' && (
                          <Link
                            href={`/stock/${report.ticker.toUpperCase()}`}
                            className="rounded-lg bg-white/5 hover:bg-white/10 px-2 py-1.5 text-xs text-[#9EACB9] hover:text-white transition-colors"
                            title="Xem hồ sơ tài chính 16 năm"
                          >
                            Hồ sơ
                          </Link>
                        )}

                        {(() => {
                          const isMacro = (report.ticker || '').toUpperCase() === 'MACRO'
                          const canReadFree = isVip || isMacro
                          return (
                            <button
                              onClick={() => {
                                if (!canReadFree) {
                                  setVipModalConfig({
                                    title: `Mở Khóa Báo Cáo Nghiên Cứu Chuyên Sâu ${report.ticker || ''} (VIP)`,
                                    subtitle: `Khám phá 5 trụ cột forensic, rà soát nợ vay, điểm số định giá cập nhật theo ngày và khuyến nghị Mua/Bán của ${report.ticker || 'cổ phiếu'}.`,
                                  })
                                  setVipModalOpen(true)
                                  return
                                }
                                handleOpenReport(report.slug)
                              }}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer',
                                canReadFree
                                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                  : 'bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:brightness-110 text-black font-black shadow-amber-500/20'
                              )}
                            >
                              {canReadFree ? <BookOpen className="size-3.5" /> : <Crown className="size-3.5" />}
                              <span>{isVip ? 'Đọc' : isMacro ? 'Đọc miễn phí' : 'VIP'}</span>
                            </button>
                          )
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {!isVip && filteredReports.length > 6 && (
            <VipGateBanner
              total={filteredReports.length}
              onUpgrade={() => {
                setVipModalConfig({
                  title: 'Mở Khóa Toàn Bộ Kho Nghiên Cứu Chuyên Sâu AI (VIP)',
                  subtitle:
                    'Nâng cấp Hội viên VIP để mở khóa 100% báo cáo, điểm định giá lãi kép cập nhật hàng ngày và công cụ so sánh cổ phiếu.',
                })
                setVipModalOpen(true)
              }}
            />
          )}
        </div>
      ) : (
        /* ──── DẠNG BẢNG XẾP HẠNG & SO SÁNH THEO NGÀY (TABLE) ──── */
        <div>
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#1d222e] shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-[#151923] text-left text-[11px] font-semibold text-[#9EACB9] uppercase tracking-wider">
                    <th className="sticky left-0 z-20 bg-[#151923] px-3 py-3 text-center w-11 min-w-[44px]">#</th>
                    <th className="sticky left-[44px] z-20 bg-[#151923] px-3 py-3 min-w-[116px] shadow-[2px_0_6px_rgba(0,0,0,0.35)]">Mã CK</th>
                    <th className="px-3 py-3">
                      {priceMode === 'current' ? 'Điểm Hôm Nay (C2)' : 'Điểm Lúc NC'}
                    </th>
                    <th className="px-3 py-3 text-right">Đổi 1P</th>
                    <th className="px-3 py-3 text-right">Đổi Từ NC</th>
                    <th className="px-3 py-3 text-right">Phòng Thủ C1</th>
                    <th className="px-3 py-3 text-center">3 Động Cơ (Y_div / TĐ / SOTP)</th>
                    <th className="px-3 py-3 text-right">Giá Hôm Nay</th>
                    <th className="px-3 py-3 text-right">Giá NC</th>
                    <th className="px-3 py-3 text-right">SOTP / FV5</th>
                    <th className="px-3 py-3 text-right">Giá ≥200đ</th>
                    <th className="px-3 py-3 text-center">Xu Hướng 35P</th>
                    <th className="px-3 py-3 text-right">100tr → 5N</th>
                    <th className="px-3 py-3 text-right">Xem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(isVip ? filteredReports : filteredReports.slice(0, 6)).map((report, idx) => {
                    const bd = getActiveBreakdown(report)
                    const isPinned = compareSlugs.includes(report.slug)
                    const buy200 = bd?.buyPrice200
                    const below200 =
                      buy200 != null && report.currentPrice != null && report.currentPrice <= buy200

                    return (
                      <tr
                        key={`${report.slug}-${idx}`}
                        className={cn(
                          'transition-colors hover:bg-white/[0.04]',
                          isPinned && 'bg-emerald-500/[0.06]'
                        )}
                      >
                        {/* Rank + Checkbox Compare (Sticky) */}
                        <td
                          className={cn(
                            'sticky left-0 z-10 px-3 py-3 text-center font-mono text-[#64748B]',
                            isPinned ? 'bg-[#1c2a28]' : 'bg-[#1d222e]'
                          )}
                        >
                          {isVip && report.scoringParams ? (
                            <button
                              type="button"
                              onClick={() => handleToggleCompare(report.slug)}
                              className={cn(
                                'inline-flex items-center justify-center size-6 rounded-md border text-[11px] font-bold transition-colors cursor-pointer',
                                isPinned
                                  ? 'bg-emerald-600 border-emerald-400 text-white'
                                  : 'bg-white/5 border-white/10 text-[#9EACB9] hover:border-emerald-400'
                              )}
                              title="Chọn mã này để so sánh trên biểu đồ"
                            >
                              {isPinned ? <Check className="size-3.5" /> : idx + 1}
                            </button>
                          ) : (
                            idx + 1
                          )}
                        </td>

                        {/* Ticker & Period (Sticky) */}
                        <td
                          className={cn(
                            'sticky left-[44px] z-10 px-3 py-3 shadow-[2px_0_6px_rgba(0,0,0,0.35)]',
                            isPinned ? 'bg-[#1c2a28]' : 'bg-[#1d222e]'
                          )}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-sm font-black text-white">
                              {report.ticker || '—'}
                            </span>
                            {report.reportPeriod && (
                              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9.5px] text-[#9EACB9]">
                                {report.reportPeriod}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#64748B] truncate max-w-[130px]">
                            {report.date}
                          </div>
                        </td>

                        {/* Điểm hiện tại */}
                        <td className="px-3 py-3">{renderScoreBadge(report, true)}</td>

                        {/* Đổi 1 phiên */}
                        <td className="px-3 py-3 text-right font-mono font-bold">
                          {!isVip ? (
                            <span className="text-[#64748B]">🔒</span>
                          ) : report.dailyScoreDelta != null && Math.abs(report.dailyScoreDelta) >= 0.1 ? (
                            <span
                              className={
                                report.dailyScoreDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                              }
                            >
                              {report.dailyScoreDelta > 0 ? '+' : ''}
                              {report.dailyScoreDelta.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">0.0</span>
                          )}
                        </td>

                        {/* Đổi từ lúc NC */}
                        <td className="px-3 py-3 text-right font-mono font-bold">
                          {!isVip ? (
                            <span className="text-[#64748B]">🔒</span>
                          ) : report.scoreDelta != null ? (
                            <span
                              className={
                                report.scoreDelta > 0
                                  ? 'text-emerald-400'
                                  : report.scoreDelta < 0
                                    ? 'text-amber-400'
                                    : 'text-[#64748B]'
                              }
                            >
                              {report.scoreDelta > 0 ? '+' : ''}
                              {report.scoreDelta.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">—</span>
                          )}
                        </td>

                        {/* Phòng thủ Cấp 1 */}
                        <td className="px-3 py-3 text-right font-mono font-bold text-cyan-300">
                          {!isVip ? '🔒' : bd ? `${bd.defensiveScore.toFixed(1)}đ` : '—'}
                        </td>

                        {/* 3 Động cơ */}
                        <td className="px-3 py-3 text-center font-mono text-[11px]">
                          {!isVip ? (
                            <span className="text-[#64748B]">🔒 VIP</span>
                          ) : bd ? (
                            <div className="inline-flex items-center gap-1">
                              <span className="text-emerald-300" title="Cổ tức tiền mặt Y_div">
                                {bd.yDivPct.toFixed(1)}%
                              </span>
                              <span className="text-white/20">/</span>
                              <span className="text-sky-300" title="Tái đầu tư Y_ret × K_ROIC">
                                {bd.reinvestPct.toFixed(1)}%
                              </span>
                              <span className="text-white/20">/</span>
                              <span className="text-amber-300" title="Thưởng tài sản R_SOTP">
                                +{bd.rSotpPct.toFixed(1)}%
                              </span>
                              <span className="text-[9.5px] text-purple-300 ml-0.5" title="Hệ số G-Score">
                                (G{bd.gScore})
                              </span>
                            </div>
                          ) : (
                            <span className="text-[#64748B]">—</span>
                          )}
                        </td>

                        {/* Giá hôm nay + % 1D */}
                        <td className="px-3 py-3 text-right font-mono">
                          <div className="font-bold text-white">
                            {report.currentPrice ? `${report.currentPrice.toFixed(2)}k` : '—'}
                          </div>
                          {report.priceChangePct1D != null && (
                            <div
                              className={cn(
                                'text-[10px] font-semibold',
                                report.priceChangePct1D > 0
                                  ? 'text-emerald-400'
                                  : report.priceChangePct1D < 0
                                    ? 'text-rose-400'
                                    : 'text-[#64748B]'
                              )}
                            >
                              {report.priceChangePct1D > 0 ? '+' : ''}
                              {report.priceChangePct1D.toFixed(2)}%
                            </div>
                          )}
                        </td>

                        {/* Giá NC */}
                        <td className="px-3 py-3 text-right font-mono text-[#9EACB9]">
                          <div>{report.price ? `${report.price.toFixed(1)}k` : '—'}</div>
                          {report.priceChangePctFromResearch != null && (
                            <div
                              className={cn(
                                'text-[10px]',
                                report.priceChangePctFromResearch <= 0
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              )}
                            >
                              {report.priceChangePctFromResearch > 0 ? '+' : ''}
                              {report.priceChangePctFromResearch.toFixed(1)}%
                            </div>
                          )}
                        </td>

                        {/* SOTP / Mục tiêu 5N FV5 & Upside */}
                        <td className="px-3 py-3 text-right font-mono">
                          {!isVip ? (
                            <span className="text-[#64748B]">🔒</span>
                          ) : bd?.fv5PerShare != null || report.scoringParams?.sotpPerShare != null ? (
                            <>
                              <div className="text-white font-semibold">
                                {(bd?.fv5PerShare ?? report.scoringParams?.sotpPerShare ?? 0).toFixed(1)}k
                              </div>
                              {bd?.sotpUpsidePct != null && (
                                <div
                                  className={cn(
                                    'text-[10px] font-bold',
                                    bd.sotpUpsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  )}
                                >
                                  {bd.sotpUpsidePct > 0 ? '+' : ''}
                                  {bd.sotpUpsidePct.toFixed(0)}%
                                </div>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>

                        {/* Ngưỡng giá mua ≥200đ */}
                        <td className="px-3 py-3 text-right font-mono">
                          {!isVip ? (
                            <span className="text-[#64748B]">🔒</span>
                          ) : buy200 ? (
                            <span
                              className={cn(
                                'inline-block rounded px-1.5 py-0.5 font-bold',
                                below200
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'text-[#9EACB9]'
                              )}
                            >
                              ≤{buy200.toFixed(1)}k
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>

                        {/* Sparkline xu hướng 35 phiên */}
                        <td className="px-3 py-3 text-center">
                          {isVip ? (
                            <ScoreSparkline
                              points={report.recentScoreHistory}
                              width={96}
                              height={28}
                            />
                          ) : (
                            <span className="text-[#64748B]">🔒</span>
                          )}
                        </td>

                        {/* 100tr -> 5 năm */}
                        <td className="px-3 py-3 text-right font-mono font-bold text-emerald-300">
                          {!isVip ? '🔒' : bd ? `${bd.compound100m5Y.toFixed(0)}tr` : '—'}
                        </td>

                        {/* Action */}
                        <td className="px-3 py-3 text-right">
                          {(() => {
                            const isMacro = (report.ticker || '').toUpperCase() === 'MACRO'
                            const canReadFree = isVip || isMacro
                            return (
                              <button
                                onClick={() => {
                                  if (!canReadFree) {
                                    setVipModalConfig({
                                      title: `Mở Khóa Báo Cáo ${report.ticker || ''} (VIP)`,
                                      subtitle: `Đọc toàn văn báo cáo 5 trụ cột và bảng định giá chi tiết của ${report.ticker || 'cổ phiếu'}.`,
                                    })
                                    setVipModalOpen(true)
                                    return
                                  }
                                  handleOpenReport(report.slug)
                                }}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all cursor-pointer',
                                  canReadFree
                                    ? 'bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/30 hover:border-transparent text-emerald-400 hover:text-white'
                                    : 'bg-amber-500/20 hover:bg-amber-500 border border-amber-500/30 text-amber-400 hover:text-black font-bold'
                                )}
                              >
                                {canReadFree ? <BookOpen className="size-3" /> : <Crown className="size-3" />}
                                <span>{isVip ? 'Đọc' : isMacro ? 'Miễn phí' : 'VIP'}</span>
                              </button>
                            )
                          })()}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {!isVip && filteredReports.length > 6 && (
            <VipGateBanner
              total={filteredReports.length}
              onUpgrade={() => {
                setVipModalConfig({
                  title: 'Mở Khóa Toàn Bộ Bảng Xếp Hạng & So Sánh (VIP)',
                  subtitle:
                    'Nâng cấp Hội viên VIP để mở khóa 100% bảng đối chiếu điểm định giá cập nhật hàng ngày.',
                })
                setVipModalOpen(true)
              }}
            />
          )}
        </div>
      )}

      {/* ═══ FLOATING COMPARE BAR KHI ĐÃ GHIM MÃ ═══ */}
      {isVip && compareSlugs.length > 0 && viewMode !== 'compare' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-wrap items-center gap-2.5 rounded-2xl border border-emerald-500/40 bg-[#141925]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Scale className="size-4 text-emerald-400" />
            <span>Đã chọn {compareSlugs.length}/6 mã:</span>
          </div>
          <div className="flex items-center gap-1.5">
            {compareSlugs.map((slug) => {
              const r = reports.find((x) => x.slug === slug)
              return (
                <span
                  key={slug}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-xs font-mono font-bold text-emerald-300"
                >
                  {r?.ticker || slug}
                  <button
                    type="button"
                    onClick={() => handleToggleCompare(slug)}
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => setViewMode('compare')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-md cursor-pointer"
          >
            <LineChart className="size-3.5" />
            <span>So sánh biểu đồ ngay</span>
          </button>
          <button
            type="button"
            onClick={() => setCompareSlugs([])}
            className="text-xs text-[#9EACB9] hover:text-white cursor-pointer"
          >
            Xóa
          </button>
        </div>
      )}

      {/* ═══ 4. FULLSCREEN / MODAL READER (KÈM MÔ PHỎNG GIÁ & G-SCORE TRỰC TIẾP) ═══ */}
      {selectedSlug && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal()
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="relative flex flex-col w-full max-w-5xl h-[92vh] rounded-2xl border border-white/15 bg-[#171a23] shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#1a1e29] px-6 py-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  {detailData?.ticker && (
                    <span className="rounded bg-emerald-500/20 text-emerald-400 px-2 py-0.5 text-xs font-black font-mono border border-emerald-500/30">
                      {detailData.ticker}
                    </span>
                  )}
                  {detailData?.currentScore != null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-bold text-emerald-300 border border-emerald-500/30">
                      <span>Điểm Hôm Nay: {detailData.currentScore.toFixed(1)}đ</span>
                      {detailData.dailyScoreDelta != null &&
                        Math.abs(detailData.dailyScoreDelta) >= 0.1 && (
                          <span
                            className={cn(
                              'text-[10px] font-mono',
                              detailData.dailyScoreDelta > 0
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            )}
                          >
                            (1P: {detailData.dailyScoreDelta > 0 ? '+' : ''}
                            {detailData.dailyScoreDelta.toFixed(1)})
                          </span>
                        )}
                    </span>
                  )}

                  {detailData?.currentPrice != null && (
                    <span className="text-xs text-[#9EACB9]">
                      Giá TT ({detailData.priceTradingDate || 'mới nhất'}):{' '}
                      <b className="text-emerald-400 font-mono">
                        {detailData.currentPrice.toFixed(2)}k
                      </b>
                    </span>
                  )}

                  {detailData?.price != null && (
                    <span className="text-xs text-[#9EACB9]">
                      · Lúc NC:{' '}
                      <b className="text-white font-mono">{detailData.price.toFixed(1)}k</b>
                      {detailData.score != null && (
                        <span className="text-[#64748B] font-mono">
                          {' '}
                          ({detailData.score.toFixed(1)}đ)
                        </span>
                      )}
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-white truncate">
                  {detailData?.displayTitle || detailData?.title || 'Đang tải báo cáo...'}
                </h2>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {detailData?.slug && (
                  <Link
                    href={`/nghien-cuu-ai/${encodeURIComponent(detailData.slug)}`}
                    target="_blank"
                    className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs text-[#9EACB9] hover:text-white transition-colors border border-white/10"
                    title="Mở báo cáo ở trang độc lập để chia sẻ hoặc lưu đường dẫn"
                  >
                    <span>Trang riêng</span>
                    <ExternalLink className="size-3" />
                  </Link>
                )}

                {detailData?.ticker && detailData.ticker !== 'MACRO' && (
                  <Link
                    href={`/stock/${detailData.ticker.toUpperCase()}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs text-[#9EACB9] hover:text-white transition-colors border border-white/10"
                  >
                    <span>Hồ sơ {detailData.ticker.toUpperCase()}</span>
                    <ExternalLink className="size-3" />
                  </Link>
                )}

                <Link
                  href="/ket-noi-mcp"
                  target="_blank"
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors border bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border-sky-500/30"
                  title="Kết nối MCP để phân tích báo cáo này cùng AI (Claude, ChatGPT, Gemini)"
                >
                  <Sparkles className="size-3.5" />
                  <span>Phân tích qua MCP</span>
                </Link>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="rounded-lg bg-white/10 hover:bg-rose-600/80 p-1.5 text-white transition-colors cursor-pointer"
                  title="Đóng cửa sổ (Esc)"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 text-[#F0F3F6] custom-scrollbar">
              {loadingDetail ? (
                <div className="flex flex-col items-center justify-center py-24 space-y-3">
                  <div className="size-8 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
                  <p className="text-sm text-[#9EACB9]">Đang tải toàn văn báo cáo nghiên cứu AI...</p>
                </div>
              ) : detailData ? (
                <article className="max-w-4xl mx-auto space-y-6">
                  {/* BẢNG TÍNH ĐIỂM LIVE + GIẢ LẬP GIÁ / G-SCORE */}
                  {isVip && detailData.scoringParams && modalSimBreakdown && (() => {
                    const isV3 = detailData.scoringParams.modelVersion === 'v3'
                    const isExitModel =
                      isV3 ||
                      detailData.scoringParams.modelVersion === 'v2.5' ||
                      detailData.scoringParams.modelVersion === 'v2'
                    const targetRefVal =
                      modalSimBreakdown.fv5PerShare ?? detailData.scoringParams.sotpPerShare ?? 0
                    const activeG = simGScore ?? detailData.scoringParams.gScore
                    return (
                      <div className="rounded-2xl border border-emerald-500/25 bg-[#121722] p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                            <Sliders className="size-4" />
                            <span>
                              BÓC TÁCH ĐIỂM THEO GIÁ &amp; GIẢ LẬP KỊCH BẢN (WHAT-IF)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSimPrice(detailData.currentPrice ?? detailData.price)
                              setSimGScore(detailData.scoringParams!.gScore)
                            }}
                            className="text-[11px] text-[#9EACB9] hover:text-white underline cursor-pointer"
                          >
                            Về giá hôm nay ({(detailData.currentPrice ?? detailData.price)?.toFixed(2)}k)
                          </button>
                        </div>

                        {/* Thanh kéo Thị giá & G-Score */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#9EACB9]">Thị giá giả lập (k₫/cp):</span>
                              <span className="font-mono font-black text-emerald-400">
                                {(simPrice ?? detailData.currentPrice ?? detailData.price ?? 0).toFixed(2)}k
                              </span>
                            </div>
                            <input
                              type="range"
                              min={Math.max(
                                1,
                                Math.round(((detailData.currentPrice ?? detailData.price ?? 10) * 0.5) * 10) / 10
                              )}
                              max={
                                Math.round(
                                  Math.max(
                                    (detailData.currentPrice ?? detailData.price ?? 10) * 1.8,
                                    targetRefVal * 1.15
                                  ) * 10
                                ) / 10
                              }
                              step={0.1}
                              value={simPrice ?? detailData.currentPrice ?? detailData.price ?? 10}
                              onChange={(e) => setSimPrice(parseFloat(e.target.value))}
                              className="w-full accent-emerald-500 cursor-pointer"
                            />
                          </div>

                          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#9EACB9]">Hệ số Quản trị G-Score:</span>
                              <span className="font-mono font-black text-purple-300">
                                ×{activeG.toFixed(2)}{' '}
                                <span className="text-[10px] font-normal text-[#64748B]">
                                  (gốc: {detailData.scoringParams.gScore})
                                </span>
                              </span>
                            </div>
                            <input
                              type="range"
                              min={isV3 ? 0 : 0.5}
                              max={isV3 ? 1.0 : 1.2}
                              step={0.01}
                              value={activeG}
                              onChange={(e) => setSimGScore(parseFloat(e.target.value))}
                              className="w-full accent-purple-500 cursor-pointer"
                            />
                            {isV3 && (
                              <div className="flex items-center justify-end gap-1 pt-0.5">
                                {[0, 0.7, 0.85, 1.0].map((tier) => (
                                  <button
                                    key={tier}
                                    type="button"
                                    onClick={() => setSimGScore(tier)}
                                    className={cn(
                                      'rounded px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer transition-colors',
                                      Math.abs(activeG - tier) < 0.005
                                        ? 'bg-purple-500/30 border-purple-400 text-white font-bold'
                                        : 'bg-white/5 border-white/10 text-[#9EACB9] hover:text-white'
                                    )}
                                  >
                                    {tier.toFixed(2)}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 6 ô kết quả live */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center">
                          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5">
                            <div className="text-[10px] text-emerald-300">Điểm Cấp 2</div>
                            <div className="font-mono text-lg font-black text-emerald-400">
                              {modalSimBreakdown.score.toFixed(1)}đ
                            </div>
                            <div className="text-[9.5px] text-[#9EACB9]">
                              {modalSimBreakdown.classification}
                            </div>
                          </div>
                          <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/25 p-2.5">
                            <div className="text-[10px] text-cyan-300">Phòng Thủ C1</div>
                            <div className="font-mono text-lg font-black text-cyan-300">
                              {modalSimBreakdown.defensiveScore.toFixed(1)}đ
                            </div>
                            <div className="text-[9.5px] text-[#9EACB9]">
                              {isExitModel ? 'Lõi Core Only' : '0đ SOTP'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-2.5">
                            <div className="text-[10px] text-[#9EACB9]">Cổ tức Y_div</div>
                            <div className="font-mono text-base font-bold text-white">
                              {modalSimBreakdown.yDivPct.toFixed(2)}%
                            </div>
                            <div className="text-[9.5px] text-[#64748B]">
                              {(detailData.scoringParams.dividendPerShare ?? 0).toFixed(2)}k/cp
                            </div>
                          </div>
                          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-2.5">
                            <div className="text-[10px] text-[#9EACB9]">Tái ĐT (×K)</div>
                            <div className="font-mono text-base font-bold text-sky-300">
                              {modalSimBreakdown.reinvestPct.toFixed(2)}%
                            </div>
                            <div className="text-[9.5px] text-[#64748B]">
                              K={detailData.scoringParams.kRoic ?? '—'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-2.5">
                            <div className="text-[10px] text-[#9EACB9]">
                              {isExitModel ? 'Mục tiêu 5N (FV5)' : 'Thưởng SOTP'}
                            </div>
                            <div className="font-mono text-base font-bold text-amber-300">
                              +{modalSimBreakdown.rSotpPct.toFixed(2)}%
                            </div>
                            <div className="text-[9.5px] text-[#64748B]">
                              {isExitModel ? 'FV5 ' : 'SOTP '}
                              {targetRefVal.toFixed(1)}k
                            </div>
                          </div>
                          <div className="rounded-xl bg-purple-500/10 border border-purple-500/25 p-2.5">
                            <div className="text-[10px] text-purple-300">
                              {isV3 ? 'Giá ≥140đ' : 'Giá ≥200đ'}
                            </div>
                            <div className="font-mono text-base font-bold text-purple-200">
                              {isV3
                                ? modalSimBreakdown.buyPrice140
                                  ? `≤${modalSimBreakdown.buyPrice140.toFixed(1)}k`
                                  : '—'
                                : modalSimBreakdown.buyPrice200
                                  ? `≤${modalSimBreakdown.buyPrice200.toFixed(1)}k`
                                  : '—'}
                            </div>
                            <div className="text-[9.5px] text-[#9EACB9]">
                              5N: {modalSimBreakdown.compound100m5Y.toFixed(0)}tr
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })()}

                  {/* Nhật ký cập nhật tin mới & quá trình thay đổi điểm (VIP) */}
                  {isVip && detailData.updateEvents && detailData.updateEvents.length > 0 && (
                    <ScoreUpdateTimeline report={detailData} />
                  )}

                  {/* Summary Callout */}
                  {detailData.summary && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5 text-xs sm:text-sm leading-relaxed text-emerald-200 shadow-xs">
                      <div className="flex items-center gap-2 text-emerald-400 font-bold mb-1.5 text-sm">
                        <Sparkles className="size-4" />
                        <span>TÓM TẮT ĐỊNH GIÁ &amp; LUẬN ĐIỂM CỐT LÕI:</span>
                      </div>
                      <p className="text-slate-200 leading-relaxed">{detailData.summary}</p>
                    </div>
                  )}

                  {/* HTML Markdown Content (MACRO phương pháp luận mở miễn phí cho mọi khách) */}
                  {(detailData.ticker || '').toUpperCase() === 'MACRO' ? (
                    <div
                      className="prose prose-invert max-w-none text-xs sm:text-sm leading-relaxed space-y-4 font-sans text-slate-200 [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-white [&_h1]:border-b [&_h1]:border-white/10 [&_h1]:pb-3 [&_h1]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-6 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-emerald-400 [&_h3]:mt-5 [&_strong]:text-white [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-1"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(detailData.contentHtml) }}
                    />
                  ) : (
                    <AuthGate
                      isLoggedIn={isLoggedIn}
                      isVip={isVip}
                      requiredTier="vip"
                      variant="blur"
                      blurHeight={280}
                      title={`Mở khóa Toàn Bộ Nghiên Cứu Chuyên Sâu ${detailData.ticker || ''} (VIP)`}
                      subtitle="Báo cáo phân tích chuyên sâu 5 trụ cột và mô hình định giá độc quyền bởi AI dành riêng cho Hội viên VIP (từ 95.000 đ/tháng)."
                      features={[
                        'Bóc tách chi tiết định giá tài sản ngầm, chiết khấu dòng tiền & mô hình RNAV',
                        'Toàn bộ bảng số liệu dự phóng tài chính 3-5 năm & kịch bản rủi ro',
                        'Hệ điểm 3 động cơ tự động cập nhật theo thị giá từng ngày',
                      ]}
                      ctaText="👑 Nâng cấp VIP để đọc toàn bộ"
                    >
                      <ProtectedReportContent documentLabel="báo cáo Nghiên cứu AI">
                        <div
                          className="prose prose-invert max-w-none text-xs sm:text-sm leading-relaxed space-y-4 font-sans text-slate-200 [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-white [&_h1]:border-b [&_h1]:border-white/10 [&_h1]:pb-3 [&_h1]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-6 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-emerald-400 [&_h3]:mt-5 [&_strong]:text-white [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-1"
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(detailData.contentHtml) }}
                        />
                      </ProtectedReportContent>
                    </AuthGate>
                  )}
                </article>
              ) : (
                <div className="py-16 max-w-lg mx-auto text-center space-y-3">
                  <ShieldAlert className="mx-auto size-10 text-amber-400" />
                  <p className="text-sm font-semibold text-white">
                    {detailError || 'Không thể tải nội dung báo cáo này.'}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-white/10 bg-[#161a23] px-6 py-3 text-xs text-[#9EACB9] shrink-0">
              <div>
                Nguồn: <b className="text-white font-mono">{detailData?.filename || 'Word document'}</b>{' '}
                · Hệ thống Nghiên cứu chuyên sâu AI
              </div>
              <button
                onClick={handleCloseModal}
                className="rounded-lg bg-white/10 hover:bg-white/20 text-white px-4 py-1 text-xs font-semibold transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal nâng cấp VIP */}
      <VipUpgradeModal
        open={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        title={vipModalConfig.title || 'Mở Khóa Toàn Bộ Nghiên Cứu Chuyên Sâu AI (VIP)'}
        subtitle={
          vipModalConfig.subtitle ||
          'Nâng cấp gói Hội viên VIP để mở khóa toàn bộ luận điểm phân tích, mô hình định giá độc quyền và biểu đồ điểm số theo ngày.'
        }
      />
    </div>
  )
}

function VipGateBanner({ total, onUpgrade }: { total: number; onUpgrade: () => void }) {
  return (
    <div className="relative mt-6 overflow-hidden rounded-2xl border border-amber-500/35 bg-gradient-to-b from-[#1c1722] via-[#14121a] to-[#0f0e15] p-6 sm:p-10 text-center shadow-2xl">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 h-44 w-96 bg-amber-500/15 blur-3xl pointer-events-none rounded-full" />

      <div className="relative mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/25 to-amber-600/10 text-amber-300 shadow-xl shadow-amber-500/15">
        <Crown className="size-7 animate-pulse text-amber-300" />
      </div>

      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-bold text-amber-300 mb-3">
        <Sparkles className="size-3.5" />
        <span>BẢN XEM TRƯỚC HÉ LỘ · CÒN {total - 6} BÁO CÁO ĐANG KHÓA</span>
      </div>

      <h3 className="relative text-lg sm:text-2xl font-black tracking-tight text-white mb-2">
        Mở Khóa Toàn Bộ {total}+ Siêu Cổ Phiếu Nghiên Cứu Chuyên Sâu AI
      </h3>
      <p className="relative max-w-xl mx-auto text-xs sm:text-sm text-[#c4b5a5] leading-relaxed mb-6">
        Bạn đang xem 6 cổ phiếu mẫu. Nâng cấp Hội viên VIP (chỉ từ 95.000 đ/tháng) để mở khóa 100% điểm số định giá cập nhật hàng ngày, biểu đồ so sánh và khuyến nghị độc quyền.
      </p>

      <button
        type="button"
        onClick={onUpgrade}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 px-8 py-3 text-xs sm:text-sm font-black text-black shadow-xl shadow-amber-500/25 transition-all hover:brightness-110 active:scale-[0.99] cursor-pointer"
      >
        <Crown className="size-4 text-black" />
        <span>👑 NÂNG CẤP VIP ĐỂ XEM TOÀN BỘ ({total} BÁO CÁO)</span>
      </button>
    </div>
  )
}
