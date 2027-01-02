/** @type {import('next').NextConfig} */
const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
  {
    key: 'X-Permitted-Cross-Domain-Policies',
    value: 'none',
  },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https: wss:",
      "frame-src 'self' https://docs.google.com https://drive.google.com https://www.youtube.com",
      "media-src 'self' blob: https:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self' https://accounts.google.com",
      "frame-ancestors 'self'",
    ].join('; '),
  },
]

const nextConfig = {
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  poweredByHeader: false,
  serverExternalPackages: ['node:sqlite', 'isomorphic-dompurify', 'jsdom'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'marked'],
    // Bộ nhớ đệm Client Router Cache (Chuẩn FireAnt 0ms khi xem lại mã trong 5 phút)
    staleTimes: {
      dynamic: 300, // 5 phút lưu trữ RAM Client cho các mã cổ phiếu đã xem
      static: 1800, // 30 phút cho các trang tĩnh
    },
  },
  outputFileTracingIncludes: {
    '/stock/[symbol]': [
      './data/dividend_history/**/*',
      './data/segments/**/*',
      './data/industry-reports.json',
      './data/reports-snapshot.json',
      './data/company_reports_snapshot.json',
      './data/industry_reports_snapshot.json',
      './data/stock_evaluations_summary.json',
      './data/nghien_cuu_ai_snapshot.json',
      './data/nghien_cuu_ai_live_prices.json',
      './data/r2_content_manifest.json',
    ],
    '/api/stock/[symbol]/prices': [
      './data/price_history/**/*',
    ],
    '/api/stock/[symbol]/bctc': [
      './data/r2_content_manifest.json',
    ],
    '/api/stock/[symbol]/bctn': [
      './data/r2_content_manifest.json',
    ],
    '/api/stock/[symbol]/agm': [
      './data/r2_content_manifest.json',
    ],
    '/api/analyst-reports': [
      './data/company_reports_snapshot.json',
      './data/industry_reports_snapshot.json',
      './data/widata_archive/reports/**/*',
    ],
    '/bao-cao': [
      './data/company_reports_snapshot.json',
      './data/industry_reports_snapshot.json',
      './data/widata_archive/reports/**/*',
    ],
    '/api/customs-trade': [
      './data/customs_*.json',
    ],
    '/thuy-san': [
      './data/thuy_san_*.json',
    ],
    '/xuat-nhap-khau': [
      './data/customs_*.json',
    ],
    '/api/funds': [
      './data/funds_snapshot.json',
    ],
    '/api/sync-funds': [
      './data/longlive_manifest.json',
    ],
    '/quy-mo': [
      './data/funds_snapshot.json',
    ],
    '/bo-loc': [
      './data/screener_stocks_snapshot.json',
      './data/longlive_manifest.json',
    ],
    '/api/screener/stocks': [
      './data/screener_stocks_snapshot.json',
    ],
    '/cang-bien': [
      './data/maritime/**/*',
    ],
    '/cang-bien/cuoc-van-tai': [
      './data/maritime/freight_rates.json',
    ],
    '/cang-bien/tau': [
      './data/maritime/**/*',
      './data/maritime.db',
    ],
    '/cang/[ticker]': [
      './data/maritime/**/*',
    ],
    '/api/maritime/port-calls': [
      './data/maritime/dashboard_summary.json',
    ],
    '/api/maritime/vessels': [
      './data/maritime/dashboard_summary.json',
      './data/maritime.db',
    ],
    '/nganh': [
      './data/industry/**/*',
    ],
    '/thi-truong': [
      './data/pe_pb_vnindex.json',
      './data/ctck_margin_lending.json',
      './data/brokerage_share_hose.json',
      './data/world_market_snapshot.json',
    ],
    '/mcp': [
      './data/longlive_manifest.json',
      './data/reports-snapshot.json',
      './data/disclosures_snapshot.json',
      './data/screener_stocks_snapshot.json',
      './data/nghien_cuu_ai_snapshot.json',
      './data/nghien_cuu_ai_live_prices.json',
      './data/r2_content_manifest.json',
      './data/world_market_snapshot.json',
      './data/maritime/**/*',
      './data/funds_snapshot.json',
      './data/customs_trade_balance.json',
      './data/customs_driver_profiles.json',
      './data/macro/**/*',
    ],
    '/api/mcp': [
      './data/longlive_manifest.json',
      './data/reports-snapshot.json',
      './data/disclosures_snapshot.json',
      './data/screener_stocks_snapshot.json',
      './data/nghien_cuu_ai_snapshot.json',
      './data/nghien_cuu_ai_live_prices.json',
      './data/r2_content_manifest.json',
      './data/world_market_snapshot.json',
      './data/maritime/**/*',
      './data/funds_snapshot.json',
      './data/customs_trade_balance.json',
      './data/customs_driver_profiles.json',
      './data/macro/**/*',
    ],
  },
  outputFileTracingExcludes: {
    '*': [
      'content/bctc/**',
      'content/bctn/**',
      'content/agm/**',
      'content/nghien_cuu_ai/**',
      'data/financial_charts/**',
      'data/valuation_history/**',
      'data/evaluation_cache/**',
      'data/shareholder_cache/**',
      'data/notes-cache/**',
      'data/price_history/**',
      'data/customs_*.json',
      'data/maritime/**',
      'data/widata_archive/**',
      'data/*.db',
      'data/**/*.db',
      'scripts/**',
    ],
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        // Áp dụng security headers cho toàn bộ routes
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // Chặn cache và chặn index đối với toàn bộ API nội bộ
        source: '/api/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive, nosnippet',
          },
        ],
      },
      {
        // Cache vĩnh viễn hình ảnh tĩnh, fonts và biểu tượng để tăng tốc LCP
        source: '/:all*(svg|jpg|png|webp|avif|woff2|ico)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ]
  },
}

export default nextConfig
