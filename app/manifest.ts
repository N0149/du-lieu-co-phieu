import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Dữ Liệu Đầu Tư — Phân Tích Cổ Phiếu & Tài Chính Việt Nam',
    short_name: 'Dữ Liệu ĐT',
    description:
      'Cổng dữ liệu đầu tư cấp tổ chức: 1.560+ mã cổ phiếu HOSE/HNX/UPCOM, BCTC 16 năm, Nowcast thực địa 4 ngành và kết nối AI MCP.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0b0d11',
    theme_color: '#14171f',
    lang: 'vi',
    categories: ['finance', 'business', 'news'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/apple-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
    shortcuts: [
      {
        name: 'Bộ lọc cổ phiếu',
        short_name: 'Bộ lọc',
        url: '/bo-loc',
      },
      {
        name: 'Thị trường & Định giá',
        short_name: 'Thị trường',
        url: '/thi-truong',
      },
      {
        name: 'Dữ liệu Cảng biển',
        short_name: 'Cảng biển',
        url: '/cang-bien',
      },
      {
        name: 'Danh mục theo dõi',
        short_name: 'Danh mục',
        url: '/danh-muc',
      },
    ],
  }
}
