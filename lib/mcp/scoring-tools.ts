// ─────────────────────────────────────────────────────────────────────────────
// lib/mcp/scoring-tools.ts
// Dịch vụ Chấm điểm Định giá 2 Tầng trên VPS cho MCP Server (Quy trình Chuẩn 3 Động Cơ Lãi Kép):
//   - Tầng 1 (cham_diem_co_phieu): Tra cứu kho 111+ mã đã chấm sẵn + tính lại điểm
//     động theo thị giá live hôm nay (0đ chi phí AI, 100% bảo mật công thức).
//   - Tầng 2 (tinh_diem_dinh_gia): Hộp đen toán học 3 động cơ trên VPS cho ~850 mã
//     chưa chấm — AI của khách đọc BCTC & gửi số liệu kế toán thô, VPS chạy toàn
//     bộ công thức bí mật và chỉ trả về bảng kết quả cuối cùng (0đ chi phí AI của chủ web).
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'node:fs'
import path from 'node:path'
import nghienCuuAiSnapshotFallback from '@/data/nghien_cuu_ai_snapshot.json'
import scoringParamsFallback from '@/data/nghien_cuu_ai_scoring_params.json'
import updatesFallback from '@/data/nghien_cuu_ai_updates.json'
import {
  computeThreeEngineScore,
  solveTargetPriceForScore,
  type ScoringModelParams,
  type DynamicScoreBreakdown,
  type SlugUpdateHistory,
} from '@/lib/nghien-cuu-ai-scoring'
import { fetchAllResearchQuotes, type DailyQuoteSnapshot } from '@/lib/nghien-cuu-ai-live-prices'
import { getEnrichedScreenerStocks } from '@/lib/screener-data-service'
import {
  runClassicBlackBoxEngine,
  formatClassicBlackBoxMarkdown,
  evaluateClassicAction,
  type ClassicBlackBoxInput,
} from '@/lib/nghien-cuu-ai-classic-engine'

export interface McpCallerContext {
  userId?: string
  email?: string
  isVip: boolean
  isAdmin: boolean
}

const DATA_CACHE_TTL_MS = 30 * 1000
let cachedDb: {
  expiresAt: number
  snapshot: any[]
  paramsMap: Record<string, ScoringModelParams>
  updatesMap: Record<string, SlugUpdateHistory>
} | null = null

function loadScoringDatabase() {
  const now = Date.now()
  if (cachedDb && cachedDb.expiresAt > now) {
    return cachedDb
  }

  let snapshot: any[] = nghienCuuAiSnapshotFallback as any[]
  let paramsMap: Record<string, ScoringModelParams> = scoringParamsFallback as Record<
    string,
    ScoringModelParams
  >
  let updatesMap: Record<string, SlugUpdateHistory> = updatesFallback as Record<
    string,
    SlugUpdateHistory
  >

  try {
    const snapPath = path.join(process.cwd(), 'data', 'nghien_cuu_ai_snapshot.json')
    if (fs.existsSync(snapPath)) {
      snapshot = JSON.parse(fs.readFileSync(snapPath, 'utf-8'))
    }
    const paramsPath = path.join(process.cwd(), 'data', 'nghien_cuu_ai_scoring_params.json')
    if (fs.existsSync(paramsPath)) {
      paramsMap = JSON.parse(fs.readFileSync(paramsPath, 'utf-8'))
    }
    const updatesPath = path.join(process.cwd(), 'data', 'nghien_cuu_ai_updates.json')
    if (fs.existsSync(updatesPath)) {
      updatesMap = JSON.parse(fs.readFileSync(updatesPath, 'utf-8'))
    }
  } catch {
    // Fallback sang bản import tĩnh
  }

  cachedDb = {
    expiresAt: now + DATA_CACHE_TTL_MS,
    snapshot,
    paramsMap,
    updatesMap,
  }
  return cachedDb
}

/**
 * Ghi log nhẹ lên ổ đĩa VPS để chủ hệ thống thống kê các mã VIP hay chấm điểm nhất
 * (đặc biệt các mã chưa có trong kho Tầng 1 để ưu tiên chấm bài chuyên sâu).
 */
