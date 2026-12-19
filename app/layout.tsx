import { Suspense } from 'react'
import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { SiteFooter } from '@/components/site-footer'
import { AntiScrapingTrap } from '@/components/security/anti-scraping-trap'
import { NavigationProgressBar } from '@/components/navigation-progress-bar'
import { ThemeInitializer } from '@/components/theme-toggle'
import { PageViewTracker } from '@/components/analytics/PageViewTracker'
import { ScrollToTop } from '@/components/scroll-to-top'
import './globals.css'

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
  preload: true,
})

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Phân Tích Chuyên Sâu Cổ Phiếu - Cổng Dữ Liệu & Báo Cáo Đầu Tư',
    template: '%s | Dữ Liệu Đầu Tư',
  },
  description:
    'Cổng dữ liệu đầu tư giá trị cấp tổ chức: bộ lọc cổ phiếu định giá hấp dẫn, phân tích tài sản và bóc tách giá trị tiềm ẩn.',
  openGraph: {
    title: 'Phân Tích Chuyên Sâu Cổ Phiếu - Cổng Dữ Liệu & Báo Cáo Đầu Tư',
    description:
      'Cổng dữ liệu đầu tư giá trị cấp tổ chức: bộ lọc cổ phiếu định giá hấp dẫn, phân tích tài sản và bóc tách giá trị tiềm ẩn.',
    url: siteUrl,
    siteName: 'Dữ Liệu Đầu Tư',
    locale: 'vi_VN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dữ Liệu Đầu Tư — Phân Tích Cổ Phiếu & Tài Chính Việt Nam',
    description:
      'Cổng dữ liệu đầu tư giá trị cấp tổ chức: 1.560+ mã cổ phiếu, BCTC 16 năm, Nowcast thực địa và kết nối AI MCP.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Dữ Liệu Đầu Tư',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  colorScheme: 'dark',
  themeColor: '#14171f',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="vi"
      className={`${inter.variable} dark bg-background`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <ThemeInitializer />
        <Suspense fallback={null}>
          <NavigationProgressBar />
        </Suspense>
        <div className="flex-1 pb-16 lg:pb-0">{children}</div>
        <SiteFooter />
        <ScrollToTop />
        <AntiScrapingTrap />
        <Suspense fallback={null}>
          <PageViewTracker />
        </Suspense>
        {/* Speculation Rules API: Tự động prefetch siêu tốc khi hover vào liên kết giúp chuyển tab tức thì 0ms */}
        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              prefetch: [
                {
                  where: {
                    and: [
                      { href_matches: '/*' },
                      { not: { href_matches: '/api/*' } },
                      { not: { href_matches: '/admin/*' } },
                      { not: { href_matches: '/stock/*' } },
                    ],
                  },
                  eagerness: 'moderate',
                },
              ],
            }),
          }}
        />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
