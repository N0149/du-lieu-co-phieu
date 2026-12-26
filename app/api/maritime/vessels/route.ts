import { NextRequest, NextResponse } from 'next/server'
import { getAllVesselsDirectory } from '@/lib/maritime'
import { formatAuthorityName } from '@/lib/maritime-types'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:maritime-vessels:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    )
  }

  const authUser = await getAuthenticatedUser(request)
  if (!authUser) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập để tra cứu toàn bộ danh bạ tàu biển.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') || '').trim().toLowerCase()
  const minDwt = Math.max(0, Number(searchParams.get('minDwt') || 0) || 0)
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const pageSize = Math.min(48, Math.max(12, parseInt(searchParams.get('pageSize') || '24', 10) || 24))

  const allVessels = getAllVesselsDirectory()
  const filtered = allVessels.filter((v) => {
    if (minDwt > 0 && v.dwt < minDwt) return false
    if (q) {
      const hit =
        v.name.toLowerCase().includes(q) ||
        v.lastBerth.toLowerCase().includes(q) ||
        (v.stockTicker && v.stockTicker.toLowerCase().includes(q)) ||
        formatAuthorityName(v.authority).toLowerCase().includes(q)
      if (!hit) return false
    }
    return true
  })

  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return NextResponse.json(
    {
      items,
      total,
      page: safePage,
      pageSize,
      totalPages,
    },
    {
      headers: {
        'Cache-Control': 'private, max-age=120, stale-while-revalidate=300',
        Vary: 'Cookie, Authorization',
        'X-Robots-Tag': 'noindex',
      },
    }
  )
}
