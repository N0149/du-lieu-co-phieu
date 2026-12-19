import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Kết Nối AI qua Giao Thức MCP (Claude, ChatGPT, Gemini)',
  description:
    'Hướng dẫn 1 phút kết nối trực tiếp dữ liệu BCTC 16 năm, Thuyết minh, ĐHĐCĐ, BCTN, Hải quan, Cảng biển và định giá RNAV vào Claude, ChatGPT và Gemini qua giao thức MCP chuẩn OAuth 2.1.',
  alternates: {
    canonical: '/ket-noi-mcp',
  },
  openGraph: {
    title: 'Kết Nối AI qua MCP — Đưa BCTC 16 Năm Vào Claude, ChatGPT & Gemini',
    description:
      'Kết nối nguồn dữ liệu tài chính chuẩn xác của 1.560+ cổ phiếu Việt Nam trực tiếp vào trợ lý AI yêu thích của bạn.',
    url: '/ket-noi-mcp',
    type: 'website',
  },
}

export default function KetNoiMcpLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
