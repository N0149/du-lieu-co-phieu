import path from 'node:path'
import { getReadOnlyDb } from './sqlite-cache'
import { readLiveJsonFile } from './live-json-cache'

export interface AnalystReportStats {
  company: number
  companyStocks: number
  industry: number
  macro: number
  strategy: number
  bond: number
  ir: number
  macroStrategyTotal: number
  bondIrTotal: number
  rnav: number
}

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const COMPANY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports.db')
const INDUSTRY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'industry_reports.db')
const WIDATA_REPORTS_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'widata_archive', 'reports')

export function readWidataReportJson(filename: string): any[] {
  const fullPath = path.join(/*turbopackIgnore: true*/ WIDATA_REPORTS_DIR, filename)
  const data = readLiveJsonFile<any[]>(fullPath, [], 30_000)
  return Array.isArray(data) ? data : []
}

/**
 * Thống kê số lượng báo cáo các chuyên mục (ưu tiên SQLite pooled connection ~0.1ms,
 * chỉ đọc fallback JSON snapshot nếu không có file DB -> tránh nạp 7.8 MB JSON vào RAM).
 */
export function getAnalystReportStats(): AnalystReportStats {
  let company = 0
  let companyStocks = 0
  let industry = 0

  const compDb = getReadOnlyDb(COMPANY_DB_PATH)
  if (compDb) {
    try {
      const cRow = compDb
        .prepare('SELECT count(*) as total, count(distinct symbol) as stocks FROM company_reports')
        .get() as { total?: number; stocks?: number } | undefined
      if (cRow?.total) {
        company = cRow.total
        companyStocks = cRow.stocks || 0
      }
    } catch {}
  } else {
    const compSnap = readLiveJsonFile<any[]>(
      path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports_snapshot.json'),
      [],
      60_000,
    )
    if (Array.isArray(compSnap) && compSnap.length > 0) {
      company = compSnap.length
      companyStocks = new Set(compSnap.map((r) => r.symbol)).size
    }
  }

  const indDb = getReadOnlyDb(INDUSTRY_DB_PATH)
  if (indDb) {
    try {
      const iRow = indDb.prepare('SELECT count(*) as total FROM industry_reports').get() as
        | { total?: number }
        | undefined
      if (iRow?.total) industry = iRow.total
    } catch {}
  } else {
    const indSnap = readLiveJsonFile<any[]>(
      path.join(/*turbopackIgnore: true*/ DATA_DIR, 'industry_reports_snapshot.json'),
      [],
      60_000,
    )
    if (Array.isArray(indSnap) && indSnap.length > 0) {
      industry = indSnap.length
    }
  }

  const macroList = readWidataReportJson('macro_reports.json')
  const strategyList = readWidataReportJson('strategy_reports.json')
  const bondList = readWidataReportJson('bond_reports.json')
  const irList = readWidataReportJson('ir_news.json')
  const rnavSnap = readLiveJsonFile<any[]>(
    path.join(/*turbopackIgnore: true*/ DATA_DIR, 'reports-snapshot.json'),
    [],
    30_000,
  )

  return {
    company,
    companyStocks,
    industry,
    macro: macroList.length,
    strategy: strategyList.length,
    bond: bondList.length,
    ir: irList.length,
    macroStrategyTotal: macroList.length + strategyList.length,
    bondIrTotal: bondList.length + irList.length,
    rnav: Array.isArray(rnavSnap) ? rnavSnap.length : 0,
  }
}
