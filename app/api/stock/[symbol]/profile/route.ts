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

    // Giữ nguyên cơ cấu cổ đông & công ty con cho tab Tổng quan công khai;
    // Chỉ giới hạn preview 5 giao dịch nội bộ gần nhất khi khách chưa đăng nhập để đồng bộ AuthGate
    if (!authUser && profile) {
      return NextResponse.json(
        {
          symbol: ticker,
          data: {
            ...profile,
            insiderTrades: (profile.insiderTrades || []).slice(0, 5),
          },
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
      { symbol: ticker, data: profile },
      {
        headers: {
          'Cache-Control': 'private, max-age=120',
          Vary: 'Cookie, Authorization',
        },
      }
    )
  } catch (err) {
    console.error(`[ProfileAPI] Lỗi lấy hồ sơ cho ${ticker}:`, err)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
