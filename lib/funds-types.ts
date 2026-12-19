export type FundCategory = 'equity' | 'bond' | 'balanced'

export interface FundHolding {
  symbol: string
  name: string
  industry: string
  weight: number // % tỷ trọng danh mục
}

export interface Fund {
  id: string
  code: string // Mã CCQ: DCDS, VEOF, VCBF-MGF,...
  name: string
  category: FundCategory
  issuer: string // Dragon Capital, VinaCapital, VCBF, SSIAM,...
  issuerFullName?: string
  nav: number // Giá NAV gần nhất (VND)
  navDate: string // Ngày cập nhật NAV (dd/MM/yyyy)
  ytdReturn: number | null // % Lợi nhuận từ đầu năm (YTD)
  return1Y: number | null // % Lợi nhuận 1 năm
  return3Y: number | null // % Lợi nhuận 3 năm
  returnInception?: number | null // % Lợi nhuận từ khi thành lập
  aumBillionVnd?: number // Quy mô tài sản (tỷ VNĐ)
  managementFee?: number // % Phí quản lý hàng năm
  inceptionDate?: string
  holdings: FundHolding[]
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
