import { NextRequest, NextResponse } from 'next/server'
import {
  getAllNghienCuuAiReportsLive,
  getNghienCuuAiKpisFromReports,
} from '@/lib/nghien-cuu-ai-service'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const ticker = searchParams.get('ticker')
    const minScoreStr = searchParams.get('minScore')
    const query = searchParams.get('q')
    const primaryOnly = searchParams.get('primaryOnly') === '1'
    const includeHistory = searchParams.get('includeHistory') !== '0'
    const forceRefresh = searchParams.get('refresh') === '1'
    const daysParam = parseInt(searchParams.get('days') || '95', 10)
    const historyDays = isNaN(daysParam) ? 95 : Math.max(14, Math.min(365, daysParam))

    const live = await getAllNghienCuuAiReportsLive({
      includeHistory,
      historyDays,
      forceRefresh,
    })

    let reports = live.reports

    if (primaryOnly) {
      reports = reports.filter((r) => r.isPrimaryForTicker)
    }

    if (ticker) {
      const tNorm = ticker.toUpperCase().trim()
      reports = reports.filter((r) => (r.ticker || '').toUpperCase() === tNorm)
    }

    if (minScoreStr) {
      const minScore = parseFloat(minScoreStr)
      if (!isNaN(minScore)) {
        reports = reports.filter(
          (r) => (r.currentScore ?? r.score) != null && (r.currentScore ?? r.score)! >= minScore
        )
      }
    }

    if (query) {
      const qLower = query.toLowerCase().trim()
      reports = reports.filter(
        (r) =>
          (r.ticker && r.ticker.toLowerCase().includes(qLower)) ||
          r.title.toLowerCase().includes(qLower) ||
          r.summary.toLowerCase().includes(qLower)
      )
    }

    const kpis = getNghienCuuAiKpisFromReports(live.reports, {
      latestTradingDate: live.latestTradingDate,
      fetchedAt: live.fetchedAt,
    })

    return NextResponse.json(
      {
        reports,
        kpis,
        total: reports.length,
        latestTradingDate: live.latestTradingDate,
        fetchedAt: live.fetchedAt,
      },
      {
        headers: {
          'Cache-Control': forceRefresh
            ? 'no-store'
            : 'public, s-maxage=120, stale-while-revalidate=300',
        },
      }
    )
  } catch (error) {
    console.error('[API nghien-cuu-ai] Lỗi danh sách báo cáo:', error)
    return NextResponse.json(
      { error: 'Lỗi server khi lấy danh sách nghiên cứu AI' },
      { status: 500 }
    )
  }
}
