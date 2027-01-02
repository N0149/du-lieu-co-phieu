export type CommodityCategory =
  | 'energy'
  | 'steel'
  | 'chemicals_plastics'
  | 'metals'
  | 'agri'
  | 'livestock_textile'
  | 'freight'

export interface CommodityCategoryMeta {
  id: CommodityCategory
  label: string
  shortLabel: string
  description: string
  accentClass: string
}

export const COMMODITY_CATEGORIES: CommodityCategoryMeta[] = [
  {
    id: 'energy',
    label: 'Năng lượng & Dầu khí',
    shortLabel: 'Năng lượng',
    description: 'Dầu Brent, WTI, Khí tự nhiên, Xăng & Diesel — tác động trực tiếp nhóm Dầu khí, Điện khí, Hàng không',
    accentClass: 'text-orange-400 bg-orange-500/10 border-orange-500/25',
  },
  {
    id: 'steel',
    label: 'Thép, Than cốc & Quặng sắt',
    shortLabel: 'Thép & VLXD',
    description: 'Thép HRC Mỹ & Trung Quốc, Thép thanh SHFE, Than luyện cốc, Quặng sắt SGX/DCE, Gỗ xẻ — chu kỳ HPG, HSG, NKG, PTB',
    accentClass: 'text-sky-400 bg-sky-500/10 border-sky-500/25',
  },
  {
    id: 'chemicals_plastics',
    label: 'Phân bón, Hóa chất & Nhựa',
    shortLabel: 'Phân bón & Nhựa',
    description: 'Phân đạm Urea, Xút NaOH, Hạt nhựa PVC & PP — động lực trực tiếp của DPM, DCM, CSV, DGC, BMP, NTP, AAA',
    accentClass: 'text-violet-400 bg-violet-500/10 border-violet-500/25',
  },
  {
    id: 'metals',
    label: 'Kim loại Quý & Công nghiệp',
    shortLabel: 'Kim loại',
    description: 'Vàng, Bạc, Đồng, Nhôm, Kẽm, Thiếc, Niken, Bạch kim — nhóm Trang sức, Khoáng sản, Tôn mạ & Dây cáp điện',
    accentClass: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
  },
  {
    id: 'agri',
    label: 'Nông sản, Sữa & Thức ăn Chăn nuôi',
    shortLabel: 'Nông sản & Sữa',
    description: 'Đường, Cà phê, Ca cao, Gạo, Dầu cọ, Sữa bột, Ngô, Đậu tương, Khô đậu tương — mía đường, sữa, dầu ăn & TACN',
    accentClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  },
  {
    id: 'livestock_textile',
    label: 'Chăn nuôi, Dệt may (Sợi) & Cao su',
    shortLabel: 'Sợi, Chăn nuôi & Cao su',
    description: 'Sợi Cotton, Sợi Polyester, PTA, Bông, Heo hơi CME & TQ, Cao su SHFE — STK, TNG, MSH, DBC, BAF, GVR, PHR',
    accentClass: 'text-pink-400 bg-pink-500/10 border-pink-500/25',
  },
  {
    id: 'freight',
    label: 'Cước Vận Tải Biển',
    shortLabel: 'Vận tải biển',
    description: 'Cước Container WCI, Hàng rời BDI, Tàu dầu BDTI/BCTI — biên lợi nhuận HAH, VOS, PVT, GMD',
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
  },
]

export interface CommodityDefinition {
  id: string
  symbol: string
  aliases?: string[]
  nameVi: string
  nameEn: string
  category: CommodityCategory
  unit: string
  exchange: string
  sourceType: 'yahoo' | 'eastmoney' | '24hmoney' | 'freight'
  sourceKey: string
  frequency?: 'daily' | 'weekly'
  beneficiaryStocks: string[]
  costPressureStocks: string[]
  impactNote: string
  featuredOnMarket?: boolean
}

