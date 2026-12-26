import path from 'node:path'
import type { Report } from '@/lib/use-reports'
import { readLiveJsonFile } from '@/lib/live-json-cache'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const REPORTS_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'reports-snapshot.json')
const AI_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'nghien_cuu_ai_snapshot.json')

export function getSnapshotReports(): Report[] {
  const data = readLiveJsonFile<Report[]>(REPORTS_SNAPSHOT_PATH, [], 15_000)
  return Array.isArray(data) ? data : []
}

function getLiveAiSnapshot(): any[] {
  const data = readLiveJsonFile<any[]>(AI_SNAPSHOT_PATH, [], 15_000)
  return Array.isArray(data) ? data : []
}

function formatCleanReportTitle(rawTitle: string | null | undefined, ticker: string, aiDisplayTitle?: string | null): string {
  const t = String(rawTitle || '').replace(/\.(docx|pdf|doc)$/i, '').trim()
  const aiTitle = String(aiDisplayTitle || '').replace(/\.(docx|pdf|doc)$/i, '').trim()
  const sym = ticker.toUpperCase().trim()

  // Nếu tiêu đề gốc chỉ là tên file thô kiểu "HPG V2", "HPG điểm", "BVH V1", ưu tiên tiêu đề đẹp từ Nghiên cứu AI hoặc chuẩn hóa
  const isRawFilename =
    !t ||
    new RegExp(`^${sym}(?:\\s+(?:v\\d+(?:\\.\\d+)?|điểm|diem|ban\\s*\\d+|bản\\s*\\d+|final|full|new|moi|mới))?$`, 'i').test(t)

  if (isRawFilename) {
    if (aiTitle && aiTitle.length > sym.length + 8) {
      return aiTitle
    }
    const verMatch = t.match(/\b(v\d+(?:\.\d+)?)\b/i)
    if (/điểm|diem/i.test(t)) {
      return `Chấm điểm & Định giá chuyên sâu cổ phiếu ${sym}`
    }
    if (verMatch) {
      return `Báo cáo phân tích chuyên sâu cổ phiếu ${sym} (${verMatch[1].toUpperCase()})`
    }
    return `Báo cáo phân tích chuyên sâu cổ phiếu ${sym}`
  }

  return t
}

export function getReportsForTicker(ticker: string): Report[] {
  const tNorm = ticker.toUpperCase().trim()
  const all = getSnapshotReports()
  const aiSnapshot = getLiveAiSnapshot()

  const aiMatchesForTicker = aiSnapshot.filter(
    (ai) => ai && (ai.ticker || '').toUpperCase().trim() === tNorm
  )
  const matchedAiSlugs = new Set<string>()

  const fromSnapshot: Report[] = all
    .filter((r) => (r.ticker || '').toUpperCase().trim() === tNorm)
    .map((r) => {
      const aiMatch =
        aiMatchesForTicker.find((ai) => r.localSlug && ai.slug === r.localSlug) ||
        aiMatchesForTicker.find((ai) => !matchedAiSlugs.has(ai.slug))
      if (aiMatch?.slug) matchedAiSlugs.add(aiMatch.slug)

      const cleanTitle = formatCleanReportTitle(r.title, tNorm, aiMatch?.displayTitle || aiMatch?.title)
      return {
        ...r,
        title: cleanTitle,
        summary: r.summary || aiMatch?.summary || null,
        score: r.score ?? aiMatch?.score ?? null,
        classification: r.classification ?? aiMatch?.classification ?? null,
        localSlug: r.localSlug ?? aiMatch?.slug,
        targetPrice: r.targetPrice ?? aiMatch?.targetPrice ?? null,
        upside: r.upside ?? aiMatch?.upside ?? null,
      }
    })

  // Bổ sung các báo cáo Nghiên cứu AI chưa có bản ghi trong reports-snapshot.json (VD: D2D)
  const extraAiReports: Report[] = aiMatchesForTicker
    .filter((ai) => ai.slug && !matchedAiSlugs.has(ai.slug))
    .map((ai) => ({
      slug: ai.slug,
      localSlug: ai.slug,
      ticker: tNorm,
      title: formatCleanReportTitle(ai.displayTitle || ai.title, tNorm, ai.displayTitle || ai.title),
      category: 'Nghiên Cứu AI',
      date: ai.date || '',
      reportDate: ai.date || '',
      driveDocId: '',
      summary: ai.summary || null,
      score: ai.score ?? null,
      classification: ai.classification ?? null,
      targetPrice: ai.targetPrice ?? null,
      currentPrice: ai.price ?? null,
      upside: ai.upside ?? null,
      recommendation: null,
      bonusWelfareRate: null,
    }))

  return [...fromSnapshot, ...extraAiReports]
}
