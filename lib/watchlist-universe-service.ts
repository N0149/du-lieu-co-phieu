import fs from 'node:fs'
import path from 'node:path'
import { getAllStocks } from '@/lib/longlivestock'
import { getLocalSsiQuote } from '@/lib/ssi-market-sync'
import { readLiveJsonFile } from '@/lib/live-json-cache'
import { getReadOnlyDb } from '@/lib/sqlite-cache'
import {
  computeAnalystConsensus,
  deduplicateCompanyReports,
  type CompanyReportItem,
} from '@/lib/company-reports-service'

const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data')
const PRICE_CHANGES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'stock_price_changes.json')
const EXCHANGES_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'stock_exchanges.json')
const AGM_KTPL_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'agm_ktpl_snapshot.json')
const COMPANY_DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports.db')
const COMPANY_SNAPSHOT_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'company_reports_snapshot.json')

export interface WatchlistManifestStock {
  t: string
  n: string
  e: string
  px: number | null
  d1: number | null
  val: number | null
  cap: number | null
  pe: number | null
  peAdj: number | null
  ktpl: number | null
  hasKtpl: boolean
  pb: number | null
  roe: number | null
  dy: number | null
  w1: number | null
  m1: number | null
  m3: number | null
  m6: number | null
  y1: number | null
  ytd: number | null
}

export interface WatchlistConsensusEntry {
  targetPriceVnd: number
  upside: number
  sources: number
  dominantLabel: string | null
}

type ConsensusCacheEntry = {
  mtimeMs: number
  checkedAt: number
  map: Record<string, { targetPriceVnd: number; sources: number; dominantLabel: string | null }>
}

const globalForWatchlistUniverse = globalThis as unknown as {
  __wlConsensusTargetCache?: ConsensusCacheEntry | null
}

export function getConsensusTargetMap(): Record<
  string,
  { targetPriceVnd: number; sources: number; dominantLabel: string | null }
> {
  const now = Date.now()
  const cached = globalForWatchlistUniverse.__wlConsensusTargetCache
  if (cached && now - cached.checkedAt < 30_000) {
    return cached.map
  }

  let mtimeMs = 0
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ COMPANY_DB_PATH)) {
      mtimeMs = fs.statSync(/*turbopackIgnore: true*/ COMPANY_DB_PATH).mtimeMs
    } else if (fs.existsSync(/*turbopackIgnore: true*/ COMPANY_SNAPSHOT_PATH)) {
      mtimeMs = fs.statSync(/*turbopackIgnore: true*/ COMPANY_SNAPSHOT_PATH).mtimeMs
    }
  } catch {}

  if (cached && cached.mtimeMs === mtimeMs && mtimeMs > 0) {
    cached.checkedAt = now
    return cached.map
  }

  let rows: CompanyReportItem[] = []
  const db = getReadOnlyDb(COMPANY_DB_PATH)
  if (db) {
    try {
      rows = db
        .prepare(
          `SELECT id, symbol, title, slug, source, date, display_date as displayDate,
                  recommendation, target_price as targetPrice, page_count as pageCount,
                  description, download_url as downloadUrl, thumbnail_url as thumbnailUrl
           FROM company_reports
           WHERE target_price IS NOT NULL AND target_price > 0
           ORDER BY date DESC, id DESC`
        )
        .all() as unknown as CompanyReportItem[]
    } catch {}
  }
  if (rows.length === 0) {
    rows = readLiveJsonFile<CompanyReportItem[]>(COMPANY_SNAPSHOT_PATH, [], 60_000).filter(
      (r) => r.targetPrice != null && r.targetPrice > 0
    )
  }

  const bySymbol = new Map<string, CompanyReportItem[]>()
  for (const r of rows) {
    const sym = (r.symbol || '').toUpperCase().trim()
    if (!sym) continue
    const list = bySymbol.get(sym)
    if (list) list.push(r)
    else bySymbol.set(sym, [r])
  }

  const map: Record<string, { targetPriceVnd: number; sources: number; dominantLabel: string | null }> = {}
  for (const [sym, items] of bySymbol.entries()) {
    const deduped = deduplicateCompanyReports(items)
    const consensus = computeAnalystConsensus(deduped)
    if (consensus?.avgTargetPrice && consensus.avgTargetPrice > 0) {
      map[sym] = {
        targetPriceVnd: consensus.avgTargetPrice,
        sources: consensus.targetPriceCount,
        dominantLabel: consensus.dominantLabel,
      }
    }
  }

  globalForWatchlistUniverse.__wlConsensusTargetCache = { mtimeMs, checkedAt: now, map }
  return map
}

