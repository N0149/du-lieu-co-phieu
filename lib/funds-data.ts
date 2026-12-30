// Dữ liệu quỹ mở Việt Nam (Open-ended Mutual Funds Vietnam)
// Tự động đồng bộ từ hệ thống dữ liệu thị trường Fmarket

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

export const FUND_CATEGORIES: { key: FundCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'equity', label: 'Cổ phiếu' },
  { key: 'bond', label: 'Trái phiếu' },
  { key: 'balanced', label: 'Cân bằng' },
]

export const FUND_ISSUERS: string[] = [
  "Tất cả tổ chức",
  "ACBC",
  "VIETCOMBANK FUND",
  "MIRAE ASSET",
  "DCVFM",
  "UOBAM VIETNAM",
  "SSIAM",
  "AMBER CAPITAL",
  "KIM",
  "VIETINBANK CAPITAL",
  "LPA",
  "ABF",
  "LIGHTHOUSE CAPITAL",
  "HDCAPITAL",
  "EASTSPRING VIET NAM",
  "MBCAPITAL",
  "VDAM",
  "VINACAPITAL",
  "TCAM",
  "MANULIFE INVESTMENTS",
  "VCAM",
  "IPA PARTNER",
  "PHFM",
  "PVCB CAPITAL",
  "NTP AM",
  "SGIC",
  "BAOVIETFUND",
  "DFVN"
]

