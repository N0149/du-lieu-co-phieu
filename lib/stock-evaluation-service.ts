import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getLiveStockQuote, getLiveStockQuoteFromCache, type LiveStockQuote } from './live-quote-service'
import { getReadOnlyDb, createLruCache } from './sqlite-cache'
import { getCompanyWebsiteMeta } from './company-website-service'

const EVAL_DB_LRU = createLruCache<any>(200, 15 * 60 * 1000)

let supabaseInstance: SupabaseClient | null = null
function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://pxtmuwrpuywrkclobfpa.supabase.co'
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jjx3eb2edh-gxHZKYEZIog_UyWNqV9Z'
  if (!url || !key) return null
  supabaseInstance = createClient(url, key)
  return supabaseInstance
}

const CIPHER_KEY_HEX = 'fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5'

export interface StockEvaluationData {
  symbol: string
  score360: {
    total: number
    ratingText: string
    peVsMedian: number | null
    pbVsMedian: number | null
    psVsMedian: number | null
    peForward: number | null
    peForwardVsMedian: number | null
    pbForward: number | null
    pbForwardVsMedian: number | null
  } | null
  price: number | null // in VNĐ (e.g. 32100)
  priceChange?: number | null // in thousand VNĐ (e.g. -1.30)
  priceChangePct?: number | null // in % (e.g. -3.89)
  tradingDate?: string | null // DD/MM/YYYY
  tradingTime?: string | null // HH:mm:ss
  basicPrice?: number | null // in VNĐ
  metrics: {
    marketCap: number | null // in tỷ (T)
    pe: number | null
    eps: number | null
    volume10d: number | null
    pb: number | null
    ps: number | null
    bvps: number | null
    sharesOut: number | null
    evEbitda: number | null
    beta: number | null
    auditor?: string | null
    isBig4?: boolean | null
    bookValue?: number | null
  }
}

export function formatAuditorShortName(name: string | null | undefined): string {
  if (!name) return '—'
  const lower = name.toLowerCase()
  if (lower.includes('pwc') || lower.includes('pricewaterhouse')) return 'PWC'
  if (lower.includes('kpmg')) return 'KPMG'
  if (lower.includes('ernst') || lower.includes('& young') || lower.includes('ey')) return 'EY'
  if (lower.includes('deloitte')) return 'Deloitte'
  if (lower.includes('a&c') || lower.includes('a & c')) return 'A&C'
  if (lower.includes('aasc')) return 'AASC'
  if (lower.includes('rsm')) return 'RSM'
  if (lower.includes('bdo')) return 'BDO'
  if (lower.includes('grant thornton')) return 'Grant Thornton'
  if (lower.includes('vaco')) return 'VACO'
  if (lower.includes('cpa')) return 'CPA VN'
  if (lower.includes('uhy')) return 'UHY'
  if (lower.includes('moore')) return 'Moore AIS'
  return name
    .replace(/^công ty\s+(tnhh|trách nhiệm hữu hạn|cổ phần|cp)\s+/i, '')
    .replace(/^kiểm toán\s+(và\s+tư\s+vấn\s+)?/i, '')
    .replace(/\s+việt nam$/i, '')
    .trim() || name
}

let cryptoKeyCache: CryptoKey | null = null
const RTZ1_MAGIC = [82, 84, 90, 49];

function isRtz1Compressed(buf: Uint8Array): boolean {
  if (!buf || buf.length < RTZ1_MAGIC.length) return false;
  return RTZ1_MAGIC.every((b, i) => buf[i] === b);
}

async function decompressRtz1Gzip(buf: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(buf);
      controller.close();
    }
  }).pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function getCryptoKey() {
  if (cryptoKeyCache) return cryptoKeyCache
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  cryptoKeyCache = await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['decrypt'])
  return cryptoKeyCache
}

