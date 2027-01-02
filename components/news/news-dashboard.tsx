'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { StockLink } from '@/components/stock-link'
import {
  Search,
  Bookmark,
  RefreshCw,
  X,
  ExternalLink,
  Star,
  Users,
  AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CorporateDisclosure } from '@/lib/disclosures'
import { getGuestWatchlist } from '@/lib/guest-watchlist'
import { useAuth } from '@/lib/use-auth'
import { getUserWatchlist } from '@/lib/watchlist-service'
import dynamic from 'next/dynamic'
import type { InsiderActionRecord } from '@/lib/insider-actions-service'
import { AuthGate } from '@/components/auth/AuthGate'

// Lazy load các tab phụ (BCTC, Giao dịch nội bộ) để giảm tải bundle trang chủ
const InsiderActionsView = dynamic(
  () => import('@/components/news/insider-actions-view').then((m) => m.InsiderActionsView),
  { ssr: false, loading: () => <div className="p-8 text-center text-xs text-muted-foreground animate-pulse">Đang tải giao dịch nội bộ...</div> }
)

export type NewsSnapshotItem = {
  id: string
  title: string
  link: string
  pubDate: string
  source: string
  ticker: string | null
  tickers?: string[]
  category: string
  summary?: string
  resolveId?: string
}

type ExtendedDisclosure = CorporateDisclosure & {
  resolveId?: string
}

function normalizeTitleKey(title: string): string {
  return (title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 90)
}

function parseSortableTime(dateStr: string): number {
  if (!dateStr) return 0
  const trimmed = dateStr.trim()
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const ms = Date.parse(trimmed.replace(' ', 'T') + '+07:00')
    if (!Number.isNaN(ms)) return ms
  }
  const ms = Date.parse(trimmed)
  return Number.isNaN(ms) ? 0 : ms
}

type TabType = 'cong-bo' | 'giao-dich-noi-bo' | 'all' | 'thi-truong' | 'co-phieu' | 'saved'

const DOC_TYPE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả loại văn bản' },
  { value: 'BCTC_SOAT_XET', label: 'BCTC & Soát xét' },
  { value: 'CO_TUC', label: 'Cổ tức & Quyền' },
  { value: 'GIAI_TRINH_KQKD', label: 'Giải trình KQKD' },
  { value: 'CANH_BAO_KIEM_SOAT', label: 'Cảnh báo & Kiểm soát' },
  { value: 'DHDCD', label: 'ĐHĐCĐ' },
  { value: 'NGHI_QUYET_HDQT', label: 'Nghị quyết HĐQT' },
  { value: 'GIAO_DICH_NOI_BO', label: 'Giao dịch nội bộ' },
] as const

function resolveTabFromQuery(rawTab: string | null | undefined, fallback: TabType): TabType {
  if (!rawTab) return fallback
  if (rawTab === 'cong-bo' || rawTab === 'tai-lieu') return 'cong-bo'
  if (rawTab === 'giao-dich-noi-bo' || rawTab === 'insider' || rawTab === 'noi-bo') return 'giao-dich-noi-bo'
  if (rawTab === 'all' || rawTab === 'thi-truong' || rawTab === 'co-phieu' || rawTab === 'saved') return rawTab
  return fallback
}

interface NewsDashboardProps {
  initialNews?: NewsSnapshotItem[]
  initialTrending?: { ticker: string; count: number }[]
  initialDisclosures?: CorporateDisclosure[]
  initialInsiderActions?: InsiderActionRecord[]
  stockPriceMap?: Record<string, { px: number | null; w1: number | null }>
  defaultTab?: TabType
  initialWatchlist?: string[]
  initialServerUpdatedAt?: string
}

function decodeHtmlEntities(str: string): string {
  if (!str) return ''
  return str
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);?/g, (_, code) => {
      try {
        const num = Number(code)
        return num > 0 && num < 0x10ffff ? String.fromCodePoint(num) : ''
      } catch {
        return ''
      }
    })
    .replace(/&#x([0-9a-fA-F]+);?/g, (_, hex) => {
      try {
        const num = parseInt(hex, 16)
        return num > 0 && num < 0x10ffff ? String.fromCodePoint(num) : ''
      } catch {
        return ''
      }
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
}

function formatTimeVN(dateInput: Date | string | number): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (isNaN(d.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d)
  } catch {
    return ''
  }
}

function formatVnDateTimeDisplay(dateStr: string): string {
  if (!dateStr) return '—'
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/)
  if (m) {
    const [, y, mo, d, hh, mm] = m
    if (!hh || (hh === '00' && mm === '00')) {
      return `${d}/${mo}/${y}`
    }
    return `${d}/${mo}/${y} ${hh}:${mm}`
  }
  return dateStr
}

function formatRelativeTime(dateStr: string): string {
  try {
    const ms = parseSortableTime(dateStr)
    if (!ms) return 'Gần đây'
    const diffMs = Date.now() - ms
    if (diffMs < 0) return 'Vừa xong'
    const diffMin = Math.floor(diffMs / 60000)
    const diffHour = Math.floor(diffMin / 60)
    const diffDay = Math.floor(diffHour / 24)

    if (diffMin < 1) return 'Vừa xong'
    if (diffMin < 60) return `${diffMin} phút trước`
    if (diffHour < 24) return `${diffHour} giờ trước`
    if (diffDay === 1) return '1 ngày trước'
    if (diffDay < 7) return `${diffDay} ngày trước`

    const d = new Date(ms)
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
    }).format(d)
  } catch {
    return 'Gần đây'
  }
}

const SAVED_IDS_KEY = 'rnav_saved_news'
const SAVED_ITEMS_KEY = 'rnav_saved_news_items'
const MAX_SAVED_ARTICLES = 100

/** Kiểm tra khung giờ hoạt động tin tức / công bố tại Việt Nam (GMT+7) để tránh polling vô ích lúc nửa đêm */
function isVnActiveHours(weekdaysOnly = false): boolean {
  try {
    const now = new Date()
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now)
    const wd = parts.find((p) => p.type === 'weekday')?.value || ''
    const h = Number(parts.find((p) => p.type === 'hour')?.value || '12')
    const m = Number(parts.find((p) => p.type === 'minute')?.value || '0')
    if (weekdaysOnly && (wd === 'Sat' || wd === 'Sun')) return false
    const totalMin = h * 60 + m
    return totalMin >= 7 * 60 && totalMin <= 22 * 60 + 30
  } catch {
    return true
  }
}

