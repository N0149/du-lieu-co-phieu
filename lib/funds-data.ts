// Dữ liệu quỹ mở Việt Nam (Open-ended Mutual Funds Vietnam)
// Tự động đồng bộ từ hệ thống dữ liệu thị trường Fmarket

import type {
  Fund,
  StockHoldingStats,
  IndustryHoldingStats,
} from './funds-types'

export type {
  FundCategory,
  FundHolding,
  FundIndustryWeight,
  Fund,
  StockHoldingStats,
  IndustryHoldingStats,
  FundSnapshotData,
} from './funds-types'
export { FUND_CATEGORIES } from './funds-types'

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
    "navDate": "16/11/2026",
    "ytdReturn": 0,
    "return1M": null,
    "return3M": null,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 0,
    "stockPercent": null,
    "bondPercent": null,
    "cashPercent": null,
    "otherPercent": null,
    "riskLevel": "Thấp",
    "buyMinVnd": 1000000,
    "managementFee": 1,
    "inceptionDate": "",
    "description": "Quỹ hướng đến lợi nhuận ổn định, bảo toàn vốn và thanh khoản cao thông qua đầu tư vào tiền gửi và công cụ thị trường tiền tệ.",
    "holdings": [],
    "industries": []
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
    "navDate": "29/12/2026",
    "ytdReturn": 0,
    "return1M": 0,
    "return3M": null,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 0,
    "stockPercent": null,
    "bondPercent": null,
    "cashPercent": null,
    "otherPercent": null,
    "riskLevel": "Thấp",
    "buyMinVnd": 1000000,
    "managementFee": 1,
    "inceptionDate": "",
    "description": "Quỹ hướng đến tăng trưởng tài sản và thu nhập ổn định trong trung hạn thông qua danh mục đầu tư trái phiếu và các công cụ có thu nhập cố định.",
    "holdings": [],
    "industries": []
  },
  {
    "id": "vcbf-cfo",
    "fmarketId": 122,
    "code": "VCBF-CFO",
    "name": "QUỸ ĐẦU TƯ TỐI ƯU DÒNG TIỀN VCBF",
    "category": "bond",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 10126.8,
    "navDate": "31/12/2026",
    "holdingsReportDate": "01/11/2026",
    "ytdReturn": 0,
    "return1M": 0.54,
    "return3M": null,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 1.27,
    "aumBillionVnd": 103.1,
    "stockPercent": 0,
    "bondPercent": 0,
    "cashPercent": 100,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.2,
    "inceptionDate": "15/09/2026",
    "description": "Quỹ Đầu tư chủ yếu vào các công cụ thị trường tiền tệ ngắn hạn, bao gồm tiền gửi ngân hàng, chứng chỉ tiền gửi của các tổ chức tín dụng, và có thể không quá 10% vào trái phiếu doanh nghiệp niêm yết và trái phiếu chào bán ra công chúng. Mang lại thu nhập tăng thêm, trong khi ưu tiên bảo toàn vốn và duy trì tính thanh khoản bằng cách đầu tư chủ yếu vào các công cụ thị trường tiền tệ ngắn hạn có tính an toàn cao.",
    "holdings": [],
    "industries": []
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
    "navDate": "28/10/2026",
    "ytdReturn": 0,
    "return1M": null,
    "return3M": null,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 0,
    "stockPercent": null,
    "bondPercent": null,
    "cashPercent": null,
    "otherPercent": null,
    "riskLevel": "Trung bình",
    "buyMinVnd": 1000000,
    "managementFee": 1.75,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào nhóm Cổ phiếu VN30 nhằm tối đa hóa lợi nhuận dài hạn cho Nhà đầu tư trên cơ sở kết hợp giữa tăng trưởng vốn và các dòng thu nhập từ tài sản đầu tư. Quỹ đầu tư hướng tới tăng trưởng giá trị tài sản ròng dài hạn thông qua danh mục đầu tư vào các công ty có nền tảng tài chính vững mạnh, chính sách chia cổ tức rõ ràng và lịch sử chi trả cổ tức ổn định.",
    "holdings": [],
    "industries": []
  },
  {
    "id": "dcba",
    "fmarketId": 118,
    "code": "DCBA",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG DC",
    "category": "balanced",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 9405.02,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": -1.79,
    "return3M": -4.66,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -5.95,
    "aumBillionVnd": 65.6,
    "stockPercent": 49.26,
    "bondPercent": 0,
    "cashPercent": 50.74,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "29/07/2026",
    "description": "Quỹ cân bằng, kết hợp giữa tăng trưởng và giảm rủi ro, lý tưởng cho bước chuyển từ tiết kiệm sang đầu tư.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 12.13,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.29,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 2.57,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.5,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 2.37,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.31,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 2.21,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.94,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 1.78,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 1.51,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Bất động sản",
        "weight": 16.83
      },
      {
        "industry": "Ngân hàng",
        "weight": 15.57
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.99
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.11
      },
      {
        "industry": "Tiện ích",
        "weight": 2.27
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 1.78
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.23
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 1.2
      },
      {
        "industry": "Chứng khoán",
        "weight": 1.18
      },
      {
        "industry": "Xây dựng",
        "weight": 1.09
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
    "nav": 10100.14,
    "navDate": "31/12/2026",
    "holdingsReportDate": "01/11/2026",
    "ytdReturn": 0,
    "return1M": 0.5,
    "return3M": null,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 1,
    "aumBillionVnd": 81.8,
    "stockPercent": 0,
    "bondPercent": 0,
    "cashPercent": 100,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.6,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào tài sản như sau: Tài sản chiếm tỷ trọng cao trong danh mục đầu tư  (ví dụ: Trái phiếu doanh nghiệp,  Trái phiếu chính phủ, Chứng chỉ tiền gửi, Công cụ thị trường tiền tệ,…) và tài sản chiếm tỷ trọng vừa/thấp trong danh mục đầu tư (ví dụ: Trái phiếu doanh nghiệp,  Trái phiếu chính phủ, Chứng chỉ tiền gửi, Công cụ thị trường tiền tệ,…).",
    "holdings": [],
    "industries": []
  },
  {
    "id": "ssi-pdf",
    "fmarketId": 116,
    "code": "SSI-PDF",
    "name": "QUỸ ĐẦU TƯ CỔ TỨC TĂNG TRƯỞNG KÉP SSI",
    "category": "equity",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 10137.89,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.18,
    "return3M": 1.29,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 1.38,
    "aumBillionVnd": 52.2,
    "stockPercent": 8.47,
    "bondPercent": 36.23,
    "cashPercent": 55.3,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 10000,
    "managementFee": 1.9,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào các cổ phiếu có lịch sử và tiềm năng chi trả cổ tức cao, ổn định; hướng tới tăng trưởng vốn dài hạn cho Nhà đầu tư.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.16,
        "assetType": "bond"
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 18.07,
        "assetType": "bond"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 8.11,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.1,
        "assetType": "stock"
      },
      {
        "symbol": "SAB",
        "name": "Sabeco",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.09,
        "assetType": "stock"
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 0.07,
        "assetType": "stock"
      },
      {
        "symbol": "DPR",
        "name": "Công ty Cổ phần Cao su Đồng Phú",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.06,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 0.04,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.35
      },
      {
        "industry": "Bất động sản",
        "weight": 18.07
      },
      {
        "industry": "Ngân hàng",
        "weight": 8.15
      },
      {
        "industry": "Tiện ích",
        "weight": 0.07
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.06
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
    "nav": 8666.85,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -1.79,
    "return3M": -6.34,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -13.33,
    "aumBillionVnd": 133.4,
    "stockPercent": 49.27,
    "bondPercent": 0,
    "cashPercent": 50.73,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.35,
    "inceptionDate": "11/05/2026",
    "description": "AEIF là quỹ mở đầu tư cổ phiếu đầu tư vào các cổ phiếu đầu ngành, cơ bản tốt có lợi thế cạnh tranh kết hợp cùng việc tối ưu hóa định lượng để kiểm soát rủi ro, hướng tới mục tiêu tăng trưởng bền vững cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "EVF",
        "name": "Công ty Tài chính Tổng hợp Cổ phần Điện Lực",
        "industry": "Tài chính khác",
        "weight": 16.7,
        "assetType": "stock"
      },
      {
        "symbol": "EIB",
        "name": "Eximbank",
        "industry": "Ngân hàng",
        "weight": 15.71,
        "assetType": "stock"
      },
      {
        "symbol": "PIV",
        "name": "Công ty Cổ phần PIV",
        "industry": "Bất động sản",
        "weight": 3.49,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 1.08,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 1.07,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.05,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.82,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 0.79,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 0.76,
        "assetType": "stock"
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 0.71,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 20.46
      },
      {
        "industry": "Tài chính khác",
        "weight": 16.7
      },
      {
        "industry": "Bất động sản",
        "weight": 4.33
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.87
      },
      {
        "industry": "Chứng khoán",
        "weight": 1.26
      },
      {
        "industry": "Tiện ích",
        "weight": 1.13
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.02
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 0.76
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 0.67
      },
      {
        "industry": "Bán lẻ",
        "weight": 0.63
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.44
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
    "nav": 10409.92,
    "navDate": "31/12/2026",
    "holdingsReportDate": "12/11/2026",
    "ytdReturn": 0,
    "return1M": 0.9,
    "return3M": 2.26,
    "return6M": null,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 4.1,
    "stockPercent": 0,
    "bondPercent": 44.84,
    "cashPercent": 55.16,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1.2,
    "inceptionDate": "",
    "description": "KSIF hướng tới lợi nhuận vượt lãi suất tiền gửi 6 tháng, đảm bảo tính thanh khoản cao, đầu tư đa dạng và linh hoạt vào trái phiếu doanh nghiệp chất lượng cao và các công cụ tiền tệ.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 14.5,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 12.82,
        "assetType": "bond"
      },
      {
        "symbol": "SHS12601-OTC",
        "name": "SHS12601-OTC",
        "industry": "Khác",
        "weight": 9.86,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 7.18,
        "assetType": "bond"
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 0.48,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vbif",
    "fmarketId": 113,
    "code": "VBIF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG VIETINBANK",
    "category": "balanced",
    "issuer": "VIETINBANK CAPITAL",
    "issuerFullName": "CÔNG TY TNHH MTV QUẢN LÝ QUỸ NGÂN HÀNG THƯƠNG MẠI CỔ PHẦN CÔNG THƯƠNG VIỆT NAM",
    "nav": 10267.67,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.62,
    "return3M": 1.61,
    "return6M": 2.81,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 2.68,
    "aumBillionVnd": 52.1,
    "stockPercent": 0.02,
    "bondPercent": 42.6,
    "cashPercent": 57.38,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 500000,
    "managementFee": 1.5,
    "inceptionDate": "",
    "description": "Quỹ hướng tới mục tiêu là mang lại hiệu suất sinh lời ổn định đi kèm mức rủi ro được kiểm soát, tạo cơ hội tăng trưởng bền vững cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 17.21,
        "assetType": "bond"
      },
      {
        "symbol": "SHS12601",
        "name": "SHS12601",
        "industry": "Chứng khoán",
        "weight": 17.2,
        "assetType": "bond"
      },
      {
        "symbol": "SHB125017",
        "name": "SHB125017",
        "industry": "Ngân hàng",
        "weight": 4.15,
        "assetType": "bond"
      },
      {
        "symbol": "LPB125006",
        "name": "LPB125006",
        "industry": "Ngân hàng",
        "weight": 4.03,
        "assetType": "bond"
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 0.01,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Nông - Lâm - Ngư",
        "weight": 17.21
      },
      {
        "industry": "Chứng khoán",
        "weight": 17.2
      },
      {
        "industry": "Ngân hàng",
        "weight": 8.19
      }
    ]
  },
  {
    "id": "lplf",
    "fmarketId": 97,
    "code": "LPLF",
    "name": "QUỸ ĐẦU TƯ DOANH NGHIỆP DẪN ĐẦU LP",
    "category": "equity",
    "issuer": "LPA",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ LPB",
    "nav": 8611.24,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -2.92,
    "return3M": -8.67,
    "return6M": -11.8,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -13.89,
    "aumBillionVnd": 45.5,
    "stockPercent": 47.54,
    "bondPercent": 0,
    "cashPercent": 52.46,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 10000,
    "managementFee": 1.75,
    "inceptionDate": "",
    "description": "Mục tiêu đầu tư của Quỹ là tối đa hóa tăng trưởng giá trị tài sản cho nhà đầu tư thông qua việc đầu tư vào cổ phiếu của các doanh nghiệp có vị thế đầu ngành, có nền tảng tài chính vững chắc, năng lực cạnh tranh bền vững và tiềm năng tăng trưởng cao, được hưởng lợi từ chính sách ưu tiên phát triển của Nhà nước.",
    "holdings": [
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 9.08,
        "assetType": "stock"
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 6.82,
        "assetType": "stock"
      },
      {
        "symbol": "LPB",
        "name": "LPBank",
        "industry": "Ngân hàng",
        "weight": 6.67,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.86,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.81,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.74,
        "assetType": "stock"
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 3.13,
        "assetType": "stock"
      },
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 2.47,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 1.99,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 1.5,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 36.84
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.74
      },
      {
        "industry": "Bất động sản",
        "weight": 2.47
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.99
      },
      {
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
    "nav": 7826.91,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -7.57,
    "return3M": -15.11,
    "return6M": -21.15,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -21.73,
    "aumBillionVnd": 37.8,
    "stockPercent": 98.95,
    "bondPercent": 0,
    "cashPercent": 1.05,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 10000,
    "managementFee": 1.7,
    "inceptionDate": "",
    "description": "Quỹ Cổ phiếu An Bình Thịnh Vượng (ABEF) là quỹ đầu tư cổ phiếu theo phương pháp quản lý chủ động, tập trung vào các xu hướng tăng trưởng dài hạn của nền kinh tế. Quỹ xây dựng danh mục đa dạng từ các cổ phiếu chất lượng cao, được lựa chọn thông qua kết hợp phân tích vĩ mô, định lượng và cơ bản, nhằm tối ưu hóa lợi nhuận và mang lại tăng trưởng vượt trội trong dài hạn.",
    "holdings": [
      {
        "symbol": "ABB",
        "name": "Ngân hàng Thương mại Cổ phần An Bình",
        "industry": "Ngân hàng",
        "weight": 6.89,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 5.62,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 5.59,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.9,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.89,
        "assetType": "stock"
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 4.65,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.57,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.56,
        "assetType": "stock"
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 4.51,
        "assetType": "stock"
      },
      {
        "symbol": "VPL",
        "name": "Công ty Cổ phần Vinpearl",
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 4.22,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 32.12
      },
      {
        "industry": "Bất động sản",
        "weight": 17.13
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 10.61
      },
      {
        "industry": "Chứng khoán",
        "weight": 7.29
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 6.51
      },
      {
        "industry": "Xây dựng",
        "weight": 6.05
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.9
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 4.22
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.54
      },
      {
        "industry": "Khai khoáng",
        "weight": 3.4
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.18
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
    "nav": 10476.33,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.38,
    "return3M": 1.65,
    "return6M": 3.05,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 4.76,
    "aumBillionVnd": 53.5,
    "stockPercent": 0,
    "bondPercent": 59.87,
    "cashPercent": 40.13,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.9,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào các công cụ tài chính ngắn hạn có tính thanh khoản cao mang lại lợi nhuận ổn định và khả năng linh hoạt trong đầu tư ngắn hạn.",
    "holdings": [
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 18.82,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 18.67,
        "assetType": "bond"
      },
      {
        "symbol": "HDB125025",
        "name": "HDB125025",
        "industry": "Ngân hàng",
        "weight": 16.79,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 5.6,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "gdegf",
    "fmarketId": 92,
    "code": "GDEGF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG RỒNG VÀNG",
    "category": "equity",
    "issuer": "HDCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ HD",
    "nav": 7192.6,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -7.15,
    "return3M": -13.27,
    "return6M": -17.97,
    "return1Y": -21.25,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -28.07,
    "aumBillionVnd": 40.4,
    "stockPercent": 85.91,
    "bondPercent": 0,
    "cashPercent": 14.09,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.2,
    "inceptionDate": "30/06/2025",
    "description": "Quỹ Đầu tư Cổ phiếu Tăng trưởng Rồng Vàng (GDEGF) được Ủy ban Chứng khoán Nhà nước cấp giấy chứng nhận đăng ký thành lập ngày 22/07/2025. Quỹ hướng đến tối đa hóa lợi nhuận đầu tư và sự tăng trưởng đầu tư trong trung và dài hạn thông qua phân bổ tỷ trọng đa số vào các cổ phiếu của các công ty vốn hóa vừa và lớn, có tiềm năng tăng trưởng cao.",
    "holdings": [
      {
        "symbol": "PHP",
        "name": "Công ty Cổ phần Cảng Hải Phòng",
        "industry": "Vận tải - Kho bãi",
        "weight": 12.12,
        "assetType": "stock"
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 10.84,
        "assetType": "stock"
      },
      {
        "symbol": "VIX",
        "name": "Công ty Cổ phần Chứng khoán VIX",
        "industry": "Chứng khoán",
        "weight": 8.88,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.01,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.65,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.63,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.5,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.47,
        "assetType": "stock"
      },
      {
        "symbol": "TV2",
        "name": "Công ty Cổ phần Tư vấn Xây dựng Điện 2",
        "industry": "Dịch vụ tư vấn, hỗ trợ",
        "weight": 4.15,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Chứng khoán",
        "weight": 22.61
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 13.31
      },
      {
        "industry": "Ngân hàng",
        "weight": 12.14
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 12.12
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.5
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.47
      },
      {
        "industry": "Dịch vụ tư vấn, hỗ trợ",
        "weight": 4.15
      },
      {
        "industry": "Bất động sản",
        "weight": 3.95
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 3.64
      },
      {
        "industry": "Bán buôn",
        "weight": 3.23
      },
      {
        "industry": "Tiện ích",
        "weight": 1.8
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
    "nav": 10520.54,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.94,
    "return3M": 1.46,
    "return6M": 2.77,
    "return1Y": null,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 5.21,
    "aumBillionVnd": 67.8,
    "stockPercent": 0,
    "bondPercent": 70.57,
    "cashPercent": 29.43,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 1000000,
    "managementFee": 0.6,
    "inceptionDate": "",
    "description": "USIF là một quỹ đầu tư trái phiếu dạng mở, cung cấp chứng chỉ quỹ ra công chúng. Mục tiêu của quỹ là tìm kiếm nguồn thu nhập ổn định thường xuyên đồng thời bảo toàn vốn cho Nhà đầu tư thông qua việc xây dựng một danh mục đầu tư đa dạng gồm các loại tiền gửi, công cụ thị trường tiền tệ và trái phiếu doanh nghiệp có chất lượng tín dụng tốt. Quỹ cũng định hướng chi trả lợi tức hàng năm.",
    "holdings": [
      {
        "symbol": "HDB125012",
        "name": "HDB125012",
        "industry": "Ngân hàng",
        "weight": 13.92,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.84,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.84,
        "assetType": "bond"
      },
      {
        "symbol": "KBCL12601 bond",
        "name": "KBCL12601 bond",
        "industry": "Bất động sản",
        "weight": 8.83,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 7.37,
        "assetType": "bond"
      },
      {
        "symbol": "VND125033",
        "name": "VND125033",
        "industry": "Chứng khoán",
        "weight": 7.17,
        "assetType": "bond"
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 6.82,
        "assetType": "bond"
      },
      {
        "symbol": "LPB121036",
        "name": "LPB121036",
        "industry": "Ngân hàng",
        "weight": 4.06,
        "assetType": "bond"
      },
      {
        "symbol": "BCM12403",
        "name": "BCM12403",
        "industry": "Bất động sản",
        "weight": 2.94,
        "assetType": "bond"
      },
      {
        "symbol": "TDP124010",
        "name": "TDP124010",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.77,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "ssi-ef",
    "fmarketId": 90,
    "code": "SSI-EF",
    "name": "QUỸ ĐẦU TƯ KIẾN TẠO TƯƠNG LAI SSI",
    "category": "balanced",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 9087.82,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -1.95,
    "return3M": -3.93,
    "return6M": -7.1,
    "return1Y": -7.53,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -9.12,
    "aumBillionVnd": 86,
    "stockPercent": 29,
    "bondPercent": 36.17,
    "cashPercent": 4.83,
    "otherPercent": 30,
    "riskLevel": "Trung bình",
    "buyMinVnd": 10000,
    "managementFee": 1.75,
    "inceptionDate": "",
    "description": "Quỹ đầu tư vào cổ phiếu của doanh nghiệp quản trị tốt, minh bạch, tài chính vững và tài sản có thu nhập cố định, hướng tới tăng trưởng tài sản ròng dài hạn.",
    "holdings": [
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 18.61,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 17.56,
        "assetType": "bond"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.27,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.25,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 3.12,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 2.31,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 2.29,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 2.25,
        "assetType": "stock"
      },
      {
        "symbol": "CTD",
        "name": "Công ty Cổ phần Xây dựng Coteccons",
        "industry": "Xây dựng",
        "weight": 2.21,
        "assetType": "stock"
      },
      {
        "symbol": "PHR",
        "name": "Công ty Cổ phần Cao su Phước Hòa",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.56,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Bất động sản",
        "weight": 21.47
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.73
      },
      {
        "industry": "Ngân hàng",
        "weight": 15.34
      },
      {
        "industry": "Bán lẻ",
        "weight": 3.12
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.73
      },
      {
        "industry": "Xây dựng",
        "weight": 2.21
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.56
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
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -4.45,
    "return3M": -13.44,
    "return6M": -16.23,
    "return1Y": -11.71,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 6.17,
    "aumBillionVnd": 2350.8,
    "stockPercent": 95.53,
    "bondPercent": 0,
    "cashPercent": 4.47,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.3,
    "inceptionDate": "27/09/2024",
    "description": "Mục tiêu đầu tư của Quỹ là mang lại lợi nhuận tối ưu cho Nhà Đầu Tư trong dài hạn thông qua một danh mục đầu tư đa dạng vào các công ty có triển vọng tăng trưởng bền vững với mô hình kinh doanh phù hợp và có nỗ lực cải thiện các vấn đề liên quan đến Môi trường, Xã hội và Quản trị doanh nghiệp (Environmental – Social – Governance; viết tắt là ESG). \nMỗi công ty trong danh mục đầu tư sẽ được đánh giá thẻ điểm ESG theo quy trình đầu tư của Eastspring Việt Nam.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 19.52,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 6.39,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 6.02,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.07,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.03,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.8,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.74,
        "assetType": "stock"
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 3.22,
        "assetType": "stock"
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 2.95,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.82,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 32.38
      },
      {
        "industry": "Bất động sản",
        "weight": 30.67
      },
      {
        "industry": "Chứng khoán",
        "weight": 8.18
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.34
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.05
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.66
      },
      {
        "industry": "Tiện ích",
        "weight": 2.55
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 2.26
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 1.78
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.17
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1.09
      },
      {
        "industry": "Sản xuất",
        "weight": 1.04
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 0.89
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 0.86
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 0.62
      },
      {
        "industry": "Bán buôn",
        "weight": 0.01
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
    "nav": 11543,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": 0.47,
    "return3M": 1.37,
    "return6M": 2.2,
    "return1Y": 4.47,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 15.43,
    "aumBillionVnd": 44.4,
    "stockPercent": 0,
    "bondPercent": 37.21,
    "cashPercent": 28.6,
    "otherPercent": 34.19,
    "riskLevel": "Thấp",
    "buyMinVnd": 10000,
    "managementFee": 1.5,
    "inceptionDate": "11/04/2024",
    "description": "Là sản phẩm quỹ mở trái phiếu mang lại giải pháp đầu tư linh hoạt ở kỳ ngắn hạn, lợi nhuận ổn định và hấp dẫn cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 20.69,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 16.35,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 0.18,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "bmff",
    "fmarketId": 87,
    "code": "BMFF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG BORDIER - MB FLAGSHIP",
    "category": "equity",
    "issuer": "MBCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ MB",
    "nav": 14747,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -3.16,
    "return3M": -6.95,
    "return6M": -10.53,
    "return1Y": -6.9,
    "return3Y": 37.31,
    "return5Y": null,
    "cagr3Y": 11.15,
    "returnInception": 47.47,
    "aumBillionVnd": 503.2,
    "stockPercent": 64.36,
    "bondPercent": 13.9,
    "cashPercent": 11.29,
    "otherPercent": 10.45,
    "riskLevel": "Cao",
    "buyMinVnd": 50000,
    "managementFee": 1.8,
    "inceptionDate": "03/01/2023",
    "description": "BMFF là sản phẩm quỹ mở cổ phiếu với mục tiêu đem lại tăng trưởng 15 – 20%/năm và quản trị rủi ro chặt chẽ chuyên nghiệp.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 11.57,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 8.17,
        "assetType": "stock"
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 6.09,
        "assetType": "stock"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 5.97,
        "assetType": "bond"
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 5.35,
        "assetType": "bond"
      },
      {
        "symbol": "TPB",
        "name": "TPBank",
        "industry": "Ngân hàng",
        "weight": 5,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.89,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.86,
        "assetType": "stock"
      },
      {
        "symbol": "TCI",
        "name": "Công ty Cổ phần Chứng khoán Thành Công",
        "industry": "Chứng khoán",
        "weight": 3.17,
        "assetType": "stock"
      },
      {
        "symbol": "QNS",
        "name": "Đường Quảng Ngãi",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.08,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 43.32
      },
      {
        "industry": "Chứng khoán",
        "weight": 9.14
      },
      {
        "industry": "Bất động sản",
        "weight": 8.28
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.89
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.45
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 2.66
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.14
      },
      {
        "industry": "Sản xuất Thiết bị, máy móc",
        "weight": 1.96
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1.87
      },
      {
        "industry": "Nông - Lâm - Ngư",
        "weight": 0.99
      },
      {
        "industry": "Bán lẻ",
        "weight": 0.48
      },
      {
        "industry": "Tiện ích",
        "weight": 0.06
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
    "nav": 9770.33,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -6.3,
    "return3M": -13.97,
    "return6M": -17.22,
    "return1Y": -24.36,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -2.3,
    "aumBillionVnd": 111.8,
    "stockPercent": 95.27,
    "bondPercent": 1.35,
    "cashPercent": 3.38,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.7,
    "inceptionDate": "",
    "description": "KDEF là Quỹ mở cổ phiếu với mục tiêu đầu tư vào các công ty mang lại thu nhập cổ tức hấp dẫn và có tiềm năng tăng trưởng vốn mạnh mẽ trong dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 17.58,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 7.76,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 5.52,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.35,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.13,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.2,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 3.1,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.09,
        "assetType": "stock"
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 2.92,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.83,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 29.04
      },
      {
        "industry": "Bất động sản",
        "weight": 27.47
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.22
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.42
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.41
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.69
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.95
      },
      {
        "industry": "Thiết bị điện",
        "weight": 2.86
      },
      {
        "industry": "Xây dựng",
        "weight": 2.64
      },
      {
        "industry": "Tiện ích",
        "weight": 2.22
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 2.2
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.14
      },
      {
        "industry": "Bảo hiểm",
        "weight": 2.08
      },
      {
        "industry": "Sản xuất",
        "weight": 1.68
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.61
      },
      {
        "industry": "Bán buôn",
        "weight": 0.98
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
    "nav": 8488.45,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": -5.16,
    "return3M": -12.19,
    "return6M": -20.23,
    "return1Y": -22.87,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -15.12,
    "aumBillionVnd": 59.1,
    "stockPercent": 82.33,
    "bondPercent": 0,
    "cashPercent": 17.67,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "",
    "description": "Quỹ hướng tới việc tạo ra lợi nhuận dài hạn thông qua chiến lược đầu tư tập trung vào cổ phiếu niêm yết và các tài sản tài chính khác theo quy định.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 6.26,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 6.11,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.86,
        "assetType": "stock"
      },
      {
        "symbol": "KBC",
        "name": "Kinh Bắc",
        "industry": "Bất động sản",
        "weight": 5.28,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 5.01,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.9,
        "assetType": "stock"
      },
      {
        "symbol": "KDH",
        "name": "Nhà Khang Điền",
        "industry": "Bất động sản",
        "weight": 4.66,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.55,
        "assetType": "stock"
      },
      {
        "symbol": "GEL",
        "name": "Công ty Cổ phần Hạ tầng GELEX",
        "industry": "Vật liệu xây dựng",
        "weight": 3.16,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.08,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 26.26
      },
      {
        "industry": "Bất động sản",
        "weight": 12.92
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 10.8
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.27
      },
      {
        "industry": "Bán lẻ",
        "weight": 5.86
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 5.62
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 2.49
      },
      {
        "industry": "Thiết bị điện",
        "weight": 2.46
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.31
      },
      {
        "industry": "Tiện ích",
        "weight": 2.11
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.86
      },
      {
        "industry": "Bán buôn",
        "weight": 1.03
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 0.79
      },
      {
        "industry": "Khai khoáng",
        "weight": 0.55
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
    "nav": 9551.65,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -4.24,
    "return3M": -12.8,
    "return6M": -17.26,
    "return1Y": -17.05,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -4.48,
    "aumBillionVnd": 454.7,
    "stockPercent": 94.12,
    "bondPercent": 0,
    "cashPercent": 5.88,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.9,
    "inceptionDate": "",
    "description": "Mục tiêu đầu tư là tăng trưởng tài sản từ tăng giá cổ phiếu và thu nhập cổ tức nhưng tập trung chủ yếu vào gia tăng thu nhập cổ tức thông qua phân bổ tỷ trọng cao hơn vào cổ phiếu cổ tức cao.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 6.04,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.46,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 5.28,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.31,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.15,
        "assetType": "stock"
      },
      {
        "symbol": "BWE",
        "name": "Công ty Cổ phần - Tổng công ty Nước - Môi trường Bình Dương",
        "industry": "Tiện ích",
        "weight": 4.01,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.97,
        "assetType": "stock"
      },
      {
        "symbol": "TLG",
        "name": "Công ty Cổ phần Tập đoàn Thiên Long",
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.34,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 3.07,
        "assetType": "stock"
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 3.06,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 27.01
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 11.55
      },
      {
        "industry": "Tiện ích",
        "weight": 8.35
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 6.77
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 6.02
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.19
      },
      {
        "industry": "Bất động sản",
        "weight": 5.08
      },
      {
        "industry": "Bảo hiểm",
        "weight": 4.16
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.15
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.59
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.45
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.37
      },
      {
        "industry": "Xây dựng",
        "weight": 2.13
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 1.9
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.39
      },
      {
        "industry": "Bán buôn",
        "weight": 1.14
      },
      {
        "industry": "Sản xuất",
        "weight": 0.85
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
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -3.1,
    "return3M": -9.34,
    "return6M": -12.83,
    "return1Y": -10.51,
    "return3Y": 17.03,
    "return5Y": 16.33,
    "cagr3Y": 5.38,
    "returnInception": 268.81,
    "aumBillionVnd": 67.3,
    "stockPercent": 55.98,
    "bondPercent": 0,
    "cashPercent": 44.02,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "04/03/2014",
    "description": "Quỹ ENF hướng đến việc gia tăng một cách ổn định và bền vững vốn đầu tư thông qua đa dạng hóa các tài sản trong danh mục bao gồm cổ phiếu, trái phiếu và tiền gửi ngân hàng.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 8.54,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.03,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 2.91,
        "assetType": "stock"
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 2.74,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 2.72,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 2.61,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.34,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.05,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.91,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 20.38
      },
      {
        "industry": "Bất động sản",
        "weight": 15.24
      },
      {
        "industry": "Chứng khoán",
        "weight": 5.55
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.13
      },
      {
        "industry": "Bán lẻ",
        "weight": 2.05
      },
      {
        "industry": "Tiện ích",
        "weight": 2.04
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.93
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.57
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 1.12
      },
      {
        "industry": "Khai khoáng",
        "weight": 0.97
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 0.81
      },
      {
        "industry": "Thiết bị điện",
        "weight": 0.69
      },
      {
        "industry": "Sản xuất",
        "weight": 0.27
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 0.24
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
    "nav": 10149.69,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -5.82,
    "return3M": -12.29,
    "return6M": -16.18,
    "return1Y": -13.82,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 1.5,
    "aumBillionVnd": 367.6,
    "stockPercent": 94.61,
    "bondPercent": 0,
    "cashPercent": 5.39,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "04/06/2024",
    "description": "Quỹ VDEF đầu tư vào cổ phiếu của những doanh nghiệp ít được thị trường chú ý và đang được định giá hấp dẫn. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu đạt lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ theo đuổi chiến lược đầu tư chủ động với mức độ tập trung cao, ưu tiên cổ phiếu vốn hóa vừa và nhỏ có mô hình kinh doanh khả năng mở rộng hoặc được kỳ vọng có bước đột phá, kèm theo các động lực đủ mạnh để mở ra dư địa định giá cao hơn, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "PHP",
        "name": "Công ty Cổ phần Cảng Hải Phòng",
        "industry": "Vận tải - Kho bãi",
        "weight": 8.14,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 6.66,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.95,
        "assetType": "stock"
      },
      {
        "symbol": "PHR",
        "name": "Công ty Cổ phần Cao su Phước Hòa",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 5.9,
        "assetType": "stock"
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 5.28,
        "assetType": "stock"
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 5.1,
        "assetType": "stock"
      },
      {
        "symbol": "PVI",
        "name": "Bảo hiểm PVI",
        "industry": "Bảo hiểm",
        "weight": 4.76,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.74,
        "assetType": "stock"
      },
      {
        "symbol": "DPR",
        "name": "Công ty Cổ phần Cao su Đồng Phú",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.61,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.51,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 30.97
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 10.51
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 9.98
      },
      {
        "industry": "Bảo hiểm",
        "weight": 7.57
      },
      {
        "industry": "Tiện ích",
        "weight": 6.61
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.31
      },
      {
        "industry": "Thiết bị điện",
        "weight": 5.28
      },
      {
        "industry": "Bất động sản",
        "weight": 5.04
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.44
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.27
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 2.89
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.01
      },
      {
        "industry": "Khai khoáng",
        "weight": 0.72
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
    "nav": 9392.46,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -8.3,
    "return3M": -10.23,
    "return6M": -20.19,
    "return1Y": -21.85,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -6.08,
    "aumBillionVnd": 51.9,
    "stockPercent": 66.66,
    "bondPercent": 0,
    "cashPercent": 33.34,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ TCGF đặt mục tiêu lợi nhuận dài hạn với chiến lược đầu tư linh hoạt vào cổ phiếu của DN đầu ngành, chủ chốt của nền kinh tế, phù hợp từng giai đoạn thị trường.",
    "holdings": [
      {
        "symbol": "HSG",
        "name": "Tập đoàn Hoa Sen",
        "industry": "Vật liệu xây dựng",
        "weight": 8.01,
        "assetType": "stock"
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 7.95,
        "assetType": "stock"
      },
      {
        "symbol": "GEX",
        "name": "Công ty Cổ phần Tập đoàn Gelex",
        "industry": "Thiết bị điện",
        "weight": 7.53,
        "assetType": "stock"
      },
      {
        "symbol": "DIG",
        "name": "DIC Corp",
        "industry": "Bất động sản",
        "weight": 7.46,
        "assetType": "stock"
      },
      {
        "symbol": "VIX",
        "name": "Công ty Cổ phần Chứng khoán VIX",
        "industry": "Chứng khoán",
        "weight": 7.17,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.38,
        "assetType": "stock"
      },
      {
        "symbol": "OCB",
        "name": "OCB",
        "industry": "Ngân hàng",
        "weight": 4.21,
        "assetType": "stock"
      },
      {
        "symbol": "VCK",
        "name": "Công ty Cổ phần Chứng Khoán VPS",
        "industry": "Chứng khoán",
        "weight": 4.21,
        "assetType": "stock"
      },
      {
        "symbol": "HHV",
        "name": "Công ty Cổ phần Đầu tư Hạ tầng Giao thông Đèo Cả",
        "industry": "Xây dựng",
        "weight": 3.95,
        "assetType": "stock"
      },
      {
        "symbol": "HHS",
        "name": "Công ty Cổ phần Đầu tư Dịch vụ Hoàng Huy",
        "industry": "Bán buôn",
        "weight": 3.87,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Chứng khoán",
        "weight": 11.92
      },
      {
        "industry": "Ngân hàng",
        "weight": 9
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 8.01
      },
      {
        "industry": "Tiện ích",
        "weight": 7.95
      },
      {
        "industry": "Thiết bị điện",
        "weight": 7.53
      },
      {
        "industry": "Bất động sản",
        "weight": 7.46
      },
      {
        "industry": "Xây dựng",
        "weight": 3.95
      },
      {
        "industry": "Bán buôn",
        "weight": 3.87
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.82
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 3.16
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
    "nav": 10281.46,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -1.7,
    "return3M": -3.28,
    "return6M": -4.28,
    "return1Y": -3.45,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 6.81,
    "aumBillionVnd": 124,
    "stockPercent": 29.9,
    "bondPercent": 56.93,
    "cashPercent": 13.17,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 2000000,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Mục tiêu đầu tư của Quỹ là tìm kiếm đồng thời nguồn thu nhập đều đặn định kỳ và tăng trưởng về vốn gốc trong dài hạn thông qua việc xây dựng một danh mục đầu tư đa dạng gồm các tài sản có thu nhập cố định và cổ phiếu chất lượng cao. Quỹ cũng hướng đến mục tiêu chi trả lợi tức mỗi năm.",
    "holdings": [
      {
        "symbol": "HDB125012",
        "name": "HDB125012",
        "industry": "Ngân hàng",
        "weight": 9.28,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.6,
        "assetType": "bond"
      },
      {
        "symbol": "TDP124010",
        "name": "TDP124010",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 7.9,
        "assetType": "bond"
      },
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 6.03,
        "assetType": "stock"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 5.38,
        "assetType": "bond"
      },
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 4.09,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 4.02,
        "assetType": "bond"
      },
      {
        "symbol": "VND125033",
        "name": "VND125033",
        "industry": "Chứng khoán",
        "weight": 3.92,
        "assetType": "bond"
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 3.72,
        "assetType": "bond"
      },
      {
        "symbol": "HDC12502",
        "name": "HDC12502",
        "industry": "Bất động sản",
        "weight": 3.21,
        "assetType": "bond"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 30.35
      },
      {
        "industry": "Bất động sản",
        "weight": 17.27
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 9.06
      },
      {
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.6
      },
      {
        "industry": "Chứng khoán",
        "weight": 8.54
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.68
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.16
      },
      {
        "industry": "Bán lẻ",
        "weight": 1.79
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 1.43
      },
      {
        "industry": "Thiết bị điện",
        "weight": 0.6
      },
      {
        "industry": "Bán buôn",
        "weight": 0.59
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 0.58
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 0.31
      },
      {
        "industry": "Khai khoáng",
        "weight": 0.3
      },
      {
        "industry": "Sản xuất",
        "weight": 0.28
      },
      {
        "industry": "Tiện ích",
        "weight": 0.24
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 0.06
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
    "nav": 10960,
    "navDate": "30/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -2.78,
    "return3M": -6.4,
    "return6M": -7.84,
    "return1Y": -10.1,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 9.6,
    "aumBillionVnd": 127.1,
    "stockPercent": 41.17,
    "bondPercent": 0,
    "cashPercent": 47.08,
    "otherPercent": 11.75,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "30/11/2023",
    "description": "Quỹ MDI quản lý bởi Manulife Investments Việt Nam đầu tư vào cổ phiếu, chứng khoán thu nhập cố định và chủ động điều chỉnh tỷ lệ đầu tư tài sản nhằm cân bằng rủi ro, lợi nhuận đầu tư trung, dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 6.88,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.98,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 3.48,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 2.34,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 2.3,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.12,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 1.88,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 1.78,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.76,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 1.73,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 13.21
      },
      {
        "industry": "Bất động sản",
        "weight": 10.47
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.88
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.35
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 1.88
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.8
      },
      {
        "industry": "Chứng khoán",
        "weight": 1.64
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.3
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.06
      },
      {
        "industry": "Sản xuất",
        "weight": 0.98
      },
      {
        "industry": "Bảo hiểm",
        "weight": 0.6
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
    "navDate": "29/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -7.83,
    "return3M": -11.33,
    "return6M": -19.05,
    "return1Y": -17.72,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -4.39,
    "aumBillionVnd": 52.9,
    "stockPercent": 86.93,
    "bondPercent": 1,
    "cashPercent": 12.07,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ LHCDF đầu tư linh hoạt và chọn lọc vào những cổ phiếu có nền tảng và tiềm năng tăng trưởng tốt nhằm gia tăng giá trị trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "NAB",
        "name": "Ngân hàng Thương mại Cổ phần Nam Á",
        "industry": "Ngân hàng",
        "weight": 18.29,
        "assetType": "stock"
      },
      {
        "symbol": "DBD",
        "name": "Công ty Cổ phần Dược - Trang thiết bị y tế Bình Định (BIDIPHAR)",
        "industry": "Chăm sóc sức khỏe",
        "weight": 10.03,
        "assetType": "stock"
      },
      {
        "symbol": "KDH",
        "name": "Nhà Khang Điền",
        "industry": "Bất động sản",
        "weight": 5.24,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.69,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.67,
        "assetType": "stock"
      },
      {
        "symbol": "NTP",
        "name": "Nhựa Tiền Phong",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.64,
        "assetType": "stock"
      },
      {
        "symbol": "VIX",
        "name": "Công ty Cổ phần Chứng khoán VIX",
        "industry": "Chứng khoán",
        "weight": 4.37,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.07,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.88,
        "assetType": "stock"
      },
      {
        "symbol": "HHS",
        "name": "Công ty Cổ phần Đầu tư Dịch vụ Hoàng Huy",
        "industry": "Bán buôn",
        "weight": 3.21,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 31.16
      },
      {
        "industry": "Chăm sóc sức khỏe",
        "weight": 10.03
      },
      {
        "industry": "Bất động sản",
        "weight": 9.43
      },
      {
        "industry": "Chứng khoán",
        "weight": 7.7
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 6.32
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 6.08
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.07
      },
      {
        "industry": "Xây dựng",
        "weight": 3.89
      },
      {
        "industry": "Bán buôn",
        "weight": 3.21
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.24
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.53
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.34
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 0.93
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
    "nav": 9001.88,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -6.2,
    "return3M": -13.37,
    "return6M": -17.97,
    "return1Y": -18.17,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": -9.98,
    "aumBillionVnd": 30.9,
    "stockPercent": 78.54,
    "bondPercent": 0,
    "cashPercent": 21.46,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ tập trung cổ phiếu vốn hóa vừa và nhỏ, có lợi thế cạnh tranh, nền tảng tài chính tốt, định giá chưa phản ánh đúng giá trị và tiềm năng tăng trưởng dài hạn.",
    "holdings": [
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 9.64,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.08,
        "assetType": "stock"
      },
      {
        "symbol": "TLG",
        "name": "Công ty Cổ phần Tập đoàn Thiên Long",
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.92,
        "assetType": "stock"
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 5,
        "assetType": "stock"
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 4.71,
        "assetType": "stock"
      },
      {
        "symbol": "NTP",
        "name": "Nhựa Tiền Phong",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.61,
        "assetType": "stock"
      },
      {
        "symbol": "BVB",
        "name": "Ngân hàng Thương mại Cổ phần Bản Việt",
        "industry": "Ngân hàng",
        "weight": 4.39,
        "assetType": "stock"
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 4.14,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.13,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 26.11
      },
      {
        "industry": "Tiện ích",
        "weight": 13.17
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 8.47
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.08
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.92
      },
      {
        "industry": "Bảo hiểm",
        "weight": 4.14
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4
      },
      {
        "industry": "Dịch vụ viễn thông",
        "weight": 3.85
      },
      {
        "industry": "Khai khoáng",
        "weight": 3.53
      },
      {
        "industry": "Tài chính khác",
        "weight": 3.29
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
    "nav": 16859,
    "navDate": "30/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -6.36,
    "return3M": -13.85,
    "return6M": -16.84,
    "return1Y": -19.4,
    "return3Y": 12.06,
    "return5Y": -8.91,
    "cagr3Y": 3.87,
    "returnInception": 68.59,
    "aumBillionVnd": 391.6,
    "stockPercent": 87.44,
    "bondPercent": 0,
    "cashPercent": 12.56,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 500000,
    "managementFee": 1.75,
    "inceptionDate": "01/10/2014",
    "description": "Quỹ MAFEQI quản lý bởi Manulife Investments Việt Nam đầu tư đa dạng có chọn lọc vào 20-50 cổ phiếu các doanh nghiệp hàng đầu Việt Nam với mục tiêu gia tăng giá trị đầu tư trung, dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 16.07,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 8.2,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.21,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.04,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.78,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 4.73,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.85,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.74,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.56,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.44,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 29.57
      },
      {
        "industry": "Bất động sản",
        "weight": 23.28
      },
      {
        "industry": "Bán lẻ",
        "weight": 8.08
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.5
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.26
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.85
      },
      {
        "industry": "Chứng khoán",
        "weight": 3.35
      },
      {
        "industry": "Sản xuất",
        "weight": 2.69
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.56
      },
      {
        "industry": "Bảo hiểm",
        "weight": 1.93
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.65
      },
      {
        "industry": "Tiện ích",
        "weight": 0.73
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
    "nav": 16653,
    "navDate": "30/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -2.35,
    "return3M": -5.25,
    "return6M": -6.38,
    "return1Y": -7.23,
    "return3Y": 16.23,
    "return5Y": 10.66,
    "cagr3Y": 5.14,
    "returnInception": 66.53,
    "aumBillionVnd": 299,
    "stockPercent": 36.09,
    "bondPercent": 11.97,
    "cashPercent": 36.94,
    "otherPercent": 15,
    "riskLevel": "Thấp - Trung bình",
    "buyMinVnd": 200000,
    "managementFee": 1.2,
    "inceptionDate": "29/09/2017",
    "description": "Quỹ MAFBAL quản lý bởi Manulife Investments Việt Nam phân bổ đầu tư cân bằng vào cổ phiếu và chứng khoán thu nhập cố định với mục tiêu cân bằng rủi ro & lợi nhuận đầu tư trung, dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 5.44,
        "assetType": "stock"
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.67,
        "assetType": "bond"
      },
      {
        "symbol": "VIC124005",
        "name": "VIC124005",
        "industry": "Bất động sản",
        "weight": 3.97,
        "assetType": "bond"
      },
      {
        "symbol": "TCXC12602",
        "name": "TCXC12602",
        "industry": "Chứng khoán",
        "weight": 3.33,
        "assetType": "bond"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.29,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 2.33,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.17,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 2.02,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 1.98,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 1.71,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Bất động sản",
        "weight": 12.88
      },
      {
        "industry": "Ngân hàng",
        "weight": 12.25
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.3
      },
      {
        "industry": "Chứng khoán",
        "weight": 4.99
      },
      {
        "industry": "Bán lẻ",
        "weight": 3.35
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 1.7
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 1.59
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.41
      },
      {
        "industry": "Sản xuất",
        "weight": 1.07
      },
      {
        "industry": "Bảo hiểm",
        "weight": 0.9
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 0.65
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
    "nav": 19166.3,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -4.12,
    "return3M": -9.84,
    "return6M": -11.53,
    "return1Y": -12.34,
    "return3Y": 18.9,
    "return5Y": 15.62,
    "cagr3Y": 5.94,
    "returnInception": 91.66,
    "aumBillionVnd": 145.1,
    "stockPercent": 58.85,
    "bondPercent": 0,
    "cashPercent": 41.15,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.2,
    "inceptionDate": "11/04/2014",
    "description": "VCAMBF tuân theo chiến lược phân bổ tài sản chủ động với tỷ lệ 50% - 70% dành cho cổ phiếu niêm yết và phần còn lại dành cho tài sản có thu nhập cố định.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.75,
        "assetType": "stock"
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 3.04,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 2.95,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.54,
        "assetType": "stock"
      },
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 2.51,
        "assetType": "stock"
      },
      {
        "symbol": "POW",
        "name": "PV Power",
        "industry": "Tiện ích",
        "weight": 2.49,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 2.14,
        "assetType": "stock"
      },
      {
        "symbol": "HVN",
        "name": "Tổng Công ty Hàng không Việt Nam - CTCP",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.13,
        "assetType": "stock"
      },
      {
        "symbol": "GEE",
        "name": "Công ty Cổ phần Điện lực Gelex",
        "industry": "Thiết bị điện",
        "weight": 2,
        "assetType": "stock"
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 1.95,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 15.15
      },
      {
        "industry": "Tiện ích",
        "weight": 4.83
      },
      {
        "industry": "Bất động sản",
        "weight": 4.62
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 3.95
      },
      {
        "industry": "Chứng khoán",
        "weight": 3.59
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.55
      },
      {
        "industry": "Thiết bị điện",
        "weight": 3.39
      },
      {
        "industry": "Bảo hiểm",
        "weight": 3.16
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.12
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.05
      },
      {
        "industry": "Bán lẻ",
        "weight": 3.05
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 2.95
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 2.65
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 0.99
      },
      {
        "industry": "Sản xuất",
        "weight": 0.81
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
    "nav": 11115.7,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 1.03,
    "return3M": 2.4,
    "return6M": 4.14,
    "return1Y": 7.97,
    "return3Y": null,
    "return5Y": null,
    "cagr3Y": null,
    "returnInception": 11.34,
    "aumBillionVnd": 112.9,
    "stockPercent": 0,
    "bondPercent": 95.89,
    "cashPercent": 4.11,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 10000,
    "managementFee": 1.2,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ Đầu tư Trái phiếu LP (LPBF) hướng tới mục tiêu mang lại lợi nhuận ổn định, hấp dẫn và bền vững cho Nhà đầu tư thông qua việc đầu tư vào danh mục trái phiếu niêm yết của các doanh nghiệp hàng đầu, chứng chỉ tiền gửi của các tổ chức phát hành uy tín và các tài sản có thu nhập cố định khác. Quỹ LPBF phù hợp với nhà đầu tư tìm kiếm giải pháp tích lũy an toàn, ổn định và linh hoạt, hướng đến tăng trưởng tài sản bền vững.",
    "holdings": [
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 17.69,
        "assetType": "bond"
      },
      {
        "symbol": "LPB125007",
        "name": "LPB125007",
        "industry": "Ngân hàng",
        "weight": 17.36,
        "assetType": "bond"
      },
      {
        "symbol": "HDB125012",
        "name": "HDB125012",
        "industry": "Ngân hàng",
        "weight": 17.06,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 15.28,
        "assetType": "bond"
      },
      {
        "symbol": "VIC124003",
        "name": "VIC124003",
        "industry": "Bất động sản",
        "weight": 8.93,
        "assetType": "bond"
      },
      {
        "symbol": "KBCL12601",
        "name": "KBCL12601",
        "industry": "Bất động sản",
        "weight": 8.83,
        "assetType": "bond"
      },
      {
        "symbol": "VIC124005",
        "name": "VIC124005",
        "industry": "Bất động sản",
        "weight": 8.71,
        "assetType": "bond"
      },
      {
        "symbol": "VSCL12601",
        "name": "VSCL12601",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.03,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vndcf",
    "fmarketId": 40,
    "code": "VNDCF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LINH HOẠT VND",
    "category": "bond",
    "issuer": "IPA PARTNER",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ IPA PARTNER",
    "nav": 12072.78,
    "navDate": "31/12/2026",
    "holdingsReportDate": "09/12/2026",
    "ytdReturn": 0,
    "return1M": 0.48,
    "return3M": 1.43,
    "return6M": 3.16,
    "return1Y": 5.95,
    "return3Y": 17.53,
    "return5Y": null,
    "cagr3Y": 5.53,
    "returnInception": 20.73,
    "aumBillionVnd": 109.7,
    "stockPercent": 0,
    "bondPercent": 43.28,
    "cashPercent": 56.72,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.9,
    "inceptionDate": "04/08/2023",
    "description": "Quỹ VNDCF giúp tối ưu lợi nhuận cho nguồn tiền nhàn rỗi ngắn hạn của Nhà đầu tư, phù hợp với dòng tiền đầu tư dưới 06 tháng.",
    "holdings": [
      {
        "symbol": "CVT122009",
        "name": "CVT122009",
        "industry": "Vật liệu xây dựng",
        "weight": 18.96,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 9.92,
        "assetType": "bond"
      },
      {
        "symbol": "TCX126011",
        "name": "TCX126011",
        "industry": "Chứng khoán",
        "weight": 4.45,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.62,
        "assetType": "bond"
      },
      {
        "symbol": "VBA121033",
        "name": "VBA121033",
        "industry": "Ngân hàng",
        "weight": 3.17,
        "assetType": "bond"
      },
      {
        "symbol": "HDB125011",
        "name": "HDB125011",
        "industry": "Ngân hàng",
        "weight": 3.16,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vmeef",
    "fmarketId": 68,
    "code": "VMEEF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU KINH TẾ HIỆN ĐẠI VINACAPITAL",
    "category": "equity",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 13110.77,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -7.91,
    "return3M": -13.3,
    "return6M": -21.06,
    "return1Y": -19.85,
    "return3Y": 16.53,
    "return5Y": null,
    "cagr3Y": 5.23,
    "returnInception": 31.11,
    "aumBillionVnd": 1873.1,
    "stockPercent": 92.6,
    "bondPercent": 0,
    "cashPercent": 7.4,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "11/04/2023",
    "description": "Quỹ VMEEF đầu tư vào cổ phiếu của những doanh nghiệp có triển vọng tốt về tăng trưởng doanh thu và lợi nhuận trong dài hạn, gắn liền với các động lực phát triển kinh tế hiện đại của Việt Nam. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu mang lại lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ áp dụng cách tiếp cận chủ động để xây dựng danh mục đón đầu các động lực tăng trưởng cốt lõi như đô thị hóa, sự bùng nổ của tầng lớp trung lưu và số hóa, tập trung vào các doanh nghiệp cung cấp giải pháp trong lĩnh vực dịch vụ tài chính, bán lẻ hiện đại, bất động sản đô thị và giải pháp ứng dụng công nghệ tại vùng định giá hợp lý, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 8.74,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 7.15,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 7.11,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 7.05,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 6.63,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.67,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 4.31,
        "assetType": "stock"
      },
      {
        "symbol": "NLG",
        "name": "Nam Long",
        "industry": "Bất động sản",
        "weight": 3.88,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.72,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.4,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 33.17
      },
      {
        "industry": "Bất động sản",
        "weight": 9.43
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 8.74
      },
      {
        "industry": "Bán lẻ",
        "weight": 8.43
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.52
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 5.4
      },
      {
        "industry": "Chứng khoán",
        "weight": 4.74
      },
      {
        "industry": "Thiết bị điện",
        "weight": 3.24
      },
      {
        "industry": "Xây dựng",
        "weight": 2.49
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.4
      },
      {
        "industry": "Bán buôn",
        "weight": 2.37
      },
      {
        "industry": "Bảo hiểm",
        "weight": 1.96
      },
      {
        "industry": "Tiện ích",
        "weight": 1.7
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.01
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
    "nav": 12655.6,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": 0.79,
    "return3M": 2.02,
    "return6M": 3.63,
    "return1Y": 6.69,
    "return3Y": 18.72,
    "return5Y": 30.98,
    "cagr3Y": 5.89,
    "returnInception": 26.56,
    "aumBillionVnd": 612.5,
    "stockPercent": 0,
    "bondPercent": 45.45,
    "cashPercent": 54.55,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1.2,
    "inceptionDate": "24/05/2021",
    "description": "DCIP – Quỹ đầu tư trái phiếu gia tăng thu nhập cố định DC là quỹ mở được thiết kế đặc biệt cho các nhu cầu đầu tư ngắn hạn (dưới 6 tháng) thông qua một danh mục đầu tư đa dạng hóa, bao gồm các tài sản có tính phòng vệ như trái phiếu, chứng chỉ tiền gửi.",
    "holdings": [
      {
        "symbol": "VPI124001",
        "name": "VPI124001",
        "industry": "Bất động sản",
        "weight": 10.76,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.92,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 7.87,
        "assetType": "bond"
      },
      {
        "symbol": "CIIL12601",
        "name": "CIIL12601",
        "industry": "Xây dựng",
        "weight": 7.86,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 6.32,
        "assetType": "bond"
      },
      {
        "symbol": "SHSL12603",
        "name": "SHSL12603",
        "industry": "Chứng khoán",
        "weight": 3.14,
        "assetType": "bond"
      },
      {
        "symbol": "VND125032",
        "name": "VND125032",
        "industry": "Chứng khoán",
        "weight": 0.79,
        "assetType": "bond"
      },
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 0.79,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "phvsf",
    "fmarketId": 66,
    "code": "PHVSF",
    "name": "QUỸ ĐẦU TƯ CHỌN LỌC PHÚ HƯNG VIỆT NAM",
    "category": "equity",
    "issuer": "PHFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ PHÚ HƯNG",
    "nav": 10942.72,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": -6.11,
    "return3M": -14.31,
    "return6M": -16.04,
    "return1Y": -18.58,
    "return3Y": 4.06,
    "return5Y": null,
    "cagr3Y": 1.34,
    "returnInception": 9.43,
    "aumBillionVnd": 117.7,
    "stockPercent": 84.29,
    "bondPercent": 0,
    "cashPercent": 15.71,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "21/11/2022",
    "description": "Quỹ PHVSF đầu tư vào các loại chứng khoán niêm yết tại Việt Nam. Quỹ áp dụng nguyên tắc đầu tư thận trọng với chiến lược đầu tư giá trị nhằm đạt mục tiêu gia tăng ổn định giá trị tài sản cho Nhà đầu tư trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.65,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.35,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.32,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.2,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.03,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.01,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.99,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.91,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 3.67,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.67,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 32.28
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 12.23
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 6.32
      },
      {
        "industry": "Bất động sản",
        "weight": 6.23
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 5.58
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.74
      },
      {
        "industry": "Tiện ích",
        "weight": 4.67
      },
      {
        "industry": "Thiết bị điện",
        "weight": 2.39
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.02
      },
      {
        "industry": "Xây dựng",
        "weight": 2.02
      },
      {
        "industry": "Bảo hiểm",
        "weight": 1.59
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.56
      },
      {
        "industry": "Sản xuất",
        "weight": 1.38
      },
      {
        "industry": "Chứng khoán",
        "weight": 1.28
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
    "nav": 14996.2,
    "navDate": "31/12/2026",
    "holdingsReportDate": "12/11/2026",
    "ytdReturn": 0,
    "return1M": 0.72,
    "return3M": 2.11,
    "return6M": 4.08,
    "return1Y": 7.79,
    "return3Y": 20.86,
    "return5Y": 39.59,
    "cagr3Y": 6.52,
    "returnInception": 49.96,
    "aumBillionVnd": 703.5,
    "stockPercent": 0,
    "bondPercent": 69.87,
    "cashPercent": 30.13,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 1000000,
    "managementFee": 0.525,
    "inceptionDate": "03/11/2020",
    "description": "Quỹ trái phiếu có quy mô lớn nhất nền tảng Fmarket năm 2024 với chiến lược tăng trưởng lợi nhuận ổn định đề cao sự an toàn, đạt giải quốc tế \"Nhà đầu tư Trái phiếu tốt nhất VN\" của Asia Asset Management.",
    "holdings": [
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 20.5,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.63,
        "assetType": "bond"
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 9.59,
        "assetType": "bond"
      },
      {
        "symbol": "VIC124003",
        "name": "VIC124003",
        "industry": "Bất động sản",
        "weight": 6.53,
        "assetType": "bond"
      },
      {
        "symbol": "VIC124005",
        "name": "VIC124005",
        "industry": "Bất động sản",
        "weight": 5.39,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.18,
        "assetType": "bond"
      },
      {
        "symbol": "VHM121025",
        "name": "VHM121025",
        "industry": "Bất động sản",
        "weight": 3.69,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.19,
        "assetType": "bond"
      },
      {
        "symbol": "CTG121031",
        "name": "CTG121031",
        "industry": "Ngân hàng",
        "weight": 0.16,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "lhbf",
    "fmarketId": 64,
    "code": "LHBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LIGHTHOUSE",
    "category": "bond",
    "issuer": "LIGHTHOUSE CAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ LIGHTHOUSE",
    "nav": 15564.02,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": 0.48,
    "return3M": 1.37,
    "return6M": 2.93,
    "return1Y": 6.2,
    "return3Y": 26.14,
    "return5Y": null,
    "cagr3Y": 8.05,
    "returnInception": 55.64,
    "aumBillionVnd": 90.6,
    "stockPercent": 1.14,
    "bondPercent": 69.17,
    "cashPercent": 29.69,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1,
    "inceptionDate": "29/12/2022",
    "description": "Quỹ LHBF tập trung vào các tài sản có thu nhập cố định có chất lượng tốt. Quỹ có mức rủi ro thấp, phù hợp cho mục đích đầu tư trung và dài hạn.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 11.01,
        "assetType": "bond"
      },
      {
        "symbol": "CII425021",
        "name": "CII425021",
        "industry": "Xây dựng",
        "weight": 7.91,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 7.71,
        "assetType": "bond"
      },
      {
        "symbol": "CTG123019",
        "name": "CTG123019",
        "industry": "Ngân hàng",
        "weight": 7.2,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 6.12,
        "assetType": "bond"
      },
      {
        "symbol": "CTD126006",
        "name": "CTD126006",
        "industry": "Xây dựng",
        "weight": 5.5,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 5.5,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 5.5,
        "assetType": "bond"
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 4.96,
        "assetType": "bond"
      },
      {
        "symbol": "CII426028",
        "name": "CII426028",
        "industry": "Xây dựng",
        "weight": 3.35,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vcamfi",
    "fmarketId": 63,
    "code": "VCAMFI",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU BẢN VIỆT",
    "category": "bond",
    "issuer": "VCAM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN BẢN VIỆT",
    "nav": 12747.42,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.55,
    "return3M": 1.77,
    "return6M": 3.62,
    "return1Y": 4.7,
    "return3Y": 17.85,
    "return5Y": null,
    "cagr3Y": 5.63,
    "returnInception": 27.47,
    "aumBillionVnd": 201.2,
    "stockPercent": 0,
    "bondPercent": 13.27,
    "cashPercent": 86.73,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1,
    "inceptionDate": "22/09/2022",
    "description": "Mục tiêu đầu tư của Quỹ là mang lại lợi nhuận dài hạn bằng cách đầu tư chủ yếu vào trái phiếu, công cụ thị trường tiền tệ, tiền gửi có kỳ hạn và các công cụ có thu nhập cố định khác.",
    "holdings": [
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.95,
        "assetType": "bond"
      },
      {
        "symbol": "VBA121033",
        "name": "VBA121033",
        "industry": "Ngân hàng",
        "weight": 2.36,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 1.98,
        "assetType": "bond"
      },
      {
        "symbol": "LPB121036",
        "name": "LPB121036",
        "industry": "Ngân hàng",
        "weight": 1.49,
        "assetType": "bond"
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 1.49,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "hdbond",
    "fmarketId": 62,
    "code": "HDBOND",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LỢI TỨC CAO HD",
    "category": "bond",
    "issuer": "HDCAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ HD",
    "nav": 12207.84,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": 0.52,
    "return3M": 0.07,
    "return6M": -0.88,
    "return1Y": -0.65,
    "return3Y": 12.07,
    "return5Y": null,
    "cagr3Y": 3.87,
    "returnInception": 22.08,
    "aumBillionVnd": 53.8,
    "stockPercent": 11.4,
    "bondPercent": 72.39,
    "cashPercent": 16.21,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.95,
    "inceptionDate": "30/12/2022",
    "description": "Quỹ HDBOND đầu tư tập trung vào các tài sản có thu nhập cố định như Trái phiếu doanh nghiệp niêm yết, chứng chỉ tiền gửi có lợi suất cao nhằm tối đa hóa lợi nhuận trong dài hạn. Quản lý chủ động, hướng tới mục tiêu gia tăng tài sản ổn định cho khách hàng.",
    "holdings": [
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 16.87,
        "assetType": "bond"
      },
      {
        "symbol": "TDP124010",
        "name": "TDP124010",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 16.72,
        "assetType": "bond"
      },
      {
        "symbol": "CII425021",
        "name": "CII425021",
        "industry": "Xây dựng",
        "weight": 13.46,
        "assetType": "bond"
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 13.17,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 9.14,
        "assetType": "bond"
      },
      {
        "symbol": "CII425002",
        "name": "CII425002",
        "industry": "Xây dựng",
        "weight": 3.03,
        "assetType": "bond"
      },
      {
        "symbol": "HSG",
        "name": "Tập đoàn Hoa Sen",
        "industry": "Vật liệu xây dựng",
        "weight": 3,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 2.39,
        "assetType": "stock"
      },
      {
        "symbol": "MBS",
        "name": "Chứng khoán MB",
        "industry": "Chứng khoán",
        "weight": 1.89,
        "assetType": "stock"
      },
      {
        "symbol": "SSI",
        "name": "Chứng khoán SSI",
        "industry": "Chứng khoán",
        "weight": 1.02,
        "assetType": "stock"
      }
    ],
    "industries": []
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
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -0.75,
    "return3M": -2.59,
    "return6M": -7.15,
    "return1Y": -26.84,
    "return3Y": -42.71,
    "return5Y": null,
    "cagr3Y": -16.95,
    "returnInception": -41.45,
    "aumBillionVnd": 28.2,
    "stockPercent": 6.05,
    "bondPercent": 11.98,
    "cashPercent": 81.97,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 1000000,
    "managementFee": 1.3,
    "inceptionDate": "01/01/1970",
    "description": "Quỹ xây dựng một danh mục kết hợp tối ưu và linh hoạt giữa cổ phiếu, tập trung vào các cổ phiếu của doanh nghiệp có vốn hóa lớn, thanh khoản cao trên thị trường chứng khoán và các tài sản có thu nhập cố định nhằm tối đa hóa lợi nhuận cho nhà đầu tư.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 11.98,
        "assetType": "bond"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.6,
        "assetType": "stock"
      },
      {
        "symbol": "CTD",
        "name": "Công ty Cổ phần Xây dựng Coteccons",
        "industry": "Xây dựng",
        "weight": 1.21,
        "assetType": "stock"
      },
      {
        "symbol": "VND",
        "name": "Chứng khoán VNDIRECT",
        "industry": "Chứng khoán",
        "weight": 0.24,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 0.01,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 11.98
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.6
      },
      {
        "industry": "Xây dựng",
        "weight": 1.21
      },
      {
        "industry": "Chứng khoán",
        "weight": 0.24
      },
      {
        "industry": "Ngân hàng",
        "weight": 0.01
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
    "nav": 14404.39,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -4.96,
    "return3M": -13.22,
    "return6M": -17.51,
    "return1Y": -21.41,
    "return3Y": 17.23,
    "return5Y": null,
    "cagr3Y": 5.44,
    "returnInception": 44.04,
    "aumBillionVnd": 600.7,
    "stockPercent": 92.98,
    "bondPercent": 0,
    "cashPercent": 7.02,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "30/09/2022",
    "description": "Quỹ UVEEF đầu tư vào cổ phiếu niêm yết có nền tảng cơ bản tốt, đạt tiêu chuẩn cao các chuẩn mực ESG và có triển vọng tăng trưởng bền vững trong dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 19.45,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.73,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 4.52,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.26,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.1,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.04,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.99,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.76,
        "assetType": "stock"
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 3.75,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.5,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 28.23
      },
      {
        "industry": "Bất động sản",
        "weight": 27.07
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 5.84
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 5.11
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.26
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.15
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.76
      },
      {
        "industry": "Thiết bị điện",
        "weight": 2.41
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.08
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.61
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.53
      },
      {
        "industry": "Tiện ích",
        "weight": 1.48
      },
      {
        "industry": "Bảo hiểm",
        "weight": 1.26
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 1.21
      },
      {
        "industry": "Sản xuất",
        "weight": 1.05
      },
      {
        "industry": "Bán buôn",
        "weight": 1.05
      },
      {
        "industry": "Xây dựng",
        "weight": 0.68
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 0.19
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
    "nav": 12992.67,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": 0.59,
    "return3M": 1.68,
    "return6M": 3.18,
    "return1Y": 5.7,
    "return3Y": 15.42,
    "return5Y": 28.05,
    "cagr3Y": 4.9,
    "returnInception": 29.93,
    "aumBillionVnd": 44.4,
    "stockPercent": 0,
    "bondPercent": 31.29,
    "cashPercent": 68.71,
    "otherPercent": 0,
    "riskLevel": "Thấp - Trung bình",
    "buyMinVnd": 500,
    "managementFee": 0.9,
    "inceptionDate": "13/08/2021",
    "description": "Quỹ tối ưu lợi nhuận bằng cách đầu tư vào tài sản có thu nhập cố định tốt, thanh khoản linh hoạt, phù hợp với nhà đầu tư có mục đích đầu tư ngắn hoặc trung hạn.",
    "holdings": [
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 15.68,
        "assetType": "bond"
      },
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 8.92,
        "assetType": "bond"
      },
      {
        "symbol": "HDC12501",
        "name": "HDC12501",
        "industry": "Bất động sản",
        "weight": 6.69,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "ntppf",
    "fmarketId": 52,
    "code": "NTPPF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TRIỂN VỌNG NTP",
    "category": "equity",
    "issuer": "NTP AM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ NTP",
    "nav": 8785.81,
    "navDate": "31/12/2026",
    "holdingsReportDate": "15/12/2026",
    "ytdReturn": 0,
    "return1M": -3.97,
    "return3M": -10.03,
    "return6M": -17.09,
    "return1Y": -18.68,
    "return3Y": -12.47,
    "return5Y": null,
    "cagr3Y": -4.34,
    "returnInception": -12.14,
    "aumBillionVnd": 27.9,
    "stockPercent": 79.68,
    "bondPercent": 0,
    "cashPercent": 20.32,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 500000,
    "managementFee": 1.75,
    "inceptionDate": "12/06/2022",
    "description": "Quỹ áp dụng chiến lược đầu tư chủ động, phần lớn tài sản sẽ được phân bổ vào những doanh nghiệp vốn hóa lớn trên thị trường, mang tính tiêu biểu.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 12.2,
        "assetType": "stock"
      },
      {
        "symbol": "HCM",
        "name": "Chứng khoán HSC",
        "industry": "Chứng khoán",
        "weight": 7.6,
        "assetType": "stock"
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 5.6,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.8,
        "assetType": "stock"
      },
      {
        "symbol": "CTD",
        "name": "Công ty Cổ phần Xây dựng Coteccons",
        "industry": "Xây dựng",
        "weight": 4.8,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 4.4,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.4,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.4,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.2,
        "assetType": "stock"
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 4.1,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 22.6
      },
      {
        "industry": "Chứng khoán",
        "weight": 7.6
      },
      {
        "industry": "Xây dựng",
        "weight": 4.8
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.4
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.4
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 4.4
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.2
      },
      {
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
    "nav": 13497.49,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": 0.66,
    "return3M": 2.09,
    "return6M": 3.88,
    "return1Y": 7.05,
    "return3Y": 18.64,
    "return5Y": 33.15,
    "cagr3Y": 5.86,
    "returnInception": 34.97,
    "aumBillionVnd": 54.4,
    "stockPercent": 0,
    "bondPercent": 8.94,
    "cashPercent": 91.06,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.85,
    "inceptionDate": "25/05/2021",
    "description": "ASBF là quỹ đầu tư trái phiếu siêu an toàn trên thị trường với mục tiêu tối ưu hóa lợi nhuận và đảm bảo an toàn cho vốn ngay cả khi thị trường nhiều biến động.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.94,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "maff",
    "fmarketId": 50,
    "code": "MAFF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU LINH HOẠT MIRAE ASSET VIỆT NAM",
    "category": "bond",
    "issuer": "MIRAE ASSET",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ MIREA ASSET VIỆT NAM",
    "nav": 14157.45,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -0.14,
    "return3M": 1.01,
    "return6M": 3.36,
    "return1Y": 6.42,
    "return3Y": 22.04,
    "return5Y": 40.89,
    "cagr3Y": 6.87,
    "returnInception": 41.57,
    "aumBillionVnd": 305.7,
    "stockPercent": 0,
    "bondPercent": 53.7,
    "cashPercent": 46.3,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 1000000,
    "managementFee": 0.8,
    "inceptionDate": "17/12/2021",
    "description": "Mục tiêu của Quỹ là tạo ra lợi nhuận hấp dẫn, cạnh tranh hơn sản phẩm thu nhập cố định khác trên cơ sở linh hoạt kết hợp các nhóm sản phẩm có lợi suất hấp dẫn.",
    "holdings": [
      {
        "symbol": "BVB125003",
        "name": "BVB125003",
        "industry": "Ngân hàng",
        "weight": 12.14,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 8.17,
        "assetType": "bond"
      },
      {
        "symbol": "LPB121036",
        "name": "LPB121036",
        "industry": "Ngân hàng",
        "weight": 7.11,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 6.53,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.22,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.42,
        "assetType": "bond"
      },
      {
        "symbol": "LPB122011",
        "name": "LPB122011",
        "industry": "Ngân hàng",
        "weight": 3.27,
        "assetType": "bond"
      },
      {
        "symbol": "LPB125027",
        "name": "LPB125027",
        "industry": "Ngân hàng",
        "weight": 2.97,
        "assetType": "bond"
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 1.92,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.63,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vlgf",
    "fmarketId": 49,
    "code": "VLGF",
    "name": "QUỸ ĐẦU TƯ TĂNG TRƯỞNG DÀI HẠN VIỆT NAM",
    "category": "equity",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 10488.68,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -5.69,
    "return3M": -11.32,
    "return6M": -17.52,
    "return1Y": -21.7,
    "return3Y": 10.07,
    "return5Y": 5.72,
    "cagr3Y": 3.25,
    "returnInception": 4.89,
    "aumBillionVnd": 3532.7,
    "stockPercent": 82.95,
    "bondPercent": 0,
    "cashPercent": 17.05,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 10000,
    "managementFee": 1.5,
    "inceptionDate": "16/11/2021",
    "description": "Quỹ đầu tư tập trung vào các cổ phiếu chất lượng cao của các công ty có quản trị tốt, có vị thế hàng đầu trong ngành, có triển vọng tăng trưởng dài hạn.",
    "holdings": [
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 15.06,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.12,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 7.8,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 6.68,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 4.87,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.83,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.5,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.31,
        "assetType": "stock"
      },
      {
        "symbol": "DGW",
        "name": "Thế Giới Số (Digiworld)",
        "industry": "Bán buôn",
        "weight": 3.91,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.88,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 32.99
      },
      {
        "industry": "Bán lẻ",
        "weight": 17.12
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.12
      },
      {
        "industry": "Tiện ích",
        "weight": 4.87
      },
      {
        "industry": "Bán buôn",
        "weight": 3.91
      },
      {
        "industry": "Bất động sản",
        "weight": 3.88
      },
      {
        "industry": "Khai khoáng",
        "weight": 3.63
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.07
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.78
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.57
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
    "nav": 24738,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -3,
    "return3M": -7.55,
    "return6M": -10.72,
    "return1Y": -7.99,
    "return3Y": 35.02,
    "return5Y": 31.24,
    "cagr3Y": 10.53,
    "returnInception": 147.38,
    "aumBillionVnd": 253.5,
    "stockPercent": 72.65,
    "bondPercent": 0,
    "cashPercent": 27.35,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 50000,
    "managementFee": 1.5,
    "inceptionDate": "25/04/2014",
    "description": "Quỹ đầu tư trung và dài hạn vào các cổ phiếu được định giá rẻ so với lợi nhuận hoặc tài sản, nhằm tối ưu hóa hiệu quả đầu tư.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 11.91,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 10.47,
        "assetType": "stock"
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 5.36,
        "assetType": "stock"
      },
      {
        "symbol": "TPB",
        "name": "TPBank",
        "industry": "Ngân hàng",
        "weight": 5.26,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.87,
        "assetType": "stock"
      },
      {
        "symbol": "QTP",
        "name": "Công ty Cổ phần Nhiệt điện Quảng Ninh",
        "industry": "Tiện ích",
        "weight": 3.84,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.71,
        "assetType": "stock"
      },
      {
        "symbol": "TCI",
        "name": "Công ty Cổ phần Chứng khoán Thành Công",
        "industry": "Chứng khoán",
        "weight": 3.32,
        "assetType": "stock"
      },
      {
        "symbol": "QNS",
        "name": "Đường Quảng Ngãi",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.19,
        "assetType": "stock"
      },
      {
        "symbol": "DPR",
        "name": "Công ty Cổ phần Cao su Đồng Phú",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 38.54
      },
      {
        "industry": "Tiện ích",
        "weight": 6.02
      },
      {
        "industry": "Bất động sản",
        "weight": 5.52
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.91
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.71
      },
      {
        "industry": "Chứng khoán",
        "weight": 3.32
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3
      },
      {
        "industry": "Sản xuất Thiết bị, máy móc",
        "weight": 2.22
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.06
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.43
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1
      },
      {
        "industry": "Bảo hiểm",
        "weight": 0.5
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 0.4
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
    "nav": 17423,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": 0.55,
    "return3M": 1.63,
    "return6M": 3.36,
    "return1Y": 6.9,
    "return3Y": 24.05,
    "return5Y": 39.15,
    "cagr3Y": 7.45,
    "returnInception": 74.23,
    "aumBillionVnd": 265.3,
    "stockPercent": 0,
    "bondPercent": 71.21,
    "cashPercent": 28.79,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 50000,
    "managementFee": 1.2,
    "inceptionDate": "26/03/2018",
    "description": "Quỹ MBBOND đầu tư vào các loại trái phiếu, các công cụ có thu nhập cố định mang đến cho Nhà đầu tư nguồn thu nhập hấp dẫn, ổn định và an toàn.",
    "holdings": [
      {
        "symbol": "NVL122001",
        "name": "NVL122001",
        "industry": "Bất động sản",
        "weight": 65.2,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 5.45,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 0.56,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vcbf-mgf",
    "fmarketId": 46,
    "code": "VCBF-MGF",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TĂNG TRƯỞNG VCBF",
    "category": "equity",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 11617.9,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -5.21,
    "return3M": -13.83,
    "return6M": -19.75,
    "return1Y": -18.87,
    "return3Y": 9.54,
    "return5Y": 16.23,
    "cagr3Y": 3.08,
    "returnInception": 16.18,
    "aumBillionVnd": 818.2,
    "stockPercent": 95.33,
    "bondPercent": 0,
    "cashPercent": 4.67,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.9,
    "inceptionDate": "29/10/2021",
    "description": "VCBF-MGF là quỹ mở cổ phiếu với mục tiêu đầu tư chính của Quỹ là tăng trưởng tài sản đầu tư trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 8.43,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 5.75,
        "assetType": "stock"
      },
      {
        "symbol": "DGW",
        "name": "Thế Giới Số (Digiworld)",
        "industry": "Bán buôn",
        "weight": 5.55,
        "assetType": "stock"
      },
      {
        "symbol": "CTD",
        "name": "Công ty Cổ phần Xây dựng Coteccons",
        "industry": "Xây dựng",
        "weight": 5.52,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.2,
        "assetType": "stock"
      },
      {
        "symbol": "BWE",
        "name": "Công ty Cổ phần - Tổng công ty Nước - Môi trường Bình Dương",
        "industry": "Tiện ích",
        "weight": 5.19,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 4.19,
        "assetType": "stock"
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 3.94,
        "assetType": "stock"
      },
      {
        "symbol": "TLG",
        "name": "Công ty Cổ phần Tập đoàn Thiên Long",
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.54,
        "assetType": "stock"
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 3.51,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 18.65
      },
      {
        "industry": "Tiện ích",
        "weight": 9.05
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 8.55
      },
      {
        "industry": "Bất động sản",
        "weight": 8.51
      },
      {
        "industry": "Bán lẻ",
        "weight": 7.54
      },
      {
        "industry": "Bán buôn",
        "weight": 5.55
      },
      {
        "industry": "Xây dựng",
        "weight": 5.52
      },
      {
        "industry": "Bảo hiểm",
        "weight": 5.51
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.06
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 3.99
      },
      {
        "industry": "Chứng khoán",
        "weight": 3.96
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.79
      },
      {
        "industry": "Khai khoáng",
        "weight": 3.37
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 1.93
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.76
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1.56
      },
      {
        "industry": "Sản xuất",
        "weight": 0.94
      },
      {
        "industry": "Chăm sóc sức khỏe",
        "weight": 0.09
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
    "nav": 15791.54,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.13,
    "return3M": 0.59,
    "return6M": 3.44,
    "return1Y": 4.2,
    "return3Y": 16.81,
    "return5Y": 37.37,
    "cagr3Y": 5.32,
    "returnInception": 57.92,
    "aumBillionVnd": 13.9,
    "stockPercent": 0,
    "bondPercent": 47.21,
    "cashPercent": 52.79,
    "otherPercent": 0,
    "riskLevel": "Thấp - Trung bình",
    "buyMinVnd": 1000000,
    "managementFee": 1,
    "inceptionDate": "07/02/2020",
    "description": "Quỹ đầu tư chủ yếu vào trái phiếu Chính phủ, trái phiếu doanh nghiệp hàng đầu nhằm mang lại lợi nhuận kỳ vọng bền vững và độ an toàn cao.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 18.58,
        "assetType": "bond"
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 14.36,
        "assetType": "bond"
      },
      {
        "symbol": "KBCL12601",
        "name": "KBCL12601",
        "industry": "Bất động sản",
        "weight": 14.27,
        "assetType": "bond"
      }
    ],
    "industries": []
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
    "navDate": "15/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": -0.52,
    "return3M": -1.41,
    "return6M": -2.37,
    "return1Y": -0.04,
    "return3Y": 39.28,
    "return5Y": 9.72,
    "cagr3Y": 11.68,
    "returnInception": 9.7,
    "aumBillionVnd": 62.7,
    "stockPercent": 33.62,
    "bondPercent": 0,
    "cashPercent": 66.38,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 2000000,
    "managementFee": 1.3,
    "inceptionDate": "30/09/2021",
    "description": "Quỹ Ballad Việt Nam hướng tới mục tiêu lợi nhuận vượt trội nhờ phân bổ tập trung vào những cổ phiếu hàng đầu có lợi thế cạnh tranh mạnh mẽ.",
    "holdings": [
      {
        "symbol": "TLG",
        "name": "Công ty Cổ phần Tập đoàn Thiên Long",
        "industry": "Sản xuất Phụ trợ",
        "weight": 5.03,
        "assetType": "stock"
      },
      {
        "symbol": "FMC",
        "name": "Thực phẩm Sao Ta",
        "industry": "Chế biến thủy sản",
        "weight": 4.47,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.42,
        "assetType": "stock"
      },
      {
        "symbol": "DPR",
        "name": "Công ty Cổ phần Cao su Đồng Phú",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.21,
        "assetType": "stock"
      },
      {
        "symbol": "VIP",
        "name": "Công ty Cổ phần Vận tải Xăng dầu VIPCO",
        "industry": "Vận tải - Kho bãi",
        "weight": 3.09,
        "assetType": "stock"
      },
      {
        "symbol": "BWE",
        "name": "Công ty Cổ phần - Tổng công ty Nước - Môi trường Bình Dương",
        "industry": "Tiện ích",
        "weight": 2.54,
        "assetType": "stock"
      },
      {
        "symbol": "DRI",
        "name": "Công ty Cổ phần Đầu tư Cao su Đắk Lắk",
        "industry": "Sản phẩm cao su",
        "weight": 2.25,
        "assetType": "stock"
      },
      {
        "symbol": "TV2",
        "name": "Công ty Cổ phần Tư vấn Xây dựng Điện 2",
        "industry": "Dịch vụ tư vấn, hỗ trợ",
        "weight": 2.09,
        "assetType": "stock"
      },
      {
        "symbol": "PNJ",
        "name": "Vàng bạc Phú Nhuận",
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.96,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 1.62,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 6.99
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 4.47
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.42
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.21
      },
      {
        "industry": "Tiện ích",
        "weight": 4.16
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 3.09
      },
      {
        "industry": "Sản phẩm cao su",
        "weight": 2.25
      },
      {
        "industry": "Dịch vụ tư vấn, hỗ trợ",
        "weight": 2.09
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.62
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 0.32
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 0.02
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
    "nav": 16715.78,
    "navDate": "31/12/2026",
    "holdingsReportDate": "09/12/2026",
    "ytdReturn": 0,
    "return1M": 0.73,
    "return3M": 2.18,
    "return6M": 4.02,
    "return1Y": 7.7,
    "return3Y": 23.43,
    "return5Y": 43.32,
    "cagr3Y": 7.27,
    "returnInception": 67.16,
    "aumBillionVnd": 335.9,
    "stockPercent": 0,
    "bondPercent": 59.88,
    "cashPercent": 40.12,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1.1,
    "inceptionDate": "05/07/2019",
    "description": "Quỹ tìm kiếm lợi nhuận ổn định và dài hạn cho Nhà đầu tư thông qua việc đầu tư vào các tài sản có thu nhập cố định có uy tín và có chất lượng tín dụng cao.",
    "holdings": [
      {
        "symbol": "CVT122009",
        "name": "CVT122009",
        "industry": "Vật liệu xây dựng",
        "weight": 19.27,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 13.25,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.78,
        "assetType": "bond"
      },
      {
        "symbol": "TCX126011",
        "name": "TCX126011",
        "industry": "Chứng khoán",
        "weight": 7.48,
        "assetType": "bond"
      },
      {
        "symbol": "KBCL12601",
        "name": "KBCL12601",
        "industry": "Bất động sản",
        "weight": 5.55,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 4.63,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.85,
        "assetType": "bond"
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 0.06,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vndaf",
    "fmarketId": 38,
    "code": "VNDAF",
    "name": "QUỸ ĐẦU TƯ CHỦ ĐỘNG VND",
    "category": "equity",
    "issuer": "IPA PARTNER",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ IPA PARTNER",
    "nav": 16459.89,
    "navDate": "31/12/2026",
    "holdingsReportDate": "16/12/2026",
    "ytdReturn": 0,
    "return1M": -5.66,
    "return3M": -10.05,
    "return6M": -16.61,
    "return1Y": -11.29,
    "return3Y": 17.51,
    "return5Y": 3.1,
    "cagr3Y": 5.53,
    "returnInception": 64.6,
    "aumBillionVnd": 276.2,
    "stockPercent": 50.07,
    "bondPercent": 0,
    "cashPercent": 49.93,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "12/01/2018",
    "description": "Quỹ đầu tư vào các doanh nghiệp niêm yết hàng đầu, có hiệu quả kinh doanh tốt nhất nhằm mang lại sự tăng trưởng tài sản trong dài hạn.",
    "holdings": [
      {
        "symbol": "KDH",
        "name": "Nhà Khang Điền",
        "industry": "Bất động sản",
        "weight": 17.95,
        "assetType": "stock"
      },
      {
        "symbol": "PVS",
        "name": "Dịch vụ Kỹ thuật Dầu khí",
        "industry": "Khai khoáng",
        "weight": 4.68,
        "assetType": "stock"
      },
      {
        "symbol": "DXG",
        "name": "Đất Xanh",
        "industry": "Bất động sản",
        "weight": 4.44,
        "assetType": "stock"
      },
      {
        "symbol": "VNM",
        "name": "Vinamilk",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.35,
        "assetType": "stock"
      },
      {
        "symbol": "EIB",
        "name": "Eximbank",
        "industry": "Ngân hàng",
        "weight": 4.24,
        "assetType": "stock"
      },
      {
        "symbol": "VIB",
        "name": "VIBank",
        "industry": "Ngân hàng",
        "weight": 4.08,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.72,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 1.96,
        "assetType": "stock"
      },
      {
        "symbol": "CTD",
        "name": "Công ty Cổ phần Xây dựng Coteccons",
        "industry": "Xây dựng",
        "weight": 1.69,
        "assetType": "stock"
      },
      {
        "symbol": "HCM",
        "name": "Chứng khoán HSC",
        "industry": "Chứng khoán",
        "weight": 1.38,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Bất động sản",
        "weight": 22.39
      },
      {
        "industry": "Ngân hàng",
        "weight": 12.04
      },
      {
        "industry": "Khai khoáng",
        "weight": 5.24
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.35
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.96
      },
      {
        "industry": "Xây dựng",
        "weight": 1.69
      },
      {
        "industry": "Chứng khoán",
        "weight": 1.38
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1.03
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
    "nav": 18344.6,
    "navDate": "31/12/2026",
    "holdingsReportDate": "09/12/2026",
    "ytdReturn": 0,
    "return1M": -5.87,
    "return3M": -11.93,
    "return6M": -15.77,
    "return1Y": -17.25,
    "return3Y": 32.2,
    "return5Y": 14.98,
    "cagr3Y": 9.75,
    "returnInception": 83.45,
    "aumBillionVnd": 513.1,
    "stockPercent": 92.54,
    "bondPercent": 0,
    "cashPercent": 7.46,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 1000000,
    "managementFee": 1.75,
    "inceptionDate": "23/07/2019",
    "description": "Quỹ đầu tư vào các cổ phiếu niêm yết có tiềm năng tăng trưởng tốt, cổ phiếu của các công ty đứng đầu ngành nhằm gia tăng giá trị tài sản ròng trong dài hạn.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 12.43,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 10.56,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.67,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.27,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.83,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.59,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.52,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 4.42,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.87,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.71,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 33.17
      },
      {
        "industry": "Bất động sản",
        "weight": 21.4
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 10.56
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 7.2
      },
      {
        "industry": "Bán lẻ",
        "weight": 5.54
      },
      {
        "industry": "Chứng khoán",
        "weight": 4.29
      },
      {
        "industry": "Bán buôn",
        "weight": 2.56
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.33
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.85
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 1.61
      },
      {
        "industry": "Tiện ích",
        "weight": 0.83
      },
      {
        "industry": "Truyền thông",
        "weight": 0.76
      },
      {
        "industry": "Bảo hiểm",
        "weight": 0.45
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
    "nav": 35169.25,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -5.8,
    "return3M": -14.28,
    "return6M": -19.39,
    "return1Y": -19.99,
    "return3Y": 24.93,
    "return5Y": 20.3,
    "cagr3Y": 7.7,
    "returnInception": 251.69,
    "aumBillionVnd": 1524.3,
    "stockPercent": 95.3,
    "bondPercent": 0,
    "cashPercent": 4.7,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.9,
    "inceptionDate": "22/08/2014",
    "description": "Quỹ đầu tư chủ yếu vào cổ phiếu, sử dụng phân tích các chỉ số cơ bản để lựa chọn công ty đầu tư nhằm gia tăng tài sản của quỹ trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 9.49,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 6.32,
        "assetType": "stock"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.19,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.9,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 5.7,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.29,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 4.18,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 4.06,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.65,
        "assetType": "stock"
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 3.13,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 33.49
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 10.26
      },
      {
        "industry": "Bán lẻ",
        "weight": 7.39
      },
      {
        "industry": "Tiện ích",
        "weight": 6.6
      },
      {
        "industry": "Bất động sản",
        "weight": 6.17
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 5.7
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 5.64
      },
      {
        "industry": "Bảo hiểm",
        "weight": 3.13
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.92
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 2.67
      },
      {
        "industry": "Xây dựng",
        "weight": 2.57
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.22
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.05
      },
      {
        "industry": "Bán buôn",
        "weight": 2.02
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 1.49
      },
      {
        "industry": "Thiết bị điện",
        "weight": 0.95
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
    "nav": 16568.16,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.89,
    "return3M": 2.29,
    "return6M": 3.99,
    "return1Y": 7.96,
    "return3Y": 23.01,
    "return5Y": 44.93,
    "cagr3Y": 7.15,
    "returnInception": 65.68,
    "aumBillionVnd": 581.1,
    "stockPercent": 0,
    "bondPercent": 53.92,
    "cashPercent": 46.08,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.8,
    "inceptionDate": "09/08/2019",
    "description": "Quỹ đầu tư 100% tài sản vào các trái phiếu có chất lượng tín dụng tốt nhằm bảo toàn vốn ban đầu và mang lại thu nhập ổn định thường xuyên.",
    "holdings": [
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 13,
        "assetType": "bond"
      },
      {
        "symbol": "TNG124027",
        "name": "TNG124027",
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 10.29,
        "assetType": "bond"
      },
      {
        "symbol": "CTD126006",
        "name": "CTD126006",
        "industry": "Xây dựng",
        "weight": 9.94,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 6.86,
        "assetType": "bond"
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 5.46,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.47,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 2.05,
        "assetType": "bond"
      },
      {
        "symbol": "HDC12501",
        "name": "HDC12501",
        "industry": "Bất động sản",
        "weight": 1.69,
        "assetType": "bond"
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 0.75,
        "assetType": "bond"
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 0.42,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vcbf-tbf",
    "fmarketId": 31,
    "code": "VCBF-TBF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG CHIẾN LƯỢC VCBF",
    "category": "balanced",
    "issuer": "VIETCOMBANK FUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ ĐẦU TƯ CHỨNG KHOÁN VIETCOMBANK",
    "nav": 34665.89,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -3.13,
    "return3M": -8.36,
    "return6M": -10.9,
    "return1Y": -10,
    "return3Y": 25.53,
    "return5Y": 29.75,
    "cagr3Y": 7.87,
    "returnInception": 246.66,
    "aumBillionVnd": 776.2,
    "stockPercent": 59.68,
    "bondPercent": 18.07,
    "cashPercent": 22.25,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "24/12/2013",
    "description": "Quỹ phân bổ tài sản vào Cổ phiếu và Tài sản có thu nhập cố định tùy thuộc vào điều kiện thị trường . Mục tiêu là mang lại lợi nhuận dài hạn.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.52,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.01,
        "assetType": "stock"
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.89,
        "assetType": "bond"
      },
      {
        "symbol": "CTD126006",
        "name": "CTD126006",
        "industry": "Xây dựng",
        "weight": 3.86,
        "assetType": "bond"
      },
      {
        "symbol": "MSN",
        "name": "Tập đoàn Masan",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.61,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.4,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.13,
        "assetType": "stock"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.78,
        "assetType": "bond"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 2.52,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.5,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 19.31
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 12.92
      },
      {
        "industry": "Bất động sản",
        "weight": 8.97
      },
      {
        "industry": "Xây dựng",
        "weight": 5.39
      },
      {
        "industry": "Tiện ích",
        "weight": 5.26
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.51
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 3.5
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.13
      },
      {
        "industry": "Chứng khoán",
        "weight": 3.01
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.34
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.94
      },
      {
        "industry": "Bảo hiểm",
        "weight": 1.85
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.28
      },
      {
        "industry": "Bán buôn",
        "weight": 1.17
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 1.03
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 0.89
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.69
      },
      {
        "industry": "Thiết bị điện",
        "weight": 0.58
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
    "nav": 28468.88,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -7.11,
    "return3M": -11.87,
    "return6M": -17.27,
    "return1Y": -19.39,
    "return3Y": 13.83,
    "return5Y": 7.86,
    "cagr3Y": 4.41,
    "returnInception": 184.69,
    "aumBillionVnd": 1483.8,
    "stockPercent": 92.79,
    "bondPercent": 0,
    "cashPercent": 7.21,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "01/07/2014",
    "description": "Quỹ VEOF đầu tư vào cổ phiếu của những công ty đầu ngành trong những lĩnh vực đại diện nền kinh tế Việt Nam, có quy mô lớn hoặc lợi thế cạnh tranh khác biệt. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu mang lại lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ tập trung lựa chọn cổ phiếu của các doanh nghiệp có tiềm năng tăng trưởng cao đang được định giá thấp so với giá trị nội tại, ưu tiên cổ phiếu vốn hóa lớn và vừa của các công ty đầu ngành, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 7.71,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 6.73,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 5.6,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.54,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 5.07,
        "assetType": "stock"
      },
      {
        "symbol": "FRT",
        "name": "Bán lẻ FPT (Long Châu)",
        "industry": "Bán lẻ",
        "weight": 4.85,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.77,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.3,
        "assetType": "stock"
      },
      {
        "symbol": "PHR",
        "name": "Công ty Cổ phần Cao su Phước Hòa",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.97,
        "assetType": "stock"
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 3.65,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 28.58
      },
      {
        "industry": "Bán lẻ",
        "weight": 10.39
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 8.83
      },
      {
        "industry": "Bất động sản",
        "weight": 7.5
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 5.6
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 5.5
      },
      {
        "industry": "Xây dựng",
        "weight": 5.34
      },
      {
        "industry": "Tiện ích",
        "weight": 4.14
      },
      {
        "industry": "Thiết bị điện",
        "weight": 3.65
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.99
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.89
      },
      {
        "industry": "Bán buôn",
        "weight": 2.33
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 2.1
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 1.96
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 0.99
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
    "nav": 27600.8,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": 0.94,
    "return3M": 2.39,
    "return6M": 4.62,
    "return1Y": 8.14,
    "return3Y": 23.86,
    "return5Y": 44.48,
    "cagr3Y": 7.39,
    "returnInception": 176.01,
    "aumBillionVnd": 1207.3,
    "stockPercent": 0,
    "bondPercent": 81.36,
    "cashPercent": 18.64,
    "otherPercent": 0,
    "riskLevel": "Thấp - Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 0.95,
    "inceptionDate": "01/04/2013",
    "description": "Quỹ VFF đầu tư vào các công cụ có thu nhập cố định như trái phiếu doanh nghiệp, chứng chỉ tiền gửi, tiền gửi. Thông qua xây dựng danh mục đa dạng chất lượng cao trên nền tảng kỷ luật quản trị rủi ro nghiêm ngặt, Quỹ hướng tới lợi nhuận bền vững. Quỹ tập trung phân bổ vào các tổ chức phát hành có nền tảng tài chính vững mạnh và dòng tiền ổn định, mọi tài sản đều phải vượt qua quy trình thẩm định nghiêm ngặt và đạt điểm tín nhiệm cao theo hệ thống xếp hạng nội bộ của VinaCapital nhằm đảm bảo chất lượng tín dụng tối ưu và bảo toàn vốn. Quỹ kết hợp phân tích định lượng và định tính cùng nguyên tắc đa dạng hóa nhiều ngành nghề để tối ưu hóa tỷ suất sinh lời trên mỗi đơn vị rủi ro, duy trì lợi nhuận ổn định dài hạn và thanh khoản hợp lý, chủ động ứng phó trước biến động thị trường.",
    "holdings": [
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 12.39,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 12.09,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 9.89,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 9.44,
        "assetType": "bond"
      },
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 8.85,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 8.22,
        "assetType": "bond"
      },
      {
        "symbol": "SBT426026",
        "name": "SBT426026",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 8.2,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125004",
        "name": "DSE125004",
        "industry": "Chứng khoán",
        "weight": 3.7,
        "assetType": "bond"
      },
      {
        "symbol": "HDC12501",
        "name": "HDC12501",
        "industry": "Bất động sản",
        "weight": 3.04,
        "assetType": "bond"
      },
      {
        "symbol": "HDC425001",
        "name": "HDC425001",
        "industry": "Bất động sản",
        "weight": 3.02,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "vibf",
    "fmarketId": 22,
    "code": "VIBF",
    "name": "QUỸ ĐẦU TƯ CÂN BẰNG GẮN KẾT VINACAPITAL",
    "category": "balanced",
    "issuer": "VINACAPITAL",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ VINACAPITAL",
    "nav": 17784.06,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -3.59,
    "return3M": -7.11,
    "return6M": -10.34,
    "return1Y": -10.24,
    "return3Y": 17.46,
    "return5Y": 17.41,
    "cagr3Y": 5.51,
    "returnInception": 77.84,
    "aumBillionVnd": 1153.8,
    "stockPercent": 48.28,
    "bondPercent": 36.95,
    "cashPercent": 14.77,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "02/07/2019",
    "description": "Quỹ VIBF đầu tư vào cổ phiếu và các tài sản có thu nhập cố định. Thông qua chiến lược phân bổ linh hoạt kết hợp sự ổn định từ công cụ thu nhập cố định với tiềm năng tăng trưởng từ danh mục cổ phiếu trên nền tảng kỷ luật quản trị rủi ro nghiêm ngặt, Quỹ hướng tới mục tiêu tối ưu hóa lợi nhuận. Quỹ phân bổ linh hoạt giữa cổ phiếu và trái phiếu tùy theo điều kiện thị trường nhằm tối đa hóa lợi nhuận trên một đơn vị rủi ro. Danh mục cổ phiếu áp dụng chiến lược chủ động tăng trưởng với mức định giá hợp lý, ưu tiên doanh nghiệp có lợi thế cạnh tranh rõ rệt, khả năng gia tăng thị phần và đội ngũ lãnh đạo có năng lực quản trị tốt, minh bạch. Danh mục thu nhập cố định tập trung vào trái phiếu doanh nghiệp, chứng chỉ tiền gửi và các công cụ khác được thẩm định nghiêm ngặt qua Hệ thống xếp hạng tín nhiệm nội bộ của VinaCapital nhằm đảm bảo chất lượng tín dụng cao, giảm biến động và gia tăng hiệu quả danh mục.",
    "holdings": [
      {
        "symbol": "MSN123010",
        "name": "MSN123010",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 14.58,
        "assetType": "bond"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.73,
        "assetType": "stock"
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 4.21,
        "assetType": "bond"
      },
      {
        "symbol": "NLG12501",
        "name": "NLG12501",
        "industry": "Bất động sản",
        "weight": 4.2,
        "assetType": "bond"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.88,
        "assetType": "stock"
      },
      {
        "symbol": "HDC12502",
        "name": "HDC12502",
        "industry": "Bất động sản",
        "weight": 3.86,
        "assetType": "bond"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.58,
        "assetType": "stock"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 2.97,
        "assetType": "bond"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 2.91,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 2.76,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 21.86
      },
      {
        "industry": "Bất động sản",
        "weight": 17.27
      },
      {
        "industry": "Ngân hàng",
        "weight": 15.59
      },
      {
        "industry": "Chứng khoán",
        "weight": 6.03
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 4.44
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.88
      },
      {
        "industry": "Bán buôn",
        "weight": 3.87
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.86
      },
      {
        "industry": "Bán lẻ",
        "weight": 2.91
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 1.83
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1.74
      },
      {
        "industry": "Khai khoáng",
        "weight": 1.11
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 0.64
      },
      {
        "industry": "Tiện ích",
        "weight": 0.17
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 0.04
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
    "nav": 27496.35,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -5.6,
    "return3M": -12.48,
    "return6M": -17.59,
    "return1Y": -18.09,
    "return3Y": 6.75,
    "return5Y": 5.67,
    "cagr3Y": 2.2,
    "returnInception": 174.96,
    "aumBillionVnd": 2137.4,
    "stockPercent": 89.31,
    "bondPercent": 0,
    "cashPercent": 10.69,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.75,
    "inceptionDate": "18/04/2017",
    "description": "Quỹ VESAF đầu tư vào cổ phiếu của những doanh nghiệp có nền tảng vững chắc và những công ty chưa được thị trường đánh giá hợp lý. Thông qua chiến lược quản lý chủ động và xây dựng danh mục đầu tư một cách kỷ luật, Quỹ hướng tới mục tiêu mang lại lợi nhuận vượt trội trong trung và dài hạn cho nhà đầu tư, đồng thời tối ưu hóa mối tương quan giữa lợi nhuận và rủi ro. Quỹ tập trung lựa chọn hai nhóm chính: (1) cổ phiếu của các doanh nghiệp có nền tảng vững chắc, khả năng tăng trưởng kép cao trong nhiều năm và đang giao dịch ở mức định giá hợp lý; (2) cổ phiếu chưa được thị trường chú ý nhưng có nhiều chất xúc tác gia tăng giá trị doanh nghiệp, điều chỉnh tỷ trọng ngành nghề và cổ phiếu phù hợp với từng chu kỳ kinh tế dưới quy trình kiểm soát rủi ro kỷ luật.",
    "holdings": [
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 6.9,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 6.86,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 6.85,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 5.41,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 5.36,
        "assetType": "stock"
      },
      {
        "symbol": "BVH",
        "name": "Tập đoàn Bảo Việt",
        "industry": "Bảo hiểm",
        "weight": 4.68,
        "assetType": "stock"
      },
      {
        "symbol": "VRE",
        "name": "Vincom Retail",
        "industry": "Bất động sản",
        "weight": 4.42,
        "assetType": "stock"
      },
      {
        "symbol": "CTR",
        "name": "Công trình Viettel",
        "industry": "Công nghệ và thông tin",
        "weight": 4.33,
        "assetType": "stock"
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 4.32,
        "assetType": "stock"
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 4.3,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 29.59
      },
      {
        "industry": "Bán lẻ",
        "weight": 9.82
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 9.01
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 6.62
      },
      {
        "industry": "Bất động sản",
        "weight": 5.61
      },
      {
        "industry": "Bảo hiểm",
        "weight": 4.68
      },
      {
        "industry": "Tiện ích",
        "weight": 4.32
      },
      {
        "industry": "Thiết bị điện",
        "weight": 4.3
      },
      {
        "industry": "Chứng khoán",
        "weight": 4.27
      },
      {
        "industry": "Chế biến thủy sản",
        "weight": 2.9
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.4
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 2.37
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.3
      },
      {
        "industry": "Dịch vụ viễn thông",
        "weight": 1.12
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
    "nav": 31330.57,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.89,
    "return3M": 2.35,
    "return6M": 4.55,
    "return1Y": 8.07,
    "return3Y": 23.56,
    "return5Y": 40.69,
    "cagr3Y": 7.31,
    "returnInception": 213.31,
    "aumBillionVnd": 883.7,
    "stockPercent": 0,
    "bondPercent": 71.72,
    "cashPercent": 28.28,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 1.2,
    "inceptionDate": "10/06/2013",
    "description": "Quỹ DCBF đầu tư vào trái phiếu chính phủ, trái phiếu doanh nghiệp và các công cụ tiền tệ khác để tạo ra thu nhập ổn định.",
    "holdings": [
      {
        "symbol": "VPI124001",
        "name": "VPI124001",
        "industry": "Bất động sản",
        "weight": 14.91,
        "assetType": "bond"
      },
      {
        "symbol": "DSE125018",
        "name": "DSE125018",
        "industry": "Chứng khoán",
        "weight": 11.14,
        "assetType": "bond"
      },
      {
        "symbol": "BAF126003",
        "name": "BAF126003",
        "industry": "Nông - Lâm - Ngư",
        "weight": 11.11,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123008",
        "name": "MSN123008",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 10.65,
        "assetType": "bond"
      },
      {
        "symbol": "CIIL12601",
        "name": "CIIL12601",
        "industry": "Xây dựng",
        "weight": 7.79,
        "assetType": "bond"
      },
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 6.16,
        "assetType": "bond"
      },
      {
        "symbol": "VHM12612",
        "name": "VHM12612",
        "industry": "Bất động sản",
        "weight": 5.5,
        "assetType": "bond"
      },
      {
        "symbol": "KBCL12601 bond",
        "name": "KBCL12601 bond",
        "industry": "Bất động sản",
        "weight": 4.45,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "dcde",
    "fmarketId": 25,
    "code": "DCDE",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU TẬP TRUNG CỔ TỨC DC",
    "category": "equity",
    "issuer": "DCVFM",
    "issuerFullName": "CÔNG TY CỔ PHẦN QUẢN LÝ QUỸ DRAGON CAPITAL VIỆT NAM",
    "nav": 22147.83,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": -4.83,
    "return3M": -10.53,
    "return6M": -16.18,
    "return1Y": -22.44,
    "return3Y": 5.86,
    "return5Y": -10.9,
    "cagr3Y": 1.92,
    "returnInception": 167.48,
    "aumBillionVnd": 809.8,
    "stockPercent": 71.9,
    "bondPercent": 0,
    "cashPercent": 28.1,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.93,
    "inceptionDate": "28/02/2008",
    "description": "Quỹ DCDE ưu tiên lựa chọn các doanh nghiệp có mức chi trả cổ tức tăng trưởng đều đặn vào danh mục.",
    "holdings": [
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.39,
        "assetType": "stock"
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 4.06,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.99,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.75,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.63,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 3.57,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.45,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.44,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.31,
        "assetType": "stock"
      },
      {
        "symbol": "IDC",
        "name": "Tổng Công ty IDICO",
        "industry": "Tiện ích",
        "weight": 2.94,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 26.55
      },
      {
        "industry": "Bán lẻ",
        "weight": 7.61
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.95
      },
      {
        "industry": "Tiện ích",
        "weight": 5.6
      },
      {
        "industry": "Bất động sản",
        "weight": 5.04
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.45
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.44
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 3.3
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 3.26
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 2.16
      },
      {
        "industry": "Chứng khoán",
        "weight": 2.06
      },
      {
        "industry": "Thiết bị điện",
        "weight": 1.31
      },
      {
        "industry": "Xây dựng",
        "weight": 0.8
      },
      {
        "industry": "Sản xuất Thiết bị, máy móc",
        "weight": 0.47
      },
      {
        "industry": "Bảo hiểm",
        "weight": 0.43
      },
      {
        "industry": "Bán buôn",
        "weight": 0.41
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
    "nav": 82961.33,
    "navDate": "31/12/2026",
    "holdingsReportDate": "04/12/2026",
    "ytdReturn": 0,
    "return1M": -4.78,
    "return3M": -11.77,
    "return6M": -17.49,
    "return1Y": -22.56,
    "return3Y": 26.45,
    "return5Y": 6.18,
    "cagr3Y": 8.14,
    "returnInception": 729.61,
    "aumBillionVnd": 5393.2,
    "stockPercent": 81.8,
    "bondPercent": 3.05,
    "cashPercent": 15.15,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.95,
    "inceptionDate": "20/05/2004",
    "description": "DCDS là quỹ cổ phiếu có danh mục gồm cổ phiếu tăng trưởng và các tài sản tài chính đa dạng nhằm hướng đến lợi nhuận vượt trội và linh hoạt thích ứng thị trường.",
    "holdings": [
      {
        "symbol": "VIC",
        "name": "Tập đoàn Vingroup",
        "industry": "Bất động sản",
        "weight": 12.36,
        "assetType": "stock"
      },
      {
        "symbol": "BID",
        "name": "BIDV",
        "industry": "Ngân hàng",
        "weight": 6.64,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5.76,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.89,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 4.55,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 3.99,
        "assetType": "stock"
      },
      {
        "symbol": "VHM",
        "name": "CTCP Vinhomes",
        "industry": "Bất động sản",
        "weight": 3.72,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 3.55,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.54,
        "assetType": "stock"
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.37,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 28.84
      },
      {
        "industry": "Bất động sản",
        "weight": 20.29
      },
      {
        "industry": "Bán lẻ",
        "weight": 9.13
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.62
      },
      {
        "industry": "Xây dựng",
        "weight": 3.81
      },
      {
        "industry": "Chứng khoán",
        "weight": 3.14
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.08
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 2.74
      },
      {
        "industry": "Tiện ích",
        "weight": 2.69
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 1.46
      },
      {
        "industry": "Bán buôn",
        "weight": 1.06
      },
      {
        "industry": "Bảo hiểm",
        "weight": 1.03
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 0.96
      },
      {
        "industry": "Khai khoáng",
        "weight": 0.75
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 0.29
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 0.28
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.26
      },
      {
        "industry": "Dịch vụ viễn thông",
        "weight": 0.21
      },
      {
        "industry": "Thiết bị điện",
        "weight": 0.1
      },
      {
        "industry": "Sản xuất Thiết bị, máy móc",
        "weight": 0.1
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
    "nav": 18528,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -4.06,
    "return3M": -11.02,
    "return6M": -17.96,
    "return1Y": -18.48,
    "return3Y": 9.17,
    "return5Y": 7.85,
    "cagr3Y": 2.97,
    "returnInception": 85.28,
    "aumBillionVnd": 161.4,
    "stockPercent": 86.21,
    "bondPercent": 0,
    "cashPercent": 13.79,
    "otherPercent": 0,
    "riskLevel": "Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "29/12/2016",
    "description": "Quỹ hướng tới mục tiêu tạo ra lợi nhuận có tính chất bền vững và dài hạn cho nhà đầu tư thông qua việc khai thác hiệu quả cơ hội đầu tư vào các doanh nghiệp có nền tảng hoạt động tốt và triển vọng phát triển tại Việt Nam.",
    "holdings": [
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 8.72,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 8.1,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 7.74,
        "assetType": "stock"
      },
      {
        "symbol": "QTP",
        "name": "Công ty Cổ phần Nhiệt điện Quảng Ninh",
        "industry": "Tiện ích",
        "weight": 6.24,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 5.85,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 5,
        "assetType": "stock"
      },
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 4.91,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 4.82,
        "assetType": "stock"
      },
      {
        "symbol": "REE",
        "name": "Cơ Điện Lạnh",
        "industry": "Thiết bị điện",
        "weight": 4.79,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 4.61,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 36.22
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 8.1
      },
      {
        "industry": "Bất động sản",
        "weight": 7.32
      },
      {
        "industry": "Tiện ích",
        "weight": 6.24
      },
      {
        "industry": "Bán lẻ",
        "weight": 5
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 4.91
      },
      {
        "industry": "Thiết bị điện",
        "weight": 4.79
      },
      {
        "industry": "Xây dựng",
        "weight": 4.14
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.34
      },
      {
        "industry": "Sản xuất Thiết bị, máy móc",
        "weight": 3.25
      },
      {
        "industry": "Sản xuất Hàng gia dụng",
        "weight": 2.04
      },
      {
        "industry": "Sản xuất Phụ trợ",
        "weight": 0.89
      }
    ]
  },
  {
    "id": "bvbf",
    "fmarketId": 13,
    "code": "BVBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU BẢO VIỆT",
    "category": "bond",
    "issuer": "BAOVIETFUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ BẢO VIỆT",
    "nav": 23295,
    "navDate": "30/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": 1.15,
    "return3M": 2.58,
    "return6M": 4.64,
    "return1Y": 6.77,
    "return3Y": 21.09,
    "return5Y": 36.14,
    "cagr3Y": 6.59,
    "returnInception": 142.95,
    "aumBillionVnd": 177.3,
    "stockPercent": 0,
    "bondPercent": 29.85,
    "cashPercent": 70.15,
    "otherPercent": 0,
    "riskLevel": "Thấp",
    "buyMinVnd": 100000,
    "managementFee": 0.75,
    "inceptionDate": "20/05/2016",
    "description": "Là sản phẩm đầu tư trong lĩnh vực Trái phiếu, phục vụ nhà đầu tư đại chúng, hướng tới mục tiêu tối ưu hóa lợi nhuận cho nhà đầu tư trên cơ sở tận dụng hiệu quả các cơ hội đầu tư lãi suất cố định.",
    "holdings": [
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 11.57,
        "assetType": "bond"
      },
      {
        "symbol": "SHB125010",
        "name": "SHB125010",
        "industry": "Ngân hàng",
        "weight": 9.16,
        "assetType": "bond"
      },
      {
        "symbol": "NAB125004",
        "name": "NAB125004",
        "industry": "Ngân hàng",
        "weight": 9.12,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "bvfed",
    "fmarketId": 12,
    "code": "BVFED",
    "name": "QUỸ ĐẦU TƯ CỔ PHIẾU NĂNG ĐỘNG BẢO VIỆT",
    "category": "equity",
    "issuer": "BAOVIETFUND",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ BẢO VIỆT",
    "nav": 26109,
    "navDate": "31/12/2026",
    "holdingsReportDate": "08/12/2026",
    "ytdReturn": 0,
    "return1M": -5.22,
    "return3M": -12.64,
    "return6M": -16.35,
    "return1Y": -15.88,
    "return3Y": 35.75,
    "return5Y": 13.3,
    "cagr3Y": 10.73,
    "returnInception": 161.09,
    "aumBillionVnd": 270.4,
    "stockPercent": 89.89,
    "bondPercent": 0,
    "cashPercent": 10.11,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "08/01/2014",
    "description": "Là sản phẩm đầu tư vào rổ cổ phiếu VN30 gồm những cổ phiếu lớn, đầu ngành và có chất lượng tốt nhất. Mục tiêu của quỹ là tối đa hóa lợi nhuận dài hạn cho nhà đầu tư\ntrên cơ sở kết hợp giữa tăng trưởng vốn đầu tư và các dòng thu nhập từ tài sản đầu tư.",
    "holdings": [
      {
        "symbol": "HPG",
        "name": "Tập đoàn Hòa Phát",
        "industry": "Vật liệu xây dựng",
        "weight": 9.68,
        "assetType": "stock"
      },
      {
        "symbol": "VPB",
        "name": "VPBank",
        "industry": "Ngân hàng",
        "weight": 6.35,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 6.19,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 5.98,
        "assetType": "stock"
      },
      {
        "symbol": "ACB",
        "name": "Ngân hàng Á Châu",
        "industry": "Ngân hàng",
        "weight": 5.8,
        "assetType": "stock"
      },
      {
        "symbol": "FPT",
        "name": "Tập đoàn FPT",
        "industry": "Công nghệ và thông tin",
        "weight": 5.22,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.68,
        "assetType": "stock"
      },
      {
        "symbol": "SHB",
        "name": "SHB",
        "industry": "Ngân hàng",
        "weight": 4.55,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.09,
        "assetType": "stock"
      },
      {
        "symbol": "LPB",
        "name": "LPBank",
        "industry": "Ngân hàng",
        "weight": 3.09,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 48.8
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 9.68
      },
      {
        "industry": "Bất động sản",
        "weight": 6.07
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 5.73
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 5.22
      },
      {
        "industry": "Chứng khoán",
        "weight": 5
      },
      {
        "industry": "Bán lẻ",
        "weight": 4.09
      },
      {
        "industry": "Tiện ích",
        "weight": 2.66
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 1.07
      },
      {
        "industry": "Sản xuất",
        "weight": 0.96
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 0.32
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 0.29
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
    "nav": 14230.46,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": -5.6,
    "return3M": -14.41,
    "return6M": -17.33,
    "return1Y": -19.38,
    "return3Y": 3.52,
    "return5Y": -12.74,
    "cagr3Y": 1.16,
    "returnInception": 42.3,
    "aumBillionVnd": 156.8,
    "stockPercent": 79.65,
    "bondPercent": 0,
    "cashPercent": 20.35,
    "otherPercent": 0,
    "riskLevel": "Trung bình-Cao",
    "buyMinVnd": 100000,
    "managementFee": 1.5,
    "inceptionDate": "03/01/2019",
    "description": "Quỹ đầu tư vào danh mục cổ phiếu niêm yết trên TTCK VN một cách chủ động và linh hoạt, nhằm tăng trưởng tài sản cao hơn mức tăng của Thị trường trong dài hạn.",
    "holdings": [
      {
        "symbol": "SAB",
        "name": "Sabeco",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 4.84,
        "assetType": "stock"
      },
      {
        "symbol": "GMD",
        "name": "Gemadept",
        "industry": "Vận tải - Kho bãi",
        "weight": 4.54,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 4.23,
        "assetType": "stock"
      },
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 4.01,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.94,
        "assetType": "stock"
      },
      {
        "symbol": "NT2",
        "name": "Công ty Cổ phần Điện lực Dầu khí Nhơn Trạch 2",
        "industry": "Tiện ích",
        "weight": 3.7,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 3.41,
        "assetType": "stock"
      },
      {
        "symbol": "BMP",
        "name": "Nhựa Bình Minh",
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 3.41,
        "assetType": "stock"
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 3.31,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 3.29,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 26.51
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 10.33
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 7.35
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 6.5
      },
      {
        "industry": "Tiện ích",
        "weight": 6.41
      },
      {
        "industry": "Bán lẻ",
        "weight": 5.31
      },
      {
        "industry": "Khai khoáng",
        "weight": 4.14
      },
      {
        "industry": "Chứng khoán",
        "weight": 4.06
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 3.12
      },
      {
        "industry": "Sản xuất",
        "weight": 2.9
      },
      {
        "industry": "Xây dựng",
        "weight": 1.02
      },
      {
        "industry": "Bảo hiểm",
        "weight": 0.94
      },
      {
        "industry": "Dịch vụ lưu trú, ăn uống, giải trí",
        "weight": 0.59
      },
      {
        "industry": "Bất động sản",
        "weight": 0.43
      },
      {
        "industry": "Công nghệ và thông tin",
        "weight": 0.04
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
    "nav": 12554.69,
    "navDate": "31/12/2026",
    "holdingsReportDate": "05/12/2026",
    "ytdReturn": 0,
    "return1M": 0.91,
    "return3M": 1.38,
    "return6M": 3.55,
    "return1Y": 5.27,
    "return3Y": 13.95,
    "return5Y": 24.23,
    "cagr3Y": 4.45,
    "returnInception": 25.55,
    "aumBillionVnd": 88.6,
    "stockPercent": 0,
    "bondPercent": 29.25,
    "cashPercent": 70.75,
    "otherPercent": 0,
    "riskLevel": "Thấp - Trung bình",
    "buyMinVnd": 100000,
    "managementFee": 0.9,
    "inceptionDate": "04/02/2021",
    "description": "Quỹ đầu tư vào các tài sản có thu nhập cố định có chất lượng tín dụng tốt hướng tới mục tiêu tăng trưởng bền vững trong trung và dài hạn.",
    "holdings": [
      {
        "symbol": "HDB125011",
        "name": "HDB125011",
        "industry": "Ngân hàng",
        "weight": 12.61,
        "assetType": "bond"
      },
      {
        "symbol": "VBA123036",
        "name": "VBA123036",
        "industry": "Ngân hàng",
        "weight": 10.09,
        "assetType": "bond"
      },
      {
        "symbol": "VBA124019",
        "name": "VBA124019",
        "industry": "Ngân hàng",
        "weight": 6.32,
        "assetType": "bond"
      },
      {
        "symbol": "CTG123019",
        "name": "CTG123019",
        "industry": "Ngân hàng",
        "weight": 0.22,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "ssibf",
    "fmarketId": 8,
    "code": "SSIBF",
    "name": "QUỸ ĐẦU TƯ TRÁI PHIẾU SSI",
    "category": "bond",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 17367.38,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": 0.65,
    "return3M": 1.57,
    "return6M": 2.88,
    "return1Y": 5.33,
    "return3Y": 17.87,
    "return5Y": 34.16,
    "cagr3Y": 5.63,
    "returnInception": 73.67,
    "aumBillionVnd": 80.9,
    "stockPercent": 0,
    "bondPercent": 34.61,
    "cashPercent": 10.09,
    "otherPercent": 55.3,
    "riskLevel": "Thấp",
    "buyMinVnd": 10000,
    "managementFee": 1,
    "inceptionDate": "30/08/2017",
    "description": "Mục tiêu đầu tư của Quỹ là tối ưu hóa lợi nhuận cho Nhà Đầu Tư trên cơ sở tận dụng hiệu quả các cơ hội đầu tư vào các công cụ có thu nhập cố định.",
    "holdings": [
      {
        "symbol": "MSN123009",
        "name": "MSN123009",
        "industry": "Thực phẩm - Đồ uống",
        "weight": 17.47,
        "assetType": "bond"
      },
      {
        "symbol": "BCM12406",
        "name": "BCM12406",
        "industry": "Bất động sản",
        "weight": 17.14,
        "assetType": "bond"
      }
    ],
    "industries": []
  },
  {
    "id": "ssisca",
    "fmarketId": 11,
    "code": "SSISCA",
    "name": "QUỸ ĐẦU TƯ LỢI THẾ CẠNH TRANH BỀN VỮNG SSI",
    "category": "equity",
    "issuer": "SSIAM",
    "issuerFullName": "CÔNG TY TNHH QUẢN LÝ QUỸ SSI",
    "nav": 37243.71,
    "navDate": "31/12/2026",
    "holdingsReportDate": "07/12/2026",
    "ytdReturn": 0,
    "return1M": -4.91,
    "return3M": -9.72,
    "return6M": -15.03,
    "return1Y": -18.26,
    "return3Y": 21.82,
    "return5Y": 16.82,
    "cagr3Y": 6.8,
    "returnInception": 272.44,
    "aumBillionVnd": 1199.1,
    "stockPercent": 62.18,
    "bondPercent": 4.97,
    "cashPercent": 32.85,
    "otherPercent": 0,
    "riskLevel": "Trung bình",
    "buyMinVnd": 10000,
    "managementFee": 1.75,
    "inceptionDate": "26/09/2014",
    "description": "Quỹ tăng trưởng NAV thông qua việc chủ động và linh hoạt đầu tư vào cổ phiếu của các công ty có lợi thế cạnh trạnh bền vững và các tài sản có thu nhập cố định.",
    "holdings": [
      {
        "symbol": "TCB",
        "name": "Techcombank",
        "industry": "Ngân hàng",
        "weight": 6.92,
        "assetType": "stock"
      },
      {
        "symbol": "MWG",
        "name": "Thế Giới Di Động",
        "industry": "Bán lẻ",
        "weight": 6.64,
        "assetType": "stock"
      },
      {
        "symbol": "HDB",
        "name": "HDBank",
        "industry": "Ngân hàng",
        "weight": 6.49,
        "assetType": "stock"
      },
      {
        "symbol": "TCX",
        "name": "Công ty Cổ phần Chứng khoán Kỹ Thương",
        "industry": "Chứng khoán",
        "weight": 4.11,
        "assetType": "stock"
      },
      {
        "symbol": "MBB",
        "name": "Ngân hàng Quân Đội",
        "industry": "Ngân hàng",
        "weight": 4.06,
        "assetType": "stock"
      },
      {
        "symbol": "CTG",
        "name": "VietinBank",
        "industry": "Ngân hàng",
        "weight": 3.91,
        "assetType": "stock"
      },
      {
        "symbol": "VCB",
        "name": "Vietcombank",
        "industry": "Ngân hàng",
        "weight": 3.49,
        "assetType": "stock"
      },
      {
        "symbol": "CTD",
        "name": "Công ty Cổ phần Xây dựng Coteccons",
        "industry": "Xây dựng",
        "weight": 2.96,
        "assetType": "stock"
      },
      {
        "symbol": "PHP",
        "name": "Công ty Cổ phần Cảng Hải Phòng",
        "industry": "Vận tải - Kho bãi",
        "weight": 2.86,
        "assetType": "stock"
      },
      {
        "symbol": "STB",
        "name": "Sacombank",
        "industry": "Ngân hàng",
        "weight": 2.85,
        "assetType": "stock"
      }
    ],
    "industries": [
      {
        "industry": "Ngân hàng",
        "weight": 29.65
      },
      {
        "industry": "Bất động sản",
        "weight": 7.64
      },
      {
        "industry": "Bán lẻ",
        "weight": 6.64
      },
      {
        "industry": "Vận tải - Kho bãi",
        "weight": 4.81
      },
      {
        "industry": "Chứng khoán",
        "weight": 4.11
      },
      {
        "industry": "Thực phẩm - Đồ uống",
        "weight": 3.65
      },
      {
        "industry": "Xây dựng",
        "weight": 2.96
      },
      {
        "industry": "Sản xuất Nhựa - Hóa chất",
        "weight": 2.74
      },
      {
        "industry": "Vật liệu xây dựng",
        "weight": 2.66
      },
      {
        "industry": "Khai khoáng",
        "weight": 2.27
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