async function decryptApiResponse(res: Response): Promise<any> {
  if (res.headers.get('X-Encrypted') !== '1') {
    return await res.json()
  }
  const buf = await res.arrayBuffer()
  const key = await getCryptoKey()
  const rawBytes = new Uint8Array(buf)
  const iv = rawBytes.slice(0, 12)
  const ciphertext = rawBytes.slice(12)
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  const decryptedBytes = new Uint8Array(decryptedBuf)
  const finalBytes = isRtz1Compressed(decryptedBytes)
    ? await decompressRtz1Gzip(decryptedBytes.subarray(RTZ1_MAGIC.length))
    : decryptedBytes
  return JSON.parse(new TextDecoder().decode(finalBytes))
}

const CACHE_DIR = path.join(process.cwd(), 'data', 'evaluation_cache')

function applyLiveQuote(target: StockEvaluationData, quote: LiveStockQuote | null): StockEvaluationData {
  if (!quote) return target

  target.price = quote.price
  target.priceChange = quote.change
  target.priceChangePct = quote.changePercent
  target.tradingDate = quote.tradingDate
  target.tradingTime = quote.tradingTime
  target.basicPrice = quote.basicPrice

  // Chuẩn hóa marketCap nếu lưu dạng số thô quá lớn (> 10 tỷ) -> chuyển về tỷ đồng
  if (target.metrics.marketCap && target.metrics.marketCap > 10_000_000_000) {
    target.metrics.marketCap = Math.round(target.metrics.marketCap / 1_000_000_000)
  }

  // Tự động đồng bộ P/E, P/B và Vốn hóa theo giá live mới nhất
  if (quote.price > 0) {
    if (target.metrics.eps != null) {
      target.metrics.pe =
        target.metrics.eps > 0 ? Math.round((quote.price / target.metrics.eps) * 100) / 100 : null
    }
    if (target.metrics.bvps != null) {
      target.metrics.pb =
        target.metrics.bvps > 0 ? Math.round((quote.price / target.metrics.bvps) * 100) / 100 : null
    }
    if (target.metrics.sharesOut && target.metrics.sharesOut > 0) {
      // Vốn hóa theo tỷ đồng (VNĐ * shares / 10^9)
      target.metrics.marketCap = Math.round((quote.price * target.metrics.sharesOut) / 1_000_000_000)
    }
  }

  return target
}

const DB_EVAL_PATH = path.resolve(process.cwd(), 'data', 'stock_evaluations.db')

function getEvaluationFromDb(sym: string): any {
  const cached = EVAL_DB_LRU.get(sym)
  if (cached !== null) return cached

  try {
    const db = getReadOnlyDb(DB_EVAL_PATH)
    if (!db) return null
    const row = db
      .prepare(
        `SELECT symbol, score360_total, score360_rating, pe_vs_median, pb_vs_median, ps_vs_median,
                pe_forward, pb_forward, pe_forward_vs_median, pb_forward_vs_median, raw_json
         FROM stock_evaluations
         WHERE symbol = ?`
      )
      .get(sym) as any
    if (row) EVAL_DB_LRU.set(sym, row)
    return row || null
  } catch {
    return null
  }
}

let summaryCache: Record<string, any> | null = null
function getStockEvaluationSummary(sym: string): any {
  if (!summaryCache) {
    const summaryPath = path.resolve(process.cwd(), 'data', 'stock_evaluations_summary.json')
    if (fs.existsSync(summaryPath)) {
      try {
        summaryCache = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'))
      } catch {}
    }
  }
  return summaryCache ? summaryCache[sym] || null : null
}

/**
 * Lấy khối lượng giao dịch bình quân 15 phiên gần nhất (KLGD TB15D)
 * Đọc trực tiếp từ kho dữ liệu lịch sử giá cục bộ (0ms, 100% offline)
 */
export function getAvgTradingVol15d(symbol: string): number | null {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  try {
    const p = path.join(process.cwd(), 'data', 'price_history', `${sym}.json`)
    if (!fs.existsSync(p)) return null
    const raw = fs.readFileSync(p, 'utf-8')
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.points) && parsed.points.length > 0) {
      const last15 = parsed.points.slice(-15)
      const sum = last15.reduce((acc: number, pt: any) => acc + (Number(pt.volume) || 0), 0)
      return Math.round(sum / last15.length)
    }
  } catch {}

  return null
}

