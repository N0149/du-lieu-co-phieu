import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { CustomsTradeViewer } from '@/components/customs-trade-viewer'
import { AuthGate } from '@/components/auth/AuthGate'
import { TradeBalanceChart, type TradeBalancePoint } from '@/components/TradeBalanceChart'
import { createLiveJsonReader } from '@/lib/live-json-cache'
import tradeBalanceFallback from '@/data/customs_trade_balance.json'

export const revalidate = 1800

const getLiveTradeBalance = createLiveJsonReader<TradeBalancePoint[]>(
  'data/customs_trade_balance.json',
  (tradeBalanceFallback ?? []) as TradeBalancePoint[],
)

export const metadata: Metadata = {
  title: 'Thống Kê Xuất Nhập Khẩu - Phân Tích Chuyên Sâu Cổ Phiếu',
  description:
    'Số liệu thống kê xuất nhập khẩu hàng hóa Việt Nam theo kỳ/tháng (nguồn Tổng cục Hải quan) — phục vụ phân tích vĩ mô.',
  alternates: {
    canonical: '/xuat-nhap-khau',
  },
}

export default async function XuatNhapKhauPage() {
  const tradeBalanceData = getLiveTradeBalance()

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-[1600px] px-4 py-6">
        {/* Page heading */}
        <div className="mb-5 flex flex-col gap-4 border-b border-border pb-5">
          <p className="mb-1 text-xs font-medium uppercase tracking-widest text-primary">
            Dữ liệu · Thống kê Hải quan
          </p>
          <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground lg:text-3xl">
            Thống Kê Xuất Nhập Khẩu
          </h1>
          <p className="mt-2 max-w-3xl text-pretty text-sm text-muted-foreground">
            Số liệu xuất nhập khẩu hàng hóa theo kỳ báo cáo của Tổng cục Hải quan Việt Nam.
          </p>
        </div>

        <AuthGate
          variant="blur"
          blurHeight={420}
          title="Mở khóa Thống Kê Hải Quan & Chuỗi Giá Trị Cổ Phiếu"
          subtitle="Đăng nhập tài khoản miễn phí để xem dữ liệu 2.500+ dòng hàng hóa hải quan và hồ sơ chuỗi giá trị 57+ mã niêm yết."
          features={[
            'Số liệu xuất nhập khẩu chi tiết từng kỳ của Tổng cục Hải quan',
            'Bóc tách chuỗi giá trị liên kết trực tiếp với cổ phiếu niêm yết',
            'Đăng nhập nhanh 1-click bằng Google',
          ]}
          ctaText="Đăng nhập để xem dữ liệu xuất nhập khẩu"
          preview={<TradeBalanceChart data={tradeBalanceData} />}
        >
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-card p-12 text-sm text-muted-foreground">
                Đang khởi tạo dữ liệu thống kê xuất nhập khẩu…
              </div>
            }
          >
            <CustomsTradeViewer tradeBalanceData={tradeBalanceData} />
          </Suspense>
        </AuthGate>

        <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground">
          Ghi chú: Số liệu thống kê sơ bộ theo kỳ báo cáo (SO_BO) — có thể thay đổi khi có số
          chính thức. Đơn vị: Lượng theo ĐVT của từng mặt hàng; Trị giá tính bằng USD.
        </p>
      </main>
    </div>
  )
}
