import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { StockCompareClient } from '@/components/compare/StockCompareClient'
import { getStockComparePayload } from '@/lib/stock-compare-service'

export const metadata: Metadata = {
  title: 'So Sánh Cổ Phiếu Trực Tiếp (2–4 Mã) · Định Giá, P/E Thực KTPL & BCTC | Dữ Liệu Đầu Tư',
  description:
    'Công cụ so sánh trực tiếp 2 đến 4 cổ phiếu Việt Nam trên cùng màn hình: hiệu suất giá tương đối, biểu đồ Radar 5 trục, xu hướng BCTC nhiều kỳ, P/E thực sau Quỹ KTPL, ROE, tăng trưởng và cổ tức.',
  alternates: {
    canonical: '/so-sanh',
  },
}

export const dynamic = 'force-dynamic'

const DEFAULT_SYMBOLS = ['HPG', 'HSG', 'NKG']

export default async function SoSanhPage({
  searchParams,
}: {
  searchParams?: Promise<{ ma?: string; symbols?: string }>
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

  const initialSymbols = parsed.length > 0 ? parsed : DEFAULT_SYMBOLS
  const initialPayload = await getStockComparePayload(initialSymbols, 'annual', '1y')

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d11] text-foreground">
      <SiteHeader />
      <main className="flex-1 pb-12">
        <StockCompareClient initialPayload={initialPayload} />
      </main>
    </div>
  )
}
