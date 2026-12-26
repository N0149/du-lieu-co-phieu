import fs from 'fs'
import path from 'path'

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

const ALERTS_FILE = path.join(process.cwd(), 'data', 'bctc_q3_live_alerts.json')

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
    const filePath = path.join(process.cwd(), 'data', filename)
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8')
        const parsed = parseAlertsPayload(JSON.parse(raw))
        if (parsed.length > 0) return parsed
      }
    } catch (err) {
      console.error(`[BctcAlertsService] Failed to read ${filename}:`, err)
    }
  }
  return []
}

/**
 * VPS Local-First: Đọc trực tiếp từ thư mục data/ cục bộ trên VPS (<1ms),
 * không gọi sang GitHub Raw để tránh nghẽn mạng / timeout.
 */
export async function fetchLiveBctcAlertsForQuarter(
  year: number,
  quarter: number
): Promise<BctcAlertItem[]> {
  return getLocalBctcAlertsForQuarter(year, quarter)
}

export function getBctcAlerts(): BctcAlertItem[] {
  try {
    if (fs.existsSync(ALERTS_FILE)) {
      const raw = fs.readFileSync(ALERTS_FILE, 'utf-8')
      const data = JSON.parse(raw)
      if (Array.isArray(data)) {
        return data
      } else if (typeof data === 'object') {
        return Object.values(data)
      }
    }
  } catch (err) {
    console.error('[BctcAlertsService] Failed to read local alerts:', err)
  }
  return []
}

export async function fetchLiveBctcAlerts(): Promise<BctcAlertItem[]> {
  return getBctcAlerts()
}
