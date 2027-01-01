import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { isAdminEmail, isVipUser } from '@/lib/admin-auth'
import {
  getMcpUsageSnapshot,
  MCP_FREE_DAILY_LIMIT,
  MCP_FREE_MAX_TICKERS,
} from '@/lib/rate-limiter'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const PRIVATE_NO_STORE = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers)
  const limiter = checkInMemoryRateLimit(`rl:mcp-usage:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá cao. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', ...PRIVATE_NO_STORE } }
    )
  }

  const user = await getAuthenticatedUser(request)
  if (!user) {
    return NextResponse.json(
      {
        isLoggedIn: false,
        email: null,
        isVip: false,
        isAdmin: false,
        dailyLimit: MCP_FREE_DAILY_LIMIT,
        dailyUsed: 0,
        dailyRemaining: MCP_FREE_DAILY_LIMIT,
        tickerLimit: MCP_FREE_MAX_TICKERS,
        tickersUsed: 0,
        tickers: [],
      },
      { headers: PRIVATE_NO_STORE }
    )
  }

  const isAdmin = isAdminEmail(user.email)
  const isVip = isAdmin || Boolean(user.isVip) || isVipUser(user)
  const snapshot = await getMcpUsageSnapshot(user.id || user.email, isVip)

  return NextResponse.json(
    {
      isLoggedIn: true,
      email: user.email,
      isVip,
      isAdmin,
      ...snapshot,
    },
    { headers: PRIVATE_NO_STORE }
  )
}
