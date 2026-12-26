import type { MetadataRoute } from 'next'
import { getAllStocks } from '@/lib/longlivestock'
import { getAllStocksIntel } from '@/lib/maritime'
import { getSnapshotReports } from '@/lib/report-stocks-server'
import { getAllNghienCuuAiReports } from '@/lib/nghien-cuu-ai-service'

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com'
  const now = new Date()

  // 1. Static main routes (Trang chủ, Thị trường, Bộ lọc, AI MCP & Các chuyên đề dữ liệu thực địa)
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/tin-tuc`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/ket-qua-kinh-doanh`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.95,
    },
    {
      url: `${siteUrl}/thi-truong`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/hang-hoa`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/vi-mo`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/bo-loc`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/so-sanh`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/ket-noi-mcp`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/nghien-cuu-ai`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/bao-cao`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/nganh`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/cang-bien`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/cang-bien/cuoc-van-tai`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/cang-bien/tau`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/cang-bien/nguon-du-lieu`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${siteUrl}/nganh-dien`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/thuy-san`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/xuat-nhap-khau`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/quy-mo`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/tra-cuu`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/danh-muc`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/nang-cap`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
    {
      url: `${siteUrl}/chinh-sach-bao-mat`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${siteUrl}/dieu-khoan`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${siteUrl}/lien-he`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
  ]

  // 2. Maritime port stock routes (chỉ đưa URL chuẩn /cang/[ticker], loại bỏ bản trùng /cang-bien/co-phieu/[ticker])
  const stocksIntel = getAllStocksIntel()
  const portRoutes: MetadataRoute.Sitemap = Object.keys(stocksIntel).map((ticker) => ({
    url: `${siteUrl}/cang/${ticker.toLowerCase()}`,
    lastModified: now,
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }))

  // 3. Reports routes
  const reports = getSnapshotReports()
  const reportRoutes: MetadataRoute.Sitemap = reports.map((r) => ({
    url: `${siteUrl}/bao-cao/${r.slug}`,
    lastModified: now,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }))

  // 4. AI Research reports routes (/nghien-cuu-ai/[slug])
  const aiReports = getAllNghienCuuAiReports()
  const aiReportRoutes: MetadataRoute.Sitemap = aiReports.map((r) => {
    const parsedDate = r.updatedAt ? new Date(r.updatedAt) : now
    return {
      url: `${siteUrl}/nghien-cuu-ai/${r.slug}`,
      lastModified: isNaN(parsedDate.getTime()) ? now : parsedDate,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    }
  })

  // 5. Stock detail routes (1530 tickers — chuẩn hóa mã chữ hoa khớp toàn bộ link nội bộ & canonical)
  const allStocks = getAllStocks()
  const stockRoutes: MetadataRoute.Sitemap = allStocks.map((s) => ({
    url: `${siteUrl}/stock/${s.t.toUpperCase()}`,
    lastModified: now,
    changeFrequency: 'daily' as const,
    priority: 0.7,
  }))

  return [...staticRoutes, ...portRoutes, ...reportRoutes, ...aiReportRoutes, ...stockRoutes]
}
