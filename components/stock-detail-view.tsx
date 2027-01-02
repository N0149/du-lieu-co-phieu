'use client'

import { useMemo, useState, useRef, useEffect, useCallback, startTransition } from 'react'
import Link from 'next/link'
import { StockLink } from '@/components/stock-link'
import { sanitizeHtml } from '@/lib/sanitize-html'
import dynamic from 'next/dynamic'
import {
  ArrowLeft,
  Building2,
  TrendingUp,
  ShieldAlert,
  BarChart3,
  Layers,
  FileText,
  FileSpreadsheet,
  Ship,
  Share2,
  Check,
  Users,
  ArrowUpRight,
  Globe,
  PieChart,
  Percent,
  Sparkles,
  Vote,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Newspaper,
  ScrollText,
  BookOpen,
  MessageSquare,
  Coins,
  Crown,
  Lock,
  GitCompareArrows,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import type { StockDetailData, StockManifestItem } from '@/lib/longlivestock'
import type { Report } from '@/lib/use-reports'
import { cn } from '@/lib/utils'
import { saveRecentSearch } from '@/lib/recent-searches'
import { WatchlistStarButton } from '@/components/watchlist/WatchlistStarButton'
import { AiExportButton } from '@/components/AiExportButton'
import type { RawFinancialStatementData } from '@/lib/financial-statements-db'
import type { StockArticlesPayload } from '@/lib/stock-articles-service'
import type { AgmReportData } from '@/lib/agm-service'
import type { BctcReportData } from '@/lib/bctc-service'
import type { BctnReportData } from '@/lib/bctn-service'
import { StockEvaluationHeader } from '@/components/stock/StockEvaluationHeader'
import { QuickTickerSwitcher } from '@/components/stock/QuickTickerSwitcher'
import { StockRedFlagScanner } from '@/components/stock/StockRedFlagScanner'
import { StockNowcastCard } from '@/components/stock/StockNowcastCard'
import { StockCommoditiesCard } from '@/components/stock/StockCommoditiesCard'
import { StockSmartMoneyRadar } from '@/components/stock/StockSmartMoneyRadar'
import type { RedFlagScanResult } from '@/lib/red-flag-scanner'
import type { StockNowcastSignal } from '@/lib/nowcast-service'
import type { StockCommoditiesPayload } from '@/lib/commodities-config'
import type { SmartMoneyRadarResult } from '@/lib/smart-money-radar'
import { StockOrderBookCard } from '@/components/stock/StockOrderBookCard'
import type { DetailedFinancialSnapshot } from '@/lib/local-financials'
import type { CandleDataPoint, UnifiedStockQuote } from '@/lib/stock-price-history-service'
import type { BankAnalysisData } from '@/lib/banking-types'
import type { StockEvaluationData } from '@/lib/stock-evaluation-service'
import type { CompanyFullProfileData } from '@/lib/company-profile-types'
import type { FinancialChartPayload } from '@/lib/financial-charts-service'
import type { ValuationHistoryPayload } from '@/lib/valuation-history-service'
import type { DividendHistoryPayload } from '@/lib/dividend-history-service'
import type { RawBusinessPlanPayload } from '@/lib/business-plan-db'
import type { ProfitStructurePayload } from '@/lib/profit-structure-service'
import type { CostBreakdownPayload } from '@/lib/cost-breakdown-service'
import type { DetailedBalanceSheetPayload } from '@/lib/balance-sheet-cashflow-service'
import type { CapexFinancialPayload } from '@/lib/capex-financial-service'
import type { DebtDupontPayload } from '@/lib/debt-dupont-service'
import type { StockIcbHierarchy } from '@/lib/icb-service'
import { AuthGate } from '@/components/auth/AuthGate'
import { useAuth } from '@/lib/use-auth'
import type { CompanyWebsiteMeta } from '@/lib/company-website-service'
import type { BctcCompanyDocumentsPayload } from '@/lib/bctc-document-service'
import type { PrecomputedFinancialOverview } from '@/components/stock/FinancialOverviewSummaryCards'

function decodeHtmlEntities(str: string | null | undefined): string {
  if (!str) return ''
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
}

function isVietnamMarketHours(): boolean {
  const now = new Date()
  const vn = new Date(now.getTime() + 7 * 3600 * 1000)
  const day = vn.getUTCDay() // 0 = CN, 6 = T7
  if (day === 0 || day === 6) return false
  const minutes = vn.getUTCHours() * 60 + vn.getUTCMinutes()
  // Phiên VN: 08:55 (535) → 15:05 (905)
  return minutes >= 535 && minutes <= 905
}

export type StockDetailTab =
  | 'overview'
  | 'profile'
  | 'dividends'
  | 'charts'
  | 'articles'
  | 'community'
  | 'financials'
  | 'peers'
  | 'reports'
  | 'agm'
  | 'bctc'
  | 'bctc-ban-nien'
  | 'bctc-q3'
  | 'bctc-q4'
  | 'bctc-2025'
  | 'bctn'

interface StockDetailViewProps {
  stockData: StockDetailData
  relatedStocks?: StockManifestItem[]
  reports?: Report[]
  detailedSnapshot?: DetailedFinancialSnapshot | null
  bankAnalysisData?: BankAnalysisData | null
  evaluationData?: StockEvaluationData | null
  companyProfileData?: CompanyFullProfileData | null
  financialChartQuarter?: FinancialChartPayload | null
  financialChartAnnual?: FinancialChartPayload | null
  valuationHistory?: ValuationHistoryPayload | null
  dividendHistory?: DividendHistoryPayload | null
  businessPlanData?: RawBusinessPlanPayload | null
  profitStructureQuarter?: ProfitStructurePayload | null
  profitStructureAnnual?: ProfitStructurePayload | null
  costBreakdownQuarter?: CostBreakdownPayload | null
  costBreakdownAnnual?: CostBreakdownPayload | null
  balanceSheetQuarter?: DetailedBalanceSheetPayload | null
  balanceSheetAnnual?: DetailedBalanceSheetPayload | null
  capexFinancialQuarter?: CapexFinancialPayload | null
  capexFinancialAnnual?: CapexFinancialPayload | null
  debtDupontQuarter?: DebtDupontPayload | null
  debtDupontAnnual?: DebtDupontPayload | null
  agmData?: AgmReportData | null
  availableAgmTickers?: string[]
  bctcDataHopNhat?: BctcReportData | null
  bctcDataCongTyMe?: BctcReportData | null
  availableBctcTickers?: string[]
  bctnData?: BctnReportData | null
  availableBctnTickers?: string[]
  hasBctc2026?: boolean
  hasBctcQ4?: boolean
  hasBctcQ3?: boolean
  hasBctcBanNien?: boolean
  hasBctc2025?: boolean
  ktplRate?: number | null
  hasKtplData?: boolean
  articlesData?: StockArticlesPayload | null
  initialFinancialStatements?: RawFinancialStatementData | null
  initialFinancialStatementsAnnual?: RawFinancialStatementData | null
  precomputedOverview?: PrecomputedFinancialOverview | null
  initialTab?: StockDetailTab
  icbHierarchy?: StockIcbHierarchy | null
  companyWebsiteMeta?: CompanyWebsiteMeta | null
  bctcDocuments?: BctcCompanyDocumentsPayload | null
  initialCandles?: CandleDataPoint[]
  redFlagScan?: RedFlagScanResult | null
  nowcastSignal?: StockNowcastSignal | null
  commodityExposure?: StockCommoditiesPayload | null
  smartMoneyRadar?: SmartMoneyRadarResult | null
  initialCompanyReportsCount?: number
  isLoggedIn?: boolean
}

function fmt(n: number | null | undefined, dec = 0): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })
}

function fmtDateVN(iso: string | null | undefined): string {
  if (!iso) return ''
  const p = iso.split('-')
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso
}

function TabLoadingSkeleton({ tabLabel }: { tabLabel?: string }) {
  return (
    <div className="space-y-5 animate-in fade-in-50 duration-150 py-2">
      {/* Header Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card/60 p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary animate-pulse">
            <Loader2 className="size-5 animate-spin" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-foreground sm:text-base">
                Đang nạp dữ liệu {tabLabel || 'chuyên sâu'}...
              </h3>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 animate-pulse">
                Đang xử lý
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tab đã được kích hoạt, hệ thống đang kết xuất dữ liệu và biểu đồ phân tích...
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-2xl border border-border/60 bg-card/40 p-4 animate-pulse flex flex-col justify-between">
            <div className="h-3 w-1/2 rounded bg-muted/60" />
            <div className="h-6 w-3/4 rounded bg-muted/80" />
          </div>
        ))}
      </div>

      {/* Main Content Area Skeleton */}
      <div className="rounded-2xl border border-border/60 bg-card/40 p-8 sm:p-12 flex flex-col items-center justify-center gap-3 min-h-[340px] animate-pulse">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-muted/50 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
        <p className="text-sm font-semibold text-foreground">Đang tải trang...</p>
        <p className="text-xs text-muted-foreground">Vui lòng chờ trong giây lát</p>
      </div>
    </div>
  )
}

// Tối ưu hóa Code-Splitting: Tải bất đồng bộ theo tab & tách lightweight-charts (176KB) khỏi luồng hydration ban đầu
const AuthModal = dynamic(
  () => import('@/components/auth/AuthModal').then((m) => m.AuthModal),
  { ssr: false }
)

const VipUpgradeModal = dynamic(
  () => import('@/components/auth/VipUpgradeModal').then((m) => m.VipUpgradeModal),
  { ssr: false }
)

const TradingViewCandleChart = dynamic(
  () => import('@/components/stock/TradingViewCandleChart').then((m) => m.TradingViewCandleChart),
  {
    loading: () => (
      <div className="h-[380px] sm:h-[420px] w-full rounded-xl border border-border/60 bg-card/40 animate-pulse" />
    ),
    ssr: false,
  }
)

const CompanyProfileEnhancement = dynamic(
  () => import('@/components/stock/CompanyProfileEnhancement').then((m) => m.CompanyProfileEnhancement),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Hồ sơ doanh nghiệp" />,
    ssr: false,
  }
)

const BankingDetailedFinancialCharts = dynamic(
  () => import('@/components/stock/BankingDetailedFinancialCharts').then((m) => m.BankingDetailedFinancialCharts),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Biểu đồ tài chính ngân hàng" />,
    ssr: false,
  }
)

const GeneralDetailedFinancialCharts = dynamic(
  () => import('@/components/stock/GeneralDetailedFinancialCharts').then((m) => m.GeneralDetailedFinancialCharts),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Biểu đồ tài chính" />,
    ssr: false,
  }
)

const FinancialCashFlowAndDividends = dynamic(
  () => import('@/components/stock/FinancialCashFlowAndDividends').then((m) => m.FinancialCashFlowAndDividends),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Dòng tiền & Cổ tức" />,
    ssr: false,
  }
)

const StockValuationEpsChart = dynamic(
  () => import('@/components/stock/StockValuationEpsChart').then((m) => m.StockValuationEpsChart),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Định giá EPS & P/E" />,
    ssr: false,
  }
)

const ValuationBandsChart = dynamic(
  () => import('@/components/stock/ValuationBandsChart').then((m) => m.ValuationBandsChart),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Dải định giá P/E & P/B Bands" />,
    ssr: false,
  }
)

const StockPePbValuationCharts = dynamic(
  () => import('@/components/stock/StockPePbValuationCharts').then((m) => m.StockPePbValuationCharts),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Biểu đồ định giá P/E & P/B lịch sử" />,
    ssr: false,
  }
)

const BankFinancialCharts = dynamic(
  () => import('@/components/stock/BankFinancialCharts').then((m) => m.BankFinancialCharts),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Chỉ tiêu ngân hàng" />,
    ssr: false,
  }
)

const StockArticlesTab = dynamic(
  () => import('@/components/stock/StockArticlesTab').then((m) => m.StockArticlesTab),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Tin tức & Bài viết" />,
    ssr: false,
  }
)

const StockCommunityTab = dynamic(
  () => import('@/components/stock/StockCommunityTab').then((m) => m.StockCommunityTab),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Cộng đồng thảo luận" />,
    ssr: false,
  }
)

const BusinessPlanComparison = dynamic(
  () => import('@/components/business-plan-comparison').then((m) => m.BusinessPlanComparison),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Kế hoạch kinh doanh" />,
    ssr: false,
  }
)

const FinancialStatementsExplorer = dynamic(
  () => import('@/components/financial-statements-explorer').then((m) => m.FinancialStatementsExplorer),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Báo cáo tài chính" />,
    ssr: false,
  }
)

const PeerComparisonView = dynamic(
  () => import('@/components/peer-comparison-view').then((m) => m.PeerComparisonView),
  {
    loading: () => <TabLoadingSkeleton tabLabel="So sánh ngành" />,
    ssr: false,
  }
)

const CompanyReportsTab = dynamic(
  () => import('@/components/reports/CompanyReportsTab').then((m) => m.CompanyReportsTab),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Báo cáo phân tích" />,
    ssr: false,
  }
)

const WiDataConsensusCard = dynamic(
  () => import('@/components/stock/WiDataStandardRow').then((m) => m.WiDataConsensusCard),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Giá khuyến nghị CTCK" />,
    ssr: false,
  }
)

const WiDataInsiderCard = dynamic(
  () => import('@/components/stock/WiDataStandardRow').then((m) => m.WiDataInsiderCard),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Giao dịch nội bộ" />,
    ssr: false,
  }
)

const FinancialOverviewSummaryCards = dynamic(
  () => import('@/components/stock/FinancialOverviewSummaryCards').then((m) => m.FinancialOverviewSummaryCards),
  {
    loading: () => (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
        <div className="h-[460px] rounded-2xl border border-border bg-card animate-pulse" />
        <div className="h-[460px] rounded-2xl border border-border bg-card animate-pulse" />
      </div>
    ),
    ssr: false,
  }
)

// ════════════════════════════════════════════════════════════════════════════
// TÙY CHỌN: CỜ BẬT/TẮT CÁC TAB TẠM ẨN ĐỂ TIẾT KIỆM TÀI NGUYÊN (FEATURE FLAGS)
// - Hiện tại Tab 0 "Tổng Quan & Hồ Sơ" đã tích hợp đầy đủ mọi biểu đồ cốt lõi.
// - Tạm cất các tab chưa cần thiết (Cộng đồng, So sánh ngành) để tiết kiệm tài nguyên hệ thống.
// - Khi nào cần triển khai lại tab nào: chỉ cần đổi cờ tương ứng thành `true`.
// ════════════════════════════════════════════════════════════════════════════
const ENABLE_FINANCIAL_CHARTS_TAB = false;
const ENABLE_COMMUNITY_TAB = false; // Tạm ẩn tab Cộng đồng (thảo luận đã có sẵn trong Tab Bài Viết & Sự Kiện)
const ENABLE_PEERS_TAB = false;     // Tạm cất tab So sánh trong ngành

