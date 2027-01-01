import { NextRequest, NextResponse } from 'next/server'
import { getBusinessPlan } from '@/lib/business-plan-db'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'

export const dynamic = 'force-dynamic'

const PRIVATE_HEADERS = {
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
}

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
    const [authUser, data] = await Promise.all([
      getAuthenticatedUser(request),
      getBusinessPlan(ticker),
    ])

    if (!data || !Array.isArray(data.data) || data.data.length === 0) {
      return NextResponse.json(
        {
          symbol: ticker,
          data: [],
          message: 'Chưa có dữ liệu kế hoạch kinh doanh',
        },
        {
          headers: {
            'Cache-Control': 'private, max-age=300',
            ...PRIVATE_HEADERS,
          },
        }
      )
    }

    // Khách chưa đăng nhập chỉ nhận 1 năm gần nhất làm xem trước mờ (tránh lộ trọn bộ 10 năm qua DevTools)
    if (!authUser) {
      const sorted = [...data.data].sort((a, b) => b.year - a.year)
      return NextResponse.json(
        {
          ...data,
          data: sorted.slice(0, 1),
          isLockedPreview: true,
        },
        {
          headers: {
            'Cache-Control': 'private, no-store',
            ...PRIVATE_HEADERS,
          },
        }
      )
    }

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'private, max-age=300, stale-while-revalidate=900',
        ...PRIVATE_HEADERS,
      },
    })
  } catch (error) {
    console.error(`Lỗi API kế hoạch kinh doanh [${ticker}]:`, error)
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 })
  }
}