export const FUNDS_DATA: Fund[] = [
  {
    "id": "acbc-sfund",
    "fmarketId": 124,
    "code": "ACBC-SFUND",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU THÔNG MINH ACBC",
    "category": "bond",
    "issuer": "ACBC",
    "issuerFullName": "CÔNG TY TNHH MTV QUẢN LÝ QUỸ ACB",
    "nav": 10000,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 0,
    "managementFee": 1,
    "inceptionDate": "",
    "description": "Quỹ hướng đến lợi nhuận ổn định, bảo toàn vốn và thanh khoản cao thông qua đầu tư vào tiền gửi và công cụ thị trường tiền tệ.",
    "holdings": []
  },
  {
    "id": "acbc-bond",
    "fmarketId": 123,
    "code": "ACBC-BOND",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU ACBC",
    "category": "bond",
    "issuer": "ACBC",
    "issuerFullName": "CÔNG TY TNHH MTV QUẢN LÝ QUỸ ACB",
    "nav": 10000,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 0,
    "managementFee": 1,
    "inceptionDate": "",
    "description": "Quỹ hướng đến tăng trưởng tài sản và thu nhập ổn định trong trung hạn thông qua danh mục đầu tư trái phiếu và các công cụ có thu nhập cố định.",
    "holdings": []
  },
  {
    "id": "vcbf-cfo",
    "fmarketId": 122,
    "code": "VCBF-CFO",
    "name": "QUỸ ĐẦU TƯ TỐI ƯU DÒNG TIỀN VCBF",
    "category": "bond",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 10125.04,
    "navDate": "30/12/2026",
    "ytdReturn": 1.25,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 1.25,
    "managementFee": 0.2,
    "inceptionDate": "15/09/2026",
    "description": "Quỹ Đầu tư chủ yếu vào các công cụ thị trường tiền tệ ngắn hạn, bao gồm tiền gửi ngân hàng, chứng chỉ tiền gửi của các tổ chức tín dụng, và có thể không quá 10% vào trái phiếu doanh nghiệp niêm yết và trái phiếu chào bán ra công chúng. Mang lại thu nhập tăng thêm, trong khi ưu tiên bảo toàn vốn và duy trì tính thanh khoản bằng cách đầu tư chủ yếu vào các công cụ thị trường tiền tệ ngắn hạn có tính an toàn cao.",
    "holdings": []
  },
  {
    "id": "madef",
    "fmarketId": 121,
    "code": "MADEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU CỔ TỨC MIRAE ASSET VIỆT NAM",
    "category": "equity",
    "issuer": "MIRAE ASSET",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MIREA ASSET VIỆT NAM",
    "nav": 10000,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 0,
    "managementFee": 1.75,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào nhóm Cổ phiếu VN30 nhằm tối đa hóa lợi nhuận dài hạn cho Nhà đầu tư trên cơ sở kết hợp giữa tăng trưởng vốn và các dòng thu nhập từ tài sản đầu tư. Quỹ đầu tư hướng tới tăng trưởng giá trị tài sản ròng dài hạn thông qua danh mục đầu tư vào các công ty có nền tảng tài chính vững mạnh, chính sách chia cổ tức rõ ràng và lịch sử chi trả cổ tức ổn định.",
    "holdings": []
  },
  {
    "id": "dcba",
    "fmarketId": 118,
    "code": "DCBA",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG DC",
    "category": "balanced",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 9392.73,
    "navDate": "30/12/2026",
    "ytdReturn": -6.07,
    "return1Y": null,
    "return3Y": null,
    "returnInception": -6.07,
    "managementFee": 1.75,
    "inceptionDate": "29/07/2026",
    "description": "Quỹ cân bằng, kết hợp giữa tăng trưởng và giảm rủi ro, lý tưởng cho bước chuyển từ tiết kiệm sang đầu tư.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 12.13
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.29
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 2.57
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.5
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 2.37
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.31
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 2.21
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.94
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 1.78
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 1.51
      }
    ]
  },
  {
    "id": "ummf",
    "fmarketId": 117,
    "code": "UMMF",
    "name": "QUỸ ĐẦU TƯ UNITED DÒNG TIỀN LINH HOẠT",
    "category": "bond",
    "issuer": "UOBAM VIETNAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ UOB ASSET MANAGEMENT (VIỆT NAM)",
    "nav": 10098.48,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 0.98,
    "managementFee": 0.6,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào tài sản như sau: Tài sản chiếm tỷ trọng cao trong danh mục đầu tư  (ví dụ: Trái phiếu doanh nghiệp,  Trái phiếu chính phủ, Chứng chỉ tiền gửi, Công cụ thị trường tiền tệ,…) và tài sản chiếm tỷ trọng vừa/thấp trong danh mục đầu tư (ví dụ: Trái phiếu doanh nghiệp,  Trái phiếu chính phủ, Chứng chỉ tiền gửi, Công cụ thị trường tiền tệ,…).",
    "holdings": []
  },
  {
    "id": "ssi-pdf",
    "fmarketId": 116,
    "code": "SSI-PDF",
    "name": "QUỸ ĐẦU TƯ CỔ TỨC TĂNG TRƯỞNG KÉP SSI",
    "category": "equity",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 10132.89,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 1.33,
    "managementFee": 1.9,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào các cổ phiếu có lịch sử và tiềm năng chi trả cổ tức cao, ổn định; hướng tới tăng trưởng vốn dài hạn cho Nhà đầu tư.",
    "holdings": [
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 8.11
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.1
      },
      {
        "symbol": "SAB",
        "name": "Sabeco",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.09
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 0.07
      },
      {
        "symbol": "DPR",
        "name": "DPR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.06
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 0.04
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.16
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 18.07
      }
    ]
  },
  {
    "id": "aeif",
    "fmarketId": 115,
    "code": "AEIF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU AMBER",
    "category": "equity",
    "issuer": "AMBER CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ AMBER",
    "nav": 8680.49,
    "navDate": "30/12/2026",
    "ytdReturn": -13.2,
    "return1Y": null,
    "return3Y": null,
    "returnInception": -13.2,
    "managementFee": 1.35,
    "inceptionDate": "11/05/2026",
    "description": "AEIF là quỹ mở đầu tư cổ phiếu đầu tư vào các cổ phiếu đầu ngành, cơ bản tốt có lợi thế cạnh tranh kết hợp cùng việc tối ưu hóa định lượng để kiểm soát rủi ro, hướng tới mục tiêu tăng trưởng bền vững cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "EVF",
        "name": "EVF",
        "industry": "Tài chính khác",
        "weight": 16.7
      },
      {
        "symbol": "EIB",
        "name": "Eximbank",
        "industry": "Ngân hàng",
        "weight": 15.71
      },
      {
        "symbol": "PIV",
        "name": "PIV",
        "industry": "Bất động sản",
        "weight": 3.49
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 1.08
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 1.07
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.05
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.82
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 0.79
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 0.76
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 0.71
      }
    ]
  },
  {
    "id": "ksif",
    "fmarketId": 114,
    "code": "KSIF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU CHIẾN LƯỢC KIM",
    "category": "bond",
    "issuer": "KIM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ KIM VIỆT NAM",
    "nav": 10407.33,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 4.07,
    "managementFee": 1.2,
    "inceptionDate": "",
    "description": "KSIF hướng tới lợi nhuận vượt lãi suất tiền gửi 6 tháng, đảm bảo tính thanh khoản cao, đầu tư đa dạng và linh hoạt vào trái phiếu doanh nghiệp chất lượng cao và các công cụ tiền tệ.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 14.5
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 12.82
      },
      {
        "symbol": "SHS12601-OTC",
        "name": "SHS12601-OTC",
        "industry": "Khác",
        "weight": 9.86
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 7.18
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 0.48
      }
    ]
  },
  {
    "id": "vbif",
    "fmarketId": 113,
    "code": "VBIF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG VIETINBANK",
    "category": "balanced",
    "issuer": "VIETINBANK CAPITAL",
    "issuerFullName": "CÔNG TY TNHH MTV QUẢN LÝ QUỸ NGÂN HÀNG THƯƠNG MẠI CỔ PHẦN CÔNG THƯƠNG VIỆT NAM",
    "nav": 10263.58,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 2.64,
    "managementFee": 1.5,
    "inceptionDate": "",
    "description": "Quỹ hướng tới mục tiêu là mang lại hiệu suất sinh lời ổn định đi kèm mức rủi ro được kiểm soát, tạo cơ hội tăng trưởng bền vững cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 0.01
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 17.21
      },
      {
        "symbol": "SHS12601",
        "name": "SHS12601",
        "industry": "Chứng khoán",
        "weight": 17.2
      },
      {
        "symbol": "SHB125017",
        "name": "SHB125017",
        "industry": "Ngân hàng",
        "weight": 4.15
      },
      {
        "symbol": "LPB125006",
        "name": "LPB125006",
        "industry": "Ngân hàng",
        "weight": 4.03
      }
    ]
  },
  {
    "id": "lplf",
    "fmarketId": 97,
    "code": "LPLF",
    "name": "QUỸ ĐẦU TƯ DOANH NGHIỆP DẪN ĐẦU LP ",
    "category": "equity",
    "issuer": "LPA",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ LPB",
    "nav": 8601.39,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": -13.99,
    "managementFee": 1.75,
    "inceptionDate": "",
    "description": "Mục tiêu đầu tư của Quỹ là tối đa hóa tăng trưởng giá trị tài sản cho nhà đầu tư thông qua việc đầu tư vào cổ phiếu của các doanh nghiệp có vị thế đầu ngành, có nền tảng tài chính vững chắc, năng lực cạnh tranh bền vững và tiềm năng tăng trưởng cao, được hưởng lợi từ chính sách ưu tiên phát triển của Nhà nước.",
    "holdings": [
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 9.08
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 6.82
      },
      {
        "symbol": "LPB",
        "name": "LPBank",
        "industry": "Ngân hàng",
        "weight": 6.67
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.86
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.81
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.74
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 3.13
      },
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 2.47
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 1.99
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 1.5
      }
    ]
  },
  {
    "id": "abef",
    "fmarketId": 96,
    "code": "ABEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU AN BÌNH THỊNH VƯỢNG",
    "category": "equity",
    "issuer": "ABF",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN AN BÌNH",
    "nav": 7843.14,
    "navDate": "30/12/2026",
    "ytdReturn": null,
    "return1Y": null,
    "return3Y": null,
    "returnInception": -21.57,
    "managementFee": 1.7,
    "inceptionDate": "",
    "description": "Quỹ Cổ phiếu An Bình Thịnh Vượng (ABEF) là quỹ đầu tư cổ phiếu theo phương pháp quản lý chủ động, tập trung vào các xu hướng tăng trưởng dài hạn của nền kinh tế. Quỹ xây dựng danh mục đa dạng từ các cổ phiếu chất lượng cao, được lựa chọn thông qua kết hợp phân tích vĩ mô, định lượng và cơ bản, nhằm tối ưu hóa lợi nhuận và mang lại tăng trưởng vượt trội trong dài hạn.",
    "holdings": [
      {
        "symbol": "ABB",
        "name": "ABB",
        "industry": "Ngân hàng",
        "weight": 6.89
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 5.62
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 5.59
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.9
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.89
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 4.65
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.57
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.56
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 4.51
      },
      {
        "symbol": "VPL",
        "name": "VPL",
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 4.22
      }
    ]
  },
  {
    "id": "lhfcf",
    "fmarketId": 93,
    "code": "LHFCF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU DÒNG TIỀN LINH HOẠT LIGHTHOUSE",
    "category": "bond",
    "issuer": "LIGHTHOUSE CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ LIGHTHOUSE",
    "nav": 10475.97,
    "navDate": "30/12/2026",
    "ytdReturn": 4.76,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 4.76,
    "managementFee": 0.9,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào các công cụ tài chính ngắn hạn có tính thanh khoản cao mang lại lợi nhuận ổn định và khả năng linh hoạt trong đầu tư ngắn hạn.",
    "holdings": [
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 18.82
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 18.67
      },
      {
        "symbol": "HDB125025",
        "name": "HDB125025",
        "industry": "Ngân hàng",
        "weight": 16.79
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 5.6
      }
    ]
  },
  {
    "id": "gdegf",
    "fmarketId": 92,
    "code": "GDEGF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG RỒNG VÀNG",
    "category": "equity",
    "issuer": "HDCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ HD",
    "nav": 7202.08,
    "navDate": "30/12/2026",
    "ytdReturn": -21.15,
    "return1Y": -21.04,
    "return3Y": null,
    "returnInception": -27.98,
    "managementFee": 1.2,
    "inceptionDate": "30/06/2025",
    "description": "Quỹ Đầu tư Cổ phiếu Tăng trưởng Rồng Vàng (GDEGF) được Ủy ban Chứng khoán Nhà nước cấp giấy chứng nhận đăng ký thành lập ngày 22/07/2025. Quỹ hướng đến tối đa hóa lợi nhuận đầu tư và sự tăng trưởng đầu tư trong trung và dài hạn thông qua phân bổ tỷ trọng đa số vào các cổ phiếu của các công ty vốn hóa vừa và lớn, có tiềm năng tăng trưởng cao.",
    "holdings": [
      {
        "symbol": "PHP",
        "name": "PHP",
        "industry": "Vận tải - Kho bãi",
        "weight": 12.12
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 10.84
      },
      {
        "symbol": "VIX",
        "name": "VIX",
        "industry": "Chứng khoán",
        "weight": 8.88
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.01
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.65
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.63
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.5
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.47
      },
      {
        "symbol": "TV2",
        "name": "TV2",
        "industry": "Dịch vụ tư vấn, hỗ trợ",
        "weight": 4.15
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4
      }
    ]
  },
  {
    "id": "usif",
    "fmarketId": 91,
    "code": "USIF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU UNITED THU NHẬP ỔN ĐỊNH",
    "category": "bond",
    "issuer": "UOBAM VIETNAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ UOB ASSET MANAGEMENT (VIỆT NAM)",
    "nav": 10525.9,
    "navDate": "30/12/2026",
    "ytdReturn": 5.26,
    "return1Y": null,
    "return3Y": null,
    "returnInception": 5.26,
    "managementFee": 0.6,
    "inceptionDate": "",
    "description": "USIF là một quỹ đầu tư trái phiếu dạng mở, cung cấp chứng chỉ quỹ ra công chúng. Mục tiêu của quỹ là tìm kiếm nguồn thu nhập ổn định thường xuyên đồng thời bảo toàn vốn cho Nhà đầu tư thông qua việc xây dựng một danh mục đầu tư đa dạng gồm các loại tiền gửi, công cụ thị trường tiền tệ và trái phiếu doanh nghiệp có chất lượng tín dụng tốt. Quỹ cũng định hướng chi trả lợi tức hàng năm.",
    "holdings": [
      {
        "symbol": "HDB125012",
        "name": "HDB125012",
        "industry": "Ngân hàng",
        "weight": 13.92
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.84
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.84
      },
      {
        "symbol": "KBCL12601 bond",
        "name": "KBCL12601 bond",
        "industry": "Bất động sản",
        "weight": 8.83
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 7.37
      },
      {
        "symbol": "VND125033",
        "name": "VND125033",
        "industry": "Chứng khoán",
        "weight": 7.17
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 6.82
      },
      {
        "symbol": "LPB121036",
        "name": "LPB121036",
        "industry": "Ngân hàng",
        "weight": 4.06
      },
      {
        "symbol": "BCM12403",
        "name": "BCM12403",
        "industry": "Bất động sản",
        "weight": 2.94
      },
      {
        "symbol": "TDP124010",
        "name": "TDP124010",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.77
      }
    ]
  },
  {
    "id": "ssi-ef",
    "fmarketId": 90,
    "code": "SSI-EF",
    "name": "QUỸ ĐẦU TƯ KIẾN TẠO TƯƠNG LAI SSI",
    "category": "balanced",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 9074.51,
    "navDate": "30/12/2026",
    "ytdReturn": -7.67,
    "return1Y": -7.37,
    "return3Y": null,
    "returnInception": -9.25,
    "managementFee": 1.75,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào cổ phiếu của doanh nghiệp quản trị tốt, minh bạch, tài chính vững và tài sản có thu nhập cố định, hướng tới tăng trưởng tài sản ròng dài hạn.",
    "holdings": [
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.27
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.25
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 3.12
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 2.31
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 2.29
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 2.25
      },
      {
        "symbol": "CTD",
        "name": "CTD",
        "industry": "Xây dựng",
        "weight": 2.21
      },
      {
        "symbol": "PHR",
        "name": "PHR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.56
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 18.61
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 17.56
      }
    ]
  },
  {
    "id": "evesg",
    "fmarketId": 89,
    "code": "EVESG",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU ESG EASTSPRING INVESTMENTS VIỆT NAM",
    "category": "equity",
    "issuer": "EASTSPRING VIET NAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ EASTSPRING INVESTMENTS",
    "nav": 10617,
    "navDate": "30/12/2026",
    "ytdReturn": -13.07,
    "return1Y": -11.71,
    "return3Y": null,
    "returnInception": 6.17,
    "managementFee": 1.3,
    "inceptionDate": "27/09/2024",
    "description": "Mục tiêu đầu tư của Quỹ là mang lại lợi nhuận tối ưu cho Nhà Đầu Tư trong dài hạn thông qua một danh mục đầu tư đa dạng vào các công ty có triển vọng tăng trưởng bền vững với mô hình kinh doanh phù hợp và có nỗ lực cải thiện các vấn đề liên quan đến Môi trường, Xã hội và Quản trị doanh nghiệp (Environmental – Social – Governance; viết tắt là ESG). \nMỗi công ty trong danh mục đầu tư sẽ được đánh giá thẻ điểm ESG theo quy trình đầu tư của Eastspring Việt Nam.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 19.52
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 6.39
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 6.02
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.07
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.03
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.8
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.74
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 3.22
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 2.95
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.82
      }
    ]
  },
  {
    "id": "mbam",
    "fmarketId": 88,
    "code": "MBAM",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU DÒNG TIỀN LINH HOẠT MB",
    "category": "bond",
    "issuer": "MBCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ MB",
    "nav": 11541,
    "navDate": "30/12/2026",
    "ytdReturn": 4.45,
    "return1Y": 4.47,
    "return3Y": null,
    "returnInception": 15.41,
    "managementFee": 1.5,
    "inceptionDate": "11/04/2024",
    "description": "Là sản phẩm quỹ mở trái phiếu mang lại giải pháp đầu tư linh hoạt ở kỳ ngắn hạn, lợi nhuận ổn định và hấp dẫn cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 20.69
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 16.35
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 0.18
      }
    ]
  },
  {
    "id": "bmff",
    "fmarketId": 87,
    "code": "BMFF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG BORDIER - MB FLAGSHIP",
    "category": "equity",
    "issuer": "MBCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ MB",
    "nav": 14714,
    "navDate": "30/12/2026",
    "ytdReturn": -7.11,
    "return1Y": -6.92,
    "return3Y": 37.32,
    "returnInception": 47.14,
    "managementFee": 1.8,
    "inceptionDate": "03/01/2023",
    "description": "BMFF là sản phẩm quỹ mở cổ phiếu với mục tiêu đem lại tăng trưởng 15 – 20%/năm và quản trị rủi ro chặt chẽ chuyên nghiệp.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 11.57
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 8.17
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 6.09
      },
      {
        "symbol": "TPB",
        "name": "TPBank",
        "industry": "Ngân hàng",
        "weight": 5
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.89
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.86
      },
      {
        "symbol": "TCI",
        "name": "TCI",
        "industry": "Chứng khoán",
        "weight": 3.17
      },
      {
        "symbol": "QNS",
        "name": "Đường Quảng Ngãi",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.08
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 5.97
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 5.35
      }
    ]
  },
  {
    "id": "kdef",
    "fmarketId": 86,
    "code": "KDEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU CỔ TỨC TĂNG TRƯỞNG KIM",
    "category": "equity",
    "issuer": "KIM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ KIM VIỆT NAM",
    "nav": 9759.42,
    "navDate": "30/12/2026",
    "ytdReturn": -24.44,
    "return1Y": -24.32,
    "return3Y": null,
    "returnInception": -2.41,
    "managementFee": 1.7,
    "inceptionDate": "",
    "description": "KDEF là Quỹ mở cổ phiếu với mục tiêu đầu tư vào các công ty mang lại thu nhập cổ tức hấp dẫn và có tiềm năng tăng trưởng vốn mạnh mẽ trong dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 17.58
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 7.76
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 5.52
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.35
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.13
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.2
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 3.1
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.09
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 2.92
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.83
      }
    ]
  },
  {
    "id": "rvpif",
    "fmarketId": 83,
    "code": "RVPIF",
    "name": "QUỸ ĐẦU TƯ THỊNH VƯỢNG RỒNG VIỆT",
    "category": "equity",
    "issuer": "VDAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ RỒNG VIỆT",
    "nav": 8514.5,
    "navDate": "30/12/2026",
    "ytdReturn": -22.63,
    "return1Y": -22.15,
    "return3Y": null,
    "returnInception": -14.85,
    "managementFee": 1.5,
    "inceptionDate": "",
    "description": "Quỹ hướng tới việc tạo ra lợi nhuận dài hạn thông qua chiến lược đầu tư tập trung vào cổ phiếu niêm yết và các tài sản tài chính khác theo quy định.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 6.26
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 6.11
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.86
      },
      {
        "symbol": "KBC",
        "name": "Kinh Bắc",
        "industry": "Bất động sản",
        "weight": 5.28
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 5.01
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.9
      },
      {
        "symbol": "KDH",
        "name": "Nhà Khang Điền",
        "industry": "Bất động sản",
        "weight": 4.66
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.55
      },
      {
        "symbol": "GEL",
        "name": "GEL",
        "industry": "Vật liệu xây dựng",
        "weight": 3.16
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.08
      }
    ]
  },
  {
    "id": "vcbf-aif",
    "fmarketId": 82,
    "code": "VCBF-AIF",
    "name": "QUỸ ĐẦU TƯ THU NHẬP CHỦ ĐỘNG VCBF",
    "category": "equity",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 9489.3,
    "navDate": "30/12/2026",
    "ytdReturn": -17.59,
    "return1Y": -17.12,
    "return3Y": null,
    "returnInception": -5.11,
    "managementFee": 1.9,
    "inceptionDate": "",
    "description": "Mục tiêu đầu tư là tăng trưởng tài sản từ tăng giá cổ phiếu và thu nhập cổ tức nhưng tập trung chủ yếu vào gia tăng thu nhập cổ tức thông qua phân bổ tỷ trọng cao hơn vào cổ phiếu cổ tức cao.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 6.04
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.46
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 5.28
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.31
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.15
      },
      {
        "symbol": "BWE",
        "name": "BWE",
        "industry": "Tiện ích",
        "weight": 4.01
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.97
      },
      {
        "symbol": "TLG",
        "name": "TLG",
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.34
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 3.07
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 3.06
      }
    ]
  },
  {
    "id": "enf",
    "fmarketId": 81,
    "code": "ENF",
    "name": "QUỸ ĐẦU TƯ NĂNG ĐỘNG EASTSPRING INVESTMENTS VIỆT NAM",
    "category": "balanced",
    "issuer": "EASTSPRING VIET NAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ EASTSPRING INVESTMENTS",
    "nav": 36881,
    "navDate": "30/12/2026",
    "ytdReturn": -11.45,
    "return1Y": -10.51,
    "return3Y": 17.03,
    "returnInception": 268.81,
    "managementFee": 1.5,
    "inceptionDate": "04/03/2014",
    "description": "Quỹ ENF hướng đến việc gia tăng một cách ổn định và bền vững vốn đầu tư thông qua đa dạng hóa các tài sản trong danh mục bao gồm cổ phiếu, trái phiếu và tiền gửi ngân hàng.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 8.54
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.03
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 2.91
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 2.74
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 2.72
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 2.61
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.34
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.05
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.91
      }
    ]
  },
  {
    "id": "vdef",
    "fmarketId": 80,
    "code": "VDEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU CƠ HỘI TIÊN PHONG VINACAPITAL",
    "category": "equity",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 10141.6,
    "navDate": "30/12/2026",
    "ytdReturn": -13.89,
    "return1Y": -13.38,
    "return3Y": null,
    "returnInception": 1.42,
    "managementFee": 1.75,
    "inceptionDate": "04/06/2024",
    "description": "Quỹ VDEF đầu tư vào cổ phiếu của những doanh nghiệp ít được thị trường chú ý và đang được định giá hấp dẫn. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu đạt lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ theo đuổi chiến lược đầu tư chủ động với mức độ tập trung cao, ưu tiên cổ phiếu vốn hóa vừa và nhỏ có mô hình kinh doanh khả năng mở rộng hoặc được kỳ vọng có bước đột phá, kèm theo các động lực đủ mạnh để mở ra dư địa định giá cao hơn, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "PHP",
        "name": "PHP",
        "industry": "Vận tải - Kho bãi",
        "weight": 8.14
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 6.66
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.95
      },
      {
        "symbol": "PHR",
        "name": "PHR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 5.9
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 5.28
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 5.1
      },
      {
        "symbol": "PVI",
        "name": "Bảo hiểm PVI",
        "industry": "Bảo hiểm",
        "weight": 4.76
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.74
      },
      {
        "symbol": "DPR",
        "name": "DPR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.61
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.51
      }
    ]
  },
  {
    "id": "tcgf",
    "fmarketId": 79,
    "code": "TCGF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG THÀNH CÔNG",
    "category": "equity",
    "issuer": "TCAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ THÀNH CÔNG",
    "nav": 9217.75,
    "navDate": "30/12/2026",
    "ytdReturn": -23.3,
    "return1Y": -24.16,
    "return3Y": null,
    "returnInception": -7.82,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ TCGF đặt mục tiêu lợi nhuận dài hạn với chiến lược đầu tư linh hoạt vào cổ phiếu của DN đầu ngành, chủ chốt của nền kinh tế, phù hợp từng giai đoạn thị trường.",
    "holdings": [
      {
        "symbol": "HSG",
        "name": "Tập đoàn Hoa Sen",
        "industry": "Vật liệu xây dựng",
        "weight": 8.01
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 7.95
      },
      {
        "symbol": "GEX",
        "name": "GEX",
        "industry": "Thiết bị điện",
        "weight": 7.53
      },
      {
        "symbol": "DIG",
        "name": "DIC Corp",
        "industry": "Bất động sản",
        "weight": 7.46
      },
      {
        "symbol": "VIX",
        "name": "VIX",
        "industry": "Chứng khoán",
        "weight": 7.17
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.38
      },
      {
        "symbol": "OCB",
        "name": "OCB",
        "industry": "Ngân hàng",
        "weight": 4.21
      },
      {
        "symbol": "VCK",
        "name": "VCK",
        "industry": "Chứng khoán",
        "weight": 4.21
      },
      {
        "symbol": "HHV",
        "name": "HHV",
        "industry": "Xây dựng",
        "weight": 3.95
      },
      {
        "symbol": "HHS",
        "name": "HHS",
        "industry": "Bán buôn",
        "weight": 3.87
      }
    ]
  },
  {
    "id": "uvdif",
    "fmarketId": 78,
    "code": "UVDIF",
    "name": "QUỸ ĐẦU TƯ UNITED THU NHẬP NĂNG ĐỘNG VIỆT NAM",
    "category": "balanced",
    "issuer": "UOBAM VIETNAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ UOB ASSET MANAGEMENT (VIỆT NAM)",
    "nav": 10246.25,
    "navDate": "30/12/2026",
    "ytdReturn": -3.77,
    "return1Y": -4.34,
    "return3Y": null,
    "returnInception": 6.46,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Mục tiêu đầu tư của Quỹ là tìm kiếm đồng thời nguồn thu nhập đều đặn định kỳ và tăng trưởng về vốn gốc trong dài hạn thông qua việc xây dựng một danh mục đầu tư đa dạng gồm các tài sản có thu nhập cố định và cổ phiếu chất lượng cao. Quỹ cũng hướng đến mục tiêu chi trả lợi tức mỗi năm.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 6.03
      },
      {
        "symbol": "HDB125012",
        "name": "HDB125012",
        "industry": "Ngân hàng",
        "weight": 9.28
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.6
      },
      {
        "symbol": "TDP124010",
        "name": "TDP124010",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 7.9
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 5.38
      },
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 4.09
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 4.02
      },
      {
        "symbol": "VND125033",
        "name": "VND125033",
        "industry": "Chứng khoán",
        "weight": 3.92
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 3.72
      },
      {
        "symbol": "HDC12502",
        "name": "HDC12502",
        "industry": "Bất động sản",
        "weight": 3.21
      }
    ]
  },
  {
    "id": "mdi",
    "fmarketId": 77,
    "code": "MDI",
    "name": "QUỸ ĐẦU TƯ NĂNG ĐỘNG MANULIFE",
    "category": "balanced",
    "issuer": "MANULIFE INVESTMENTS",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MANULIFE INVESTMENT (VIỆT NAM)",
    "nav": 10907,
    "navDate": "30/12/2026",
    "ytdReturn": -10.66,
    "return1Y": -10.09,
    "return3Y": null,
    "returnInception": 9.07,
    "managementFee": 1.75,
    "inceptionDate": "30/11/2023",
    "description": "Quỹ MDI quản lý bởi Manulife Investments Việt Nam đầu tư vào cổ phiếu, chứng khoán thu nhập cố định và chủ động điều chỉnh tỷ lệ đầu tư tài sản nhằm cân bằng rủi ro, lợi nhuận đầu tư trung, dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 6.88
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.98
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 3.48
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 2.34
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 2.3
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.12
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 1.88
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 1.78
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.76
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 1.73
      }
    ]
  },
  {
    "id": "lhcdf",
    "fmarketId": 76,
    "code": "LHCDF",
    "name": "QUỸ ĐẦU TƯ NĂNG ĐỘNG LIGHTHOUSE",
    "category": "equity",
    "issuer": "LIGHTHOUSE CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ LIGHTHOUSE",
    "nav": 9560.79,
    "navDate": "30/12/2026",
    "ytdReturn": -17.48,
    "return1Y": -17.72,
    "return3Y": null,
    "returnInception": -4.39,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ LHCDF đầu tư linh hoạt và chọn lọc vào những cổ phiếu có nền tảng và tiềm năng tăng trưởng tốt nhằm gia tăng giá trị trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "NAB",
        "name": "NAB",
        "industry": "Ngân hàng",
        "weight": 18.29
      },
      {
        "symbol": "DBD",
        "name": "DBD",
        "industry": "Chăm sóc sức khỏe",
        "weight": 10.03
      },
      {
        "symbol": "KDH",
        "name": "Nhà Khang Điền",
        "industry": "Bất động sản",
        "weight": 5.24
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.69
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.67
      },
      {
        "symbol": "NTP",
        "name": "Nhựa Tiền Phong",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.64
      },
      {
        "symbol": "VIX",
        "name": "VIX",
        "industry": "Chứng khoán",
        "weight": 4.37
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.07
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.88
      },
      {
        "symbol": "HHS",
        "name": "HHS",
        "industry": "Bán buôn",
        "weight": 3.21
      }
    ]
  },
  {
    "id": "vcamdf",
    "fmarketId": 75,
    "code": "VCAMDF",
    "name": "QUỸ ĐẦU TƯ BẢN VIỆT DISCOVERY",
    "category": "equity",
    "issuer": "VCAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN BẢN VIỆT",
    "nav": 9026.05,
    "navDate": "30/12/2026",
    "ytdReturn": -17.95,
    "return1Y": -18.19,
    "return3Y": null,
    "returnInception": -9.74,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ tập trung cổ phiếu vốn hóa vừa và nhỏ, có lợi thế cạnh tranh, nền tảng tài chính tốt, định giá chưa phản ánh đúng giá trị và tiềm năng tăng trưởng dài hạn.",
    "holdings": [
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 9.64
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.08
      },
      {
        "symbol": "TLG",
        "name": "TLG",
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.92
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 5
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 4.71
      },
      {
        "symbol": "NTP",
        "name": "Nhựa Tiền Phong",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.61
      },
      {
        "symbol": "BVB",
        "name": "BVB",
        "industry": "Ngân hàng",
        "weight": 4.39
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 4.14
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.13
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4
      }
    ]
  },
  {
    "id": "mafeqi",
    "fmarketId": 72,
    "code": "MAFEQI",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU MANULIFE",
    "category": "equity",
    "issuer": "MANULIFE INVESTMENTS",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MANULIFE INVESTMENT (VIỆT NAM)",
    "nav": 16661,
    "navDate": "30/12/2026",
    "ytdReturn": -20.65,
    "return1Y": -19.73,
    "return3Y": 10.74,
    "returnInception": 66.61,
    "managementFee": 1.75,
    "inceptionDate": "01/10/2014",
    "description": "Quỹ MAFEQI quản lý bởi Manulife Investments Việt Nam đầu tư đa dạng có chọn lọc vào 20-50 cổ phiếu các doanh nghiệp hàng đầu Việt Nam với mục tiêu gia tăng giá trị đầu tư trung, dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 16.07
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 8.2
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.21
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.04
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.78
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 4.73
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.85
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.74
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.56
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.44
      }
    ]
  },
  {
    "id": "mafbal",
    "fmarketId": 71,
    "code": "MAFBAL",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG MANULIFE",
    "category": "balanced",
    "issuer": "MANULIFE INVESTMENTS",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MANULIFE INVESTMENT (VIỆT NAM)",
    "nav": 16597,
    "navDate": "30/12/2026",
    "ytdReturn": -7.68,
    "return1Y": -7.14,
    "return3Y": 15.84,
    "returnInception": 65.97,
    "managementFee": 1.2,
    "inceptionDate": "29/09/2017",
    "description": "Quỹ MAFBAL quản lý bởi Manulife Investments Việt Nam phân bổ đầu tư cân bằng vào cổ phiếu và chứng khoán thu nhập cố định với mục tiêu cân bằng rủi ro & lợi nhuận đầu tư trung, dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 5.44
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.29
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 2.33
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.17
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 2.02
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 1.98
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.71
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.67
      },
      {
        "symbol": "VIC124005",
        "name": "VIC124005",
        "industry": "Bất động sản",
        "weight": 3.97
      },
      {
        "symbol": "TCXC12602",
        "name": "TCXC12602",
        "industry": "Chứng khoán",
        "weight": 3.33
      }
    ]
  },
  {
    "id": "vcambf",
    "fmarketId": 70,
    "code": "VCAMBF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG BẢN VIỆT",
    "category": "balanced",
    "issuer": "VCAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN BẢN VIỆT",
    "nav": 19193.81,
    "navDate": "30/12/2026",
    "ytdReturn": -12.21,
    "return1Y": -12.05,
    "return3Y": 19.07,
    "returnInception": 91.94,
    "managementFee": 1.2,
    "inceptionDate": "11/04/2014",
    "description": "VCAMBF tuân theo chiến lược phân bổ tài sản chủ động với tỷ lệ 50% - 70% dành cho cổ phiếu niêm yết và phần còn lại dành cho tài sản có thu nhập cố định.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.75
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 3.04
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 2.95
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.54
      },
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 2.51
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 2.49
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 2.14
      },
      {
        "symbol": "HVN",
        "name": "HVN",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.13
      },
      {
        "symbol": "GEE",
        "name": "GEE",
        "industry": "Thiết bị điện",
        "weight": 2
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 1.95
      }
    ]
  },
  {
    "id": "lpbf",
    "fmarketId": 69,
    "code": "LPBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LP",
    "category": "bond",
    "issuer": "LPA",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ LPB",
    "nav": 11088.07,
    "navDate": "30/12/2026",
    "ytdReturn": 7.7,
    "return1Y": 7.8,
    "return3Y": null,
    "returnInception": 11.07,
    "managementFee": 1.2,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ Đầu tư Trái phiếu LP (LPBF) hướng tới mục tiêu mang lại lợi nhuận ổn định, hấp dẫn và bền vững cho Nhà đầu tư thông qua việc đầu tư vào danh mục trái phiếu niêm yết của các doanh nghiệp hàng đầu, chứng chỉ tiền gửi của các tổ chức phát hành uy tín và các tài sản có thu nhập cố định khác. Quỹ LPBF phù hợp với nhà đầu tư tìm kiếm giải pháp tích lũy an toàn, ổn định và linh hoạt, hướng đến tăng trưởng tài sản bền vững.",
    "holdings": [
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 17.69
      },
      {
        "symbol": "LPB125007",
        "name": "LPB125007",
        "industry": "Ngân hàng",
        "weight": 17.36
      },
      {
        "symbol": "HDB125012",
        "name": "HDB125012",
        "industry": "Ngân hàng",
        "weight": 17.06
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 15.28
      },
      {
        "symbol": "VIC124003",
        "name": "VIC124003",
        "industry": "Bất động sản",
        "weight": 8.93
      },
      {
        "symbol": "KBCL12601",
        "name": "KBCL12601",
        "industry": "Bất động sản",
        "weight": 8.83
      },
      {
        "symbol": "VIC124005",
        "name": "VIC124005",
        "industry": "Bất động sản",
        "weight": 8.71
      },
      {
        "symbol": "VSCL12601",
        "name": "VSCL12601",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.03
      }
    ]
  },
  {
    "id": "vndcf",
    "fmarketId": 40,
    "code": "VNDCF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LINH HOẠT VND",
    "category": "bond",
    "issuer": "IPA PARTNER",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ IPA PARTNER",
    "nav": 12068.4,
    "navDate": "30/12/2026",
    "ytdReturn": 5.91,
    "return1Y": 5.89,
    "return3Y": 17.49,
    "returnInception": 20.68,
    "managementFee": 0.9,
    "inceptionDate": "04/08/2023",
    "description": "Quỹ VNDCF giúp tối ưu lợi nhuận cho nguồn tiền nhàn rỗi ngắn hạn của Nhà đầu tư, phù hợp với dòng tiền đầu tư dưới 06 tháng.",
    "holdings": [
      {
        "symbol": "CVT122009",
        "name": "CVT122009",
        "industry": "Vật liệu xây dựng",
        "weight": 18.96
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 9.92
      },
      {
        "symbol": "TCX126011",
        "name": "TCX126011",
        "industry": "Chứng khoán",
        "weight": 4.45
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.62
      },
      {
        "symbol": "VBA121033",
        "name": "VBA121033",
        "industry": "Ngân hàng",
        "weight": 3.17
      },
      {
        "symbol": "HDB125011",
        "name": "HDB125011",
        "industry": "Ngân hàng",
        "weight": 3.16
      }
    ]
  },
  {
    "id": "vmeef",
    "fmarketId": 68,
    "code": "VMEEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU KINH TẾ HIỆN ĐẠI VINACAPITAL",
    "category": "equity",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 13097.06,
    "navDate": "30/12/2026",
    "ytdReturn": -19.93,
    "return1Y": -19.44,
    "return3Y": 16.41,
    "returnInception": 30.97,
    "managementFee": 1.75,
    "inceptionDate": "11/04/2023",
    "description": "Quỹ VMEEF đầu tư vào cổ phiếu của những doanh nghiệp có triển vọng tốt về tăng trưởng doanh thu và lợi nhuận trong dài hạn, gắn liền với các động lực phát triển kinh tế hiện đại của Việt Nam. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu mang lại lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ áp dụng cách tiếp cận chủ động để xây dựng danh mục đón đầu các động lực tăng trưởng cốt lõi như đô thị hóa, sự bùng nổ của tầng lớp trung lưu và số hóa, tập trung vào các doanh nghiệp cung cấp giải pháp trong lĩnh vực dịch vụ tài chính, bán lẻ hiện đại, bất động sản đô thị và giải pháp ứng dụng công nghệ tại vùng định giá hợp lý, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 8.74
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 7.15
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 7.11
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 7.05
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 6.63
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.67
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 4.31
      },
      {
        "symbol": "NLG",
        "name": "Nam Long",
        "industry": "Bất động sản",
        "weight": 3.88
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.72
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.4
      }
    ]
  },
  {
    "id": "dcip",
    "fmarketId": 67,
    "code": "DCIP",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU GIA TĂNG THU NHẬP CỐ ĐỊNH DC",
    "category": "bond",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 12627.24,
    "navDate": "30/12/2026",
    "ytdReturn": 6.46,
    "return1Y": 6.55,
    "return3Y": 18.45,
    "returnInception": 26.27,
    "managementFee": 1.2,
    "inceptionDate": "24/05/2021",
    "description": "DCIP – Quỹ đầu tư trái phiếu gia tăng thu nhập cố định DC là quỹ mở được thiết kế đặc biệt cho các nhu cầu đầu tư ngắn hạn (dưới 6 tháng) thông qua một danh mục đầu tư đa dạng hóa, bao gồm các tài sản có tính phòng vệ như trái phiếu, chứng chỉ tiền gửi.",
    "holdings": [
      {
        "symbol": "VPI124001",
        "name": "VPI124001",
        "industry": "Bất động sản",
        "weight": 10.76
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.92
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 7.87
      },
      {
        "symbol": "CIIL12601",
        "name": "CIIL12601",
        "industry": "Xây dựng",
        "weight": 7.86
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 6.32
      },
      {
        "symbol": "SHSL12603",
        "name": "SHSL12603",
        "industry": "Chứng khoán",
        "weight": 3.14
      },
      {
        "symbol": "VND125032",
        "name": "VND125032",
        "industry": "Chứng khoán",
        "weight": 0.79
      },
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 0.79
      }
    ]
  },
  {
    "id": "phvsf",
    "fmarketId": 66,
    "code": "PHVSF",
    "name": "QUỸ ĐẦU TƯ CHỌN LỌC PHÚ HƯNG VIỆT NAM",
    "category": "equity",
    "issuer": "PHFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ PHÚ HƯNG",
    "nav": 10915.08,
    "navDate": "30/12/2026",
    "ytdReturn": -18.78,
    "return1Y": -18.45,
    "return3Y": 3.8,
    "returnInception": 9.15,
    "managementFee": 1.5,
    "inceptionDate": "21/11/2022",
    "description": "Quỹ PHVSF đầu tư vào các loại chứng khoán niêm yết tại Việt Nam. Quỹ áp dụng nguyên tắc đầu tư thận trọng với chiến lược đầu tư giá trị nhằm đạt mục tiêu gia tăng ổn định giá trị tài sản cho Nhà đầu tư trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.65
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.35
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.32
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.2
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.03
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.01
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.99
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.91
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 3.67
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.67
      }
    ]
  },
  {
    "id": "abbf",
    "fmarketId": 65,
    "code": "ABBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU AN BÌNH",
    "category": "bond",
    "issuer": "ABF",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN AN BÌNH",
    "nav": 14991.18,
    "navDate": "30/12/2026",
    "ytdReturn": 7.75,
    "return1Y": 7.77,
    "return3Y": 20.82,
    "returnInception": 49.91,
    "managementFee": 0.525,
    "inceptionDate": "03/11/2020",
    "description": "Quỹ trái phiếu có quy mô lớn nhất nền tảng Fmarket năm 2024 với chiến lược tăng trưởng lợi nhuận ổn định đề cao sự an toàn, đạt giải quốc tế \"Nhà đầu tư Trái phiếu tốt nhất VN\" của Asia Asset Management.",
    "holdings": [
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 20.5
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.63
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 9.59
      },
      {
        "symbol": "VIC124003",
        "name": "VIC124003",
        "industry": "Bất động sản",
        "weight": 6.53
      },
      {
        "symbol": "VIC124005",
        "name": "VIC124005",
        "industry": "Bất động sản",
        "weight": 5.39
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.18
      },
      {
        "symbol": "VHM121025",
        "name": "VHM121025",
        "industry": "Bất động sản",
        "weight": 3.69
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.19
      },
      {
        "symbol": "CTG121031",
        "name": "CTG121031",
        "industry": "Ngân hàng",
        "weight": 0.16
      }
    ]
  },
  {
    "id": "lhbf",
    "fmarketId": 64,
    "code": "LHBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LIGHTHOUSE",
    "category": "bond",
    "issuer": "LIGHTHOUSE CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ LIGHTHOUSE",
    "nav": 15563.84,
    "navDate": "30/12/2026",
    "ytdReturn": 6.2,
    "return1Y": 6.08,
    "return3Y": 26.14,
    "returnInception": 55.64,
    "managementFee": 1,
    "inceptionDate": "29/12/2022",
    "description": "Quỹ LHBF tập trung vào các tài sản có thu nhập cố định có chất lượng tốt. Quỹ có mức rủi ro thấp, phù hợp cho mục đích đầu tư trung và dài hạn.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 11.01
      },
      {
        "symbol": "CII425021",
        "name": "CII425021",
        "industry": "Xây dựng",
        "weight": 7.91
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 7.71
      },
      {
        "symbol": "CTG123019",
        "name": "CTG123019",
        "industry": "Ngân hàng",
        "weight": 7.2
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 6.12
      },
      {
        "symbol": "CTD126006",
        "name": "CTD126006",
        "industry": "Xây dựng",
        "weight": 5.5
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 5.5
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 5.5
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 4.96
      },
      {
        "symbol": "CII426028",
        "name": "CII426028",
        "industry": "Xây dựng",
        "weight": 3.35
      }
    ]
  },
  {
    "id": "vcamfi",
    "fmarketId": 63,
    "code": "VCAMFI",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU BẢN VIỆT",
    "category": "bond",
    "issuer": "VCAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN BẢN VIỆT",
    "nav": 12744.87,
    "navDate": "30/12/2026",
    "ytdReturn": 4.68,
    "return1Y": 4.33,
    "return3Y": 17.83,
    "returnInception": 27.45,
    "managementFee": 1,
    "inceptionDate": "22/09/2022",
    "description": "Mục tiêu đầu tư của Quỹ là mang lại lợi nhuận dài hạn bằng cách đầu tư chủ yếu vào trái phiếu, công cụ thị trường tiền tệ, tiền gửi có kỳ hạn và các công cụ có thu nhập cố định khác.",
    "holdings": [
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.95
      },
      {
        "symbol": "VBA121033",
        "name": "VBA121033",
        "industry": "Ngân hàng",
        "weight": 2.36
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 1.98
      },
      {
        "symbol": "LPB121036",
        "name": "LPB121036",
        "industry": "Ngân hàng",
        "weight": 1.49
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 1.49
      }
    ]
  },
  {
    "id": "hdbond",
    "fmarketId": 62,
    "code": "HDBOND",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LỢI TỨC CAO HD",
    "category": "bond",
    "issuer": "HDCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ HD",
    "nav": 12285.81,
    "navDate": "30/12/2026",
    "ytdReturn": -0.01,
    "return1Y": 0.21,
    "return3Y": 12.79,
    "returnInception": 22.86,
    "managementFee": 0.95,
    "inceptionDate": "30/12/2022",
    "description": "Quỹ HDBOND đầu tư tập trung vào các tài sản có thu nhập cố định như Trái phiếu doanh nghiệp niêm yết, chứng chỉ tiền gửi có lợi suất cao nhằm tối đa hóa lợi nhuận trong dài hạn. Quản lý chủ động, hướng tới mục tiêu gia tăng tài sản ổn định cho khách hàng.",
    "holdings": [
      {
        "symbol": "HSG",
        "name": "Tập đoàn Hoa Sen",
        "industry": "Vật liệu xây dựng",
        "weight": 3
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 2.39
      },
      {
        "symbol": "MBS",
        "name": "Chứng khoán MB",
        "industry": "Chứng khoán",
        "weight": 1.89
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 1.02
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 16.87
      },
      {
        "symbol": "TDP124010",
        "name": "TDP124010",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 16.72
      },
      {
        "symbol": "CII425021",
        "name": "CII425021",
        "industry": "Xây dựng",
        "weight": 13.46
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 13.17
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 9.14
      },
      {
        "symbol": "CII425002",
        "name": "CII425002",
        "industry": "Xây dựng",
        "weight": 3.03
      }
    ]
  },
  {
    "id": "pfgf",
    "fmarketId": 61,
    "code": "PFGF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG LINH HOẠT PVCOM",
    "category": "balanced",
    "issuer": "PVCB CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ NGÂN HÀNG TMCP ĐẠI CHÚNG VIỆT NAM",
    "nav": 5854.62,
    "navDate": "30/12/2026",
    "ytdReturn": -42.37,
    "return1Y": -26.84,
    "return3Y": -42.71,
    "returnInception": -41.45,
    "managementFee": 1.3,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ xây dựng một danh mục kết hợp tối ưu và linh hoạt giữa cổ phiếu, tập trung vào các cổ phiếu của doanh nghiệp có vốn hóa lớn, thanh khoản cao trên thị trường chứng khoán và các tài sản có thu nhập cố định nhằm tối đa hóa lợi nhuận cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.6
      },
      {
        "symbol": "CTD",
        "name": "CTD",
        "industry": "Xây dựng",
        "weight": 1.21
      },
      {
        "symbol": "VND",
        "name": "Chứng khoán VNDIRECT",
        "industry": "Chứng khoán",
        "weight": 0.24
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 0.01
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 11.98
      }
    ]
  },
  {
    "id": "uveef",
    "fmarketId": 58,
    "code": "UVEEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU UNITED ESG VIỆT NAM",
    "category": "equity",
    "issuer": "UOBAM VIETNAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ UOB ASSET MANAGEMENT (VIỆT NAM)",
    "nav": 14367.71,
    "navDate": "30/12/2026",
    "ytdReturn": -21.61,
    "return1Y": -21.09,
    "return3Y": 16.94,
    "returnInception": 43.68,
    "managementFee": 1.75,
    "inceptionDate": "30/09/2022",
    "description": "Quỹ UVEEF đầu tư vào cổ phiếu niêm yết có nền tảng cơ bản tốt, đạt tiêu chuẩn cao các chuẩn mực ESG và có triển vọng tăng trưởng bền vững trong dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 19.45
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.73
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 4.52
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.26
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.1
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.04
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.99
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.76
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 3.75
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.5
      }
    ]
  },
  {
    "id": "vlbf",
    "fmarketId": 53,
    "code": "VLBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU THANH KHOẢN VINACAPITAL",
    "category": "bond",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 12987.96,
    "navDate": "30/12/2026",
    "ytdReturn": 5.66,
    "return1Y": 5.67,
    "return3Y": 15.38,
    "returnInception": 29.88,
    "managementFee": 0.9,
    "inceptionDate": "13/08/2021",
    "description": "Quỹ tối ưu lợi nhuận bằng cách đầu tư vào tài sản có thu nhập cố định tốt, thanh khoản linh hoạt, phù hợp với nhà đầu tư có mục đích đầu tư ngắn hoặc trung hạn.",
    "holdings": [
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 15.68
      },
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 8.92
      },
      {
        "symbol": "HDC12501",
        "name": "HDC12501",
        "industry": "Bất động sản",
        "weight": 6.69
      }
    ]
  },
  {
    "id": "ntppf",
    "fmarketId": 52,
    "code": "NTPPF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TRIỂN VỌNG NTP",
    "category": "equity",
    "issuer": "NTP AM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ NTP",
    "nav": 8764.5,
    "navDate": "30/12/2026",
    "ytdReturn": -18.88,
    "return1Y": -18.37,
    "return3Y": -12.69,
    "returnInception": -12.35,
    "managementFee": 1.75,
    "inceptionDate": "12/06/2022",
    "description": "Quỹ áp dụng chiến lược đầu tư chủ động, phần lớn tài sản sẽ được phân bổ vào những doanh nghiệp vốn hóa lớn trên thị trường, mang tính tiêu biểu.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 12.2
      },
      {
        "symbol": "HCM",
        "name": "Chứng khoán HSC",
        "industry": "Chứng khoán",
        "weight": 7.6
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 5.6
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.8
      },
      {
        "symbol": "CTD",
        "name": "CTD",
        "industry": "Xây dựng",
        "weight": 4.8
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 4.4
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.4
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.4
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.2
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 4.1
      }
    ]
  },
  {
    "id": "asbf",
    "fmarketId": 51,
    "code": "ASBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU AN TOÀN AMBER",
    "category": "bond",
    "issuer": "AMBER CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ AMBER",
    "nav": 13494.63,
    "navDate": "30/12/2026",
    "ytdReturn": 7.03,
    "return1Y": 7.04,
    "return3Y": 18.61,
    "returnInception": 34.95,
    "managementFee": 0.85,
    "inceptionDate": "25/05/2021",
    "description": "ASBF là quỹ đầu tư trái phiếu siêu an toàn trên thị trường với mục tiêu tối ưu hóa lợi nhuận và đảm bảo an toàn cho vốn ngay cả khi thị trường nhiều biến động.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.94
      }
    ]
  },
  {
    "id": "maff",
    "fmarketId": 50,
    "code": "MAFF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LINH HOẠT MIRAE ASSET VIỆT NAM",
    "category": "bond",
    "issuer": "MIRAE ASSET",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MIREA ASSET VIỆT NAM",
    "nav": 14208.13,
    "navDate": "30/12/2026",
    "ytdReturn": 6.8,
    "return1Y": 6.53,
    "return3Y": 22.48,
    "returnInception": 42.08,
    "managementFee": 0.8,
    "inceptionDate": "17/12/2021",
    "description": "Mục tiêu của Quỹ là tạo ra lợi nhuận hấp dẫn, cạnh tranh hơn sản phẩm thu nhập cố định khác trên cơ sở linh hoạt kết hợp các nhóm sản phẩm có lợi suất hấp dẫn.",
    "holdings": [
      {
        "symbol": "BVB125003",
        "name": "BVB125003",
        "industry": "Ngân hàng",
        "weight": 12.14
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.17
      },
      {
        "symbol": "LPB121036",
        "name": "LPB121036",
        "industry": "Ngân hàng",
        "weight": 7.11
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 6.53
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.22
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.42
      },
      {
        "symbol": "LPB122011",
        "name": "LPB122011",
        "industry": "Ngân hàng",
        "weight": 3.27
      },
      {
        "symbol": "LPB125027",
        "name": "LPB125027",
        "industry": "Ngân hàng",
        "weight": 2.97
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 1.92
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.63
      }
    ]
  },
  {
    "id": "vlgf",
    "fmarketId": 49,
    "code": "VLGF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG DÀI HẠN VIỆT NAM",
    "category": "equity",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 10468,
    "navDate": "30/12/2026",
    "ytdReturn": -21.85,
    "return1Y": -21.28,
    "return3Y": 9.86,
    "returnInception": 4.68,
    "managementFee": 1.5,
    "inceptionDate": "16/11/2021",
    "description": "Quỹ đầu tư tập trung vào các cổ phiếu chất lượng cao của các công ty có quản trị tốt, có vị thế hàng đầu trong ngành, có triển vọng tăng trưởng dài hạn.",
    "holdings": [
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 15.06
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.12
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 7.8
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 6.68
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 4.87
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.83
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.5
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.31
      },
      {
        "symbol": "DGW",
        "name": "Thế Giới Số (Digiworld)",
        "industry": "Bán buôn",
        "weight": 3.91
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.88
      }
    ]
  },
  {
    "id": "mbvf",
    "fmarketId": 47,
    "code": "MBVF",
    "name": "QUỸ ĐẦU TƯ GIÁ TRỊ MB CAPITAL",
    "category": "equity",
    "issuer": "MBCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ MB",
    "nav": 24684,
    "navDate": "30/12/2026",
    "ytdReturn": -8.19,
    "return1Y": -8.02,
    "return3Y": 34.72,
    "returnInception": 146.84,
    "managementFee": 1.5,
    "inceptionDate": "25/04/2014",
    "description": "Quỹ đầu tư trung và dài hạn vào các cổ phiếu được định giá rẻ so với lợi nhuận hoặc tài sản, nhằm tối ưu hóa hiệu quả đầu tư.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 11.91
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 10.47
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 5.36
      },
      {
        "symbol": "TPB",
        "name": "TPBank",
        "industry": "Ngân hàng",
        "weight": 5.26
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.87
      },
      {
        "symbol": "QTP",
        "name": "QTP",
        "industry": "Tiện ích",
        "weight": 3.84
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.71
      },
      {
        "symbol": "TCI",
        "name": "TCI",
        "industry": "Chứng khoán",
        "weight": 3.32
      },
      {
        "symbol": "QNS",
        "name": "Đường Quảng Ngãi",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.19
      },
      {
        "symbol": "DPR",
        "name": "DPR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3
      }
    ]
  },
  {
    "id": "mbbond",
    "fmarketId": 48,
    "code": "MBBOND",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU MB",
    "category": "bond",
    "issuer": "MBCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ MB",
    "nav": 17419,
    "navDate": "30/12/2026",
    "ytdReturn": 6.87,
    "return1Y": 6.89,
    "return3Y": 24.02,
    "returnInception": 74.19,
    "managementFee": 1.2,
    "inceptionDate": "26/03/2018",
    "description": "Quỹ MBBOND đầu tư vào các loại trái phiếu, các công cụ có thu nhập cố định mang đến cho Nhà đầu tư nguồn thu nhập hấp dẫn, ổn định và an toàn.",
    "holdings": [
      {
        "symbol": "NVL122001",
        "name": "NVL122001",
        "industry": "Bất động sản",
        "weight": 65.2
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 5.45
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 0.56
      }
    ]
  },
  {
    "id": "vcbf-mgf",
    "fmarketId": 46,
    "code": "VCBF-MGF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG VCBF",
    "category": "equity",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 11535.33,
    "navDate": "30/12/2026",
    "ytdReturn": -19.45,
    "return1Y": -19.12,
    "return3Y": 9.74,
    "returnInception": 15.35,
    "managementFee": 1.9,
    "inceptionDate": "29/10/2021",
    "description": "VCBF-MGF là quỹ mở cổ phiếu với mục tiêu đầu tư chính của Quỹ là tăng trưởng tài sản đầu tư trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 8.43
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 5.75
      },
      {
        "symbol": "DGW",
        "name": "Thế Giới Số (Digiworld)",
        "industry": "Bán buôn",
        "weight": 5.55
      },
      {
        "symbol": "CTD",
        "name": "CTD",
        "industry": "Xây dựng",
        "weight": 5.52
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.2
      },
      {
        "symbol": "BWE",
        "name": "BWE",
        "industry": "Tiện ích",
        "weight": 5.19
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 4.19
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 3.94
      },
      {
        "symbol": "TLG",
        "name": "TLG",
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.54
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 3.51
      }
    ]
  },
  {
    "id": "pvbf",
    "fmarketId": 45,
    "code": "PVBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU PVCOM",
    "category": "bond",
    "issuer": "PVCB CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ NGÂN HÀNG TMCP ĐẠI CHÚNG VIỆT NAM",
    "nav": 15864.17,
    "navDate": "30/12/2026",
    "ytdReturn": 4.68,
    "return1Y": 4.9,
    "return3Y": 17.35,
    "returnInception": 58.64,
    "managementFee": 1,
    "inceptionDate": "07/02/2020",
    "description": "Quỹ đầu tư chủ yếu vào trái phiếu Chính phủ, trái phiếu doanh nghiệp hàng đầu nhằm mang lại lợi nhuận kỳ vọng bền vững và độ an toàn cao.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.58
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 14.36
      },
      {
        "symbol": "KBCL12601",
        "name": "KBCL12601",
        "industry": "Bất động sản",
        "weight": 14.27
      }
    ]
  },
  {
    "id": "tblf",
    "fmarketId": 41,
    "code": "TBLF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG BALLAD VIỆT NAM",
    "category": "equity",
    "issuer": "SGIC",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ SGI",
    "nav": 10970.09,
    "navDate": "30/12/2026",
    "ytdReturn": 0.07,
    "return1Y": -0.04,
    "return3Y": 39.28,
    "returnInception": 9.7,
    "managementFee": 1.3,
    "inceptionDate": "30/09/2021",
    "description": "Quỹ Ballad Việt Nam hướng tới mục tiêu lợi nhuận vượt trội nhờ phân bổ tập trung vào những cổ phiếu hàng đầu có lợi thế cạnh tranh mạnh mẽ.",
    "holdings": [
      {
        "symbol": "TLG",
        "name": "TLG",
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.03
      },
      {
        "symbol": "FMC",
        "name": "Thực phẩm Sao Ta",
        "industry": "Chế biến thủy sản",
        "weight": 4.47
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.42
      },
      {
        "symbol": "DPR",
        "name": "DPR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.21
      },
      {
        "symbol": "VIP",
        "name": "VIP",
        "industry": "Vận tải - Kho bãi",
        "weight": 3.09
      },
      {
        "symbol": "BWE",
        "name": "BWE",
        "industry": "Tiện ích",
        "weight": 2.54
      },
      {
        "symbol": "DRI",
        "name": "DRI",
        "industry": "Sản phẩm cao su",
        "weight": 2.25
      },
      {
        "symbol": "TV2",
        "name": "TV2",
        "industry": "Dịch vụ tư vấn, hỗ trợ",
        "weight": 2.09
      },
      {
        "symbol": "PNJ",
        "name": "Vàng bạc Phú Nhuận",
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.96
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 1.62
      }
    ]
  },
  {
    "id": "vndbf",
    "fmarketId": 37,
    "code": "VNDBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU VND",
    "category": "bond",
    "issuer": "IPA PARTNER",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ IPA PARTNER",
    "nav": 16709.32,
    "navDate": "30/12/2026",
    "ytdReturn": 7.66,
    "return1Y": 7.58,
    "return3Y": 23.38,
    "returnInception": 67.09,
    "managementFee": 1.1,
    "inceptionDate": "05/07/2019",
    "description": "Quỹ tìm kiếm lợi nhuận ổn định và dài hạn cho Nhà đầu tư thông qua việc đầu tư vào các tài sản có thu nhập cố định có uy tín và có chất lượng tín dụng cao.",
    "holdings": [
      {
        "symbol": "CVT122009",
        "name": "CVT122009",
        "industry": "Vật liệu xây dựng",
        "weight": 19.27
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 13.25
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.78
      },
      {
        "symbol": "TCX126011",
        "name": "TCX126011",
        "industry": "Chứng khoán",
        "weight": 7.48
      },
      {
        "symbol": "KBCL12601",
        "name": "KBCL12601",
        "industry": "Bất động sản",
        "weight": 5.55
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 4.63
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.85
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 0.06
      }
    ]
  },
  {
    "id": "vndaf",
    "fmarketId": 38,
    "code": "VNDAF",
    "name": "QUỸ ĐẦU TƯ CHỦ ĐỘNG VND",
    "category": "equity",
    "issuer": "IPA PARTNER",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ IPA PARTNER",
    "nav": 16402.1,
    "navDate": "30/12/2026",
    "ytdReturn": -11.6,
    "return1Y": -11.42,
    "return3Y": 17.1,
    "returnInception": 64.02,
    "managementFee": 1.5,
    "inceptionDate": "12/01/2018",
    "description": "Quỹ đầu tư vào các doanh nghiệp niêm yết hàng đầu, có hiệu quả kinh doanh tốt nhất nhằm mang lại sự tăng trưởng tài sản trong dài hạn.",
    "holdings": [
      {
        "symbol": "KDH",
        "name": "Nhà Khang Điền",
        "industry": "Bất động sản",
        "weight": 17.95
      },
      {
        "symbol": "PVS",
        "name": "Dịch vụ Kỹ thuật Dầu khí",
        "industry": "Khai khoáng",
        "weight": 4.68
      },
      {
        "symbol": "DXG",
        "name": "Đất Xanh",
        "industry": "Bất động sản",
        "weight": 4.44
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.35
      },
      {
        "symbol": "EIB",
        "name": "Eximbank",
        "industry": "Ngân hàng",
        "weight": 4.24
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 4.08
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.72
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 1.96
      },
      {
        "symbol": "CTD",
        "name": "CTD",
        "industry": "Xây dựng",
        "weight": 1.69
      },
      {
        "symbol": "HCM",
        "name": "Chứng khoán HSC",
        "industry": "Chứng khoán",
        "weight": 1.38
      }
    ]
  },
  {
    "id": "magef",
    "fmarketId": 35,
    "code": "MAGEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG MIRAE ASSET VIỆT NAM",
    "category": "equity",
    "issuer": "MIRAE ASSET",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MIREA ASSET VIỆT NAM",
    "nav": 18336.48,
    "navDate": "30/12/2026",
    "ytdReturn": -17.28,
    "return1Y": -16.72,
    "return3Y": 32.14,
    "returnInception": 83.36,
    "managementFee": 1.75,
    "inceptionDate": "23/07/2019",
    "description": "Quỹ đầu tư vào các cổ phiếu niêm yết có tiềm năng tăng trưởng tốt, cổ phiếu của các công ty đứng đầu ngành nhằm gia tăng giá trị tài sản ròng trong dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 12.43
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 10.56
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.67
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.27
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.83
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.59
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.52
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.42
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.87
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.71
      }
    ]
  },
  {
    "id": "vcbf-bcf",
    "fmarketId": 32,
    "code": "VCBF-BCF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU HÀNG ĐẦU VCBF",
    "category": "equity",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 35062.34,
    "navDate": "30/12/2026",
    "ytdReturn": -20.23,
    "return1Y": -19.73,
    "return3Y": 25.72,
    "returnInception": 250.62,
    "managementFee": 1.9,
    "inceptionDate": "22/08/2014",
    "description": "Quỹ đầu tư chủ yếu vào cổ phiếu, sử dụng phân tích các chỉ số cơ bản để lựa chọn công ty đầu tư nhằm gia tăng tài sản của quỹ trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 9.49
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 6.32
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.19
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.9
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 5.7
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.29
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 4.18
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 4.06
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.65
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 3.13
      }
    ]
  },
  {
    "id": "vcbf-fif",
    "fmarketId": 33,
    "code": "VCBF-FIF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU VCBF",
    "category": "bond",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 16524.82,
    "navDate": "30/12/2026",
    "ytdReturn": 7.68,
    "return1Y": 7.77,
    "return3Y": 22.73,
    "returnInception": 65.25,
    "managementFee": 0.8,
    "inceptionDate": "09/08/2019",
    "description": "Quỹ đầu tư 100% tài sản vào các trái phiếu có chất lượng tín dụng tốt nhằm bảo toàn vốn ban đầu và mang lại thu nhập ổn định thường xuyên.",
    "holdings": [
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 13
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 10.29
      },
      {
        "symbol": "CTD126006",
        "name": "CTD126006",
        "industry": "Xây dựng",
        "weight": 9.94
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 6.86
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 5.46
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.47
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 2.05
      },
      {
        "symbol": "HDC12501",
        "name": "HDC12501",
        "industry": "Bất động sản",
        "weight": 1.69
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 0.75
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 0.42
      }
    ]
  },
  {
    "id": "vcbf-tbf",
    "fmarketId": 31,
    "code": "VCBF-TBF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG CHIẾN LƯỢC VCBF",
    "category": "balanced",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 34630.26,
    "navDate": "30/12/2026",
    "ytdReturn": -10.09,
    "return1Y": -9.74,
    "return3Y": 26.04,
    "returnInception": 246.3,
    "managementFee": 1.5,
    "inceptionDate": "24/12/2013",
    "description": "Quỹ phân bổ tài sản vào Cổ phiếu và Tài sản có thu nhập cố định tùy thuộc vào điều kiện thị trường . Mục tiêu là mang lại lợi nhuận dài hạn.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.52
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.01
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.61
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.4
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.13
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 2.52
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.5
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.89
      },
      {
        "symbol": "CTD126006",
        "name": "CTD126006",
        "industry": "Xây dựng",
        "weight": 3.86
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.78
      }
    ]
  },
  {
    "id": "veof",
    "fmarketId": 20,
    "code": "VEOF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU DOANH NGHIỆP HÀNG ĐẦU VINACAPITAL",
    "category": "equity",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 28393.66,
    "navDate": "30/12/2026",
    "ytdReturn": -19.6,
    "return1Y": -19.03,
    "return3Y": 13.53,
    "returnInception": 183.94,
    "managementFee": 1.75,
    "inceptionDate": "01/07/2014",
    "description": "Quỹ VEOF đầu tư vào cổ phiếu của những công ty đầu ngành trong những lĩnh vực đại diện nền kinh tế Việt Nam, có quy mô lớn hoặc lợi thế cạnh tranh khác biệt. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu mang lại lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ tập trung lựa chọn cổ phiếu của các doanh nghiệp có tiềm năng tăng trưởng cao đang được định giá thấp so với giá trị nội tại, ưu tiên cổ phiếu vốn hóa lớn và vừa của các công ty đầu ngành, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 7.71
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 6.73
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 5.6
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.54
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 5.07
      },
      {
        "symbol": "FRT",
        "name": "Bán lẻ FPT (Long Châu)",
        "industry": "Bán lẻ",
        "weight": 4.85
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.77
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.3
      },
      {
        "symbol": "PHR",
        "name": "PHR",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.97
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 3.65
      }
    ]
  },
  {
    "id": "vff",
    "fmarketId": 21,
    "code": "VFF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU NÂNG CAO VINACAPITAL",
    "category": "bond",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 27579.85,
    "navDate": "30/12/2026",
    "ytdReturn": 8.06,
    "return1Y": 8.35,
    "return3Y": 23.76,
    "returnInception": 175.8,
    "managementFee": 0.95,
    "inceptionDate": "01/04/2013",
    "description": "Quỹ VFF đầu tư vào các công cụ có thu nhập cố định như trái phiếu doanh nghiệp, chứng chỉ tiền gửi, tiền gửi. Thông qua xây dựng danh mục đa dạng chất lượng cao trên nền tảng kỷ luật quản trị rủi ro nghiêm ngặt, Quỹ hướng tới lợi nhuận bền vững. Quỹ tập trung phân bổ vào các tổ chức phát hành có nền tảng tài chính vững mạnh và dòng tiền ổn định, mọi tài sản đều phải vượt qua quy trình thẩm định nghiêm ngặt và đạt điểm tín nhiệm cao theo hệ thống xếp hạng nội bộ của VinaCapital nhằm đảm bảo chất lượng tín dụng tối ưu và bảo toàn vốn. Quỹ kết hợp phân tích định lượng và định tính cùng nguyên tắc đa dạng hóa nhiều ngành nghề để tối ưu hóa tỷ suất sinh lời trên mỗi đơn vị rủi ro, duy trì lợi nhuận ổn định dài hạn và thanh khoản hợp lý, chủ động ứng phó trước biến động thị trường.",
    "holdings": [
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 12.39
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 12.09
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 9.89
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 9.44
      },
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 8.85
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 8.22
      },
      {
        "symbol": "SBT426026",
        "name": "SBT426026",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.2
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 3.7
      },
      {
        "symbol": "HDC12501",
        "name": "HDC12501",
        "industry": "Bất động sản",
        "weight": 3.04
      },
      {
        "symbol": "HDC425001",
        "name": "HDC425001",
        "industry": "Bất động sản",
        "weight": 3.02
      }
    ]
  },
  {
    "id": "vibf",
    "fmarketId": 22,
    "code": "VIBF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG GẮN KẾT VINACAPITAL",
    "category": "balanced",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 17785.31,
    "navDate": "30/12/2026",
    "ytdReturn": -10.23,
    "return1Y": -9.86,
    "return3Y": 17.47,
    "returnInception": 77.85,
    "managementFee": 1.75,
    "inceptionDate": "02/07/2019",
    "description": "Quỹ VIBF đầu tư vào cổ phiếu và các tài sản có thu nhập cố định. Thông qua chiến lược phân bổ linh hoạt kết hợp sự ổn định từ công cụ thu nhập cố định với tiềm năng tăng trưởng từ danh mục cổ phiếu trên nền tảng kỷ luật quản trị rủi ro nghiêm ngặt, Quỹ hướng tới mục tiêu tối ưu hóa lợi nhuận. Quỹ phân bổ linh hoạt giữa cổ phiếu và trái phiếu tùy theo điều kiện thị trường nhằm tối đa hóa lợi nhuận trên một đơn vị rủi ro. Danh mục cổ phiếu áp dụng chiến lược chủ động tăng trưởng với mức định giá hợp lý, ưu tiên doanh nghiệp có lợi thế cạnh tranh rõ rệt, khả năng gia tăng thị phần và đội ngũ lãnh đạo có năng lực quản trị tốt, minh bạch. Danh mục thu nhập cố định tập trung vào trái phiếu doanh nghiệp, chứng chỉ tiền gửi và các công cụ khác được thẩm định nghiêm ngặt qua Hệ thống xếp hạng tín nhiệm nội bộ của VinaCapital nhằm đảm bảo chất lượng tín dụng cao, giảm biến động và gia tăng hiệu quả danh mục.",
    "holdings": [
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.73
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.88
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.58
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.91
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.76
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 14.58
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 4.21
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 4.2
      },
      {
        "symbol": "HDC12502",
        "name": "HDC12502",
        "industry": "Bất động sản",
        "weight": 3.86
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.97
      }
    ]
  },
  {
    "id": "vesaf",
    "fmarketId": 23,
    "code": "VESAF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG CHIẾN LƯỢC VINACAPITAL",
    "category": "equity",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 27477.42,
    "navDate": "30/12/2026",
    "ytdReturn": -18.15,
    "return1Y": -17.69,
    "return3Y": 6.67,
    "returnInception": 174.77,
    "managementFee": 1.75,
    "inceptionDate": "18/04/2017",
    "description": "Quỹ VESAF đầu tư vào cổ phiếu của những doanh nghiệp có nền tảng vững chắc và những công ty chưa được thị trường đánh giá hợp lý. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu mang lại lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ tập trung lựa chọn hai nhóm chính: (1) cổ phiếu của các doanh nghiệp có nền tảng vững chắc, khả năng tăng trưởng kép cao trong nhiều năm và đang giao dịch ở mức định giá hợp lý; (2) cổ phiếu chưa được thị trường chú ý nhưng có nhiều chất xúc tác gia tăng giá trị doanh nghiệp, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 6.9
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 6.86
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 6.85
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.41
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 5.36
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 4.68
      },
      {
        "symbol": "VRE",
        "name": "Vincom Retail",
        "industry": "Bất động sản",
        "weight": 4.42
      },
      {
        "symbol": "CTR",
        "name": "Công trình Viettel",
        "industry": "Công nghệ và thông tin",
        "weight": 4.33
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 4.32
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 4.3
      }
    ]
  },
  {
    "id": "dcbf",
    "fmarketId": 27,
    "code": "DCBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU DC",
    "category": "bond",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 31292,
    "navDate": "30/12/2026",
    "ytdReturn": 7.94,
    "return1Y": 8.13,
    "return3Y": 23.41,
    "returnInception": 212.92,
    "managementFee": 1.2,
    "inceptionDate": "10/06/2013",
    "description": "Quỹ DCBF đầu tư vào trái phiếu chính phủ, trái phiếu doanh nghiệp và các công cụ tiền tệ khác để tạo ra thu nhập ổn định.",
    "holdings": [
      {
        "symbol": "VPI124001",
        "name": "VPI124001",
        "industry": "Bất động sản",
        "weight": 14.91
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 11.14
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 11.11
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 10.65
      },
      {
        "symbol": "CIIL12601",
        "name": "CIIL12601",
        "industry": "Xây dựng",
        "weight": 7.79
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.16
      },
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 5.5
      },
      {
        "symbol": "KBCL12601 bond",
        "name": "KBCL12601 bond",
        "industry": "Bất động sản",
        "weight": 4.45
      }
    ]
  },
  {
    "id": "dcde",
    "fmarketId": 25,
    "code": "DCDE",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TẬP TRUNG CỔ TỨC DC",
    "category": "equity",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 22104.88,
    "navDate": "30/12/2026",
    "ytdReturn": -22.57,
    "return1Y": -22.23,
    "return3Y": 5.69,
    "returnInception": 167.05,
    "managementFee": 1.93,
    "inceptionDate": "28/02/2008",
    "description": "Quỹ DCDE ưu tiên lựa chọn các doanh nghiệp có mức chi trả cổ tức tăng trưởng đều đặn vào danh mục.",
    "holdings": [
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.39
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 4.06
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.99
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.75
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.63
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.57
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.45
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.44
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.31
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 2.94
      }
    ]
  },
  {
    "id": "dcds",
    "fmarketId": 28,
    "code": "DCDS",
    "name": "QUỸ ĐẦU TƯ CHỨNG KHOÁN NĂNG ĐỘNG DC",
    "category": "equity",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 82780.42,
    "navDate": "30/12/2026",
    "ytdReturn": -22.73,
    "return1Y": -22.21,
    "return3Y": 26.18,
    "returnInception": 727.8,
    "managementFee": 1.95,
    "inceptionDate": "20/05/2004",
    "description": "DCDS là quỹ cổ phiếu có danh mục gồm cổ phiếu tăng trưởng và các tài sản tài chính đa dạng nhằm hướng đến lợi nhuận vượt trội và linh hoạt thích ứng thị trường.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 12.36
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 6.64
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.76
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.89
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.55
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.99
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.72
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.55
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.54
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.37
      }
    ]
  },
  {
    "id": "bvpf",
    "fmarketId": 14,
    "code": "BVPF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TRIỂN VỌNG BẢO VIỆT",
    "category": "equity",
    "issuer": "BAOVIETFUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ BẢO VIỆT",
    "nav": 18524,
    "navDate": "30/12/2026",
    "ytdReturn": -18.49,
    "return1Y": -18.13,
    "return3Y": 9.14,
    "returnInception": 85.24,
    "managementFee": 1.5,
    "inceptionDate": "29/12/2016",
    "description": "Quỹ hướng tới mục tiêu tạo ra lợi nhuận có tính chất bền vững và dài hạn cho nhà đầu tư thông qua việc khai thác hiệu quả cơ hội đầu tư vào các doanh nghiệp có nền tảng hoạt động tốt và triển vọng phát triển tại Việt Nam.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 8.72
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 8.1
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 7.74
      },
      {
        "symbol": "QTP",
        "name": "QTP",
        "industry": "Tiện ích",
        "weight": 6.24
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 5.85
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.91
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.82
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 4.79
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.61
      }
    ]
  },
  {
    "id": "bvbf",
    "fmarketId": 13,
    "code": "BVBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU BẢO VIỆT ",
    "category": "bond",
    "issuer": "BAOVIETFUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ BẢO VIỆT",
    "nav": 23295,
    "navDate": "30/12/2026",
    "ytdReturn": 6.99,
    "return1Y": 6.77,
    "return3Y": 21.09,
    "returnInception": 142.95,
    "managementFee": 0.75,
    "inceptionDate": "20/05/2016",
    "description": "Là sản phẩm đầu tư trong lĩnh vực Trái phiếu, phục vụ nhà đầu tư đại chúng, hướng tới mục tiêu tối ưu hóa lợi nhuận cho nhà đầu tư trên cơ sở tận dụng hiệu quả các cơ hội đầu tư lãi suất cố định.",
    "holdings": [
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 11.57
      },
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 9.16
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 9.12
      }
    ]
  },
  {
    "id": "bvfed",
    "fmarketId": 12,
    "code": "BVFED",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU NĂNG ĐỘNG BẢO VIỆT",
    "category": "equity",
    "issuer": "BAOVIETFUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ BẢO VIỆT",
    "nav": 26050,
    "navDate": "30/12/2026",
    "ytdReturn": -16.07,
    "return1Y": -15.51,
    "return3Y": 35.44,
    "returnInception": 160.5,
    "managementFee": 1.5,
    "inceptionDate": "08/01/2014",
    "description": "Là sản phẩm đầu tư vào rổ cổ phiếu VN30 gồm những cổ phiếu lớn, đầu ngành và có chất lượng tốt nhất. Mục tiêu của quỹ là tối đa hóa lợi nhuận dài hạn cho nhà đầu tư\ntrên cơ sở kết hợp giữa tăng trưởng vốn đầu tư và các dòng thu nhập từ tài sản đầu tư.",
    "holdings": [
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 9.68
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 6.35
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 6.19
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.98
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 5.8
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 5.22
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.68
      },
      {
        "symbol": "SHB",
        "name": "SHB",
        "industry": "Ngân hàng",
        "weight": 4.55
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.09
      },
      {
        "symbol": "LPB",
        "name": "LPBank",
        "industry": "Ngân hàng",
        "weight": 3.09
      }
    ]
  },
  {
    "id": "dfvn-caf",
    "fmarketId": 29,
    "code": "DFVN-CAF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG DFVN",
    "category": "equity",
    "issuer": "DFVN",
    "issuerFullName": "CÔNG TY TNHH MTV QUẢN LÝ QUỸ DAIICHI LIFE VIỆT NAM",
    "nav": 14165.03,
    "navDate": "30/12/2026",
    "ytdReturn": -19.75,
    "return1Y": -19.75,
    "return3Y": 3.04,
    "returnInception": 41.65,
    "managementFee": 1.5,
    "inceptionDate": "03/01/2019",
    "description": "Quỹ đầu tư vào danh mục cổ phiếu niêm yết trên TTCK VN một cách chủ động và linh hoạt, nhằm tăng trưởng tài sản cao hơn mức tăng của Thị trường trong dài hạn.",
    "holdings": [
      {
        "symbol": "SAB",
        "name": "Sabeco",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.84
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 4.54
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.23
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.01
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.94
      },
      {
        "symbol": "NT2",
        "name": "NT2",
        "industry": "Tiện ích",
        "weight": 3.7
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.41
      },
      {
        "symbol": "BMP",
        "name": "Nhựa Bình Minh",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.41
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 3.31
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.29
      }
    ]
  },
  {
    "id": "dfvn-fix",
    "fmarketId": 30,
    "code": "DFVN-FIX",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU DFVN",
    "category": "bond",
    "issuer": "DFVN",
    "issuerFullName": "CÔNG TY TNHH MTV QUẢN LÝ QUỸ DAIICHI LIFE VIỆT NAM",
    "nav": 12550.11,
    "navDate": "30/12/2026",
    "ytdReturn": 5.23,
    "return1Y": 5.33,
    "return3Y": 13.91,
    "returnInception": 25.5,
    "managementFee": 0.9,
    "inceptionDate": "04/02/2021",
    "description": "Quỹ đầu tư vào các tài sản có thu nhập cố định có chất lượng tín dụng tốt hướng tới mục tiêu tăng trưởng bền vững trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "HDB125011",
        "name": "HDB125011",
        "industry": "Ngân hàng",
        "weight": 12.61
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 10.09
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 6.32
      },
      {
        "symbol": "CTG123019",
        "name": "CTG123019",
        "industry": "Ngân hàng",
        "weight": 0.22
      }
    ]
  },
  {
    "id": "ssibf",
    "fmarketId": 8,
    "code": "SSIBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU SSI",
    "category": "bond",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 17364.33,
    "navDate": "30/12/2026",
    "ytdReturn": 5.31,
    "return1Y": 5.23,
    "return3Y": 17.84,
    "returnInception": 73.64,
    "managementFee": 1,
    "inceptionDate": "30/08/2017",
    "description": "Mục tiêu đầu tư của Quỹ là tối ưu hóa lợi nhuận cho Nhà Đầu Tư trên cơ sở tận dụng hiệu quả các cơ hội đầu tư vào các công cụ có thu nhập cố định.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 17.47
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 17.14
      }
    ]
  },
  {
    "id": "ssisca",
    "fmarketId": 11,
    "code": "SSISCA",
    "name": "QUỸ ĐẦU TƯ LỢI THẾ CẠNH TRANH BỀN VỮNG SSI",
    "category": "equity",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 37165.11,
    "navDate": "30/12/2026",
    "ytdReturn": -18.44,
    "return1Y": -17.89,
    "return3Y": 21.56,
    "returnInception": 271.65,
    "managementFee": 1.75,
    "inceptionDate": "26/09/2014",
    "description": "Quỹ tăng trưởng NAV thông qua việc chủ động và linh hoạt đầu tư vào cổ phiếu của các công ty có lợi thế cạnh trạnh bền vững và các tài sản có thu nhập cố định.",
    "holdings": [
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 6.92
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 6.64
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 6.49
      },
      {
        "symbol": "TCX",
        "name": "TCX",
        "industry": "Chứng khoán",
        "weight": 4.11
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.06
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.91
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.49
      },
      {
        "symbol": "CTD",
        "name": "CTD",
        "industry": "Xây dựng",
        "weight": 2.96
      },
      {
        "symbol": "PHP",
        "name": "PHP",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.86
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 2.85
      }
    ]
  }
]