function resolveValidTab(tab: StockDetailTab | string | null | undefined): StockDetailTab {
  const raw = typeof tab === 'string' ? tab.toLowerCase().trim() : ''
  if (!raw || raw === 'overview' || raw === 'tong-quan' || raw === 'do-thi' || raw === 'chart' || raw === 'profile' || raw === 'ho-so') {
    return 'overview'
  }
  if (raw === 'co-tuc' || raw === 'cotuc' || raw === 'dividend' || raw === 'dividends') return 'dividends'
  if (raw === 'charts' || raw === 'financial-charts' || raw === 'tai-chinh' || raw === 'bctc-chart') {
    return ENABLE_FINANCIAL_CHARTS_TAB ? 'charts' : 'overview'
  }
  if (raw === 'articles' || raw === 'news' || raw === 'bai-viet' || raw === 'tin-tuc') return 'articles'
  if (raw === 'community' || raw === 'cong-dong' || raw === 'thao-luan' || raw === 'dien-dan') {
    return ENABLE_COMMUNITY_TAB ? 'community' : 'overview'
  }
  if (raw === 'peers') return ENABLE_PEERS_TAB ? 'peers' : 'overview'
  if (raw === 'financials') return 'financials'
  if (raw === 'reports') return 'reports'
  if (raw === 'agm' || raw === 'dhcd' || raw === 'dhcd-2026' || raw === 'dai-hoi-co-dong') return 'agm'
  if (
    raw === 'bctc' ||
    raw === 'thuyet-minh' ||
    raw === 'thuyetminh' ||
    raw === 'notes' ||
    raw === 'bctc-q4' ||
    raw === 'bctc-quy-4' ||
    raw === 'q4' ||
    raw === 'quy-4' ||
    raw === 'bctc-q3' ||
    raw === 'bctc-quy-3' ||
    raw === 'q3' ||
    raw === 'quy-3' ||
    raw === 'bctc-ban-nien' ||
    raw === 'ban-nien' ||
    raw === 'bannien' ||
    raw === 'bctc-6t' ||
    raw === 'bctc-2025' ||
    raw === 'nam-2025' ||
    raw === 'bctc-nam-2025' ||
    raw === 'bctc-2026' ||
    raw === 'nam-2026' ||
    raw === 'bctc-nam-2026'
  ) {
    return 'bctc'
  }
  if (
    raw === 'bctn' ||
    raw === 'bao-cao-thuong-nien' ||
    raw === 'bctn-2025' ||
    raw === 'bctn-2026' ||
    raw === 'annual-report'
  ) {
    return 'bctn'
  }
  return 'overview'
}

const StockDividendsTab = dynamic(
  () => import('@/components/stock/StockDividendsTab').then((m) => m.StockDividendsTab),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Giao dịch nội bộ và cổ tức" />,
    ssr: false,
  }
)

const StockAgmReportView = dynamic(
  () => import('@/components/stock/StockAgmReportView').then((m) => m.StockAgmReportView),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Đại hội cổ đông" />,
    ssr: false,
  }
)

const StockBctcReportView = dynamic(
  () => import('@/components/stock/StockBctcReportView').then((m) => m.StockBctcReportView),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Báo cáo tài chính chi tiết" />,
    ssr: false,
  }
)

const StockBctnReportView = dynamic(
  () => import('@/components/stock/StockBctnReportView').then((m) => m.StockBctnReportView),
  {
    loading: () => <TabLoadingSkeleton tabLabel="Báo cáo thường niên" />,
    ssr: false,
  }
)