export function buildWatchlistUniverse(options: {
  isVip: boolean
  onlyTickers?: Set<string> | null
}): {
  stocks: WatchlistManifestStock[]
  consensus: Record<string, WatchlistConsensusEntry>
} {
  const { isVip, onlyTickers } = options
  const allStocks = getAllStocks()
  const filteredStocks =
    onlyTickers && onlyTickers.size > 0
      ? allStocks.filter((s) => onlyTickers.has(s.t.toUpperCase()))
      : onlyTickers
        ? []
        : allStocks

  if (filteredStocks.length === 0) {
    return { stocks: [], consensus: {} }
  }

  const priceChangesMap = readLiveJsonFile<Record<string, any>>(PRICE_CHANGES_PATH, {}, 30_000)
  const exchangeMap = readLiveJsonFile<Record<string, string>>(EXCHANGES_PATH, {}, 60_000)
  const ktplMap = readLiveJsonFile<Record<string, { ktplRate?: number }>>(AGM_KTPL_PATH, {}, 60_000)
  const targetMap = getConsensusTargetMap()

  const consensus: Record<string, WatchlistConsensusEntry> = {}
  const stocks: WatchlistManifestStock[] = filteredStocks.map((s) => {
    const pc = priceChangesMap[s.t]
    const ssi = getLocalSsiQuote(s.t)
    const effectivePxK = ssi?.priceK && ssi.priceK > 0 ? ssi.priceK : s.px
    const d1 =
      ssi?.changePercent != null && Number.isFinite(ssi.changePercent) ? ssi.changePercent : null
    const val =
      ssi?.accumulatedVal != null && Number.isFinite(ssi.accumulatedVal) ? ssi.accumulatedVal : null

    const ktplRaw = ktplMap[s.t]?.ktplRate
    const hasKtpl = typeof ktplRaw === 'number' && Number.isFinite(ktplRaw) && ktplRaw > 0
    const ktpl = isVip && typeof ktplRaw === 'number' && Number.isFinite(ktplRaw) ? ktplRaw : null
    const peAdj =
      isVip && s.pe != null && s.pe > 0 && ktpl != null && ktpl > 0 && ktpl < 100
        ? Math.round((s.pe / (1 - ktpl / 100)) * 10) / 10
        : isVip
          ? s.pe ?? null
          : null

    const symUpper = s.t.toUpperCase()
    const targetInfo = targetMap[symUpper]
    if (targetInfo && effectivePxK != null && effectivePxK > 0) {
      const currentVnd = effectivePxK * 1000
      const upsidePct = ((targetInfo.targetPriceVnd - currentVnd) / currentVnd) * 100
      if (Number.isFinite(upsidePct) && Math.abs(upsidePct) <= 500) {
        consensus[symUpper] = {
          targetPriceVnd: targetInfo.targetPriceVnd,
          upside: Math.round(upsidePct * 10) / 10,
          sources: targetInfo.sources,
          dominantLabel: targetInfo.dominantLabel,
        }
      }
    }

    return {
      t: s.t,
      n: s.n,
      e: s.e || exchangeMap[s.t] || 'UPCOM',
      px: effectivePxK,
      d1,
      val,
      cap: s.cap ?? null,
      pe: s.pe,
      peAdj,
      ktpl,
      hasKtpl,
      pb: s.pb,
      roe: s.roe,
      dy: s.dy ?? null,
      w1: pc?.change1w ?? s.w1 ?? null,
      m1: pc?.change1m ?? null,
      m3: pc?.change3m ?? null,
      m6: pc?.change6m ?? null,
      y1: pc?.change1y ?? null,
      ytd: pc?.changeYtd ?? null,
    }
  })

  return { stocks, consensus }
}