export const TOP_STOCK_HOLDINGS: StockHoldingStats[] = [
  {
    "rank": 1,
    "symbol": "MBB",
    "name": "Ngân hàng Quân Đội",
    "industry": "Ngân hàng",
    "fundCount": 34,
    "avgWeight": 4.84
  },
  {
    "rank": 2,
    "symbol": "MWG",
    "name": "Thế Giới Di Động",
    "industry": "Bán lẻ",
    "fundCount": 32,
    "avgWeight": 4.66
  },
  {
    "rank": 3,
    "symbol": "HPG",
    "name": "Tập đoàn Hòa Phát",
    "industry": "Vật liệu xây dựng",
    "fundCount": 30,
    "avgWeight": 4.56
  },
  {
    "rank": 4,
    "symbol": "TCB",
    "name": "Techcombank",
    "industry": "Ngân hàng",
    "fundCount": 30,
    "avgWeight": 4.32
  },
  {
    "rank": 5,
    "symbol": "CTG",
    "name": "VietinBank",
    "industry": "Ngân hàng",
    "fundCount": 28,
    "avgWeight": 4.58
  },
  {
    "rank": 6,
    "symbol": "VCB",
    "name": "Vietcombank",
    "industry": "Ngân hàng",
    "fundCount": 24,
    "avgWeight": 4.71
  },
  {
    "rank": 7,
    "symbol": "HDB",
    "name": "HDBank",
    "industry": "Ngân hàng",
    "fundCount": 19,
    "avgWeight": 4.03
  },
  {
    "rank": 8,
    "symbol": "VIC",
    "name": "Tập đoàn Vingroup",
    "industry": "Bất động sản",
    "fundCount": 13,
    "avgWeight": 10.88
  },
  {
    "rank": 9,
    "symbol": "ACB",
    "name": "Ngân hàng Á Châu",
    "industry": "Ngân hàng",
    "fundCount": 13,
    "avgWeight": 5.72
  },
  {
    "rank": 10,
    "symbol": "VPB",
    "name": "VPBank",
    "industry": "Ngân hàng",
    "fundCount": 13,
    "avgWeight": 3.89
  }
]

