import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { StockDetailView } from '@/components/stock-detail-view'
import {
  getAllStocks,
  getStockByTicker,
} from '@/lib/longlivestock'
import { fetchStockDetailData } from '@/lib/longlivestock-server'
import { getReportsForTicker } from '@/lib/report-stocks-server'
import { getCompanyReportCountForSymbol } from '@/lib/company-reports-service'
import { getLocalFinancialSnapshot } from '@/lib/local-financials'
import { getStockEvaluation } from '@/lib/stock-evaluation-service'
import { getFinancialChartData } from '@/lib/financial-charts-service'
import { getDividendHistory } from '@/lib/dividend-history-service'
import { getAgmKtpl, getAvailableAgmTickers } from '@/lib/agm-service'
import { getAvailableBctcTickers, hasBctcReportForPeriod } from '@/lib/bctc-service'
import { getAvailableBctnTickers } from '@/lib/bctn-service'
import { getFinancialStatements } from '@/lib/financial-statements-db'
import {
  buildIncomeOverviewDataset,
  buildBalanceOverviewDataset,
} from '@/lib/financial-statement-order'
import {
  sanitizeReportTitleForPublic,
  sanitizeReportSummaryForPublic,
} from '@/lib/nghien-cuu-ai-service'
import type { PrecomputedFinancialOverview } from '@/components/stock/FinancialOverviewSummaryCards'
import { getLocalStockCandles } from '@/lib/stock-price-history-service'
import { getCompanyWebsiteMeta } from '@/lib/company-website-service'
import { scanStockRedFlags } from '@/lib/red-flag-scanner'
import { getStockNowcast } from '@/lib/nowcast-service'
import { getSmartMoneyRadar } from '@/lib/smart-money-radar'
import { getStockCommoditiesExposure } from '@/lib/commodities-service'

// Tối ưu hóa bộ nhớ đệm ISR 5 phút trên VPS (khớp chu kỳ giá live, TTFB < 50ms):
// KHÔNG đọc searchParams ở Server Component để Next.js thật sự cache ISR.
// Tham số ?tab= được StockDetailView đọc phía Client tức thì và tải on-demand.
export const revalidate = 300
export const dynamicParams = true

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com').replace(/\/$/, '')

export function generateStaticParams() {
  return ['MWG', 'HPG', 'FPT', 'VCB', 'GMD'].map((symbol) => ({ symbol }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ symbol: string }>
}): Promise<Metadata> {
  const { symbol } = await params
  const ticker = symbol.toUpperCase().trim()
  const manifestStock = getStockByTicker(ticker)

  if (!manifestStock) {
    return {
      title: `${ticker} · Tra Cứu Cổ Phiếu Việt Nam`,
    }
  }

  const title = `${ticker} · ${manifestStock.n} · Phân Tích Chuyên Sâu & BCTC 16 Năm`
  const description = `Hồ sơ tài chính, báo cáo tài chính đa năm, P/E, P/B, ROE, cơ cấu cổ đông của ${ticker} (${manifestStock.n}) - ngành ${manifestStock.s}.`

  return {
    title,
    description,
    alternates: {
      canonical: `/stock/${ticker}`,
    },
    openGraph: {
      title,
      description,
      url: `/stock/${ticker}`,
      type: 'article',
    },
  }
}

