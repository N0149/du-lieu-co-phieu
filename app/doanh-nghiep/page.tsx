import type { Metadata } from 'next'
import { DoanhNghiepRedirect } from '@/components/stock/DoanhNghiepRedirect'

export const metadata: Metadata = {
  title: 'Hồ Sơ Doanh Nghiệp & BCTC 16 Năm · Dữ Liệu Đầu Tư',
  description:
    'Tra cứu chuyên sâu hồ sơ doanh nghiệp, BCTC 16 năm, định giá P/E – P/B, cổ tức, giao dịch nội bộ và tín hiệu thực địa cổ phiếu Việt Nam.',
}

export default function DoanhNghiepPage() {
  return <DoanhNghiepRedirect />
}
