export type FundCategory = 'equity' | 'bond' | 'balanced'

export interface FundHolding {
  symbol: string
  name: string
  industry: string
  weight: number // % tỷ trọng danh mục
  assetType?: 'stock' | 'bond'
}

export interface FundIndustryWeight {
  industry: string
  weight: number // % tỷ trọng ngành
}

export interface Fund {
  id: string
  code: string // Mã CCQ: DCDS, VEOF, VCBF-MGF,...
  name: string
  category: FundCategory
  issuer: string // Dragon Capital, VinaCapital, VCBF, SSIAM,...
  issuerFullName?: string
  nav: number // Giá NAV gần nhất (VND)
  navDate: string // Ngày định giá NAV thực tế (dd/MM/yyyy)
  holdingsReportDate?: string // Ngày cập nhật báo cáo danh mục (dd/MM/yyyy)
  ytdReturn: number | null // % Lợi nhuận từ đầu năm (YTD)
  return1M?: number | null // % Lợi nhuận 1 tháng
  return3M?: number | null // % Lợi nhuận 3 tháng
  return6M?: number | null // % Lợi nhuận 6 tháng
  return1Y: number | null // % Lợi nhuận 1 năm
  return3Y: number | null // % Lợi nhuận 3 năm
  return5Y?: number | null // % Lợi nhuận 5 năm
  cagr3Y?: number | null // % Lợi nhuận kép bình quân/năm (36 tháng)
  returnInception?: number | null // % Lợi nhuận từ khi thành lập
  aumBillionVnd?: number // Quy mô tài sản (tỷ VNĐ)
  stockPercent?: number | null // % Tỷ trọng cổ phiếu
  bondPercent?: number | null // % Tỷ trọng trái phiếu
  cashPercent?: number | null // % Tỷ trọng tiền mặt & tương đương tiền
  otherPercent?: number | null // % Tỷ trọng tài sản khác
  riskLevel?: string // Cao / Trung bình / Thấp
  buyMinVnd?: number // Số tiền đầu tư tối thiểu (VNĐ)
  managementFee?: number // % Phí quản lý hàng năm
  inceptionDate?: string
  holdings: FundHolding[]
  industries?: FundIndustryWeight[]
  description: string
  fmarketId?: number
}

export interface StockHoldingStats {
  rank: number
  symbol: string
  name?: string
  industry: string
  fundCount: number
  avgWeight: number
}

export interface IndustryHoldingStats {
  rank: number
  industry: string
  fundCount: number
  avgWeight: number
}

export interface FundSnapshotData {
  lastUpdated: string
  formattedDate: string
  fundsCount: number
  funds: Fund[]
  topStocks: StockHoldingStats[]
  topIndustries: IndustryHoldingStats[]
  issuers: string[]
}

export const FUND_CATEGORIES: { key: FundCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'equity', label: 'Cổ phiếu' },
  { key: 'bond', label: 'Trái phiếu' },
  { key: 'balanced', label: 'Cân bằng' },
]
