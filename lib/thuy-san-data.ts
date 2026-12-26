export interface SeafoodStockIntel {
  ticker: string;
  name: string;
  exchange: 'HOSE' | 'HNX' | 'UPCoM';
  category: 'Cá tra' | 'Tôm' | 'Nghêu & Nhuyễn thể' | 'Surimi & Bột cá' | 'Thủy sản Đa ngành';
  avatarColor: string;
  marketCap: number; // Tỷ VNĐ
  pe: number;
  peAdjusted?: number; // P/E thực tế trừ quỹ KTPL & thù lao HĐQT
  ktplRate?: number | null; // % trích Quỹ KTPL
  dividendYield?: number; // % cổ tức tiền mặt TTM
  grossMarginPct?: number | null; // Biên lãi gộp quý gần nhất (%)
  pb: number;
  currentPrice: number; // 1,000 VNĐ
  mainProducts: string[];
  keyMarkets: {
    market: string;
    share: number; // %
    growthYoY: number; // %
    status: 'Tăng mạnh' | 'Tăng ổn định' | 'Đi ngang' | 'Sụt giảm';
    note: string;
  }[];
  farmingAutonomy: {
    rate: string;
    areaHa?: number;
    description: string;
    feedSelfSufficient: boolean;
  };
  q2Actual: {
    periodLabel?: string;
    revenue: number; // Tỷ VNĐ
    netProfit: number; // Tỷ VNĐ
    growthYoY: number; // %
  };
  q3Forecast: {
    periodLabel?: string;
    rating: 'TĂNG TRƯỞNG MẠNH' | 'TĂNG TRƯỞNG TÍCH CỰC' | 'KHẢ QUAN' | 'ĐI NGANG' | 'THẬN TRỌNG';
    ratingBadgeColor: 'emerald' | 'teal' | 'cyan' | 'amber' | 'rose';
    revenueEst: number; // Tỷ VNĐ
    profitEst: number; // Tỷ VNĐ
    revenueGrowthYoY: number; // %
    profitGrowthYoY: number; // %
    drivers: string[];
    headwinds: string[];
    vasepSignal: string;
  };
}

export interface RawMaterialWeeklyPrice {
  period: string; // "19/9 – 25/9/2026"
  dateFormatted: string; // "25/09/2026"
  region: string;
  pangasius_white_meat: number; // VNĐ/kg (0.7-1kg/con)
  pangasius_change_wow: number; // VNĐ/kg
  pangasius_fingerling: number; // VNĐ/kg (cá giống 30-35 con/kg)
  white_shrimp_100: number; // VNĐ/kg (tôm thẻ 100 con)
  white_shrimp_50: number; // VNĐ/kg (tôm thẻ 50 con)
  white_shrimp_30: number; // VNĐ/kg (tôm thẻ 30 con)
  black_tiger_shrimp_30: number; // VNĐ/kg (tôm sú 30-40 con)
  clam_mussel: number; // VNĐ/kg (nghêu / hàu thương phẩm)
  tilapia: number; // VNĐ/kg (cá diêu hồng / rô phi)
}

export interface VasepMarketData {
  sector: 'Cá tra' | 'Tôm' | 'Cá ngừ' | 'Mực & Bạch tuộc' | 'Surimi & Chả cá' | 'Nhuyễn thể 2 vỏ' | 'Bột cá';
  total8mUSD: number; // Triệu USD (tương thích)
  growth8mYoY: number; // %
  augustUSD: number; // Triệu USD
  augustGrowthYoY: number; // %
  total9mUSD: number; // Triệu USD (Lũy kế 9 tháng 2026)
  growth9mYoY: number; // %
  septemberUSD: number; // Triệu USD (Tháng 9/2026)
  septemberGrowthYoY: number; // %
  total10mUSD: number; // Triệu USD (Lũy kế 10 tháng 2026)
  growth10mYoY: number; // %
  octoberUSD: number; // Triệu USD (Tháng 10/2026)
  octoberGrowthYoY: number; // %
  total11mUSD?: number; // Triệu USD (Lũy kế 11 tháng 2026)
  growth11mYoY?: number; // %
  novemberUSD?: number; // Triệu USD (Tháng 11/2026)
  novemberGrowthYoY?: number; // %
  topMarkets: {
    country: string;
    val8mUSD: number; // Tương thích
    val9mUSD?: number; // Triệu USD (9 tháng 2026)
    val10mUSD?: number; // Triệu USD (10 tháng 2026)
    growthYoY: number;
    sharePercent: number;
  }[];
  marketDrivers: string;
}