export const COMMODITY_DEFINITIONS: CommodityDefinition[] = [
  // ── 1. NĂNG LƯỢNG & DẦU KHÍ (5) ──
  {
    id: 'brent',
    symbol: 'BZ=F',
    aliases: ['BRENT', 'Brent Oil'],
    nameVi: 'Dầu thô Brent',
    nameEn: 'Brent Crude Oil',
    category: 'energy',
    unit: 'USD/Thùng',
    exchange: 'ICE',
    sourceType: 'yahoo',
    sourceKey: 'BZ=F',
    beneficiaryStocks: ['PVD', 'PVS', 'GAS', 'BSR', 'PLX', 'OIL'],
    costPressureStocks: ['HVN', 'VJC', 'HAH', 'GMD', 'DPM', 'DCM'],
    impactNote: 'Chuẩn định giá dầu toàn cầu; tăng mạnh hỗ trợ giàn khoan, lọc dầu nhưng tăng chi phí nhiên liệu vận tải & đạm.',
    featuredOnMarket: true,
  },
  {
    id: 'wti',
    symbol: 'CL=F',
    aliases: ['CRUDE_OIL_WTI', 'WTI Crude Oil'],
    nameVi: 'Dầu thô WTI',
    nameEn: 'WTI Crude Oil',
    category: 'energy',
    unit: 'USD/Thùng',
    exchange: 'NYMEX',
    sourceType: 'yahoo',
    sourceKey: 'CL=F',
    beneficiaryStocks: ['PVD', 'PVS', 'GAS', 'BSR', 'PVC'],
    costPressureStocks: ['HVN', 'VJC', 'VOS'],
    impactNote: 'Dầu chuẩn Mỹ, phản ánh nhanh cung cầu năng lượng Bắc Mỹ và kỳ vọng tăng trưởng công nghiệp.',
    featuredOnMarket: true,
  },
  {
    id: 'natgas',
    symbol: 'NG=F',
    aliases: ['NATURAL_GAS', 'Natural gas'],
    nameVi: 'Khí tự nhiên',
    nameEn: 'Natural Gas',
    category: 'energy',
    unit: 'USD/MMBtu',
    exchange: 'NYMEX',
    sourceType: 'yahoo',
    sourceKey: 'NG=F',
    beneficiaryStocks: ['GAS', 'CNG', 'PGD'],
    costPressureStocks: ['DPM', 'DCM', 'POW', 'NT2'],
    impactNote: 'Khí đầu vào quyết định trực tiếp giá thành sản xuất phân đạm (DPM, DCM) và nhiệt điện khí (POW, NT2).',
    featuredOnMarket: true,
  },
  {
    id: 'gasoline',
    symbol: 'RB=F',
    aliases: ['RBOB', 'GASOLINE'],
    nameVi: 'Xăng RBOB',
    nameEn: 'RBOB Gasoline',
    category: 'energy',
    unit: 'USD/Gallon',
    exchange: 'NYMEX',
    sourceType: 'yahoo',
    sourceKey: 'RB=F',
    beneficiaryStocks: ['BSR', 'PLX', 'OIL'],
    costPressureStocks: ['VJC', 'HVN'],
    impactNote: 'Theo dõi crack spread (chênh lệch giá xăng thành phẩm trừ dầu thô) tác động thẳng biên gộp lọc dầu BSR.',
  },
  {
    id: 'heating_oil',
    symbol: 'HO=F',
    aliases: ['DIESEL', 'HEATING_OIL'],
    nameVi: 'Dầu Diesel / Sưởi ấm',
    nameEn: 'ULSD Heating Oil',
    category: 'energy',
    unit: 'USD/Gallon',
    exchange: 'NYMEX',
    sourceType: 'yahoo',
    sourceKey: 'HO=F',
    beneficiaryStocks: ['BSR', 'PLX', 'OIL'],
    costPressureStocks: ['HAH', 'VOS', 'VTP'],
    impactNote: 'Thước đo chi phí nhiên liệu vận tải biển, đường bộ và biên lợi nhuận chưng cất trung gian của BSR.',
  },

  // ── 2. THÉP, THAN CỐC, QUẶNG SẮT & VLXD (7) ──
  {
    id: 'hrc_cn',
    symbol: 'HC_SHFE',
    aliases: ['HRC_CN', 'HCM', '113.hcm'],
    nameVi: 'Thép cuộn nóng HRC Trung Quốc',
    nameEn: 'Shanghai HRC Steel Futures',
    category: 'steel',
    unit: 'CNY/Tấn',
    exchange: 'SHFE',
    sourceType: 'eastmoney',
    sourceKey: '113.hcm',
    beneficiaryStocks: ['HPG', 'HSG', 'NKG', 'GDA'],
    costPressureStocks: ['CTD', 'VCG'],
    impactNote: 'Thước đo sát nhất với giá HRC nhập khẩu về Việt Nam — quyết định biên lợi nhuận tôn mạ HSG, NKG và lò cao HPG.',
    featuredOnMarket: true,
  },
  {
    id: 'steel_shfe',
    symbol: 'STEEL_SHFE',
    aliases: ['STEEL', 'Steel', 'Thép', 'RB_SHFE', '113.rbm'],
    nameVi: 'Thép thanh Thượng Hải (Rebar)',
    nameEn: 'Shanghai Rebar Steel Futures',
    category: 'steel',
    unit: 'CNY/Tấn',
    exchange: 'SHFE',
    sourceType: 'eastmoney',
    sourceKey: '113.rbm',
    beneficiaryStocks: ['HPG', 'VGS', 'TVN', 'HSG', 'NKG'],
    costPressureStocks: ['CTD', 'FCN', 'VCG'],
    impactNote: 'Thước đo trực tiếp áp lực thép xây dựng Trung Quốc và chu kỳ nhu cầu bất động sản khu vực Châu Á.',
    featuredOnMarket: true,
  },
  {
    id: 'hrc',
    symbol: 'HRC=F',
    aliases: ['HRC'],
    nameVi: 'Thép cuộn nóng HRC (Mỹ)',
    nameEn: 'US Midwest HRC Steel',
    category: 'steel',
    unit: 'USD/Tấn',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'HRC=F',
    beneficiaryStocks: ['HPG', 'HSG', 'NKG', 'GDA'],
    costPressureStocks: ['CTD', 'HBC', 'VCG'],
    impactNote: 'Chuẩn giá HRC thị trường Mỹ/Âu — phản ánh sức nóng xuất khẩu tôn mạ & thép dẹt sang phương Tây.',
  },
  {
    id: 'iron_ore',
    symbol: 'TIO=F',
    aliases: ['IRON_ORE', 'TIO'],
    nameVi: 'Quặng sắt 62% Fe (SGX)',
    nameEn: 'Iron Ore 62% Fe CFR China',
    category: 'steel',
    unit: 'USD/Tấn',
    exchange: 'SGX/CME',
    sourceType: 'yahoo',
    sourceKey: 'TIO=F',
    beneficiaryStocks: ['KSV', 'MSR'],
    costPressureStocks: ['HPG', 'TVN'],
    impactNote: 'Nguyên liệu đầu vào lớn nhất của lò cao BOF; quặng sắt giảm nhanh hơn giá thép giúp HPG nới rộng biên gộp.',
    featuredOnMarket: true,
  },
  {
    id: 'iron_ore_dce',
    symbol: 'I_DCE',
    aliases: ['IRON_DCE', '114.im'],
    nameVi: 'Quặng sắt Đại Liên (DCE)',
    nameEn: 'Dalian Iron Ore Futures',
    category: 'steel',
    unit: 'CNY/Tấn',
    exchange: 'DCE',
    sourceType: 'eastmoney',
    sourceKey: '114.im',
    beneficiaryStocks: ['KSV', 'MSR'],
    costPressureStocks: ['HPG', 'TVN'],
    impactNote: 'Sàn giao dịch quặng sắt thanh khoản lớn nhất thế giới, dẫn dắt biến động giá nguyên liệu thép châu Á.',
  },
  {
    id: 'coking_coal',
    symbol: 'JM_DCE',
    aliases: ['COKING_COAL', 'COAL', '114.jmm'],
    nameVi: 'Than luyện cốc (Coking Coal)',
    nameEn: 'Dalian Coking Coal Futures',
    category: 'steel',
    unit: 'CNY/Tấn',
    exchange: 'DCE',
    sourceType: 'eastmoney',
    sourceKey: '114.jmm',
    beneficiaryStocks: ['CST', 'TVD', 'NBC', 'HLC'],
    costPressureStocks: ['HPG', 'TVN'],
    impactNote: 'Đầu vào trọng yếu số 2 của lò cao sản xuất thép (cùng quặng sắt); than cốc hạ nhiệt giúp biên gộp HPG bật tăng.',
  },
  {
    id: 'lumber',
    symbol: 'LBR=F',
    aliases: ['LUMBER'],
    nameVi: 'Gỗ xẻ xây dựng',
    nameEn: 'Random Length Lumber',
    category: 'steel',
    unit: 'USD/1000 bf',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'LBR=F',
    beneficiaryStocks: ['PTB', 'ACG', 'SAV', 'TTF'],
    costPressureStocks: [],
    impactNote: 'Phản ánh chu kỳ nhu cầu nhà ở & nội thất Mỹ — thị trường xuất khẩu gỗ chủ lực của PTB, ACG.',
  },

  // ── 3. PHÂN BÓN, HÓA CHẤT & NHỰA (4 — Sàn CZCE & DCE thật hàng ngày) ──
  {
    id: 'urea_czce',
    symbol: 'UR_CZCE',
    aliases: ['UREA', 'Urea', 'Giá phân Urea', '115.URM'],
    nameVi: 'Phân đạm Urea (CZCE)',
    nameEn: 'Urea Futures (Zhengzhou)',
    category: 'chemicals_plastics',
    unit: 'CNY/Tấn',
    exchange: 'CZCE',
    sourceType: 'eastmoney',
    sourceKey: '115.URM',
    beneficiaryStocks: ['DPM', 'DCM', 'BFC', 'LAS'],
    costPressureStocks: ['PAN'],
    impactNote: 'Chuẩn giá phân đạm giao dịch hàng ngày tại Châu Á — đồng biến mạnh với giá bán & LNST của DPM, DCM.',
    featuredOnMarket: true,
  },
  {
    id: 'caustic_soda',
    symbol: 'SH_CZCE',
    aliases: ['NAOH', 'CAUSTIC_SODA', '115.SHM'],
    nameVi: 'Xút NaOH (Caustic Soda)',
    nameEn: 'Caustic Soda Futures (CZCE)',
    category: 'chemicals_plastics',
    unit: 'CNY/Tấn',
    exchange: 'CZCE',
    sourceType: 'eastmoney',
    sourceKey: '115.SHM',
    beneficiaryStocks: ['CSV', 'DGC'],
    costPressureStocks: ['DHC', 'GVR'],
    impactNote: 'Sản phẩm hóa chất cơ bản cốt lõi quyết định trực tiếp doanh thu & biên lợi nhuận của CSV và mảng xút-clo DGC.',
  },
  {
    id: 'pvc_dce',
    symbol: 'PVC_DCE',
    aliases: ['PVC', '114.vm'],
    nameVi: 'Hạt nhựa PVC',
    nameEn: 'PVC Resin Futures (DCE)',
    category: 'chemicals_plastics',
    unit: 'CNY/Tấn',
    exchange: 'DCE',
    sourceType: 'eastmoney',
    sourceKey: '114.vm',
    beneficiaryStocks: [],
    costPressureStocks: ['BMP', 'NTP'],
    impactNote: 'Hạt nhựa PVC chiếm ~65–70% giá vốn ống nhựa xây dựng; PVC giảm giá giúp BMP và NTP mở rộng biên gộp mạnh mẽ.',
  },
  {
    id: 'pp_dce',
    symbol: 'PP_DCE',
    aliases: ['PP', 'POLYPROPYLENE', '114.ppm'],
    nameVi: 'Hạt nhựa PP (Polypropylene)',
    nameEn: 'Polypropylene Futures (DCE)',
    category: 'chemicals_plastics',
    unit: 'CNY/Tấn',
    exchange: 'DCE',
    sourceType: 'eastmoney',
    sourceKey: '114.ppm',
    beneficiaryStocks: ['BSR'],
    costPressureStocks: ['AAA', 'APH', 'NHH', 'BMP', 'NTP'],
    impactNote: 'Nguyên liệu đầu vào chính của nhóm bao bì, nhựa kỹ thuật (AAA, APH, NHH) và sản phẩm đầu ra hóa dầu của BSR.',
  },

  // ── 4. KIM LOẠI QUÝ & CÔNG NGHIỆP (9) ──
  {
    id: 'gold',
    symbol: 'GC=F',
    aliases: ['GOLD', 'Gold'],
    nameVi: 'Vàng thế giới (Futures)',
    nameEn: 'Gold Futures',
    category: 'metals',
    unit: 'USD/Oz',
    exchange: 'COMEX',
    sourceType: 'yahoo',
    sourceKey: 'GC=F',
    beneficiaryStocks: ['PNJ', 'KSV'],
    costPressureStocks: [],
    impactNote: 'Tài sản trú ẩn vĩ mô; giá vàng tăng mạnh thúc đẩy giá trị tồn kho và doanh thu bán lẻ trang sức PNJ.',
    featuredOnMarket: true,
  },
  {
    id: 'silver',
    symbol: 'SI=F',
    aliases: ['SILVER', 'Silver'],
    nameVi: 'Bạc thế giới',
    nameEn: 'Silver Futures',
    category: 'metals',
    unit: 'USD/Oz',
    exchange: 'COMEX',
    sourceType: 'yahoo',
    sourceKey: 'SI=F',
    beneficiaryStocks: ['PNJ', 'KSV'],
    costPressureStocks: [],
    impactNote: 'Vừa là kim loại quý vừa là nguyên liệu tấm pin năng lượng mặt trời và linh kiện điện tử.',
  },
  {
    id: 'copper',
    symbol: 'HG=F',
    aliases: ['COPPER', 'Copper'],
    nameVi: 'Đồng thế giới (Dr. Copper)',
    nameEn: 'Copper Futures',
    category: 'metals',
    unit: 'USD/Lb',
    exchange: 'COMEX',
    sourceType: 'yahoo',
    sourceKey: 'HG=F',
    beneficiaryStocks: ['KSV', 'MSR'],
    costPressureStocks: ['GEE', 'PC1'],
    impactNote: 'Chỉ báo sức khỏe kinh tế toàn cầu; đồng tăng giúp KSV hưởng lợi nhưng tăng giá vốn dây cáp điện (GEE, PC1).',
    featuredOnMarket: true,
  },
  {
    id: 'aluminum',
    symbol: 'ALI=F',
    aliases: ['ALUMINUM', 'ALU'],
    nameVi: 'Nhôm thế giới',
    nameEn: 'Aluminum Futures',
    category: 'metals',
    unit: 'USD/Tấn',
    exchange: 'COMEX',
    sourceType: 'yahoo',
    sourceKey: 'ALI=F',
    beneficiaryStocks: ['KSV'],
    costPressureStocks: ['NSH', 'GEE', 'PC1'],
    impactNote: 'Nguyên liệu cốt lõi cho ngành sản xuất nhôm thanh xây dựng, dây dẫn điện và linh kiện công nghiệp.',
  },
  {
    id: 'zinc_shfe',
    symbol: 'ZN_SHFE',
    aliases: ['ZINC', 'ZNC=F', '113.znm'],
    nameVi: 'Kẽm công nghiệp (Zinc SHFE)',
    nameEn: 'Shanghai Zinc Futures',
    category: 'metals',
    unit: 'CNY/Tấn',
    exchange: 'SHFE',
    sourceType: 'eastmoney',
    sourceKey: '113.znm',
    beneficiaryStocks: ['KSV', 'MSR'],
    costPressureStocks: ['HSG', 'NKG', 'GDA'],
    impactNote: 'Nguyên liệu mạ kẽm trực tiếp cho tôn mạ màu/mạ kẽm của HSG, NKG, GDA; kẽm hạ nhiệt giúp giảm giá vốn mạ.',
  },
  {
    id: 'tin_shfe',
    symbol: 'SN_SHFE',
    aliases: ['TIN', '113.snm'],
    nameVi: 'Thiếc công nghiệp (Tin SHFE)',
    nameEn: 'Shanghai Tin Futures',
    category: 'metals',
    unit: 'CNY/Tấn',
    exchange: 'SHFE',
    sourceType: 'eastmoney',
    sourceKey: '113.snm',
    beneficiaryStocks: ['KSV', 'MSR'],
    costPressureStocks: [],
    impactNote: 'Kim loại quan trọng cho chất hàn mạch điện tử bán dẫn và khai khoáng kim loại màu Việt Nam.',
  },
  {
    id: 'nickel_shfe',
    symbol: 'NI_SHFE',
    aliases: ['NICKEL', '113.nim'],
    nameVi: 'Niken (Nickel SHFE)',
    nameEn: 'Shanghai Nickel Futures',
    category: 'metals',
    unit: 'CNY/Tấn',
    exchange: 'SHFE',
    sourceType: 'eastmoney',
    sourceKey: '113.nim',
    beneficiaryStocks: ['MSR', 'KSV'],
    costPressureStocks: [],
    impactNote: 'Nguyên liệu cốt lõi sản xuất thép không gỉ (inox) và cathode pin xe điện (EV).',
  },
  {
    id: 'platinum',
    symbol: 'PL=F',
    aliases: ['PLATINUM'],
    nameVi: 'Bạch kim (Platinum)',
    nameEn: 'Platinum Futures',
    category: 'metals',
    unit: 'USD/Oz',
    exchange: 'NYMEX',
    sourceType: 'yahoo',
    sourceKey: 'PL=F',
    beneficiaryStocks: ['MSR', 'KSV'],
    costPressureStocks: [],
    impactNote: 'Kim loại quý công nghiệp gắn với ngành ô tô, hóa chất và khai khoáng vật liệu công nghệ cao.',
  },
  {
    id: 'palladium',
    symbol: 'PA=F',
    aliases: ['PALLADIUM'],
    nameVi: 'Palladium',
    nameEn: 'Palladium Futures',
    category: 'metals',
    unit: 'USD/Oz',
    exchange: 'NYMEX',
    sourceType: 'yahoo',
    sourceKey: 'PA=F',
    beneficiaryStocks: ['MSR', 'KSV'],
    costPressureStocks: [],
    impactNote: 'Kim loại hiếm dùng trong bộ xúc tác ô tô và điện tử, biến động nhạy theo chuỗi cung ứng toàn cầu.',
  },

  // ── 5. NÔNG SẢN, SỮA & THỨC ĂN CHĂN NUÔI (14) ──
  {
    id: 'sugar',
    symbol: 'SB=F',
    aliases: ['SUGAR', 'Sugar'],
    nameVi: 'Đường thô No. 11',
    nameEn: 'Sugar No. 11',
    category: 'agri',
    unit: 'USd/Lb',
    exchange: 'ICE',
    sourceType: 'yahoo',
    sourceKey: 'SB=F',
    beneficiaryStocks: ['SBT', 'QNS', 'LSS', 'SLS', 'KTS'],
    costPressureStocks: ['VNM', 'MCH', 'KDC', 'SAB'],
    impactNote: 'Động lực trực tiếp doanh thu mía đường (QNS, SBT, SLS); tăng giá tạo nhẹ áp lực đầu vào ngành sữa/đồ uống.',
    featuredOnMarket: true,
  },
  {
    id: 'coffee',
    symbol: 'KC=F',
    aliases: ['COFFEE', 'Coffee'],
    nameVi: 'Cà phê Arabica',
    nameEn: 'Coffee Arabica',
    category: 'agri',
    unit: 'USd/Lb',
    exchange: 'ICE',
    sourceType: 'yahoo',
    sourceKey: 'KC=F',
    beneficiaryStocks: ['VCF', 'PAN'],
    costPressureStocks: ['MCH'],
    impactNote: 'Việt Nam là nước xuất khẩu cà phê hàng đầu; giá cà phê tăng hỗ trợ nông sản & thương mại xuất khẩu.',
  },
  {
    id: 'palm_oil',
    symbol: 'P_DCE',
    aliases: ['PALM_OIL', 'CPO', '114.pm'],
    nameVi: 'Dầu cọ (Palm Oil DCE)',
    nameEn: 'Dalian Palm Olein Futures',
    category: 'agri',
    unit: 'CNY/Tấn',
    exchange: 'DCE',
    sourceType: 'eastmoney',
    sourceKey: '114.pm',
    beneficiaryStocks: [],
    costPressureStocks: ['KDC', 'MCH', 'VNM'],
    impactNote: 'Nguyên liệu đầu vào lớn nhất của dầu ăn đóng chai (KDC) và mì ăn liền/bánh kẹo (MCH).',
  },
  {
    id: 'milk_class3',
    symbol: 'DC=F',
    aliases: ['MILK'],
    nameVi: 'Sữa nguyên liệu Class III',
    nameEn: 'Class III Milk Futures',
    category: 'agri',
    unit: 'USD/Cwt',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'DC=F',
    beneficiaryStocks: ['MCM'],
    costPressureStocks: ['VNM', 'IDP', 'QNS'],
    impactNote: 'Thước đo xu hướng chi phí sữa bột nguyên liệu nhập khẩu — yếu tố sống còn cho biên lợi nhuận gộp của VNM, IDP.',
  },
  {
    id: 'dry_whey',
    symbol: 'DY=F',
    aliases: ['DRY_WHEY', 'WHEY'],
    nameVi: 'Bột sữa khô (Dry Whey)',
    nameEn: 'Dry Whey Futures',
    category: 'agri',
    unit: 'USd/Lb',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'DY=F',
    beneficiaryStocks: [],
    costPressureStocks: ['VNM', 'IDP', 'MCM'],
    impactNote: 'Bột sữa/đạm whey đầu vào trực tiếp của các doanh nghiệp chế biến sữa bột, sữa chua & thực phẩm dinh dưỡng.',
  },
  {
    id: 'cocoa',
    symbol: 'CC=F',
    aliases: ['COCOA'],
    nameVi: 'Ca cao thế giới',
    nameEn: 'Cocoa Futures',
    category: 'agri',
    unit: 'USD/Tấn',
    exchange: 'ICE',
    sourceType: 'yahoo',
    sourceKey: 'CC=F',
    beneficiaryStocks: ['PAN'],
    costPressureStocks: ['KDC', 'QNS'],
    impactNote: 'Nguyên liệu đầu vào ngành bánh kẹo & thực phẩm chế biến; biến động mạnh theo thời tiết Tây Phi.',
  },
  {
    id: 'rice',
    symbol: 'ZR=F',
    aliases: ['RICE', 'ROUGH_RICE'],
    nameVi: 'Gạo thô (Rough Rice)',
    nameEn: 'Rough Rice Futures',
    category: 'agri',
    unit: 'USD/Cwt',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZR=F',
    beneficiaryStocks: ['PAN', 'AFX', 'VSF'],
    costPressureStocks: ['SAB', 'BHN'],
    impactNote: 'Chỉ báo xu hướng giá lương thực & xuất khẩu gạo của các doanh nghiệp lúa gạo Việt Nam.',
  },
  {
    id: 'corn',
    symbol: 'ZC=F',
    aliases: ['CORN', 'Ngô (Corn)'],
    nameVi: 'Ngô (Corn)',
    nameEn: 'Corn Futures',
    category: 'agri',
    unit: 'USd/Bu',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZC=F',
    beneficiaryStocks: ['PAN'],
    costPressureStocks: ['DBC', 'BAF', 'HAG', 'MML', 'VLC'],
    impactNote: 'Chiếm ~40–50% cơ cấu thức ăn chăn nuôi; giá ngô hạ nhiệt giúp DBC, BAF, HAG cải thiện mạnh biên lợi nhuận.',
  },
  {
    id: 'soybeans',
    symbol: 'ZS=F',
    aliases: ['SOYBEANS', 'Đậu tương (Soybeans)'],
    nameVi: 'Đậu tương (Soybeans)',
    nameEn: 'Soybean Futures',
    category: 'agri',
    unit: 'USd/Bu',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZS=F',
    beneficiaryStocks: [],
    costPressureStocks: ['DBC', 'BAF', 'QNS', 'MML', 'VHC', 'ANV'],
    impactNote: 'Nguyên liệu sản xuất sữa đậu nành (QNS), thức ăn chăn nuôi (DBC, BAF) và thức ăn thủy sản (VHC, ANV).',
  },
  {
    id: 'soybean_meal',
    symbol: 'ZM=F',
    aliases: ['SOYBEAN_MEAL', 'SOYMEAL'],
    nameVi: 'Khô đậu tương (Soybean Meal)',
    nameEn: 'Soybean Meal Futures',
    category: 'agri',
    unit: 'USD/Short Ton',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZM=F',
    beneficiaryStocks: [],
    costPressureStocks: ['DBC', 'BAF', 'HAG', 'MML', 'VHC', 'ANV'],
    impactNote: 'Nguồn đạm chính trong cám heo và cám cá tra; giảm giá giúp mở rộng trực tiếp biên gộp nhóm chăn nuôi & thủy sản.',
  },
  {
    id: 'soybean_oil',
    symbol: 'ZL=F',
    aliases: ['SOYBEAN_OIL'],
    nameVi: 'Dầu đậu tương',
    nameEn: 'Soybean Oil Futures',
    category: 'agri',
    unit: 'USd/Lb',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZL=F',
    beneficiaryStocks: [],
    costPressureStocks: ['KDC', 'MCH', 'VNM'],
    impactNote: 'Nguyên liệu đầu vào cốt lõi của ngành dầu ăn tinh luyện (KDC) và mì ăn liền/thực phẩm đóng gói (MCH, VNM).',
  },
  {
    id: 'wheat',
    symbol: 'ZW=F',
    aliases: ['WHEAT'],
    nameVi: 'Lúa mì (Wheat)',
    nameEn: 'Wheat Futures',
    category: 'agri',
    unit: 'USd/Bu',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZW=F',
    beneficiaryStocks: [],
    costPressureStocks: ['MCH', 'KDC', 'DBC', 'BAF'],
    impactNote: 'Đầu vào chính của ngành mì gói, bánh kẹo (MCH, KDC) và một phần thức ăn chăn nuôi.',
  },
  {
    id: 'oats',
    symbol: 'ZO=F',
    aliases: ['OATS'],
    nameVi: 'Yến mạch (Oats)',
    nameEn: 'Oat Futures',
    category: 'agri',
    unit: 'USd/Bu',
    exchange: 'CBOT',
    sourceType: 'yahoo',
    sourceKey: 'ZO=F',
    beneficiaryStocks: [],
    costPressureStocks: ['VNM', 'MCH'],
    impactNote: 'Ngũ cốc dinh dưỡng đầu vào ngành thực phẩm – đồ uống và bổ sung khẩu phần chăn nuôi.',
  },
  {
    id: 'orange_juice',
    symbol: 'OJ=F',
    aliases: ['ORANGE_JUICE'],
    nameVi: 'Nước cam cô đặc',
    nameEn: 'Orange Juice Futures',
    category: 'agri',
    unit: 'USd/Lb',
    exchange: 'ICE',
    sourceType: 'yahoo',
    sourceKey: 'OJ=F',
    beneficiaryStocks: ['NAF', 'PAN'],
    costPressureStocks: ['VNM', 'SAB'],
    impactNote: 'Phản ánh chu kỳ giá nước ép trái cây xuất khẩu và nguyên liệu đồ uống toàn cầu.',
  },

  // ── 6. CHĂN NUÔI, DỆT MAY (SỢI) & CAO SU (9) ──
  {
    id: 'cotton_yarn',
    symbol: 'CY_CZCE',
    aliases: ['COTTON_YARN', 'YARN', '115.CYM'],
    nameVi: 'Sợi Cotton (Cotton Yarn)',
    nameEn: 'Cotton Yarn Futures (CZCE)',
    category: 'livestock_textile',
    unit: 'CNY/Tấn',
    exchange: 'CZCE',
    sourceType: 'eastmoney',
    sourceKey: '115.CYM',
    beneficiaryStocks: ['ADS', 'VGT', 'TCM'],
    costPressureStocks: ['TNG', 'MSH', 'GIL'],
    impactNote: 'Đầu ra trực tiếp của doanh nghiệp kéo sợi (ADS, VGT) và chi phí nguyên liệu vải/sợi đầu vào của may mặc (TNG, MSH).',
    featuredOnMarket: true,
  },
  {
    id: 'polyester_staple',
    symbol: 'PF_CZCE',
    aliases: ['POLYESTER', 'PF', '115.PFM'],
    nameVi: 'Sợi Polyester ngắn (Staple Fiber)',
    nameEn: 'Polyester Staple Fiber (CZCE)',
    category: 'livestock_textile',
    unit: 'CNY/Tấn',
    exchange: 'CZCE',
    sourceType: 'eastmoney',
    sourceKey: '115.PFM',
    beneficiaryStocks: ['STK', 'VGT'],
    costPressureStocks: ['TNG', 'MSH', 'GIL'],
    impactNote: 'Chuẩn giá sợi tổng hợp Châu Á — theo dõi chênh lệch Sợi Polyester trừ PTA phản ánh trực tiếp biên gộp của STK.',
  },
  {
    id: 'pta_czce',
    symbol: 'PTA_CZCE',
    aliases: ['PTA', '115.TAM'],
    nameVi: 'PTA (Nguyên liệu sợi Polyester)',
    nameEn: 'PTA Futures (CZCE)',
    category: 'livestock_textile',
    unit: 'CNY/Tấn',
    exchange: 'CZCE',
    sourceType: 'eastmoney',
    sourceKey: '115.TAM',
    beneficiaryStocks: [],
    costPressureStocks: ['STK', 'VGT'],
    impactNote: 'Nguyên liệu hóa dầu đầu vào sản xuất hạt nhựa PET & sợi Polyester (STK); PTA hạ nhiệt giúp nới rộng biên gộp sợi.',
  },
  {
    id: 'cotton',
    symbol: 'CT=F',
    aliases: ['COTTON', 'Bông (Cotton)'],
    nameVi: 'Bông thô (Cotton No. 2)',
    nameEn: 'Cotton No. 2 Futures',
    category: 'livestock_textile',
    unit: 'USd/Lb',
    exchange: 'ICE',
    sourceType: 'yahoo',
    sourceKey: 'CT=F',
    beneficiaryStocks: [],
    costPressureStocks: ['ADS', 'VGT', 'TCM', 'TNG', 'MSH'],
    impactNote: 'Nguyên liệu bông thô đầu vào cho các nhà máy kéo sợi cotton; giá bông giảm hỗ trợ biên gộp ngành sợi & dệt may.',
  },
  {
    id: 'hog_dce',
    symbol: 'LH_DCE',
    aliases: ['HOG_CN', 'LIVE_HOG', '114.lhm'],
    nameVi: 'Heo hơi Trung Quốc (DCE)',
    nameEn: 'Dalian Live Hog Futures',
    category: 'livestock_textile',
    unit: 'CNY/Tấn',
    exchange: 'DCE',
    sourceType: 'eastmoney',
    sourceKey: '114.lhm',
    beneficiaryStocks: ['DBC', 'BAF', 'HAG', 'MML'],
    costPressureStocks: [],
    impactNote: 'Chỉ báo khu vực cực sát với chu kỳ cung cầu và mặt bằng giá heo hơi tại Việt Nam — tác động mạnh tới DBC, BAF, HAG.',
    featuredOnMarket: true,
  },
  {
    id: 'lean_hogs',
    symbol: 'HE=F',
    aliases: ['LEAN_HOGS', 'HOGS'],
    nameVi: 'Heo hơi Mỹ (Lean Hogs CME)',
    nameEn: 'Lean Hogs Futures',
    category: 'livestock_textile',
    unit: 'USd/Lb',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'HE=F',
    beneficiaryStocks: ['DBC', 'BAF', 'HAG', 'MML'],
    costPressureStocks: [],
    impactNote: 'Tham chiếu chu kỳ giá thịt heo quốc tế và mặt bằng giá thịt heo nhập khẩu.',
  },
  {
    id: 'live_cattle',
    symbol: 'LE=F',
    aliases: ['LIVE_CATTLE'],
    nameVi: 'Bò sống (Live Cattle)',
    nameEn: 'Live Cattle Futures',
    category: 'livestock_textile',
    unit: 'USd/Lb',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'LE=F',
    beneficiaryStocks: ['VLC', 'MML'],
    costPressureStocks: [],
    impactNote: 'Phản ánh mặt bằng giá thịt bò thế giới và chi phí nhập khẩu thịt bò cho chuỗi chế biến.',
  },
  {
    id: 'feeder_cattle',
    symbol: 'GF=F',
    aliases: ['FEEDER_CATTLE'],
    nameVi: 'Bò thịt giống (Feeder Cattle)',
    nameEn: 'Feeder Cattle Futures',
    category: 'livestock_textile',
    unit: 'USd/Lb',
    exchange: 'CME',
    sourceType: 'yahoo',
    sourceKey: 'GF=F',
    beneficiaryStocks: ['VLC'],
    costPressureStocks: [],
    impactNote: 'Chỉ báo sớm chi phí tái đàn và nguồn cung thịt bò thương phẩm trong 6–9 tháng tới.',
  },
  {
    id: 'rubber_shfe',
    symbol: 'RU_SHFE',
    aliases: ['RUBBER', 'RUBBER_RSS3', 'Rubber', 'Cao su', 'JN1:COM', 'JN1=F', '113.rum'],
    nameVi: 'Cao su thiên nhiên (SHFE)',
    nameEn: 'Shanghai Natural Rubber Futures',
    category: 'livestock_textile',
    unit: 'CNY/Tấn',
    exchange: 'SHFE',
    sourceType: 'eastmoney',
    sourceKey: '113.rum',
    beneficiaryStocks: ['GVR', 'PHR', 'DPR', 'TRC', 'DRI', 'BRR'],
    costPressureStocks: ['DRC', 'CSM', 'SRC'],
    impactNote: 'Chuẩn giá mủ cao su châu Á có lịch sử nhiều năm — tăng kéo trực tiếp LNST GVR, PHR, DPR; tăng giá vốn DRC, CSM.',
    featuredOnMarket: true,
  },

  // ── 7. CƯỚC VẬN TẢI BIỂN (4 — liên thông trực tiếp từ data/maritime/freight_rates.json) ──
  {
    id: 'freight_wci',
    symbol: 'WCI',
    aliases: ['FREIGHT_WCI', 'DREW_WCI'],
    nameVi: 'Cước Container Toàn Cầu (WCI)',
    nameEn: 'Drewry World Container Index',
    category: 'freight',
    unit: 'USD/FEU',
    exchange: 'Drewry',
    sourceType: 'freight',
    sourceKey: 'WCI',
    frequency: 'weekly',
    beneficiaryStocks: ['HAH', 'GMD', 'VSC', 'PHP'],
    costPressureStocks: ['VHC', 'TNG', 'PTB', 'ANV'],
    impactNote: 'Chỉ số cước container 40ft toàn cầu (cập nhật tuần); tăng mạnh mở rộng biên gộp đội tàu container HAH và cảng biển GMD, VSC.',
    featuredOnMarket: true,
  },
  {
    id: 'freight_bdi',
    symbol: 'BDI',
    aliases: ['FREIGHT_BDI', 'BALTIC_DRY'],
    nameVi: 'Cước Tàu Hàng Rời (BDI)',
    nameEn: 'Baltic Dry Index',
    category: 'freight',
    unit: 'Điểm',
    exchange: 'Baltic Exchange',
    sourceType: 'freight',
    sourceKey: 'BDI',
    frequency: 'weekly',
    beneficiaryStocks: ['VOS', 'VNA', 'VST', 'MVN'],
    costPressureStocks: ['HPG'],
    impactNote: 'Đo cước thuê tàu chở than, quặng sắt, ngũ cốc (chuỗi tuần); đồng biến mạnh với lợi nhuận đội tàu hàng khô VOS, VNA.',
  },
  {
    id: 'freight_bdti',
    symbol: 'BDTI',
    aliases: ['FREIGHT_BDTI'],
    nameVi: 'Cước Tàu Dầu Thô (BDTI)',
    nameEn: 'Baltic Dirty Tanker Index',
    category: 'freight',
    unit: 'Điểm',
    exchange: 'Baltic Exchange',
    sourceType: 'freight',
    sourceKey: 'BDTI',
    frequency: 'weekly',
    beneficiaryStocks: ['PVT', 'VTO', 'VIP', 'PVP'],
    costPressureStocks: [],
    impactNote: 'Đo giá cước vận chuyển dầu thô toàn cầu (chuỗi tuần) — động lực giá cước định hạn đội tàu dầu PVT, PVP, VIP.',
  },
  {
    id: 'freight_bcti',
    symbol: 'BCTI',
    aliases: ['FREIGHT_BCTI'],
    nameVi: 'Cước Tàu Dầu Thành Phẩm (BCTI)',
    nameEn: 'Baltic Clean Tanker Index',
    category: 'freight',
    unit: 'Điểm',
    exchange: 'Baltic Exchange',
    sourceType: 'freight',
    sourceKey: 'BCTI',
    frequency: 'weekly',
    beneficiaryStocks: ['PVT', 'PVP', 'VIP', 'VTO'],
    costPressureStocks: [],
    impactNote: 'Đo cước vận tải xăng dầu thành phẩm và hóa chất nhẹ (chuỗi tuần), tác động trực tiếp doanh thu mảng tàu hóa chất/dầu sạch PVT.',
  },
]

