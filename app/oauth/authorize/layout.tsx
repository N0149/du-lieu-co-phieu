import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Ủy Quyền Kết Nối MCP (OAuth)',
  robots: {
    index: false,
    follow: false,
  },
}

export default function OAuthAuthorizeLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