// -------------------------------------------------------------
// DỮ LIỆU THỰC TẾ 12 MÃ CỔ PHIẾU THỦY SẢN NIÊM YẾT
// -------------------------------------------------------------
export const SEAFOOD_STOCKS: SeafoodStockIntel[] = [
  // --- NHÓM CÁ TRA ---
  {
    ticker: 'VHC',
    name: 'CTCP Vĩnh Hoàn',
    exchange: 'HOSE',
    category: 'Cá tra',
    avatarColor: 'from-amber-500 to-emerald-600',
    marketCap: 10063,
    pe: 6.7,
    pb: 1.0,
    currentPrice: 48.15,
    mainProducts: ['Cá tra fillet đông lạnh cao cấp', 'Collagen & Gelatin (Vĩnh Hoàn C&G)', 'Sản phẩm giá trị gia tăng (VAP)', 'Bột cá, mỡ cá'],
    keyMarkets: [
      { market: 'Mỹ', share: 48, growthYoY: -4, status: 'Đi ngang', note: 'Chiếm 47% thị phần fillet Mỹ; thuế chống bán phá giá 0 USD/kg' },
      { market: 'Châu Âu (EU)', share: 18, growthYoY: 15, status: 'Tăng ổn định', note: 'Nhu cầu cá thịt trắng tăng do thiếu hụt cá tuyết Na Uy' },
      { market: 'Trung Quốc', share: 12, growthYoY: 22, status: 'Tăng mạnh', note: 'Đơn hàng phục hồi tốt nhưng biên lãi thấp hơn thị trường Mỹ' },
      { market: 'Khác & Nội địa', share: 22, growthYoY: 18, status: 'Tăng ổn định', note: 'Mảng Collagen & Gelatin tăng trưởng biên gộp >35%' },
    ],
    farmingAutonomy: {
      rate: '65% - 70%',
      areaHa: 750,
      description: 'Vùng nuôi đạt chuẩn ASC, GlobalGAP lớn nhất ĐBSCL, tự chủ con giống chất lượng cao Vĩnh Hoàn Sa Đéc.',
      feedSelfSufficient: true,
    },
    q2Actual: { revenue: 3394.1, netProfit: 497.8, growthYoY: -7.7 },
    q3Forecast: {
      rating: 'THẬN TRỌNG',
      ratingBadgeColor: 'rose',
      revenueEst: 3316.7,
      profitEst: 229.3,
      revenueGrowthYoY: -4.4,
      profitGrowthYoY: -49.6,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 3.316,7 tỷ VNĐ (-4,4% YoY), LNST hợp nhất đạt 229,3 tỷ VNĐ (-49,6% YoY; công ty mẹ 213,1 tỷ)',
        'Lũy kế 9T/2026 đạt 9.665,3 tỷ doanh thu thuần và 1.013,1 tỷ LNST hợp nhất (mẹ 954,5 tỷ); Collagen & Gelatin duy trì biên gộp cao',
        'Xuất khẩu cá tra toàn ngành 11T/2026 đạt 2,19 tỷ USD (+10,5% YoY; tháng 11 +14,5%) và giá cá thịt trắng neo cao 35.000 - 38.500 đ/kg hỗ trợ đơn giá Q4',
      ],
      headwinds: ['Biên lãi gộp Q3 thu hẹp từ 16,8% xuống 14,5%, doanh thu tài chính giảm >70% (116 tỷ xuống 34 tỷ) và trích lập ~15,1 tỷ dự phòng chứng khoán'],
      vasepSignal: 'VHC công bố BCTC Hợp nhất Q3/2026 đạt 3.316,7 tỷ doanh thu (-4,4%) và 229,3 tỷ LNST (-49,6%). Cá tra toàn ngành 11T đạt 2,19 tỷ USD (+10,5% YoY).',
    },
  },
  {
    ticker: 'ANV',
    name: 'CTCP Nam Việt',
    exchange: 'HOSE',
    category: 'Cá tra',
    avatarColor: 'from-blue-600 to-cyan-500',
    marketCap: 4176,
    pe: 4.2,
    pb: 1.18,
    currentPrice: 15.7,
    mainProducts: ['Cá tra fillet đông lạnh', 'Cá tra xẻ bướm', 'Thức ăn thủy sản (100% tự chủ)', 'Collagen peptide (Amicogen liên doanh)'],
    keyMarkets: [
      { market: 'Trung Quốc', share: 36, growthYoY: 29, status: 'Tăng mạnh', note: 'Thị trường đầu tàu; hưởng lợi lớn từ việc Trung Quốc tăng nhập cá tra' },
      { market: 'Brazil & Nam Mỹ', share: 22, growthYoY: 28, status: 'Tăng mạnh', note: 'Nam Việt là nhà cung cấp cá tra số 1 vào Brazil' },
      { market: 'ASEAN & Trung Đông', share: 20, growthYoY: 12, status: 'Tăng ổn định', note: 'Thị trường quen thuộc của dòng cá xẻ bướm và cắt khoanh' },
      { market: 'Mỹ & Khác', share: 22, growthYoY: 16, status: 'Tăng ổn định', note: 'Xúc tiến mở rộng lại thị trường Mỹ sau các đợt rà soát thuế' },
    ],
    farmingAutonomy: {
      rate: '100%',
      areaHa: 600,
      description: 'Chuỗi giá trị khép kín tuyệt đối: Tự chủ 100% thức ăn chăn nuôi (nhà máy riêng), 100% cá nguyên liệu từ đại dự án Bình Phú.',
      feedSelfSufficient: true,
    },
    q2Actual: { revenue: 1937.0, netProfit: 134.9, growthYoY: -59.5 },
    q3Forecast: {
      rating: 'ĐI NGANG',
      ratingBadgeColor: 'amber',
      revenueEst: 2071.0,
      profitEst: 206.7,
      revenueGrowthYoY: 3.5,
      profitGrowthYoY: -27.0,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 2.071,0 tỷ VNĐ (+3,5% YoY), LNST đạt 206,7 tỷ VNĐ (-27,0% YoY)',
        'Lũy kế 9T/2026 đạt 5.849,3 tỷ doanh thu (+21,0% YoY) và 536,9 tỷ LNST hợp nhất',
        'Giá cá tra nguyên liệu tháng 11/2026 neo đỉnh 35.000 - 38.500 đ/kg (cá giống 50.000 - 58.000 đ/kg), tạo lợi thế lớn cho ANV tự chủ 100% thức ăn và vùng nuôi Bình Phú',
      ],
      headwinds: ['Chi phí tài chính Q3 tăng lên 33 tỷ VNĐ và giá vốn tăng làm LNST Q3 giảm 27% so với nền cao cùng kỳ'],
      vasepSignal: 'Nam Việt (ANV) đạt 2.071,0 tỷ doanh thu Q3 (+3,5%) và 206,7 tỷ LNST (-27%); giá cá tra thịt trắng tháng 11 neo 35.000 - 38.500 đ/kg hỗ trợ biên Q4.',
    },
  },
  {
    ticker: 'ACL',
    name: 'CTCP XNK Thủy sản Cửu Long An Giang',
    exchange: 'HOSE',
    category: 'Cá tra',
    avatarColor: 'from-teal-600 to-emerald-400',
    marketCap: 548,
    pe: 16.1,
    pb: 0.65,
    currentPrice: 10.95,
    mainProducts: ['Cá tra fillet đông lạnh', 'Cá tra cắt khúc', 'Cá basa nguyên con', 'Bột cá & Mỡ cá'],
    keyMarkets: [
      { market: 'Trung Quốc', share: 38, growthYoY: 31, status: 'Tăng mạnh', note: 'Đối tác nhập khẩu ổn định tại Quảng Châu, Thượng Hải' },
      { market: 'Nam Mỹ (Brazil, Mexico)', share: 25, growthYoY: 24, status: 'Tăng mạnh', note: 'Tiêu thụ dòng cá tra thịt trắng tiêu chuẩn' },
      { market: 'Châu Âu & Nga', share: 17, growthYoY: 10, status: 'Tăng ổn định', note: 'Thị trường truyền thống' },
      { market: 'Trung Đông & ASEAN', share: 20, growthYoY: 15, status: 'Tăng ổn định', note: 'Đơn hàng đều đặn' },
    ],
    farmingAutonomy: {
      rate: '85% - 90%',
      areaHa: 120,
      description: 'Vùng nuôi tập trung tại An Giang, tự chủ hơn 85% nguyên liệu chế biến, không phải tranh mua ngoài thị trường.',
      feedSelfSufficient: true,
    },
    q2Actual: { revenue: 514.2, netProfit: 11.6, growthYoY: 79.6 },
    q3Forecast: {
      rating: 'TĂNG TRƯỞNG TÍCH CỰC',
      ratingBadgeColor: 'emerald',
      revenueEst: 582.5,
      profitEst: 18.9,
      revenueGrowthYoY: 7.4,
      profitGrowthYoY: 35.2,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 582,5 tỷ VNĐ (+7,4% YoY vs 542,2 tỷ), LNST đạt 18,9 tỷ VNĐ (+35,2% YoY)',
        'Tỷ lệ tự chủ nuôi trên 85% giúp bảo vệ biên lợi nhuận khi giá cá tra thịt trắng tháng 11/2026 neo cao 35.000 - 38.500 đ/kg',
        'Định giá P/B chỉ ~0.65x (dưới giá trị sổ sách), cơ cấu xuất khẩu tập trung Trung Quốc & Nam Mỹ',
      ],
      headwinds: ['Thanh khoản cổ phiếu trung bình; cạnh tranh giá tại phân khúc phổ thông'],
      vasepSignal: 'Cửu Long An Giang (ACL) công bố BCTC Q3/2026 đạt 582,5 tỷ doanh thu (+7,4%) và 18,9 tỷ LNST (+35,2% YoY) nhờ biên lãi gộp cải thiện.',
    },
  },
  {
    ticker: 'IDI',
    name: 'CTCP Đầu tư & Phát triển Đa Quốc Gia',
    exchange: 'HOSE',
    category: 'Cá tra',
    avatarColor: 'from-indigo-600 to-blue-400',
    marketCap: 1196,
    pe: 8.4,
    pb: 0.33,
    currentPrice: 4.38,
    mainProducts: ['Cá tra fillet', 'Dầu ăn cá cao cấp Ranee', 'Bột cá mỡ cá', 'Thức ăn thủy sản'],
    keyMarkets: [
      { market: 'Trung Quốc', share: 42, growthYoY: 27, status: 'Tăng mạnh', note: 'Hơn 40 đối tác phân phối tại các thành phố lớn Trung Quốc' },
      { market: 'Mexico & Nam Mỹ', share: 24, growthYoY: 19, status: 'Tăng ổn định', note: 'Nhu cầu cá tra bình dân tăng cao' },
      { market: 'Nội địa & Khác', share: 34, growthYoY: 14, status: 'Tăng ổn định', note: 'Doanh thu dầu cá Ranee và bột cá tăng tốt' },
    ],
    farmingAutonomy: {
      rate: '70% - 75%',
      areaHa: 350,
      description: 'Liên kết vùng nuôi bền vững tại Đồng Tháp, An Giang, Cần Thơ kết hợp nhà máy chế biến phụ phẩm dầu cá tinh luyện.',
      feedSelfSufficient: true,
    },
    q2Actual: { revenue: 2041.1, netProfit: 61.7, growthYoY: 87.2 },
    q3Forecast: {
      rating: 'THẬN TRỌNG',
      ratingBadgeColor: 'rose',
      revenueEst: 1805.1,
      profitEst: 19.6,
      revenueGrowthYoY: 6.0,
      profitGrowthYoY: -44.8,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 1.805,1 tỷ VNĐ (+6,0% YoY), lãi gộp đạt 147,8 tỷ (+13,9% YoY)',
        'Xuất khẩu thủy sản sang Trung Quốc & HK 11T/2026 đạt gần 2,9 tỷ USD (+28,6% YoY) hỗ trợ đầu ra tiêu thụ cho nhà máy IDI',
      ],
      headwinds: ['LNST hợp nhất Q3/2026 giảm -44,8% YoY xuống 19,6 tỷ VNĐ (công ty mẹ 18,6 tỷ) do áp lực chi phí lãi vay và chi phí bán hàng cao'],
      vasepSignal: 'BCTC Q3/2026 của IDI ghi nhận doanh thu (+6,0%) và lãi gộp (+13,9%) tăng trưởng nhưng LNST hợp nhất giảm 44,8% (19,6 tỷ) do gánh nặng chi phí tài chính.',
    },
  },
  {
    ticker: 'AAM',
    name: 'CTCP Thủy sản Mekong (Mekongfish)',
    exchange: 'HOSE',
    category: 'Cá tra',
    avatarColor: 'from-sky-600 to-blue-500',
    marketCap: 73,
    pe: 36.5,
    pb: 0.37,
    currentPrice: 7.3,
    mainProducts: ['Cá tra fillet đông lạnh', 'Cá basa cắt khoanh', 'Bong bóng cá sấy khô'],
    keyMarkets: [
      { market: 'Châu Á & ASEAN', share: 45, growthYoY: 11, status: 'Tăng ổn định', note: 'Thị trường Malaysia, Philippines, Singapore' },
      { market: 'Trung Đông', share: 30, growthYoY: 14, status: 'Tăng ổn định', note: 'Ai Cập, UAE' },
      { market: 'Châu Âu', share: 25, growthYoY: 5, status: 'Đi ngang', note: 'Các đơn hàng chọn lọc' },
    ],
    farmingAutonomy: {
      rate: '30% - 40%',
      description: 'Chủ yếu thu mua ngoài từ các hộ nuôi liên kết tại Cần Thơ, công suất nhà máy 50 tấn nguyên liệu/ngày.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 16.8, netProfit: 3.4, growthYoY: 202.7 },
    q3Forecast: {
      rating: 'THẬN TRỌNG',
      ratingBadgeColor: 'rose',
      revenueEst: 15.8,
      profitEst: 0.2,
      revenueGrowthYoY: -62.8,
      profitGrowthYoY: -45.3,
      drivers: [
        'BCTC Q3/2026 chính thức: Doanh thu thuần giảm mạnh -62,8% YoY xuống 15,8 tỷ VNĐ (cùng kỳ 42,5 tỷ); LNST đạt 0,22 tỷ VNĐ (-45,3% YoY)',
        'Không có nợ vay ngân hàng và tiền gửi ngân hàng dồi dào giúp doanh nghiệp giữ an toàn tài chính khi sản lượng co hẹp',
      ],
      headwinds: ['Tỷ lệ tự chủ ao nuôi thấp, chịu áp lực ép biên lớn khi giá cá tra thịt trắng tháng 11/2026 neo cao 35.000 - 38.500 đ/kg'],
      vasepSignal: 'BCTC Q3/2026 của AAM ghi nhận doanh thu giảm sâu -62,8% YoY còn 15,8 tỷ; mặt bằng giá cá nguyên liệu tháng 11 tăng cao gây áp lực cho đơn vị thu mua ngoài.',
    },
  },
  {
    ticker: 'CCA',
    name: 'CTCP XNK Thủy sản Cần Thơ (Caseamex)',
    exchange: 'UPCoM',
    category: 'Cá tra',
    avatarColor: 'from-cyan-600 to-teal-500',
    marketCap: 245,
    pe: 5.6,
    pb: 0.86,
    currentPrice: 13.6,
    mainProducts: ['Cá tra fillet đông lạnh Caseamex', 'Cá tra cuộn hoa hồng', 'Cá tra tẩm bột'],
    keyMarkets: [
      { market: 'Trung Đông & Châu Phi', share: 40, growthYoY: 18, status: 'Tăng mạnh', note: 'Đơn hàng phục vụ thị trường Halal' },
      { market: 'Nam Mỹ', share: 30, growthYoY: 22, status: 'Tăng mạnh', note: 'Brazil, Colombia' },
      { market: 'Châu Á', share: 30, growthYoY: 12, status: 'Tăng ổn định', note: 'Hàn Quốc, Trung Quốc' },
    ],
    farmingAutonomy: {
      rate: '50% - 60%',
      areaHa: 65,
      description: 'Vùng nuôi ven sông Hậu tại Cần Thơ và Hậu Giang, kết hợp thu mua có hợp đồng bao tiêu.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 450.8, netProfit: 25.3, growthYoY: 42.4 },
    q3Forecast: {
      rating: 'TĂNG TRƯỞNG TÍCH CỰC',
      ratingBadgeColor: 'emerald',
      revenueEst: 379.2,
      profitEst: 11.6,
      revenueGrowthYoY: 30.4,
      profitGrowthYoY: 37.0,
      drivers: [
        'BCTC Q3/2026 chính thức: Doanh thu thuần đạt 379,2 tỷ VNĐ (+30,4% YoY vs 290,8 tỷ), LNST đạt 11,6 tỷ VNĐ (+37,0% YoY)',
        'Xuất khẩu cá tra chế biến giá trị gia tăng (cuộn cá, fillet tẩm bột) sang Nam Mỹ và Trung Đông duy trì tăng trưởng cao',
      ],
      headwinds: ['Thanh khoản giao dịch UPCoM thấp; phụ thuộc một phần nguyên liệu thu mua ngoài'],
      vasepSignal: 'Caseamex (CCA) công bố BCTC Q3/2026 bứt phá cả doanh thu (+30,4%) lẫn LNST (+37,0% YoY) nhờ mở rộng xuất khẩu cá tra chế biến.',
    },
  },

  // --- NHÓM TÔM ---
  {
    ticker: 'FMC',
    name: 'CTCP Thực phẩm Sao Ta',
    exchange: 'HOSE',
    category: 'Tôm',
    avatarColor: 'from-orange-500 to-red-500',
    marketCap: 2129,
    pe: 5.5,
    pb: 0.81,
    currentPrice: 32.75,
    mainProducts: ['Tôm chế biến sâu (duỗi, tẩm bột, bao bột Nobashi)', 'Tôm chiên Tempura', 'Nông sản đóng gói (FIMEX)'],
    keyMarkets: [
      { market: 'Nhật Bản', share: 38, growthYoY: 12, status: 'Tăng ổn định', note: 'Nhà cung cấp tôm chế biến hàng đầu thị trường Nhật' },
      { market: 'Mỹ', share: 26, growthYoY: 15, status: 'Tăng ổn định', note: 'Tránh cạnh tranh tôm thô với Ecuador nhờ sản phẩm chế biến sâu' },
      { market: 'EU & Anh', share: 24, growthYoY: 18, status: 'Tăng mạnh', note: 'Đơn vị đạt chứng nhận ASC toàn diện' },
      { market: 'Khác', share: 12, growthYoY: 10, status: 'Tăng ổn định', note: 'Hàn Quốc, Úc' },
    ],
    farmingAutonomy: {
      rate: '35% - 40%',
      areaHa: 525,
      description: 'Vùng nuôi tôm công nghệ cao lớn nhất Việt Nam đạt chứng nhận ASC toàn phần tại Sóc Trăng, tỷ lệ nuôi thành công >85%.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 1667.5, netProfit: 202.1, growthYoY: 98.9 },
    q3Forecast: {
      rating: 'TĂNG TRƯỞNG MẠNH',
      ratingBadgeColor: 'emerald',
      revenueEst: 2533.6,
      profitEst: 199.5,
      revenueGrowthYoY: -10.1,
      profitGrowthYoY: 78.3,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: LNST bứt phá +78,3% YoY đạt 199,5 tỷ VNĐ (công ty mẹ 188,5 tỷ); doanh thu thuần đạt 2.533,6 tỷ VNĐ (-10,1% YoY)',
        'Lũy kế 9T/2026 đạt 5.599,6 tỷ doanh thu và 452,4 tỷ LNST (+80,1% YoY), chính thức hoàn thành vượt 100% kế hoạch lợi nhuận cả năm 2026 sớm 1 quý',
        'Doanh số tháng 10/2026 đảo chiều tăng +6%+ đạt 27,38 triệu USD (2.251 tấn tôm, +5% YoY), thả giống vụ mới tại Xuân Phú & Vĩnh Thuận cho mùa cao điểm cuối năm',
      ],
      headwinds: ['Tác động rà soát thuế chống bán phá giá (POR20) tôm vào Mỹ và cạnh tranh nguồn cung giá rẻ từ Ecuador/Ấn Độ'],
      vasepSignal: 'Sao Ta (FMC) lãi Q3 +78,3% YoY (199,5 tỷ) vượt kế hoạch năm sau 9T; doanh số T10 đảo chiều +6% trong bối cảnh tôm toàn ngành 11T đạt 4,61 tỷ USD (+8%).',
    },
  },
  {
    ticker: 'CMX',
    name: 'CTCP Camimex Group',
    exchange: 'HOSE',
    category: 'Tôm',
    avatarColor: 'from-amber-600 to-rose-500',
    marketCap: 430,
    pe: 4.8,
    pb: 0.25,
    currentPrice: 4.22,
    mainProducts: ['Tôm sinh thái / tôm hữu cơ rừng ngập mặn Cà Mau', 'Tôm sú sinh thái hữu cơ', 'Tôm thẻ chân trắng chế biến'],
    keyMarkets: [
      { market: 'Châu Âu (EU)', share: 55, growthYoY: 21, status: 'Tăng mạnh', note: 'Đức, Thụy Sĩ, Pháp rất chuộng chứng nhận tôm hữu cơ Naturland' },
      { market: 'Mỹ & Canada', share: 20, growthYoY: 8, status: 'Tăng ổn định', note: 'Phân khúc tôm sinh thái cao cấp' },
      { market: 'Nhật Bản & Hàn Quốc', share: 15, growthYoY: 14, status: 'Tăng ổn định', note: 'Tôm Nobashi, Sushi' },
      { market: 'Khác', share: 10, growthYoY: 10, status: 'Tăng ổn định', note: 'Úc, nội địa' },
    ],
    farmingAutonomy: {
      rate: 'Rừng sinh thái liên kết',
      areaHa: 10000,
      description: 'Mô hình tôm - rừng sinh thái độc quyền tại Cà Mau, chứng nhận hữu cơ quốc tế (Naturland, Bio Suisse, EU Organic).',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 1117.5, netProfit: 4.2, growthYoY: -75.1 },
    q3Forecast: {
      rating: 'TĂNG TRƯỞNG MẠNH',
      ratingBadgeColor: 'emerald',
      revenueEst: 1038.3,
      profitEst: 52.1,
      revenueGrowthYoY: 45.0,
      profitGrowthYoY: 58.2,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 1.038,3 tỷ VNĐ (+45,0% YoY), LNST hợp nhất đạt 52,1 tỷ (+58,2% YoY; công ty mẹ 38,6 tỷ)',
        'Lũy kế 9T/2026 đạt 3.040,8 tỷ VNĐ doanh thu (+36,1% YoY) và 94,7 tỷ VNĐ LNST hợp nhất',
        'Kế hoạch huy động 686 tỷ VNĐ (vay 15 triệu USD Quỹ Proparco Pháp xây kho lạnh và phát hành 200 tỷ trái phiếu) mở rộng chuỗi tôm sinh thái EU',
      ],
      headwinds: ['Cổ phiếu diện cảnh báo do lợi nhuận chưa phân phối năm trước còn âm; theo dõi chi phí lãi vay khi mở rộng quy mô'],
      vasepSignal: 'Camimex (CMX) công bố BCTC Hợp nhất Q3/2026 bứt phá cả doanh thu (+45%) lẫn LNST (+58,2% YoY) nhờ phân khúc tôm sinh thái ít chịu cạnh tranh giá rẻ.',
    },
  },
  {
    ticker: 'MPC',
    name: 'CTCP Tập đoàn Thủy sản Minh Phú',
    exchange: 'UPCoM',
    category: 'Tôm',
    avatarColor: 'from-blue-700 to-indigo-600',
    marketCap: 5213,
    pe: 9.8,
    pb: 0.97,
    currentPrice: 13.0,
    mainProducts: ['Tôm đông lạnh IQF', 'Tôm tẩm bột', 'Tôm Nobashi', 'Tôm sinh thái'],
    keyMarkets: [
      { market: 'Mỹ', share: 38, growthYoY: -19, status: 'Sụt giảm', note: 'Chịu tác động từ kết quả rà soát thuế POR20 và cạnh tranh giá Ecuador/Ấn Độ' },
      { market: 'Nhật Bản', share: 22, growthYoY: 11, status: 'Tăng ổn định', note: 'Thị trường truyền thống ổn định' },
      { market: 'Châu Âu & Úc', share: 25, growthYoY: 16, status: 'Tăng mạnh', note: 'Tăng cường hiện diện qua công ty con phân phối' },
      { market: 'Trung Quốc & Nội địa', share: 15, growthYoY: 19, status: 'Tăng mạnh', note: 'Kênh nhà hàng và siêu thị nội địa' },
    ],
    farmingAutonomy: {
      rate: '25% - 30%',
      areaHa: 900,
      description: 'Sở hữu vùng nuôi tôm công nghệ cao Minh Phú Lộc An và Kiên Giang, triển khai công nghệ nuôi tôm sinh học 2-3-4.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 1848.8, netProfit: 208.2, growthYoY: 30.8 },
    q3Forecast: {
      rating: 'THẬN TRỌNG',
      ratingBadgeColor: 'rose',
      revenueEst: 4742.4,
      profitEst: 130.9,
      revenueGrowthYoY: 25.4,
      profitGrowthYoY: -42.6,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 4.742,4 tỷ VNĐ (+25,4% YoY vs 3.782,5 tỷ), tiếp tục dẫn đầu quy mô doanh thu toàn ngành',
        'Lũy kế 9T/2026 đạt 12.322 tỷ VNĐ doanh thu hợp nhất (+20% YoY) và 553,7 tỷ LNST hợp nhất (~+30% YoY)',
        'Tôm xuất khẩu toàn ngành 11T/2026 đạt 4,61 tỷ USD (+8% YoY); riêng tôm sú Cà Mau duy trì giá tốt',
      ],
      headwinds: ['LNST hợp nhất Q3/2026 giảm -42,6% YoY còn 130,9 tỷ (mẹ 122,8 tỷ, -45%) do biên gộp co hẹp từ ~15,9% xuống ~11% và chi phí lãi vay/quản lý tăng'],
      vasepSignal: 'BCTC Hợp nhất Q3/2026 của MPC ghi nhận doanh thu tăng mạnh +25,4% (4.742,4 tỷ) nhưng LNST hợp nhất giảm -42,6% (130,9 tỷ) vì biên gộp thu hẹp & áp lực POR20 tại Mỹ.',
    },
  },
  {
    ticker: 'CAT',
    name: 'CTCP Thủy sản Cà Mau (Seaprimexco)',
    exchange: 'UPCoM',
    category: 'Tôm',
    avatarColor: 'from-amber-600 to-yellow-500',
    marketCap: 224,
    pe: 4.0,
    pb: 1.16,
    currentPrice: 16.0,
    mainProducts: ['Tôm sú, tôm thẻ đông lạnh (HOSO, HLSO, PTO, PD)', 'Tôm tẩm bột', 'Chả cá surimi'],
    keyMarkets: [
      { market: 'Nhật Bản', share: 42, growthYoY: 9, status: 'Tăng ổn định', note: 'Khách hàng lâu năm tiêu thụ tôm PTO và duỗi' },
      { market: 'EU & Anh', share: 28, growthYoY: 14, status: 'Tăng ổn định', note: 'Thị trường tiêu chuẩn cao' },
      { market: 'Úc & Canada', share: 20, growthYoY: 16, status: 'Tăng mạnh', note: 'Thị trường tiềm năng tiêu thụ mạnh tôm sú' },
      { market: 'Khác', share: 10, growthYoY: 8, status: 'Tăng ổn định', note: 'Nội địa' },
    ],
    farmingAutonomy: {
      rate: '30% - 35%',
      description: 'Nhà máy chế biến lâu đời tại Cà Mau, mạng lưới thu mua vệ tinh sâu rộng tại vùng tôm Cà Mau và Bạc Liêu.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 209.9, netProfit: 16.9, growthYoY: 12.5 },
    q3Forecast: {
      rating: 'TĂNG TRƯỞNG TÍCH CỰC',
      ratingBadgeColor: 'emerald',
      revenueEst: 282.9,
      profitEst: 26.6,
      revenueGrowthYoY: 20.6,
      profitGrowthYoY: 20.8,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 282,9 tỷ VNĐ (+20,6% YoY vs 234,7 tỷ), LNST đạt 26,6 tỷ VNĐ (+20,8% YoY vs 22,0 tỷ)',
        'Lũy kế 9T/2026 đạt 648,5 tỷ VNĐ doanh thu và 54,7 tỷ VNĐ LNST nhờ ổn định đơn hàng thủy sản xuất khẩu sang Nhật Bản & EU',
      ],
      headwinds: ['Quy mô vốn nhỏ, thanh khoản thấp trên sàn UPCoM'],
      vasepSignal: 'Seaprimexco (CAT) công bố BCTC Q3/2026 tăng trưởng đồng đều cả doanh thu (+20,6%) lẫn lợi nhuận sau thuế (+20,8% YoY).',
    },
  },

  // --- NHÓM ĐẶC THÙ: NGHÊU & BỘT CÁ / SURIMI ---
  {
    ticker: 'ABT',
    name: 'CTCP XNK Thủy sản Bến Tre (Aquatex Bến Tre)',
    exchange: 'HOSE',
    category: 'Nghêu & Nhuyễn thể',
    avatarColor: 'from-emerald-600 to-teal-500',
    marketCap: 683,
    pe: 4.3,
    pb: 1.02,
    currentPrice: 56.9,
    mainProducts: ['Nghêu trắng, nghêu lụa đông lạnh (Clam)', 'Nghêu nguyên con hút chân không', 'Cá tra fillet Bến Tre'],
    keyMarkets: [
      { market: 'Châu Âu (EU)', share: 65, growthYoY: 24, status: 'Tăng mạnh', note: 'Ý, Tây Ban Nha, Bồ Đào Nha tiêu thụ >65% sản lượng nghêu ABT' },
      { market: 'Nhật Bản & Mỹ', share: 20, growthYoY: 12, status: 'Tăng ổn định', note: 'Phân khúc nhà hàng hải sản cao cấp' },
      { market: 'Nội địa & Khác', share: 15, growthYoY: 15, status: 'Tăng ổn định', note: 'Kênh siêu thị Co.opmart, WinMart' },
    ],
    farmingAutonomy: {
      rate: 'Vùng nuôi nghêu MSC độc quyền',
      areaHa: 1500,
      description: 'Sở hữu vùng nuôi nghêu Bến Tre đạt chứng nhận MSC (Khai thác thủy sản bền vững) đầu tiên và duy nhất tại Đông Nam Á.',
      feedSelfSufficient: true,
    },
    q2Actual: { revenue: 214.1, netProfit: 51.6, growthYoY: -16.4 },
    q3Forecast: {
      rating: 'KHẢ QUAN',
      ratingBadgeColor: 'teal',
      revenueEst: 227.9,
      profitEst: 44.1,
      revenueGrowthYoY: 18.2,
      profitGrowthYoY: 9.5,
      drivers: [
        'BCTC Hợp nhất Q3/2026 chính thức: Doanh thu thuần đạt 227,9 tỷ VNĐ (+18,2% YoY), lợi nhuận gộp đạt 67,8 tỷ VNĐ (biên lãi gộp 29,8%)',
        'LNST Q3/2026 đạt 44,1 tỷ VNĐ (+9,5% YoY); lũy kế 9T/2026 đạt 629,8 tỷ doanh thu (+17,9% YoY) và 117,9 tỷ VNĐ LNST',
        'Nhuyễn thể có vỏ toàn ngành 11T/2026 đạt 287 triệu USD (+22,0% YoY) hỗ trợ biên lợi nhuận cao tại Nam Âu',
      ],
      headwinds: ['Rủi ro biến đổi khí hậu / nước ngọt xâm nhập ảnh hưởng sản lượng bãi nghêu Bến Tre'],
      vasepSignal: 'Aquatex Bến Tre (ABT) giữ biên lãi gộp 29,8% trong BCTC Q3/2026; xuất khẩu nhuyễn thể có vỏ 11T/2026 tăng mạnh +22,0% YoY (287 tr USD).',
    },
  },
  {
    ticker: 'KHS',
    name: 'CTCP Kiên Hùng',
    exchange: 'HNX',
    category: 'Surimi & Bột cá',
    avatarColor: 'from-purple-600 to-indigo-500',
    marketCap: 158,
    pe: 2.8,
    pb: 0.65,
    currentPrice: 11.3,
    mainProducts: ['Bột cá độ đạm cao (Fishmeal 60-65% đạm)', 'Chả cá & Surimi xuất khẩu', 'Mực, bạch tuộc đông lạnh Kiên Giang'],
    keyMarkets: [
      { market: 'Nội địa & Trung Quốc (Bột cá)', share: 45, growthYoY: 14, status: 'Tăng ổn định', note: 'Bán cho các tập đoàn thức ăn chăn nuôi CP, De Heus, Japfa' },
      { market: 'Hàn Quốc & Nhật (Surimi)', share: 35, growthYoY: 18, status: 'Tăng mạnh', note: 'Hàn Quốc nhập khẩu lượng lớn chả cá làm bánh Odeng' },
      { market: 'ASEAN & Khác', share: 20, growthYoY: 10, status: 'Tăng ổn định', note: 'Thái Lan, Đài Loan' },
    ],
    farmingAutonomy: {
      rate: 'Hải sản khai thác biển',
      description: 'Cụm nhà máy chế biến bột cá và surimi hiện đại ngay tại cảng cá Tắc Cậu (Kiên Giang), nguồn cá biển tươi dồi dào.',
      feedSelfSufficient: true,
    },
    q2Actual: { revenue: 205.1, netProfit: 20.3, growthYoY: 80.4 },
    q3Forecast: {
      rating: 'ĐI NGANG',
      ratingBadgeColor: 'amber',
      revenueEst: 171.6,
      profitEst: 7.5,
      revenueGrowthYoY: 1.5,
      profitGrowthYoY: 1.2,
      drivers: [
        'BCTC Q3/2026 chính thức: Doanh thu thuần đạt 171,6 tỷ VNĐ (+1,5% YoY), LNST đạt 7,5 tỷ VNĐ (+1,2% YoY); lũy kế 9T đạt 563,7 tỷ DT và 36,9 tỷ LNST',
        'Dòng tiền hoạt động kinh doanh 9T/2026 dương mạnh +142,7 tỷ VNĐ, giúp cắt giảm nợ vay ngắn hạn từ 116,1 tỷ xuống còn 38,3 tỷ VNĐ',
        'Mực & bạch tuộc toàn ngành 11T/2026 đạt 782,7 triệu USD (+14,3% YoY) cùng tái cấu trúc chi nhánh bột cá hỗ trợ KHS',
      ],
      headwinds: ['Chiến dịch kiểm soát thẻ vàng IUU gắt gao tại vùng biển Kiên Giang ảnh hưởng đến nguồn cung cá tạp nguyên liệu'],
      vasepSignal: 'KHS giữ LNST đi ngang (+1,2% YoY) trong Q3/2026 nhưng CFO 9T dương +142,7 tỷ và giảm 67% nợ ngắn hạn; mực & bạch tuộc 11T tăng +14,3%.',
    },
  },
  // --- NHÓM THỦY SẢN ĐA NGÀNH & TỔNG CÔNG TY ---
  {
    ticker: 'SEA',
    name: 'Tổng Công ty Thủy sản Việt Nam - CTCP (Seaprodex)',
    exchange: 'UPCoM',
    category: 'Thủy sản Đa ngành',
    avatarColor: 'from-sky-600 to-teal-500',
    marketCap: 5250,
    pe: 22.9,
    pb: 2.05,
    currentPrice: 42.0,
    mainProducts: [
      'Chế biến & xuất khẩu tôm, mực, bạch tuộc, cá biển',
      'Cảng cá, kho lạnh & dịch vụ hậu cần nghề cá',
      'Sở hữu chi phối & liên kết nhiều doanh nghiệp thủy sản (CAT, Đồ hộp Hạ Long...)',
    ],
    keyMarkets: [
      { market: 'Nhật Bản & Hàn Quốc', share: 42, growthYoY: 11, status: 'Tăng ổn định', note: 'Thị trường truyền thống cho hải sản chế biến và surimi' },
      { market: 'Châu Âu (EU) & Mỹ', share: 33, growthYoY: 9, status: 'Tăng ổn định', note: 'Đóng góp lớn qua các công ty con và liên kết xuất khẩu' },
      { market: 'Nội địa & Dịch vụ hậu cần', share: 25, growthYoY: 14, status: 'Tăng mạnh', note: 'Thu nhập ổn định từ hệ thống kho lạnh, mặt bằng & cổ tức liên kết' },
    ],
    farmingAutonomy: {
      rate: 'Hệ sinh thái liên kết & kho lạnh',
      description: 'Tổng công ty đầu ngành nắm hệ sinh thái công ty thành viên xuất khẩu thủy sản, cảng cá và quỹ bất động sản thương mại giá trị lớn.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 247.9, netProfit: 50.5, growthYoY: 12.0 },
    q3Forecast: {
      rating: 'KHẢ QUAN',
      ratingBadgeColor: 'cyan',
      revenueEst: 151.8,
      profitEst: 56.5,
      revenueGrowthYoY: 5.0,
      profitGrowthYoY: 10.0,
      drivers: [
        'BCTC Hợp nhất cập nhật trực tiếp từ DB: biên lãi gộp ~23,5%, lợi nhuận từ công ty liên doanh liên kết đóng góp trọng yếu vào LNST',
        'Cơ cấu tài chính lành mạnh, nguồn thu đều từ dịch vụ kho lạnh hậu cần thủy sản và cổ tức các đơn vị thành viên',
      ],
      headwinds: ['Tỷ lệ trích Quỹ Khen thưởng Phúc lợi (~11,8%) làm P/E thực tế cao hơn P/E báo cáo; thanh khoản cổ phiếu UPCoM còn hạn chế'],
      vasepSignal: 'Seaprodex (SEA) hưởng lợi gián tiếp từ đà tăng trưởng xuất khẩu toàn ngành thủy sản và nguồn thu liên kết ổn định.',
    },
  },
  {
    ticker: 'SJ1',
    name: 'CTCP Nông nghiệp Hùng Hậu (Thủy sản Số 1)',
    exchange: 'HNX',
    category: 'Thủy sản Đa ngành',
    avatarColor: 'from-indigo-600 to-cyan-500',
    marketCap: 834,
    pe: 25.3,
    pb: 1.33,
    currentPrice: 19.4,
    mainProducts: [
      'Tôm tẩm bột, tôm Nobashi & thủy sản giá trị gia tăng (VAP)',
      'Cá tra, cá biển đông lạnh xuất khẩu',
      'Nông sản & thực phẩm chế biến xuất khẩu',
    ],
    keyMarkets: [
      { market: 'Nhật Bản', share: 45, growthYoY: 10, status: 'Tăng ổn định', note: 'Thế mạnh gia công thủy sản giá trị gia tăng (VAP) chuẩn Nhật' },
      { market: 'Châu Âu (EU) & Mỹ', share: 35, growthYoY: 8, status: 'Tăng ổn định', note: 'Chuỗi siêu thị & kênh bán lẻ thực phẩm đông lạnh' },
      { market: 'Hàn Quốc & Nội địa', share: 20, growthYoY: 12, status: 'Tăng ổn định', note: 'Mở rộng thực phẩm chế biến sẵn mang thương hiệu Hùng Hậu' },
    ],
    farmingAutonomy: {
      rate: 'Chế biến sâu VAP & liên kết vùng nuôi',
      description: 'Tập trung mạnh vào khâu chế biến sâu (tôm tẩm bột, sản phẩm tiện lợi) xuất khẩu sang Nhật Bản và EU giúp tối ưu giá trị gia tăng.',
      feedSelfSufficient: false,
    },
    q2Actual: { revenue: 741.7, netProfit: 4.6, growthYoY: 0 },
    q3Forecast: {
      rating: 'KHẢ QUAN',
      ratingBadgeColor: 'cyan',
      revenueEst: 434.7,
      profitEst: 26.3,
      revenueGrowthYoY: 10.0,
      profitGrowthYoY: 20.0,
      drivers: [
        'BCTC Hợp nhất cập nhật tự động từ DB: cải thiện biên lợi nhuận gộp ở mảng chế biến sâu VAP xuất khẩu Nhật Bản & EU',
        'Cổ tức tiền mặt duy trì đều đặn (~3,4%/năm), trích lập Quỹ KTPL ở mức thấp (~3%)',
      ],
      headwinds: ['Chịu biến động giá nguyên liệu tôm/cá đầu vào và chi phí logistics container lạnh sang EU/Mỹ'],
      vasepSignal: 'SJ1 hưởng lợi khi nhu cầu hàng thủy sản chế biến sâu (VAP) tại Nhật Bản và EU phục hồi ổn định.',
    },
  },
];

// -------------------------------------------------------------
// DỮ LIỆU BẢNG GIÁ NGUYÊN LIỆU HÀNG TUẦN THỰC TẾ TỪ VASEP
// -------------------------------------------------------------
export const WEEKLY_MATERIAL_PRICES: RawMaterialWeeklyPrice[] = [
  {
    period: '21/11 – 27/11/2026',
    dateFormatted: '27/11/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 36800, // VASEP cuối T11/2026: 35.000 - 38.500 đ/kg
    pangasius_change_wow: 300,
    pangasius_fingerling: 54000, // VASEP T11/2026: 50.000 - 58.000 đ/kg
    white_shrimp_100: 90000, // VASEP 85.000 - 130.000 đ/kg (cỡ 50-100 con)
    white_shrimp_50: 112000,
    white_shrimp_30: 130000,
    black_tiger_shrimp_30: 162000, // VASEP 140.000 - 175.000 đ/kg (cỡ 30-40 con)
    clam_mussel: 29500,
    tilapia: 47500,
  },
  {
    period: '14/11 – 20/11/2026',
    dateFormatted: '20/11/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 36500,
    pangasius_change_wow: 0,
    pangasius_fingerling: 53000,
    white_shrimp_100: 90500,
    white_shrimp_50: 112000,
    white_shrimp_30: 131000,
    black_tiger_shrimp_30: 162000,
    clam_mussel: 29500,
    tilapia: 47500,
  },
  {
    period: '31/10 – 06/11/2026',
    dateFormatted: '06/11/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 36500, // VASEP tuần đầu T11: 35.000 - 38.000 đ/kg
    pangasius_change_wow: 1500,
    pangasius_fingerling: 52500, // VASEP Đồng Tháp: 50.000 - 55.000 đ/kg
    white_shrimp_100: 91000,
    white_shrimp_50: 112500,
    white_shrimp_30: 132000,
    black_tiger_shrimp_30: 162000,
    clam_mussel: 29500,
    tilapia: 47500,
  },
  {
    period: '24/10 – 30/10/2026',
    dateFormatted: '30/10/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 35000,
    pangasius_change_wow: 500,
    pangasius_fingerling: 54000,
    white_shrimp_100: 92000,
    white_shrimp_50: 114000,
    white_shrimp_30: 133500,
    black_tiger_shrimp_30: 162000,
    clam_mussel: 29000,
    tilapia: 47000,
  },
  {
    period: '17/10 – 23/10/2026',
    dateFormatted: '23/10/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 34500, // VASEP báo cáo tháng 10: 33.000 - 37.000 đ/kg
    pangasius_change_wow: 500,
    pangasius_fingerling: 55000, // 52.000 - 58.000 đ/kg
    white_shrimp_100: 92000,
    white_shrimp_50: 114000,
    white_shrimp_30: 134000,
    black_tiger_shrimp_30: 162000,
    clam_mussel: 29000,
    tilapia: 47000,
  },
  {
    period: '10/10 – 16/10/2026',
    dateFormatted: '16/10/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 34000,
    pangasius_change_wow: 1000,
    pangasius_fingerling: 56000,
    white_shrimp_100: 91500,
    white_shrimp_50: 113000,
    white_shrimp_30: 133000,
    black_tiger_shrimp_30: 161000,
    clam_mussel: 28500,
    tilapia: 46500,
  },
  {
    period: '03/10 – 09/10/2026',
    dateFormatted: '09/10/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 33000,
    pangasius_change_wow: 0,
    pangasius_fingerling: 57000,
    white_shrimp_100: 91000,
    white_shrimp_50: 112500,
    white_shrimp_30: 132500,
    black_tiger_shrimp_30: 160000,
    clam_mussel: 28500,
    tilapia: 46500,
  },
  {
    period: '26/9 – 02/10/2026',
    dateFormatted: '02/10/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 33000, // 32.000 - 34.500
    pangasius_change_wow: 500,
    pangasius_fingerling: 58500, // 52.000 - 65.000
    white_shrimp_100: 91000,
    white_shrimp_50: 112000,
    white_shrimp_30: 132000,
    black_tiger_shrimp_30: 160000,
    clam_mussel: 28500,
    tilapia: 46500,
  },
  {
    period: '19/9 – 25/9/2026',
    dateFormatted: '25/09/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 32500, // 31.000 - 34.000
    pangasius_change_wow: 1000,
    pangasius_fingerling: 58500, // 52.000 - 65.000
    white_shrimp_100: 90000,
    white_shrimp_50: 110000,
    white_shrimp_30: 130000,
    black_tiger_shrimp_30: 158000,
    clam_mussel: 28000,
    tilapia: 46000,
  },
  {
    period: '12/9 – 18/9/2026',
    dateFormatted: '18/09/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 31500,
    pangasius_change_wow: 500,
    pangasius_fingerling: 51500,
    white_shrimp_100: 89000,
    white_shrimp_50: 108000,
    white_shrimp_30: 129000,
    black_tiger_shrimp_30: 156000,
    clam_mussel: 27500,
    tilapia: 45000,
  },
  {
    period: '05/9 – 11/9/2026',
    dateFormatted: '11/09/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 31000,
    pangasius_change_wow: 500,
    pangasius_fingerling: 50000,
    white_shrimp_100: 88000,
    white_shrimp_50: 107000,
    white_shrimp_30: 127000,
    black_tiger_shrimp_30: 155000,
    clam_mussel: 27000,
    tilapia: 44000,
  },
  {
    period: '29/8 – 04/9/2026',
    dateFormatted: '04/09/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 30500,
    pangasius_change_wow: 0,
    pangasius_fingerling: 48000,
    white_shrimp_100: 88000,
    white_shrimp_50: 106000,
    white_shrimp_30: 126000,
    black_tiger_shrimp_30: 153000,
    clam_mussel: 26500,
    tilapia: 44000,
  },
  {
    period: '22/8 – 28/8/2026',
    dateFormatted: '28/08/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 30500,
    pangasius_change_wow: 500,
    pangasius_fingerling: 47000,
    white_shrimp_100: 87000,
    white_shrimp_50: 105000,
    white_shrimp_30: 125000,
    black_tiger_shrimp_30: 152000,
    clam_mussel: 26000,
    tilapia: 43000,
  },
  {
    period: '15/8 – 21/8/2026',
    dateFormatted: '21/08/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 30000,
    pangasius_change_wow: 0,
    pangasius_fingerling: 46000,
    white_shrimp_100: 86000,
    white_shrimp_50: 104000,
    white_shrimp_30: 124000,
    black_tiger_shrimp_30: 150000,
    clam_mussel: 26000,
    tilapia: 43000,
  },
  {
    period: '01/8 – 07/8/2026',
    dateFormatted: '07/08/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 29500,
    pangasius_change_wow: 500,
    pangasius_fingerling: 44000,
    white_shrimp_100: 85000,
    white_shrimp_50: 103000,
    white_shrimp_30: 122000,
    black_tiger_shrimp_30: 148000,
    clam_mussel: 25000,
    tilapia: 42000,
  },
  {
    period: '15/7 – 21/7/2026',
    dateFormatted: '21/07/2026',
    region: 'Đồng Tháp / An Giang / Cà Mau',
    pangasius_white_meat: 29000,
    pangasius_change_wow: 0,
    pangasius_fingerling: 43000,
    white_shrimp_100: 84000,
    white_shrimp_50: 102000,
    white_shrimp_30: 120000,
    black_tiger_shrimp_30: 147000,
    clam_mussel: 25000,
    tilapia: 41000,
  },
];

// -------------------------------------------------------------
// DỮ LIỆU XUẤT KHẨU TOÀN NGÀNH VASEP 11 THÁNG 2026 (CẬP NHẬT T11/2026)
// -------------------------------------------------------------
export const VASEP_SECTOR_STATS: VasepMarketData[] = [
  {
    sector: 'Cá tra',
    total8mUSD: 1500,
    growth8mYoY: 10.0,
    augustUSD: 205,
    augustGrowthYoY: 6.0,
    total9mUSD: 1740,
    growth9mYoY: 10.7,
    septemberUSD: 214,
    septemberGrowthYoY: 18.6,
    total10mUSD: 1982,
    growth10mYoY: 11.0,
    octoberUSD: 249,
    octoberGrowthYoY: 14.9,
    total11mUSD: 2190,
    growth11mYoY: 10.5,
    novemberUSD: 208,
    novemberGrowthYoY: 14.5,
    topMarkets: [
      { country: 'Trung Quốc & HK', val8mUSD: 417, val9mUSD: 485, growthYoY: 28.5, sharePercent: 27.9 },
      { country: 'Hoa Kỳ', val8mUSD: 225, val9mUSD: 258, growthYoY: -12.9, sharePercent: 14.8 },
      { country: 'Châu Âu (EU)', val8mUSD: 185, val9mUSD: 212, growthYoY: 9.5, sharePercent: 12.2 },
      { country: 'Brazil', val8mUSD: 125, val9mUSD: 145, growthYoY: 25.8, sharePercent: 8.3 },
      { country: 'CPTPP (ASEAN, Nhật, Mexico)', val8mUSD: 310, val9mUSD: 360, growthYoY: 11.8, sharePercent: 20.7 },
    ],
    marketDrivers: 'Cá tra 11 tháng đạt gần 2,19 tỷ USD (+10.5% YoY); riêng tháng 11 tiếp tục tăng mạnh +14.5% YoY nhờ nhu cầu phục vụ cuối năm tại Trung Quốc, ASEAN và EU, cùng giá nguyên liệu thịt trắng giữ vùng 35.000 - 38.500 đ/kg.',
  },
  {
    sector: 'Tôm',
    total8mUSD: 2800,
    growth8mYoY: 12.0,
    augustUSD: 410,
    augustGrowthYoY: 14.0,
    total9mUSD: 3750,
    growth9mYoY: 11.0,
    septemberUSD: 467,
    septemberGrowthYoY: 3.9,
    total10mUSD: 4220,
    growth10mYoY: 9.0,
    octoberUSD: 474,
    octoberGrowthYoY: -4.9,
    total11mUSD: 4610,
    growth11mYoY: 8.0,
    novemberUSD: 390,
    novemberGrowthYoY: 0.5,
    topMarkets: [
      { country: 'Hoa Kỳ', val8mUSD: 520, val9mUSD: 690, growthYoY: -19.1, sharePercent: 18.4 },
      { country: 'Trung Quốc & HK', val8mUSD: 450, val9mUSD: 605, growthYoY: 19.5, sharePercent: 16.1 },
      { country: 'Nhật Bản', val8mUSD: 430, val9mUSD: 575, growthYoY: 9.8, sharePercent: 15.3 },
      { country: 'Châu Âu (EU)', val8mUSD: 360, val9mUSD: 485, growthYoY: 16.8, sharePercent: 12.9 },
      { country: 'Hàn Quốc & Úc', val8mUSD: 380, val9mUSD: 510, growthYoY: 11.2, sharePercent: 13.6 },
    ],
    marketDrivers: 'Tôm dẫn đầu toàn ngành 11 tháng đạt gần 4,61 tỷ USD (+8.0% YoY, ~40% tổng kim ngạch); riêng tháng 11 chỉ nhích nhẹ +0.5% do chịu tác động rà soát thuế chống bán phá giá (POR20) tại Mỹ và áp lực nguồn cung từ Ecuador, Ấn Độ.',
  },
  {
    sector: 'Cá ngừ',
    total8mUSD: 660,
    growth8mYoY: 15.0,
    augustUSD: 85,
    augustGrowthYoY: 12.0,
    total9mUSD: 742,
    growth9mYoY: 14.5,
    septemberUSD: 82,
    septemberGrowthYoY: 8.0,
    total10mUSD: 841,
    growth10mYoY: 13.4,
    octoberUSD: 99,
    octoberGrowthYoY: 5.8,
    total11mUSD: 896.9,
    growth11mYoY: 6.5,
    novemberUSD: 56,
    novemberGrowthYoY: 24.7,
    topMarkets: [
      { country: 'Hoa Kỳ', val8mUSD: 290, val9mUSD: 325, growthYoY: 12.0, sharePercent: 43.8 },
      { country: 'Châu Âu (EU)', val8mUSD: 145, val9mUSD: 165, growthYoY: 18.0, sharePercent: 22.2 },
      { country: 'CPTPP & Khác', val8mUSD: 225, val9mUSD: 252, growthYoY: 15.0, sharePercent: 34.0 },
    ],
    marketDrivers: 'Cá ngừ tháng 11 bứt phá mạnh mẽ +24.7% YoY, đưa kim ngạch 11 tháng đạt 896,9 triệu USD (+6.5% YoY).',
  },
  {
    sector: 'Mực & Bạch tuộc',
    total8mUSD: 505,
    growth8mYoY: 14.0,
    augustUSD: 68,
    augustGrowthYoY: 13.5,
    total9mUSD: 572,
    growth9mYoY: 14.1,
    septemberUSD: 67,
    septemberGrowthYoY: 13.8,
    total10mUSD: 695,
    growth10mYoY: 14.4,
    octoberUSD: 78,
    octoberGrowthYoY: 14.8,
    total11mUSD: 782.7,
    growth11mYoY: 14.3,
    novemberUSD: 88,
    novemberGrowthYoY: 13.1,
    topMarkets: [
      { country: 'Hàn Quốc', val8mUSD: 195, val9mUSD: 220, growthYoY: 15.2, sharePercent: 38.5 },
      { country: 'Nhật Bản', val8mUSD: 140, val9mUSD: 158, growthYoY: 11.4, sharePercent: 27.6 },
      { country: 'EU & ASEAN', val8mUSD: 110, val9mUSD: 126, growthYoY: 16.0, sharePercent: 22.0 },
    ],
    marketDrivers: 'Mực và bạch tuộc 11 tháng đạt 782,7 triệu USD (+14.3% YoY; riêng tháng 11 +13.1%), hỗ trợ nhóm doanh nghiệp khai thác & chế biến hải sản biển như KHS.',
  },
  {
    sector: 'Nhuyễn thể 2 vỏ',
    total8mUSD: 195,
    growth8mYoY: 20.5,
    augustUSD: 26,
    augustGrowthYoY: 21.0,
    total9mUSD: 224,
    growth9mYoY: 21.5,
    septemberUSD: 29,
    septemberGrowthYoY: 22.0,
    total10mUSD: 256,
    growth10mYoY: 21.8,
    octoberUSD: 32,
    octoberGrowthYoY: 22.1,
    total11mUSD: 287,
    growth11mYoY: 22.0,
    novemberUSD: 31,
    novemberGrowthYoY: 21.5,
    topMarkets: [
      { country: 'Ý (Italy)', val8mUSD: 75, val9mUSD: 86, growthYoY: 25.0, sharePercent: 38.6 },
      { country: 'Tây Ban Nha', val8mUSD: 48, val9mUSD: 55, growthYoY: 19.0, sharePercent: 24.5 },
      { country: 'Bồ Đào Nha & Pháp', val8mUSD: 32, val9mUSD: 37, growthYoY: 14.0, sharePercent: 16.7 },
      { country: 'Nhật Bản & Mỹ', val8mUSD: 24, val9mUSD: 28, growthYoY: 10.0, sharePercent: 12.3 },
    ],
    marketDrivers: 'VASEP ghi nhận nhuyễn thể có vỏ 11 tháng 2026 đạt 287 triệu USD (+22.0% YoY). Nghêu sạch Bến Tre đạt chuẩn MSC (ABT) đạt biên lãi gộp Q3 tới 29.8%.',
  },
  {
    sector: 'Surimi & Chả cá',
    total8mUSD: 215,
    growth8mYoY: 8.8,
    augustUSD: 32,
    augustGrowthYoY: 11.0,
    total9mUSD: 250,
    growth9mYoY: 9.1,
    septemberUSD: 35,
    septemberGrowthYoY: 9.5,
    total10mUSD: 286,
    growth10mYoY: 9.4,
    octoberUSD: 36,
    octoberGrowthYoY: 10.2,
    total11mUSD: 320,
    growth11mYoY: 9.8,
    novemberUSD: 34,
    novemberGrowthYoY: 11.0,
    topMarkets: [
      { country: 'Hàn Quốc', val8mUSD: 85, val9mUSD: 98, growthYoY: 16.0, sharePercent: 39.2 },
      { country: 'Thái Lan', val8mUSD: 42, val9mUSD: 49, growthYoY: 9.0, sharePercent: 19.6 },
      { country: 'Trung Quốc', val8mUSD: 38, val9mUSD: 44, growthYoY: 11.5, sharePercent: 17.6 },
      { country: 'Nhật Bản', val8mUSD: 30, val9mUSD: 35, growthYoY: 5.5, sharePercent: 14.0 },
    ],
    marketDrivers: 'Hàn Quốc duy trì nhu cầu nhập khẩu chả cá làm bánh Odeng; KHS hoàn tất tái cấu trúc chấm dứt chi nhánh bột cá trong Q3 để tập trung vào surimi.',
  },
];