const SYMBOL_LOOKUP = new Map<string, CommodityDefinition>()
for (const def of COMMODITY_DEFINITIONS) {
  SYMBOL_LOOKUP.set(def.symbol.toUpperCase(), def)
  SYMBOL_LOOKUP.set(def.id.toUpperCase(), def)
  SYMBOL_LOOKUP.set(def.nameVi.toLowerCase(), def)
  SYMBOL_LOOKUP.set(def.nameEn.toLowerCase(), def)
  for (const alias of def.aliases || []) {
    SYMBOL_LOOKUP.set(alias.toUpperCase(), def)
    SYMBOL_LOOKUP.set(alias.toLowerCase(), def)
  }
}

export function resolveCommodityDef(rawSymbol: string | null | undefined): CommodityDefinition | null {
  if (!rawSymbol) return null
  const clean = rawSymbol.trim()
  if (!clean) return null
  return SYMBOL_LOOKUP.get(clean.toUpperCase()) || SYMBOL_LOOKUP.get(clean.toLowerCase()) || null
}

export interface CommoditySparkPoint {
  ymd: string
  p: number
}

export interface CommoditySnapshotItem {
  id: string
  symbol: string
  nameVi: string
  nameEn: string
  category: CommodityCategory
  unit: string
  exchange: string
  sourceType: 'yahoo' | 'eastmoney' | '24hmoney' | 'freight'
  frequency?: 'daily' | 'weekly'
  price: number | null
  prevClose: number | null
  change1d: number | null
  pct1d: number | null
  pct1w: number | null
  pct1m: number | null
  pctYtd: number | null
  pct1y: number | null
  high52w: number | null
  low52w: number | null
  latestDate: string | null // YYYY-MM-DD
  sparkline30d: CommoditySparkPoint[]
  beneficiaryStocks: string[]
  costPressureStocks: string[]
  impactNote: string
}