export function StockDetailView({
  stockData,
  relatedStocks = [],
  reports = [],
  detailedSnapshot = null,
  bankAnalysisData = null,
  evaluationData = null,
  companyProfileData = null,
  financialChartQuarter = null,
  financialChartAnnual = null,
  valuationHistory = null,
  dividendHistory = null,
  businessPlanData = null,
  profitStructureQuarter = null,
  profitStructureAnnual = null,
  costBreakdownQuarter = null,
  costBreakdownAnnual = null,
  balanceSheetQuarter = null,
  balanceSheetAnnual = null,
  capexFinancialQuarter = null,
  capexFinancialAnnual = null,
  debtDupontQuarter = null,
  debtDupontAnnual = null,
  agmData = null,
  availableAgmTickers = [],
  bctcDataHopNhat = null,
  bctcDataCongTyMe = null,
  availableBctcTickers = [],
  bctnData = null,
  availableBctnTickers = [],
  hasBctc2026 = false,
  hasBctcQ4 = false,
  hasBctcQ3 = false,
  hasBctcBanNien = false,
  hasBctc2025 = false,
  ktplRate = null,
  hasKtplData = false,
  articlesData = null,
  initialFinancialStatements = null,
  initialFinancialStatementsAnnual = null,
  precomputedOverview = null,
  initialTab = 'overview',
  icbHierarchy = null,
  companyWebsiteMeta = null,
  bctcDocuments = null,
  initialCandles = [],
  redFlagScan = null,
  nowcastSignal = null,
  commodityExposure = null,
  smartMoneyRadar = null,
  initialCompanyReportsCount = 0,
  isLoggedIn = false,
}: StockDetailViewProps) {
  const { isLoggedIn: clientIsLoggedIn, isVip: clientIsVip } = useAuth()
  const effectiveIsLoggedIn = clientIsLoggedIn
  const effectiveIsVip = clientIsVip

  // Hydrate nhẹ (~1ms từ RAM cache VPS) các thông số VIP (ktplRate & báo cáo độc quyền có điểm/target)
  // giúp HTML ISR công khai của /stock/[symbol] không bao giờ lộ dữ liệu VIP.
  const [vipKtplRate, setVipKtplRate] = useState<number | null>(ktplRate)
  const [vipReports, setVipReports] = useState<Report[] | null>(null)

  useEffect(() => {
    setVipKtplRate(ktplRate)
    setVipReports(null)
  }, [stockData.ticker, ktplRate])

  useEffect(() => {
    if (!effectiveIsVip) return
    const controller = new AbortController()
    const sym = stockData.ticker.toUpperCase().trim()
    fetch(`/api/stock/${encodeURIComponent(sym)}/vip-meta`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.isVip) return
        if (data.ktplRate !== undefined) setVipKtplRate(data.ktplRate)
        if (Array.isArray(data.reports) && data.reports.length > 0) {
          setVipReports(data.reports)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [effectiveIsVip, stockData.ticker])

  const effectiveReports = vipReports ?? reports

  const [authModalConfig, setAuthModalConfig] = useState<{ open: boolean; title: string; subtitle: string }>({
    open: false,
    title: 'Đăng nhập tài khoản',
    subtitle: '',
  })
  const [vipModalOpen, setVipModalOpen] = useState(false)
  const [vipModalConfig, setVipModalConfig] = useState<{ title?: string; subtitle?: string }>({})
  // Tab đang hiển thị trên thanh nút bấm (cập nhật NGAY LẬP TỨC để phản hồi giao diện không delay)
  const [activeTab, setActiveTab] = useState<StockDetailTab>(() => resolveValidTab(initialTab))
  const [requestedBctcPeriod, setRequestedBctcPeriod] = useState<string | null>(null)
  const [financialsViewRequest, setFinancialsViewRequest] = useState<{
    subtab: 'kqkd' | 'cdkt'
    period: 'quarter' | 'annual'
    seq: number
  } | null>(null)
  const [lazyProfileData, setLazyProfileData] = useState<CompanyFullProfileData | null>(companyProfileData)
  const [profileIsLockedPreview, setProfileIsLockedPreview] = useState<boolean>(false)
  const profileFetchedRef = useRef<string | null>(companyProfileData ? stockData.ticker : null)

  // ── NGUỒN GIÁ & NẾN THỐNG NHẤT (SINGLE SOURCE OF TRUTH) ──
  // - Lần mở trang: đồng bộ nến 5 năm + quote 1 lần duy nhất.
  // - Định kỳ 60 giây: CHỈ chạy trong giờ giao dịch VN (T2–T6, 08:55–15:05) và chỉ gọi /live-quote (~300 byte thay vì 130 KB nến).
  const [unifiedCandles, setUnifiedCandles] = useState<CandleDataPoint[]>(initialCandles || [])
  const [unifiedQuote, setUnifiedQuote] = useState<UnifiedStockQuote | null>(null)
  const [unifiedMarketLoading, setUnifiedMarketLoading] = useState<boolean>(!initialCandles || initialCandles.length === 0)
  const [marketRefreshTick, setMarketRefreshTick] = useState<number>(0)

  useEffect(() => {
    setUnifiedCandles(initialCandles || [])
    setUnifiedQuote(null)
    setUnifiedMarketLoading(!initialCandles || initialCandles.length === 0)
  }, [stockData.ticker, initialCandles])

  useEffect(() => {
    let isMounted = true
    const controller = new AbortController()
    const sym = stockData.ticker.toUpperCase().trim()

    const fetchInitialCandles = async () => {
      try {
        const res = await fetch(`/api/stock/${encodeURIComponent(sym)}/prices?format=candles&years=5&v=2`, {
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = await res.json()
        if (!isMounted || !data) return

        if (Array.isArray(data.candles) && data.candles.length > 0) {
          setUnifiedCandles(data.candles)
        }
        if (data.latestQuote && data.latestQuote.price > 0) {
          setUnifiedQuote(data.latestQuote)
        }
      } catch {
      } finally {
        if (isMounted) setUnifiedMarketLoading(false)
      }
    }

    const pollLiveQuoteInSession = async () => {
      if (typeof document !== 'undefined' && document.hidden) return
      if (!isVietnamMarketHours()) return
      try {
        const res = await fetch(`/api/stock/${encodeURIComponent(sym)}/live-quote`, {
          signal: controller.signal,
        })
        if (!res.ok) return
        const q = await res.json()
        if (!isMounted || !q || !(q.price > 0)) return

        const priceK = q.priceK ?? q.price / 1000
        setUnifiedQuote({
          price: q.price,
          priceK,
          change: q.change ?? null,
          changePct: q.changePercent ?? null,
          tradingDate: q.tradingDate ?? null,
        })

        // Ghép giá khớp lệnh mới nhất vào nến cuối cùng nếu cùng ngày giao dịch
        setUnifiedCandles((prev) => {
          if (!prev || prev.length === 0) return prev
          const last = prev[prev.length - 1]
          if (q.tradingDate && last.dateStr === q.tradingDate) {
            const next = [...prev]
            next[next.length - 1] = {
              ...last,
              close: priceK,
              high: Math.max(last.high, q.highestPrice ? q.highestPrice / 1000 : priceK),
              low: Math.min(last.low, q.lowestPrice ? q.lowestPrice / 1000 : priceK),
              volume: q.volume != null && q.volume > 0 ? q.volume : last.volume,
            }
            return next
          }
          return prev
        })
      } catch {}
    }

    fetchInitialCandles()
    const timer = setInterval(pollLiveQuoteInSession, 60000)
    return () => {
      isMounted = false
      controller.abort()
      clearInterval(timer)
    }
  }, [stockData.ticker, marketRefreshTick])

  useEffect(() => {
    setLazyProfileData(companyProfileData)
    setProfileIsLockedPreview(false)
    profileFetchedRef.current = companyProfileData ? stockData.ticker : null
  }, [companyProfileData, stockData.ticker])

  useEffect(() => {
    const needsProfile = activeTab === 'overview' || activeTab === 'dividends' || activeTab === 'profile'
    const shouldUpgradeAfterLogin = Boolean(effectiveIsLoggedIn && profileIsLockedPreview)
    if (!needsProfile) return
    if (!shouldUpgradeAfterLogin && (lazyProfileData || profileFetchedRef.current === stockData.ticker)) return
    profileFetchedRef.current = stockData.ticker
    const controller = new AbortController()
    fetch(`/api/stock/${encodeURIComponent(stockData.ticker)}/profile`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!controller.signal.aborted && json?.data) {
          setLazyProfileData(json.data)
          setProfileIsLockedPreview(Boolean(json.isLockedPreview))
        }
      })
      .catch(() => {})
    return () => {
      controller.abort()
    }
  }, [activeTab, lazyProfileData, stockData.ticker, effectiveIsLoggedIn, profileIsLockedPreview])

  const effectiveProfileData = companyProfileData || lazyProfileData
  const [expandedSvgChart, setExpandedSvgChart] = useState<'price' | 'revenue' | 'throughput' | null>(null)
  // Phạm vi hiển thị danh sách cùng ngành ở cuối trang ('l4' chuyên sâu hoặc 'l2' nhóm ngành)
  const [gridScope, setGridScope] = useState<'l4' | 'l2'>('l4')
  // Danh sách các tab đã từng được mount (để giữ cache không phải render lại từ đầu)
  const [mountedTabs, setMountedTabs] = useState<Set<StockDetailTab>>(() => new Set([resolveValidTab(initialTab)]))
  const [loadedArticlesCount, setLoadedArticlesCount] = useState<number | null>(articlesData?.total ?? null)
  const [loadedCompanyReportsCount, setLoadedCompanyReportsCount] = useState<number>(initialCompanyReportsCount)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setLoadedArticlesCount(articlesData?.total ?? null)
  }, [stockData.ticker, articlesData?.total])

  useEffect(() => {
    setLoadedCompanyReportsCount(initialCompanyReportsCount)
  }, [stockData.ticker, initialCompanyReportsCount])

  const handleCompanyReportsTotalLoaded = useCallback((total: number) => {
    setLoadedCompanyReportsCount((prev) => (prev === total ? prev : total))
  }, [])

  // Quản lý thanh điều hướng tab: hỗ trợ cuộn mượt và nút mũi tên trên mọi kích thước màn hình
  const tabsBarWrapperRef = useRef<HTMLDivElement>(null)
  const tabsContainerRef = useRef<HTMLDivElement>(null)
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const checkTabScroll = useCallback(() => {
    const el = tabsContainerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    setCanScrollLeft(scrollLeft > 6)
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6)
  }, [])

  useEffect(() => {
    const el = tabsContainerRef.current
    if (!el) return
    checkTabScroll()
    el.addEventListener('scroll', checkTabScroll, { passive: true })
    window.addEventListener('resize', checkTabScroll)
    return () => {
      el.removeEventListener('scroll', checkTabScroll)
      window.removeEventListener('resize', checkTabScroll)
    }
  }, [checkTabScroll])

  // Tự động cuộn tab đang chọn vào tầm mắt người dùng
  useEffect(() => {
    const btn = tabButtonRefs.current[activeTab]
    if (btn && tabsContainerRef.current) {
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }
    const t = setTimeout(checkTabScroll, 120)
    return () => clearTimeout(t)
  }, [activeTab, checkTabScroll])

  // Tự động lưu mã vào danh sách tìm kiếm gần đây
  useEffect(() => {
    if (stockData?.ticker) {
      const ticker = stockData.ticker.toUpperCase()
      saveRecentSearch({
        id: `stock-${ticker}`,
        ticker,
        title: stockData.company?.name ? `${ticker} - ${stockData.company.name}` : ticker,
        subtitle: `${ticker} · Sàn ${stockData.company?.exchange || 'HOSE'} · Ngành: ${stockData.company?.sector || 'Đại chúng'}`,
        category: 'stock',
        categoryLabel: 'Doanh nghiệp',
        href: `/stock/${encodeURIComponent(ticker)}`,
      })
    }
  }, [
    stockData?.ticker,
    stockData?.company?.name,
    stockData?.company?.exchange,
    stockData?.company?.sector,
  ])

  const scrollTabs = (direction: 'left' | 'right') => {
    const el = tabsContainerRef.current
    if (!el) return
    const scrollAmount = Math.max(200, el.clientWidth * 0.45)
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    })
  }

  const handleTabsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = tabsContainerRef.current
    if (!el) return
    if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > 0) {
      el.scrollLeft += e.deltaY * 0.85
    }
  }

  // Cập nhật khi initialTab thay đổi từ URL bên ngoài (chỉ chạy khi prop initialTab thực sự thay đổi)
  const prevInitialTabRef = useRef(initialTab)
  useEffect(() => {
    if (prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab
      const resolved = resolveValidTab(initialTab)
      setActiveTab(resolved)
      setMountedTabs((prev) => new Set(prev).add(resolved))
    }
  }, [initialTab])

  // Đồng bộ ?tab= từ URL phía Client ngay khi mount (giúp /stock/[symbol] giữ nguyên cache ISR CDN <50ms)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const tabParam = params.get('tab')
    if (tabParam) {
      const rawLower = tabParam.toLowerCase().trim()
      if (rawLower === 'bctc-ban-nien' || rawLower === 'ban-nien' || rawLower === 'bannien' || rawLower === 'bctc-6t') {
        setRequestedBctcPeriod('Ban_Nien_2026')
      } else if (rawLower === 'bctc-2026' || rawLower === 'nam-2026' || rawLower === 'bctc-nam-2026') {
        setRequestedBctcPeriod('BCTC_2026')
      } else if (rawLower === 'bctc-2025' || rawLower === 'nam-2025' || rawLower === 'bctc-nam-2025') {
        setRequestedBctcPeriod('BCTC_2025')
      } else if (rawLower === 'bctc-q4' || rawLower === 'bctc-quy-4' || rawLower === 'q4' || rawLower === 'quy-4') {
        setRequestedBctcPeriod('Quy_4_2026')
      } else if (rawLower === 'bctc-q3' || rawLower === 'bctc-quy-3' || rawLower === 'q3' || rawLower === 'quy-3') {
        setRequestedBctcPeriod('Quy_3_2026')
      }
      const resolved = resolveValidTab(tabParam)
      setActiveTab(resolved)
      setMountedTabs((prev) => (prev.has(resolved) ? prev : new Set(prev).add(resolved)))
    }
  }, [stockData.ticker])

  // Lắng nghe nút Back/Forward của trình duyệt để đồng bộ tab
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      const tabParam = params.get('tab') as StockDetailTab | null
      const resolved = resolveValidTab(tabParam)
      setActiveTab(resolved)
      setMountedTabs((prev) => new Set(prev).add(resolved))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Chỉ nạp trước các tab nhẹ khi rê chuột; TUYỆT ĐỐI không hover-prefetch các tab có quota/nặng (BCTC chi tiết, ĐHĐCĐ, BCTN)
  // để tránh trừ oan lượt xem hàng ngày và tránh gọi thừa API khi người dùng chỉ lướt chuột qua thanh tab.
  const prefetchTab = useCallback((tabId: StockDetailTab) => {
    if (
      tabId === 'financials' ||
      tabId === 'bctc' ||
      tabId === 'bctc-q4' ||
      tabId === 'bctc-q3' ||
      tabId === 'bctc-ban-nien' ||
      tabId === 'bctc-2025' ||
      tabId === 'agm' ||
      tabId === 'bctn'
    ) {
      return
    }
    setMountedTabs((prev) => {
      if (prev.has(tabId)) return prev
      return new Set(prev).add(tabId)
    })
  }, [])

  // Nhẹ nhàng nạp trước tab biểu đồ tài chính sau 2.5s khi người dùng đã xem xong tổng quan (chỉ chạy khi cờ bật)
  useEffect(() => {
    if (!ENABLE_FINANCIAL_CHARTS_TAB) return
    const timer = setTimeout(() => {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        window.requestIdleCallback(() => {
          setMountedTabs((prev) => new Set(prev).add('charts'))
        })
      } else {
        setMountedTabs((prev) => new Set(prev).add('charts'))
      }
    }, 2500)
    return () => clearTimeout(timer)
  }, [])

  const scrollToTabsBar = useCallback(() => {
    if (typeof window === 'undefined') return
    const el = tabsBarWrapperRef.current
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY - 68
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }, [])

  const handleTabChange = (tabId: StockDetailTab, options?: { scrollToTop?: boolean }) => {
    if (tabId === activeTab) return

    // 1. Chuyển tab trên thanh điều hướng & cập nhật URL NGAY LẬP TỨC (0ms)
    setActiveTab(tabId)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (tabId === 'charts') {
        url.searchParams.set('tab', 'financial-charts')
      } else {
        url.searchParams.set('tab', tabId)
      }
      if (tabId !== 'financials') {
        url.searchParams.delete('subtab')
        url.searchParams.delete('period')
      }
      window.history.pushState({ tab: tabId }, '', url.toString())
    }

    // 2. Kích hoạt mount tab bằng concurrent transition tức thì, không gây lag giao diện
    if (!mountedTabs.has(tabId)) {
      startTransition(() => {
        setMountedTabs((prev) => new Set(prev).add(tabId))
      })
    }

    if (options?.scrollToTop) {
      scrollToTabsBar()
    }
  }

  const handleOpenFullFinancials = (subtab: 'kqkd' | 'cdkt', period: 'quarter' | 'annual') => {
    setFinancialsViewRequest((prev) => ({
      subtab,
      period,
      seq: (prev?.seq || 0) + 1,
    }))
    setActiveTab('financials')
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', 'financials')
      url.searchParams.set('subtab', subtab)
      url.searchParams.set('period', period)
      window.history.pushState({ tab: 'financials', subtab, period }, '', url.toString())
    }
    if (!mountedTabs.has('financials')) {
      startTransition(() => {
        setMountedTabs((prev) => new Set(prev).add('financials'))
      })
    }
    scrollToTabsBar()
  }

  const {
    ticker,
    company,
    profile,
    market,
    valuation,
    financials = [],
    shareholders = [],
    price_weekly = [],
    throughput = [],
    is_port = false,
    coreCard = null,
  } = stockData

  const rawWebsite = companyWebsiteMeta?.website?.trim()
  const websiteUrl = rawWebsite
    ? (rawWebsite.startsWith('http://') || rawWebsite.startsWith('https://') ? rawWebsite : `https://${rawWebsite}`)
    : null

  // 1. Tính toán biến động giá 1 năm và YTD từ price_weekly (hoặc trực tiếp từ unifiedCandles để không nhân đôi 31KB trong SSR)
  const priceChanges = useMemo(() => {
    const series: Array<{ d: string; c: number }> =
      price_weekly && price_weekly.length >= 2
        ? price_weekly
        : unifiedCandles && unifiedCandles.length >= 2
          ? unifiedCandles.map((cd) => ({ d: cd.time, c: cd.close }))
          : []

    if (series.length < 2) {
      return { ytd: null, y1: null, lastDate: null }
    }
    const last = series[series.length - 1]
    const lastPrice = last.c
    const year = last.d.slice(0, 4)

    // YTD base: first entry of the current year
    let ytdBase: number | null = null
    for (let i = 0; i < series.length; i++) {
      if (series[i].d >= `${year}-01-01`) {
        ytdBase = series[i].c
        break
      }
    }
    const ytd = ytdBase ? ((lastPrice - ytdBase) / ytdBase) * 100 : null

    // 1-Year base
    const d = new Date(last.d)
    let y1: number | null = null
    if (!isNaN(d.getTime())) {
      const oneYrAgo = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate())
      const y1Ref = oneYrAgo.toISOString().slice(0, 10)
      let y1Base: number | null = null
      for (let i = 0; i < series.length; i++) {
        if (series[i].d >= y1Ref) {
          y1Base = series[i].c
          break
        }
      }
      if (y1Base) {
        y1 = ((lastPrice - y1Base) / y1Base) * 100
      }
    }

    return { ytd, y1, lastDate: last.d }
  }, [price_weekly, unifiedCandles])

  // 2. Sắp xếp báo cáo tài chính đa năm (Mới nhất lên đầu)
  const sortedFinancials = useMemo(() => {
    return [...financials].sort((a, b) => b.year - a.year)
  }, [financials])

  // 3. Chuẩn bị dữ liệu cho biểu đồ Doanh thu & LNST đa năm
  const chartFinancials = useMemo(() => {
    return [...financials].sort((a, b) => a.year - b.year)
  }, [financials])

  const latestFin = sortedFinancials[0] || null
  const latestDiv = latestFin?.dividend ?? null
  const divYield =
    latestDiv != null && market.price != null && market.price > 0
      ? (latestDiv / (market.price * 1000)) * 100
      : null

  const hasReports = effectiveReports.length > 0

  // Tỷ lệ trích Quỹ khen thưởng phúc lợi (KTPL) & P/E thực tế sau KTPL
  const bonusWelfareRate = useMemo(() => {
    // 1. Ưu tiên prop ktplRate / VIP hydrated vipKtplRate
    if (vipKtplRate != null && vipKtplRate !== undefined) {
      return vipKtplRate
    }
    // 2. Tiếp theo từ dữ liệu Nghị quyết ĐHĐCĐ mới nhất
    if (agmData?.ktplRate != null && agmData.ktplRate !== undefined) {
      return agmData.ktplRate
    }
    // 3. Fallback từ báo cáo phân tích chuyên sâu
    const rep = effectiveReports.find((r) => r.bonusWelfareRate != null && r.bonusWelfareRate !== undefined)
    return rep?.bonusWelfareRate ?? null
  }, [vipKtplRate, agmData, effectiveReports])

  // Giá live thống nhất toàn trang (khớp 100% với StockEvaluationHeader & Biểu đồ nến)
  const currentPrice =
    unifiedQuote?.price != null && unifiedQuote.price > 0
      ? unifiedQuote.price
      : evaluationData?.price != null && evaluationData.price > 0
        ? evaluationData.price
        : market.price != null && market.price > 0
          ? market.price * 1000
          : null
  const epsVal = evaluationData?.metrics?.eps ?? valuation?.eps ?? null
  const bvpsVal = evaluationData?.metrics?.bvps ?? valuation?.bvps ?? null
  const basePE =
    epsVal != null && epsVal <= 0
      ? null
      : currentPrice != null && currentPrice > 0 && epsVal != null && epsVal > 0
        ? currentPrice / epsVal
        : (evaluationData?.metrics?.pe ?? valuation?.pe ?? null)
  const basePB =
    bvpsVal != null && bvpsVal <= 0
      ? null
      : currentPrice != null && currentPrice > 0 && bvpsVal != null && bvpsVal > 0
        ? currentPrice / bvpsVal
        : (evaluationData?.metrics?.pb ?? valuation?.pb ?? null)

  const adjustedPE = useMemo(() => {
    if (basePE == null || basePE <= 0 || bonusWelfareRate == null) return null
    if (bonusWelfareRate >= 100) return null
    return basePE / (1 - bonusWelfareRate / 100)
  }, [basePE, bonusWelfareRate])


  const isDelisted = company?.status === 'delisted'
  const isSuspended = company?.status === 'suspended'
  const isInactive = company?.status === 'inactive'
  const hasWarning = isDelisted || isSuspended || isInactive || company?.status_note

  const handleCopy = async () => {
    if (typeof window === 'undefined') return
    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`
      await navigator.clipboard.writeText(cleanUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Bỏ qua an toàn nếu trình duyệt chặn quyền clipboard
    }
  }

  // Tự động tạo tóm tắt hồ sơ & pills từ subtitle + mảng kinh doanh khi coreCard thiếu snippet (phủ 99,9% mã)
  const { profileSummaryText, profilePills } = useMemo(() => {
    const rawSnippet = decodeHtmlEntities(coreCard?.snippet).trim()
    const rawSubtitle = decodeHtmlEntities(coreCard?.subtitle).trim()
    const rawProfile = decodeHtmlEntities(profile).trim()

    let summary = rawSnippet
    if (!summary) {
      const parts: string[] = []
      if (rawProfile && rawProfile !== rawSubtitle) {
        parts.push(rawProfile)
      } else if (rawSubtitle) {
        parts.push(`${decodeHtmlEntities(coreCard?.companyName || company.name)} hoạt động trong lĩnh vực ${rawSubtitle}.`)
      }
      if (coreCard?.segments && coreCard.segments.length > 0) {
        const segNames = coreCard.segments
          .slice(0, 3)
          .map((s) => decodeHtmlEntities(s.segment).trim())
          .filter(Boolean)
        if (segNames.length > 0) {
          parts.push(`Các mảng kinh doanh cốt lõi bao gồm: ${segNames.join('; ')}.`)
        }
      }
      summary = parts.join(' ').trim() || 'Chưa có mô tả chi tiết hoạt động doanh nghiệp.'
    }

    const explicitPills = (coreCard?.pills || [])
      .map((p) => decodeHtmlEntities(p).trim())
      .filter(Boolean)
    const fallbackPills =
      explicitPills.length > 0
        ? explicitPills
        : Array.from(
            new Set(
              (coreCard?.segments || [])
                .map((s) => decodeHtmlEntities(s.tag).trim())
                .filter((t) => t.length > 0 && t.length <= 42)
            )
          ).slice(0, 5)

    return {
      profileSummaryText: summary,
      profilePills: fallbackPills,
    }
  }, [coreCard, company.name, profile])

  const hasProfileEnhancementData =
    (effectiveProfileData?.ownership?.shareholders?.length ?? 0) > 0 ||
    (effectiveProfileData?.subsidiaries?.length ?? 0) > 0

  // 5. SVG Biểu đồ giá 5 năm (Weekly) — bỏ qua tính toán khi tab Biểu đồ bị ẩn
  const priceChartSvg = useMemo(() => {
    if (!ENABLE_FINANCIAL_CHARTS_TAB || !price_weekly || price_weekly.length < 2) return null
    const data = price_weekly.slice(-260)
    const W = 620
    const H = 220
    const padL = 46
    const padR = 16
    const padT = 12
    const padB = 26
    const volH = 34
    const plotH = H - padT - padB - volH

    const cs = data.map((p) => p.c)
    const vs = data.map((p) => p.v)
    const cmin = Math.min(...cs) * 0.97
    const cmax = Math.max(...cs) * 1.03
    const vmax = Math.max(...vs) || 1
    const denom = data.length - 1 || 1

    const xPos = (i: number) => padL + (i * (W - padL - padR)) / denom
    const yPos = (c: number) => padT + (1 - (c - cmin) / (cmax - cmin || 1)) * plotH
    const vyPos = (v: number) => H - padB - (v / vmax) * volH

    const gridLines = []
    for (let gi = 0; gi <= 3; gi++) {
      const gyy = padT + (gi * plotH) / 3
      const gval = cmax - (gi * (cmax - cmin)) / 3
      gridLines.push({
        y: gyy,
        label: fmt(gval, gval < 100 ? 1 : 0),
      })
    }

    const bw = Math.max(1, ((W - padL - padR) / data.length) * 0.6)
    const volBars = data.map((p, i) => {
      const vy = vyPos(p.v)
      const vh = Math.max(0, H - padB - vy)
      return {
        x: xPos(i) - bw / 2,
        y: vy,
        width: bw,
        height: vh,
      }
    })

    const li = data.length - 1
    let areaD = `M ${xPos(0).toFixed(1)} ${yPos(data[0].c).toFixed(1)}`
    data.forEach((p, i) => {
      areaD += ` L ${xPos(i).toFixed(1)} ${yPos(p.c).toFixed(1)}`
    })
    areaD += ` L ${xPos(li).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xPos(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`

    let lineD = `M ${xPos(0).toFixed(1)} ${yPos(data[0].c).toFixed(1)}`
    data.forEach((p, i) => {
      lineD += ` L ${xPos(i).toFixed(1)} ${yPos(p.c).toFixed(1)}`
    })

    let lastYr = ''
    const yearMarkers: { x: number; yr: string }[] = []
    data.forEach((p, i) => {
      const yr = p.d.slice(0, 4)
      if (yr !== lastYr && i > 0) {
        lastYr = yr
        yearMarkers.push({ x: xPos(i), yr })
      }
    })

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotH,
      gridLines,
      volBars,
      areaD,
      lineD,
      lastDot: { x: xPos(li), y: yPos(data[li].c) },
      yearMarkers,
      lastPrice: data[li].c,
    }
  }, [price_weekly])

  // 6. SVG Biểu đồ Doanh thu & LNST đa năm
  const revChartData = useMemo(() => {
    if (!ENABLE_FINANCIAL_CHARTS_TAB || !chartFinancials || chartFinancials.length < 2) return null
    const data = chartFinancials.slice(-16)
    const W = 620
    const H = 220
    const padL = 46
    const padR = 46
    const padT = 16
    const padB = 26
    const plotH = H - padT - padB
    const plotW = W - padL - padR

    const revs = data.map((d) => d.revenue || 0)
    const profs = data.map((d) => d.profit || 0)
    const nms = data.map((d) => d.net_margin).filter((v): v is number => v != null)

    const maxRev = Math.max(...revs, ...profs, 1)
    const minVal = Math.min(...profs, 0)
    const hasNeg = minVal < 0
    const valRange = maxRev - minVal || 1

    const yVal = (v: number) => padT + (1 - (v - minVal) / valRange) * plotH
    const y0 = yVal(0)

    const minNm = nms.length ? Math.min(...nms, 0) : 0
    const maxNm = nms.length ? Math.max(...nms, 20) : 20
    const nmRange = maxNm - minNm || 1
    const yNm = (nm: number) => padT + (1 - (nm - minNm) / nmRange) * plotH

    const n = data.length
    const slotW = plotW / n
    const groupW = slotW * 0.76
    const barW = Math.max(2, (groupW - 2) / 2)

    const bars = data.map((d, i) => {
      const cx = padL + (i + 0.5) * slotW
      const r = d.revenue || 0
      const p = d.profit || 0

      const ry = yVal(Math.max(0, r))
      const rh = Math.max(1, Math.abs(yVal(r) - y0))

      const py = p >= 0 ? yVal(p) : y0
      const ph = Math.max(1, Math.abs(yVal(p) - y0))

      return {
        year: d.year,
        cx,
        revBar: { x: cx - groupW / 2, y: ry, w: barW, h: rh, val: r },
        profBar: { x: cx - groupW / 2 + barW + 2, y: py, w: barW, h: ph, val: p, isNeg: p < 0 },
        netMargin: d.net_margin ?? null,
      }
    })

    const nmPts = bars
      .filter((b) => b.netMargin != null)
      .map((b) => ({ cx: b.cx, py: yNm(b.netMargin!), val: b.netMargin! }))

    let nmLineD = ''
    if (nmPts.length >= 2) {
      nmLineD = `M ${nmPts[0].cx.toFixed(1)} ${nmPts[0].py.toFixed(1)}`
      for (let i = 1; i < nmPts.length; i++) {
        nmLineD += ` L ${nmPts[i].cx.toFixed(1)} ${nmPts[i].py.toFixed(1)}`
      }
    }

    const leftGrid = []
    for (let gi = 0; gi <= 3; gi++) {
      const gval = minVal + (gi * valRange) / 3
      const gy = yVal(gval)
      leftGrid.push({ y: gy, label: fmt(gval / 1000, gval > 10000 ? 0 : 1) })
    }

    const rightGrid = []
    for (let gi = 0; gi <= 3; gi++) {
      const nmVal = minNm + (gi * nmRange) / 3
      const gy = yNm(nmVal)
      rightGrid.push({ y: gy, label: `${fmt(nmVal, 0)}%` })
    }

    return {
      W,
      H,
      padL,
      padR,
      padB,
      leftGrid,
      rightGrid,
      bars,
      nmLineD,
      nmDots: nmPts,
      hasNeg,
      y0,
    }
  }, [chartFinancials])

  // 7. Biểu đồ sản lượng cảng biển (nếu có)
  const tpChartData = useMemo(() => {
    if (!ENABLE_FINANCIAL_CHARTS_TAB || !is_port || !throughput || throughput.length < 2) return null
    const W = 620
    const H = 200
    const padL = 46
    const padR = 16
    const padT = 16
    const padB = 26
    const plotH = H - padT - padB
    const plotW = W - padL - padR

    const vals = throughput.map((t) => t.dwt ?? t.vessels ?? 0)
    const maxVal = Math.max(...vals, 1) * 1.1

    const yVal = (v: number) => padT + (1 - v / maxVal) * plotH
    const n = throughput.length
    const slotW = plotW / n
    const barW = Math.max(6, slotW * 0.55)

    const bars = throughput.map((t, i) => {
      const v = t.dwt ?? t.vessels ?? 0
      const cx = padL + (i + 0.5) * slotW
      const y = yVal(v)
      const h = Math.max(2, H - padB - y)
      return {
        year: t.year,
        cx,
        bx: cx - barW / 2,
        by: y,
        bw: barW,
        barH: h,
        val: v,
      }
    })

    const grid = []
    for (let gi = 0; gi <= 3; gi++) {
      const gval = (gi * maxVal) / 3
      grid.push({ y: yVal(gval), label: fmt(gval, 1) })
    }

    return { W, H, padL, padR, padB, grid, bars }
  }, [is_port, throughput])

  // Cấu hình danh sách các Tabs chuẩn (hỗ trợ cả nhãn đầy đủ và nhãn gọn cho màn hình laptop/máy tính nhỏ)
  const TABS = useMemo(() => {
    const list: Array<{
      id: StockDetailTab
      label: string
      shortLabel: string
      icon: any
      iconColor: string
      badge?: string
    }> = [
      {
        id: 'overview' as StockDetailTab,
        label: 'Tổng Quan & Hồ Sơ',
        shortLabel: 'Tổng quan & Hồ sơ',
        icon: TrendingUp,
        iconColor: 'text-emerald-500',
        badge: 'LIVE',
      },
      {
        id: 'financials' as StockDetailTab,
        label: 'Báo Cáo Tài Chính',
        shortLabel: 'BCTC',
        icon: FileSpreadsheet,
        iconColor: 'text-amber-500',
      },
      {
        id: 'dividends' as StockDetailTab,
        label: 'Giao Dịch Nội Bộ và Cổ Tức',
        shortLabel: 'GD nội bộ & Cổ tức',
        icon: Coins,
        iconColor: 'text-amber-500',
        badge: dividendHistory?.events && dividendHistory.events.length > 0
          ? `${dividendHistory.events.length}`
          : undefined,
      },
    ]

    if (ENABLE_FINANCIAL_CHARTS_TAB) {
      list.push({
        id: 'charts' as StockDetailTab,
        label: 'Biểu Đồ Tài Chính',
        shortLabel: 'Biểu đồ BCTC',
        icon: BarChart3,
        iconColor: 'text-blue-500',
        badge: 'PRO',
      })
    }

    const articlesTotal = loadedArticlesCount ?? articlesData?.total ?? 0
    list.push({
      id: 'articles' as StockDetailTab,
      label: 'Bài Viết & Sự Kiện',
      shortLabel: 'Bài viết',
      icon: Newspaper,
      iconColor: 'text-amber-500',
      badge: articlesTotal > 0 ? `${articlesTotal}` : undefined,
    })

    if (ENABLE_COMMUNITY_TAB) {
      list.push({
        id: 'community' as StockDetailTab,
        label: 'Cộng Đồng',
        shortLabel: 'Cộng đồng',
        icon: MessageSquare,
        iconColor: 'text-sky-500',
      })
    }


    if (ENABLE_PEERS_TAB) {
      list.push({
        id: 'peers' as StockDetailTab,
        label: 'So sánh trong ngành',
        shortLabel: 'So sánh',
        icon: Users,
        iconColor: 'text-violet-500',
      })
    }

    const totalReportsBadgeCount = effectiveReports.length + loadedCompanyReportsCount
    list.push(
      {
        id: 'reports' as StockDetailTab,
        label: 'Báo Cáo Phân Tích',
        shortLabel: 'Báo cáo',
        icon: FileText,
        iconColor: 'text-sky-500',
        badge: totalReportsBadgeCount > 0 ? `${totalReportsBadgeCount}` : undefined,
      },
      {
        id: 'agm' as StockDetailTab,
        label: 'ĐHĐCĐ',
        shortLabel: 'ĐHĐCĐ',
        icon: Vote,
        iconColor: 'text-purple-400',
        badge: (agmData?.hasReport || availableAgmTickers?.includes(ticker))
          ? String(agmData?.year ?? 2026)
          : undefined,
      },
      {
        id: 'bctc' as StockDetailTab,
        label: 'BCTC Đầy Đủ & Chi Tiết',
        shortLabel: 'BCTC Chi Tiết',
        icon: ScrollText,
        iconColor: 'text-emerald-400',
        badge: (hasBctc2026 || hasBctcQ4 || hasBctcQ3 || hasBctcBanNien || hasBctc2025 || bctcDataHopNhat?.hasReport || bctcDataCongTyMe?.hasReport || availableBctcTickers?.includes(ticker)) ? 'MỚI' : undefined,
      },
      {
        id: 'bctn' as StockDetailTab,
        label: 'Báo Cáo Thường Niên',
        shortLabel: 'BCTN',
        icon: BookOpen,
        iconColor: 'text-indigo-400',
        badge: bctnData?.hasReport ? String(bctnData.year) : availableBctnTickers?.includes(ticker) ? 'MỚI' : undefined,
      },
    )

    return list
  }, [agmData, articlesData, loadedArticlesCount, loadedCompanyReportsCount, bctcDataHopNhat, bctcDataCongTyMe, bctnData, dividendHistory, availableAgmTickers, availableBctcTickers, availableBctnTickers, hasBctc2026, hasBctcQ4, hasBctcQ3, hasBctcBanNien, hasBctc2025, effectiveReports.length, ticker])

  return (
    <div className="space-y-5 pb-12 w-full">
      {/* ── 0. BREADCRUMB & ACTION BAR ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Link
            href="/"
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Trang chủ</span>
          </Link>
          <span className="text-muted-foreground/40">/</span>
          <Link
            href="/tra-cuu"
            className="transition-colors hover:text-foreground"
          >
            Tra cứu
          </Link>
          {company.sector && (
            <>
              <span className="hidden sm:inline text-muted-foreground/40">/</span>
              <Link
                href="/nganh"
                className="hidden sm:inline max-w-[180px] truncate transition-colors hover:text-foreground"
                title={company.sector}
              >
                {company.sector}
              </Link>
            </>
          )}
          <span className="text-muted-foreground/40">/</span>
          <span className="font-mono font-bold text-foreground">{ticker}</span>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {websiteUrl && (
            <a
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs transition-all hover:bg-muted hover:border-emerald-500/50 hover:text-emerald-500 cursor-pointer group"
              title={`Mở website chính thức của ${company.name} (${companyWebsiteMeta?.website})`}
            >
              <Globe className="size-3.5 text-emerald-500 group-hover:scale-110 transition-transform" />
              <span className="hidden sm:inline">Website</span>
              <ArrowUpRight className="size-3 text-muted-foreground group-hover:text-emerald-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          )}

          {(() => {
            const peerTickers = relatedStocks
              .filter((s) => s.t && s.t.toUpperCase() !== ticker.toUpperCase())
              .sort((a, b) => (b.cap ?? 0) - (a.cap ?? 0))
              .slice(0, 2)
              .map((s) => s.t.toUpperCase())
            const compareUrl = `/so-sanh?ma=${encodeURIComponent([ticker.toUpperCase(), ...peerTickers].join(','))}`
            return (
              <Link
                href={compareUrl}
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 shadow-2xs transition-all hover:bg-emerald-500/20 hover:border-emerald-500/60"
                title={
                  peerTickers.length > 0
                    ? `So sánh ${ticker} với ${peerTickers.join(', ')} cùng ngành`
                    : `So sánh ${ticker} với các cổ phiếu khác`
                }
              >
                <GitCompareArrows className="size-3.5" />
                <span className="hidden sm:inline">So sánh</span>
              </Link>
            )
          })()}

          <WatchlistStarButton ticker={ticker} showLabel size="sm" />
          <AiExportButton ticker={ticker} companyName={company.name} />

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-muted cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-500" />
                <span className="text-emerald-500">Đã sao chép link</span>
              </>
            ) : (
              <>
                <Share2 className="size-3.5" />
                <span>Chia sẻ</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── 1. HEADER CÔNG TY & CẢNH BÁO ── */}
      {hasWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
          <ShieldAlert className="size-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Lưu ý cổ phiếu: </span>
            <span>
              {company.status_note ||
                (isDelisted
                  ? 'Cổ phiếu đã huỷ niêm yết.'
                  : isSuspended
                  ? 'Cổ phiếu đang bị tạm ngừng giao dịch.'
                  : 'Cổ phiếu trong diện cảnh báo/kiểm soát.')}
            </span>
          </div>
        </div>
      )}

      {/* ── 1. HEADER CÔNG TY & 2. BẢNG TỔNG HỢP KPI (THU GỌN LIỀN MẠCH) ── */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="font-mono text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              {ticker}
            </h1>
            <QuickTickerSwitcher currentTicker={ticker} />
            {company.exchange && (
              <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-secondary-foreground uppercase">
                {company.exchange}
              </span>
            )}
            <h2 className="text-sm sm:text-base font-semibold text-muted-foreground truncate max-w-xl">
              {company.name}
            </h2>
            {company.sector && (
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                {company.sector}
              </span>
            )}
            {company.icb_l1 && company.icb_l1 !== company.sector && (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground hidden md:inline-flex">
                {company.icb_l1}
              </span>
            )}
          </div>
        </div>

        {/* ── 2. BẢNG TỔNG HỢP: ĐÁNH GIÁ 360° & GIÁ + 12 CHỈ TIÊU KPI ── */}
        <StockEvaluationHeader
          stockData={stockData}
          evaluationData={evaluationData}
          priceChanges={priceChanges}
          ktplRate={bonusWelfareRate}
          hasKtplData={hasKtplData}
          isLoggedIn={effectiveIsLoggedIn}
          isVip={effectiveIsVip}
          sharedQuote={unifiedQuote}
          sharedCandles={unifiedCandles}
          useSharedSource={true}
        />
      </div>

      {/* ── 3. THANH ĐIỀU HƯỚNG TAB CHÍNH (TƯƠNG THÍCH MỌI KÍCH THƯỚC MÀN HÌNH TỪ LAPTOP ĐẾN DESKTOP) ── */}
      <div ref={tabsBarWrapperRef} className="sticky top-14 z-30 group">
        {/* Nút lướt sang trái khi nội dung bị tràn trên màn hình nhỏ */}
        {canScrollLeft && (
          <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pr-3 pl-1 bg-gradient-to-r from-card via-card/95 to-transparent rounded-l-2xl">
            <button
              type="button"
              onClick={() => scrollTabs('left')}
              className="flex size-7 sm:size-8 items-center justify-center rounded-xl bg-background/90 text-foreground shadow-md border border-border/80 hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer touch-manipulation"
              title="Xem các tab trước"
              aria-label="Xem các tab trước"
            >
              <ChevronLeft className="size-4" />
            </button>
          </div>
        )}

        {/* Danh sách tab co giãn thông minh, tự động thu gọn nhãn trên laptop và hỗ trợ con lăn chuột */}
        <div
          ref={tabsContainerRef}
          onWheel={handleTabsWheel}
          className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card/95 p-1 sm:p-1.5 backdrop-blur-md shadow-xs scrollbar-none scroll-smooth touch-pan-x w-full"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabButtonRefs.current[tab.id] = el
                }}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                onMouseEnter={() => prefetchTab(tab.id)}
                onTouchStart={() => prefetchTab(tab.id)}
                className={cn(
                  'group relative flex items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[38px] touch-manipulation active:scale-95',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                )}
              >
                <Icon
                  className={cn(
                    'size-3.5 sm:size-4 shrink-0 transition-colors',
                    isActive ? 'text-primary-foreground' : tab.iconColor
                  )}
                />
                {/* Trên màn hình lớn (xl+) hiện tên đầy đủ, trên laptop/màn hình nhỏ hiện tên ngắn gọn để vừa vặn */}
                <span className="hidden xl:inline">{tab.label}</span>
                <span className="xl:hidden">{tab.shortLabel}</span>
                {tab.badge ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase leading-none',
                      isActive
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : tab.badge === 'LIVE'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : tab.badge === 'MỚI' || tab.badge === 'NEW'
                            ? 'bg-sky-500/15 text-sky-400 border border-sky-500/25'
                            : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Nút lướt sang phải khi màn hình nhỏ bị tràn */}
        {canScrollRight && (
          <div className="absolute right-0 top-0 bottom-0 z-10 flex items-center pl-3 pr-1 bg-gradient-to-l from-card via-card/95 to-transparent rounded-r-2xl">
            <button
              type="button"
              onClick={() => scrollTabs('right')}
              className="flex size-7 sm:size-8 items-center justify-center rounded-xl bg-background/90 text-foreground shadow-md border border-border/80 hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer"
              title="Xem thêm tab tiếp theo"
              aria-label="Xem thêm tab tiếp theo"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>

      {/* ── 4. NỘI DUNG TỪNG TAB ── */}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 0: TỔNG QUAN & HỒ SƠ DOANH NGHIỆP                      */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('overview') && (
        <div className={cn("space-y-5 animate-in fade-in-50 duration-200", activeTab !== 'overview' && "hidden")}>
          {/* DẢI NHẢY MỤC NHANH & MỐC DỮ LIỆU MỚI NHẤT */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-0.5 text-[11.5px]">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              <span className="shrink-0 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                Đi nhanh:
              </span>
              {[
                { id: 'overview-chart', label: 'Đồ thị & Sổ lệnh' },
                ...(nowcastSignal || commodityExposure || redFlagScan || smartMoneyRadar
                  ? [{ id: 'overview-signals', label: 'Tín hiệu & Rủi ro' }]
                  : []),
                { id: 'overview-financials', label: 'Tài chính nhanh' },
                { id: 'overview-valuation', label: 'Định giá P/E · P/B' },
                { id: 'overview-market', label: 'Khuyến nghị & Nội bộ' },
                ...(relatedStocks.length > 0 ? [{ id: 'overview-peers', label: 'Cùng ngành' }] : []),
                { id: 'overview-profile', label: 'Hồ sơ & Cổ đông' },
              ].map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="shrink-0 rounded-full border border-border/80 bg-card/80 px-2.5 py-1 font-semibold text-muted-foreground hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-400 transition-colors"
                >
                  {sec.label}
                </a>
              ))}
            </div>

            {(() => {
              const latestPriceDate =
                unifiedQuote?.tradingDate ||
                evaluationData?.tradingDate ||
                (priceChanges.lastDate ? fmtDateVN(priceChanges.lastDate) : null)
              const latestFsLabel =
                precomputedOverview?.incomeQuarter?.latestLabel ||
                precomputedOverview?.incomeAnnual?.latestLabel ||
                null
              if (!latestPriceDate && !latestFsLabel) return null
              return (
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-muted-foreground">
                  {latestPriceDate && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      Giá: {latestPriceDate}
                    </span>
                  )}
                  {latestFsLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-card/80 px-2 py-0.5 font-semibold text-foreground/80">
                      BCTC: {latestFsLabel}
                    </span>
                  )}
                  {loadedCompanyReportsCount > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-border/80 bg-card/80 px-2 py-0.5 font-semibold text-muted-foreground">
                      CTCK: {loadedCompanyReportsCount} BC
                    </span>
                  )}
                </div>
              )
            })()}
          </div>

          {/* HÀNG 1 (HERO): Đồ Thị Nến Kỹ Thuật (Trái 8/12) & Sổ Lệnh + Khớp Lệnh Đóng Cửa (Phải 4/12) */}
          <div id="overview-chart" className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {/* Cột Trái (lg:col-span-8): Đồ Thị Kỹ Thuật Nến */}
            <div className="lg:col-span-8 flex flex-col min-w-0">
              <TradingViewCandleChart
                symbol={ticker}
                companyName={company?.name}
                initialCandles={initialCandles}
                sharedCandles={unifiedCandles}
                sharedQuote={unifiedQuote}
                externalLoading={unifiedMarketLoading}
                onRequestRefresh={() => setMarketRefreshTick((n) => n + 1)}
                className="w-full h-[460px] sm:h-[520px] lg:h-[580px]"
              />
            </div>

            {/* Cột Phải (lg:col-span-4): Sổ Lệnh 3 Bước Giá Đóng Cửa & Lịch Sử Khớp Lệnh Trong Phiên */}
            <div className="lg:col-span-4 flex flex-col min-w-0">
              <StockOrderBookCard
                symbol={ticker}
                className="w-full h-[480px] sm:h-[520px] lg:h-[580px]"
              />
            </div>
          </div>

          {/* HÀNG 1B: TÍN HIỆU THÔNG MINH & SỨC KHỎE NHANH (NOWCAST THỰC ĐỊA + HÀNG HÓA TÁC ĐỘNG + 6 CỜ RỦI RO + RADAR DÒNG TIỀN) */}
          {(nowcastSignal || commodityExposure || redFlagScan || smartMoneyRadar) && (
            <div id="overview-signals" className="scroll-mt-28 space-y-2.5">
              {nowcastSignal && (
                <StockNowcastCard
                  signal={nowcastSignal}
                  companyName={company.name}
                />
              )}
              {commodityExposure && (
                <StockCommoditiesCard
                  exposure={commodityExposure}
                  companyName={company.name}
                />
              )}
              {redFlagScan && (
                <StockRedFlagScanner
                  result={redFlagScan}
                  isVip={effectiveIsVip}
                  ktplRate={bonusWelfareRate}
                />
              )}
              {smartMoneyRadar && <StockSmartMoneyRadar radar={smartMoneyRadar} />}
            </div>
          )}

          {/* HÀNG 2: CẶP CARD TÓM TẮT TÀI CHÍNH NHANH (KẾT QUẢ KINH DOANH & TÀI SẢN/NGUỒN VỐN) */}
          <div id="overview-financials" className="scroll-mt-28">
            <FinancialOverviewSummaryCards
              ticker={ticker}
              quarterData={initialFinancialStatements}
              annualData={initialFinancialStatementsAnnual}
              precomputedOverview={precomputedOverview}
              onViewFullReport={handleOpenFullFinancials}
            />
          </div>

          {/* HÀNG 3: CẶP BIỂU ĐỒ ĐỊNH GIÁ LỊCH SỬ P/E & P/B SO SÁNH VỚI TRUNG VỊ (ĐỒNG BỘ GIÁ LIVE) */}
          <div id="overview-valuation" className="scroll-mt-28">
            <StockPePbValuationCharts
              symbol={ticker}
              initialData={valuationHistory}
              livePe={basePE}
              livePb={basePB}
              liveDateIso={unifiedQuote?.tradingDate ?? evaluationData?.tradingDate ?? priceChanges.lastDate}
            />
          </div>

          {/* HÀNG 4: CẶP BIỂU ĐỒ THỊ TRƯỜNG: GIÁ KHUYẾN NGHỊ CTCK & GIAO DỊCH NỘI BỘ */}
          <div id="overview-market" className="scroll-mt-28 space-y-3 pt-1 fast-section">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <span className="size-2 rounded-full bg-cyan-400" />
                <span>Khuyến Nghị Định Giá &amp; Giao Dịch Nội Bộ</span>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">Phân tích thị trường</span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              <WiDataConsensusCard symbol={ticker} />
              <WiDataInsiderCard
                symbol={ticker}
                trades={effectiveProfileData?.insiderTrades}
                sharedCandles={unifiedCandles}
                onOpenInsiderTab={() => handleTabChange('dividends', { scrollToTop: true })}
              />
            </div>
          </div>

          {/* HÀNG 4B: SO SÁNH NHANH CÙNG NGÀNH (MINI PEER STRIP — 0 EXTRA API) */}
          {relatedStocks.length > 0 && (
            <div id="overview-peers" className="scroll-mt-28 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3 fast-section">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-500">
                    <Users className="size-3.5" />
                  </span>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground">
                      So Sánh Nhanh Cùng Ngành{company.sector ? ` · ${company.sector}` : ''}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Top doanh nghiệp vốn hóa lớn cùng phân ngành — bấm mã để chuyển nhanh hoặc so sánh song song
                    </p>
                  </div>
                </div>
                <Link
                  href={`/so-sanh?ma=${encodeURIComponent(
                    [
                      ticker.toUpperCase(),
                      ...relatedStocks
                        .filter((s) => s.t && s.t.toUpperCase() !== ticker.toUpperCase())
                        .slice(0, 2)
                        .map((s) => s.t.toUpperCase()),
                    ].join(',')
                  )}`}
                  prefetch={false}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-500 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                >
                  <GitCompareArrows className="size-3.5" />
                  <span>So sánh chi tiết →</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {relatedStocks.slice(0, 6).map((peer) => {
                  const w1 = peer.w1
                  const isPos = w1 != null && w1 > 0
                  const isNeg = w1 != null && w1 < 0
                  return (
                    <StockLink
                      key={peer.t}
                      href={`/stock/${encodeURIComponent(peer.t)}`}
                      prefetch={false}
                      className="group rounded-xl border border-border/80 bg-background/60 p-3 hover:border-primary/60 hover:bg-muted/30 transition-all flex flex-col justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-sm font-black text-primary group-hover:underline">
                            {peer.t}
                          </span>
                          {w1 != null && (
                            <span
                              className={cn(
                                'font-mono text-[10px] font-bold',
                                isPos
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : isNeg
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-muted-foreground'
                              )}
                            >
                              {isPos ? '+' : ''}{fmt(w1, 1)}%
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-muted-foreground truncate" title={peer.n}>
                          {peer.n}
                        </p>
                      </div>

                      <div className="border-t border-border/60 pt-1.5 space-y-1 font-mono text-[10.5px]">
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Vốn hóa:</span>
                          <b className="text-foreground">
                            {peer.cap != null && peer.cap > 0
                              ? peer.cap >= 1000
                                ? `${fmt(peer.cap / 1000, 1)}k tỷ`
                                : `${fmt(peer.cap, 0)} tỷ`
                              : '—'}
                          </b>
                        </div>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                          <div className="text-muted-foreground">
                            Giá: <b className="text-foreground">{peer.px != null ? `${fmt(peer.px, peer.px < 100 ? 1 : 0)}k` : '—'}</b>
                          </div>
                          <div className="text-muted-foreground text-right">
                            P/E: <b className="text-foreground">{peer.pe != null && peer.pe > 0 ? `${fmt(peer.pe, 1)}x` : '—'}</b>
                          </div>
                          <div className="text-muted-foreground">
                            P/B: <b className="text-foreground">{peer.pb != null && peer.pb > 0 ? `${fmt(peer.pb, 1)}x` : '—'}</b>
                          </div>
                          <div className="text-muted-foreground text-right">
                            ROE: <b className="text-foreground">{peer.roe != null ? `${fmt(peer.roe, 1)}%` : '—'}</b>
                          </div>
                        </div>
                      </div>
                    </StockLink>
                  )
                })}
              </div>
            </div>
          )}

          {/* HÀNG 5: TÓM TẮT DOANH NGHIỆP & HỒ SƠ HOẠT ĐỘNG */}
          <div id="overview-profile" className="scroll-mt-28 rounded-2xl border border-border bg-card shadow-xs overflow-hidden fast-section">
            {/* Header Doanh Nghiệp */}
            <div className="flex flex-col gap-3 border-b border-border bg-muted/40 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-mono text-lg font-black text-primary">
                  {coreCard?.monogram || ticker[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-foreground">
                      {decodeHtmlEntities(coreCard?.companyName || company.name)}
                    </h3>
                    {coreCard?.mainMarketTag && (
                      <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        {decodeHtmlEntities(coreCard.mainMarketTag)}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground mt-0.5">
                    {decodeHtmlEntities(coreCard?.subtitle || company.sector || profile)}
                  </p>
                </div>
              </div>

              {/* Thông số niêm yết & BCTC gọn gàng */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch gap-2 shrink-0">
                {company.exchange && (
                  <div className="rounded-lg bg-background/70 px-3 py-1.5 border border-border/60">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Sàn niêm yết
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-foreground">{company.exchange}</div>
                  </div>
                )}

                {company.sector && (
                  <div className="rounded-lg bg-background/70 px-3 py-1.5 border border-border/60 max-w-[200px]">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Ngành
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-foreground truncate" title={company.sector}>
                      {company.sector}
                    </div>
                  </div>
                )}

                {chartFinancials.length > 0 && (
                  <div className="rounded-lg bg-background/70 px-3 py-1.5 border border-border/60">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Dữ liệu BCTC
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-foreground whitespace-nowrap">
                      {chartFinancials[0]?.year} – {chartFinancials[chartFinancials.length - 1]?.year} ({chartFinancials.length} năm)
                    </div>
                  </div>
                )}

                {(bonusWelfareRate != null || hasKtplData) && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 col-span-2 sm:col-span-1">
                    <div className="text-[10px] uppercase tracking-wider font-bold text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
                      <span>Quỹ KTPL (ĐHĐCĐ)</span>
                      <span className="text-[9px] font-semibold opacity-80">LNST</span>
                    </div>
                    {effectiveIsVip && bonusWelfareRate != null ? (
                      <div className="mt-0.5 text-xs font-black text-amber-800 dark:text-amber-200 whitespace-nowrap">
                        {bonusWelfareRate}% {adjustedPE != null ? `(P/E thực: ${adjustedPE.toFixed(1)}x)` : ''}
                      </div>
                    ) : effectiveIsVip ? (
                      <div className="mt-0.5 text-xs font-semibold text-amber-700/80 dark:text-amber-300/80 whitespace-nowrap">
                        Đang đồng bộ...
                      </div>
                    ) : !effectiveIsLoggedIn ? (
                      <button
                        type="button"
                        onClick={() =>
                          setAuthModalConfig({
                            open: true,
                            title: 'Mở khóa P/E thực tế & Tỷ lệ trích ĐHĐCĐ',
                            subtitle: 'Đăng nhập tài khoản để xem P/E thực sau khi trừ quỹ khen thưởng phúc lợi và tỷ lệ trích ĐHĐCĐ.',
                          })
                        }
                        className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px]">🔒 Khóa</span>
                        <span>Đăng nhập để xem</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setVipModalConfig({
                            title: 'Mở khóa Chỉ số độc quyền ĐHĐCĐ (VIP)',
                            subtitle: 'Chỉ số P/E thực tế và Tỷ lệ trích ngoài cổ đông theo ĐHĐCĐ dành riêng cho Hội viên VIP.',
                          })
                          setVipModalOpen(true)
                        }}
                        className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-amber-500 dark:text-amber-400 hover:brightness-110 cursor-pointer whitespace-nowrap"
                      >
                        <span className="rounded bg-amber-500/25 border border-amber-500/35 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300 font-black">
                          👑 Khóa VIP
                        </span>
                        <span>Nâng cấp</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Nội Dung Hồ Sơ Hoạt Động & Highlights */}
            <div className="p-4 sm:p-5">
              <div
                className={cn(
                  'grid grid-cols-1 gap-5',
                  coreCard?.bentoCards && coreCard.bentoCards.length > 0 && 'lg:grid-cols-12'
                )}
              >
                {/* Cột Hồ Sơ Hoạt Động */}
                <div
                  className={cn(
                    'space-y-3',
                    coreCard?.bentoCards && coreCard.bentoCards.length > 0 && 'lg:col-span-7'
                  )}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Hồ sơ hoạt động doanh nghiệp
                  </div>
                  <p className="text-xs leading-relaxed text-foreground/90 sm:text-sm">
                    {profileSummaryText}
                  </p>
                  {profilePills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {profilePills.map((pill, i) => (
                        <span
                          key={i}
                          className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                        >
                          {pill}
                        </span>
                      ))}
                    </div>
                  )}
                  {coreCard?.citation && (
                    <div className="border-t border-dashed border-border pt-2.5 text-[11px] text-muted-foreground leading-relaxed">
                      <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(coreCard.citation) }} />
                    </div>
                  )}
                </div>

                {/* Cột Bento Highlights (nếu có) */}
                {coreCard?.bentoCards && coreCard.bentoCards.length > 0 && (
                  <div className="lg:col-span-5 grid grid-cols-1 gap-3">
                    {coreCard.bentoCards.map((card, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-border bg-muted/20 p-3.5 shadow-2xs space-y-1.5"
                      >
                        <h4 className="text-xs font-bold text-foreground">
                          {decodeHtmlEntities(card.title)}
                        </h4>
                        <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                          {card.items.slice(0, 3).map((item, itemIdx) => (
                            <li key={itemIdx} className="flex items-start gap-1.5">
                              <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                              <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(item) }} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mảng Kinh Doanh Cốt Lõi (Bảng chi tiết nếu có) */}
          {coreCard?.segments && coreCard.segments.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-3 fast-section">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Chi Tiết Mảng Kinh Doanh Cốt Lõi
              </div>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 font-semibold uppercase tracking-wider text-muted-foreground text-[10.5px]">
                    <tr>
                      <th className="px-4 py-3 min-w-[280px]">Mảng sản phẩm</th>
                      <th className="px-4 py-3 min-w-[220px]">Vai trò</th>
                      <th className="px-4 py-3 min-w-[100px]">Phân khúc</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {coreCard.segments.map((seg, i) => (
                      <tr key={i} className="hover:bg-muted/25 transition-colors">
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-bold text-foreground text-[13px]">{decodeHtmlEntities(seg.segment)}</div>
                          <div className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                            {decodeHtmlEntities(seg.description)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top text-[12px] leading-relaxed text-foreground/90 font-medium">
                          {decodeHtmlEntities(seg.role)}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <span className="inline-block rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary whitespace-nowrap">
                            {decodeHtmlEntities(seg.tag)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Nâng Cấp Hồ Sơ Doanh Nghiệp (Cơ Cấu Cổ Đông, Công Ty Con & Liên Kết) — chỉ hiển thị AuthGate khi thực sự có dữ liệu */}
          {hasProfileEnhancementData && effectiveProfileData && (
            <AuthGate
              isLoggedIn={effectiveIsLoggedIn}
              variant="blur"
              blurHeight={260}
              title="Mở khóa Cơ Cấu Cổ Đông & Mạng Lưới Công Ty Con"
              subtitle="Đăng nhập tài khoản miễn phí để tra cứu đầy đủ cơ cấu cổ đông lớn, sở hữu nước ngoài/nhà nước và danh sách công ty con & liên kết."
              features={[
                'Toàn bộ danh sách cổ đông lớn & tỷ lệ sở hữu chi tiết',
                'Tỷ lệ sở hữu Nước ngoài, Nhà nước & Cổ đông khác',
                'Danh sách mạng lưới công ty con & liên kết trực thuộc',
              ]}
              ctaText="Đăng nhập để xem toàn bộ hồ sơ"
            >
              <CompanyProfileEnhancement symbol={ticker} data={effectiveProfileData} />
            </AuthGate>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 2: BIỂU ĐỒ TÀI CHÍNH                                 */}
      {/* ══════════════════════════════════════════════════════════ */}
      {ENABLE_FINANCIAL_CHARTS_TAB && mountedTabs.has('charts') && (
        <div className={cn("space-y-6 animate-in fade-in-50 duration-200", activeTab !== 'charts' && "hidden")}>
          <AuthGate
            isLoggedIn={effectiveIsLoggedIn}
            variant="blur"
            blurHeight={360}
            title="Mở khóa Bộ Biểu Đồ Tài Chính Chuyên Sâu (PRO)"
            subtitle="Đăng nhập tài khoản miễn phí để xem toàn bộ 9 cụm biểu đồ: Phân tích DuPont 5 yếu tố, bóc tách nợ vay & sức khỏe dòng tiền qua 16 năm."
            features={[
              'Bóc tách cấu trúc nợ vay, chi phí lãi vay & sức khỏe dòng tiền',
              'Mô hình phân tích DuPont đánh giá toàn diện chất lượng ROE',
              'Đăng nhập miễn phí trong 3 giây bằng Google',
            ]}
            ctaText="Đăng nhập để xem trọn bộ biểu đồ PRO"
          >
          {/* 9 Biểu đồ tài chính chuyên biệt ngành Ngân hàng (Chuỗi thời gian Quý / Năm) */}
          {(financialChartQuarter?.isNganHang || financialChartAnnual?.isNganHang || bankAnalysisData?.isBank) && (financialChartQuarter || financialChartAnnual) && (
            <BankingDetailedFinancialCharts
              symbol={ticker}
              quarterData={financialChartQuarter}
              annualData={financialChartAnnual}
            />
          )}

          {/* 9 Biểu đồ tài chính doanh nghiệp sản xuất / phi ngân hàng (Chuỗi thời gian Quý / Năm) */}
          {!(financialChartQuarter?.isNganHang || financialChartAnnual?.isNganHang || bankAnalysisData?.isBank) && (financialChartQuarter || financialChartAnnual) && (
            <GeneralDetailedFinancialCharts
              symbol={ticker}
              quarterData={financialChartQuarter}
              annualData={financialChartAnnual}
              businessPlanData={businessPlanData}
              profitStructureQuarter={profitStructureQuarter}
              profitStructureAnnual={profitStructureAnnual}
              costBreakdownQuarter={costBreakdownQuarter}
              costBreakdownAnnual={costBreakdownAnnual}
              balanceSheetQuarter={balanceSheetQuarter}
              balanceSheetAnnual={balanceSheetAnnual}
              capexFinancialQuarter={capexFinancialQuarter}
              capexFinancialAnnual={capexFinancialAnnual}
              debtDupontQuarter={debtDupontQuarter}
              debtDupontAnnual={debtDupontAnnual}
            />
          )}

          {/* Cụm Biểu Đồ Dòng Tiền & Cổ Tức (Cổ tức tỷ đồng, Lịch sử trả cổ tức, Lưu chuyển tiền tệ OCF/ICF/CFF) */}
          {(financialChartQuarter || financialChartAnnual || dividendHistory) && (
            <FinancialCashFlowAndDividends
              symbol={ticker}
              chartData={financialChartQuarter || financialChartAnnual}
              dividendData={dividendHistory}
            />
          )}

          {/* Biểu đồ Định Giá Doanh Nghiệp (EPS & P/E) Chuẩn WiData */}
          <StockValuationEpsChart symbol={ticker} />

          {/* Bộ 3 Dải Định Giá Lịch Sử P/E, P/B, P/S Bands theo độ lệch chuẩn */}
          {valuationHistory && (
            <ValuationBandsChart
              symbol={ticker}
              data={valuationHistory}
            />
          )}

          {/* Biểu đồ chuyên sâu ngành Ngân Hàng (So sánh 27 ngân hàng, Radar 11 chỉ tiêu, Cơ cấu cho vay) */}
          {bankAnalysisData?.isBank && (
            <BankFinancialCharts
              symbol={ticker}
              data={bankAnalysisData}
            />
          )}

          {(priceChartSvg || revChartData) && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Biểu Đồ Giá & Khối Lượng 5 Năm */}
              {priceChartSvg && (
                <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                      <TrendingUp className="size-3.5 text-emerald-500" />
                      <span>Lịch Sử Giá & Khối Lượng (5 Năm Tuần)</span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      Gần nhất: {fmt(priceChartSvg.lastPrice, 1)} k₫
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <div className="min-w-[480px]">
                      <svg
                        viewBox={`0 0 ${priceChartSvg.W} ${priceChartSvg.H}`}
                        className="w-full h-auto select-none"
                      >
                        <defs>
                          <linearGradient id="priceGradAesthetic" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                          </linearGradient>
                        </defs>

                        {priceChartSvg.gridLines.map((g, idx) => (
                          <g key={idx}>
                            <line
                              x1={priceChartSvg.padL}
                              y1={g.y}
                              x2={priceChartSvg.W - priceChartSvg.padR}
                              y2={g.y}
                              stroke="currentColor"
                              className="text-border/50"
                              strokeWidth="0.75"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={priceChartSvg.padL - 6}
                              y={g.y + 3.5}
                              textAnchor="end"
                              fontSize="9.5"
                              className="fill-muted-foreground/75 font-medium"
                            >
                              {g.label}
                            </text>
                          </g>
                        ))}

                        {priceChartSvg.volBars.map((vb, idx) => (
                          <rect
                            key={idx}
                            x={vb.x}
                            y={vb.y}
                            width={vb.width}
                            height={vb.height}
                            fill="#10b981"
                            className="opacity-25 hover:opacity-75 transition-opacity"
                            rx="1"
                          />
                        ))}

                        <path d={priceChartSvg.areaD} fill="url(#priceGradAesthetic)" />

                        <path
                          d={priceChartSvg.lineD}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />

                        <circle
                          cx={priceChartSvg.lastDot.x}
                          cy={priceChartSvg.lastDot.y}
                          r="6"
                          fill="#10b981"
                          opacity="0.25"
                        />
                        <circle
                          cx={priceChartSvg.lastDot.x}
                          cy={priceChartSvg.lastDot.y}
                          r="3.5"
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />

                        {priceChartSvg.yearMarkers.map((ym, idx) => (
                          <text
                            key={idx}
                            x={ym.x}
                            y={priceChartSvg.H - priceChartSvg.padB + 18}
                            textAnchor="middle"
                            fontSize="9.5"
                            className="fill-muted-foreground/70 font-medium"
                          >
                            {ym.yr}
                          </text>
                        ))}
                      </svg>
                    </div>
                  </div>
                </div>
              )}

              {/* Biểu Đồ Doanh Thu & LNST + Biên Ròng */}
              {revChartData && (
                <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                      <BarChart3 className="size-3.5 text-blue-500" />
                      <span>Doanh Thu, LNST & Biên Ròng ({chartFinancials.length} Năm)</span>
                    </div>
                    <div className="flex items-center gap-3 text-[10.5px] font-semibold">
                      <span className="flex items-center gap-1 text-blue-500">
                        <span className="size-2 rounded-xs bg-blue-500" />
                        <span>DT (tỷ)</span>
                      </span>
                      <span className="flex items-center gap-1 text-emerald-500">
                        <span className="size-2 rounded-xs bg-emerald-500" />
                        <span>LNST (tỷ)</span>
                      </span>
                      <span className="flex items-center gap-1 text-amber-500">
                        <span className="h-0.5 w-2.5 border-t-2 border-dashed border-amber-500" />
                        <span>Biên ròng (%)</span>
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <div className="min-w-[480px]">
                      <svg
                        viewBox={`0 0 ${revChartData.W} ${revChartData.H}`}
                        className="w-full h-auto select-none"
                      >
                        <defs>
                          <linearGradient id="revBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.95" />
                            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.8" />
                          </linearGradient>
                          <linearGradient id="profBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity="1" />
                            <stop offset="100%" stopColor="#059669" stopOpacity="0.85" />
                          </linearGradient>
                        </defs>

                        {revChartData.leftGrid.map((g, idx) => (
                          <g key={idx}>
                            <line
                              x1={revChartData.padL}
                              y1={g.y}
                              x2={revChartData.W - revChartData.padR}
                              y2={g.y}
                              stroke="currentColor"
                              className="text-border/50"
                              strokeWidth="0.75"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={revChartData.padL - 6}
                              y={g.y + 3.5}
                              textAnchor="end"
                              fontSize="9.5"
                              className="fill-muted-foreground/75 font-medium"
                            >
                              {g.label}
                            </text>
                          </g>
                        ))}

                        {revChartData.hasNeg && (
                          <line
                            x1={revChartData.padL}
                            y1={revChartData.y0}
                            x2={revChartData.W - revChartData.padR}
                            y2={revChartData.y0}
                            stroke="currentColor"
                            className="text-rose-500/60"
                            strokeWidth="1"
                            strokeDasharray="3 2"
                          />
                        )}

                        {revChartData.rightGrid.map((g, idx) => (
                          <text
                            key={idx}
                            x={revChartData.W - revChartData.padR + 6}
                            y={g.y + 3.5}
                            textAnchor="start"
                            fontSize="9.5"
                            fill="#f59e0b"
                            className="font-semibold"
                          >
                            {g.label}
                          </text>
                        ))}

                        {revChartData.bars.map((b) => (
                          <g key={b.year}>
                            <rect
                              x={b.revBar.x}
                              y={b.revBar.y}
                              width={b.revBar.w}
                              height={b.revBar.h}
                              fill="url(#revBarGrad)"
                              className="hover:opacity-90 transition-opacity cursor-pointer"
                              rx="2"
                            >
                              <title>{`Năm ${b.year}: Doanh thu ${fmt(b.revBar.val, 0)} tỷ đ`}</title>
                            </rect>

                            <rect
                              x={b.profBar.x}
                              y={b.profBar.y}
                              width={b.profBar.w}
                              height={b.profBar.h}
                              fill={b.profBar.isNeg ? '#f43f5e' : 'url(#profBarGrad)'}
                              className="hover:opacity-90 transition-opacity cursor-pointer"
                              rx="2"
                            >
                              <title>{`Năm ${b.year}: LNST ${fmt(b.profBar.val, 0)} tỷ đ`}</title>
                            </rect>

                            <text
                              x={b.cx}
                              y={revChartData.H - revChartData.padB + 18}
                              textAnchor="middle"
                              fontSize="9.5"
                              className="fill-muted-foreground/70 font-medium"
                            >
                              {String(b.year).slice(-2)}
                            </text>
                          </g>
                        ))}

                        {revChartData.nmLineD && (
                          <path
                            d={revChartData.nmLineD}
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="1.6"
                            strokeDasharray="4 2"
                            strokeLinejoin="round"
                          />
                        )}

                        {revChartData.nmDots.map((d, idx) => (
                          <circle
                            key={idx}
                            cx={d!.cx}
                            cy={d!.py}
                            r="2.5"
                            fill="#f59e0b"
                            stroke="#ffffff"
                            strokeWidth="1"
                            className="cursor-pointer"
                          >
                            <title>{`Biên ròng: ${fmt(d!.val, 1)}%`}</title>
                          </circle>
                        ))}
                      </svg>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Biểu đồ sản lượng cảng biển (nếu có) */}
          {tpChartData && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                  <Ship className="size-3.5 text-sky-500" />
                  <span>Sản Lượng Thông Qua Cảng (Throughput · Triệu DWT / Lượt tàu)</span>
                </div>
                <Link
                  href={`/cang-bien`}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xem bản đồ cảng biển →
                </Link>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[480px]">
                  <svg viewBox={`0 0 ${tpChartData.W} ${tpChartData.H}`} className="w-full h-auto select-none">
                    <defs>
                      <linearGradient id="tpBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.95" />
                        <stop offset="100%" stopColor="#0284c7" stopOpacity="0.8" />
                      </linearGradient>
                    </defs>

                    {tpChartData.grid.map((g, idx) => (
                      <g key={idx}>
                        <line
                          x1={tpChartData.padL}
                          y1={g.y}
                          x2={tpChartData.W - tpChartData.padR}
                          y2={g.y}
                          stroke="currentColor"
                          className="text-border/50"
                          strokeWidth="0.75"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={tpChartData.padL - 6}
                          y={g.y + 3.5}
                          textAnchor="end"
                          fontSize="9.5"
                          className="fill-muted-foreground/75 font-medium"
                        >
                          {g.label}
                        </text>
                      </g>
                    ))}

                    {tpChartData.bars.map((b) => (
                      <g key={b.year}>
                        <rect
                          x={b.bx}
                          y={b.by}
                          width={b.bw}
                          height={b.barH}
                          fill="url(#tpBarGrad)"
                          className="hover:opacity-90 transition-opacity cursor-pointer"
                          rx="2"
                        >
                          <title>{`Năm ${b.year}: ${fmt(b.val, 2)} triệu DWT`}</title>
                        </rect>
                        <text
                          x={b.cx}
                          y={tpChartData.H - tpChartData.padB + 18}
                          textAnchor="middle"
                          fontSize="9.5"
                          className="fill-muted-foreground/70 font-medium"
                        >
                          {b.year}
                        </text>
                        {b.val > 0 && (
                          <text
                            x={b.cx}
                            y={b.by - 6}
                            textAnchor="middle"
                            fontSize="9.5"
                            className="fill-foreground font-bold"
                          >
                            {fmt(b.val, 1)}
                          </text>
                        )}
                      </g>
                    ))}
                  </svg>
                </div>
              </div>
            </div>
          )}
          </AuthGate>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB: GIAO DỊCH NỘI BỘ VÀ CỔ TỨC (CHUẨN 100% LOCAL-FIRST)   */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('dividends') && (
        <div className={cn("space-y-5 animate-in fade-in-50 duration-200", activeTab !== 'dividends' && "hidden")}>
          <AuthGate
            isLoggedIn={effectiveIsLoggedIn}
            variant="blur"
            blurHeight={350}
            title="Mở khóa Lịch Sử Giao Dịch Nội Bộ và Cổ Tức Toàn Diện"
            subtitle="Đăng nhập tài khoản miễn phí để tra cứu toàn bộ nhật ký giao dịch nội bộ, cổ đông lớn và lịch sử chi trả cổ tức qua các năm."
            features={[
              'Nhật ký mua bán, thay đổi tỷ lệ sở hữu của ban lãnh đạo và người có liên quan',
              'Lịch sử chi trả cổ tức tiền mặt & tỷ suất cổ tức thực tế qua các năm',
              'Đăng nhập miễn phí trong 3 giây bằng tài khoản Google',
            ]}
            ctaText="Đăng nhập để xem toàn bộ giao dịch nội bộ và cổ tức"
          >
            <StockDividendsTab
              symbol={ticker}
              companyName={company.name}
              dividendData={dividendHistory}
              dividendYield={
                stockData.valuation.dividend && currentPrice && currentPrice > 0
                  ? (stockData.valuation.dividend / currentPrice) * 100
                  : null
              }
              currentPrice={currentPrice ?? undefined}
              companyProfileData={effectiveProfileData}
              sharedCandles={unifiedCandles}
              skipProfileSelfFetch={true}
            />
          </AuthGate>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 2.5: BÀI VIẾT & SỰ KIỆN DOANH NGHIỆP                  */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('articles') && (
        <div className={cn("space-y-5 animate-in fade-in-50 duration-200", activeTab !== 'articles' && "hidden")}>
          <StockArticlesTab
            symbol={ticker}
            companyName={company.name}
            initialArticles={articlesData}
            onArticlesLoaded={setLoadedArticlesCount}
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 2.6: CỘNG ĐỒNG THẢO LUẬN & PHÂN TÍCH (CHUẨN FIREANT)   */}
      {/* ══════════════════════════════════════════════════════════ */}
      {ENABLE_COMMUNITY_TAB && mountedTabs.has('community') && (
        <div className={cn("space-y-5 animate-in fade-in-50 duration-200", activeTab !== 'community' && "hidden")}>
          <StockCommunityTab
            symbol={ticker}
            companyName={company.name}
            currentPrice={currentPrice ?? undefined}
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 3: BÁO CÁO TÀI CHÍNH                                 */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('financials') && (
        <div className={cn("space-y-5 animate-in fade-in-50 duration-200", activeTab !== 'financials' && "hidden")}>
          {/* A. Kế Hoạch Kinh Doanh & Tỷ Lệ Hoàn Thành (chỉ hiện AuthGate khi mã thực sự có dữ liệu kế hoạch) */}
          <BusinessPlanComparison ticker={ticker} isLoggedIn={effectiveIsLoggedIn} />

          {/* B. Báo Cáo Tài Chính Chi Tiết 3 Bảng VAS (34 Quý / 16 Năm) */}
          <FinancialStatementsExplorer
            ticker={ticker}
            financials={financials}
            detailedSnapshot={detailedSnapshot}
            initialData={initialFinancialStatements}
            initialAnnualData={initialFinancialStatementsAnnual}
            defaultAnnual={precomputedOverview?.defaultAnnual}
            bctcDataHopNhat={bctcDataHopNhat}
            bctcDataCongTyMe={bctcDataCongTyMe}
            onSelectTab={handleTabChange}
            requestedView={financialsViewRequest}
            isLoggedIn={effectiveIsLoggedIn}
            isVip={effectiveIsVip}
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 4: SO SÁNH TRONG NGÀNH                               */}
      {/* ══════════════════════════════════════════════════════════ */}
      {ENABLE_PEERS_TAB && mountedTabs.has('peers') && (
        <div className={cn("space-y-6 animate-in fade-in-50 duration-200", activeTab !== 'peers' && "hidden")}>
          <AuthGate
            isLoggedIn={effectiveIsLoggedIn}
            variant="blur"
            blurHeight={380}
            title="Mở khóa Bảng & Biểu Đồ So Sánh Doanh Nghiệp Cùng Ngành"
            subtitle="Đăng nhập tài khoản miễn phí để so sánh toàn diện P/E, P/B, ROE, biên lợi nhuận và thị phần với toàn bộ đối thủ trong ngành."
            features={[
              'So sánh định giá P/E, P/B, EV/EBITDA với top đối thủ cạnh tranh trực tiếp',
              'Biểu đồ bong bóng trực quan hóa quy mô vốn hóa vs hiệu quả sinh lời',
              'Toàn bộ danh sách doanh nghiệp cùng phân ngành ICB',
            ]}
            ctaText="Đăng nhập để xem đầy đủ so sánh ngành"
          >
          {/* A. Bảng & Biểu đồ So Sánh Doanh Nghiệp Cùng Ngành Chuyên Sâu (Chuẩn Ruatichsan) */}
          <PeerComparisonView
            currentTicker={ticker}
            sectorName={icbHierarchy?.l4.name || company.sector || company.icb_l1 || 'Cùng nhóm ngành'}
            subGroupName={icbHierarchy?.subGroup}
            initialPeers={icbHierarchy?.defaultPeerTickers || relatedStocks.map((s) => s.t)}
            scopeOptions={icbHierarchy?.scopeOptions}
            quickSuggestions={icbHierarchy?.quickSuggestions}
          />

          {/* B. Lưới Thẻ Toàn Bộ Cổ Phiếu Cùng Nhóm Ngành */}
          {(() => {
            const currentGridStocks = icbHierarchy
              ? (gridScope === 'l4' ? icbHierarchy.l4Peers : icbHierarchy.l2Peers)
              : relatedStocks
            const activeGridName = icbHierarchy
              ? (gridScope === 'l4' ? (icbHierarchy.subGroup || icbHierarchy.l4.name) : icbHierarchy.l2.name)
              : (company.sector || company.icb_l1 || 'Cùng nhóm ngành')

            return (
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Users className="size-4 text-violet-500" />
                      <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                        Danh Sách Cổ Phiếu Cùng Ngành: {activeGridName}
                      </h3>
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary font-mono">
                        {currentGridStocks.length} mã
                      </span>
                    </div>

                    {icbHierarchy && (
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                        <span>{icbHierarchy.l1.name}</span>
                        <span className="text-muted-foreground/40">›</span>
                        <span>{icbHierarchy.l2.name}</span>
                        <span className="text-muted-foreground/40">›</span>
                        <span className="text-primary font-bold">{icbHierarchy.l4.name}</span>
                        {icbHierarchy.subGroup && (
                          <>
                            <span className="text-muted-foreground/40">›</span>
                            <span className="text-teal-400 font-bold">{icbHierarchy.subGroup}</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {icbHierarchy && (
                      <div className="flex items-center rounded-xl border border-border bg-background p-0.5 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setGridScope('l4')}
                          className={cn(
                            "rounded-lg px-2.5 py-1 transition-colors cursor-pointer",
                            gridScope === 'l4'
                              ? "bg-primary text-primary-foreground font-bold shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          Phân ngành Cấp 4 ({icbHierarchy.l4Peers.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setGridScope('l2')}
                          className={cn(
                            "rounded-lg px-2.5 py-1 transition-colors cursor-pointer",
                            gridScope === 'l2'
                              ? "bg-primary text-primary-foreground font-bold shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          Nhóm ngành Cấp 2 ({icbHierarchy.l2Peers.length})
                        </button>
                      </div>
                    )}

                    <Link
                      href={`/tra-cuu`}
                      className="text-xs font-bold text-primary hover:underline hidden sm:inline-block"
                    >
                      Tra cứu bộ lọc toàn ngành →
                    </Link>
                  </div>
                </div>

                {currentGridStocks.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 pt-1">
                    {currentGridStocks.map((s) => {
                      const w1 = s.w1
                      const hasW1 = w1 != null
                      const isW1Pos = hasW1 && w1 > 0
                      const isW1Neg = hasW1 && w1 < 0

                      return (
                        <StockLink
                          key={s.t}
                          href={`/stock/${s.t}`}
                          prefetch={false}
                          className="group flex flex-col justify-between rounded-xl border border-border bg-background p-3.5 transition-all hover:border-primary hover:shadow-xs"
                        >
                          <div>
                            <div className="font-mono text-base font-bold text-primary group-hover:underline">
                              {s.t}
                            </div>
                            <div className="mt-1 line-clamp-1 text-[11px] text-muted-foreground" title={s.n}>
                              {s.n}
                            </div>
                          </div>

                          <div className="mt-3 flex items-baseline justify-between gap-1 pt-2 border-t border-border/60">
                            <span className="font-mono text-xs font-bold text-foreground">
                              {s.px != null ? `${fmt(s.px, s.px < 100 ? 1 : 0)} k₫` : '—'}
                            </span>
                            {hasW1 ? (
                              <span
                                className={cn(
                                  'font-mono text-[10px] font-bold',
                                  isW1Pos
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isW1Neg
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-muted-foreground',
                                )}
                              >
                                {isW1Pos ? '+' : ''}
                                {fmt(w1, 1)}%
                              </span>
                            ) : null}
                          </div>
                        </StockLink>
                      )
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    <Users className="mx-auto mb-2 size-8 text-muted-foreground/40" />
                    <p>Chưa có danh sách đối thủ cùng ngành cụ thể cho mã này.</p>
                  </div>
                )}
              </div>
            )
          })()}
          </AuthGate>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB: BÁO CÁO PHÂN TÍCH                                   */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('reports') && (
        <div className={cn("space-y-5 animate-in fade-in-50 duration-200", activeTab !== 'reports' && "hidden")}>
          {/* 1. Báo cáo phân tích chuyên sâu độc quyền (ĐƯA LÊN TRÊN ĐẦU) */}
          {hasReports && (
            <div className="rounded-2xl border-2 border-primary/50 bg-card p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-amber-500 text-black shadow-xs">
                    <Crown className="size-4.5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                        Báo Cáo Phân Tích Chuyên Sâu ({ticker})
                      </h3>
                      <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-500 dark:text-amber-400 uppercase flex items-center gap-1">
                        <Crown className="size-3" />
                        Độc quyền VIP
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tài liệu nghiên cứu kèm mô hình định giá mục tiêu và luận điểm phân tích chuyên sâu
                    </p>
                  </div>
                </div>
                <Link
                  href={`/bao-cao?ticker=${encodeURIComponent(ticker.toUpperCase())}`}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  Xem tất cả →
                </Link>
              </div>

              <div className="space-y-3">
                {effectiveReports.map((r, idx) => {
                  const hasTarget = (r.targetPrice != null && r.targetPrice > 0) || (!effectiveIsVip && Boolean(r.hasVipTargetPrice))
                  const hasUpside = r.upside != null || (!effectiveIsVip && Boolean(r.hasVipUpside))
                  const showScoreBadge = r.score != null || (!effectiveIsVip && Boolean(r.hasVipScore))
                  const showRecBadge = Boolean(r.recommendation) || (!effectiveIsVip && Boolean(r.hasVipRecommendation))
                  const recUpper = (r.recommendation || '').trim().toUpperCase()
                  const isBuy =
                    recUpper === 'MUA' ||
                    recUpper === 'MUA MẠNH' ||
                    recUpper === 'KHẢ QUAN' ||
                    recUpper === 'TÍCH CỰC' ||
                    recUpper === 'BUY' ||
                    recUpper === 'OUTPERFORM'
                  const isSell =
                    recUpper === 'BÁN' ||
                    recUpper === 'GIẢM TỶ TRỌNG' ||
                    recUpper === 'KÉM KHẢ QUAN' ||
                    recUpper === 'KÉM HẤP DẪN' ||
                    recUpper === 'SELL' ||
                    recUpper === 'UNDERPERFORM'
                  const targetUrl = r.localSlug ? `/nghien-cuu-ai/${r.localSlug}` : `/bao-cao/${r.driveDocId}`

                  return (
                    <div
                      key={r.localSlug || r.driveDocId || idx}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center shadow-2xs hover:border-amber-500/50 transition-colors"
                    >
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary">{r.ticker || ticker}</span>
                          <span className="text-[11px] text-muted-foreground">· Ngày: {r.reportDate || r.date || '—'}</span>
                          {showScoreBadge && (
                            effectiveIsVip && r.score != null ? (
                              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400 font-mono">
                                ⭐ {r.score} ĐIỂM · {r.classification || 'Hấp dẫn'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setVipModalConfig({
                                    title: `Mở Khóa Điểm Định Giá & Tín Hiệu ${r.ticker || ticker} (VIP)`,
                                    subtitle: `Khám phá chính xác điểm số định giá và khuyến nghị Mua/Bán của ${r.ticker || ticker} từ mô hình AI chuyên sâu.`,
                                  })
                                  setVipModalOpen(true)
                                }}
                                className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-0.5 text-[10px] font-black text-amber-300 font-mono flex items-center gap-1 cursor-pointer hover:brightness-110"
                                title="Nâng cấp VIP để mở khóa Điểm định giá & Tín hiệu Mua/Bán"
                              >
                                <Crown className="size-2.5 text-amber-300" />
                                <span>🔒 ??? ĐIỂM · Khóa Tín Hiệu</span>
                              </button>
                            )
                          )}
                          {showRecBadge && (
                            effectiveIsVip && r.recommendation ? (
                              <span
                                className={cn(
                                  'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                                  isBuy
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : isSell
                                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
                                )}
                              >
                                Khuyến nghị: {r.recommendation}
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-[10px] font-bold text-amber-400/90 flex items-center gap-1">
                                <Lock className="size-2.5" />
                                <span>Khuyến nghị: 👑 Khóa VIP</span>
                              </span>
                            )
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                            <Crown className="size-2.5" />
                            Gói VIP
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-foreground hover:text-primary">
                          {effectiveIsVip
                            ? r.title
                            : r.title.replace(/(?:điểm\s*)?[-–:]\s*(?!20\d{2}\b)(\d{2,3}(?:\.\d+)?)(?!\d)(?:\s*điểm)?/gi, '· Định giá độc quyền: 🔒 ??? Điểm')}
                        </h4>

                        {/* Mô tả tóm tắt phần đầu gây sự tò mò */}
                        {r.summary && (
                          <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed bg-muted/40 rounded-lg p-2.5 border border-border/50">
                            <span className="font-semibold text-foreground/80">Tóm tắt luận điểm: </span>
                            {effectiveIsVip ? (
                              r.summary
                            ) : (
                              <>
                                <span>{r.summary.slice(0, 120)}... </span>
                                <span
                                  onClick={() => {
                                    setVipModalConfig({
                                      title: `Mở Khóa Báo Cáo Phân Tích Chuyên Sâu ${ticker} (VIP)`,
                                      subtitle: `Khám phá toàn bộ luận điểm phân tích và mô hình định giá mục tiêu của ${ticker}.`,
                                    })
                                    setVipModalOpen(true)
                                  }}
                                  className="text-amber-400 font-semibold cursor-pointer hover:underline"
                                >
                                  [👑 Mở khóa VIP để đọc tiếp]
                                </span>
                              </>
                            )}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          {hasTarget && (
                            <span className="text-muted-foreground">
                              Giá mục tiêu:{' '}
                              {effectiveIsVip ? (
                                <b className="font-mono text-foreground">{fmt(r.targetPrice, 1)} k₫</b>
                              ) : (
                                <b className="font-mono text-amber-400">👑 Khóa VIP</b>
                              )}
                            </span>
                          )}
                          {hasUpside && (
                            <span className="text-muted-foreground">
                              Tiềm năng tăng giá (Upside):{' '}
                              {effectiveIsVip ? (
                                <b
                                  className={cn(
                                    'font-mono',
                                    (r.upside ?? 0) >= 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400',
                                  )}
                                >
                                  {(r.upside ?? 0) > 0 ? '+' : ''}
                                  {fmt(r.upside, 1)}%
                                </b>
                              ) : (
                                <b className="font-mono text-amber-400">🔒 ???%</b>
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {effectiveIsVip ? (
                          <Link
                            href={targetUrl}
                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-xs font-bold shadow-xs transition-all hover:shadow-md"
                          >
                            <FileText className="size-4" />
                            <span>ĐỌC BÁO CÁO NGAY →</span>
                          </Link>
                        ) : (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <Link
                              href={targetUrl}
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-foreground px-3 py-2 text-xs font-medium transition-all"
                              title="Đọc phần xem trước báo cáo"
                            >
                              <span>Xem trước</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setVipModalConfig({
                                  title: `Mở Khóa Báo Cáo Phân Tích Chuyên Sâu ${ticker} (VIP)`,
                                  subtitle: `Báo cáo phân tích định giá độc quyền của Admin dành riêng cho Hội viên VIP. Nâng cấp ngay để mở khóa toàn bộ luận điểm và mô hình định giá.`,
                                })
                                setVipModalOpen(true)
                              }}
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:brightness-110 text-black px-4 py-2 text-xs font-black shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                            >
                              <Crown className="size-3.5" />
                              <span>Nâng cấp VIP</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* 2. Báo Cáo Phân Tích & Định Giá Doanh Nghiệp Từ Các CTCK (3.700 báo cáo) */}
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-7.5 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  <FileText className="size-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Báo Cáo Phân Tích & Định Giá Doanh Nghiệp ({ticker})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Tổng hợp báo cáo nghiên cứu, khuyến nghị Mua/Bán và giá mục tiêu từ các CTCK hàng đầu (SSI, Vietcap, TCBS, ACBS...)
                  </p>
                </div>
              </div>
            </div>

            <CompanyReportsTab
              symbol={ticker}
              currentPriceVnd={
                unifiedQuote?.price ??
                evaluationData?.price ??
                (market?.price != null ? market.price * 1000 : null)
              }
              onTotalLoaded={handleCompanyReportsTotalLoaded}
            />
          </section>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB 7: ĐHĐCĐ (BÁO CÁO ĐẠI HỘI ĐỒNG CỔ ĐÔNG)               */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('agm') && (
        <div className={cn("animate-in fade-in-50 duration-200", activeTab !== 'agm' && "hidden")}>
          {Boolean(agmData?.hasReport || availableAgmTickers?.includes(ticker)) ? (
            <AuthGate
              isLoggedIn={effectiveIsLoggedIn}
              requiredTier="member"
              variant="blur"
              blurHeight={360}
              title="Đăng nhập để xem Toàn Bộ Nghị Quyết ĐHĐCĐ & Kế Hoạch 2026"
              subtitle="Đăng nhập tài khoản miễn phí để tra cứu toàn bộ nội dung nghị quyết ĐHĐCĐ chi tiết, kế hoạch cổ tức, thù lao HĐQT và bóc tách tỷ lệ trích ngoài cổ đông."
              features={[
                'Toàn bộ các tờ trình, nghị quyết và tỷ lệ biểu quyết ĐHĐCĐ chi tiết',
                'Kế hoạch chia cổ tức tiền mặt & cổ phiếu năm 2026',
                'Bóc tách chi tiết tỷ lệ trích quỹ khen thưởng phúc lợi & thưởng ban điều hành',
              ]}
              ctaText="Đăng nhập để xem ĐHĐCĐ chi tiết"
            >
              <StockAgmReportView
                agmData={agmData}
                ticker={ticker}
                companyName={company.name}
                availableTickers={availableAgmTickers}
                onNavigateTab={(tab) => handleTabChange(tab, { scrollToTop: true })}
              />
            </AuthGate>
          ) : (
            <StockAgmReportView
              agmData={agmData}
              ticker={ticker}
              companyName={company.name}
              availableTickers={availableAgmTickers}
              onNavigateTab={(tab) => handleTabChange(tab, { scrollToTop: true })}
            />
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB: THUYẾT MINH BÁO CÁO TÀI CHÍNH (GỘP CÁC KỲ CON)      */}
      {/* ══════════════════════════════════════════════════════════ */}
      {(mountedTabs.has('bctc') || mountedTabs.has('bctc-q4') || mountedTabs.has('bctc-q3') || mountedTabs.has('bctc-ban-nien')) && (
        <div className={cn("animate-in fade-in-50 duration-200", (activeTab !== 'bctc' && activeTab !== 'bctc-q4' && activeTab !== 'bctc-q3' && activeTab !== 'bctc-ban-nien') && "hidden")}>
          {Boolean(
            hasBctc2026 ||
            hasBctcQ4 ||
            hasBctcQ3 ||
            hasBctcBanNien ||
            hasBctc2025 ||
            bctcDataHopNhat?.hasReport ||
            bctcDataCongTyMe?.hasReport ||
            availableBctcTickers?.includes(ticker)
          ) ? (
            <AuthGate
              isLoggedIn={effectiveIsLoggedIn}
              requiredTier="member"
              variant="blur"
              blurHeight={340}
              title="Đăng nhập để xem BCTC Đầy Đủ & Chi Tiết"
              subtitle="Đăng nhập tài khoản miễn phí để tra cứu chi tiết từng khoản mục nợ vay, dự án dở dang, người mua trả tiền trước không cần đọc PDF."
              features={[
                'Chi tiết danh mục hàng tồn kho, dự án xây dựng dở dang và trích lập dự phòng',
                'Bóc tách người mua trả tiền trước và nợ phải trả theo từng ngân hàng/đối tác',
                'Đầy đủ dữ liệu Hợp nhất & Công ty mẹ',
              ]}
              ctaText="Đăng nhập để xem BCTC đầy đủ và chi tiết"
            >
              <StockBctcReportView
                ticker={ticker}
                companyName={company.name}
                availableTickers={availableBctcTickers}
                bctcDocuments={bctcDocuments}
                targetPeriod={requestedBctcPeriod || (hasBctc2026 ? 'BCTC_2026' : (hasBctcQ4 ? 'Quy_4_2026' : (hasBctcQ3 ? 'Quy_3_2026' : (hasBctcBanNien ? 'Ban_Nien_2026' : (hasBctc2025 ? 'BCTC_2025' : 'Quy_3_2026')))))}
                bctcDataHopNhat={bctcDataHopNhat}
                bctcDataCongTyMe={bctcDataCongTyMe}
                onNavigateTab={(tab) => handleTabChange(tab, { scrollToTop: true })}
              />
            </AuthGate>
          ) : (
            <StockBctcReportView
              ticker={ticker}
              companyName={company.name}
              availableTickers={availableBctcTickers}
              bctcDocuments={bctcDocuments}
              targetPeriod={requestedBctcPeriod || 'Quy_3_2026'}
              bctcDataHopNhat={bctcDataHopNhat}
              bctcDataCongTyMe={bctcDataCongTyMe}
              onNavigateTab={(tab) => handleTabChange(tab, { scrollToTop: true })}
            />
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* TAB: BÁO CÁO THƯỜNG NIÊN (BCTN)                           */}
      {/* ══════════════════════════════════════════════════════════ */}
      {mountedTabs.has('bctn') && (
        <div className={cn("animate-in fade-in-50 duration-200", activeTab !== 'bctn' && "hidden")}>
          {Boolean(bctnData?.hasReport || availableBctnTickers?.includes(ticker)) ? (
            <AuthGate
              isLoggedIn={effectiveIsLoggedIn}
              requiredTier="member"
              variant="blur"
              blurHeight={360}
              title={`Đăng nhập để xem Báo Cáo Thường Niên${bctnData?.year ? ` ${bctnData.year}` : ''}`}
              subtitle="Đăng nhập tài khoản miễn phí để tra cứu toàn bộ nội dung Báo Cáo Thường Niên bóc tách chi tiết từng mục hoạt động, kế hoạch kinh doanh, quản trị và chiến lược ESG."
              features={[
                'Toàn bộ các chương mục bóc tách thông minh từ Báo Cáo Thường Niên gốc',
                'Bảng số liệu chi tiết về năng lực sản xuất, dự án đầu tư và kế hoạch tương lai',
                'Đầy đủ thông tin cơ cấu quản trị, thù lao ban lãnh đạo và báo cáo phát triển bền vững ESG',
              ]}
              ctaText="Đăng nhập để xem Báo Cáo Thường Niên"
            >
              <StockBctnReportView
                bctnData={bctnData}
                ticker={ticker}
                companyName={company.name}
                availableTickers={availableBctnTickers}
                onNavigateTab={(tab) => handleTabChange(tab, { scrollToTop: true })}
              />
            </AuthGate>
          ) : (
            <StockBctnReportView
              bctnData={bctnData}
              ticker={ticker}
              companyName={company.name}
              availableTickers={availableBctnTickers}
              onNavigateTab={(tab) => handleTabChange(tab, { scrollToTop: true })}
            />
          )}
        </div>
      )}

      {authModalConfig.open && (
        <AuthModal
          open={authModalConfig.open}
          onClose={() => setAuthModalConfig((prev) => ({ ...prev, open: false }))}
          title={authModalConfig.title}
          subtitle={authModalConfig.subtitle}
        />
      )}

      {vipModalOpen && (
        <VipUpgradeModal
          open={vipModalOpen}
          onClose={() => setVipModalOpen(false)}
          title={vipModalConfig.title}
          subtitle={vipModalConfig.subtitle}
        />
      )}
    </div>
  )
}