export function appendMcpScoringLog(entry: {
  email?: string
  tool: 'cham_diem_co_phieu' | 'tinh_diem_dinh_gia'
  symbol: string
  tier: 'tier1-db' | 'tier1-miss' | 'tier2-blackbox'
  finalScore?: number | null
  gScore?: number | null
  priceK?: number | null
}) {
  try {
    const logDir = path.join(process.cwd(), 'data')
    if (!fs.existsSync(logDir)) return
    const logPath = path.join(logDir, 'mcp_scoring_log.jsonl')
    // Tự xoay vòng file log nếu vượt quá 5MB để tránh đầy ổ đĩa VPS
    try {
      if (fs.existsSync(logPath) && fs.statSync(logPath).size > 5 * 1024 * 1024) {
        fs.renameSync(logPath, `${logPath}.prev`)
      }
    } catch {}
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      ...entry,
    })
    fs.appendFileSync(logPath, line + '\n', 'utf-8')
  } catch {
    // Không bao giờ làm gián đoạn phản hồi MCP nếu ổ đĩa không ghi được
  }
}

export function buildVipRequiredScoringMessage(): string {
  return [
    '🔒 **TÍNH NĂNG CHẤM ĐIỂM ĐỊNH GIÁ ĐỘC QUYỀN DÀNH RIÊNG CHO HỘI VIÊN VIP**',
    '',
    'Hệ thống Chấm điểm Định giá Lãi kép 5 Năm (Mốc chuẩn 10%/năm = 100 điểm) và Động cơ Định giá Trực tuyến là đặc quyền dành riêng cho Hội viên VIP của **dulieudautu.com**.',
    '',
    '👉 Vui lòng nâng cấp tài khoản VIP (chỉ từ 74.000đ/tháng với gói 1 năm) tại: https://www.dulieudautu.com/nang-cap để mở khóa toàn bộ công cụ chấm điểm cổ phiếu trên Google Gemini, Claude, ChatGPT và Grok.',
    '',
    '💡 *Lưu ý: Yêu cầu này không bị trừ vào hạn mức 5 câu hỏi MCP miễn phí hôm nay của bạn.*',
  ].join('\n')
}

function fmtVnd(priceK: number | null | undefined): string {
  if (priceK == null || !isFinite(priceK) || priceK <= 0) return '—'
  return `${Math.round(priceK * 1000).toLocaleString('vi-VN')} đ/cp`
}

