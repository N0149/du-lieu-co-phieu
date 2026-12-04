import { NextRequest, NextResponse } from 'next/server'
import { resolveVietcapArticleDetail } from '@/lib/stock-articles-service'

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim() || ''
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return NextResponse.json({ success: false, error: 'Invalid article id' }, { status: 400 })
  }

  const exchange = request.nextUrl.searchParams.get('exchange')?.trim().toUpperCase() || 'HOSE'
  const resolved = await resolveVietcapArticleDetail(id, exchange)

  if (!resolved) {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })
  }

  return NextResponse.json({
    success: true,
    data: resolved,
  })
}