const BIG4_SHORT_NAMES = new Set(['PWC', 'KPMG', 'EY', 'Deloitte'])

const DB_FIN_PATH = path.resolve(process.cwd(), 'data', 'financial_statements.db')

export interface TtmCalculatedMetrics {
  eps: number | null
  pe: number | null
  pb: number | null
  bvps: number | null
  bookValueBn: number | null
  marketCapBn: number | null
  sharesOut: number | null
  lnstTtmBn: number | null
  latestQuarter?: string
}

/**
 * Tính toán chỉ tiêu TTM (Trailing Twelve Months) chuẩn xác 4 quý gần nhất từ BCTC kiểm toán
 * Đảm bảo P/E, EPS, P/B, BVPS và Vốn chủ sở hữu luôn phản ánh đúng thực tế kinh doanh
 */
export function calculateTtmFromFinancialStatements(
  symbol: string,
  price: number | null,
  knownSharesOut: number | null
): TtmCalculatedMetrics | null {
  try {
    const db = getReadOnlyDb(DB_FIN_PATH)
    if (!db) return null
    {
      const row = db
        .prepare('SELECT fiscal_dates, cdkt, kqkd FROM financial_statements WHERE symbol = ? AND period_type = ?')
        .get(symbol, 'quarter') as any

      if (!row) return null

      const dates = typeof row.fiscal_dates === 'string' ? JSON.parse(row.fiscal_dates) : row.fiscal_dates
      const kqkd = typeof row.kqkd === 'string' ? JSON.parse(row.kqkd) : row.kqkd
      const cdkt = typeof row.cdkt === 'string' ? JSON.parse(row.cdkt) : row.cdkt

      if (!Array.isArray(dates) || dates.length === 0 || !Array.isArray(kqkd)) return null

      // Tìm dòng Lợi nhuận sau thuế của Cổ đông Công ty mẹ (ƯU TIÊN TUYỆT ĐỐI theo chuẩn kế toán)
      let profitRow = kqkd.find((r: any) => {
        const name = (r[0] || '').toLowerCase()
        return (
          name.includes('cổ đông của công ty mẹ') ||
          name.includes('cổ đông công ty mẹ') ||
          name.includes('phân bổ cho chủ sở hữu') ||
          name.includes('phân bổ cho công ty mẹ')
        )
      })
      if (!profitRow) {
        profitRow = kqkd.find((r: any) => {
          const name = (r[0] || '').toLowerCase()
          return name.includes('cổ đông') && (name.includes('mẹ') || name.includes('chính'))
        })
      }
      if (!profitRow) {
        profitRow = kqkd.find((r: any) => {
          const name = (r[0] || '').toLowerCase()
          return (
            name === 'lãi/(lỗ) thuần sau thuế' ||
            name === 'lợi nhuận sau thuế thu nhập doanh nghiệp' ||
            name === 'lãi thuần sau thuế'
          )
        })
      }
      if (!profitRow) {
        profitRow = kqkd.find((r: any) => {
          const name = (r[0] || '').toLowerCase()
          return name.includes('sau thuế') && !name.includes('chi phí thuế') && !name.includes('hoãn lại')
        })
      }
      if (!profitRow) {
        profitRow = kqkd.find((r: any) => (r[0] || '').toLowerCase().includes('sau thuế'))
      }

      // Tìm dòng Vốn chủ sở hữu & Lợi ích cổ đông không kiểm soát (để tính đúng VCSH thuộc CĐ công ty mẹ cho BVPS/P/B)
      const equityRow = Array.isArray(cdkt)
        ? cdkt.find((r: any) => {
            const name = (r[0] || '').toLowerCase().trim()
            return name === 'vốn chủ sở hữu' || name === 'nguồn vốn chủ sở hữu'
          })
        : null
      const minorityRow = Array.isArray(cdkt)
        ? cdkt.find((r: any) => {
            const name = (r[0] || '').toLowerCase().trim()
            return (
              name === 'lợi ích cổ đông không kiểm soát' ||
              name === 'lợi ích của cổ đông không kiểm soát' ||
              name === 'lợi ích của cổ đông thiểu số' ||
              name === 'lợi ích cổ đông thiểu số'
            )
          })
        : null

      if (!profitRow) return null

      const profitVals = profitRow.slice(3).filter((v: any) => v != null && Number.isFinite(Number(v)))
      // Chỉ tính TTM khi có đủ 4 quý thực tế (tránh cộng 1-2 quý ở doanh nghiệp chỉ công bố năm làm sai lệch EPS/PE 2-4x)
      const hasFull4Quarters = profitVals.length >= 4
      const last4Profits = hasFull4Quarters ? profitVals.slice(-4) : []
      const lnstTtmVnd = hasFull4Quarters
        ? last4Profits.reduce((sum: number, v: any) => sum + (Number(v) || 0), 0)
        : null

      let latestEquityVnd: number | null = null
      let parentEquityVnd: number | null = null
      if (equityRow) {
        for (let i = equityRow.length - 1; i >= 3; i--) {
          const v = equityRow[i]
          if (v != null && Number.isFinite(Number(v))) {
            latestEquityVnd = Number(v)
            const miVal = minorityRow && minorityRow[i] != null && Number.isFinite(Number(minorityRow[i]))
              ? Number(minorityRow[i])
              : 0
            // Chỉ trừ lợi ích CĐKKS dương hợp lệ (< tổng VCSH) để ra đúng VCSH thuộc cổ đông công ty mẹ
            parentEquityVnd =
              miVal > 0 && latestEquityVnd > 0 && miVal < latestEquityVnd
                ? latestEquityVnd - miVal
                : latestEquityVnd
            break
          }
        }
      }

      // Xác định số cổ phiếu lưu hành
      let shares = knownSharesOut && knownSharesOut > 0 ? knownSharesOut : null

      // Nếu chưa có sharesOut, có thể suy ra từ Vốn góp / 10.000 (mệnh giá 10k/cp)
      if (!shares && Array.isArray(cdkt)) {
        const charterCapRow = cdkt.find((r: any) => {
          const name = (r[0] || '').toLowerCase()
          return name === 'vốn góp' || name === 'vốn đầu tư của chủ sở hữu' || name === 'vốn điều lệ'
        })
        if (charterCapRow) {
          const capVals = charterCapRow.slice(3).filter((v: any) => v != null)
          if (capVals.length > 0) {
            const charterCapVnd = Number(capVals[capVals.length - 1])
            if (charterCapVnd > 0) {
              shares = Math.round(charterCapVnd / 10000)
            }
          }
        }
      }

      const eps =
        shares && shares > 0 && lnstTtmVnd != null
          ? Math.round((lnstTtmVnd / shares) * 10) / 10
          : null
      const bvps =
        shares && shares > 0 && parentEquityVnd != null
          ? Math.round((parentEquityVnd / shares) * 10) / 10
          : null
      const pe = price && eps != null && eps > 0 ? Math.round((price / eps) * 100) / 100 : null
      const pb = price && bvps != null && bvps > 0 ? Math.round((price / bvps) * 100) / 100 : null
      const marketCapBn = price && shares ? Math.round((price * shares) / 1_000_000_000) : null
      const bookValueBn = parentEquityVnd != null ? Math.round(parentEquityVnd / 1_000_000_000) : null

      return {
        eps,
        pe,
        pb,
        bvps,
        bookValueBn,
        marketCapBn,
        sharesOut: shares,
        lnstTtmBn: lnstTtmVnd != null ? Math.round(lnstTtmVnd / 1_000_000_000) : null,
        latestQuarter: dates[dates.length - 1],
      }
    }
  } catch {
    return null
  }
}