function fmtNumVn(val: number | null | undefined, decimals = 1): string {
  if (val == null || !isFinite(val)) return '—'
  return val.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

interface PrimaryMatch {
  ticker: string
  report: any
  params: ScoringModelParams | null
  updateHistory: SlugUpdateHistory | null
}

function findPrimaryReportForTicker(ticker: string): PrimaryMatch | null {
  const sym = ticker.toUpperCase().trim()
  const { snapshot, paramsMap, updatesMap } = loadScoringDatabase()

  const candidates = snapshot.filter(
    (r) => String(r.ticker || '').toUpperCase().trim() === sym
  )
  if (candidates.length === 0) return null

  // Ưu tiên: (1) isPrimaryForTicker === true -> (2) có params -> (3) chuẩn V1 (3 động cơ) -> (4) mới cập nhật nhất
  const versionRank = (v?: string) => {
    if (!v || v === 'v1') return 4
    if (v === 'v2.5') return 3
    if (v === 'v2') return 2
    return 1
  }

  candidates.sort((a, b) => {
    const pa = paramsMap[a.slug] || null
    const pb = paramsMap[b.slug] || null
    const primDiff = Number(Boolean(pb?.isPrimaryForTicker)) - Number(Boolean(pa?.isPrimaryForTicker))
    if (primDiff !== 0) return primDiff
    const hasParamDiff = Number(Boolean(pb)) - Number(Boolean(pa))
    if (hasParamDiff !== 0) return hasParamDiff
    const verDiff = versionRank(pb?.modelVersion) - versionRank(pa?.modelVersion)
    if (verDiff !== 0) return verDiff
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  })

  const best = candidates[0]
  return {
    ticker: sym,
    report: best,
    params: paramsMap[best.slug] || null,
    updateHistory: updatesMap[best.slug] || null,
  }
}

function buildTier1NotFoundGuidance(missingSymbols: string[]): string {
  const list = missingSymbols.join(', ')
  return [
    `### 🧭 MÃ CHƯA CÓ TRONG KHO CHẤM SẴN: ${list}`,
    `Mã **${list}** chưa có báo cáo chấm điểm sẵn trên hệ thống. AI có thể **tự chấm điểm ngay bằng Động cơ Hộp Đen Độc Quyền (3 Động cơ Lãi kép)** theo đúng 2 bước sau:`,
    `1. Gọi công cụ \`tra_cuu_ho_so_tai_chinh\` cho mã **${missingSymbols[0]}** để đọc đầy đủ BCTC, BCTN, AGM, thị giá và chỉ số tài chính.`,
    `2. Phân tích cơ bản 5 trụ cột (tiền mặt ròng, tài sản ẩn/của để dành, công ty liên kết, nghĩa vụ tài chính đất đai/CPH 2 lớp, quản trị & giao dịch bên liên quan, dự phóng LNST hợp nhất, LNST cốt lõi trừ lãi tiền gửi và cổ tức tiền mặt, SOTP chuẩn hóa & RNAV cơ sở) rồi gửi các con số đầu vào thô đó vào công cụ **\`tinh_diem_dinh_gia\`** để máy chủ dulieudautu.com tính P/E Lõi, Điểm Phòng thủ (Cấp 1), Điểm Xếp hạng Chuẩn hóa (Cấp 2), Điểm Mở khóa (Cấp 3) và Bảng mô phỏng 100 triệu đồng.`,
  ].join('\n')
}

interface ComputedTier1Item {
  ticker: string
  report: any
  params: ScoringModelParams | null
  updateHistory: SlugUpdateHistory | null
  quote: DailyQuoteSnapshot | null
  livePriceK: number
  breakdown: DynamicScoreBreakdown | null
  score: number
  defensiveScore: number
  yDivPct: number | null
  gScore: number
  buyPrice150K: number | null
  buyPrice200K: number | null
  targetPriceK: number | null
  priceToSotp: number | null
  upsidePct: number | null
  verdictLabel: string
  maxAllocation: string
}

function computeTier1Item(
  match: PrimaryMatch,
  quote: DailyQuoteSnapshot | null,
  customGScore?: number
): ComputedTier1Item {
  const { ticker, report, params, updateHistory } = match
  const basePriceK = Number(params?.basePrice || report.price || 0)
  const livePriceK = quote?.price && quote.price > 0 ? quote.price : basePriceK

  let breakdown: DynamicScoreBreakdown | null = null
  let score = Number(report.score || 0)
  let defensiveScore = score
  let yDivPct: number | null = null
  let gScore = customGScore ?? Number(params?.gScore ?? 1.0)
  let buyPrice150K: number | null = null
  let buyPrice200K: number | null = null
  let targetPriceK: number | null = params?.sotpPerShare ?? params?.fv5PerShare ?? report.targetPrice ?? null

  if (params && livePriceK > 0) {
    const opts = customGScore != null ? { overrideGScore: customGScore } : undefined
    breakdown = computeThreeEngineScore(params, livePriceK, opts)
    score = breakdown.score
    defensiveScore = breakdown.defensiveScore
    yDivPct = breakdown.yDivPct
    gScore = breakdown.gScore
    targetPriceK = params.sotpPerShare || breakdown.fv5PerShare || targetPriceK
    buyPrice150K = breakdown.buyPrice150 ?? solveTargetPriceForScore(params, 150, opts)
    buyPrice200K = breakdown.buyPrice200 ?? solveTargetPriceForScore(params, 200, opts)
  } else if (basePriceK > 0 && livePriceK > 0 && report.score != null) {
    score = Math.round(Number(report.score) * (basePriceK / livePriceK) * 10) / 10
    defensiveScore = score
  }

  const priceToSotp =
    targetPriceK && targetPriceK > 0 && livePriceK > 0
      ? Math.round((livePriceK / targetPriceK) * 100) / 100
      : null

  const upsidePct =
    targetPriceK && livePriceK > 0
      ? Math.round(((targetPriceK - livePriceK) / livePriceK) * 1000) / 10
      : null

  const verdict = evaluateClassicAction(score, gScore)

  return {
    ticker,
    report,
    params,
    updateHistory,
    quote,
    livePriceK,
    breakdown,
    score,
    defensiveScore,
    yDivPct,
    gScore,
    buyPrice150K,
    buyPrice200K,
    targetPriceK,
    priceToSotp,
    upsidePct,
    verdictLabel: verdict.actionLabel,
    maxAllocation: verdict.maxAllocation,
  }
}

function formatSingleTier1Report(item: ComputedTier1Item): string {
  const { ticker, report, params, updateHistory, quote, livePriceK, breakdown } = item
  const verLabel =
    !params?.modelVersion || params.modelVersion === 'v1'
      ? 'Chuẩn 3 Động Cơ Lãi Kép dulieudautu.com'
      : params.modelVersion === 'v3'
        ? 'Báo cáo V3.0 trong kho'
        : params.modelVersion === 'v2.5'
          ? 'Báo cáo V2.5 trong kho'
          : 'Báo cáo V2.0 trong kho'

  const chg1DStr =
    quote && isFinite(quote.changePercent)
      ? ` (${quote.changePercent >= 0 ? '+' : ''}${fmtNumVn(quote.changePercent, 2)}%${quote.tradingDate ? ` • ${quote.tradingDate}` : ''})`
      : ''

  const basePriceK = params?.basePrice ?? report.price
  const baseScore = params?.baseScore ?? report.score
  const scoreDelta = baseScore != null ? Math.round((item.score - baseScore) * 10) / 10 : null
  const deltaStr =
    scoreDelta != null
      ? ` (${scoreDelta >= 0 ? '+' : ''}${fmtNumVn(scoreDelta, 1)}đ so với lúc lập báo cáo ngày ${report.date} tại giá ${fmtVnd(basePriceK)})`
      : ''

  const lines: string[] = [
    `# 🎯 ĐIỂM ĐỊNH GIÁ ĐỘC QUYỀN CẬP NHẬT HÔM NAY: ${ticker}`,
    `*Nguồn: Kho Nghiên cứu Chuyên sâu AI dulieudautu.com · ${verLabel}${params?.reportPeriod ? ` · Kỳ ${params.reportPeriod}` : ''} · Mốc chuẩn: Gửi tiết kiệm lãi kép 10,0%/năm = 100 điểm*\n`,
    `## 📌 TÓM TẮT ĐIỂM ĐỘNG THEO THỊ GIÁ HÔM NAY`,
    `- **Thị giá trực tiếp:** **${fmtVnd(livePriceK)}**${chg1DStr}`,
    `- **🏆 ĐIỂM XẾP HẠNG CHUẨN HÓA HÔM NAY (Cấp độ 2):** **${fmtNumVn(item.score, 1)} ĐIỂM**${deltaStr}`,
    `- **Điểm Phòng thủ Tuyệt đối (Cấp 1):** **${fmtNumVn(item.defensiveScore, 1)} điểm** | **Tỷ suất cổ tức tiền mặt:** **${item.yDivPct != null ? `${fmtNumVn(item.yDivPct, 2)}%/năm` : '—'}** | **\`G-Score\` đang áp dụng:** **${fmtNumVn(item.gScore, 2)}**`,
    `- **SOTP Chuẩn hóa / Mục tiêu:** **${fmtVnd(item.targetPriceK)}**${item.priceToSotp != null ? ` (Giá / SOTP = **${fmtNumVn(item.priceToSotp, 2)}x**` : ''}${item.upsidePct != null ? `, ${item.upsidePct >= 0 ? '+' : ''}${fmtNumVn(item.upsidePct, 1)}%` : ''}${item.priceToSotp != null ? ')' : ''}`,
    `- **Vùng giá hành động (theo \`G-Score\` ${fmtNumVn(item.gScore, 2)}):** Tích sản khá (**≥150đ**): **≤ ${fmtVnd(item.buyPrice150K)}** | Trọng điểm (**>200đ**): **≤ ${fmtVnd(item.buyPrice200K)}**`,
    `- **➡️ KHUYẾN NGHỊ TẠI GIÁ HÔM NAY:** **${item.verdictLabel}** | **Tỷ trọng vốn khuyến nghị:** **${item.maxAllocation}**`,
  ]

  // Bảng nhạy G-Score động theo giá hôm nay (khi có params đầy đủ)
  if (params && livePriceK > 0) {
    lines.push(`\n### 🛡️ BẢNG QUY ĐỔI NHANH THEO \`G-SCORE\` CÁ NHÂN TẠI GIÁ HÔM NAY`)
    lines.push(
      `| Mức \`G-Score\` | Điểm Phòng Thủ (C1) | Điểm Chuẩn Hóa (C2) | Giá Tích Sản (150đ) | Giá Trọng Điểm (200đ) | Khuyến Nghị |`
    )
    lines.push(`|:---|---:|---:|---:|---:|:---|`)
    for (const g of [0.7, 0.85, 1.0, 1.15]) {
      const bdG = computeThreeEngineScore(params, livePriceK, { overrideGScore: g })
      const p150 = bdG.buyPrice150 ?? solveTargetPriceForScore(params, 150, { overrideGScore: g })
      const p200 = bdG.buyPrice200 ?? solveTargetPriceForScore(params, 200, { overrideGScore: g })
      const actG = evaluateClassicAction(bdG.score, g)
      const activeMark = Math.abs(g - item.gScore) < 0.03 ? ' ◄' : ''
      lines.push(
        `| **G = ${fmtNumVn(g, 2)}${activeMark}** | ${fmtNumVn(bdG.defensiveScore, 1)}đ | **${fmtNumVn(bdG.score, 1)}đ** | ${fmtVnd(p150)} | ${fmtVnd(p200)} | ${actG.actionLabel} |`
      )
    }
  }

  // Bảng mô phỏng lãi kép 100 triệu đồng trong 5 năm
  if (breakdown) {
    const defCagr = breakdown.defensiveScore / 10 / 100
    const def1Y = Math.round(100 * Math.pow(1 + defCagr, 1) * 10) / 10
    const def3Y = Math.round(100 * Math.pow(1 + defCagr, 3) * 10) / 10
    const def5Y = Math.round(100 * Math.pow(1 + defCagr, 5) * 10) / 10

    lines.push(`\n### 💰 MÔ PHỎNG LÃI KÉP 100 TRIỆU ĐỒNG TRONG 5 NĂM (TẠI GIÁ ${fmtVnd(livePriceK)})`)
    lines.push(`| Kịch Bản | Sau 1 Năm | Sau 3 Năm | Sau 5 Năm | CAGR 5 Năm | Điểm Quy Chuẩn |`)
    lines.push(`|:---|---:|---:|---:|---:|---:|`)
    lines.push(`| **0. Gửi Tiết kiệm 10%/năm (Gộp gốc + lãi)** | 110,0 tr | 133,1 tr | 161,1 tr | 10,00%/năm | **100,0 ĐIỂM** |`)
    lines.push(
      `| **1. ${ticker} — Cấp độ Phòng thủ Tuyệt đối** | ${fmtNumVn(def1Y, 1)} tr | ${fmtNumVn(def3Y, 1)} tr | ${fmtNumVn(def5Y, 1)} tr | ${fmtNumVn(defCagr * 100, 2)}%/năm | **${fmtNumVn(breakdown.defensiveScore, 1)} ĐIỂM** |`
    )
    lines.push(
      `| **2. ${ticker} — Cấp độ Chuẩn hóa Thực tế** | ${fmtNumVn(breakdown.compound100m1Y, 1)} tr | ${fmtNumVn(breakdown.compound100m3Y, 1)} tr | ${fmtNumVn(breakdown.compound100m5Y, 1)} tr | ${fmtNumVn(breakdown.cagrPct, 2)}%/năm | **${fmtNumVn(breakdown.score, 1)} ĐIỂM** |`
    )
  }

  // Sự kiện cập nhật điểm mới nhất (nếu có)
  if (updateHistory && Array.isArray(updateHistory.events) && updateHistory.events.length > 0) {
    const recent = [...updateHistory.events]
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
      .slice(0, 3)
    lines.push(`\n### ⚡ LỊCH SỬ CẬP NHẬT ĐIỂM THEO TIN TỨC / SỰ KIỆN MỚI NHẤT`)
    for (const ev of recent) {
      const sign = ev.fundamentalDelta >= 0 ? '+' : ''
      lines.push(
        `- **[${ev.date}] ${ev.eventType} — ${ev.title}:** Tác động nội tại **${sign}${fmtNumVn(ev.fundamentalDelta, 1)}đ** (${fmtNumVn(ev.oldScoreAtSamePrice, 1)}đ → ${fmtNumVn(ev.newScoreAtSamePrice, 1)}đ tại giá ${fmtVnd(ev.priceAtEvent)}). ${ev.summary}`
      )
    }
  }

  if (report.summary) {
    lines.push(`\n### 📝 TÓM TẮT LUẬN ĐIỂM NGHIÊN CỨU`)
    lines.push(report.summary)
  }

  lines.push(
    `\n💡 *Muốn xem toàn văn bài phân tích chuyên sâu và thuyết minh BCTC của ${ticker}, hãy gọi thêm \`tra_cuu_ho_so_tai_chinh(symbol="${ticker}")\`. Muốn tự điều chỉnh giả định hoặc G-Score riêng, có thể gọi \`tinh_diem_dinh_gia\`.*`
  )

  return lines.join('\n')
}

/**
 * TIER 1 HANDLER: Tra cứu điểm định giá cập nhật hôm nay (1 hoặc nhiều mã)
 */
export async function handleTier1ScoreLookup(
  args: {
    symbol?: string
    symbols?: string[]
    customGScore?: number
  },
  ctx: McpCallerContext
): Promise<string> {
  if (!ctx.isVip && !ctx.isAdmin) {
    return buildVipRequiredScoringMessage()
  }

  const rawList: string[] = []
  if (args.symbol) rawList.push(args.symbol)
  if (Array.isArray(args.symbols)) rawList.push(...args.symbols)

  const uniqueSyms = Array.from(
    new Set(
      rawList
        .map((s) => String(s || '').toUpperCase().trim())
        .filter((s) => s.length >= 2 && s.length <= 6)
    )
  ).slice(0, 5)

  if (uniqueSyms.length === 0) {
    return 'Vui lòng cung cấp ít nhất 1 mã cổ phiếu (ví dụ: `symbol: "MWG"` hoặc `symbols: ["LHG", "DRI", "GMD"]`).'
  }

  const matches: PrimaryMatch[] = []
  const missing: string[] = []
  for (const sym of uniqueSyms) {
    const m = findPrimaryReportForTicker(sym)
    if (m) matches.push(m)
    else missing.push(sym)
  }

  // Lấy giá live hôm nay song song cho các mã tìm thấy
  const { quotes } =
    matches.length > 0
      ? await fetchAllResearchQuotes(matches.map((m) => m.ticker))
      : { quotes: new Map<string, DailyQuoteSnapshot>() }

  const computed = matches.map((m) =>
    computeTier1Item(m, quotes.get(m.ticker) ?? null, args.customGScore)
  )

  // Ghi log sử dụng trên VPS
  for (const item of computed) {
    appendMcpScoringLog({
      email: ctx.email,
      tool: 'cham_diem_co_phieu',
      symbol: item.ticker,
      tier: 'tier1-db',
      finalScore: item.score,
      gScore: item.gScore,
      priceK: item.livePriceK,
    })
  }
  for (const sym of missing) {
    appendMcpScoringLog({
      email: ctx.email,
      tool: 'cham_diem_co_phieu',
      symbol: sym,
      tier: 'tier1-miss',
    })
  }

  // Trường hợp 1 mã duy nhất
  if (uniqueSyms.length === 1) {
    if (computed.length === 1) {
      return formatSingleTier1Report(computed[0])
    }
    return buildTier1NotFoundGuidance(missing)
  }

  // Trường hợp so sánh 2–5 mã (Ma trận So sánh Ngang hàng — Phần 4 Quy trình cũ)
  computed.sort((a, b) => b.score - a.score)
  const sections: string[] = []

  if (computed.length > 0) {
    const rows: string[] = [
      `# 🏆 MA TRẬN SO SÁNH NGANG HÀNG & PHÂN BỔ VỐN (${computed.map((c) => c.ticker).join(' VS ')})`,
      `*Tính toán động theo thị giá trực tiếp hôm nay · Xếp theo Điểm Xếp hạng Chuẩn hóa (Cấp 2) từ cao xuống thấp*\n`,
      `| Hạng | Mã CP | Thị Giá | Giá / SOTP | Cổ tức (\`Y_div\`) | \`G-Score\` | Phòng Thủ (C1) | **ĐIỂM CHUẨN HÓA (C2)** | Giá Mua 150đ / 200đ | Khuyến Nghị & Tỷ Trọng |`,
      `|:---:|:---:|---:|---:|---:|---:|---:|---:|:---:|:---|`,
    ]
    computed.forEach((c, idx) => {
      rows.push(
        `| #${idx + 1} | **${c.ticker}** | ${fmtVnd(c.livePriceK)} | ${c.priceToSotp != null ? `${fmtNumVn(c.priceToSotp, 2)}x` : '—'} | ${c.yDivPct != null ? `${fmtNumVn(c.yDivPct, 1)}%` : '—'} | ${fmtNumVn(c.gScore, 2)} | ${fmtNumVn(c.defensiveScore, 1)}đ | **${fmtNumVn(c.score, 1)}đ** | ${c.buyPrice150K ? `${fmtNumVn(c.buyPrice150K, 1)}k` : '—'} / ${c.buyPrice200K ? `${fmtNumVn(c.buyPrice200K, 1)}k` : '—'} | ${c.verdictLabel} (${c.maxAllocation}) |`
      )
    })
    sections.push(rows.join('\n'))
  }

  if (missing.length > 0) {
    sections.push(buildTier1NotFoundGuidance(missing))
  }

  return sections.join('\n\n')
}

/**
 * TIER 2 HANDLER: Hộp đen Toán học Quy trình cũ (V1 — 3 Động cơ Lãi kép) chạy trên VPS
 */
export async function handleTier2BlackBoxClassic(
  rawInput: Omit<ClassicBlackBoxInput, 'currentPriceK' | 'currentSharesMillion'> & {
    currentPriceK?: number
    currentSharesMillion?: number
  },
  ctx: McpCallerContext
): Promise<string> {
  if (!ctx.isVip && !ctx.isAdmin) {
    return buildVipRequiredScoringMessage()
  }

  const sym = String(rawInput.symbol || '').toUpperCase().trim()
  if (!sym) {
    throw new Error('Thiếu mã cổ phiếu (symbol).')
  }

  // 1. Tự động lấy thị giá live hôm nay nếu AI khách bỏ trống hoặc truyền <= 0
  let currentPriceK =
    rawInput.currentPriceK != null && isFinite(rawInput.currentPriceK) && rawInput.currentPriceK > 0
      ? rawInput.currentPriceK > 500
        ? rawInput.currentPriceK / 1000
        : rawInput.currentPriceK
      : 0
  let priceDateLabel: string | null = null

  const sc = getEnrichedScreenerStocks().find((s) => s.ticker.toUpperCase() === sym) || null

  if (currentPriceK <= 0) {
    const { quotes } = await fetchAllResearchQuotes([sym])
    const q = quotes.get(sym)
    if (q && q.price > 0) {
      currentPriceK = q.price
      priceDateLabel = q.tradingDate ? `Live ${q.tradingDate}` : 'Live hôm nay'
    } else if (sc?.price && sc.price > 0) {
      currentPriceK = sc.price > 500 ? sc.price / 1000 : sc.price
      priceDateLabel = 'Cập nhật gần nhất'
    }
  }

  if (currentPriceK <= 0) {
    throw new Error(
      `Không tự tra được thị giá hiện tại cho mã ${sym}. Vui lòng truyền rõ tham số currentPriceK (nghìn VNĐ/cp).`
    )
  }

  // 2. Tự động suy ra số CP lưu hành (triệu CP) từ vốn hóa / thị giá nếu AI khách bỏ trống
  let currentSharesMillion =
    rawInput.currentSharesMillion != null &&
    isFinite(rawInput.currentSharesMillion) &&
    rawInput.currentSharesMillion > 0
      ? rawInput.currentSharesMillion
      : 0

  if (currentSharesMillion <= 0 && sc?.marketCap && sc.marketCap > 0) {
    const refPx = sc.price && sc.price > 0 ? (sc.price > 500 ? sc.price / 1000 : sc.price) : currentPriceK
    if (refPx > 0) {
      currentSharesMillion = Math.round((sc.marketCap / refPx) * 100) / 100
    }
  }

  if (currentSharesMillion <= 0) {
    throw new Error(
      `Không tự xác định được số lượng cổ phiếu lưu hành cho ${sym}. Vui lòng truyền tham số currentSharesMillion (triệu cổ phiếu).`
    )
  }

  // 3. Chạy Hộp đen Quy trình cũ (3 Động cơ Lãi kép) trên VPS
  const result = runClassicBlackBoxEngine({
    ...rawInput,
    symbol: sym,
    currentPriceK,
    currentSharesMillion,
    priceDateLabel,
  })

  // 4. Ghi log trên VPS để theo dõi mã khách VIP hay tự chấm nhất
  appendMcpScoringLog({
    email: ctx.email,
    tool: 'tinh_diem_dinh_gia',
    symbol: sym,
    tier: 'tier2-blackbox',
    finalScore: result.level2.score,
    gScore: result.gScore,
    priceK: result.currentPriceK,
  })

  return formatClassicBlackBoxMarkdown(result)
}
