import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { StockCompareClient } from '@/components/compare/StockCompareClient'
import {
  getStockComparePayload,
  type ComparePeriod,
  type CompareRange,
} from '@/lib/stock-compare-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isVipUser } from '@/lib/admin-auth'

export const metadata: Metadata = {
  title: 'So Sánh Cổ Phiếu Trực Tiếp (2–4 Mã) · Định Giá, P/E Thực KTPL & BCTC | Dữ Liệu Đầu Tư',
  description:
    'Công cụ so sánh trực tiếp 2 đến 4 cổ phiếu Việt Nam trên cùng màn hình: hiệu suất giá tương đối so với VN-Index, biểu đồ Radar 5 trục, xu hướng BCTC nhiều kỳ, P/E thực sau Quỹ KTPL, ROE, tăng trưởng và cổ tức.',
  alternates: {
    canonical: '/so-sanh',
  },
}

export const dynamic = 'force-dynamic'

const DEFAULT_SYMBOLS = ['HPG', 'HSG', 'NKG']
const VALID_RANGES = new Set<CompareRange>(['3m', '6m', '1y', '3y', '5y'])

export default async function SoSanhPage({
  searchParams,
}: {
  searchParams?: Promise<{ ma?: string; symbols?: string; period?: string; range?: string }>
}) {
  const sp = searchParams ? await searchParams : {}
  const raw = (sp?.ma || sp?.symbols || '').trim()
  const parsed = raw
    ? raw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))
        .slice(0, 4)
    : []

  const period: ComparePeriod = sp?.period?.toLowerCase() === 'quarter' ? 'quarter' : 'annual'
  const rawRange = (sp?.range || '1y').toLowerCase() as CompareRange
  const range: CompareRange = VALID_RANGES.has(rawRange) ? rawRange : '1y'

  const authUser = await getAuthenticatedUser()
  const isVip = Boolean(authUser?.isVip) || isVipUser(authUser)

  let initialPayload = await getStockComparePayload(
    parsed.length > 0 ? parsed : DEFAULT_SYMBOLS,
    period,
    range,
    { isVip }
  )

  // Fallback nếu URL chứa toàn mã không hợp lệ
  if (initialPayload.stocks.length === 0) {
    initialPayload = await getStockComparePayload(DEFAULT_SYMBOLS, period, range, { isVip })
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />
      <main className="flex-1 pb-12">
        <StockCompareClient initialPayload={initialPayload} />
      </main>
    </div>
  )
}
