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

export function getReportsForTicker(ticker: string): Report[] {
  const tNorm = ticker.toUpperCase().trim()
  const all = getSnapshotReports()
  const aiSnapshot = getLiveAiSnapshot()
  return all
    .filter((r) => (r.ticker || '').toUpperCase().trim() === tNorm)
    .map((r) => {
      if (r.summary) return r
      const aiMatch = aiSnapshot.find(
        (ai) =>
          (r.localSlug && ai.slug === r.localSlug) ||
          (ai.ticker && ai.ticker.toUpperCase() === tNorm)
      )
      if (aiMatch?.summary) {
        return {
          ...r,
          summary: aiMatch.summary,
          score: r.score ?? aiMatch.score,
          classification: r.classification ?? aiMatch.classification,
          localSlug: r.localSlug ?? aiMatch.slug,
        }
      }
      return r
    })
}
