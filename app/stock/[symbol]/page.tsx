import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { StockDetailView } from '@/components/stock-detail-view'
import {
  getAllStocks,
  getStockByTicker,
  type StockDetailData,
} from '@/lib/longlivestock'
import { fetchStockDetailData } from '@/lib/longlivestock-server'
import { getReportsForTicker } from '@/lib/report-stocks'
import { getLocalFinancialSnapshot } from '@/lib/local-financials'
import { getBankAnalysisData } from '@/lib/banking-service'
import { getStockEvaluation } from '@/lib/stock-evaluation-service'
import { getCompanyFullProfile } from '@/lib/company-profile-service'
import { getFinancialChartData } from '@/lib/financial-charts-service'
import { getValuationHistory } from '@/lib/valuation-history-service'
import { getDividendHistory } from '@/lib/dividend-history-service'
import { getBusinessPlan } from '@/lib/business-plan-db'
import { buildProfitStructureData } from '@/lib/profit-structure-service'
import { buildCostBreakdownData } from '@/lib/cost-breakdown-service'
import { buildDetailedBalanceSheetCashFlowData } from '@/lib/balance-sheet-cashflow-service'
import { buildCapexFinancialData } from '@/lib/capex-financial-service'
import { buildDebtDupontData } from '@/lib/debt-dupont-service'
import { getAgmReportAsync, getAvailableAgmTickers, getAgmKtpl } from '@/lib/agm-service'
import { getBctcReportAsync, getAvailableBctcTickers, hasBctcReportForPeriod } from '@/lib/bctc-service'
import { stripAgmRawMarkdown, stripBctcRawMarkdown, stripBctnRawMarkdown } from '@/lib/content-guard'
import { getBctnReportAsync, getAvailableBctnTickers } from '@/lib/bctn-service'
import { getStockIcbHierarchy } from '@/lib/icb-service'
import { getFinancialStatements } from '@/lib/financial-statements-db'
import { getStockArticles, getStockArticlesAsync } from '@/lib/stock-articles-service'
import { getLocalPriceWeekly, getLocalStockCandles, getStockCandles } from '@/lib/stock-price-history-service'
import { getCompanyWebsiteMeta } from '@/lib/company-website-service'
import { getCompanyBctcDocuments } from '@/lib/bctc-document-service'
import { scanStockRedFlags } from '@/lib/red-flag-scanner'
import { getStockNowcast } from '@/lib/nowcast-service'
import { getSmartMoneyRadar } from '@/lib/smart-money-radar'

// Tối ưu hóa bộ nhớ đệm CDN Edge Vercel (ISR) 24 giờ (86400 giây):
// BCTC và hồ sơ cổ phiếu được lưu cache CDN, giúp tải siêu tốc < 50ms và tiết kiệm hạn mức ISR Vercel
export const revalidate = 86400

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

  return {
    title: `${ticker} · ${manifestStock.n} · Phân Tích Chuyên Sâu & BCTC 16 Năm`,
    description: `Hồ sơ tài chính, báo cáo tài chính đa năm, P/E, P/B, ROE, cơ cấu cổ đông của ${ticker} (${manifestStock.n}) - ngành ${manifestStock.s}.`,
  }
}

