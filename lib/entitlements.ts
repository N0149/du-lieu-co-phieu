// ─────────────────────────────────────────────────────────────────────────────
// lib/entitlements.ts — Nguồn chân lý duy nhất (Single Source of Truth)
// cho mô hình Freemium & Paywall của Dữ Liệu Đầu Tư (dulieudautu.com).
//
// An toàn cho cả Server Component, Route Handler và Client Component.
// ─────────────────────────────────────────────────────────────────────────────

import { isAdminEmail, isVipUser } from './admin-auth'

export type UserTier = 'guest' | 'member' | 'vip'

export const VIP_PLANS = [
  {
    id: '1_month',
    name: '1 Tháng',
    days: 30,
    price: 95_000,
    priceFormatted: '95.000 đ',
    label: 'Gói 1 Tháng (95.000 đ)',
    period: 'tháng',
    monthlyEquivalent: '95.000 đ / tháng',
    description: 'Trải nghiệm toàn diện các tính năng độc quyền cho 1 kỳ công bố',
    badge: null as string | null,
    popular: false,
    savings: null as string | null,
  },
  {
    id: '6_months',
    name: '6 Tháng',
    days: 180,
    price: 495_000,
    priceFormatted: '495.000 đ',
    label: 'Gói 6 Tháng (495.000 đ)',
    period: '6 tháng',
    monthlyEquivalent: '82.500 đ / tháng',
    description: 'Lựa chọn được ưa chuộng nhất, theo sát 2 kỳ báo cáo tài chính',
    badge: '★ Phổ biến nhất' as string | null,
    popular: true,
    savings: 'Tiết kiệm 13%' as string | null,
  },
  {
    id: '1_year',
    name: '1 Năm',
    days: 365,
    price: 890_000,
    priceFormatted: '890.000 đ',
    label: 'Gói 1 Năm (890.000 đ)',
    period: 'năm',
    monthlyEquivalent: '74.100 đ / tháng',
    description: 'Đồng hành cả chu kỳ kinh doanh 4 quý, mùa ĐHĐCĐ & chia cổ tức',
    badge: '🔥 Tiết kiệm 22%' as string | null,
    popular: false,
    savings: 'Chỉ ~74k / tháng' as string | null,
  },
] as const

export type VipPlanId = (typeof VIP_PLANS)[number]['id']
export type VipPlan = (typeof VIP_PLANS)[number]

export const MIN_VIP_AMOUNT = VIP_PLANS[0].price

export function getVipPlanById(planId?: string | null): VipPlan | null {
  if (!planId) return null
  return VIP_PLANS.find((p) => p.id === planId) ?? null
}

/**
 * Quy đổi số tiền chuyển khoản (VND) sang gói VIP tương ứng (dùng cho SePay/Casso Webhook).
 */
export function resolveVipPlanByAmount(amount: number): VipPlan | null {
  if (!Number.isFinite(amount) || amount < MIN_VIP_AMOUNT) return null
  if (amount >= 890_000) return VIP_PLANS[2]
  if (amount >= 495_000) return VIP_PLANS[1]
  return VIP_PLANS[0]
}

/** Thông tin thanh toán chuẩn duy nhất toàn hệ thống */
export const BANK_PAYMENT_INFO = {
  bankName: 'TPBank',
  bankFullName: 'Ngân hàng TMCP Tiên Phong',
  accountNumber: '0000 4944 263',
  accountOwner: 'NGUYEN TRUNG NHAT',
  qrImage: '/qr-tpbank.jpg',
  zaloContact: '0983.627.018',
  zaloLink: 'https://zalo.me/0983627018',
  transferPrefix: 'nap',
} as const

/** Hạn mức sử dụng thống nhất giữa Backend (rate-limiter / content-guard) và UI */
export const TIER_QUOTAS = {
  mcpDailyCalls: {
    guest: 5,
    member: 5,
    vip: 45,
  },
  mcpDailyTickers: {
    guest: 3,
    member: 3,
    vip: 15,
  },
  webDocsDailyTickers: {
    guest: 0,
    member: 25,
    vip: 80,
  },
} as const

