'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { getRecentSearches } from '@/lib/recent-searches'

export function DoanhNghiepRedirect() {
  const router = useRouter()

  useEffect(() => {
    const recents = getRecentSearches()
    const lastStock = recents.find((item) => item.category === 'stock' && item.ticker)
    const target = lastStock?.ticker
      ? `/stock/${encodeURIComponent(lastStock.ticker.toUpperCase())}`
      : '/stock/MWG'
    router.replace(target)
  }, [router])

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-3 p-6">
      <Loader2 className="size-6 animate-spin text-primary" />
      <p className="text-sm font-medium text-muted-foreground">
        Đang mở hồ sơ doanh nghiệp gần nhất...
      </p>
      <Link
        href="/stock/MWG"
        className="text-xs font-semibold text-primary hover:underline"
      >
        Chuyển ngay tới MWG →
      </Link>
    </div>
  )
}
