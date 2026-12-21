import Link from 'next/link'

const FOOTER_LINKS = [
  { label: 'Bảng giá & Gói VIP', href: '/nang-cap' },
  { label: 'Điều khoản sử dụng', href: '/dieu-khoan' },
  { label: 'Chính sách bảo mật', href: '/chinh-sach-bao-mat' },
  { label: 'Báo cáo phân tích', href: '/bao-cao' },
  { label: 'Liên hệ', href: '/lien-he' },
]

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-[1600px] px-4 pt-8 pb-24 lg:pb-8">
      <div className="rounded-xl border border-white/8 bg-[#212631] shadow-[0_4px_20px_rgba(0,0,0,0.25)] p-6 sm:p-8">
        {/* Tuyên bố giới thiệu & Miễn trách nhiệm */}
        <section aria-labelledby="disclaimer-title" className="max-w-4xl">
          <h2
            id="disclaimer-title"
            className="text-base font-bold tracking-tight text-[#F0F3F6]"
          >
            Giới thiệu & Tuyên bố trách nhiệm
          </h2>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              <strong>dulieudautu.com (Dữ Liệu Đầu Tư)</strong> là cổng thông tin tài chính chuyên sâu, tổng hợp dữ liệu giao dịch, tin tức và công bố thông tin 3 sàn (HOSE, HNX, UPCOM) theo thời gian thực. Người dùng có thể tự do tra cứu tin tức, chỉ số thị trường, vĩ mô, ngành ICB và tổng quan doanh nghiệp; đăng nhập miễn phí bằng Google để mở khóa đầy đủ Bộ lọc 1.560+ mã, BCTC 16 năm, 6.500+ báo cáo phân tích và đồng bộ Danh mục theo dõi (Watchlist); hoặc nâng cấp Hội viên VIP cho các dữ liệu thực địa, Nghiên cứu AI và kết nối MCP.
            </p>
            <p>
              Các thông tin và nhận định trong các báo cáo phân tích trên website được
              Dữ Liệu Đầu Tư tổng hợp và xây dựng dựa trên các nguồn thông tin công
              khai (Báo cáo tài chính, tài liệu Công bố thông tin của doanh nghiệp,
              Nghị quyết ĐHĐCĐ, báo cáo thường niên, ...) và các thông tin trên các
              website trong nước và quốc tế được coi là đáng tin cậy và hợp pháp.
            </p>
            <p>
              Nhà đầu tư sử dụng báo cáo cần lưu ý rằng các nhận định định giá mang
              tính chất góc nhìn nghiên cứu độc lập. Nhà đầu tư tự chịu trách nhiệm
              hoàn toàn về quyết định giải ngân và quản trị danh mục của mình.
            </p>
          </div>
        </section>

        {/* Đường kẻ phân cách */}
        <div className="my-6 h-px w-full bg-border/60" />

        {/* Liên hệ & Hỗ trợ */}
        <p className="text-xs text-muted-foreground">
          Liên hệ & Hỗ trợ:
          {' '}
          <a href="tel:0983627018" className="transition-colors hover:text-primary">
            Zalo 0983.627.018
          </a>
          {' · '}
          <a href="mailto:trungnhat232@gmail.com" className="transition-colors hover:text-primary">
            trungnhat232@gmail.com
          </a>
        </p>

        {/* Bản quyền */}
        <p className="mt-3 text-xs text-muted-foreground">
          © 2026 Phân Tích Chuyên Sâu Cổ Phiếu. Bản quyền thuộc về{' '}
          <span className="font-medium text-foreground">dulieudautu.com</span>.
        </p>

        {/* Hàng nút liên kết phụ */}
        <nav aria-label="Liên kết phụ" className="mt-4">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {FOOTER_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  className="text-xs text-muted-foreground transition-colors hover:text-primary"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