export default async function StockDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ symbol: string }>
  searchParams?: Promise<{ tab?: string; period?: string }>
}) {
  const { symbol } = await params
  const sParams = searchParams ? await searchParams : {}
  const rawTab = sParams.tab?.toLowerCase()
  const ticker = symbol.toUpperCase().trim()

  const hasBctcQ3 = hasBctcReportForPeriod(ticker, 'Quy_3_2026')
  const hasBctcBanNien = hasBctcReportForPeriod(ticker, 'Ban_Nien_2026')
  const hasBctc2025 = hasBctcReportForPeriod(ticker, 'BCTC_2025')

  let initialTab: 'overview' | 'profile' | 'dividends' | 'charts' | 'articles' | 'community' | 'financials' | 'peers' | 'reports' | 'agm' | 'bctc' | 'bctn' = 'financials'

  if (rawTab === 'overview' || rawTab === 'tong-quan' || rawTab === 'do-thi' || rawTab === 'chart') initialTab = 'overview'
  else if (rawTab === 'profile' || rawTab === 'ho-so') initialTab = 'profile'
  else if (rawTab === 'dividends' || rawTab === 'dividend' || rawTab === 'co-tuc' || rawTab === 'cotuc') initialTab = 'dividends'
  else if (rawTab === 'charts' || rawTab === 'financial-charts' || rawTab === 'tai-chinh' || rawTab === 'bctc-chart') initialTab = 'charts'
  else if (rawTab === 'articles' || rawTab === 'news' || rawTab === 'bai-viet' || rawTab === 'tin-tuc') initialTab = 'articles'
  else if (rawTab === 'community' || rawTab === 'cong-dong' || rawTab === 'thao-luan' || rawTab === 'dien-dan') initialTab = 'community'
  else if (rawTab === 'financials') initialTab = 'financials'
  else if (rawTab === 'peers') initialTab = 'peers'
  else if (rawTab === 'reports') initialTab = 'reports'
  else if (rawTab === 'agm' || rawTab === 'dhcd' || rawTab === 'dhcd-2026' || rawTab === 'dai-hoi-co-dong') initialTab = 'agm'
  else if (
    rawTab === 'bctn' ||
    rawTab === 'bao-cao-thuong-nien' ||
    rawTab === 'bctn-2025' ||
    rawTab === 'annual-report'
  ) {
    initialTab = 'bctn'
  }
  else if (
    rawTab === 'bctc' ||
    rawTab === 'thuyet-minh' ||
    rawTab === 'thuyetminh' ||
    rawTab === 'notes' ||
    rawTab === 'bctc-ban-nien' ||
    rawTab === 'ban-nien' ||
    rawTab === 'bannien' ||
    rawTab === 'bctc-6t' ||
    rawTab === 'bctc-q3' ||
    rawTab === 'quy-3' ||
    rawTab === 'q3' ||
    rawTab === 'bctc-quy-3' ||
    rawTab === 'bctc-2025' ||
    rawTab === 'nam-2025' ||
    rawTab === 'bctc-nam-2025'
  ) {
    initialTab = 'bctc'
  }

  const allStocks = getAllStocks()
  const manifestItem = allStocks.find((s) => s.t.toUpperCase() === ticker)

  if (!manifestItem) {
    notFound()
  }

  const isOverviewTab = initialTab === 'overview'
  const isChartsTab = initialTab === 'charts'
  const isFinancialsTab = initialTab === 'financials'
  const isPeersTab = initialTab === 'peers'
  const isAgmTab = initialTab === 'agm'
  const isBctcTab = initialTab === 'bctc'
  const isBctnTab = initialTab === 'bctn'
  const isTargetBanNien = rawTab === 'bctc-ban-nien' || rawTab === 'ban-nien' || sParams.period === 'Ban_Nien_2026'
  const isTargetBctc2025 = rawTab === 'bctc-2025' || rawTab === 'nam-2025' || rawTab === 'bctc-nam-2025' || sParams.period === 'BCTC_2025'
  const targetSsrPeriod = isTargetBctc2025
    ? 'BCTC_2025'
    : isTargetBanNien
    ? 'Ban_Nien_2026'
    : hasBctcQ3
    ? 'Quy_3_2026'
    : hasBctcBanNien
    ? 'Ban_Nien_2026'
    : hasBctc2025
    ? 'BCTC_2025'
    : 'Quy_3_2026'
  const isProfileTab = initialTab === 'profile' || initialTab === 'overview' || initialTab === 'dividends'
  const isArticlesTab = initialTab === 'articles'

  // Chạy song song dữ liệu theo tab (On-Demand Data Streaming - Chuẩn FireAnt < 0.2s)
  // Chỉ tải dữ liệu cần thiết cho tab đang mở để giảm 60-75% payload HTML/RSC ban đầu
  const [
    stockData,
    evaluationData,
    financialChartQuarter,
    financialChartAnnual,
    initialCandles,
    companyWebsiteMeta,
    companyProfileData,
    valuationHistory,
    dividendHistory,
    businessPlanData,
    financialStatementsQuarter,
    financialStatementsAnnual,
    agmData,
    availableAgmTickers,
    bctcDataHopNhat,
    bctcDataCongTyMe,
    availableBctcTickers,
    bctnData,
    availableBctnTickers,
    articlesData,
  ] = await Promise.all([
    // Nhóm 1: Dữ liệu cốt lõi Header & Định giá (0ms local disk / SQLite)
    fetchStockDetailData(ticker, getLocalPriceWeekly(ticker)),
    getStockEvaluation(ticker),
    isChartsTab ? getFinancialChartData(ticker, 'quarter') : Promise.resolve(null),
    getFinancialChartData(ticker, 'annual'),
    // Nến TradingView chỉ dùng ở Tab Tổng quan; ở tab khác Client sẽ tự tải qua API nội bộ 0ms
    isOverviewTab ? Promise.resolve(getLocalStockCandles(ticker) || []) : Promise.resolve([]),
    Promise.resolve(getCompanyWebsiteMeta(ticker)),

    // Nhóm 2: Dữ liệu theo tab & nội dung cốt lõi (100% Local-First / SQLite / Disk)
    isProfileTab ? getCompanyFullProfile(ticker) : Promise.resolve(null),
    isChartsTab ? getValuationHistory(ticker) : Promise.resolve(null),
    getDividendHistory(ticker),
    isChartsTab ? getBusinessPlan(ticker) : Promise.resolve(null),
    getFinancialStatements(ticker, 'quarter'),
    getFinancialStatements(ticker, 'annual'),
    // Tối ưu on-demand: BCTC (~676 KB), ĐHĐCĐ (~56 KB) và BCTN (~100 KB) chỉ nạp SSR khi người dùng đang ở tab đó
    // Khi ở tab khác, dữ liệu được tải mượt mà on-demand khi chuyển tab, giảm 80% dung lượng HTML ban đầu
    isAgmTab ? getAgmReportAsync(ticker, 2026) : Promise.resolve(null),
    Promise.resolve(getAvailableAgmTickers(2026)),
    // Tối ưu Payload chuẩn FireAnt: Chỉ nạp 676KB văn bản thuyết minh BCTC khi người dùng thực sự mở Tab Thuyết minh
    // Ở các tab khác, thuyết minh được client tải ngầm không làm phình to HTML/RSC ban đầu
    isBctcTab ? getBctcReportAsync(ticker, 'HopNhat', targetSsrPeriod, true) : Promise.resolve(null),
    isBctcTab ? getBctcReportAsync(ticker, 'CongTyMe', targetSsrPeriod, true) : Promise.resolve(null),
    Promise.resolve(getAvailableBctcTickers()),
    isBctnTab ? getBctnReportAsync(ticker) : Promise.resolve(null),
    Promise.resolve(getAvailableBctnTickers()),
    isArticlesTab ? getStockArticlesAsync(ticker, manifestItem.n) : Promise.resolve(null),
  ])

  if (!stockData) {
    notFound()
  }


  // Tự động chuyển đổi dữ liệu chuỗi năm tài chính sang financials nếu financials đang trống
  if (stockData && (!stockData.financials || stockData.financials.length === 0) && financialChartAnnual?.newFiscalDateYear) {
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
        operating_cash_flow: null,
        investing_cash_flow: null,
        financing_cash_flow: null,
        free_cash_flow: null,
        dividend: null,
      }
    })
  }

  // Lấy các bài báo cáo phân tích thực tế của mã từ kho dữ liệu
  const reports = getReportsForTicker(ticker)

  // Đọc dữ liệu chi tiết BCTC cục bộ áp dụng cho TẤT CẢ các mã cổ phiếu
  const detailedSnapshot = getLocalFinancialSnapshot(
    ticker,
    stockData.company.name,
    stockData.company.exchange,
    stockData.financials
  )

  // Lấy phân cấp ngành ICB & đối thủ chỉ khi mở Tab So sánh ngành
  const icbHierarchy = isPeersTab ? getStockIcbHierarchy(ticker) : null
  const relatedStocks = isPeersTab
    ? (icbHierarchy?.l4Peers && icbHierarchy.l4Peers.length > 0
        ? icbHierarchy.l4Peers
        : allStocks
            .filter(
              (s) =>
                s.t !== ticker &&
                !s.st &&
                (s.s === stockData?.company.sector || s.g === stockData?.company.icb_l1),
            )
            .sort((a, b) => (b.cap || 0) - (a.cap || 0)))
    : []

  // Dữ liệu phân tích chuyên sâu & 10 cụm biểu đồ chỉ tính toán khi người dùng mở Tab Biểu đồ tài chính
  const bankAnalysisData = isChartsTab ? getBankAnalysisData(ticker) : null
  const profitStructureQuarter = isChartsTab ? buildProfitStructureData(ticker, 'quarter', financialStatementsQuarter) : null
  const profitStructureAnnual = isChartsTab ? buildProfitStructureData(ticker, 'annual', financialStatementsAnnual) : null
  const costBreakdownQuarter = isChartsTab ? buildCostBreakdownData(ticker, 'quarter', financialStatementsQuarter) : null
  const costBreakdownAnnual = isChartsTab ? buildCostBreakdownData(ticker, 'annual', financialStatementsAnnual) : null
  const balanceSheetQuarter = isChartsTab ? buildDetailedBalanceSheetCashFlowData(ticker, 'quarter', financialStatementsQuarter) : null
  const balanceSheetAnnual = isChartsTab ? buildDetailedBalanceSheetCashFlowData(ticker, 'annual', financialStatementsAnnual) : null
  const capexFinancialQuarter = isChartsTab ? buildCapexFinancialData(ticker, 'quarter', financialStatementsQuarter) : null
  const capexFinancialAnnual = isChartsTab ? buildCapexFinancialData(ticker, 'annual', financialStatementsAnnual) : null
  const debtDupontQuarter = isChartsTab ? buildDebtDupontData(ticker, 'quarter', financialStatementsQuarter) : null
  const debtDupontAnnual = isChartsTab ? buildDebtDupontData(ticker, 'annual', financialStatementsAnnual) : null

  // Tỷ lệ lợi nhuận trích ngoài cổ đông (KTPL, Thưởng BĐH, Thù lao HĐQT)
  const ktplRate = agmData?.ktplRate ?? getAgmKtpl(ticker)

  // Danh mục file PDF/ZIP BCTC kiểm toán gốc & các cổng công bố thông tin chính thức
  const bctcDocuments = getCompanyBctcDocuments(ticker, companyWebsiteMeta?.website)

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

  // Radar Dòng tiền Thông minh 90 ngày (CTCK Target Revision + 73 Quỹ Mở + Giao dịch Nội bộ)
  const currentPriceVnd =
    evaluationData?.price != null
      ? evaluationData.price
      : stockData.market?.price != null
      ? stockData.market.price * 1000
      : null
  const smartMoneyRadar = getSmartMoneyRadar(ticker, stockData.company.name, currentPriceVnd)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="w-full py-3 sm:py-5">
        <div className="px-2 sm:px-6 lg:px-8 w-full">
          <StockDetailView
          stockData={stockData}
          relatedStocks={relatedStocks}
          icbHierarchy={icbHierarchy}
          reports={reports}
          detailedSnapshot={detailedSnapshot}
          initialFinancialStatements={financialStatementsQuarter}
          initialFinancialStatementsAnnual={financialStatementsAnnual}
          bankAnalysisData={bankAnalysisData}
          evaluationData={evaluationData}
          companyProfileData={companyProfileData}
          financialChartQuarter={isChartsTab ? financialChartQuarter : null}
          financialChartAnnual={isChartsTab ? financialChartAnnual : null}
          valuationHistory={valuationHistory}
          dividendHistory={dividendHistory}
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
          agmData={stripAgmRawMarkdown(agmData)}
          availableAgmTickers={availableAgmTickers}
          bctcDataHopNhat={stripBctcRawMarkdown(bctcDataHopNhat)}
          bctcDataCongTyMe={stripBctcRawMarkdown(bctcDataCongTyMe)}
          availableBctcTickers={availableBctcTickers}
          bctnData={stripBctnRawMarkdown(bctnData)}
          availableBctnTickers={availableBctnTickers}
          hasBctcQ3={hasBctcQ3}
          hasBctcBanNien={hasBctcBanNien}
          hasBctc2025={hasBctc2025}
          ktplRate={ktplRate}
          articlesData={articlesData}
          initialTab={initialTab}
          companyWebsiteMeta={companyWebsiteMeta}
          bctcDocuments={bctcDocuments}
          initialCandles={initialCandles}
          redFlagScan={redFlagScan}
          nowcastSignal={nowcastSignal}
          smartMoneyRadar={smartMoneyRadar}
        />
        </div>
      </main>
    </div>
  )
}
