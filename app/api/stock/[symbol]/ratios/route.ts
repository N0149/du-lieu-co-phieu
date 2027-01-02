import { NextRequest, NextResponse } from 'next/server'
import { getWiDataFinancialRatios, type RatioCardGroup } from '@/lib/financial-ratios-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'

export const dynamic = 'force-dynamic'

function maskCardForGuest(card: RatioCardGroup): RatioCardGroup {
  return {
    ...card,
    items: card.items.map((it) => ({
      label: it.label,
      value: '—',
    })),
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params
    const ticker = symbol?.toUpperCase().trim()

    if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
      return NextResponse.json({ error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
    }

    const [authUser, data] = await Promise.all([
      getAuthenticatedUser(request),
      getWiDataFinancialRatios(ticker),
    ])

    if (!data) {
      return NextResponse.json(
        { error: `Không tìm thấy chỉ số tài chính cho ${ticker}` },
        { status: 404 }
      )
    }

    // Khách chưa đăng nhập chỉ nhận bản xem trước (Biến động giá & Định giá) để đồng bộ AuthGate và chống lộ full JSON
    if (!authUser) {
      return NextResponse.json(
        {
          ...data,
          cards: {
            pricePerformance: data.cards.pricePerformance,
            valuation: data.cards.valuation,
            balanceSheetTTM: maskCardForGuest(data.cards.balanceSheetTTM),
            incomeStatementTTM: maskCardForGuest(data.cards.incomeStatementTTM),
            cashFlowTTM: maskCardForGuest(data.cards.cashFlowTTM),
            growthYear: maskCardForGuest(data.cards.growthYear),
            growthQuarter: maskCardForGuest(data.cards.growthQuarter),
            planExecution: maskCardForGuest(data.cards.planExecution),
            financialHealth: maskCardForGuest(data.cards.financialHealth),
            operatingEfficiency: maskCardForGuest(data.cards.operatingEfficiency),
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

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'private, max-age=120',
        Vary: 'Cookie, Authorization',
      },
    })
  } catch (error) {
    console.error('[api/stock/ratios] Error:', error)
    return NextResponse.json(
      { error: 'Lỗi máy chủ khi tải chỉ số tài chính' },
      { status: 500 }
    )
  }
}