export function NewsDashboard({
  initialNews = [],
  initialDisclosures = [],
  initialInsiderActions = [],
  stockPriceMap = {},
  defaultTab = 'cong-bo',
  initialWatchlist = [],
  initialServerUpdatedAt,
}: NewsDashboardProps) {
  const { isLoggedIn, user } = useAuth()
  const searchParams = useSearchParams()
  const resolvedInitialTab = resolveTabFromQuery(searchParams.get('tab'), defaultTab || 'cong-bo')

  const [activeTab, setActiveTab] = useState<TabType>(resolvedInitialTab)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSource, setSelectedSource] = useState<string>('all')
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [savedLoaded, setSavedLoaded] = useState(false)
  const [savedItemsMap, setSavedItemsMap] = useState<Record<string, NewsSnapshotItem>>({})
  const [watchlistOnly, setWatchlistOnly] = useState(false)
  const [userWatchlist, setUserWatchlist] = useState<string[]>(initialWatchlist)
  const [news, setNews] = useState<NewsSnapshotItem[]>(initialNews)
  const [disclosures, setDisclosures] = useState<ExtendedDisclosure[]>(initialDisclosures)
  const [watchlistDisclosures, setWatchlistDisclosures] = useState<ExtendedDisclosure[]>([])
  const [watchlistNews, setWatchlistNews] = useState<NewsSnapshotItem[]>([])
  const [extraStockPrices, setExtraStockPrices] = useState<Record<string, { px: number | null; w1: number | null }>>({})
  const [watchlistDays, setWatchlistDays] = useState<7 | 14 | 30>(30)
  const [isLoadingWatchlistFeed, setIsLoadingWatchlistFeed] = useState(false)
  const [resolvingLinkId, setResolvingLinkId] = useState<string | null>(null)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [discExchange, setDiscExchange] = useState<string>('ALL')
  const [discDocType, setDiscDocType] = useState<string>('ALL')
  const [discImportantOnly, setDiscImportantOnly] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [visibleCount, setVisibleCount] = useState(40)
  const [discUpdatedText, setDiscUpdatedText] = useState<string>(() =>
    initialServerUpdatedAt ? formatTimeVN(initialServerUpdatedAt) : ''
  )
  const [newsUpdatedText, setNewsUpdatedText] = useState<string>(() =>
    initialServerUpdatedAt ? formatTimeVN(initialServerUpdatedAt) : ''
  )
  const [, setTick] = useState(0)
  const [insiderRefreshTrigger, setInsiderRefreshTrigger] = useState(0)

  // Đồng bộ URL khi chuyển tab (giúp F5 & chia sẻ link giữ đúng tab)
  const handleTabChange = useCallback((nextTab: TabType) => {
    setActiveTab(nextTab)
    setVisibleCount(40)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (nextTab === 'cong-bo') {
        url.searchParams.delete('tab')
      } else {
        url.searchParams.set('tab', nextTab)
      }
      window.history.replaceState({}, '', url.toString())
    }
  }, [])

  // Đồng bộ nếu URL ?tab=... thay đổi từ bên ngoài (vd: click từ sidebar)
  useEffect(() => {
    const next = resolveTabFromQuery(searchParams.get('tab'), defaultTab || 'cong-bo')
    setActiveTab(next)
    setVisibleCount(40)
  }, [searchParams, defaultTab])

  // Reset phân trang khi đổi bộ lọc hoặc tìm kiếm
  useEffect(() => {
    setVisibleCount(40)
  }, [searchQuery, selectedSource, watchlistOnly, discExchange, discDocType, discImportantOnly])

  const mergedStockPriceMap = useMemo(
    () => ({ ...stockPriceMap, ...extraStockPrices }),
    [stockPriceMap, extraStockPrices]
  )

  const activeUpdatedText = activeTab === 'cong-bo' ? discUpdatedText : newsUpdatedText

  // Load saved bookmarks (kèm metadata đầy đủ để không mất bài khi RSS trôi qua nhiều ngày)
  useEffect(() => {
    try {
      const rawIds = localStorage.getItem(SAVED_IDS_KEY)
      const parsedIds: string[] = rawIds ? JSON.parse(rawIds) : []
      if (Array.isArray(parsedIds)) {
        setSavedIds(parsedIds.filter((x) => typeof x === 'string'))
      }
      const rawItems = localStorage.getItem(SAVED_ITEMS_KEY)
      if (rawItems) {
        const parsedMap = JSON.parse(rawItems)
        if (parsedMap && typeof parsedMap === 'object') {
          setSavedItemsMap(parsedMap)
        }
      }
    } catch {} finally {
      setSavedLoaded(true)
    }
  }, [])

  // Khi đang ở tab "Đã lưu" mà bỏ lưu bài cuối cùng (hoặc không có bài lưu nào) -> tự chuyển về "Tất cả tin tức"
  useEffect(() => {
    if (savedLoaded && activeTab === 'saved' && savedIds.length === 0) {
      handleTabChange('all')
    }
  }, [savedLoaded, activeTab, savedIds.length, handleTabChange])

  // Đồng bộ Watchlist qua singleton useAuth() (tự động cập nhật ngay khi đăng nhập / đăng xuất / sửa danh mục)
  useEffect(() => {
    let cancelled = false

    const syncRealWatchlist = async () => {
      if (isLoggedIn && user?.id) {
        try {
          const res = await getUserWatchlist()
          if (!cancelled) {
            setUserWatchlist(res.items.map((it) => it.ticker.toUpperCase()))
          }
          return
        } catch {}
      }
      const guest = getGuestWatchlist()
      if (!cancelled) setUserWatchlist(guest)
    }

    syncRealWatchlist()
    window.addEventListener('watchlist-updated', syncRealWatchlist)
    return () => {
      cancelled = true
      window.removeEventListener('watchlist-updated', syncRealWatchlist)
    }
  }, [isLoggedIn, user?.id])

  // Toggle bookmark handler (lưu cả ID lẫn metadata bài viết vào localStorage)
  const toggleBookmark = useCallback((item: NewsSnapshotItem, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    const id = item.id
    setSavedIds((prev) => {
      const exists = prev.includes(id)
      const next = exists ? prev.filter((x) => x !== id) : [id, ...prev].slice(0, MAX_SAVED_ARTICLES)
      try {
        localStorage.setItem(SAVED_IDS_KEY, JSON.stringify(next))
      } catch {}

      setSavedItemsMap((prevMap) => {
        const nextMap = { ...prevMap }
        if (exists) {
          delete nextMap[id]
        } else {
          nextMap[id] = {
            id: item.id,
            title: item.title,
            link: item.link,
            pubDate: item.pubDate,
            source: item.source,
            ticker: item.ticker,
            tickers: item.tickers,
            category: item.category,
          }
          // Giữ map đồng bộ tối đa MAX_SAVED_ARTICLES bài
          const keepSet = new Set(next)
          for (const k of Object.keys(nextMap)) {
            if (!keepSet.has(k)) delete nextMap[k]
          }
        }
        try {
          localStorage.setItem(SAVED_ITEMS_KEY, JSON.stringify(nextMap))
        } catch {}
        return nextMap
      })

      return next
    })
  }, [])

  // Fetch news data (có AbortController, chế độ compact giảm 65% JSON và nạp đầy đủ on-demand)
  const isFetchingNewsRef = useRef(false)
  const hasFullNewsRef = useRef(initialNews.length > 80)
  const newsAbortRef = useRef<AbortController | null>(null)

  const fetchNews = useCallback(async (showSpinner = false) => {
    if (isFetchingNewsRef.current) return
    isFetchingNewsRef.current = true
    newsAbortRef.current?.abort()
    const controller = new AbortController()
    newsAbortRef.current = controller

    if (showSpinner) setIsRefreshing(true)
    else if (news.length === 0) setIsLoading(true)
    setFetchError(null)

    try {
      const res = await fetch('/api/news?limit=400&compact=1', { signal: controller.signal })
      if (!res.ok) {
        if (showSpinner) setFetchError('Không thể làm mới bản tin RSS lúc này. Vui lòng thử lại.')
        return
      }
      const data = await res.json()
      if (data.items && Array.isArray(data.items)) {
        setNews(data.items)
        setNewsUpdatedText(formatTimeVN(data.lastUpdated || Date.now()))
        lastFetchedNewsAtRef.current = Date.now()
        hasFullNewsRef.current = true
      }
      if (data.stockPrices && typeof data.stockPrices === 'object') {
        setExtraStockPrices((prev) => ({ ...prev, ...data.stockPrices }))
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Error fetching news:', err)
        if (showSpinner) setFetchError('Lỗi kết nối khi làm mới bản tin. Vui lòng thử lại.')
      }
    } finally {
      isFetchingNewsRef.current = false
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [news.length])

  // Fetch disclosures data (tuân thủ cache 3 phút toàn server + AbortController)
  const isFetchingDiscRef = useRef(false)
  const hasFullDiscRef = useRef(initialDisclosures.length > 80)
  const discAbortRef = useRef<AbortController | null>(null)

  const fetchDisclosures = useCallback(async (showSpinner = false) => {
    if (isFetchingDiscRef.current) return
    isFetchingDiscRef.current = true
    discAbortRef.current?.abort()
    const controller = new AbortController()
    discAbortRef.current = controller

    if (showSpinner) setIsRefreshing(true)
    setFetchError(null)
    try {
      const res = await fetch('/api/disclosures?limit=350', { signal: controller.signal })
      if (!res.ok) {
        if (showSpinner) setFetchError('Không thể làm mới công bố thông tin lúc này. Vui lòng thử lại.')
        return
      }
      const data = await res.json()
      if (data.data && Array.isArray(data.data)) {
        setDisclosures(data.data)
        setDiscUpdatedText(formatTimeVN(data.asOf || Date.now()))
        lastFetchedDiscAtRef.current = Date.now()
        hasFullDiscRef.current = true
      }
      if (data.stockPrices && typeof data.stockPrices === 'object') {
        setExtraStockPrices((prev) => ({ ...prev, ...data.stockPrices }))
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Error fetching disclosures:', err)
        if (showSpinner) setFetchError('Lỗi kết nối khi tải công bố thông tin. Vui lòng thử lại.')
      }
    } finally {
      isFetchingDiscRef.current = false
      if (showSpinner) setIsRefreshing(false)
    }
  }, [])

  const NEWS_POLL_MS = 10 * 60 * 1000 // 10 phút cho tin tức báo chí RSS
  const DISC_POLL_MS = 3 * 60 * 1000 // 3 phút cho công bố thông tin 3 sàn

  // Nếu SSR đã truyền sẵn dữ liệu thì ghi nhận mốc nạp ngay để tránh refetch thừa khi vừa mount
  const initialServerTs = initialServerUpdatedAt ? Date.parse(initialServerUpdatedAt) || Date.now() : Date.now()
  const lastFetchedNewsAtRef = useRef<number>(initialNews.length > 0 ? initialServerTs : 0)
  const lastFetchedDiscAtRef = useRef<number>(initialDisclosures.length > 0 ? initialServerTs : 0)
  const isFetchingWatchlistRef = useRef(false)
  const watchlistLoadedKeyRef = useRef<string>('')
  const watchlistAbortRef = useRef<AbortController | null>(null)

  // Hủy toàn bộ request đang chạy khi unmount
  useEffect(() => {
    return () => {
      newsAbortRef.current?.abort()
      discAbortRef.current?.abort()
      watchlistAbortRef.current?.abort()
    }
  }, [])

  // Lấy lịch sử nội bộ (30 ngày) + tin mới toàn sàn cho từng mã trong Watchlist (tốc độ tức thì)
  const fetchWatchlistFeed = useCallback(async (tickers: string[], days: number = 30, force = false) => {
    const clean = Array.from(new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean)))
    if (clean.length === 0) {
      setWatchlistDisclosures([])
      setWatchlistNews([])
      watchlistLoadedKeyRef.current = ''
      return
    }
    if (isFetchingWatchlistRef.current && !force) return

    watchlistAbortRef.current?.abort()
    const controller = new AbortController()
    watchlistAbortRef.current = controller

    const key = `${[...clean].sort().join(',')}|${days}`
    isFetchingWatchlistRef.current = true
    if (force) setIsRefreshing(true)
    else setIsLoadingWatchlistFeed(true)
    setFetchError(null)

    try {
      const res = await fetch(
        `/api/watchlist/feed?symbols=${encodeURIComponent(clean.join(','))}&days=${days}${force ? '&refresh=true' : ''}`,
        { signal: controller.signal }
      )
      if (!res.ok) {
        if (force && res.status !== 401) {
          setFetchError('Không thể đồng bộ dữ liệu Watchlist lúc này. Vui lòng thử lại.')
        }
        return
      }
      const data = await res.json()
      if (Array.isArray(data.disclosures)) {
        setWatchlistDisclosures(data.disclosures)
      }
      if (Array.isArray(data.news)) {
        setWatchlistNews(data.news)
      }
      if (data.stockPrices && typeof data.stockPrices === 'object') {
        setExtraStockPrices((prev) => ({ ...prev, ...data.stockPrices }))
      }
      if (data.meta?.asOf) {
        const formatted = formatTimeVN(data.meta.asOf)
        setDiscUpdatedText(formatted)
        setNewsUpdatedText(formatted)
      }
      watchlistLoadedKeyRef.current = key
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Error fetching watchlist feed:', err)
        if (force) setFetchError('Lỗi kết nối khi đồng bộ Watchlist. Vui lòng thử lại.')
      }
    } finally {
      isFetchingWatchlistRef.current = false
      setIsLoadingWatchlistFeed(false)
      if (force) setIsRefreshing(false)
    }
  }, [])

  // Tự động kích hoạt tải dữ liệu Watchlist:
  // - Đã đăng nhập: gọi /api/watchlist/feed lấy đầy đủ lịch sử 7/14/30 ngày
  // - Khách (Guest): không gọi API 401 mà nạp full pool công khai (350 CBTT / 400 tin) rồi lọc client
  useEffect(() => {
    if (!watchlistOnly || userWatchlist.length === 0) return
    if (!isLoggedIn) {
      if (activeTab === 'cong-bo' && !hasFullDiscRef.current) {
        fetchDisclosures(false)
      } else if ((activeTab === 'all' || activeTab === 'thi-truong' || activeTab === 'co-phieu') && !hasFullNewsRef.current) {
        fetchNews(false)
      }
      return
    }
    const key = `${[...userWatchlist].map((t) => t.toUpperCase()).sort().join(',')}|${watchlistDays}`
    if (watchlistLoadedKeyRef.current !== key) {
      fetchWatchlistFeed(userWatchlist, watchlistDays, false)
    }
  }, [isLoggedIn, watchlistOnly, userWatchlist, watchlistDays, activeTab, fetchWatchlistFeed, fetchDisclosures, fetchNews])

  // Lazy-resolve link gốc cho các bài từ Vietcap IQ chưa có URL trực tiếp
  const handleResolveAndOpen = useCallback(
    async (resolveId: string, exchange = 'HOSE', itemId?: string, kind: 'disclosure' | 'news' = 'disclosure') => {
      if (!resolveId || resolvingLinkId) return
      setResolvingLinkId(itemId || resolveId)
      setResolveError(null)
      try {
        const res = await fetch(
          `/api/articles/resolve-link?id=${encodeURIComponent(resolveId)}&exchange=${encodeURIComponent(exchange || 'HOSE')}`
        )
        if (res.ok) {
          const json = await res.json()
          const resolvedUrl = json?.data?.link
          if (resolvedUrl) {
            if (kind === 'disclosure') {
              setWatchlistDisclosures((prev) =>
                prev.map((it) =>
                  it.resolveId === resolveId ? { ...it, file_url: resolvedUrl, resolveId: undefined } : it
                )
              )
            } else {
              setWatchlistNews((prev) =>
                prev.map((it) =>
                  it.resolveId === resolveId ? { ...it, link: resolvedUrl, resolveId: undefined } : it
                )
              )
            }
            window.open(resolvedUrl, '_blank', 'noopener,noreferrer')
            return
          }
        }
        setResolveError('Không thể tìm thấy liên kết văn bản gốc từ nguồn cấp. Vui lòng thử lại sau.')
      } catch (err) {
        console.warn('Error resolving article link:', err)
        setResolveError('Lỗi kết nối khi mở tài liệu gốc. Vui lòng thử lại.')
      } finally {
        setResolvingLinkId(null)
      }
    },
    [resolvingLinkId]
  )

  // Tự động đồng bộ khi chuyển sang tab tin tức (nạp full archive nếu mới có 60 tin SSR hoặc đã quá 10 phút)
  useEffect(() => {
    if (activeTab === 'all' || activeTab === 'thi-truong' || activeTab === 'co-phieu') {
      const now = Date.now()
      if (!hasFullNewsRef.current || lastFetchedNewsAtRef.current === 0 || now - lastFetchedNewsAtRef.current >= NEWS_POLL_MS) {
        lastFetchedNewsAtRef.current = now
        fetchNews(false)
      }
    }
  }, [activeTab, fetchNews, NEWS_POLL_MS])

  // Nạp full archive khi người dùng lọc hoặc tìm kiếm trên tập SSR 60 bản ghi
  useEffect(() => {
    if (activeTab === 'cong-bo') {
      const hasDiscFilter =
        discExchange !== 'ALL' || discDocType !== 'ALL' || discImportantOnly || searchQuery.trim().length > 0
      if (hasDiscFilter && !hasFullDiscRef.current) {
        fetchDisclosures(false)
      }
    } else if (activeTab === 'all' || activeTab === 'thi-truong' || activeTab === 'co-phieu') {
      const hasNewsFilter = selectedSource !== 'all' || searchQuery.trim().length > 0
      if (hasNewsFilter && !hasFullNewsRef.current) {
        fetchNews(false)
      }
    }
  }, [activeTab, discExchange, discDocType, discImportantOnly, selectedSource, searchQuery, fetchDisclosures, fetchNews])

  // Tự động đồng bộ khi chuyển sang tab công bố (lần đầu mở tab hoặc đã quá 3 phút)
  useEffect(() => {
    if (activeTab === 'cong-bo') {
      const now = Date.now()
      if (lastFetchedDiscAtRef.current === 0 || now - lastFetchedDiscAtRef.current >= DISC_POLL_MS) {
        lastFetchedDiscAtRef.current = now
        fetchDisclosures(false)
      }
    }
  }, [activeTab, fetchDisclosures, DISC_POLL_MS])

  // TỰ ĐỘNG CẬP NHẬT: Tin tức RSS mỗi 10 phút · Công bố thông tin 3 sàn mỗi 3 phút
  // Tạm dừng khi ẩn tab hoặc ngoài khung giờ hoạt động VN (07:00-22:30) để bảo vệ tài nguyên VPS
  useEffect(() => {
    const isDiscTab = activeTab === 'cong-bo'
    const intervalMs = isDiscTab || (watchlistOnly && userWatchlist.length > 0) ? DISC_POLL_MS : NEWS_POLL_MS

    const runRefresh = (ignoreHours = false) => {
      if (typeof document !== 'undefined' && document.hidden) return
      if (!ignoreHours) {
        const weekdaysOnly = isDiscTab && !watchlistOnly
        if (!isVnActiveHours(weekdaysOnly)) return
      }
      if (isLoggedIn && watchlistOnly && userWatchlist.length > 0) {
        fetchWatchlistFeed(userWatchlist, watchlistDays, false)
        return
      }
      if (activeTab === 'cong-bo') {
        lastFetchedDiscAtRef.current = Date.now()
        fetchDisclosures(false)
      } else if (activeTab === 'all' || activeTab === 'thi-truong' || activeTab === 'co-phieu') {
        lastFetchedNewsAtRef.current = Date.now()
        fetchNews(false)
      }
    }

    const pollInterval = setInterval(() => runRefresh(false), intervalMs)

    // Khi người dùng quay lại tab sau thời gian dài hơn chu kỳ, làm mới ngay lập tức
    const handleVisibilityChange = () => {
      if (document.hidden) return
      const now = Date.now()
      if (activeTab === 'cong-bo') {
        if (now - lastFetchedDiscAtRef.current >= DISC_POLL_MS) runRefresh(true)
      } else if (activeTab === 'all' || activeTab === 'thi-truong' || activeTab === 'co-phieu') {
        if (now - lastFetchedNewsAtRef.current >= NEWS_POLL_MS) runRefresh(true)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Tự động tính toán lại relative time ("x phút trước") mỗi 30 giây (chỉ khi tab đang hiển thị)
    const tickInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      setTick((t) => t + 1)
    }, 30000)

    return () => {
      clearInterval(pollInterval)
      clearInterval(tickInterval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isLoggedIn, activeTab, watchlistOnly, userWatchlist, watchlistDays, fetchDisclosures, fetchNews, fetchWatchlistFeed, DISC_POLL_MS, NEWS_POLL_MS])

  // Hợp nhất dữ liệu công bố 90 ngày theo mã khi bật Watchlist
  const effectiveDisclosures = useMemo(() => {
    if (!watchlistOnly || watchlistDisclosures.length === 0) return disclosures
    const map = new Map<string, ExtendedDisclosure>()
    for (const item of watchlistDisclosures) {
      const key = `${(item.symbol || '').toUpperCase()}:${normalizeTitleKey(item.title)}`
      map.set(key, item)
    }
    for (const item of disclosures) {
      const sym = (item.symbol || '').toUpperCase()
      if (!userWatchlist.includes(sym)) continue
      const key = `${sym}:${normalizeTitleKey(item.title)}`
      const existing = map.get(key)
      if (!existing) {
        map.set(key, item)
      } else if (!existing.file_url && item.file_url) {
        map.set(key, { ...existing, file_url: item.file_url, resolveId: undefined })
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => parseSortableTime(b.published_at || '') - parseSortableTime(a.published_at || '')
    )
  }, [watchlistOnly, watchlistDisclosures, disclosures, userWatchlist])

  // Hợp nhất tin tức 90 ngày theo mã khi bật Watchlist
  const effectiveNews = useMemo(() => {
    if (!watchlistOnly || watchlistNews.length === 0) return news
    const map = new Map<string, NewsSnapshotItem>()
    for (const item of watchlistNews) {
      const key = normalizeTitleKey(item.title) || item.id
      map.set(key, item)
    }
    for (const item of news) {
      const t = item.ticker?.toUpperCase()
      const matches =
        (t && userWatchlist.includes(t)) ||
        (item.tickers && item.tickers.some((tk) => userWatchlist.includes(tk.toUpperCase())))
      if (!matches) continue
      const key = normalizeTitleKey(item.title) || item.id
      if (!map.has(key)) {
        map.set(key, item)
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => parseSortableTime(b.pubDate || '') - parseSortableTime(a.pubDate || '')
    )
  }, [watchlistOnly, watchlistNews, news, userWatchlist])

  // Filter news
  const filteredNews = useMemo(() => {
    let result = effectiveNews

    // 1. Tab filter
    if (activeTab === 'saved') {
      const byId = new Map<string, NewsSnapshotItem>()
      for (const item of effectiveNews) byId.set(item.id, item)
      result = savedIds
        .map((id) => byId.get(id) || savedItemsMap[id])
        .filter((it): it is NewsSnapshotItem => Boolean(it))
    } else if (activeTab === 'co-phieu') {
      // Tab Cổ phiếu: Chỉ hiển thị bài viết có gắn mã cổ phiếu thực tế (tránh lẫn tin tiêu dùng/kinh doanh chung)
      result = result.filter(
        (item) => Boolean(item.ticker) || (Array.isArray(item.tickers) && item.tickers.length > 0)
      )
    } else if (activeTab === 'thi-truong') {
      // Bao gồm cả Tài chính - Ngân hàng & Bất động sản để không bị rơi bài khỏi cả 2 tab con
      result = result.filter(
        (item) =>
          item.category === 'thi-truong' ||
          item.category === 'quoc-te' ||
          item.category === 'tai-chinh' ||
          item.category === 'bat-dong-san'
      )
    }

    // 2. Source filter
    if (selectedSource !== 'all') {
      result = result.filter(
        (item) => item.source && item.source.toLowerCase() === selectedSource.toLowerCase()
      )
    }

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      result = result.filter(
        (item) =>
          item.title?.toLowerCase().includes(q) ||
          (item.summary && item.summary.toLowerCase().includes(q)) ||
          (item.ticker && item.ticker.toLowerCase() === q) ||
          (item.tickers &&
            item.tickers.some((t) =>
              (typeof t === 'string' ? t : (t as any)?.ticker)?.toLowerCase() === q
            ))
      )
    }

    // 0. Lọc theo Watchlist cá nhân nếu người dùng bật
    if (watchlistOnly) {
      if (userWatchlist.length === 0) return []
      result = result.filter((item) => {
        const t = item.ticker?.toUpperCase()
        if (t && userWatchlist.includes(t)) return true
        if (item.tickers && item.tickers.some((tk) => userWatchlist.includes(tk.toUpperCase()))) return true
        return false
      })
    }

    return result
  }, [effectiveNews, activeTab, selectedSource, searchQuery, savedIds, savedItemsMap, watchlistOnly, userWatchlist])

  const displayedNews = useMemo(() => {
    return filteredNews.slice(0, visibleCount)
  }, [filteredNews, visibleCount])

  const filteredDisclosures = useMemo(() => {
    return effectiveDisclosures.filter((item) => {
      if (discImportantOnly && !item.is_important) return false
      if (discDocType !== 'ALL' && item.doc_type !== discDocType) return false
      if (watchlistOnly) {
        if (userWatchlist.length === 0) return false
        if (!userWatchlist.includes(item.symbol.toUpperCase())) return false
      }
      if (discExchange !== 'ALL' && item.exchange?.toUpperCase() !== discExchange.toUpperCase()) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          item.title.toLowerCase().includes(q) ||
          item.symbol.toLowerCase().includes(q) ||
          item.doc_type_label.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [effectiveDisclosures, discExchange, discDocType, discImportantOnly, watchlistOnly, userWatchlist, searchQuery])

  // Available unique sources
  const availableSources = useMemo(() => {
    const s = new Set<string>()
    effectiveNews.forEach((i) => {
      if (i.source) s.add(i.source)
    })
    return ['all', ...Array.from(s)]
  }, [effectiveNews])

  return (
    <div className="min-h-screen w-full bg-[#0b0d11] text-[#9aa0a6] font-sans antialiased">
      <h1 className="sr-only">Tổng Hợp Tin Tức Thị Trường &amp; Công Bố Doanh Nghiệp Mới Nhất</h1>
      {/* Top Header Navigation */}
      <div className="sticky top-14 z-30 border-b border-[#1f242d] bg-[#0b0d11]/95 backdrop-blur">
        <div className="flex h-12 w-full items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
          {/* Left: Navigation Tabs */}
          <div className="flex flex-1 min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            <button
              type="button"
              onClick={() => handleTabChange('cong-bo')}
              className={cn(
                'flex items-center gap-1.5 rounded px-3.5 py-1 text-[13px] font-medium transition-all shrink-0 cursor-pointer',
                activeTab === 'cong-bo'
                  ? 'bg-[#1e2430] text-[#38bdf8] font-bold border border-[#0284c7]/40 shadow-xs'
                  : 'text-[#8b949e] hover:bg-[#161a22] hover:text-[#38bdf8]'
              )}
            >
              <span>Tài liệu mới nhất</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('giao-dich-noi-bo')}
              className={cn(
                'flex items-center gap-1.5 rounded px-3.5 py-1 text-[13px] font-medium transition-all shrink-0 cursor-pointer',
                activeTab === 'giao-dich-noi-bo'
                  ? 'bg-[#1e2430] text-[#38bdf8] font-bold border border-[#0284c7]/40 shadow-xs'
                  : 'text-[#8b949e] hover:bg-[#161a22] hover:text-[#38bdf8]'
              )}
            >
              <Users className="size-3.5" />
              <span>Giao dịch nội bộ</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('all')}
              className={cn(
                'rounded px-3.5 py-1 text-[13px] font-medium transition-all shrink-0 cursor-pointer',
                activeTab === 'all'
                  ? 'bg-[#1e2430] text-[#ffffff] font-semibold'
                  : 'text-[#8b949e] hover:bg-[#161a22] hover:text-[#c9d1d9]'
              )}
            >
              Tất cả tin tức
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('thi-truong')}
              className={cn(
                'rounded px-3.5 py-1 text-[13px] font-medium transition-all shrink-0 cursor-pointer',
                activeTab === 'thi-truong'
                  ? 'bg-[#1e2430] text-[#ffffff] font-semibold'
                  : 'text-[#8b949e] hover:bg-[#161a22] hover:text-[#c9d1d9]'
              )}
            >
              Thị trường
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('co-phieu')}
              className={cn(
                'rounded px-3.5 py-1 text-[13px] font-medium transition-all shrink-0 cursor-pointer',
                activeTab === 'co-phieu'
                  ? 'bg-[#1e2430] text-[#ffffff] font-semibold'
                  : 'text-[#8b949e] hover:bg-[#161a22] hover:text-[#c9d1d9]'
              )}
            >
              Cổ phiếu
            </button>


            {savedIds.length > 0 && (
              <button
                type="button"
                onClick={() => handleTabChange('saved')}
                className={cn(
                  'rounded px-3.5 py-1 text-[13px] font-medium transition-all shrink-0 cursor-pointer',
                  activeTab === 'saved'
                    ? 'bg-[#1e2430] text-[#eab308]'
                    : 'text-[#8b949e] hover:bg-[#161a22] hover:text-[#eab308]'
                )}
              >
                Đã lưu ({savedIds.length})
              </button>
            )}
          </div>

          {/* Right: Search Input & Refresh (dropdown nguồn báo đã chuyển xuống sub-bar để không tràn thanh tab) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Search Box */}
            <div className="relative w-32 sm:w-56 lg:w-64">
              <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748b]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã, từ khóa…"
                className="h-7.5 w-full rounded border border-[#232a36] bg-[#12161f] pl-8 pr-6 text-xs text-[#f1f5f9] placeholder:text-[#64748b] outline-none transition-colors hover:border-[#384356] focus:border-[#3b82f6]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-white cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            {/* Live indicator & Last updated time */}
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-[#64748b]">
              <span className="relative flex size-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500"></span>
              </span>
              <span className="text-[#8b949e]">Tự động cập nhật</span>
              {activeUpdatedText && (
                <span className="font-mono text-[#64748b]" suppressHydrationWarning>
                  ({activeUpdatedText})
                </span>
              )}
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => {
                if (isLoggedIn && watchlistOnly && userWatchlist.length > 0) {
                  fetchWatchlistFeed(userWatchlist, watchlistDays, true)
                  if (activeTab === 'giao-dich-noi-bo') {
                    setInsiderRefreshTrigger((t) => t + 1)
                  }
                  return
                }
                if (activeTab === 'cong-bo') {
                  fetchDisclosures(true)
                } else if (activeTab === 'giao-dich-noi-bo') {
                  setInsiderRefreshTrigger((t) => t + 1)
                } else {
                  fetchNews(true)
                }
              }}
              disabled={isRefreshing || isLoadingWatchlistFeed}
              className="flex h-7.5 items-center gap-1.5 rounded border border-[#232a36] bg-[#12161f] px-2 text-xs text-[#8b949e] transition-colors hover:border-[#384356] hover:text-white cursor-pointer"
              title="Cập nhật bản tin mới nhất từ máy chủ (Tin tức tự động làm mới mỗi 10 phút, Công bố mỗi 3 phút)"
            >
              <RefreshCw className={cn('size-3.5', (isRefreshing || isLoadingWatchlistFeed) && 'animate-spin text-emerald-400')} />
              <span className="hidden sm:inline font-medium text-[11px]">
                {isRefreshing || isLoadingWatchlistFeed
                  ? isLoggedIn && watchlistOnly
                    ? 'Đang quét Watchlist…'
                    : activeTab === 'cong-bo'
                    ? 'Đang quét Sở…'
                    : activeTab === 'giao-dich-noi-bo'
                    ? 'Đang quét CĐNB…'
                    : 'Đang quét RSS…'
                  : 'Làm mới'}
              </span>
            </button>
          </div>
          
        </div>
      </div>

      {/* Sub-bar bộ lọc nhanh: Watchlist đưa lên ĐẦU TIÊN cho toàn bộ tab (trừ tab BCTC Q3) */}
        <div className="border-b border-[#181d26] bg-[#0d1118] px-3 sm:px-4 lg:px-6 py-2">
          <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2 shrink-0">
              {/* 1. Nút Watchlist đưa lên ĐẦU TIÊN */}
              <button
                type="button"
                onClick={() => setWatchlistOnly(!watchlistOnly)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 border cursor-pointer',
                  watchlistOnly
                    ? 'bg-amber-500 text-black border-amber-400 shadow-md ring-2 ring-amber-500/25'
                    : 'bg-[#161b24] text-amber-400 hover:bg-[#202734] border-amber-500/30'
                )}
                title="Chỉ hiển thị bài viết & công bố của các mã trong Danh mục theo dõi (Watchlist)"
              >
                <Star className={cn('size-3.5', watchlistOnly ? 'fill-black' : 'fill-amber-400')} />
                <span>Watchlist ({userWatchlist.length} mã)</span>
              </button>

              {/* Bộ chọn khung thời gian cho Watchlist (7N / 14N / 30N) — chỉ hiện khi đã đăng nhập & trên tab hỗ trợ */}
              {isLoggedIn &&
                watchlistOnly &&
                userWatchlist.length > 0 &&
                activeTab !== 'giao-dich-noi-bo' &&
                activeTab !== 'saved' && (
                  <div className="flex items-center rounded-lg border border-amber-500/30 bg-[#12161f] p-0.5 shrink-0">
                    {([7, 14, 30] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setWatchlistDays(d)
                          setVisibleCount(40)
                        }}
                        className={cn(
                          'rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                          watchlistDays === d
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'text-[#8b949e] hover:text-white'
                        )}
                        title={`Lọc tin tức & công bố trong ${d} ngày gần nhất`}
                      >
                        {d} ngày
                      </button>
                    ))}
                  </div>
                )}

              {/* Gợi ý đăng nhập cho khách dùng Guest Watchlist */}
              {!isLoggedIn && watchlistOnly && userWatchlist.length > 0 && (
                <Link
                  href="/danh-muc"
                  className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 transition-colors shrink-0"
                >
                  Đăng nhập để xem lịch sử 30 ngày
                </Link>
              )}

              {/* Bộ lọc nguồn báo cho các tab Tin tức RSS (hiển thị đầy đủ cả Desktop lẫn Mobile) */}
              {activeTab !== 'cong-bo' && activeTab !== 'giao-dich-noi-bo' && (
                <select
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  className="h-7.5 rounded-lg border border-[#232a36] bg-[#12161f] px-2.5 text-xs text-[#cbd5e1] outline-none transition-colors hover:border-[#384356] focus:border-[#38bdf8] cursor-pointer shrink-0"
                  title="Lọc bài viết theo nguồn báo"
                >
                  <option value="all">Tất cả nguồn</option>
                  {availableSources
                    .filter((s) => s !== 'all')
                    .map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                </select>
              )}

              {/* 2. Nút Tin nhạy cảm giá & bộ lọc 3 sàn (khi ở tab công bố) */}
              {activeTab === 'cong-bo' && (
                <>
                  <button
                    type="button"
                    onClick={() => setDiscImportantOnly(!discImportantOnly)}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all flex items-center gap-1 shrink-0 border cursor-pointer',
                      discImportantOnly
                        ? 'bg-amber-500 text-black border-amber-400 font-bold shadow'
                        : 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border-amber-500/30'
                    )}
                    title="Lọc các văn bản công bố nhạy cảm với biến động giá cổ phiếu"
                  >
                    <span>⚡</span>
                    <span className="hidden sm:inline">Tin nhạy cảm giá</span>
                    <span className="sm:hidden">Nhạy cảm</span>
                  </button>

                  <div className="flex items-center rounded-lg border border-[#232a36] bg-[#12161f] p-0.5 shrink-0">
                    {(['ALL', 'HOSE', 'HNX', 'UPCOM'] as const).map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          setDiscExchange(ex)
                          setVisibleCount(40)
                        }}
                        className={cn(
                          'rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                          discExchange === ex
                            ? 'bg-[#1e293b] text-[#38bdf8]'
                            : 'text-[#8b949e] hover:text-white'
                        )}
                      >
                        {ex === 'ALL' ? '3 sàn' : ex}
                      </button>
                    ))}
                  </div>

                  {/* Bộ lọc 7 loại văn bản công bố */}
                  <select
                    value={discDocType}
                    onChange={(e) => setDiscDocType(e.target.value)}
                    className="h-7.5 rounded-lg border border-[#232a36] bg-[#12161f] px-2 text-xs text-[#cbd5e1] outline-none transition-colors hover:border-[#384356] focus:border-[#38bdf8] cursor-pointer shrink-0"
                    title="Lọc theo phân loại văn bản công bố"
                  >
                    {DOC_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {/* Link thêm nhanh mã nếu danh mục trống */}
              {userWatchlist.length === 0 && (
                <Link
                  href="/danh-muc"
                  className="text-[11px] text-[#38bdf8] hover:underline flex items-center gap-1 ml-1"
                >
                  + Thêm mã vào Watchlist
                </Link>
              )}
            </div>

            {/* Tag thông báo số mã đang lọc */}
            {watchlistOnly && userWatchlist.length > 0 && (
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#9EACB9] shrink-0 max-w-lg">
                {isLoadingWatchlistFeed ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                    <RefreshCw className="size-3 animate-spin" />
                    <span>Đang tải {watchlistDays} ngày cho {userWatchlist.length} mã…</span>
                  </span>
                ) : (
                  <span className="rounded bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400 shrink-0">
                    {watchlistDays} ngày gần nhất
                  </span>
                )}
                <span className="text-[#64748b] shrink-0">Đang lọc:</span>
                <span className="font-mono text-amber-400 font-semibold truncate">
                  {userWatchlist.slice(0, 10).join(', ')}
                  {userWatchlist.length > 10 ? ` (+${userWatchlist.length - 10} mã)` : ''}
                </span>
              </div>
            )}
          </div>
        </div>

      {(resolveError || fetchError) && (
        <div className="flex items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300 lg:px-6">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-3.5 shrink-0 text-rose-400" />
            <span>{resolveError || fetchError}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {fetchError && (
              <button
                type="button"
                onClick={() => {
                  setFetchError(null)
                  if (isLoggedIn && watchlistOnly && userWatchlist.length > 0) {
                    fetchWatchlistFeed(userWatchlist, watchlistDays, true)
                  } else if (activeTab === 'cong-bo') {
                    fetchDisclosures(true)
                  } else {
                    fetchNews(true)
                  }
                }}
                className="rounded border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
              >
                Thử lại
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setResolveError(null)
                setFetchError(null)
              }}
              className="text-[11px] font-semibold text-rose-200 hover:underline cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {activeTab === 'giao-dich-noi-bo' ? (
        <AuthGate
          variant="blur"
          blurHeight={420}
          skipServerRefresh
          title="Mở khóa Toàn Bộ Giao Dịch Nội Bộ & Ban Lãnh Đạo"
          subtitle="Đăng nhập tài khoản miễn phí để theo dõi đầy đủ mọi lệnh đăng ký mua/bán, kết quả khớp lệnh của Chủ tịch, HĐQT và người nội bộ trên cả 3 sàn HOSE, HNX, UPCoM."
          features={[
            'Toàn bộ lịch sử giao dịch mua/bán của cổ đông nội bộ & người có liên quan',
            'Cập nhật tức thì ngay khi Sở GDCK phát hành văn bản công bố thông tin',
            'Bộ lọc theo khối lượng lớn (> 1.000.000 CP) và phân loại trạng thái',
          ]}
          ctaText="Đăng nhập để xem toàn bộ giao dịch nội bộ"
        >
          <InsiderActionsView
            initialActions={initialInsiderActions}
            disclosures={effectiveDisclosures}
            userWatchlist={userWatchlist}
            watchlistOnly={watchlistOnly}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            refreshTrigger={insiderRefreshTrigger}
          />
        </AuthGate>
      ) : activeTab === 'cong-bo' ? (
        <div className="w-full">
          {watchlistOnly && isLoadingWatchlistFeed && (
            <div className="flex items-center justify-center gap-2 border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-300">
              <RefreshCw className="size-3.5 animate-spin text-amber-400" />
              <span>Đang đồng bộ tài liệu & công bố {watchlistDays} ngày gần nhất cho {userWatchlist.length} mã trong Watchlist…</span>
            </div>
          )}

          {/* Desktop Table Header (>= md) */}
          <div className="hidden md:flex h-10 w-full items-center border-b border-[#181d26] bg-[#0b0d11] px-4 text-xs font-medium text-[#7d8590] lg:px-6">
            <div className="w-24 sm:w-28 pl-1 text-left">Mã CK</div>
            <div className="w-16 text-center">Sàn</div>
            <div className="w-32 sm:w-36 text-left">Phân loại</div>
            <div className="flex-1 pl-2 text-left">Tiêu đề văn bản công bố</div>
            <div className="w-28 sm:w-36 text-center">Thời gian</div>
            <div className="w-24 sm:w-28 pr-2 text-right">Tài liệu</div>
          </div>

          {/* Table Body */}
          {watchlistOnly && isLoadingWatchlistFeed && filteredDisclosures.length === 0 ? (
            <div className="divide-y divide-[#141820]">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="flex h-12 animate-pulse items-center gap-4 px-4 lg:px-6">
                  <div className="h-3.5 w-20 rounded bg-[#161a22]" />
                  <div className="h-3.5 w-12 rounded bg-[#161a22]" />
                  <div className="h-3.5 w-28 rounded bg-[#161a22]" />
                  <div className="h-3.5 flex-1 rounded bg-[#161a22]" />
                  <div className="h-3.5 w-28 rounded bg-[#161a22]" />
                </div>
              ))}
            </div>
          ) : filteredDisclosures.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center text-[#64748b] px-4">
              <div className="size-12 rounded-2xl bg-[#161b24] flex items-center justify-center mb-3 text-2xl border border-[#232a36]">
                📋
              </div>
              <p className="text-sm font-semibold text-[#f1f5f9]">
                {watchlistOnly && userWatchlist.length === 0
                  ? 'Danh mục theo dõi của bạn đang trống'
                  : 'Không tìm thấy công bố phù hợp'}
              </p>
              <p className="text-xs text-[#64748b] mt-1 max-w-sm">
                {watchlistOnly
                  ? userWatchlist.length === 0
                    ? 'Bạn chưa thêm mã cổ phiếu nào vào Watchlist. Hãy thêm các cổ phiếu bạn quan tâm để nhận tin công bố riêng biệt.'
                    : `Chưa có công bố nào của các mã trong Watchlist của bạn (${userWatchlist.join(', ')}). Bạn có thể tắt lọc Watchlist để xem toàn bộ tài liệu.`
                  : 'Thử tìm kiếm với mã cổ phiếu hoặc từ khóa khác.'}
              </p>
              {watchlistOnly && (
                <div className="flex items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => setWatchlistOnly(false)}
                    className="rounded-lg bg-[#1e293b] px-3.5 py-1.5 text-xs text-[#38bdf8] font-medium hover:bg-[#283548] transition-colors border border-[#0284c7]/30 cursor-pointer"
                  >
                    Xem tất cả tài liệu
                  </button>
                  <Link
                    href="/danh-muc"
                    className="rounded-lg bg-amber-500/15 px-3.5 py-1.5 text-xs text-amber-400 font-medium hover:bg-amber-500/25 transition-colors border border-amber-500/30"
                  >
                    {userWatchlist.length === 0 ? 'Thêm cổ phiếu vào Watchlist' : 'Quản lý Watchlist'}
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#141820]">
              {filteredDisclosures.slice(0, visibleCount).map((item, idx) => {
                const sym = (item.symbol || '').toUpperCase()
                const priceInfo = mergedStockPriceMap[sym]
                const isImportant = Boolean(item.is_important)
                const inWatchlist = userWatchlist.includes(sym)
                const isResolvingThis = Boolean(item.resolveId && resolvingLinkId === (item.id || item.resolveId))

                return (
                  <div
                    key={`${item.id || 'disc'}-${item.symbol || ''}-${idx}`}
                    className={cn(
                      'transition-colors hover:bg-[#121620] fast-list-card',
                      isImportant && 'bg-amber-500/[0.03]'
                    )}
                  >
                    {/* ── 1. GIAO DIỆN MOBILE (< md): Card Stream hiện đại, dễ đọc, không bị ép chữ ── */}
                    <div className="block md:hidden px-3.5 py-3 space-y-2">
                      {/* Dòng 1: Mã CK, Thị giá, Sàn, Nhạy cảm giá và Thời gian */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <StockLink
                            href={`/stock/${encodeURIComponent(item.symbol)}`}
                            className="inline-flex items-center gap-1 font-mono text-sm font-bold text-white hover:text-[#38bdf8] transition-colors"
                          >
                            <span className="rounded bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5 border border-emerald-500/30">
                              {item.symbol}
                            </span>
                          </StockLink>

                          {priceInfo && priceInfo.px != null && (
                            <span
                              className="text-xs font-mono text-[#cbd5e1] font-semibold"
                              title={`Thị giá ${priceInfo.px}k${priceInfo.w1 != null ? ` · Biến động 1 tuần (1W): ${priceInfo.w1 > 0 ? '+' : ''}${priceInfo.w1}%` : ''}`}
                            >
                              {priceInfo.px}
                              {priceInfo.w1 != null && (
                                <span className={cn('ml-1 text-[10.5px]', priceInfo.w1 > 0 ? 'text-emerald-400' : priceInfo.w1 < 0 ? 'text-rose-400' : 'text-slate-400')}>
                                  {priceInfo.w1 > 0 ? `+${priceInfo.w1}%` : `${priceInfo.w1}%`}
                                  <span className="ml-0.5 text-[8.5px] opacity-70">1W</span>
                                </span>
                              )}
                            </span>
                          )}

                          <span className={cn(
                            'rounded px-1.5 py-0.5 text-[9.5px] font-bold font-mono uppercase',
                            item.exchange === 'HOSE' ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25' :
                            item.exchange === 'HNX' ? 'bg-purple-500/15 text-purple-400 border border-purple-500/25' :
                            'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                          )}>
                            {item.exchange || 'UPCOM'}
                          </span>

                          {inWatchlist && (
                            <span className="rounded bg-amber-500/15 text-amber-400 px-1 py-0.5 text-[9.5px] font-bold border border-amber-500/30" title="Mã trong Watchlist">
                              ★
                            </span>
                          )}

                          {isImportant && (
                            <span className="rounded bg-amber-500/20 text-amber-400 px-1.5 py-0.5 text-[9.5px] font-bold border border-amber-500/30">
                              ⚡ Nhạy cảm
                            </span>
                          )}
                        </div>

                        <span className="text-[11px] font-mono text-[#64748b] shrink-0" suppressHydrationWarning>
                          {formatRelativeTime(item.published_at || '') || item.published_at}
                        </span>
                      </div>

                      {/* Dòng 2: Tiêu đề công bố - Hiển thị 100% chiều rộng màn hình, chữ to rõ ràng */}
                      <div>
                        {item.file_url ? (
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[13px] sm:text-[13.5px] font-medium text-[#e2e8f0] leading-snug hover:text-[#38bdf8] transition-colors line-clamp-3"
                          >
                            {item.title}
                          </a>
                        ) : item.resolveId ? (
                          <button
                            type="button"
                            onClick={() => handleResolveAndOpen(item.resolveId!, item.exchange, item.id, 'disclosure')}
                            disabled={isResolvingThis}
                            className="text-left text-[13px] sm:text-[13.5px] font-medium text-[#e2e8f0] leading-snug hover:text-[#38bdf8] transition-colors line-clamp-3 cursor-pointer"
                          >
                            {item.title}
                          </button>
                        ) : (
                          <p className="text-[13px] sm:text-[13.5px] font-medium text-[#e2e8f0] leading-snug line-clamp-3">
                            {item.title}
                          </p>
                        )}
                      </div>

                      {/* Dòng 3: Loại văn bản & Nút thao tác mở tài liệu */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="inline-block rounded bg-[#161b24] px-2 py-0.5 text-[10.5px] font-medium text-[#94a3b8] border border-[#232a36]">
                          {item.doc_type_label || 'Công bố thông tin'}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <StockLink
                            href={`/stock/${encodeURIComponent(item.symbol)}`}
                            className="inline-flex items-center gap-1 rounded bg-[#161b24] hover:bg-[#1e2430] px-2 py-1 text-[11px] font-medium text-[#94a3b8] hover:text-white transition-colors border border-[#232a36]"
                          >
                            <span>BCTC & Chi tiết</span>
                          </StockLink>

                          {item.file_url ? (
                            <a
                              href={item.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-400 transition-colors border border-sky-500/30"
                            >
                              <span>Xem file</span>
                              <ExternalLink className="size-3" />
                            </a>
                          ) : item.resolveId ? (
                            <button
                              type="button"
                              onClick={() => handleResolveAndOpen(item.resolveId!, item.exchange, item.id, 'disclosure')}
                              disabled={isResolvingThis}
                              className="inline-flex items-center gap-1 rounded bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-400 transition-colors border border-sky-500/30 cursor-pointer"
                            >
                              <span>{isResolvingThis ? 'Đang mở…' : 'Xem file'}</span>
                              <ExternalLink className="size-3" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#475569] px-1">Chưa có file</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ── 2. GIAO DIỆN DESKTOP (>= md): Bảng ngang chuẩn WiData ── */}
                    <div className="hidden md:flex min-h-[48px] w-full items-center px-4 py-2.5 lg:px-6">
                      {/* Symbol & Price */}
                      <div className="w-24 sm:w-28 shrink-0">
                        <StockLink
                            href={`/stock/${encodeURIComponent(item.symbol)}`}
                          className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[#f1f5f9] hover:text-[#38bdf8] transition-colors"
                        >
                          <span>{item.symbol}</span>
                          {inWatchlist && <span className="text-amber-400 text-xs" title="Trong Watchlist">★</span>}
                        </StockLink>
                        {priceInfo && priceInfo.px != null && (
                          <div
                            className="text-[11px] font-mono text-[#8b949e]"
                            title={`Thị giá ${priceInfo.px}k${priceInfo.w1 != null ? ` · Biến động 1 tuần (1W): ${priceInfo.w1 > 0 ? '+' : ''}${priceInfo.w1}%` : ''}`}
                          >
                            <span>{priceInfo.px}</span>
                            {priceInfo.w1 != null && (
                              <span className={cn('ml-1', priceInfo.w1 > 0 ? 'text-[#10b981]' : priceInfo.w1 < 0 ? 'text-[#ef4444]' : 'text-[#8b949e]')}>
                                {priceInfo.w1 > 0 ? `+${priceInfo.w1}%` : `${priceInfo.w1}%`}
                                <span className="ml-0.5 text-[8.5px] opacity-70">1W</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Exchange */}
                      <div className="w-16 shrink-0 text-center">
                        <span className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-bold font-mono',
                          item.exchange === 'HOSE' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                          item.exchange === 'HNX' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' :
                          'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        )}>
                          {item.exchange || 'UPCOM'}
                        </span>
                      </div>

                      {/* Doc Type Badge */}
                      <div className="w-32 sm:w-36 shrink-0 pr-2">
                        <span className="rounded bg-[#1a202c] px-2 py-0.5 text-[11px] font-medium text-[#94a3b8] border border-[#2d3748]">
                          {item.doc_type_label || 'CBTT'}
                        </span>
                        {isImportant && (
                          <span className="ml-1 text-[11px] text-amber-400 font-bold" title="Tin nhạy cảm giá">⚡</span>
                        )}
                      </div>

                      {/* Title */}
                      <div className="flex-1 pl-2 pr-4 min-w-0">
                        {item.file_url ? (
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[13px] font-normal text-[#e2e8f0] leading-snug hover:text-[#38bdf8] transition-colors block truncate"
                            title={item.title}
                          >
                            {item.title}
                          </a>
                        ) : item.resolveId ? (
                          <button
                            type="button"
                            onClick={() => handleResolveAndOpen(item.resolveId!, item.exchange, item.id, 'disclosure')}
                            disabled={isResolvingThis}
                            className="text-left text-[13px] font-normal text-[#e2e8f0] leading-snug hover:text-[#38bdf8] transition-colors block truncate w-full cursor-pointer"
                            title={item.title}
                          >
                            {item.title}
                          </button>
                        ) : (
                          <p className="text-[13px] font-normal text-[#e2e8f0] leading-snug truncate" title={item.title}>
                            {item.title}
                          </p>
                        )}
                      </div>

                      {/* Published Date */}
                      <div className="w-28 sm:w-36 shrink-0 text-center text-xs font-mono text-[#64748b]" title={item.published_at}>
                        {formatVnDateTimeDisplay(item.published_at)}
                      </div>

                      {/* Original Document Link */}
                      <div className="w-24 sm:w-28 shrink-0 text-right pr-2">
                        {item.file_url ? (
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-[#161b24] hover:bg-[#222a38] px-2 py-1 text-[11px] font-medium text-[#38bdf8] transition-colors border border-[#232a36]"
                          >
                            <span>Xem file</span>
                            <ExternalLink className="size-3" />
                          </a>
                        ) : item.resolveId ? (
                          <button
                            type="button"
                            onClick={() => handleResolveAndOpen(item.resolveId!, item.exchange, item.id, 'disclosure')}
                            disabled={isResolvingThis}
                            className="inline-flex items-center gap-1 rounded bg-[#161b24] hover:bg-[#222a38] px-2 py-1 text-[11px] font-medium text-[#38bdf8] transition-colors border border-[#232a36] cursor-pointer"
                          >
                            <span>{isResolvingThis ? 'Đang mở…' : 'Xem file'}</span>
                            <ExternalLink className="size-3" />
                          </button>
                        ) : (
                          <span className="text-xs text-[#475569]">—</span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Load More Button for Disclosures */}
          {(filteredDisclosures.length > visibleCount || (!hasFullDiscRef.current && !watchlistOnly && filteredDisclosures.length > 0)) && (
            <div className="border-t border-[#181d26] bg-[#0b0d11] p-5 text-center">
              <button
                type="button"
                onClick={() => {
                  setVisibleCount((prev) => prev + 40)
                  if (!hasFullDiscRef.current && !watchlistOnly) {
                    fetchDisclosures(false)
                  }
                }}
                className="rounded border border-[#232a36] bg-[#161a22] px-5 py-2 text-xs font-medium text-[#c9d1d9] transition-colors hover:border-[#384356] hover:bg-[#1e2430] hover:text-white cursor-pointer"
              >
                {filteredDisclosures.length > visibleCount
                  ? `Tải thêm (${filteredDisclosures.length - visibleCount}${!hasFullDiscRef.current && !watchlistOnly ? '+' : ''} văn bản còn lại)`
                  : 'Tải thêm công bố cũ hơn…'}
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Main WiData Table Header */
        <div className="w-full">
          {watchlistOnly && isLoadingWatchlistFeed && (
            <div className="flex items-center justify-center gap-2 border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-300">
              <RefreshCw className="size-3.5 animate-spin text-amber-400" />
              <span>Đang đồng bộ tin tức {watchlistDays} ngày gần nhất cho {userWatchlist.length} mã trong Watchlist…</span>
            </div>
          )}
          <div className="flex h-10 w-full items-center border-b border-[#181d26] bg-[#0b0d11] px-4 text-xs font-medium text-[#7d8590] lg:px-6">
            <div className="w-10 text-center">
              {/* Bookmark column header */}
            </div>
            <div className="hidden sm:block sm:w-32 md:w-36 pl-1 text-left">
              Thời gian
            </div>
            <div className="flex-1 pl-2 text-left">
              Tiêu đề bài viết
            </div>
            <div className="hidden sm:block sm:w-32 md:w-36 pr-2 text-right">
              Nguồn
            </div>
          </div>

          {/* Loading skeletons */}
          {(isLoading || (watchlistOnly && isLoadingWatchlistFeed && displayedNews.length === 0)) && (
            <div className="divide-y divide-[#141820]">
              {[...Array(14)].map((_, i) => (
                <div key={i} className="flex h-12 animate-pulse items-center px-4 lg:px-6">
                  <div className="size-4 w-10 rounded bg-[#161a22]" />
                  <div className="hidden sm:block h-3.5 sm:w-32 md:w-36 rounded bg-[#161a22]" />
                  <div className="flex-1 pl-2">
                    <div className="h-3.5 w-3/4 rounded bg-[#161a22]" />
                  </div>
                  <div className="hidden sm:block h-3.5 sm:w-32 md:w-36 rounded bg-[#161a22]" />
                </div>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !(watchlistOnly && isLoadingWatchlistFeed) && displayedNews.length === 0 && (
            <div className="flex flex-col items-center justify-center py-28 text-center text-[#64748b] px-4">
              <p className="text-sm font-semibold text-[#f1f5f9]">
                {watchlistOnly
                  ? userWatchlist.length === 0
                    ? 'Danh mục theo dõi của bạn đang trống'
                    : 'Không có tin tức nào về các mã trong Watchlist của bạn'
                  : 'Không có bài viết nào phù hợp bộ lọc'}
              </p>
              <p className="text-xs text-[#64748b] mt-1 max-w-sm">
                {watchlistOnly
                  ? userWatchlist.length === 0
                    ? 'Hãy thêm các mã cổ phiếu bạn quan tâm vào Watchlist để lọc tin nhanh chóng.'
                    : `Hiện chưa có tin bài mới liên quan đến (${userWatchlist.join(', ')}). Bạn có thể tắt lọc Watchlist để xem toàn bộ tin tức.`
                  : 'Thử tìm kiếm với từ khóa khác hoặc chuyển sang nguồn tin khác.'}
              </p>
              {watchlistOnly && userWatchlist.length === 0 ? (
                <Link
                  href="/danh-muc"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs text-black font-bold hover:bg-emerald-400 transition-colors"
                >
                  <Star className="size-3.5 fill-black" />
                  <span>Thêm cổ phiếu vào Watchlist</span>
                </Link>
              ) : (
                (searchQuery || selectedSource !== 'all' || activeTab !== 'all' || watchlistOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setSelectedSource('all')
                      setWatchlistOnly(false)
                      if (activeTab !== 'all') handleTabChange('all')
                    }}
                    className="mt-3 rounded bg-[#1e2430] px-3.5 py-1.5 text-xs text-[#c9d1d9] hover:bg-[#283142] hover:text-white cursor-pointer border border-[#2d3748]"
                  >
                    Xem tất cả tin tức
                  </button>
                )
              )}
            </div>
          )}

          {/* WiData News Row Stream */}
          {!isLoading && displayedNews.length > 0 && (
            <div className="divide-y divide-[#141820]">
              {displayedNews.map((item, idx) => {
                const isSaved = savedIds.includes(item.id)
                const relativeTime = formatRelativeTime(item.pubDate)
                const rawTickers =
                  item.tickers && item.tickers.length > 0
                    ? item.tickers
                    : item.ticker
                    ? [item.ticker]
                    : []
                const tickersList: string[] = Array.from(
                  new Set(
                    rawTickers
                      .map((t) => {
                        const code =
                          typeof t === 'string'
                            ? t
                            : (t as any)?.symbol || (t as any)?.ticker || (t as any)?.code
                        return typeof code === 'string' ? code.toUpperCase().trim() : null
                      })
                      .filter(
                        (t): t is string =>
                          typeof t === 'string' &&
                          /^[A-Z0-9]{3}$/.test(t) &&
                          !t.includes('OBJECT')
                      )
                  )
                )

                return (
                  <div
                    key={`${item.id}-${idx}`}
                    className="group flex min-h-[46px] w-full items-start px-4 py-2.5 transition-colors hover:bg-[#121620] lg:px-6 fast-list-card"
                  >
                    {/* Col 1: Bookmark Icon (WiData Style) */}
                    <div className="flex w-10 shrink-0 items-center justify-center pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => toggleBookmark(item, e)}
                        className={cn(
                          'flex size-5 items-center justify-center rounded transition-colors cursor-pointer',
                          isSaved
                            ? 'text-[#eab308]'
                            : 'text-[#374151] hover:text-[#9ca3af] group-hover:text-[#6b7280]'
                        )}
                        title={isSaved ? 'Bỏ lưu' : 'Lưu bài'}
                      >
                        <Bookmark
                          className={cn(
                            'size-3.5',
                            isSaved && 'fill-[#eab308]'
                          )}
                        />
                      </button>
                    </div>

                    {/* Col 2: Relative Time (Desktop/Tablet) */}
                    <div
                      className="hidden sm:block sm:w-32 md:w-36 shrink-0 pl-1 pt-0.5 text-left text-xs font-normal text-[#8e95a5]"
                      suppressHydrationWarning
                    >
                      {relativeTime}
                    </div>

                    {/* Col 3: Title + Mobile Meta + Ticker Pills (WiData Style) */}
                    <div className="flex-1 min-w-0 pl-2 pr-2 sm:pr-4">
                      {/* Title */}
                      {item.link ? (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-[13px] font-normal leading-snug text-[#e2e8f0] transition-colors hover:text-[#60a5fa]"
                        >
                          {decodeHtmlEntities(item.title || '')}
                        </a>
                      ) : item.resolveId ? (
                        <button
                          type="button"
                          onClick={() => handleResolveAndOpen(item.resolveId!, 'HOSE', item.id, 'news')}
                          disabled={resolvingLinkId === (item.id || item.resolveId)}
                          className="block text-left text-[13px] font-normal leading-snug text-[#e2e8f0] transition-colors hover:text-[#60a5fa] cursor-pointer"
                        >
                          {decodeHtmlEntities(item.title || '')}
                        </button>
                      ) : (
                        <span className="block text-[13px] font-normal leading-snug text-[#e2e8f0]">
                          {decodeHtmlEntities(item.title || '')}
                        </span>
                      )}

                      {/* Mobile Meta: Time & Source stacked cleanly under title (< 640px) */}
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[#8e95a5] sm:hidden">
                        <span suppressHydrationWarning>{relativeTime}</span>
                        <span>·</span>
                        <span className="truncate text-[#94a3b8]">{item.source}</span>
                      </div>

                      {/* Ticker Badges (Pills placed directly under title like WiData) */}
                      {tickersList.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {tickersList.map((tickerCode) => {
                            if (!tickerCode || !/^[A-Z0-9]{3}$/.test(tickerCode)) return null
                            const stockData = mergedStockPriceMap[tickerCode]
                            const hasW1 = typeof stockData?.w1 === 'number' && Number.isFinite(stockData.w1)
                            const chg = hasW1 ? stockData!.w1! : null
                            const isPos = chg !== null && chg > 0
                            const isNeg = chg !== null && chg < 0

                            return (
                              <StockLink key={tickerCode} href={`/stock/${encodeURIComponent(tickerCode)}`}
                                onClick={(e) => e.stopPropagation()}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium transition-all hover:brightness-125',
                                  !hasW1
                                    ? 'bg-[#161d29] text-[#cbd5e1] border border-[#2a3446]'
                                    : isPos
                                    ? 'bg-[#132a1e] text-[#4ade80] border border-[#22c55e]/30'
                                    : isNeg
                                    ? 'bg-[#2d1417] text-[#f87171] border border-[#ef4444]/30'
                                    : 'bg-[#282012] text-[#fbbf24] border border-[#eab308]/30'
                                )}
                                title={`Xem phân tích mã ${tickerCode}${stockData?.px != null ? ` · Giá ${stockData.px}k` : ''}${chg !== null ? ` · Biến động 1 tuần (1W): ${isPos ? `+${chg}%` : `${chg}%`}` : ''}`}
                              >
                                <span>{tickerCode}</span>
                                {chg !== null && (
                                  <span className="text-[9.5px]">
                                    ({isPos ? `+${chg}%` : `${chg}%`} 1W)
                                  </span>
                                )}
                              </StockLink>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Col 4: Source Name (Desktop/Tablet) */}
                    <div className="hidden sm:block sm:w-32 md:w-36 shrink-0 pr-2 pt-0.5 text-right text-xs font-normal text-[#8e95a5]">
                      {item.source}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Load More Button */}
          {!isLoading &&
            (filteredNews.length > visibleCount ||
              (!hasFullNewsRef.current && !watchlistOnly && activeTab !== 'saved' && filteredNews.length > 0)) && (
            <div className="border-t border-[#181d26] bg-[#0b0d11] p-5 text-center">
              <button
                type="button"
                onClick={() => {
                  setVisibleCount((prev) => prev + 40)
                  if (!hasFullNewsRef.current && !watchlistOnly && activeTab !== 'saved') {
                    fetchNews(false)
                  }
                }}
                className="rounded border border-[#232a36] bg-[#161a22] px-5 py-2 text-xs font-medium text-[#c9d1d9] transition-colors hover:border-[#384356] hover:bg-[#1e2430] hover:text-white cursor-pointer"
              >
                {filteredNews.length > visibleCount
                  ? `Tải thêm tin tức (${filteredNews.length - visibleCount}${!hasFullNewsRef.current && !watchlistOnly && activeTab !== 'saved' ? '+' : ''} bài còn lại)`
                  : 'Tải thêm tin tức cũ hơn…'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