export const MEMBER_PRIVILEGES = [
  'Mở khóa đầy đủ BCTC 16 năm, Thuyết minh, ĐHĐCĐ & Báo cáo thường niên',
  'Đồng bộ Danh mục theo dõi (Watchlist) không giới hạn trên mọi thiết bị',
  'Xuất bảng số liệu BCTC ra Excel/CSV & thảo luận cộng đồng',
  'Đăng nhập miễn phí trong 3 giây bằng tài khoản Google',
] as const

export const VIP_PRIVILEGES = [
  'Toàn bộ Báo cáo Nghiên cứu AI (122+ mã · 158 báo cáo) & Định giá RNAV độc quyền',
  'Báo cáo Phân tích chuyên sâu độc quyền Admin & Điểm đánh giá 360°',
  'Tình báo Hàng hải chi tiết: sản lượng DWT, từng cầu bến & 100+ lượt tàu',
  'Chỉ số độc quyền: P/E thực tế sau Quỹ KTPL & Tỷ lệ trích ngoài cổ đông',
  'Kết nối MCP AI hạn mức cao (45 lượt · 15 mã/ngày) & Hộp đen chấm điểm V3.0',
] as const

export type FeatureMatrixRow = {
  category: string
  feature: string
  guest: string | boolean
  member: string | boolean
  vip: string | boolean
}

export const FREEMIUM_COMPARISON_MATRIX: FeatureMatrixRow[] = [
  {
    category: 'Dữ liệu thị trường & Tin tức',
    feature: 'Công bố thông tin 3 sàn (HOSE, HNX, UPCOM) & Tin tức tài chính realtime',
    guest: true,
    member: true,
    vip: true,
  },
  {
    category: 'Dữ liệu thị trường & Tin tức',
    feature: 'Chỉ số VN-Index, P/E – P/B lịch sử, Giao dịch Khối ngoại, Thống kê CTCK, Vĩ mô & 19 ngành ICB',
    guest: true,
    member: true,
    vip: true,
  },
  {
    category: 'Dữ liệu thị trường & Tin tức',
    feature: 'Theo dõi 52+ Hàng hóa toàn cầu (/hang-hoa) & đối chiếu cổ phiếu hưởng lợi/áp lực',
    guest: true,
    member: true,
    vip: true,
  },
  {
    category: 'Dữ liệu thị trường & Tin tức',
    feature: 'Bộ lọc 1.560+ mã cổ phiếu chuyên sâu (kèm sao chép danh sách & tiêu chí tùy chỉnh)',
    guest: 'Top 10 mã',
    member: 'Toàn bộ 1.560+ mã',
    vip: 'Toàn bộ 1.560+ mã',
  },
  {
    category: 'Phân tích Doanh nghiệp & Chuyên đề ngành',
    feature: 'Tổng quan cổ phiếu, Đồ thị nến, Sổ lệnh, Red Flag Scanner & Smart Money Radar',
    guest: true,
    member: true,
    vip: true,
  },
  {
    category: 'Phân tích Doanh nghiệp & Chuyên đề ngành',
    feature: 'BCTC đầy đủ 16 năm, Thuyết minh BCTC, Nghị quyết ĐHĐCĐ, BCTN & Kế hoạch KD',
    guest: 'Xem trước',
    member: 'Miễn phí đầy đủ',
    vip: 'Miễn phí đầy đủ',
  },
  {
    category: 'Phân tích Doanh nghiệp & Chuyên đề ngành',
    feature: 'Dữ liệu ngành Điện (40 mã NSMO/EAV), Thủy sản (14 mã Hải quan & WCI), Xuất nhập khẩu, 73+ Quỹ Mở & 6.500+ Báo cáo CTCK',
    guest: 'Xem trước',
    member: true,
    vip: true,
  },
  {
    category: 'Phân tích Doanh nghiệp & Chuyên đề ngành',
    feature: 'Đồng bộ Danh mục theo dõi (Watchlist) đa thiết bị & Xuất dữ liệu Excel/CSV',
    guest: false,
    member: true,
    vip: true,
  },
  {
    category: 'Đặc quyền Phân tích & Dữ liệu thực địa (VIP)',
    feature: 'Chỉ số P/E thực tế sau Quỹ KTPL & Tỷ lệ trích ngoài cổ đông (BĐH / HĐQT)',
    guest: false,
    member: false,
    vip: true,
  },
  {
    category: 'Đặc quyền Phân tích & Dữ liệu thực địa (VIP)',
    feature: 'Báo cáo Nghiên cứu chuyên sâu AI (122+ mã · 158 báo cáo) & Định giá RNAV',
    guest: 'Tóm tắt',
    member: 'Tóm tắt',
    vip: 'Toàn văn đầy đủ',
  },
  {
    category: 'Đặc quyền Phân tích & Dữ liệu thực địa (VIP)',
    feature: 'Báo cáo Phân tích độc quyền Admin & Điểm đánh giá toàn diện 360°',
    guest: false,
    member: false,
    vip: true,
  },
  {
    category: 'Đặc quyền Phân tích & Dữ liệu thực địa (VIP)',
    feature: 'Tình báo Cảng biển & Vận tải biển chuyên sâu (chuỗi DWT, từng cầu bến & 100+ lượt tàu)',
    guest: 'Tổng quan',
    member: 'Tổng quan',
    vip: 'Chi tiết đầy đủ',
  },
  {
    category: 'Kết nối AI qua MCP (/ket-noi-mcp)',
    feature: 'Đưa BCTC 16 năm, Thuyết minh & Dữ liệu ngành vào Claude, ChatGPT, Gemini',
    guest: false,
    member: '5 lượt · 3 mã/ngày',
    vip: '45 lượt · 15 mã/ngày',
  },
  {
    category: 'Kết nối AI qua MCP (/ket-noi-mcp)',
    feature: 'Tra cứu Điểm định giá 122+ mã & Hộp đen chấm điểm V3.0 qua MCP',
    guest: false,
    member: false,
    vip: true,
  },
]

