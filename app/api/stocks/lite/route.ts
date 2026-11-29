import { NextResponse } from 'next/server'
import { getAllStocks } from '@/lib/longlivestock'
import type { LiteStockItem } from '@/lib/stock-utils'

export const revalidate = 86400

let cachedLiteStocks: LiteStockItem[] | null = null

export async function GET() {
  if (!cachedLiteStocks) {
    cachedLiteStocks = getAllStocks().map((s) => ({
      t: s.t,
      n: s.n,
      e: s.e,
      s: s.s,
      g: s.g,
      s2: s.s2,
    }))
  }

  return NextResponse.json(
    { items: cachedLiteStocks },
    {
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
      },
    }
  )
}
