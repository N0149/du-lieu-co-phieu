import { NextRequest, NextResponse } from 'next/server'
import { getDashboardSummary } from '@/lib/maritime'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'
import type { LivePortCall } from '@/lib/maritime-types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:maritime-port-calls:${ip}`, {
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
      { error: 'Vui lòng đăng nhập để tra cứu toàn bộ nhật ký tàu cập cảng.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') || '').trim().toLowerCase()
  const direction = (searchParams.get('direction') || 'all').trim().toLowerCase()
  const ticker = (searchParams.get('ticker') || 'all').trim().toUpperCase()
  const sort = searchParams.get('sort') === 'asc' ? 'asc' : 'desc'
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const pageSize = Math.min(50, Math.max(10, parseInt(searchParams.get('pageSize') || '25', 10) || 25))

  const summary = getDashboardSummary()
  const allCalls: LivePortCall[] = Array.isArray(summary?.recent_port_calls)
    ? summary.recent_port_calls
    : []

  const filtered = allCalls
    .filter((c) => {
      if (q) {
        const nameHit = (c.vessel_name || '').toLowerCase().includes(q)
        const berthHit = (c.berth_name || '').toLowerCase().includes(q)
        const tickerHit = (c.stock_ticker || '').toLowerCase().includes(q)
        if (!nameHit && !berthHit && !tickerHit) return false
      }
      if (direction === 'in' && c.call_direction !== 'in') return false
      if (direction === 'out' && c.call_direction !== 'out') return false
      if (direction === 'shift' && (c.call_direction === 'in' || c.call_direction === 'out')) return false

      if (ticker === 'MAPPED') {
        if (!c.stock_ticker) return false
      } else if (ticker && ticker !== 'ALL') {
        if ((c.stock_ticker || '').toUpperCase() !== ticker) return false
      }
      return true
    })
    .sort((a, b) => {
      const timeA = a.scheduled_time || a.call_date || ''
      const timeB = b.scheduled_time || b.call_date || ''
      const cmp = timeB.localeCompare(timeA)
      if (cmp !== 0) return sort === 'desc' ? cmp : -cmp
      return sort === 'desc' ? (b.id || 0) - (a.id || 0) : (a.id || 0) - (b.id || 0)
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
        'Cache-Control': 'private, max-age=60, stale-while-revalidate=300',
        Vary: 'Cookie, Authorization',
        'X-Robots-Tag': 'noindex',
      },
    }
  )
}