export interface UserEntitlement {
  tier: UserTier
  isLoggedIn: boolean
  isVip: boolean
  isAdmin: boolean
  planId: string | null
  vipUntil: string | null
  vipUntilFormatted: string | null
  daysLeft: number | null
}

type EntitlementUserLike = {
  id?: string | null
  email?: string | null
  app_metadata?: Record<string, any> | null
  user_metadata?: Record<string, any> | null
} | null | undefined

/**
 * Tính toán toàn bộ quyền lợi (Entitlement) từ 1 nguồn chân lý duy nhất: Supabase Auth `app_metadata`.
 */
export function resolveUserEntitlement(user: EntitlementUserLike): UserEntitlement {
  if (!user || (!user.id && !user.email)) {
    return {
      tier: 'guest',
      isLoggedIn: false,
      isVip: false,
      isAdmin: false,
      planId: null,
      vipUntil: null,
      vipUntilFormatted: null,
      daysLeft: null,
    }
  }

  const isAdmin = isAdminEmail(user.email)
  const isVip = isAdmin || isVipUser(user)
  const appMeta = user.app_metadata || {}

  const rawUntil =
    typeof appMeta.vip_until === 'string'
      ? appMeta.vip_until
      : typeof appMeta.expires_at === 'string'
      ? appMeta.expires_at
      : null

  let vipUntilFormatted: string | null = null
  let daysLeft: number | null = null

  if (rawUntil) {
    const ts = new Date(rawUntil).getTime()
    if (!Number.isNaN(ts)) {
      vipUntilFormatted = new Date(ts).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
      const diffMs = ts - Date.now()
      daysLeft = diffMs > 0 ? Math.ceil(diffMs / (24 * 60 * 60 * 1000)) : 0
    }
  }

  const planId =
    typeof appMeta.plan === 'string' && appMeta.plan.trim()
      ? appMeta.plan.trim()
      : isVip
      ? 'vip'
      : 'free'

  return {
    tier: isVip ? 'vip' : 'member',
    isLoggedIn: true,
    isVip,
    isAdmin,
    planId,
    vipUntil: rawUntil,
    vipUntilFormatted,
    daysLeft,
  }
}

export function hasRequiredTier(currentTier: UserTier, requiredTier: 'guest' | 'member' | 'vip'): boolean {
  if (requiredTier === 'guest') return true
  if (requiredTier === 'member') return currentTier === 'member' || currentTier === 'vip'
  return currentTier === 'vip'
}
