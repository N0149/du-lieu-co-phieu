export interface WatchlistRedFlagSignal {
  overallLevel: 'safe' | 'caution' | 'danger'
  failCount: number
  warnCount: number
  passCount: number
  topIssue: string | null
}

export interface WatchlistNowcastSignal {
  domain: 'maritime' | 'power' | 'seafood' | 'customs'
  domainLabel: string
  verdict: 'positive' | 'neutral' | 'caution'
  verdictLabel: string
  headline: string
  hubHref: string
  periodLabel: string
}

export interface WatchlistEarningsSignal {
  periodShortLabel: string
  status: 'reported' | 'radar_only'
  npQ: number | null
  npYoY: number | null
  revYoY: number | null
  npTrend: 'turnaround' | 'to_loss' | 'narrow_loss' | 'widen_loss' | 'normal'
  npPlanPct: number | null
  reportDate: string | null
}

export interface WatchlistCommoditySignal {
  overallTone: 'positive' | 'negative' | 'neutral'
  overallLabel: string
  count: number
  topName: string
  topRole: 'beneficiary' | 'cost_pressure'
  topPct: number | null
  topLabel: '1T' | '1W' | '1D' | null
  strongMover: boolean
}

export interface WatchlistAiResearchSignal {
  slug: string
  reportPeriod: string | null
  hasScore: boolean
  /** Chỉ trả về cho Hội viên VIP (null cho Free/Guest) */
  currentScore: number | null
  currentClassification: string | null
  upside: number | null
  dailyScoreDelta: number | null
}

export interface WatchlistStockSignals {
  ticker: string
  redFlag: WatchlistRedFlagSignal | null
  nowcast: WatchlistNowcastSignal | null
  earnings: WatchlistEarningsSignal | null
  commodity: WatchlistCommoditySignal | null
  aiResearch: WatchlistAiResearchSignal | null
}

export interface WatchlistSignalsPayload {
  periodLabel: string | null
  signals: Record<string, WatchlistStockSignals>
  generatedAt: string
}