export async function getStockEvaluation(symbol: string): Promise<StockEvaluationData | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  // 1. Chuẩn WiData: Không block SSR chờ API bên thứ ba.
  // Đọc từ cache RAM nếu có sẵn, không thì dùng dữ liệu SQLite + company_websites.json nội bộ 0ms
  const liveQuote = getLiveStockQuoteFromCache(sym)
  const websiteMeta = getCompanyWebsiteMeta(sym)

  // 2. Đọc dữ liệu đánh giá 360° từ SQLite nội bộ (1.368 mã, < 0.2ms)
  let dbRow = getEvaluationFromDb(sym)

  let valData: any = null
  if (dbRow?.raw_json) {
    try {
      valData = typeof dbRow.raw_json === 'string' ? JSON.parse(dbRow.raw_json) : dbRow.raw_json
    } catch {}
  }

  // Fallback đọc từ file cache nếu có
  if (!valData) {
    const cacheFile = path.join(CACHE_DIR, `${sym}.json`)
    if (fs.existsSync(cacheFile)) {
      try {
        valData = JSON.parse(fs.readFileSync(cacheFile, 'utf-8'))
      } catch {}
    }
  }

  // 2b. Fallback đọc từ tóm tắt siêu nhẹ bundle kèm web (0.01ms)
  const sum = getStockEvaluationSummary(sym)
  if (!dbRow && !valData && sum) {
    dbRow = {
      score360_total: sum.score,
      score360_rating: sum.rating,
      pe_vs_median: sum.pe_m,
      pb_vs_median: sum.pb_m,
      ps_vs_median: sum.ps_m,
      pe_forward: sum.pe_f,
      pb_forward: sum.pb_f,
      pe_forward_vs_median: sum.pe_fm,
      pb_forward_vs_median: sum.pb_fm,
    }
    valData = {
      snapshot: {
        price: sum.price,
        market_cap_bn: sum.mc,
        pe: sum.pe,
        pb: sum.pb,
        ps: sum.ps,
        eps: sum.eps,
        bvps: sum.bvps,
      },
      lastEps: sum.eps,
      lastBvps: sum.bvps,
      lastCirculationVol: sum.shares,
    }
  }

  // 3. Fallback đọc từ Supabase Cloud Database (<25ms, Vercel 24/7 khi tắt máy)
  if (!dbRow && !valData) {
    try {
      const supabase = getSupabase()
      if (supabase) {
        const { data, error } = await supabase
          .from('stock_evaluations')
          .select('*')
          .eq('symbol', sym)
          .maybeSingle()
        if (!error && data) {
          dbRow = data
          if (data.raw_json) {
            valData = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json
          }
        }
      }
    } catch {}
  }

  const s = valData?.snapshot
  const score = dbRow?.score360_total ?? s?.score360_total ?? null

  let ratingText = dbRow?.score360_rating || 'TRUNG BÌNH'
  if (score != null && !dbRow?.score360_rating) {
    if (score >= 8.0) ratingText = 'XUẤT SẮC'
    else if (score >= 6.5) ratingText = 'TỐT'
    else if (score >= 5.0) ratingText = 'KHÁ'
    else ratingText = 'CẦN LƯU Ý'
  }

  const rawAuditor = websiteMeta?.auditor ?? valData?.metrics?.auditor ?? null
  const auditor = formatAuditorShortName(rawAuditor)
  const isBig4 = auditor !== '—' && BIG4_SHORT_NAMES.has(auditor)
  const localVol15d = getAvgTradingVol15d(sym)
  const volumeFinal = localVol15d ?? valData?.metrics?.volume10d ?? liveQuote?.volume ?? null

  const currentPriceForTtm = liveQuote?.price ?? s?.price ?? sum?.price ?? null
  const rawSharesOut =
    valData?.metrics?.sharesOut ??
    valData?.lastCirculationVol ??
    sum?.shares ??
    null

  // 4. Tính toán TTM 4 quý gần nhất từ BCTC thực tế (ưu tiên số 1 để chỉ số chuẩn xác tuyệt đối)
  const ttmMetrics = calculateTtmFromFinancialStatements(sym, currentPriceForTtm, rawSharesOut)

  const finalSharesOut = ttmMetrics?.sharesOut ?? rawSharesOut
  const finalEps =
    ttmMetrics?.eps ??
    valData?.metrics?.eps ??
    valData?.lastEps ??
    s?.eps ??
    sum?.eps ??
    null
  const finalBvps =
    ttmMetrics?.bvps ??
    valData?.metrics?.bvps ??
    valData?.lastBvps ??
    s?.bvps ??
    sum?.bvps ??
    null
  const finalBookValue =
    ttmMetrics?.bookValueBn ??
    (finalBvps && finalSharesOut ? Math.round((finalBvps * finalSharesOut) / 1_000_000_000) : null)

  // P/E ưu tiên theo Live Price / EPS TTM; tuyệt đối KHÔNG fallback sang P/E dương cũ khi doanh nghiệp đang lỗ (EPS <= 0)
  let finalPe: number | null = null
  if (finalEps != null && finalEps <= 0) {
    finalPe = null
  } else {
    finalPe = ttmMetrics?.pe ?? null
    if (!finalPe && currentPriceForTtm && finalEps && finalEps > 0) {
      finalPe = Math.round((currentPriceForTtm / finalEps) * 100) / 100
    }
    if (!finalPe) {
      finalPe = valData?.metrics?.pe ?? s?.pe ?? sum?.pe ?? null
    }
  }

  // P/B ưu tiên theo Live Price / BVPS; tuyệt đối KHÔNG fallback sang P/B dương cũ khi âm vốn chủ sở hữu (BVPS <= 0)
  let finalPb: number | null = null
  if (finalBvps != null && finalBvps <= 0) {
    finalPb = null
  } else {
    finalPb = ttmMetrics?.pb ?? null
    if (!finalPb && currentPriceForTtm && finalBvps && finalBvps > 0) {
      finalPb = Math.round((currentPriceForTtm / finalBvps) * 100) / 100
    }
    if (!finalPb) {
      finalPb = valData?.metrics?.pb ?? s?.pb ?? sum?.pb ?? null
    }
  }

  let finalMarketCap = ttmMetrics?.marketCapBn ?? s?.market_cap_bn ?? sum?.mc ?? null
  if (!finalMarketCap && currentPriceForTtm && finalSharesOut && finalSharesOut > 0) {
    finalMarketCap = Math.round((currentPriceForTtm * finalSharesOut) / 1_000_000_000)
  }

  const result: StockEvaluationData = {
    symbol: sym,
    score360:
      score != null
        ? {
            total: score,
            ratingText,
            peVsMedian: dbRow?.pe_vs_median ?? s?.pe_vs_median ?? null,
            pbVsMedian: dbRow?.pb_vs_median ?? s?.pb_vs_median ?? null,
            psVsMedian: dbRow?.ps_vs_median ?? s?.ps_vs_median ?? null,
            peForward: dbRow?.pe_forward ?? s?.pe_forward ?? null,
            peForwardVsMedian: dbRow?.pe_forward_vs_median ?? s?.pe_forward_vs_median ?? null,
            pbForward: dbRow?.pb_forward ?? s?.pb_forward ?? null,
            pbForwardVsMedian: dbRow?.pb_forward_vs_median ?? s?.pb_forward_vs_median ?? null,
          }
        : null,
    price: currentPriceForTtm,
    metrics: {
      marketCap: finalMarketCap,
      pe: finalPe,
      eps: finalEps,
      volume10d: volumeFinal,
      pb: finalPb,
      ps: s?.ps ?? sum?.ps ?? valData?.ps?.at(-1) ?? null,
      bvps: finalBvps,
      sharesOut: finalSharesOut,
      evEbitda: valData?.metrics?.evEbitda || null,
      beta: valData?.metrics?.beta ?? null,
      auditor: auditor !== '—' ? auditor : null,
      isBig4,
      bookValue: finalBookValue,
    },
  }

  return applyLiveQuote(result, liveQuote)
}