export default async function StockDetailPage({
  params,
}: {
  params: Promise<{ symbol: string }>
}) {
  const { symbol } = await params
  const ticker = symbol.toUpperCase().trim()

  const hasBctc2026 = hasBctcReportForPeriod(ticker, 'BCTC_2026')
  const hasBctcQ4 = hasBctcReportForPeriod(ticker, 'Quy_4_2026')
  const hasBctcQ3 = hasBctcReportForPeriod(ticker, 'Quy_3_2026')
  const hasBctcBanNien = hasBctcReportForPeriod(ticker, 'Ban_Nien_2026')
  const hasBctc2025 = hasBctcReportForPeriod(ticker, 'BCTC_2025')

  const allStocks = getAllStocks()
  const manifestItem = allStocks.find((s) => s.t.toUpperCase() === ticker)

  if (!manifestItem) {
    notFound()
  }

  // Chọn top 6 đối thủ cùng ngành theo vốn hóa (nhẹ < 1KB HTML) để nút "So sánh" tự động điền 2 mã đầu ngành
  const sameSectorPeers = allStocks
    .filter(
      (s) =>
        s.t.toUpperCase() !== ticker &&
        ((manifestItem.s && s.s === manifestItem.s) ||
          (!manifestItem.s && manifestItem.s2 && s.s2 === manifestItem.s2))
    )
    .sort((a, b) => (b.cap ?? 0) - (a.cap ?? 0))
    .slice(0, 6)
  const relatedStocks =
    sameSectorPeers.length >= 2
      ? sameSectorPeers
      : allStocks
          .filter(
            (s) =>
              s.t.toUpperCase() !== ticker &&
              manifestItem.s2 &&
              s.s2 === manifestItem.s2
          )
          .sort((a, b) => (b.cap ?? 0) - (a.cap ?? 0))
          .slice(0, 6)

  // Nạp song song dữ liệu cốt lõi cho bản ISR chuẩn (tab Tổng quan);
  // Các tab chuyên sâu (Hồ sơ DN, BCTC văn bản + link PDF, ĐHĐCĐ, BCTN, Tin tức) được nạp on-demand qua API phía Client.
  const [
    stockData,
    evaluationData,
    rawLocalCandles,
    companyWebsiteMeta,
    dividendHistory,
    financialStatementsQuarter,
    financialStatementsAnnual,
    allAgmTickers,
    allBctcTickers,
    allBctnTickers,
  ] = await Promise.all([
    fetchStockDetailData(ticker, []),
    getStockEvaluation(ticker),
    Promise.resolve(getLocalStockCandles(ticker) || []),
    Promise.resolve(getCompanyWebsiteMeta(ticker)),
    getDividendHistory(ticker),
    getFinancialStatements(ticker, 'quarter'),
    getFinancialStatements(ticker, 'annual'),
    Promise.resolve(getAvailableAgmTickers(2026)),
    Promise.resolve(getAvailableBctcTickers()),
    Promise.resolve(getAvailableBctnTickers()),
  ])

  // Cắt gọn SSR xuống 260 phiên (~1 năm, ~25KB thay vì 102KB); đồ thị 5 năm tự động nâng cấp ở nền phía Client
  const initialCandles = rawLocalCandles.length > 260 ? rawLocalCandles.slice(-260) : rawLocalCandles
  // Chỉ truyền cờ sự tồn tại của chính mã hiện tại thay vì nhúng 3 mảng hàng nghìn mã (~13KB) vào mọi HTML;
  // danh sách mã đầy đủ được trả từ /api/stock/[symbol]/(agm|bctc|bctn) khi người dùng mở tab.
  const availableAgmTickers = allAgmTickers.includes(ticker) ? [ticker] : []
  const availableBctcTickers = allBctcTickers.includes(ticker) ? [ticker] : []
  const availableBctnTickers = allBctnTickers.includes(ticker) ? [ticker] : []

  if (!stockData) {
    notFound()
  }

  // Tính sẵn bộ dữ liệu tóm tắt KQKD & CĐKT (~6 KB) cho Tab Tổng quan ngay trên Server
  // để không cần nhúng 95 KB BCTC đầy đủ 34 quý + 16 năm vào HTML của trang /stock/[symbol]
  const qDates = financialStatementsQuarter?.fiscalDates || []
  const aDates = financialStatementsAnnual?.fiscalDates || []
  const latestQYear = qDates.length > 0 ? parseInt(qDates[qDates.length - 1].slice(0, 4), 10) : 0
  const latestAYear = aDates.length > 0 ? parseInt(aDates[aDates.length - 1].slice(0, 4), 10) : 0
  const defaultAnnual =
    aDates.length > 0 &&
    (qDates.length === 0 ||
      latestAYear > latestQYear ||
      (qDates.length <= 4 && aDates.length >= 4 && latestAYear >= latestQYear))

  const incomeAnnual = buildIncomeOverviewDataset(financialStatementsAnnual, 'annual')
  const balanceAnnual = buildBalanceOverviewDataset(financialStatementsAnnual, 'annual')

  const precomputedOverview: PrecomputedFinancialOverview | null =
    qDates.length > 0 || aDates.length > 0
      ? {
          defaultAnnual,
          hasQuarter: qDates.length > 0,
          hasAnnual: aDates.length > 0,
          incomeQuarter: buildIncomeOverviewDataset(financialStatementsQuarter, 'quarter'),
          incomeAnnual,
          balanceQuarter: buildBalanceOverviewDataset(financialStatementsQuarter, 'quarter'),
          balanceAnnual,
        }
      : null

  // Tận dụng ngay BCTC năm đã nạp từ SQLite (0ms, không đọc thừa JSON/R2 trên mọi SSR)
  if ((!stockData.financials || stockData.financials.length === 0) && incomeAnnual && incomeAnnual.allDates.length > 0) {
    const revSeries = incomeAnnual.tableRows.find((row) => row.key === 'rev')?.allValues || []
    const profSeries = incomeAnnual.tableRows.find((row) => row.key === 'pat')?.allValues || []
    const assetSeries = balanceAnnual?.tableRows.find((row) => row.key === 'assets')?.allValues || []
    const equitySeries = balanceAnnual?.tableRows.find((row) => row.key === 'equity')?.allValues || []
    const balDateIdx = new Map<string, number>()
    ;(balanceAnnual?.allDates || []).forEach((d, idx) => balDateIdx.set(d.slice(0, 4), idx))

    stockData.financials = incomeAnnual.allDates
      .map((dStr, idx) => {
        const yr = parseInt(dStr.slice(0, 4), 10)
        if (!Number.isFinite(yr)) return null
        const bIdx = balDateIdx.get(String(yr))
        const r = revSeries[idx] != null ? Math.round(revSeries[idx]!) : null
        const p = profSeries[idx] != null ? Math.round(profSeries[idx]!) : null
        const net_margin = r && p != null && r > 0 ? Math.round((p / r) * 1000) / 10 : null
        return {
          year: yr,
          revenue: r,
          profit: p,
          assets: bIdx != null && assetSeries[bIdx] != null ? Math.round(assetSeries[bIdx]!) : null,
          equity: bIdx != null && equitySeries[bIdx] != null ? Math.round(equitySeries[bIdx]!) : null,
          liabilities: null,
          eps: null,
          bvps: null,
          roe: null,
          roa: null,
          gross_margin: null,
          net_margin,
          revenue_growth: null,
          npat_growth: null,
          current_ratio: null,
          debt_to_equity: null,
          dividend: null,
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
  }

  // Fallback cuối sang financial_charts chỉ khi SQLite không có BCTC năm
  if (!stockData.financials || stockData.financials.length === 0) {
    const financialChartAnnual = await getFinancialChartData(ticker, 'annual')
    if (financialChartAnnual?.newFiscalDateYear) {
      const years = financialChartAnnual.newFiscalDateYear
      const revs = financialChartAnnual.doanhSoThuan || []
      const profs = financialChartAnnual.lnst || []
      const assets = financialChartAnnual.tongCongTaiSan || []
      const equity = financialChartAnnual.nvVonChuSoHuu || []
      stockData.financials = years.map((yStr: string, idx: number) => {
        const yr = parseInt(yStr.slice(0, 4), 10)
        const r = revs[idx] != null ? Math.round(revs[idx]) : null
        const p = profs[idx] != null ? Math.round(profs[idx]) : null
        const net_margin = r && p != null && r > 0 ? Math.round((p / r) * 1000) / 10 : null
        return {
          year: yr,
          revenue: r,
          profit: p,
          assets: assets[idx] != null ? Math.round(assets[idx]) : null,
          equity: equity[idx] != null ? Math.round(equity[idx]) : null,
          liabilities: null,
          eps: null,
          bvps: null,
          roe: null,
          roa: null,
          gross_margin: null,
          net_margin,
          revenue_growth: null,
          npat_growth: null,
          current_ratio: null,
          debt_to_equity: null,
          dividend: null,
        }
      })
    }
  }

  // Lấy các bài báo cáo phân tích thực tế của mã từ kho dữ liệu và làm sạch dữ liệu VIP khỏi HTML ISR công khai
  // (Chỉ giữ cờ boolean teaser để hiện nút mời nâng cấp VIP; Hội viên VIP nạp giá trị thật qua /vip-meta trong ~1ms)
  const rawReports = getReportsForTicker(ticker)
  const companyReportsCount = getCompanyReportCountForSymbol(ticker)
  const hasKtplData =
    getAgmKtpl(ticker) != null ||
    rawReports.some((r) => r.bonusWelfareRate != null)
  const publicReports = rawReports.map((r) => ({
    ...r,
    title: sanitizeReportTitleForPublic(r.title),
    summary: sanitizeReportSummaryForPublic(r.summary, r.ticker || ticker),
    hasVipScore: r.score != null,
    hasVipRecommendation: Boolean(r.recommendation),
    hasVipTargetPrice: r.targetPrice != null && r.targetPrice > 0,
    hasVipUpside: r.upside != null,
    score: null,
    classification: null,
    targetPrice: null,
    currentPrice: null,
    upside: null,
    recommendation: null,
    bonusWelfareRate: null,
  }))

  // Đọc dữ liệu chi tiết BCTC cục bộ áp dụng cho TẤT CẢ các mã cổ phiếu
  const detailedSnapshot = getLocalFinancialSnapshot(
    ticker,
    stockData.company.name,
    stockData.company.exchange,
    stockData.financials
  )

  // Quét 6 cờ rủi ro cổ đông tự động từ BCTC, Kiểm toán & Cổ tức (0ms extra DB query)
  const latestRoe =
    manifestItem.roe ??
    (stockData.financials && stockData.financials.length > 0
      ? stockData.financials[stockData.financials.length - 1]?.roe ?? null
      : null)
  const redFlagScan = scanStockRedFlags({
    ticker,
    companyName: stockData.company.name,
    sector: stockData.company.sector,
    icbL1: stockData.company.icb_l1,
    fsQuarter: financialStatementsQuarter,
    fsAnnual: financialStatementsAnnual,
    evaluationData,
    dividendHistory,
    roe: latestRoe,
  })

  // Tín hiệu sớm trước BCTC (Nowcast 4 ngành thực địa: Cảng biển, Điện, Thủy sản, Hải quan)
  const nowcastSignal = getStockNowcast(ticker)

  // Hàng hóa tác động trực tiếp (Đầu ra hưởng lợi & Đầu vào chi phí từ /hang-hoa, 0ms RAM cache)
  const commodityExposure = getStockCommoditiesExposure(ticker)

  // Radar Dòng tiền Thông minh 90 ngày (CTCK Target Revision + Quỹ Mở + Giao dịch Nội bộ)
  const currentPriceVnd =
    evaluationData?.price != null && evaluationData.price > 0
      ? evaluationData.price
      : stockData.market?.price != null && stockData.market.price > 0
      ? stockData.market.price * 1000
      : null
  const smartMoneyRadar = getSmartMoneyRadar(ticker, stockData.company.name, currentPriceVnd)

  // Structured Data JSON-LD (Corporation + BreadcrumbList) tăng rich snippet SEO Google
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Corporation',
        name: stockData.company.name,
        tickerSymbol: ticker,
        url: `${SITE_URL}/stock/${ticker}`,
        ...(companyWebsiteMeta?.website ? { sameAs: [companyWebsiteMeta.website] } : {}),
        description: `Hồ sơ tài chính, báo cáo tài chính đa năm, định giá P/E, P/B, ROE và phân tích chuyên sâu cổ phiếu ${ticker} (${stockData.company.name}).`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Bộ lọc cổ phiếu', item: `${SITE_URL}/bo-loc` },
          { '@type': 'ListItem', position: 3, name: `${ticker} · ${stockData.company.name}`, item: `${SITE_URL}/stock/${ticker}` },
        ],
      },
    ],
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />
      <main className="w-full py-3 sm:py-5">
        <div className="px-2 sm:px-6 lg:px-8 w-full">
          <StockDetailView
            key={ticker}
            stockData={stockData}
            relatedStocks={relatedStocks}
            icbHierarchy={null}
            reports={publicReports}
            detailedSnapshot={detailedSnapshot}
            initialFinancialStatements={null}
            initialFinancialStatementsAnnual={null}
            precomputedOverview={precomputedOverview}
            bankAnalysisData={null}
            evaluationData={evaluationData}
            companyProfileData={null}
            financialChartQuarter={null}
            financialChartAnnual={null}
            valuationHistory={null}
            dividendHistory={dividendHistory}
            businessPlanData={null}
            profitStructureQuarter={null}
            profitStructureAnnual={null}
            costBreakdownQuarter={null}
            costBreakdownAnnual={null}
            balanceSheetQuarter={null}
            balanceSheetAnnual={null}
            capexFinancialQuarter={null}
            capexFinancialAnnual={null}
            debtDupontQuarter={null}
            debtDupontAnnual={null}
            agmData={null}
            availableAgmTickers={availableAgmTickers}
            bctcDataHopNhat={null}
            bctcDataCongTyMe={null}
            availableBctcTickers={availableBctcTickers}
            bctnData={null}
            availableBctnTickers={availableBctnTickers}
            hasBctc2026={hasBctc2026}
            hasBctcQ4={hasBctcQ4}
            hasBctcQ3={hasBctcQ3}
            hasBctcBanNien={hasBctcBanNien}
            hasBctc2025={hasBctc2025}
            ktplRate={null}
            hasKtplData={hasKtplData}
            articlesData={null}
            initialTab="overview"
            companyWebsiteMeta={companyWebsiteMeta}
            bctcDocuments={null}
            initialCandles={initialCandles}
            redFlagScan={redFlagScan}
            nowcastSignal={nowcastSignal}
            commodityExposure={commodityExposure}
            smartMoneyRadar={smartMoneyRadar}
            initialCompanyReportsCount={companyReportsCount}
          />
        </div>
      </main>
    </div>
  )
}