export const TOP_INDUSTRY_HOLDINGS: IndustryHoldingStats[] = [
  {
    "rank": 1,
    "industry": "Ngân hàng",
    "fundCount": 44,
    "avgWeight": 25
  },
  {
    "rank": 2,
    "industry": "Thực phẩm - Đồ uống",
    "fundCount": 41,
    "avgWeight": 6.74
  },
  {
    "rank": 3,
    "industry": "Vật liệu xây dựng",
    "fundCount": 41,
    "avgWeight": 4.53
  },
  {
    "rank": 4,
    "industry": "Bất động sản",
    "fundCount": 40,
    "avgWeight": 11.78
  },
  {
    "rank": 5,
    "industry": "Chứng khoán",
    "fundCount": 38,
    "avgWeight": 5.02
  },
  {
    "rank": 6,
    "industry": "Vận tải - Kho bãi",
    "fundCount": 38,
    "avgWeight": 3.23
  },
  {
    "rank": 7,
    "industry": "Bán lẻ",
    "fundCount": 37,
    "avgWeight": 5.25
  },
  {
    "rank": 8,
    "industry": "Tiện ích",
    "fundCount": 34,
    "avgWeight": 3.91
  },
  {
    "rank": 9,
    "industry": "Sản xuất Nhựa - Hóa chất",
    "fundCount": 30,
    "avgWeight": 3.88
  },
  {
    "rank": 10,
    "industry": "Khai khoáng",
    "fundCount": 27,
    "avgWeight": 2.07
  }
]
