import path from 'path'
import { readLiveJsonFile } from '@/lib/live-json-cache'

export interface BctcAlertItem {
  ticker: string
  company_name: string
  exchange?: string
  quarter: string
  release_date: string
  title: string
  source?: string
  net_profit?: string
  net_profit_raw?: number
  prev_profit?: string
  prev_profit_raw?: number
  growth_rate?: string
  growth_direction?: 'up' | 'down' | 'flat'
  explanation?: string
  doc_url: string
  explanation_doc_url?: string
  is_hot?: boolean
  detected_at?: string
}

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const ALERTS_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'bctc_q3_live_alerts.json')

function parseAlertsPayload(data: unknown): BctcAlertItem[] {
  if (Array.isArray(data)) return data as BctcAlertItem[]
  if (data && typeof data === 'object') return Object.values(data) as BctcAlertItem[]
  return []
}

function getAlertCandidateFiles(year: number, quarter: number): string[] {
  const files = [`bctc_q${quarter}_${year}_live_alerts.json`]
  if (year === 2026) {
    files.push(`bctc_q${quarter}_live_alerts.json`)
  }
  return files
}

export function getLocalBctcAlertsForQuarter(year: number, quarter: number): BctcAlertItem[] {
  for (const filename of getAlertCandidateFiles(year, quarter)) {
    const filePath = path.join(/*turbopackIgnore: true*/ DATA_DIR, filename)
    const raw = readLiveJsonFile<unknown>(filePath, null, 30_000)
    if (raw != null) {
      const parsed = parseAlertsPayload(raw)
      if (parsed.length > 0) return parsed
    }
  }
  return []
}

/**
 * VPS Local-First: Đọc trực tiếp từ RAM cache (`mtimeMs`, <1ms) đồng bộ từ đĩa cục bộ trên VPS,
 * không gọi sang GitHub Raw để tránh nghẽn mạng / timeout.
 */
export async function fetchLiveBctcAlertsForQuarter(
  year: number,
  quarter: number
): Promise<BctcAlertItem[]> {
  return getLocalBctcAlertsForQuarter(year, quarter)
}

export function getBctcAlerts(): BctcAlertItem[] {
  const data = readLiveJsonFile<unknown>(ALERTS_FILE, null, 30_000)
  return parseAlertsPayload(data)
}

export async function fetchLiveBctcAlerts(): Promise<BctcAlertItem[]> {
  return getBctcAlerts()
}