export interface CommoditiesSnapshotPayload {
  updatedAt: string
  totalCount: number
  items: CommoditySnapshotItem[]
}

export interface CommodityHistoryPoint {
  date: string // DD/MM/YYYY
  ymd: string // YYYY-MM-DD
  price: number
  timestamp: number
}

export interface CommodityOverlaySeries {
  ticker: string
  points: Array<{
    ymd: string
    date: string
    price: number
    pctFromStart: number
  }>
  changePercent: number
  firstDate?: string
  lastDate?: string
  source?: 'local' | 'live'
}

export interface CommodityHistoryPayload {
  symbol: string
  ticker: string
  name: string
  unit: string
  category?: CommodityCategory
  exchange?: string
  frequency?: 'daily' | 'weekly'
  beneficiaryStocks?: string[]
  costPressureStocks?: string[]
  impactNote?: string
  currentPrice: number
  changePercent: number
  minPrice: number
  maxPrice: number
  avgPrice: number
  percentile?: number | null
  firstDate: string
  lastDate: string
  points: CommodityHistoryPoint[]
  overlay?: CommodityOverlaySeries | null
  overlayError?: string | null
}

export type CommodityStockRole = 'beneficiary' | 'cost_pressure'
export type CommodityImpactTone = 'positive' | 'negative' | 'neutral'

export interface StockCommodityExposureItem {
  id: string
  symbol: string
  nameVi: string
  nameEn: string
  category: CommodityCategory
  unit: string
  exchange: string
  frequency: 'daily' | 'weekly'
  role: CommodityStockRole
  price: number | null
  pct1d: number | null
  pct1w: number | null
  pct1m: number | null
  pctYtd: number | null
  pct1y: number | null
  latestDate: string | null
  sparkline30d: CommoditySparkPoint[]
  beneficiaryStocks: string[]
  costPressureStocks: string[]
  impactNote: string
  shortTermTone: CommodityImpactTone
  driverPct: number | null
  driverLabel: '1T' | '1W' | '1D' | null
}

export interface StockCommoditiesPayload {
  ticker: string
  updatedAt: string | null
  beneficiaryCount: number
  costPressureCount: number
  overallTone: CommodityImpactTone
  overallLabel: string
  items: StockCommodityExposureItem[]
}
