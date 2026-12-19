import { NextResponse } from 'next/server'
import {
  getEnrichedScreenerStocks,
  prepareClientScreenerStocks,
} from '@/lib/screener-data-service'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isVipUser } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const { user } = await getRequestSupabaseUser(request)
    const isVip = isVipUser(user)
    const stocks = prepareClientScreenerStocks(getEnrichedScreenerStocks(), isVip)

    return NextResponse.json(
      {
        success: true,
        isVip,
        total: stocks.length,
        data: stocks,
        updatedAt: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      },
    )
  } catch (err: any) {
    console.error('Lỗi API /api/screener/stocks:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'Lỗi xử lý dữ liệu bộ lọc' },
      { status: 500 },
    )
  }
}
