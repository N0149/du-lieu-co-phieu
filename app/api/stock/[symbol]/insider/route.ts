import { NextRequest, NextResponse } from 'next/server'
import { getCompanyFullProfile } from '@/lib/company-profile-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await context.params
  const ticker = symbol?.toUpperCase().trim()

  if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
    return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
  }

  try {
    const [authUser, profile] = await Promise.all([
      getAuthenticatedUser(request),
      getCompanyFullProfile(ticker),
    ])
    const trades = profile?.insiderTrades || []

    // Bảo vệ tầng Server: khách chưa đăng nhập chỉ nhận 3 giao dịch xem trước đồng bộ AuthGate
    if (!authUser) {
      return NextResponse.json(
        {
          symbol: ticker,
          trades: trades.slice(0, 3),
          totalCount: trades.length,
          isLockedPreview: true,
        },
        {
          headers: {
            'Cache-Control': 'private, no-store',
            Vary: 'Cookie, Authorization',
          },
        }
      )
    }

    return NextResponse.json(
      { symbol: ticker, trades, totalCount: trades.length },
      {
        headers: {
          'Cache-Control': 'private, max-age=120',
          Vary: 'Cookie, Authorization',
        },
      }
    )
  } catch (err) {
    console.error(`[InsiderAPI] Lỗi lấy giao dịch nội bộ cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
