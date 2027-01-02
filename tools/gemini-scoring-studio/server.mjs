#!/usr/bin/env node
/**
 * Gemini Scoring Studio — Local Automation Server (http://localhost:3456)
 *
 * Tăng tốc quy trình chấm điểm cổ phiếu trên Gemini Web (Neon Cao):
 *  - Gom toàn bộ file .md (BCTC Q3/2026, Bán niên 2026, BCTN 2025/2026, AGM 2026) thành 1 file duy nhất
 *  - Tự động lấy thị giá live từ 24hMoney -> tạo sẵn câu lệnh "Hãy chấm điểm {TICKER} giá {PRICE}"
 *  - Quản lý hàng đợi chạy song song nhiều tab Gemini không trùng mã
 *  - Lưu 1-Click từ Chrome Extension hoặc Clipboard: tạo .md + backup .docx vào Google Drive
 *    + cập nhật nghien_cuu_ai_snapshot.json & nghien_cuu_ai_scoring_params.json
 *  - Đẩy lên web 1-Click: sync Cloudflare R2 + git commit & push lên Vercel
 */

import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  parseGeminiReport,
  parseEventUpdateResponse,
  buildLivingDocumentEventHeader,
  diffScoringParams,
  stripScoringParamsBlock,
  computeThreeEngineScore,
  getScoreClassification,
  detectReportPeriod,
  slugifyVietnamese,
} from './scoring_parser.mjs'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..', '..')
const PORT = Number(process.env.STUDIO_PORT || 3456)

const PATHS = {
  studioHtml: path.join(__dirname, 'studio.html'),
  mdToDocxPy: path.join(__dirname, 'md_to_docx.py'),
  bundlesDir: path.join(__dirname, 'bundles'),
  queueState: path.join(__dirname, 'queue_state.json'),
  driveDir: 'E:\\My Drive\\Nghiên cứu chuyên sâu AI',
  mdOutDir: path.join(ROOT_DIR, 'content', 'nghien_cuu_ai'),
  snapshotJson: path.join(ROOT_DIR, 'data', 'nghien_cuu_ai_snapshot.json'),
  livePricesJson: path.join(ROOT_DIR, 'data', 'nghien_cuu_ai_live_prices.json'),
  scoringParamsJson: path.join(ROOT_DIR, 'data', 'nghien_cuu_ai_scoring_params.json'),
  updatesJson: path.join(ROOT_DIR, 'data', 'nghien_cuu_ai_updates.json'),
  q4AlertsJson: path.join(ROOT_DIR, 'data', 'bctc_q4_live_alerts.json'),
  budgetLedgerJson: path.join(ROOT_DIR, 'data', 'gemini_paid_budget_ledger.json'),
  paidPipelinePy: path.join(ROOT_DIR, 'scripts', 'bctc_paid_pipeline.py'),
  diffSheetsDir: path.join(__dirname, 'bundles', 'diff_sheets'),
  syncR2Script: path.join(ROOT_DIR, 'scripts', 'sync-to-r2.mjs'),
  eventsDir: path.join(__dirname, 'bundles', 'events'),
  pdfBaseDir: 'D:\\hoc\\lap trinh\\tai-lieu-BCTC',
  pdfOutputRoot: 'D:\\hoc\\lap trinh\\tai-lieu-BCTC\\ket_qua_trich_xuat',
  pdfDoneDir: 'D:\\hoc\\lap trinh\\tai-lieu-BCTC\\da_hoan_thanh',
  downloadsDir: path.join(os.homedir(), 'Downloads'),
}

const PDF_PROMPT_PRESETS = {
  bctc: [
    'Hãy giúp tôi chuyển đổi đợt Báo cáo tài chính (PDF) tiếp theo sang định dạng Markdown (.md).',
    '- Dùng `read_file` đọc trực tiếp các trang BCTC (Báo cáo tình hình tài chính, Báo cáo KQKD, Báo cáo LCTT, Thuyết minh chi tiết).',
    '- Bảo toàn 100% tính chính xác của các con số, mã số, cột thuyết minh, số cuối kỳ/đầu năm, kỳ này/kỳ trước. Giữ nguyên 100% nội dung các chú thích chân trang, ghi chú đánh dấu sao (*), dấu (**) ..... Định dạng bảng chuẩn.',
    '- Lược bỏ phần chữ lý thuyết về chính sách kế toán áp dụng (Mục "Chuẩn mực và chính sách kế toán áp dụng") để tiết kiệm dung lượng, chỉ giữ lại tiêu đề tóm lược.',
    '- NỐI THÊM PHẦN GIẢI TRÌNH: Nếu mã cổ phiếu có file PDF giải trình kèm theo, dùng `read_file` đọc và nối thêm một mục riêng ở cuối file Markdown nói về lí do thay đổi doanh thu, lợi nhuận.',
  ].join('\n'),
  bctn: [
    'Hãy giúp tôi chuyển đổi 01 Báo cáo thường niên (PDF) tiếp theo sang định dạng Markdown (.md) để làm cơ sở dữ liệu phân tích chuyên sâu cổ phiếu',
    '',
    '1. ĐỌC CUỐN CHIẾU THEO CỤM TRANG: Không đọc toàn bộ file trong 1 lần. Hãy gọi `read_file` theo từng cụm 10–12 trang cho đến hết Mục V (Quản trị công ty).',
    '',
    '2. NGẮT ĐỌC SỚM: BỎ QUA toàn bộ phần *Báo cáo tài chính kiểm toán*. Dừng gọi `read_file` ngay khi chạm đến trang bắt đầu phần Báo cáo tài chính.',
    '',
    '3. XỬ LÝ SONG NGỮ: Nếu báo cáo trình bày song ngữ Việt - Anh, CHỈ trích xuất đầy đủ phần tiếng Việt (chỉ giữ tên tiếng Anh của cổ đông/đối tác nước ngoài và thuật ngữ kỹ thuật đi kèm), bỏ qua đoạn dịch tiếng Anh để tiết kiệm bộ nhớ.',
    '',
    'YÊU CẦU BẢO TOÀN DỮ LIỆU (Bảo toàn 100% dữ liệu chi tiết):',
    '',
    'Chuyển đổi đầy đủ 100% nội dung từ trang đầu đến hết phần Quản trị công ty. Bảo toàn 100% dữ liệu chi tiết, KHÔNG viết lướt các đoạn giải trình và phải trích xuất đầy đủ, trình bày toàn bộ số liệu dạng bảng bằng Markdown Table chuẩn, giữ nguyên đơn vị tính và số lẻ chính xác như bản gốc.',
  ].join('\n'),
  agm: [
    'Hãy giúp tôi chuyển đổi toàn bộ tài liệu / Nghị quyết / Biên bản họp ĐHĐCĐ (PDF) đính kèm sang định dạng Markdown (.md) đầy đủ.',
    '- Giữ nguyên 100% các con số: Kế hoạch doanh thu/LNST, phương án chia cổ tức (tiền mặt & cổ phiếu), kế hoạch phát hành tăng vốn / ESOP / trích quỹ KTPL, danh mục dự án đầu tư, bầu cử HĐQT và phần thảo luận Q&A với cổ đông.',
    '- Định dạng bảng biểu Markdown rõ ràng, chính xác.',
  ].join('\n'),
}

const SOURCE_BUCKETS = [
  { key: 'bctc_2026', label: 'BCTC Kiểm toán 2026', dir: path.join(ROOT_DIR, 'content', 'bctc', 'BCTC_2026'), defaultInclude: true },
  { key: 'q4_2026', label: 'BCTC Quý 4/2026', dir: path.join(ROOT_DIR, 'content', 'bctc', 'Quy_4_2026'), defaultInclude: true },
  { key: 'agm_2027', label: 'Tài liệu ĐHĐCĐ (AGM) 2027', dir: path.join(ROOT_DIR, 'content', 'agm', '2027'), defaultInclude: true },
  { key: 'bctn_2027', label: 'Báo cáo Thường niên 2027', dir: path.join(ROOT_DIR, 'content', 'bctn', '2027'), defaultInclude: true },
  { key: 'q3_2026', label: 'BCTC Quý 3/2026', dir: path.join(ROOT_DIR, 'content', 'bctc', 'Quy_3_2026'), defaultInclude: true },
  { key: 'bn_2026', label: 'BCTC Bán niên 2026', dir: path.join(ROOT_DIR, 'content', 'bctc', 'Ban_Nien_2026'), defaultInclude: true },
  { key: 'bctn_2026', label: 'Báo cáo Thường niên 2026', dir: path.join(ROOT_DIR, 'content', 'bctn', '2026'), defaultInclude: true },
  { key: 'bctn_2025', label: 'Báo cáo Thường niên 2025', dir: path.join(ROOT_DIR, 'content', 'bctn', '2025'), defaultInclude: true },
  { key: 'agm_2026', label: 'Tài liệu ĐHĐCĐ (AGM) 2026', dir: path.join(ROOT_DIR, 'content', 'agm', '2026'), defaultInclude: true },
  { key: 'bctc_2025', label: 'BCTC Kiểm toán 2025', dir: path.join(ROOT_DIR, 'content', 'bctc', 'BCTC_2025'), defaultInclude: false },
]

function buildJsonInstructionSuffix(reportPeriod = 'Q4/2026') {
  return `\n\n(Lưu ý định dạng: Cuối báo cáo hãy thêm 1 khối code \`\`\`scoring-params chứa 1 dòng JSON gồm đúng các trường: {"modelVersion":"v1","ticker":"...","basePrice":...,"dividendPerShare":...,"ownerEps":...,"kRoic":...,"sotpPerShare":...,"sotpWeight":0.15,"gScore":...,"baseScore":...,"defensiveBaseScore":...,"reportPeriod":"${reportPeriod}"} — tất cả giá/cổ tức/EPS/SOTP quy đổi sang nghìn đồng/cp, ví dụ 13.100đ ghi 13.1).`
}

const JSON_INSTRUCTION_SUFFIX = buildJsonInstructionSuffix('Q4/2026')

fs.mkdirSync(PATHS.bundlesDir, { recursive: true })
fs.mkdirSync(PATHS.diffSheetsDir, { recursive: true })
fs.mkdirSync(PATHS.eventsDir, { recursive: true })
fs.mkdirSync(PATHS.mdOutDir, { recursive: true })
fs.mkdirSync(path.join(ROOT_DIR, 'content', 'bctc', 'Quy_4_2026'), { recursive: true })

// Active Event Update Job (dùng để Chrome Extension nạp trực tiếp vào Gemini kèm Ảnh/PDF gốc!)
let activeEventJob = null

// ============================================================================
// State & Helpers
// ============================================================================

function loadJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

function saveJsonAtomic(filePath, data) {
  const tmp = `${filePath}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, filePath)
}

function loadQueueState() {
  const def = {
    customQueue: [],
    inProgress: {}, // { TICKER: isoTimestamp }
    savedHistory: [], // [{ ticker, slug, score, price, verified, savedAt, docxPath }]
    pendingDeploy: [], // [TICKER, ...]
    appendJsonInstruction: false,
    pdfConfig: {
      sourceSubdir: '', // '' = gốc D:\hoc\lap trinh\tai-lieu-BCTC, hoặc 'sau', 'sau 2'...
      targetSubdir: 'AUTO', // 'AUTO' = tự nhận diện thư mục đích (Quy_3_2026 / BCTC_2025 / BCTN_2025 / Ban_Nien_2026...)
      promptPreset: 'bctc',
      customPrompt: '',
      moveToDone: true,
      autoWatchDownloads: true,
    },
    pdfInProgress: {}, // { jobId: isoTimestamp }
    pdfSavedHistory: [], // [{ ticker, fileName, targetSubdir, movedCount, sizeKB, savedAt }]
  }
  const st = loadJsonSafe(PATHS.queueState, def)
  return {
    ...def,
    ...st,
    pdfConfig: { ...def.pdfConfig, ...(st.pdfConfig || {}) },
    pdfInProgress: st.pdfInProgress || {},
    pdfSavedHistory: st.pdfSavedHistory || [],
  }
}

function saveQueueState(st) {
  saveJsonAtomic(PATHS.queueState, st)
}

function formatTodayVn() {
  const now = new Date()
  const vn = new Date(now.getTime() + 7 * 3600 * 1000)
  const d = String(vn.getUTCDate()).padStart(2, '0')
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0')
  const y = vn.getUTCFullYear()
  return { ddmmyyyy: `${d}/${m}/${y}`, dotDate: `${d}.${m}.${y}`, dashDate: `${d}-${m}-${y}`, iso: `${y}-${m}-${d}` }
}

function normalizePriceK(raw) {
  const n = Number(raw)
  if (!n || isNaN(n) || n <= 0) return null
  const val = n > 500 ? n / 1000 : n
  return Math.round(val * 100) / 100
}

/**
 * Quét toàn bộ thư mục dữ liệu .md để xây dựng danh mục mã cổ phiếu khả dụng
 */
function scanAvailableTickers() {
  const snapshot = loadJsonSafe(PATHS.snapshotJson, [])
  const scoringParams = loadJsonSafe(PATHS.scoringParamsJson, {})

  const scoredMap = new Map()
  const hasV25Set = new Set()
  for (const r of Array.isArray(snapshot) ? snapshot : []) {
    const t = String(r.ticker || '').toUpperCase().trim()
    if (!t || t === 'MACRO') continue
    const p = scoringParams[r.slug]
    if (p?.modelVersion === 'v3' || p?.modelVersion === 'v2.5' || /\bv(2\.5|3(\.0)?)\b/i.test(r.title || r.filename || '')) {
      hasV25Set.add(t)
    }
    const prev = scoredMap.get(t)
    const isPrimary = p ? p.isPrimaryForTicker !== false : true
    if (!prev || isPrimary) {
      scoredMap.set(t, {
        slug: r.slug,
        score: p?.baseScore ?? r.score ?? null,
        date: r.date || '',
        hasParams: Boolean(p),
        reportPeriod: p?.reportPeriod || null,
        modelVersion:
          p?.modelVersion ||
          (/\bv3(\.0)?\b/i.test(r.title || '')
            ? 'v3'
            : /\bv2\.5\b/i.test(r.title || '')
              ? 'v2.5'
              : /\bv2\b/i.test(r.title || '')
                ? 'v2'
                : 'v1'),
        qgGrade: p?.qgGrade || null,
      })
    }
  }

  // Đọc cảnh báo BCTC Q4/2026 mới phát hiện (nếu có) để hiển thị nhận diện sớm
  const q4AlertSet = new Set()
  const rawQ4Alerts = loadJsonSafe(PATHS.q4AlertsJson, [])
  if (Array.isArray(rawQ4Alerts)) {
    for (const al of rawQ4Alerts) {
      const sym = String(al?.ticker || '').toUpperCase().trim()
      const title = String(al?.title || '').toLowerCase()
      if (!sym) continue
      // Lọc sơ các bản giữa niên độ/bán niên cũ bị lọt vào file alerts
      if (/giữa niên độ|bán niên|6 tháng|quý 3|q3\/2026/.test(title) && !/quý 4|q4|cả năm 2026|năm 2026/.test(title)) {
        continue
      }
      q4AlertSet.add(sym)
    }
  }

  const byTicker = new Map()
  for (const bucket of SOURCE_BUCKETS) {
    if (!fs.existsSync(bucket.dir)) continue
    let files = []
    try {
      files = fs.readdirSync(bucket.dir)
    } catch {
      continue
    }
    for (const fname of files) {
      if (!fname.toLowerCase().endsWith('.md')) continue
      const m = fname.match(/^([A-Z0-9]{3})_/i)
      if (!m) continue
      const ticker = m[1].toUpperCase()
      const fullPath = path.join(bucket.dir, fname)
      let sizeBytes = 0
      try {
        sizeBytes = fs.statSync(fullPath).size
      } catch {
        continue
      }
      if (sizeBytes < 80) continue
      if (!byTicker.has(ticker)) {
        byTicker.set(ticker, {
          ticker,
          files: [],
          hasBctc2026: false,
          hasQ4: false,
          hasQ3: false,
          hasBN: false,
          hasBCTN: false,
          hasAGM: false,
          hasAGM2027: false,
          totalBytes: 0,
        })
      }
      const entry = byTicker.get(ticker)
      entry.files.push({
        bucket: bucket.key,
        label: bucket.label,
        name: fname,
        fullPath,
        sizeKB: Math.round((sizeBytes / 1024) * 10) / 10,
        sizeBytes,
        defaultInclude: bucket.defaultInclude,
      })
      if (bucket.key === 'bctc_2026') entry.hasBctc2026 = true
      if (bucket.key === 'q4_2026') entry.hasQ4 = true
      if (bucket.key === 'q3_2026') entry.hasQ3 = true
      if (bucket.key === 'bn_2026') entry.hasBN = true
      if (bucket.key === 'bctn_2025' || bucket.key === 'bctn_2026' || bucket.key === 'bctn_2027') entry.hasBCTN = true
      if (bucket.key === 'agm_2026' || bucket.key === 'agm_2027') entry.hasAGM = true
      if (bucket.key === 'agm_2027') entry.hasAGM2027 = true
      if (bucket.defaultInclude) entry.totalBytes += sizeBytes
    }
  }

  const queueState = loadQueueState()
  const nowMs = Date.now()
  const list = []

  for (const [ticker, info] of byTicker.entries()) {
    const scored = scoredMap.get(ticker)
    const claimedIso = queueState.inProgress?.[ticker]
    const isClaimed = claimedIso ? nowMs - Date.parse(claimedIso) < 30 * 60 * 1000 : false
    const defaultFiles = info.files.filter((f) => f.defaultInclude)
    const scoredPeriod = scored?.reportPeriod || null
    const isScoredForQ4 = Boolean(
      scored &&
        /(?:q4|quý\s*4|bctc\s*2026|fy\s*2026|kiểm\s*toán\s*2026|q1\/2027)/i.test(String(scoredPeriod || ''))
    )
    const isScoredForBctc2026 = Boolean(
      scored && /(?:bctc\s*2026|fy\s*2026|kiểm\s*toán\s*2026|q1\/2027)/i.test(String(scoredPeriod || ''))
    )
    const needsQ4Rescore =
      (info.hasBctc2026 && !isScoredForBctc2026) || (info.hasQ4 && !isScoredForQ4)
    const latestDataPeriod = info.hasBctc2026
      ? 'BCTC 2026'
      : info.hasQ4
        ? 'Q4/2026'
        : info.hasQ3
          ? 'Q3/2026'
          : info.hasBN
            ? 'BN/2026'
            : null

    list.push({
      ticker,
      fileCount: defaultFiles.length || info.files.length,
      allFileCount: info.files.length,
      totalKB: Math.round((info.totalBytes / 1024) * 10) / 10,
      hasBctc2026: info.hasBctc2026,
      hasQ4: info.hasQ4,
      hasQ3: info.hasQ3,
      hasBN: info.hasBN,
      hasBCTN: info.hasBCTN,
      hasAGM: info.hasAGM,
      hasAGM2027: info.hasAGM2027,
      hasQ4Alert: q4AlertSet.has(ticker),
      latestDataPeriod,
      needsQ4Rescore,
      files: info.files.map(({ bucket, label, name, sizeKB, defaultInclude }) => ({
        bucket,
        label,
        name,
        sizeKB,
        defaultInclude,
      })),
      alreadyScored: Boolean(scored),
      scoredReportPeriod: scoredPeriod,
      hasV2: hasV25Set.has(ticker),
      hasV25: hasV25Set.has(ticker),
      modelVersion: scored?.modelVersion ?? null,
      qgGrade: scored?.qgGrade ?? null,
      existingScore: scored?.score ?? null,
      existingDate: scored?.date ?? null,
      existingSlug: scored?.slug ?? null,
      inProgress: isClaimed,
      inCustomQueue: queueState.customQueue.includes(ticker),
    })
  }

  list.sort((a, b) => a.ticker.localeCompare(b.ticker))
  return { list, byTicker }
}

/**
 * Lấy giá thị trường live từ 24hMoney (fallback Entrade 1D -> snapshot local)
 */
async function fetchLivePrice(ticker) {
  const sym = ticker.toUpperCase().trim()
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  }

  // 1. 24hMoney
  try {
    const url = `https://api-finance-t19.24hmoney.vn/v2/ios/stock/detail-even-deactivate?symbol=${encodeURIComponent(sym.toLowerCase())}`
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(3000) })
    if (res.ok) {
      const json = await res.json()
      const d = json?.data
      const px = normalizePriceK(d?.match_price ?? d?.close_price ?? d?.price)
      if (px) {
        const tsMs = Number(d?.trading_date) || (d?.updated_at ? Number(d.updated_at) * 1000 : Date.now())
        const vn = new Date(tsMs + 7 * 3600 * 1000)
        const dStr = `${String(vn.getUTCDate()).padStart(2, '0')}/${String(vn.getUTCMonth() + 1).padStart(2, '0')}/${vn.getUTCFullYear()}`
        return {
          price: px,
          change: Number(d?.change || 0),
          changePercent: Number(d?.change_percent || 0),
          tradingDate: dStr,
          rawTradingDate: tsMs,
          source: '24hmoney',
        }
      }
    }
  } catch {}

  // 2. Entrade 1D
  try {
    const toSec = Math.floor(Date.now() / 1000)
    const fromSec = toSec - 14 * 86400
    const url = `https://services.entrade.com.vn/chart-api/v2/ohlcs/stock?from=${fromSec}&to=${toSec}&symbol=${encodeURIComponent(sym)}&resolution=1D`
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(3000) })
    if (res.ok) {
      const d = await res.json()
      if (Array.isArray(d?.c) && d.c.length > 0) {
        const px = normalizePriceK(d.c[d.c.length - 1])
        if (px) {
          return {
            price: px,
            change: 0,
            changePercent: 0,
            tradingDate: formatTodayVn().ddmmyyyy,
            rawTradingDate: Date.now(),
            source: 'entrade',
          }
        }
      }
    }
  } catch {}

  // 3. Fallback local live prices
  const lp = loadJsonSafe(PATHS.livePricesJson, {})
  if (lp[sym]?.price) {
    return {
      price: normalizePriceK(lp[sym].price),
      change: Number(lp[sym].change || 0),
      changePercent: Number(lp[sym].changePercent || 0),
      tradingDate: formatTodayVn().ddmmyyyy,
      rawTradingDate: lp[sym].tradingDate || Date.now(),
      source: 'snapshot',
    }
  }

  return { price: null, change: 0, changePercent: 0, tradingDate: formatTodayVn().ddmmyyyy, rawTradingDate: Date.now(), source: 'none' }
}

/**
 * Gộp toàn bộ tài liệu .md của 1 mã cổ phiếu thành 1 file duy nhất {TICKER}_DATA_ALL.md
 */
async function buildTickerBundle(ticker, options = {}) {
  const sym = ticker.toUpperCase().trim()
  const { includeBctc2025 = false, appendJsonInstruction = false } = options
  const { byTicker } = scanAvailableTickers()
  const info = byTicker.get(sym)

  if (!info || info.files.length === 0) {
    throw new Error(`Không tìm thấy file .md dữ liệu cho mã ${sym} trong thư mục content/.`)
  }

  // Chọn file theo mức ưu tiên, tránh gộp trùng file giống hệt nội dung
  let selected = info.files.filter((f) => f.defaultInclude || includeBctc2025)
  if (selected.length === 0) selected = info.files

  // Nếu có cả BCTN 2026 và BCTN 2025, ưu tiên 2026 (hoặc giữ cả nếu nhỏ)
  const seenSizes = new Set()
  const dedupFiles = []
  for (const f of selected) {
    // Khử trùng lặp trường hợp có cả POW_Q3_2026.md và POW_Q3_2026_HN.md y hệt nhau về kích thước
    const sig = `${f.bucket}:${f.sizeBytes}`
    if (seenSizes.has(sig)) continue
    seenSizes.add(sig)
    dedupFiles.push(f)
  }

  const live = await fetchLivePrice(sym)
  const today = formatTodayVn()
  const latestPeriod = info.hasBctc2026 ? 'BCTC 2026' : info.hasQ4 ? 'Q4/2026' : 'Q3/2026'
  const jsonSuffix = buildJsonInstructionSuffix(latestPeriod)

  // Nếu có Phiếu Tóm Tắt Biến Động (Diff Sheet) tạo từ Paid API -> kẹp ngay đầu hồ sơ cho Gemini Chat!
  const diffSheetPath = path.join(PATHS.diffSheetsDir, `${sym}_DIFF.md`)
  let diffSheetContent = ''
  let diffSheetKB = 0
  if (fs.existsSync(diffSheetPath)) {
    try {
      diffSheetContent = fs.readFileSync(diffSheetPath, 'utf8').trim()
      diffSheetKB = Math.round((Buffer.byteLength(diffSheetContent, 'utf8') / 1024) * 10) / 10
    } catch {}
  }

  const headerLines = [
    `# HỒ SƠ DỮ LIỆU TỔNG HỢP CỔ PHIẾU: ${sym}`,
    `- Ngày xuất gói dữ liệu: ${today.ddmmyyyy}`,
    `- Kỳ BCTC mới nhất trong gói: ${latestPeriod}`,
    `- Thị giá tham chiếu mới nhất: ${live.price != null ? `${live.price} nghìn đồng/cp (${Math.round(live.price * 1000).toLocaleString('vi-VN')} VNĐ/cp, nguồn ${live.source} ngày ${live.tradingDate})` : 'Chưa lấy được giá live'}`,
    `- Tổng số tài liệu đính kèm trong file này: ${dedupFiles.length + (diffSheetContent ? 1 : 0)}`,
    ...(diffSheetContent ? [`  0. [⚡ Phiếu Tóm Tắt Biến Động Trọng Yếu] ${sym}_DIFF.md (${diffSheetKB} KB)`] : []),
    ...dedupFiles.map((f, idx) => `  ${idx + 1}. [${f.label}] ${f.name} (${f.sizeKB} KB)`),
    '',
    '---',
    '',
  ]

  const sections = [headerLines.join('\n')]
  if (diffSheetContent) {
    sections.push(
      `\n================================================================================\n` +
        `⚡ PHIẾU TÓM TẮT BIẾN ĐỘNG TRỌNG YẾU (KẸP ĐẦU HỒ SƠ CHO GEMINI CHAT): ${sym}\n` +
        `================================================================================\n\n` +
        diffSheetContent +
        `\n`
    )
  }
  for (const f of dedupFiles) {
    try {
      const content = fs.readFileSync(f.fullPath, 'utf8').trim()
      sections.push(
        `\n================================================================================\n` +
          `TÀI LIỆU: ${f.name} (${f.label})\n` +
          `================================================================================\n\n` +
          content +
          `\n`
      )
    } catch {}
  }

  const bundleContent = sections.join('\n')
  const fileName = `${sym}_DATA_ALL.md`
  const filePath = path.join(PATHS.bundlesDir, fileName)
  fs.writeFileSync(filePath, bundleContent, 'utf8')

  const priceStr = live.price != null ? String(live.price) : '___'
  const basePrompt = `Hãy chấm điểm ${sym} giá ${priceStr}`
  const prompt = appendJsonInstruction ? basePrompt + jsonSuffix : basePrompt

  return {
    ticker: sym,
    latestPeriod,
    price: live.price,
    priceDate: live.tradingDate,
    priceSource: live.source,
    prompt,
    basePrompt,
    promptWithJson: basePrompt + jsonSuffix,
    fileName,
    filePath,
    fileSizeKB: Math.round((Buffer.byteLength(bundleContent, 'utf8') / 1024) * 10) / 10,
    hasDiffSheet: Boolean(diffSheetContent),
    includedFiles: [
      ...(diffSheetContent ? [{ name: `${sym}_DIFF.md`, label: '⚡ Phiếu Tóm Tắt Biến Động', sizeKB: diffSheetKB }] : []),
      ...dedupFiles.map((f) => ({ name: f.name, label: f.label, sizeKB: f.sizeKB })),
    ],
    bundleContent,
  }
}

/**
 * Lưu 1-Click báo cáo từ Gemini:
 * 1. Tạo file .docx backup vào E:\My Drive\Nghiên cứu chuyên sâu AI
 * 2. Lưu file .md chuẩn vào content/nghien_cuu_ai/{slug}.md
 * 3. Cập nhật data/nghien_cuu_ai_snapshot.json & data/nghien_cuu_ai_live_prices.json
 * 4. Cập nhật data/nghien_cuu_ai_scoring_params.json (tự hạ isPrimaryForTicker bản cũ)
 */
async function saveReportPipeline(payload) {
  const { markdown, tickerHint = '', priceHint = null, overrideParams = null, saveDocx = true } = payload
  if (!markdown || String(markdown).trim().length < 200) {
    throw new Error('Nội dung báo cáo quá ngắn (< 200 ký tự). Hãy chắc chắn Gemini đã viết xong toàn bộ báo cáo.')
  }

  const parsed = parseGeminiReport(markdown, { tickerHint, priceHint })
  const ticker = (tickerHint || parsed.ticker || '').toUpperCase().trim()
  if (!ticker || !/^[A-Z0-9]{3}$/.test(ticker)) {
    throw new Error('Không nhận diện được mã cổ phiếu 3 ký tự. Hãy nhập mã cổ phiếu rồi thử lưu lại.')
  }

  const today = formatTodayVn()
  const detectedPeriodFromMd = detectReportPeriod(markdown, '')
  const fallbackTickerPeriod = (() => {
    try {
      const { byTicker } = scanAvailableTickers()
      const info = byTicker.get(ticker)
      if (info?.hasBctc2026) return 'BCTC 2026'
      if (info?.hasQ4) return 'Q4/2026'
      if (info?.hasQ3) return 'Q3/2026'
    } catch {}
    return 'Q4/2026'
  })()
  const resolvedDefaultPeriod = detectedPeriodFromMd || fallbackTickerPeriod
  const finalParams = overrideParams
    ? {
        basePrice: Number(overrideParams.basePrice),
        dividendPerShare: Number(overrideParams.dividendPerShare || 0),
        ownerEps: Number(overrideParams.ownerEps),
        kRoic: Number(overrideParams.kRoic),
        sotpPerShare: Number(overrideParams.sotpPerShare),
        sotpWeight: Number(overrideParams.sotpWeight ?? 0.15),
        gScore: Number(overrideParams.gScore),
        baseScore: Number(overrideParams.baseScore),
        defensiveBaseScore: Number(overrideParams.defensiveBaseScore),
        reportPeriod: String(overrideParams.reportPeriod || resolvedDefaultPeriod),
      }
    : parsed.params

  const calc = finalParams?.basePrice > 0 ? computeThreeEngineScore(finalParams, finalParams.basePrice) : null
  // Mặc định chuẩn Quy trình cũ (V1 — 3 Động cơ Lãi kép), vẫn hỗ trợ đọc/lưu nếu người dùng dán bài V2.5/V3
  const detectedModelVer = finalParams?.modelVersion || parsed.modelVersion || 'v1'
  const isV3 = detectedModelVer === 'v3'
  const isV2 = detectedModelVer === 'v2.5' || detectedModelVer === 'v2'
  const isExitValueModel = isV3 || isV2
  const verTag = isV3 ? 'v3' : isV2 ? 'v2.5' : 'v1'
  const finalScore = finalParams?.baseScore || calc?.score || null
  const finalPrice = finalParams?.basePrice || normalizePriceK(priceHint) || null
  const finalSotp = isExitValueModel
    ? (finalParams?.fv5PerShare || finalParams?.sotpPerShare || null)
    : (finalParams?.sotpPerShare || null)
  const upside =
    finalSotp && finalPrice && finalPrice > 0
      ? Math.round(((finalSotp - finalPrice) / finalPrice) * 1000) / 10
      : null
  const classification = isV3
    ? Number(finalParams?.gScore ?? 1.0) <= 0
      ? 'Loại (G = 0)'
      : getScoreClassification(finalScore)
    : isV2 && finalParams?.qgGrade === 'F'
      ? 'Loại (Hạng F)'
      : getScoreClassification(finalScore)

  // Xác định slug & tên file chuẩn: V1 -> "{TICKER} điểm.docx", V2.5 -> "{TICKER} V2.docx", V3 -> "{TICKER} V3.docx"
  const snapshot = loadJsonSafe(PATHS.snapshotJson, [])
  const scoringParams = loadJsonSafe(PATHS.scoringParamsJson, {})

  const verSuffix = isV3 ? 'v3' : isV2 ? 'v2' : 'diem'
  const verLabelTitle = isV3 ? 'V3' : isV2 ? 'V2' : 'điểm'
  const defaultSlug = `${ticker.toLowerCase()}-${ticker.toLowerCase()}-${verSuffix}`
  const existingDefault = snapshot.find((r) => r.slug === defaultSlug)

  let slug = defaultSlug
  let baseTitle = `${ticker} ${verLabelTitle}`
  if (existingDefault && existingDefault.date && existingDefault.date !== today.ddmmyyyy) {
    // Đã có bản ngày cũ -> thêm ngày để giữ lịch sử
    slug = `${defaultSlug}-${today.dashDate}`
    baseTitle = `${ticker} ${verLabelTitle} ${today.dotDate}`
  }

  const docxFilename = `${baseTitle}.docx`
  const displayTitle = `[${ticker}] ${baseTitle}`
  const mdOutPath = path.join(PATHS.mdOutDir, `${slug}.md`)
  const docxOutPath = path.join(PATHS.driveDir, docxFilename)

  // 1. Lưu file Markdown có YAML frontmatter
  const frontmatter = [
    '---',
    `title: "${displayTitle}"`,
    `ticker: "${ticker}"`,
    `date: "${today.ddmmyyyy}"`,
    `score: ${finalScore != null ? finalScore : 'null'}`,
    `classification: "${classification}"`,
    `price: ${finalPrice != null ? finalPrice : 'null'}`,
    `targetPrice: ${finalSotp != null ? finalSotp : 'null'}`,
    `upside: ${upside != null ? upside : 'null'}`,
    `filename: "${docxFilename}"`,
    '---',
    '',
    '',
  ].join('\n')

  fs.writeFileSync(mdOutPath, frontmatter + parsed.cleanMarkdown + '\n', 'utf8')

  // 2. Tạo file .docx backup vào Google Drive (nếu thư mục tồn tại)
  let docxStatus = 'skipped'
  let docxError = null
  if (saveDocx) {
    if (fs.existsSync(PATHS.driveDir)) {
      try {
        await execFileAsync('python', [PATHS.mdToDocxPy, mdOutPath, docxOutPath], { timeout: 25000 })
        docxStatus = 'saved'
      } catch (err) {
        docxStatus = 'error'
        docxError = err?.stderr || err?.message || String(err)
      }
    } else {
      docxStatus = 'drive-not-found'
    }
  }

  // 3. Cập nhật data/nghien_cuu_ai_snapshot.json
  const snapRecord = {
    slug,
    ticker,
    title: baseTitle,
    displayTitle,
    date: today.ddmmyyyy,
    score: finalScore,
    classification,
    price: finalPrice,
    targetPrice: finalSotp,
    upside,
    summary: parsed.summary,
    filename: docxFilename,
    charCount: parsed.cleanMarkdown.length,
    tableCount: parsed.tableCount,
    updatedAt: new Date().toISOString(),
  }

  const nextSnap = snapshot.filter((r) => r.slug !== slug)
  nextSnap.push(snapRecord)
  nextSnap.sort((a, b) => (b.score || 0) - (a.score || 0))
  saveJsonAtomic(PATHS.snapshotJson, nextSnap)

  // 4. Cập nhật data/nghien_cuu_ai_live_prices.json
  const live = await fetchLivePrice(ticker)
  if (live.price || finalPrice) {
    const lp = loadJsonSafe(PATHS.livePricesJson, {})
    lp[ticker] = {
      price: live.price ?? finalPrice,
      change: live.change || 0,
      changePercent: live.changePercent || 0,
      tradingDate: live.rawTradingDate || Date.now(),
      updatedAt: new Date().toISOString(),
    }
    saveJsonAtomic(PATHS.livePricesJson, lp)
  }

  // 5. Cập nhật data/nghien_cuu_ai_scoring_params.json (hỗ trợ V3.0, V2.5/V2 và V1)
  let paramsSaved = false
  const paramsValid = isExitValueModel
    ? Boolean(
        finalParams &&
          finalParams.basePrice > 0 &&
          (finalParams.fv5PerShare > 0 || finalParams.qgGrade === 'F' || (isV3 && Number(finalParams.gScore) === 0))
      )
    : Boolean(
        finalParams &&
          finalParams.basePrice > 0 &&
          finalParams.ownerEps > 0 &&
          finalParams.sotpPerShare > 0 &&
          finalParams.gScore > 0
      )

  if (paramsValid) {
    // Hạ các bản cũ cùng mã cổ phiếu xuống isPrimaryForTicker: false
    for (const [existingSlug, existingObj] of Object.entries(scoringParams)) {
      if (existingSlug === slug) continue
      const snapMatch = nextSnap.find((r) => r.slug === existingSlug)
      const existingTicker = (snapMatch?.ticker || existingSlug.split('-')[0] || '').toUpperCase()
      if (existingTicker === ticker && existingObj && existingObj.isPrimaryForTicker !== false) {
        existingObj.isPrimaryForTicker = false
      }
    }

    scoringParams[slug] = {
      modelVersion: verTag,
      basePrice: Number(finalParams.basePrice),
      dividendPerShare: Number(finalParams.dividendPerShare || 0),
      ownerEps: Number(finalParams.ownerEps || 0),
      kRoic: Number(finalParams.kRoic || 1.0),
      sotpPerShare: Number(isExitValueModel ? finalParams.fv5PerShare || finalParams.sotpPerShare || 0 : finalParams.sotpPerShare),
      sotpWeight: Number(finalParams.sotpWeight ?? 0.15),
      gScore: finalParams.gScore != null ? Number(finalParams.gScore) : isV3 ? 0.85 : 1.0,
      ...(isExitValueModel
        ? {
            fv5PerShare: Number(finalParams.fv5PerShare || 0),
            defensiveFv5PerShare: Number(finalParams.defensiveFv5PerShare || 0),
            ...(finalParams.bearFloorPrice ? { bearFloorPrice: Number(finalParams.bearFloorPrice) } : {}),
            ...(isV3 && finalParams.rawBaseScore != null ? { rawBaseScore: Number(finalParams.rawBaseScore) } : {}),
            ...(!isV3 && finalParams.qgGrade ? { qgGrade: String(finalParams.qgGrade).toUpperCase() } : {}),
            ...(!isV3 && finalParams.qgScore != null ? { qgScore: Number(finalParams.qgScore) } : {}),
          }
        : {}),
      baseScore: Number(finalScore ?? calc?.score ?? 0),
      defensiveBaseScore: Number(finalParams.defensiveBaseScore || calc?.defensiveScore || 0),
      reportPeriod: String(finalParams.reportPeriod || resolvedDefaultPeriod),
      note: isV3
        ? `Chuẩn V3.0 — 5-Year Exit Value + G-Score (${today.ddmmyyyy})`
        : isExitValueModel
          ? `Chuẩn V2.5 — 5-Year Exit Value (${today.ddmmyyyy})`
          : `Cập nhật BCTC ${String(finalParams.reportPeriod || resolvedDefaultPeriod)} (${today.ddmmyyyy})`,
      isPrimaryForTicker: true,
    }
    saveJsonAtomic(PATHS.scoringParamsJson, scoringParams)
    paramsSaved = true
  }

  // 6. Cập nhật queue state
  const qState = loadQueueState()
  delete qState.inProgress[ticker]
  qState.customQueue = qState.customQueue.filter((t) => t !== ticker)
  if (!qState.pendingDeploy.includes(ticker)) {
    qState.pendingDeploy.push(ticker)
  }
  qState.savedHistory.unshift({
    ticker,
    slug,
    score: finalScore,
    price: finalPrice,
    paramsSaved,
    verified: Boolean(paramsValid && calc && Math.abs((finalScore || 0) - calc.score) <= 0.6),
    paramSource: overrideParams ? 'manual-edit' : parsed.paramSource,
    docxStatus,
    savedAt: new Date().toISOString(),
  })
  qState.savedHistory = qState.savedHistory.slice(0, 100)
  saveQueueState(qState)

  return {
    ok: true,
    ticker,
    slug,
    score: finalScore,
    calcScore: calc?.score ?? null,
    price: finalPrice,
    classification,
    mdOutPath,
    docxOutPath: docxStatus === 'saved' ? docxOutPath : null,
    docxStatus,
    docxError,
    paramsSaved,
    paramSource: overrideParams ? 'manual-edit' : parsed.paramSource,
    verified: Boolean(paramsValid && calc && Math.abs((finalScore || 0) - calc.score) <= 0.6),
    pendingDeployCount: qState.pendingDeploy.length,
  }
}

/**
 * Đẩy toàn bộ báo cáo mới lên Cloudflare R2 & Git Push -> Vercel auto-deploy
 */
async function publishToWeb() {
  const logs = []
  const qState = loadQueueState()
  const count = qState.pendingDeploy.length
  const tickersList = qState.pendingDeploy.slice(0, 12).join(', ')

  // 1. Sync Markdown lên Cloudflare R2
  logs.push('▶ Bước 1/3: Đồng bộ Markdown lên Cloudflare R2...')
  const r2Res = await execFileAsync('node', [PATHS.syncR2Script], { cwd: ROOT_DIR, timeout: 120000 })
  logs.push((r2Res.stdout || '').trim())

  // 2. Git stage CHỈ các file liên quan nghien-cuu-ai
  logs.push('▶ Bước 2/3: Đóng gói Git commit (chỉ file Nghiên cứu AI)...')
  const filesToStage = [
    'content/nghien_cuu_ai/',
    'data/nghien_cuu_ai_snapshot.json',
    'data/nghien_cuu_ai_live_prices.json',
    'data/nghien_cuu_ai_scoring_params.json',
    'data/nghien_cuu_ai_updates.json',
    'data/r2_content_manifest.json',
    'data/reports-snapshot.json',
  ].filter((rel) => fs.existsSync(path.join(ROOT_DIR, rel)))

  await execFileAsync('git', ['add', ...filesToStage], { cwd: ROOT_DIR, timeout: 30000 })

  const diffCheck = await execFileAsync('git', ['diff', '--cached', '--stat'], { cwd: ROOT_DIR, timeout: 15000 })
  if (!diffCheck.stdout.trim()) {
    logs.push('ℹ️ Không có thay đổi Git mới để commit (R2 đã được đồng bộ).')
    qState.pendingDeploy = []
    saveQueueState(qState)
    return { ok: true, committed: false, logs: logs.join('\n') }
  }

  const today = formatTodayVn()
  const msg =
    count > 0
      ? `feat(nghien-cuu-ai): cap nhat ${count} bao cao cham diem (${tickersList}${count > 12 ? '...' : ''}) - ${today.ddmmyyyy}`
      : `feat(nghien-cuu-ai): dong bo bao cao cham diem AI - ${today.ddmmyyyy}`

  const commitRes = await execFileAsync('git', ['commit', '-m', msg], { cwd: ROOT_DIR, timeout: 30000 })
  logs.push((commitRes.stdout || '').trim())

  // 3. Git push lên Vercel
  logs.push('▶ Bước 3/3: Đẩy code lên GitHub (Vercel tự động deploy)...')
  const pushRes = await execFileAsync('git', ['push'], { cwd: ROOT_DIR, timeout: 60000 })
  logs.push(((pushRes.stdout || '') + '\n' + (pushRes.stderr || '')).trim())

  qState.pendingDeploy = []
  saveQueueState(qState)
  logs.push('✅ HOÀN TẤT! Web dulieudautu.com/nghien-cuu-ai sẽ tự động cập nhật sau 1-2 phút.')

  return { ok: true, committed: true, commitMessage: msg, logs: logs.join('\n') }
}

/**
 * Lấy danh sách toàn bộ mã đã chấm điểm (mỗi mã 1 bản chính mới nhất) kèm tham số sống & lịch sử cập nhật
 */
function listScoredPrimaryReports() {
  const snapshot = loadJsonSafe(PATHS.snapshotJson, [])
  const scoringParams = loadJsonSafe(PATHS.scoringParamsJson, {})
  const updates = loadJsonSafe(PATHS.updatesJson, {})
  const livePrices = loadJsonSafe(PATHS.livePricesJson, {})

  const items = []
  for (const r of Array.isArray(snapshot) ? snapshot : []) {
    const p = scoringParams[r.slug]
    if (!p || p.isPrimaryForTicker === false) continue
    const ticker = String(r.ticker || '').toUpperCase().trim()
    if (!ticker || ticker === 'MACRO') continue
    const upd = updates[r.slug]
    const livePx = normalizePriceK(livePrices[ticker]?.price) ?? p.basePrice
    const liveCalc = computeThreeEngineScore(p, livePx)
    items.push({
      slug: r.slug,
      ticker,
      title: r.displayTitle || r.title,
      date: r.date,
      filename: r.filename,
      params: p,
      livePrice: livePx,
      liveScore: liveCalc?.score ?? p.baseScore,
      updateCount: upd?.events?.length || 0,
      latestUpdate: upd?.events?.length ? upd.events[upd.events.length - 1] : null,
      updateHistory: upd || null,
    })
  }
  items.sort((a, b) => a.ticker.localeCompare(b.ticker))
  return items
}

/**
 * Thử tải nội dung bài báo từ URL (trả về text sạch; nếu trang chặn bot/Facebook thì trả về null để Gemini tự đọc link)
 */
async function tryFetchArticleText(urlStr) {
  if (!urlStr || !/^https?:\/\//i.test(urlStr.trim())) return null
  try {
    const res = await fetch(urlStr.trim(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return null
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('text') && !ct.includes('html') && !ct.includes('json')) return null
    const html = await res.text()
    const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    const pageTitle = titleM ? titleM[1].replace(/\s+/g, ' ').trim() : ''
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, '\n')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n{3,}/g, '\n\n')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 25)
      .join('\n')
      .slice(0, 12000)

    if (text.length < 180) return null
    return { pageTitle, text }
  } catch {
    return null
  }
}

/**
 * Chuẩn bị gói cập nhật sự kiện (Anchor & Adjust) để nạp lên Gemini Neon Cao kèm Ảnh chụp / PDF gốc
 */
async function prepareEventUpdateJob(payload) {
  const {
    slug: slugInput = '',
    ticker: tickerInput = '',
    eventType = 'KQKD tháng',
    title = '',
    dateIso = '',
    sourceUrl = '',
    noteText = '',
    attachments = [],
  } = payload

  const scoredList = listScoredPrimaryReports()
  const target =
    scoredList.find((x) => slugInput && x.slug === slugInput) ||
    scoredList.find((x) => tickerInput && x.ticker === tickerInput.toUpperCase().trim())

  if (!target) {
    throw new Error('Không tìm thấy mã cổ phiếu đã chấm điểm để cập nhật!')
  }

  const mdPath = path.join(PATHS.mdOutDir, `${target.slug}.md`)
  const existingMd = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, 'utf8') : ''
  const live = await fetchLivePrice(target.ticker)
  const currentPrice = live.price ?? target.params.basePrice
  const currentCalc = computeThreeEngineScore(target.params, currentPrice)
  const today = formatTodayVn()
  const effDateIso = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateIso : today.iso
  const effDateVn = `${effDateIso.slice(8, 10)}/${effDateIso.slice(5, 7)}/${effDateIso.slice(0, 4)}`

  // Thử tải nội dung bài báo nếu có URL
  let fetchedArticle = null
  if (sourceUrl && sourceUrl.trim()) {
    fetchedArticle = await tryFetchArticleText(sourceUrl.trim())
  }

  // Xử lý file đính kèm (ảnh chụp màn hình, PDF, .md, .txt)
  const savedAttachments = []
  const inlineTextAttachments = []
  for (const att of Array.isArray(attachments) ? attachments : []) {
    if (!att?.base64 || !att?.name) continue
    const safeName = `${target.ticker}_${Date.now()}_${String(att.name).replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const buf = Buffer.from(att.base64, 'base64')
    const outPath = path.join(PATHS.eventsDir, safeName)
    fs.writeFileSync(outPath, buf)

    const mime = String(att.mimeType || 'application/octet-stream').toLowerCase()
    const isTextLike = mime.startsWith('text/') || /\.(md|txt|csv|json)$/i.test(safeName)
    if (isTextLike && buf.length < 250000) {
      inlineTextAttachments.push({ name: att.name, content: buf.toString('utf8') })
    } else {
      savedAttachments.push({
        name: att.name,
        savedName: safeName,
        mimeType: mime || 'application/octet-stream',
        sizeKB: Math.round((buf.length / 1024) * 10) / 10,
        base64: att.base64,
        filePath: outPath,
      })
    }
  }

  const contextLines = [
    `# HỒ SƠ CẬP NHẬT SỰ KIỆN & TÍNH LẠI ĐIỂM CỔ PHIẾU: ${target.ticker}`,
    `- Ngày cập nhật: ${effDateVn}`,
    `- Thị giá hiện tại (tham chiếu): ${currentPrice} nghìn đồng/cp (${Math.round(currentPrice * 1000).toLocaleString('vi-VN')} VNĐ/cp, nguồn ${live.source})`,
    `- Điểm hiện tại (theo bộ tham số đang áp dụng tại giá ${currentPrice}k): **${currentCalc?.score ?? target.params.baseScore} điểm** (Phòng thủ Cấp 1: ${currentCalc?.defensiveScore ?? target.params.defensiveBaseScore ?? '—'} điểm)`,
    '',
    '## 1. BỘ THAM SỐ 3 ĐỘNG CƠ ĐANG KHÓA CỨNG (MỐC THAM CHIẾU GỐC)',
    '```json',
    JSON.stringify(
      {
        ticker: target.ticker,
        basePrice: target.params.basePrice,
        dividendPerShare: target.params.dividendPerShare,
        ownerEps: target.params.ownerEps,
        kRoic: target.params.kRoic,
        sotpPerShare: target.params.sotpPerShare,
        sotpWeight: target.params.sotpWeight,
        gScore: target.params.gScore,
        scoreAtCurrentPrice: currentCalc?.score ?? target.params.baseScore,
        defensiveAtCurrentPrice: currentCalc?.defensiveScore ?? target.params.defensiveBaseScore ?? 0,
        reportPeriod: target.params.reportPeriod || 'Q3/2026',
      },
      null,
      2
    ),
    '```',
    '',
    '## 2. THÔNG TIN / SỰ KIỆN MỚI CẦN THẨM ĐỊNH',
    `- Phân loại sự kiện: **${eventType}**`,
    `- Tiêu đề sự kiện: **${title || 'Cập nhật thông tin mới'}**`,
    sourceUrl ? `- Đường link nguồn: ${sourceUrl.trim()}` : '',
    savedAttachments.length > 0
      ? `- Tài liệu đính kèm trực tiếp kèm tin nhắn (ảnh chụp / PDF): ${savedAttachments.map((a) => `${a.name} (${a.sizeKB} KB)`).join(', ')}`
      : '',
    '',
    noteText ? `### Ghi chú / Văn bản người dùng cung cấp:\n${noteText.trim()}\n` : '',
    fetchedArticle
      ? `### Nội dung trích xuất từ bài báo (${fetchedArticle.pageTitle || sourceUrl}):\n${fetchedArticle.text}\n`
      : sourceUrl
        ? `*(Lưu ý: Hệ thống local không tự tải được HTML từ đường link trên — Gemini hãy chủ động truy cập link hoặc đọc từ ảnh chụp/PDF đính kèm).*`
        : '',
    ...inlineTextAttachments.map((t) => `### Tài liệu text đính kèm: ${t.name}\n${t.content}\n`),
    '',
    '================================================================================',
    `BÁO CÁO ĐỊNH GIÁ HIỆN HÀNH CỦA ${target.ticker} (ĐỂ ĐỐI CHIẾU GIẢ ĐỊNH CŨ)`,
    '================================================================================',
    '',
    existingMd.replace(/^---[\s\S]*?---\s*/, ''),
  ]

  const contextContent = contextLines.filter((l) => l !== null && l !== undefined).join('\n')
  const contextFileName = `${target.ticker}_EVENT_CONTEXT.md`
  const contextFilePath = path.join(PATHS.eventsDir, contextFileName)
  fs.writeFileSync(contextFilePath, contextContent, 'utf8')

  const prompt = [
    `Hãy thẩm định tác động của thông tin mới (${eventType}${title ? `: ${title}` : ''}) đối với cổ phiếu **${target.ticker}** tại thị giá hiện tại **${currentPrice}k/cp** (dựa trên file ngữ cảnh ${contextFileName}${savedAttachments.length > 0 ? ' và ảnh chụp/PDF đính kèm' : ''}${sourceUrl ? ` + link ${sourceUrl.trim()}` : ''}).`,
    '',
    'Yêu cầu tuân thủ nghiêm ngặt phương pháp **Neo bản gốc & Điều chỉnh gia tăng (Anchor & Adjust)**:',
    '1. **KHÔNG viết lại cả báo cáo 5 trụ cột cũ.** Giữ nguyên các biến không bị sự kiện này tác động.',
    '2. Phân tích định lượng rõ ràng, sắc bén (ngắn gọn 1–2 trang): sự kiện này làm thay đổi cụ thể biến nào trong 6 biến (`dividendPerShare`, `ownerEps`, `kRoic`, `sotpPerShare`, `sotpWeight`, `gScore`)? Vì sao?',
    `3. Trình bày bảng so sánh **Trước → Sau** tại cùng thị giá **${currentPrice}k/cp**, nêu rõ: Điểm cũ là **${currentCalc?.score ?? target.params.baseScore}đ** → Điểm mới là **X đ** (tăng/giảm **±Δ điểm nội tại**).`,
    '4. Cuối bài **BẮT BUỘC** xuất đúng 1 khối code ```scoring-update chứa 1 dòng JSON chuẩn:',
    `{"ticker":"${target.ticker}","eventType":"${eventType}","title":"${(title || 'Cập nhật sự kiện mới').replace(/"/g, "'")}","dividendPerShare":...,"ownerEps":...,"kRoic":...,"sotpPerShare":...,"sotpWeight":${target.params.sotpWeight ?? 0.15},"gScore":...,"summary":"Tóm tắt 1-2 câu về tác động của sự kiện"}`,
    '(Quy ước: tất cả cổ tức/EPS/SOTP tính bằng nghìn đồng/cp, ví dụ 6.25 = 6.250đ/cp; biến nào không đổi thì giữ y nguyên giá trị cũ trong file ngữ cảnh).',
  ].join('\n')

  activeEventJob = {
    id: `evt_${Date.now()}`,
    slug: target.slug,
    ticker: target.ticker,
    eventType,
    title: title || `Cập nhật ${eventType}`,
    dateIso: effDateIso,
    dateVn: effDateVn,
    sourceUrl: sourceUrl.trim() || null,
    priceAtEvent: currentPrice,
    currentParams: target.params,
    currentScoreAtPrice: currentCalc?.score ?? target.params.baseScore,
    contextFileName,
    contextFilePath,
    contextContent,
    contextSizeKB: Math.round((Buffer.byteLength(contextContent, 'utf8') / 1024) * 10) / 10,
    attachments: savedAttachments,
    fetchedArticleTitle: fetchedArticle?.pageTitle || null,
    prompt,
    createdAt: new Date().toISOString(),
  }

  return activeEventJob
}

/**
 * Áp dụng & lưu bản cập nhật sự kiện vào:
 * 1. data/nghien_cuu_ai_updates.json (timeline lịch sử)
 * 2. data/nghien_cuu_ai_scoring_params.json (bộ tham số sống mới nhất)
 * 3. content/nghien_cuu_ai/{slug}.md (nối/cập nhật khối Nhật ký & Bảng quá trình đổi điểm ở đầu file gốc)
 * 4. E:\My Drive\Nghiên cứu chuyên sâu AI\{originalFilename} (tái tạo file .docx gốc chứa đầy đủ lịch sử mới nhất!)
 * 5. data/nghien_cuu_ai_snapshot.json & data/nghien_cuu_ai_live_prices.json
 */
async function applyEventUpdatePipeline(payload) {
  const {
    slug: slugInput = '',
    ticker: tickerInput = '',
    eventType = 'KQKD tháng',
    title = '',
    dateIso = '',
    sourceRef = '',
    priceAtEvent: priceInput = null,
    markdown = '',
    overrideParams = null,
    summary: summaryInput = '',
    saveDocx = true,
  } = payload

  const scoredList = listScoredPrimaryReports()
  const target =
    scoredList.find((x) => slugInput && x.slug === slugInput) ||
    scoredList.find((x) => tickerInput && x.ticker === tickerInput.toUpperCase().trim()) ||
    (activeEventJob ? scoredList.find((x) => x.slug === activeEventJob.slug) : null)

  if (!target) {
    throw new Error('Không xác định được mã cổ phiếu cần áp dụng cập nhật!')
  }

  const today = formatTodayVn()
  const effDateIso = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateIso : today.iso
  const effDateVn = `${effDateIso.slice(8, 10)}/${effDateIso.slice(5, 7)}/${effDateIso.slice(0, 4)}`

  const live = await fetchLivePrice(target.ticker)
  const refPrice = normalizePriceK(priceInput) ?? live.price ?? target.params.basePrice

  let parsedEvent
  if (overrideParams && typeof overrideParams === 'object') {
    const newParams = {
      ...target.params,
      basePrice: refPrice,
      dividendPerShare: Number(overrideParams.dividendPerShare ?? target.params.dividendPerShare),
      ownerEps: Number(overrideParams.ownerEps ?? target.params.ownerEps),
      kRoic: Number(overrideParams.kRoic ?? target.params.kRoic),
      sotpPerShare: Number(overrideParams.sotpPerShare ?? target.params.sotpPerShare),
      sotpWeight: Number(overrideParams.sotpWeight ?? target.params.sotpWeight ?? 0.15),
      gScore: Number(overrideParams.gScore ?? target.params.gScore),
      reportPeriod: String(overrideParams.reportPeriod || target.params.reportPeriod || 'Q3/2026'),
    }
    const oldCalc = computeThreeEngineScore(target.params, refPrice)
    const newCalc = computeThreeEngineScore(newParams, refPrice)
    const oldScore = oldCalc?.score ?? target.params.baseScore
    const newScore = newCalc?.score ?? oldScore
    newParams.baseScore = newScore
    newParams.defensiveBaseScore = newCalc?.defensiveScore ?? target.params.defensiveBaseScore ?? 0

    parsedEvent = {
      hasJsonBlock: true,
      title: title || activeEventJob?.title || `Cập nhật ${eventType}`,
      eventType: eventType || activeEventJob?.eventType || 'Khác',
      summary: summaryInput || `Điều chỉnh tham số định giá theo sự kiện (${eventType}).`,
      priceAtEvent: refPrice,
      oldScoreAtSamePrice: oldScore,
      newScoreAtSamePrice: newScore,
      oldDefensiveScore: oldCalc?.defensiveScore ?? target.params.defensiveBaseScore ?? 0,
      newDefensiveScore: newCalc?.defensiveScore ?? newParams.defensiveBaseScore ?? 0,
      fundamentalDelta: Math.round((newScore - oldScore) * 10) / 10,
      paramDiffs: diffScoringParams(target.params, newParams),
      newParams,
      analysisMarkdown: markdown ? parseEventUpdateResponse(markdown, target.params, refPrice).analysisMarkdown : summaryInput || '',
    }
  } else {
    if (!markdown || String(markdown).trim().length < 60) {
      throw new Error('Nội dung phân tích cập nhật quá ngắn!')
    }
    parsedEvent = parseEventUpdateResponse(markdown, target.params, refPrice)
    if (title) parsedEvent.title = title
    if (eventType) parsedEvent.eventType = eventType
    if (summaryInput) parsedEvent.summary = summaryInput
    if (!parsedEvent.title) parsedEvent.title = activeEventJob?.title || `Cập nhật ${parsedEvent.eventType || 'tin mới'}`
    if (!parsedEvent.eventType) parsedEvent.eventType = activeEventJob?.eventType || 'Khác'
  }

  // 1. Lưu lịch sử sự kiện vào data/nghien_cuu_ai_updates.json
  const updatesAll = loadJsonSafe(PATHS.updatesJson, {})
  if (!updatesAll[target.slug]) {
    updatesAll[target.slug] = {
      ticker: target.ticker,
      slug: target.slug,
      initialDate: target.date || effDateVn,
      initialPrice: target.params.basePrice,
      initialScore: target.params.baseScore,
      initialParams: { ...target.params },
      events: [],
    }
  }

  const eventRecord = {
    id: `ev_${Date.now()}`,
    date: effDateVn,
    dateIso: effDateIso,
    eventType: parsedEvent.eventType,
    title: parsedEvent.title,
    sourceRef: sourceRef || activeEventJob?.sourceUrl || null,
    priceAtEvent: parsedEvent.priceAtEvent,
    oldScoreAtSamePrice: parsedEvent.oldScoreAtSamePrice,
    newScoreAtSamePrice: parsedEvent.newScoreAtSamePrice,
    fundamentalDelta: parsedEvent.fundamentalDelta,
    oldDefensiveScore: parsedEvent.oldDefensiveScore,
    newDefensiveScore: parsedEvent.newDefensiveScore,
    paramDiffs: parsedEvent.paramDiffs,
    newParams: {
      ...parsedEvent.newParams,
      note: `Cập nhật ${effDateVn}: ${parsedEvent.title}`,
      isPrimaryForTicker: true,
    },
    summary: parsedEvent.summary,
    analysisMarkdown: parsedEvent.analysisMarkdown,
    createdAt: new Date().toISOString(),
  }

  updatesAll[target.slug].events.push(eventRecord)
  saveJsonAtomic(PATHS.updatesJson, updatesAll)

  // 2. Cập nhật bộ tham số sống mới nhất trong data/nghien_cuu_ai_scoring_params.json
  const scoringParams = loadJsonSafe(PATHS.scoringParamsJson, {})
  scoringParams[target.slug] = {
    ...eventRecord.newParams,
    isPrimaryForTicker: true,
  }
  saveJsonAtomic(PATHS.scoringParamsJson, scoringParams)

  // 3. Nối/cập nhật khối Nhật ký & Bảng quá trình đổi điểm vào ĐẦU file .md gốc (giữ nguyên báo cáo 5 trụ cột bên dưới)
  const mdPath = path.join(PATHS.mdOutDir, `${target.slug}.md`)
  const rawMd = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, 'utf8') : ''
  const bodyWithoutFm = rawMd.replace(/^---[\s\S]*?---\s*/, '')
  const originalBodyOnly = bodyWithoutFm
    .replace(/<!--\s*EVENT_LOG_START\s*-->[\s\S]*?<!--\s*EVENT_LOG_END\s*-->\s*/i, '')
    .trim()

  const livingHeader = buildLivingDocumentEventHeader(updatesAll[target.slug])
  const finalScore = eventRecord.newScoreAtSamePrice
  const finalPrice = eventRecord.priceAtEvent
  const finalSotp = eventRecord.newParams.sotpPerShare
  const upside =
    finalSotp && finalPrice > 0 ? Math.round(((finalSotp - finalPrice) / finalPrice) * 1000) / 10 : null
  const classification = getScoreClassification(finalScore)
  const docxFilename = target.filename || `${target.ticker} điểm.docx`

  const updatedFrontmatter = [
    '---',
    `title: "${target.title}"`,
    `ticker: "${target.ticker}"`,
    `date: "${target.date || effDateVn}"`,
    `score: ${finalScore}`,
    `classification: "${classification}"`,
    `price: ${finalPrice}`,
    `targetPrice: ${finalSotp}`,
    `upside: ${upside != null ? upside : 'null'}`,
    `filename: "${docxFilename}"`,
    '---',
    '',
    '',
  ].join('\n')

  const mergedBody = `${livingHeader}\n${originalBodyOnly}\n`
  fs.writeFileSync(mdPath, updatedFrontmatter + mergedBody, 'utf8')

  // 4. Tái tạo chính file .docx gốc trên Google Drive (để Drive luôn có 1 file sống duy nhất đầy đủ lịch sử!)
  const docxOutPath = path.join(PATHS.driveDir, docxFilename)
  let docxStatus = 'skipped'
  let docxError = null
  if (saveDocx) {
    if (fs.existsSync(PATHS.driveDir)) {
      try {
        await execFileAsync('python', [PATHS.mdToDocxPy, mdPath, docxOutPath], { timeout: 30000 })
        docxStatus = 'saved'
      } catch (err) {
        docxStatus = 'error'
        docxError = err?.stderr || err?.message || String(err)
      }
    } else {
      docxStatus = 'drive-not-found'
    }
  }

  // 5. Cập nhật snapshot & live prices
  const snapshot = loadJsonSafe(PATHS.snapshotJson, [])
  for (const r of snapshot) {
    if (r.slug === target.slug) {
      r.score = finalScore
      r.classification = classification
      r.price = finalPrice
      r.targetPrice = finalSotp
      r.upside = upside
      r.charCount = mergedBody.length
      r.tableCount = (mergedBody.match(/\n\|[-:\s|]+\|\n/g) || []).length
      r.updatedAt = new Date().toISOString()
    }
  }
  saveJsonAtomic(PATHS.snapshotJson, snapshot)

  if (live.price || finalPrice) {
    const lp = loadJsonSafe(PATHS.livePricesJson, {})
    lp[target.ticker] = {
      price: live.price ?? finalPrice,
      change: live.change || 0,
      changePercent: live.changePercent || 0,
      tradingDate: live.rawTradingDate || Date.now(),
      updatedAt: new Date().toISOString(),
    }
    saveJsonAtomic(PATHS.livePricesJson, lp)
  }

  // 6. Ghi nhận lịch sử phiên & pendingDeploy
  const qState = loadQueueState()
  if (!qState.pendingDeploy.includes(target.ticker)) {
    qState.pendingDeploy.push(target.ticker)
  }
  qState.savedHistory.unshift({
    ticker: target.ticker,
    slug: target.slug,
    score: finalScore,
    price: finalPrice,
    paramsSaved: true,
    verified: true,
    paramSource: `event:${eventRecord.fundamentalDelta >= 0 ? '+' : ''}${eventRecord.fundamentalDelta}đ`,
    docxStatus,
    savedAt: new Date().toISOString(),
  })
  qState.savedHistory = qState.savedHistory.slice(0, 100)
  saveQueueState(qState)

  if (activeEventJob && activeEventJob.slug === target.slug) {
    activeEventJob = null
  }

  return {
    ok: true,
    ticker: target.ticker,
    slug: target.slug,
    event: eventRecord,
    totalEvents: updatesAll[target.slug].events.length,
    docxStatus,
    docxOutPath: docxStatus === 'saved' ? docxOutPath : null,
    docxError,
    pendingDeployCount: qState.pendingDeploy.length,
  }
}

/**
 * Tìm bản ghi báo cáo gốc chính (ưu tiên isPrimaryForTicker) để nối thêm đoạn phân tích bổ sung
 */
function findPrimaryReportForAppend(tickerInput, slugInput) {
  const snapshot = loadJsonSafe(PATHS.snapshotJson, [])
  const scoringParams = loadJsonSafe(PATHS.scoringParamsJson, {})
  const sym = String(tickerInput || '').toUpperCase().trim()

  if (slugInput) {
    const exact = snapshot.find((r) => r.slug === slugInput)
    if (exact) return exact
  }
  if (!sym) return null

  const sameTicker = snapshot.filter((r) => String(r.ticker || '').toUpperCase().trim() === sym)
  if (!sameTicker.length) return null

  // 1. Ưu tiên bản đang là primary trong scoring_params
  const primary = sameTicker.find((r) => scoringParams[r.slug]?.isPrimaryForTicker === true)
  if (primary) return primary

  // 2. Fallback: ưu tiên bản có chữ "diem" và updatedAt mới nhất
  const diemList = sameTicker.filter((r) => /diem/i.test(r.slug || r.title || ''))
  const pool = diemList.length > 0 ? diemList : sameTicker
  pool.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  return pool[0]
}

/**
 * Nối thêm một đoạn phân tích bổ sung (đoạn bôi đen hoặc toàn bộ câu trả lời Hỏi–Đáp) vào CUỐI file gốc (.md + .docx Drive)
 */
async function appendSectionToReport(payload) {
  const {
    ticker: tickerInput = '',
    slug: slugInput = '',
    markdown = '',
    question = '',
    title: titleInput = '',
    mode = 'selection', // 'selection' | 'message'
    saveDocx = true,
  } = payload

  const cleanMd = stripScoringParamsBlock(String(markdown || '')).trim()
  if (!cleanMd || cleanMd.length < 15) {
    throw new Error('Nội dung cần nối quá ngắn (< 15 ký tự). Hãy bôi đen đoạn văn bản hoặc đợi Gemini viết xong.')
  }

  const target = findPrimaryReportForAppend(tickerInput, slugInput)
  if (!target) {
    const label = String(tickerInput || '').toUpperCase().trim() || '(chưa rõ mã)'
    throw new Error(`Chưa tìm thấy bài nghiên cứu gốc cho mã ${label}. Hãy gõ đúng mã 3 ký tự vào ô trên hộp Studio hoặc lưu báo cáo gốc trước!`)
  }

  const ticker = String(target.ticker || tickerInput).toUpperCase().trim()
  const mdPath = path.join(PATHS.mdOutDir, `${target.slug}.md`)
  if (!fs.existsSync(mdPath)) {
    throw new Error(`Không tìm thấy file Markdown gốc: content/nghien_cuu_ai/${target.slug}.md`)
  }

  const existingRaw = fs.readFileSync(mdPath, 'utf8')
  const normalizedForHash = cleanMd.replace(/\s+/g, ' ').trim().toLowerCase()
  const hash = crypto.createHash('sha256').update(normalizedForHash).digest('hex').slice(0, 10)
  const hashMarker = `<!-- APPEND_HASH:${hash} -->`

  if (existingRaw.includes(hashMarker)) {
    return {
      ok: true,
      duplicate: true,
      ticker,
      slug: target.slug,
      filename: target.filename || `${ticker} điểm.docx`,
      message: `Đoạn này đã được nối vào bài ${ticker} trước đó rồi (đã bỏ qua để tránh trùng lặp).`,
    }
  }

  const today = formatTodayVn()
  const cleanQuestion = String(question || '').replace(/\s+/g, ' ').trim()

  // Tạo tiêu đề gọn gàng cho mục bổ sung
  let sectionTitle = String(titleInput || '').trim()
  if (!sectionTitle && cleanQuestion) {
    sectionTitle = cleanQuestion.length > 95 ? cleanQuestion.slice(0, 92).trim() + '...' : cleanQuestion
  }
  if (!sectionTitle) {
    const firstLine = cleanMd
      .split('\n')
      .map((l) => l.replace(/^[#>*\-\d\.\s]+/, '').replace(/\*\*/g, '').trim())
      .find((l) => l.length > 6)
    sectionTitle = firstLine
      ? firstLine.length > 90
        ? firstLine.slice(0, 87).trim() + '...'
        : firstLine
      : mode === 'selection'
        ? 'Trích đoạn phân tích bổ sung'
        : 'Phân tích bổ sung chuyên sâu'
  }

  const SECTION_HEADER = '## 💬 PHÂN TÍCH BỔ SUNG & HỎI–ĐÁP CHUYÊN SÂU'
  const hasSectionHeader = existingRaw.includes(SECTION_HEADER)

  const blockLines = []
  if (!hasSectionHeader) {
    blockLines.push('', '---', '', SECTION_HEADER)
  }
  blockLines.push('', hashMarker, `### 📌 [${today.ddmmyyyy}] ${sectionTitle}`)
  if (cleanQuestion && cleanQuestion !== sectionTitle) {
    blockLines.push(`> **Câu hỏi / Chủ đề:** ${cleanQuestion}`)
  }
  blockLines.push('', cleanMd, '')

  const updatedContent = existingRaw.trimEnd() + '\n' + blockLines.join('\n')
  fs.writeFileSync(mdPath, updatedContent, 'utf8')

  // Đếm tổng số mục bổ sung hiện có trong bài
  const appendCount = (updatedContent.match(/<!--\s*APPEND_HASH:/g) || []).length

  // Tái tạo chính file .docx gốc trên Google Drive
  const docxFilename = target.filename || `${ticker} điểm.docx`
  const docxOutPath = path.join(PATHS.driveDir, docxFilename)
  let docxStatus = 'skipped'
  let docxError = null
  if (saveDocx) {
    if (fs.existsSync(PATHS.driveDir)) {
      try {
        await execFileAsync('python', [PATHS.mdToDocxPy, mdPath, docxOutPath], { timeout: 30000 })
        docxStatus = 'saved'
      } catch (err) {
        docxStatus = 'error'
        docxError = err?.stderr || err?.message || String(err)
      }
    } else {
      docxStatus = 'drive-not-found'
    }
  }

  // Cập nhật charCount / tableCount / updatedAt trong snapshot
  const bodyOnly = updatedContent.replace(/^---[\s\S]*?---\s*/, '')
  const snapshot = loadJsonSafe(PATHS.snapshotJson, [])
  for (const r of snapshot) {
    if (r.slug === target.slug) {
      r.charCount = bodyOnly.length
      r.tableCount = (bodyOnly.match(/\n\|[-:\s|]+\|\n/g) || []).length
      r.updatedAt = new Date().toISOString()
    }
  }
  saveJsonAtomic(PATHS.snapshotJson, snapshot)

  // Đánh dấu chờ đẩy lên Web & ghi lịch sử phiên
  const qState = loadQueueState()
  if (!qState.pendingDeploy.includes(ticker)) {
    qState.pendingDeploy.push(ticker)
  }
  qState.savedHistory.unshift({
    ticker,
    slug: target.slug,
    score: target.score ?? null,
    price: target.price ?? null,
    paramsSaved: true,
    verified: true,
    paramSource: mode === 'selection' ? `nối bôi đen (#${appendCount})` : `nối Hỏi-Đáp (#${appendCount})`,
    docxStatus,
    savedAt: new Date().toISOString(),
  })
  qState.savedHistory = qState.savedHistory.slice(0, 100)
  saveQueueState(qState)

  return {
    ok: true,
    duplicate: false,
    ticker,
    slug: target.slug,
    filename: docxFilename,
    sectionTitle,
    appendCount,
    addedChars: cleanMd.length,
    docxStatus,
    docxOutPath: docxStatus === 'saved' ? docxOutPath : null,
    docxError,
    pendingDeployCount: qState.pendingDeploy.length,
  }
}

// ============================================================================
// PDF -> MARKDOWN EXTRACTION PIPELINE (D:\hoc\lap trinh\tai-lieu-BCTC)
// ============================================================================

function listPdfSourceFolders() {
  if (!fs.existsSync(PATHS.pdfBaseDir)) return []
  const folders = []
  const countPdfs = (dir) => {
    try {
      return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.pdf')).length
    } catch {
      return 0
    }
  }
  folders.push({ key: '', label: '(Thư mục gốc tai-lieu-BCTC)', count: countPdfs(PATHS.pdfBaseDir) })
  try {
    const entries = fs.readdirSync(PATHS.pdfBaseDir, { withFileTypes: true })
    for (const ent of entries) {
      if (!ent.isDirectory()) continue
      if (['ket_qua_trich_xuat', 'da_hoan_thanh'].includes(ent.name)) continue
      const full = path.join(PATHS.pdfBaseDir, ent.name)
      folders.push({ key: ent.name, label: ent.name, count: countPdfs(full) })
    }
  } catch {}
  return folders
}

function listPdfTargetSubdirs() {
  const defaults = [
    'Quy_4_2026',
    'BCTC_2026',
    'AGM_2027',
    'BCTN_2027',
    'Quy_3_2026',
    'Ban_Nien_2026',
    'BCTC_2025',
    'BCTN_2026',
    'BCTN_2025',
    'AGM_2026',
    'Tài liệu bất thường',
  ]
  const set = new Set(defaults)
  if (fs.existsSync(PATHS.pdfOutputRoot)) {
    try {
      for (const ent of fs.readdirSync(PATHS.pdfOutputRoot, { withFileTypes: true })) {
        if (ent.isDirectory()) set.add(ent.name)
      }
    } catch {}
  }
  return Array.from(set)
}

/**
 * Đồng bộ ngay 1 bản .md vào kho content/ của web để Scoring Studio & Web nhận diện tức thì
 */
function mirrorExtractedMdToContent(targetSubdir, fileName, cleanMd) {
  const dir = String(targetSubdir || '').trim()
  if (!dir || !fileName) return null
  let contentTargetDir = null
  const agmM = dir.match(/^agm_(\d{4})$/i)
  const bctnM = dir.match(/^bctn_(\d{4})$/i)
  if (agmM) {
    contentTargetDir = path.join(ROOT_DIR, 'content', 'agm', agmM[1])
  } else if (bctnM) {
    contentTargetDir = path.join(ROOT_DIR, 'content', 'bctn', bctnM[1])
  } else if (/^(quy_\d_\d{4}|ban_nien_\d{4}|bctc_\d{4})$/i.test(dir)) {
    contentTargetDir = path.join(ROOT_DIR, 'content', 'bctc', dir)
  }
  if (!contentTargetDir) return null
  try {
    fs.mkdirSync(contentTargetDir, { recursive: true })
    const dest = path.join(contentTargetDir, fileName)
    fs.writeFileSync(dest, cleanMd + '\n', 'utf8')
    return dest
  } catch {
    return null
  }
}

function classifyPdfRole(fileName) {
  const low = fileName.toLowerCase()
  if (/giai.?trinh|_cv_|cong.?van|chenh.?lech|explain/.test(low)) return 'explanation'
  if (/hop.?nhat|_hn\b|consolidated/.test(low)) return 'HN'
  if (/cong.?ty.?me|_me\b|rieng\b|parent|separate/.test(low)) return 'me'
  return 'general'
}

/**
 * Tự động tạo tên file .md chuẩn theo đúng quy ước thư mục ket_qua_trich_xuat
 */
function buildSuggestedMdFileName(ticker, targetSubdir, scope, markdownContent = '') {
  const sym = String(ticker || 'STOCK').toUpperCase().trim()
  const dir = String(targetSubdir || 'Quy_4_2026').trim()
  let effScope = scope && scope !== 'all' ? scope : ''

  // Nếu chưa biết HN hay me từ tên PDF -> tự nhận diện từ tiêu đề Markdown
  if (!effScope && markdownContent) {
    const head = markdownContent.slice(0, 1200).toLowerCase()
    if (/báo cáo tài chính hợp nhất|hợp nhất/.test(head)) effScope = 'HN'
    else if (/báo cáo tài chính riêng|công ty mẹ/.test(head)) effScope = 'me'
  }

  const suffix = effScope === 'HN' ? '_HN' : effScope === 'me' ? '_me' : ''

  if (/^agm_(\d{4})$/i.test(dir)) {
    const yr = dir.match(/(\d{4})/)[1]
    return `${sym}_ChiTiet_AGM_${yr}.md`
  }
  if (/^bctn_(\d{4})$/i.test(dir)) {
    const yr = dir.match(/(\d{4})/)[1]
    return `${sym}_BCTN_${yr}.md`
  }
  if (/^ban_nien_(\d{4})$/i.test(dir)) {
    const yr = dir.match(/(\d{4})/)[1]
    return `${sym}_BN_${yr}${suffix || '_HN'}.md`
  }
  if (/^quy_(\d)_(\d{4})$/i.test(dir)) {
    const m = dir.match(/^quy_(\d)_(\d{4})$/i)
    return `${sym}_Q${m[1]}_${m[2]}${suffix}.md`
  }
  if (/^bctc_(\d{4})$/i.test(dir)) {
    const yr = dir.match(/(\d{4})/)[1]
    return `${sym}_${yr}${suffix}.md`
  }
  const cleanDir = slugifyVietnamese(dir).replace(/-/g, '_')
  return `${sym}_${cleanDir || 'doc'}${suffix}.md`
}

/**
 * Quét thư mục PDF nguồn, gom nhóm thông minh theo Mã CK (tách riêng HN & me nếu có cả 2, tự ghép kèm file Giải trình)
 */
function scanPdfJobs(sourceSubdirInput, targetSubdirInput) {
  const qState = loadQueueState()
  const sourceSubdir = sourceSubdirInput != null ? String(sourceSubdirInput) : String(qState.pdfConfig.sourceSubdir || '')
  const targetSubdir = targetSubdirInput || qState.pdfConfig.targetSubdir || 'Quy_4_2026'

  const srcDir = sourceSubdir
    ? path.isAbsolute(sourceSubdir)
      ? sourceSubdir
      : path.join(PATHS.pdfBaseDir, sourceSubdir)
    : PATHS.pdfBaseDir

  const outDir = path.join(PATHS.pdfOutputRoot, targetSubdir)
  const existingMdLower = new Set()
  if (fs.existsSync(outDir)) {
    try {
      for (const f of fs.readdirSync(outDir)) {
        if (f.toLowerCase().endsWith('.md')) existingMdLower.add(f.toLowerCase())
      }
    } catch {}
  }

  const byTicker = new Map()
  if (fs.existsSync(srcDir)) {
    let entries = []
    try {
      entries = fs.readdirSync(srcDir, { withFileTypes: true })
    } catch {}
    for (const ent of entries) {
      if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.pdf')) continue
      const fullPath = path.join(srcDir, ent.name)
      let sizeBytes = 0
      try {
        sizeBytes = fs.statSync(fullPath).size
      } catch {
        continue
      }
      const m = ent.name.match(/^([A-Z0-9]{3})[_\-\s\.]/i)
      const ticker = m ? m[1].toUpperCase() : ent.name.slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, 'X')
      if (!byTicker.has(ticker)) byTicker.set(ticker, [])
      byTicker.get(ticker).push({
        name: ent.name,
        fullPath,
        sizeKB: Math.round((sizeBytes / 1024) * 10) / 10,
        sizeBytes,
        role: classifyPdfRole(ent.name),
      })
    }
  }

  const nowMs = Date.now()
  const jobs = []
  for (const [ticker, files] of byTicker.entries()) {
    files.sort((a, b) => a.name.localeCompare(b.name))
    const hnFiles = files.filter((f) => f.role === 'HN')
    const meFiles = files.filter((f) => f.role === 'me')
    const expFiles = files.filter((f) => f.role === 'explanation')
    const genFiles = files.filter((f) => f.role === 'general')

    const groups = []
    // Nếu có CẢ Hợp nhất lẫn Công ty mẹ -> tách thành 2 gói riêng để Gemini không trộn số liệu!
    if (hnFiles.length > 0 && meFiles.length > 0) {
      groups.push({ scope: 'HN', files: [...hnFiles, ...expFiles, ...genFiles] })
      groups.push({ scope: 'me', files: [...meFiles] })
    } else if (hnFiles.length > 0) {
      groups.push({ scope: 'HN', files: [...hnFiles, ...expFiles, ...genFiles] })
    } else if (meFiles.length > 0) {
      groups.push({ scope: 'me', files: [...meFiles, ...expFiles, ...genFiles] })
    } else {
      groups.push({ scope: 'all', files })
    }

    for (const g of groups) {
      const jobId = `${sourceSubdir || 'root'}::${ticker}::${g.scope}`
      const suggestedOutName = buildSuggestedMdFileName(ticker, targetSubdir, g.scope)
      const alreadyExists = existingMdLower.has(suggestedOutName.toLowerCase())
      const claimedIso = qState.pdfInProgress?.[jobId]
      const inProgress = claimedIso ? nowMs - Date.parse(claimedIso) < 30 * 60 * 1000 : false
      const totalKB = Math.round(g.files.reduce((s, f) => s + f.sizeKB, 0) * 10) / 10
      jobs.push({
        jobId,
        ticker,
        scope: g.scope,
        targetSubdir,
        sourceSubdir,
        suggestedOutName,
        alreadyExists,
        inProgress,
        totalKB,
        fileCount: g.files.length,
        files: g.files.map(({ name, fullPath, sizeKB, role }) => ({ name, fullPath, sizeKB, role })),
      })
    }
  }

  jobs.sort((a, b) => Number(a.alreadyExists) - Number(b.alreadyExists) || a.ticker.localeCompare(b.ticker))
  return {
    sourceSubdir,
    srcDir,
    targetSubdir,
    outDir,
    sourceFolders: listPdfSourceFolders(),
    targetSubdirs: listPdfTargetSubdirs(),
    jobs,
    pendingCount: jobs.filter((j) => !j.alreadyExists).length,
    promptPresets: PDF_PROMPT_PRESETS,
    config: qState.pdfConfig,
    savedHistory: qState.pdfSavedHistory.slice(0, 30),
  }
}

function getActivePdfPrompt(qState, targetSubdir) {
  const cfg = qState.pdfConfig || {}
  if (cfg.customPrompt && cfg.customPrompt.trim()) return cfg.customPrompt.trim()
  if (cfg.promptPreset && PDF_PROMPT_PRESETS[cfg.promptPreset]) return PDF_PROMPT_PRESETS[cfg.promptPreset]
  if (/^agm/i.test(targetSubdir)) return PDF_PROMPT_PRESETS.agm
  if (/^bctn/i.test(targetSubdir)) return PDF_PROMPT_PRESETS.bctn
  return PDF_PROMPT_PRESETS.bctc
}

/**
 * Lấy gói PDF kế tiếp (hoặc theo ticker/jobId cụ thể) kèm base64 để Extension tự đính kèm lên Gemini
 */
function claimPdfJob(payload = {}) {
  const qState = loadQueueState()
  const sourceSubdir = payload.sourceSubdir != null ? payload.sourceSubdir : qState.pdfConfig.sourceSubdir
  const targetSubdir = payload.targetSubdir || qState.pdfConfig.targetSubdir || 'Quy_4_2026'
  const scan = scanPdfJobs(sourceSubdir, targetSubdir)

  let chosen = null
  if (payload.jobId) {
    chosen = scan.jobs.find((j) => j.jobId === payload.jobId)
  } else if (payload.ticker) {
    const sym = String(payload.ticker).toUpperCase().trim()
    chosen =
      scan.jobs.find((j) => j.ticker === sym && !j.inProgress && !j.alreadyExists) ||
      scan.jobs.find((j) => j.ticker === sym)
  } else {
    chosen =
      scan.jobs.find((j) => !j.alreadyExists && !j.inProgress) ||
      scan.jobs.find((j) => !j.inProgress)
  }

  if (!chosen) {
    throw new Error(`Không còn file PDF nào chưa xử lý trong thư mục "${sourceSubdir || 'gốc tai-lieu-BCTC'}"!`)
  }

  const attachments = []
  for (const f of chosen.files) {
    if (!fs.existsSync(f.fullPath)) continue
    const buf = fs.readFileSync(f.fullPath)
    attachments.push({
      name: f.name,
      fullPath: f.fullPath,
      mimeType: 'application/pdf',
      sizeKB: f.sizeKB,
      base64: buf.toString('base64'),
    })
  }

  if (attachments.length === 0) {
    throw new Error(`File PDF của mã ${chosen.ticker} không còn tồn tại trên ổ đĩa.`)
  }

  qState.pdfInProgress[chosen.jobId] = new Date().toISOString()
  saveQueueState(qState)

  return {
    ok: true,
    ...chosen,
    prompt: getActivePdfPrompt(qState, targetSubdir),
    attachments,
  }
}

/**
 * Lưu kết quả Markdown bóc tách từ Gemini Canvas/Chat vào đúng thư mục ket_qua_trich_xuat/{Kỳ}
 * và tự động chuyển các file PDF gốc sang D:\hoc\lap trinh\tai-lieu-BCTC\da_hoan_thanh\
 */
function saveExtractedPdfMarkdown(payload = {}) {
  const {
    jobId = '',
    ticker: tickerInput = '',
    scope = 'all',
    targetSubdir: targetSubdirInput = '',
    fileName: fileNameInput = '',
    markdown = '',
    pdfPaths = [],
    moveToDone: moveInput = null,
  } = payload

  const cleanMd = stripScoringParamsBlock(String(markdown || '')).trim()
  if (!cleanMd || cleanMd.length < 100) {
    throw new Error('Nội dung Markdown bóc tách quá ngắn (< 100 ký tự). Hãy đợi Gemini xuất xong trong Canvas hoặc bấm Copy trên Canvas rồi bấm 📋 Clip.')
  }

  const qState = loadQueueState()
  const targetSubdir = targetSubdirInput || qState.pdfConfig.targetSubdir || 'Quy_4_2026'
  const moveToDone = moveInput != null ? Boolean(moveInput) : qState.pdfConfig.moveToDone !== false

  // Nhận diện mã CK nếu chưa truyền rõ
  let ticker = String(tickerInput || '').toUpperCase().trim()
  if (!ticker) {
    const m =
      cleanMd.slice(0, 1200).match(/Mã(?:\s+chứng\s+khoán|\s+CK)?[:\s\*]+([A-Z0-9]{3})\b/i) ||
      cleanMd.slice(0, 600).match(/[-–]\s*([A-Z0-9]{3})\b/)
    if (m) ticker = m[1].toUpperCase()
  }
  if (!ticker || !/^[A-Z0-9]{3}$/.test(ticker)) {
    throw new Error('Chưa nhận diện được mã cổ phiếu 3 ký tự. Hãy gõ mã vào ô Auto trên hộp Studio rồi bấm Lưu lại!')
  }

  let outFileName = String(fileNameInput || '').trim()
  if (!outFileName) {
    outFileName = buildSuggestedMdFileName(ticker, targetSubdir, scope, cleanMd)
  }
  if (!outFileName.toLowerCase().endsWith('.md')) outFileName += '.md'

  const outDir = path.join(PATHS.pdfOutputRoot, targetSubdir)
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, outFileName)
  fs.writeFileSync(outPath, cleanMd + '\n', 'utf8')
  const mirroredContentPath = mirrorExtractedMdToContent(targetSubdir, outFileName, cleanMd)

  // Tự động di chuyển các file PDF gốc sang D:\hoc\lap trinh\tai-lieu-BCTC\da_hoan_thanh\
  const movedFiles = []
  if (moveToDone && Array.isArray(pdfPaths) && pdfPaths.length > 0) {
    fs.mkdirSync(PATHS.pdfDoneDir, { recursive: true })
    for (const srcPath of pdfPaths) {
      if (!srcPath || !fs.existsSync(srcPath)) continue
      const base = path.basename(srcPath)
      let destPath = path.join(PATHS.pdfDoneDir, base)
      if (fs.existsSync(destPath)) {
        const ext = path.extname(base)
        const stem = path.basename(base, ext)
        destPath = path.join(PATHS.pdfDoneDir, `${stem}_${Date.now()}${ext}`)
      }
      try {
        fs.renameSync(srcPath, destPath)
        movedFiles.push(base)
      } catch {
        // Fallback copy + unlink nếu khác ổ đĩa
        try {
          fs.copyFileSync(srcPath, destPath)
          fs.unlinkSync(srcPath)
          movedFiles.push(base)
        } catch {}
      }
    }
  }

  if (jobId) delete qState.pdfInProgress[jobId]
  const sizeKB = Math.round((Buffer.byteLength(cleanMd, 'utf8') / 1024) * 10) / 10
  qState.pdfSavedHistory.unshift({
    ticker,
    fileName: outFileName,
    targetSubdir,
    outPath,
    sizeKB,
    movedCount: movedFiles.length,
    savedAt: new Date().toISOString(),
  })
  qState.pdfSavedHistory = qState.pdfSavedHistory.slice(0, 100)
  saveQueueState(qState)

  return {
    ok: true,
    ticker,
    fileName: outFileName,
    targetSubdir,
    outPath,
    mirroredContentPath,
    sizeKB,
    movedFiles,
    movedCount: movedFiles.length,
  }
}

// ============================================================================
// TỰ ĐỘNG CANH THƯ MỤC DOWNLOADS -> ĐỔI TÊN CHUẨN & ĐƯA VÀO ĐÚNG THƯ MỤC ĐÍCH
// ============================================================================

let lastAutoDownloadEvent = null // { id, origName, ticker, fileName, targetSubdir, outPath, sizeKB, savedAt }
const downloadsStartTimeMs = Date.now()
const processedDownloadKeys = new Set()

const DL_NON_TICKER = new Set([
  'VND', 'USD', 'PDF', 'DOC', 'BCT', 'AGM', 'QTR', 'NAM', 'QUY', 'HOA', 'CON',
  'THE', 'ALL', 'PRO', 'VIP', 'ROE', 'ROA', 'EPS', 'NAV', 'YOY', 'QOQ', 'CTT',
  'TNH', 'Cty', 'CTY', 'Báo', 'BAO', 'CAO', 'TAI', 'CHI', 'MOT', 'HAI', 'BON',
])

/**
 * Tự nhận diện Mã CK, Thư mục đích (Quy_3_2026 / BCTC_2025 / BCTN_2025 / Ban_Nien_2026 / AGM_2026) & Phạm vi (HN/me/'')
 * từ tên file tải về + nội dung Markdown bên trong.
 */
function detectDownloadedReportMeta(origFileName, content, hints = {}) {
  const head = String(content || '').slice(0, 2600)
  const headLow = head.toLowerCase()
  const nameRaw = String(origFileName || '')
  const nameLow = nameRaw.toLowerCase()
  const combinedLow = `${nameLow}\n${headLow}`

  // 1. Nhận diện mã cổ phiếu (3 ký tự IN HOA)
  let ticker = String(hints.tickerHint || '').toUpperCase().trim()
  if (!/^[A-Z0-9]{3}$/.test(ticker)) {
    ticker = ''
    const patterns = [
      /Mã(?:\s+chứng\s+khoán|\s+CK|\s+cổ\s+phiếu)?\s*[:\-\*]+\s*\**([A-Z0-9]{3})\b/i,
      /\((?:HOSE|HNX|UPCOM|UPCoM|Mã(?:\s+CK)?)[:\s]+([A-Z0-9]{3})\)/i,
      /[-–_]\s*([A-Z0-9]{3})(?:\.[a-z]+)?$/i,
      /^([A-Z0-9]{3})[_\-\s]/,
      /\b([A-Z]{3})\b(?=\s*[-–]\s*(?:BCTC|BCTN|Báo cáo))/i,
    ]
    for (const src of [nameRaw, head]) {
      for (const re of patterns) {
        const m = src.match(re)
        if (m && m[1]) {
          const cand = m[1].toUpperCase()
          if (/^[A-Z0-9]{3}$/.test(cand) && !DL_NON_TICKER.has(cand)) {
            ticker = cand
            break
          }
        }
      }
      if (ticker) break
    }
  }

  // 2. Nhận diện thư mục đích (nếu người dùng không ép cứng hoặc chọn AUTO)
  let targetSubdir = String(hints.targetSubdir || '').trim()
  if (!targetSubdir || targetSubdir.toUpperCase() === 'AUTO') {
    const isBctn = /báo cáo thường niên|bao cao thuong nien|\bbctn\b|annual report/.test(combinedLow)
    const isAgm = /đại hội đồng cổ đông|đhđcđ|dhdcd|\bagm\b|nghị quyết đại hội/.test(combinedLow)

    if (isBctn) {
      const yrM = combinedLow.match(/(?:thường niên|thuong nien|bctn|annual report)[^\d]{0,16}(202\d)/) ||
        combinedLow.match(/\b(202[4-9])\b/)
      const yr = yrM ? yrM[1] : '2025'
      targetSubdir = `BCTN_${yr}`
    } else if (isAgm) {
      const yrM = combinedLow.match(/\b(202[5-9])\b/)
      targetSubdir = `AGM_${yrM ? yrM[1] : '2026'}`
    } else if (/bán niên|ban nien|6 tháng đầu năm|giữa niên độ|30\/06\/202\d|30 tháng 0?6 năm 202\d/.test(combinedLow)) {
      const yrM = combinedLow.match(/(?:202[5-9])/)
      targetSubdir = `Ban_Nien_${yrM ? yrM[0] : '2026'}`
    } else if (/quý\s*(?:0?3|iii)\b|quy\s*0?3\b|\bq3[\s_\/\-]?202\d|30\/09\/202\d|30 tháng 0?9 năm 202\d/.test(combinedLow)) {
      const yrM = combinedLow.match(/(?:quý\s*(?:0?3|iii)|quy\s*0?3|q3|30\/09\/|tháng 0?9 năm)[^\d]{0,12}(202\d)/) ||
        combinedLow.match(/\b(202[5-9])\b/)
      targetSubdir = `Quy_3_${yrM ? yrM[1] : '2026'}`
    } else if (/quý\s*(?:0?4|iv)\b|quy\s*0?4\b|\bq4[\s_\/\-]?202\d/.test(combinedLow)) {
      const yrM = combinedLow.match(/\b(202[5-9])\b/)
      targetSubdir = `Quy_4_${yrM ? yrM[1] : '2026'}`
    } else if (/quý\s*(?:0?1|i)\b|quy\s*0?1\b|\bq1[\s_\/\-]?202\d|31\/03\/202\d/.test(combinedLow)) {
      const yrM = combinedLow.match(/\b(202[5-9])\b/)
      targetSubdir = `Quy_1_${yrM ? yrM[1] : '2027'}`
    } else if (/quý\s*(?:0?2|ii)\b|quy\s*0?2\b|\bq2[\s_\/\-]?202\d/.test(combinedLow)) {
      const yrM = combinedLow.match(/\b(202[5-9])\b/)
      targetSubdir = `Quy_2_${yrM ? yrM[1] : '2027'}`
    } else if (/năm tài chính kết thúc ngày 31\/12\/(202\d)|kiểm toán[^\n]{0,30}(202\d)|bctc[^\n]{0,25}(202\d)/.test(combinedLow)) {
      const yrM =
        combinedLow.match(/31\/12\/(202\d)/) ||
        combinedLow.match(/năm\s+(202\d)/) ||
        combinedLow.match(/\b(202[4-9])\b/)
      targetSubdir = `BCTC_${yrM ? yrM[1] : '2026'}`
    } else {
      targetSubdir = 'Quy_4_2026'
    }
  }

  // 3. Nhận diện phạm vi Hợp nhất (HN) / Công ty mẹ (me) / Độc lập ('')
  let scope = ''
  if (!/^bctn_|^agm_/i.test(targetSubdir)) {
    const scopeText = `${nameLow}\n${headLow.slice(0, 1400)}`
    if (/hợp nhất|hop nhat|_hn\b|consolidated/.test(scopeText)) {
      scope = 'HN'
    } else if (/báo cáo tài chính riêng|công ty mẹ|cong ty me|_me\b|separate financial/.test(scopeText)) {
      scope = 'me'
    }
  }

  const outFileName = ticker ? buildSuggestedMdFileName(ticker, targetSubdir, scope, content) : ''
  return { ticker, targetSubdir, scope, outFileName }
}

/**
 * Xử lý 1 file .md/.txt từ Downloads -> đổi tên chuẩn & chuyển thẳng vào ket_qua_trich_xuat/{targetSubdir}
 */
function processDownloadedFile(fullPath, hints = {}) {
  if (!fs.existsSync(fullPath)) throw new Error('File không còn tồn tại trong Downloads.')
  const origName = path.basename(fullPath)
  const raw = fs.readFileSync(fullPath, 'utf8')
  const cleanMd = stripScoringParamsBlock(raw).trim()
  if (cleanMd.length < 120) {
    throw new Error(`File "${origName}" quá ngắn (${cleanMd.length} ký tự), không giống báo cáo Markdown.`)
  }

  const meta = detectDownloadedReportMeta(origName, cleanMd, hints)
  if (!meta.ticker) {
    throw new Error(`Không nhận diện được mã cổ phiếu 3 ký tự trong "${origName}". Hãy gõ mã vào ô Auto trên hộp Studio rồi bấm "📥 Bắt Downloads"!`)
  }

  let outFileName = String(hints.fileName || meta.outFileName || '').trim()
  if (!outFileName.toLowerCase().endsWith('.md')) outFileName += '.md'

  const outDir = path.join(PATHS.pdfOutputRoot, meta.targetSubdir)
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, outFileName)
  fs.writeFileSync(outPath, cleanMd + '\n', 'utf8')
  mirrorExtractedMdToContent(meta.targetSubdir, outFileName, cleanMd)

  // Xóa file tạm trong Downloads sau khi đã chuyển an toàn vào thư mục đích
  try {
    fs.unlinkSync(fullPath)
  } catch {}

  const sizeKB = Math.round((Buffer.byteLength(cleanMd, 'utf8') / 1024) * 10) / 10
  const ev = {
    id: `dl_${Date.now()}`,
    origName,
    ticker: meta.ticker,
    fileName: outFileName,
    targetSubdir: meta.targetSubdir,
    outPath,
    sizeKB,
    savedAt: new Date().toISOString(),
  }
  lastAutoDownloadEvent = ev

  const qState = loadQueueState()
  qState.pdfSavedHistory.unshift({
    ticker: meta.ticker,
    fileName: outFileName,
    targetSubdir: meta.targetSubdir,
    outPath,
    sizeKB,
    movedCount: 0,
    source: 'downloads-auto',
    savedAt: ev.savedAt,
  })
  qState.pdfSavedHistory = qState.pdfSavedHistory.slice(0, 100)
  saveQueueState(qState)

  console.log(`[Downloads Auto] ${origName} -> ${meta.targetSubdir}\\${outFileName} (${sizeKB} KB)`)
  return ev
}

/**
 * Tìm file .md / .txt mới nhất trong thư mục Downloads (do người dùng vừa bấm tải từ Gemini Canvas)
 */
function findLatestCandidateInDownloads(maxAgeMs = 10 * 60 * 1000, requireAfterBoot = false) {
  if (!fs.existsSync(PATHS.downloadsDir)) return null
  const now = Date.now()
  let best = null
  try {
    for (const ent of fs.readdirSync(PATHS.downloadsDir, { withFileTypes: true })) {
      if (!ent.isFile()) continue
      const low = ent.name.toLowerCase()
      if (!low.endsWith('.md') && !low.endsWith('.txt')) continue
      if (low.includes('.crdownload') || low.startsWith('~$')) continue
      const fullPath = path.join(PATHS.downloadsDir, ent.name)
      let st
      try {
        st = fs.statSync(fullPath)
      } catch {
        continue
      }
      if (st.size < 300) continue
      if (requireAfterBoot && st.mtimeMs < downloadsStartTimeMs - 2000) continue
      if (now - st.mtimeMs > maxAgeMs) continue
      // Đảm bảo file đã ghi xong ổn định tối thiểu 700ms
      if (now - st.mtimeMs < 700) continue
      const key = `${ent.name}:${st.size}:${Math.floor(st.mtimeMs / 1000)}`
      if (requireAfterBoot && processedDownloadKeys.has(key)) continue
      if (!best || st.mtimeMs > best.mtimeMs) {
        best = { fullPath, name: ent.name, size: st.size, mtimeMs: st.mtimeMs, key }
      }
    }
  } catch {}
  return best
}

// Vòng lặp canh thư mục Downloads mỗi 1.5 giây (siêu nhẹ, chỉ bắt file .md/.txt báo cáo mới tải từ Gemini Canvas)
setInterval(() => {
  try {
    const qState = loadQueueState()
    if (qState.pdfConfig?.autoWatchDownloads === false) return
    const cand = findLatestCandidateInDownloads(5 * 60 * 1000, true)
    if (!cand) return

    // Kiểm tra nhanh xem có đúng file báo cáo BCTC/BCTN/AGM không (tránh bắt nhầm file .txt linh tinh!)
    const sample = fs.readFileSync(cand.fullPath, 'utf8').slice(0, 3000).toLowerCase()
    const looksLikeReport =
      cand.name.toLowerCase().endsWith('.md') ||
      /báo cáo tài chính|báo cáo thường niên|bảng cân đối kế toán|báo cáo kết quả hoạt động|thuyết minh báo cáo|mã chứng khoán|bctc|bctn/.test(sample)
    if (!looksLikeReport) {
      processedDownloadKeys.add(cand.key)
      return
    }

    processedDownloadKeys.add(cand.key)
    processDownloadedFile(cand.fullPath, {
      targetSubdir: qState.pdfConfig?.targetSubdir || 'AUTO',
    })
  } catch (err) {
    console.warn('[Downloads Auto] Bỏ qua file chưa rõ mã:', err?.message || err)
  }
}, 1500)

// ============================================================================
// HTTP Server
// ============================================================================

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  })
  res.end(JSON.stringify(body))
}

function readBodyJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 35 * 1024 * 1024) {
        reject(new Error('Payload quá lớn (>35MB)'))
        req.destroy()
      }
    })
    req.on('end', () => {
      if (!raw.trim()) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new Error('JSON không hợp lệ'))
      }
    })
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  // CORS & Chrome Private Network Access preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
    })
    res.end()
    return
  }

  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`)
  const pathname = urlObj.pathname

  try {
    // 1. Studio Dashboard HTML
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = fs.readFileSync(PATHS.studioHtml, 'utf8')
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(html)
      return
    }

    // 2. Health / Status
    if (req.method === 'GET' && pathname === '/api/status') {
      const { list } = scanAvailableTickers()
      const qState = loadQueueState()
      const unscored = list.filter((x) => !x.alreadyScored)
      const richUnscored = unscored.filter((x) => (x.hasBctc2026 || x.hasQ4 || x.hasQ3) && x.fileCount >= 3)
      const q4Count = list.filter((x) => x.hasQ4 || x.hasBctc2026).length
      const bctc2026Count = list.filter((x) => x.hasBctc2026).length
      const needsQ4RescoreCount = list.filter((x) => x.needsQ4Rescore).length
      sendJson(res, 200, {
        ok: true,
        port: PORT,
        totalWithData: list.length,
        scoredCount: list.filter((x) => x.alreadyScored).length,
        unscoredCount: unscored.length,
        richUnscoredCount: richUnscored.length,
        q4Count,
        bctc2026Count,
        needsQ4RescoreCount,
        customQueue: qState.customQueue,
        inProgress: qState.inProgress,
        pendingDeploy: qState.pendingDeploy,
        savedHistory: qState.savedHistory.slice(0, 30),
        appendJsonInstruction: Boolean(qState.appendJsonInstruction),
        driveDirExists: fs.existsSync(PATHS.driveDir),
        bundlesDir: PATHS.bundlesDir,
        activeEventJob: activeEventJob
          ? {
              id: activeEventJob.id,
              ticker: activeEventJob.ticker,
              slug: activeEventJob.slug,
              eventType: activeEventJob.eventType,
              title: activeEventJob.title,
              priceAtEvent: activeEventJob.priceAtEvent,
              attachmentCount: activeEventJob.attachments.length,
              createdAt: activeEventJob.createdAt,
            }
          : null,
        pdfSummary: (() => {
          const qSt = loadQueueState()
          return {
            sourceSubdir: qSt.pdfConfig.sourceSubdir,
            targetSubdir: qSt.pdfConfig.targetSubdir || 'AUTO',
            autoWatchDownloads: qSt.pdfConfig.autoWatchDownloads !== false,
            downloadsDir: PATHS.downloadsDir,
            lastAutoDownload: lastAutoDownloadEvent,
            savedCount: (qSt.pdfSavedHistory || []).length,
          }
        })(),
      })
      return
    }

    // 2b. Danh sách mã đã chấm (cho tab Cập nhật tin mới)
    if (req.method === 'GET' && pathname === '/api/scored-tickers') {
      sendJson(res, 200, { ok: true, items: listScoredPrimaryReports() })
      return
    }

    // 2c. Event Re-Scoring APIs
    if (req.method === 'POST' && pathname === '/api/event/prepare') {
      const body = await readBodyJson(req)
      const job = await prepareEventUpdateJob(body)
      sendJson(res, 200, {
        ok: true,
        job: {
          ...job,
          // Tránh trả lại base64 nặng cho Studio UI nếu không yêu cầu; Extension gọi /api/event/active
          attachments: job.attachments.map(({ name, mimeType, sizeKB }) => ({ name, mimeType, sizeKB })),
        },
      })
      return
    }

    if (req.method === 'GET' && pathname === '/api/event/active') {
      sendJson(res, 200, { ok: true, job: activeEventJob })
      return
    }

    if (req.method === 'POST' && pathname === '/api/event/clear-active') {
      activeEventJob = null
      sendJson(res, 200, { ok: true })
      return
    }

    if (req.method === 'POST' && pathname === '/api/event/preview') {
      const body = await readBodyJson(req)
      const scoredList = listScoredPrimaryReports()
      const target =
        scoredList.find((x) => body.slug && x.slug === body.slug) ||
        scoredList.find((x) => body.ticker && x.ticker === String(body.ticker).toUpperCase().trim()) ||
        (activeEventJob ? scoredList.find((x) => x.slug === activeEventJob.slug) : null)
      if (!target) {
        sendJson(res, 404, { ok: false, error: 'Không tìm thấy mã cổ phiếu đã chấm!' })
        return
      }
      const refPrice = normalizePriceK(body.priceAtEvent) ?? target.livePrice ?? target.params.basePrice
      const parsed = parseEventUpdateResponse(body.markdown || '', target.params, refPrice)
      sendJson(res, 200, { ok: true, ticker: target.ticker, slug: target.slug, ...parsed })
      return
    }

    if (req.method === 'POST' && pathname === '/api/event/apply') {
      const body = await readBodyJson(req)
      const result = await applyEventUpdatePipeline(body)
      sendJson(res, 200, result)
      return
    }

    // 2d. Nối đoạn bôi đen hoặc câu trả lời Hỏi–Đáp vào cuối file nghiên cứu gốc (.md + Word Drive)
    if (req.method === 'POST' && pathname === '/api/append-section') {
      const body = await readBodyJson(req)
      const result = await appendSectionToReport(body)
      sendJson(res, 200, result)
      return
    }

    // 2e. PDF -> Markdown Extraction APIs (D:\hoc\lap trinh\tai-lieu-BCTC)
    if (req.method === 'GET' && pathname === '/api/pdf/scan') {
      const src = urlObj.searchParams.has('sourceSubdir') ? urlObj.searchParams.get('sourceSubdir') : undefined
      const tgt = urlObj.searchParams.get('targetSubdir') || undefined
      sendJson(res, 200, { ok: true, ...scanPdfJobs(src, tgt) })
      return
    }

    if (req.method === 'POST' && pathname === '/api/pdf/config') {
      const body = await readBodyJson(req)
      const qState = loadQueueState()
      if (body.sourceSubdir !== undefined) qState.pdfConfig.sourceSubdir = String(body.sourceSubdir)
      if (body.targetSubdir) qState.pdfConfig.targetSubdir = String(body.targetSubdir).trim()
      if (body.promptPreset) qState.pdfConfig.promptPreset = String(body.promptPreset)
      if (body.customPrompt !== undefined) qState.pdfConfig.customPrompt = String(body.customPrompt)
      if (typeof body.moveToDone === 'boolean') qState.pdfConfig.moveToDone = body.moveToDone
      if (typeof body.autoWatchDownloads === 'boolean') qState.pdfConfig.autoWatchDownloads = body.autoWatchDownloads
      if (body.clearInProgress) qState.pdfInProgress = {}
      saveQueueState(qState)
      sendJson(res, 200, { ok: true, config: qState.pdfConfig })
      return
    }

    if (req.method === 'GET' && pathname === '/api/pdf/prompts') {
      const qState = loadQueueState()
      sendJson(res, 200, {
        ok: true,
        prompts: PDF_PROMPT_PRESETS,
        config: qState.pdfConfig,
        targetSubdirs: ['AUTO', ...listPdfTargetSubdirs()],
        downloadsDir: PATHS.downloadsDir,
        lastAutoDownload: lastAutoDownloadEvent,
      })
      return
    }

    if (req.method === 'POST' && pathname === '/api/pdf/grab-download') {
      const body = await readBodyJson(req)
      const cand = findLatestCandidateInDownloads(30 * 60 * 1000, false)
      if (!cand) {
        sendJson(res, 404, {
          ok: false,
          error: `Không thấy file .md/.txt nào mới tải trong "${PATHS.downloadsDir}" (30 phút gần nhất). Hãy bấm Xuất/Tải xuống trên Gemini Canvas trước!`,
        })
        return
      }
      const qState = loadQueueState()
      const ev = processDownloadedFile(cand.fullPath, {
        tickerHint: body.ticker || '',
        targetSubdir: body.targetSubdir || qState.pdfConfig?.targetSubdir || 'AUTO',
        fileName: body.fileName || '',
      })
      sendJson(res, 200, { ok: true, ...ev })
      return
    }

    if (req.method === 'POST' && pathname === '/api/pdf/next') {
      const body = await readBodyJson(req)
      const result = claimPdfJob(body)
      sendJson(res, 200, result)
      return
    }

    if (req.method === 'POST' && pathname === '/api/pdf/save-md') {
      const body = await readBodyJson(req)
      const result = saveExtractedPdfMarkdown(body)
      sendJson(res, 200, result)
      return
    }

    // 2f. Paid Gemini API Budget Status & Pipeline Runner (Gói $300 / $10)
    if (req.method === 'GET' && pathname === '/api/budget') {
      const ledger = loadJsonSafe(PATHS.budgetLedgerJson, null)
      const envLocalPath = path.join(ROOT_DIR, '.env.local')
      let hasPaidKey = false
      let hasMonthlyKey = false
      let hasDefaultKey = false
      if (fs.existsSync(envLocalPath)) {
        try {
          const envTxt = fs.readFileSync(envLocalPath, 'utf8')
          hasPaidKey = /^GEMINI_PAID_API_KEY=\S+/m.test(envTxt)
          hasMonthlyKey = /^GEMINI_MONTHLY_API_KEY=\S+/m.test(envTxt)
          hasDefaultKey = /^GEMINI_API_KEY=\S+/m.test(envTxt)
        } catch {}
      }
      const vnMonth = formatTodayVn().iso.slice(0, 7)
      const c300 = ledger?.profiles?.credit300 || { totalUsd: 0, capUsd: 280, totalCalls: 0 }
      const m10Prof = ledger?.profiles?.monthly10 || { capUsd: 9, byMonth: {} }
      const m10Cur = m10Prof.byMonth?.[vnMonth] || { totalUsd: 0, totalCalls: 0 }
      sendJson(res, 200, {
        ok: true,
        month: vnMonth,
        keysConfigured: { hasPaidKey, hasMonthlyKey, hasDefaultKey },
        credit300: {
          spentUsd: Number(c300.totalUsd || 0),
          capUsd: Number(c300.capUsd || 280),
          calls: Number(c300.totalCalls || 0),
        },
        monthly10: {
          spentUsd: Number(m10Cur.totalUsd || 0),
          capUsd: Number(m10Prof.capUsd || 9),
          calls: Number(m10Cur.totalCalls || 0),
        },
        recentCalls: Array.isArray(ledger?.recentCalls) ? ledger.recentCalls.slice(0, 15) : [],
        updatedAt: ledger?.updatedAt || null,
      })
      return
    }

    if (req.method === 'POST' && pathname === '/api/pdf/run-paid-pipeline') {
      const body = await readBodyJson(req)
      const qState = loadQueueState()
      const profile = body.profile === 'monthly10' ? 'monthly10' : 'credit300'
      const rawTarget = String(body.targetSubdir || qState.pdfConfig?.targetSubdir || 'Quy_4_2026').trim()
      const target = rawTarget.toUpperCase() === 'AUTO' || !/^[A-Za-z0-9_-]{2,40}$/.test(rawTarget) ? 'Quy_4_2026' : rawTarget
      const sourceSubdir = String(body.sourceSubdir ?? qState.pdfConfig?.sourceSubdir ?? '').trim()
      const ticker = String(body.ticker || '').toUpperCase().replace(/[^A-Z0-9,\s]/g, '').trim()
      const workers = Math.max(1, Math.min(4, Number(body.workers || 2)))

      const pyArgs = [PATHS.paidPipelinePy, '--profile', profile, '--target', target, '--workers', String(workers)]
      if (sourceSubdir && !sourceSubdir.includes('..') && !path.isAbsolute(sourceSubdir)) {
        pyArgs.push('--source-subdir', sourceSubdir)
      }
      if (ticker) pyArgs.push('--ticker', ticker)
      if (body.dryRun) pyArgs.push('--dry-run')
      if (body.forcePro) pyArgs.push('--force-pro')
      if (body.keepPdf) pyArgs.push('--keep-pdf')
      if (body.overwrite) pyArgs.push('--overwrite')
      if (body.syncR2) pyArgs.push('--sync-r2')

      try {
        const resPy = await execFileAsync('python', pyArgs, {
          cwd: ROOT_DIR,
          timeout: body.dryRun ? 45000 : 10 * 60 * 1000,
          maxBuffer: 10 * 1024 * 1024,
        })
        sendJson(res, 200, {
          ok: true,
          dryRun: Boolean(body.dryRun),
          logs: `${resPy.stdout || ''}${resPy.stderr ? '\n' + resPy.stderr : ''}`.trim(),
        })
      } catch (pyErr) {
        const combinedLogs = `${pyErr?.stdout || ''}\n${pyErr?.stderr || ''}\n${pyErr?.message || ''}`.trim()
        sendJson(res, 500, {
          ok: false,
          error: 'Pipeline dừng hoặc có lỗi — xem chi tiết trong log.',
          logs: combinedLogs,
        })
      }
      return
    }

    // 3. List all tickers with metadata
    if (req.method === 'GET' && pathname === '/api/tickers') {
      const { list } = scanAvailableTickers()
      const qState = loadQueueState()
      sendJson(res, 200, {
        ok: true,
        tickers: list,
        customQueue: qState.customQueue,
        pendingDeploy: qState.pendingDeploy,
      })
      return
    }

    // 4. Build single merged bundle + live price for a specific ticker
    const bundleMatch = pathname.match(/^\/api\/bundle\/([A-Za-z0-9]{3})$/)
    if (req.method === 'GET' && bundleMatch) {
      const ticker = bundleMatch[1].toUpperCase()
      const qState = loadQueueState()
      const includeBctc2025 = urlObj.searchParams.get('includeBctc2025') === '1'
      const appendJson =
        urlObj.searchParams.get('appendJson') != null
          ? urlObj.searchParams.get('appendJson') === '1'
          : Boolean(qState.appendJsonInstruction)
      const claim = urlObj.searchParams.get('claim') !== '0'

      const bundle = await buildTickerBundle(ticker, { includeBctc2025, appendJsonInstruction: appendJson })
      if (claim) {
        qState.inProgress[ticker] = new Date().toISOString()
        saveQueueState(qState)
      }
      sendJson(res, 200, { ok: true, ...bundle })
      return
    }

    // 5. Pop next ticker from queue (for parallel Gemini tabs!)
    if (req.method === 'POST' && pathname === '/api/queue/next') {
      const body = await readBodyJson(req)
      const { list } = scanAvailableTickers()
      const qState = loadQueueState()
      const appendJson =
        body.appendJson != null ? Boolean(body.appendJson) : Boolean(qState.appendJsonInstruction)

      let nextTicker = null
      // Ưu tiên danh sách tùy chọn người dùng dán vào trước
      if (qState.customQueue.length > 0) {
        const bySym = new Map(list.map((x) => [x.ticker, x]))
        for (const t of qState.customQueue) {
          const item = bySym.get(t)
          if (item && !item.inProgress) {
            nextTicker = t
            break
          }
        }
      }
      // Nếu không có danh sách tùy chọn -> ưu tiên mã có BCTC Q4/2026 hoặc BCTC 2026 mới chưa chấm lại!
      if (!nextTicker) {
        const q4RescoreCandidates = list.filter((x) => x.needsQ4Rescore && !x.inProgress)
        if (q4RescoreCandidates.length > 0) {
          q4RescoreCandidates.sort(
            (a, b) =>
              Number(b.alreadyScored) - Number(a.alreadyScored) ||
              Number(b.hasBctc2026) - Number(a.hasBctc2026) ||
              b.fileCount - a.fileCount ||
              a.ticker.localeCompare(b.ticker)
          )
          nextTicker = q4RescoreCandidates[0].ticker
        }
      }
      // Fallback: lấy tự động mã chưa chấm có Q4/Q3 & >= 3 file
      if (!nextTicker) {
        const candidates = list.filter((x) => !x.alreadyScored && !x.inProgress && (x.hasQ4 || x.hasQ3) && x.fileCount >= 3)
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.fileCount - a.fileCount || a.ticker.localeCompare(b.ticker))
          nextTicker = candidates[0].ticker
        } else {
          const anyUnscored = list.find((x) => !x.alreadyScored && !x.inProgress)
          nextTicker = anyUnscored?.ticker || null
        }
      }

      if (!nextTicker) {
        sendJson(res, 404, { ok: false, error: 'Đã hết mã chưa chấm trong hàng đợi!' })
        return
      }

      const bundle = await buildTickerBundle(nextTicker, { appendJsonInstruction: appendJson })
      qState.inProgress[nextTicker] = new Date().toISOString()
      saveQueueState(qState)

      sendJson(res, 200, { ok: true, ...bundle })
      return
    }

    // 6. Update custom queue or settings
    if (req.method === 'POST' && pathname === '/api/queue/update') {
      const body = await readBodyJson(req)
      const qState = loadQueueState()
      if (Array.isArray(body.customQueue)) {
        const clean = [...new Set(body.customQueue.map((s) => String(s).toUpperCase().trim()).filter((s) => /^[A-Z0-9]{3}$/.test(s)))]
        qState.customQueue = clean
      }
      if (body.clearInProgress) {
        qState.inProgress = {}
      }
      if (typeof body.releaseTicker === 'string') {
        delete qState.inProgress[body.releaseTicker.toUpperCase().trim()]
      }
      if (typeof body.appendJsonInstruction === 'boolean') {
        qState.appendJsonInstruction = body.appendJsonInstruction
      }
      saveQueueState(qState)
      sendJson(res, 200, { ok: true, state: qState })
      return
    }

    // 7. Parse & preview report before saving
    if (req.method === 'POST' && pathname === '/api/parse-preview') {
      const body = await readBodyJson(req)
      const parsed = parseGeminiReport(body.markdown || '', {
        tickerHint: body.tickerHint || '',
        priceHint: body.priceHint ?? null,
      })
      sendJson(res, 200, { ok: true, ...parsed })
      return
    }

    // 8. Save report 1-Click (.md + .docx Drive + snapshot + scoring_params)
    if (req.method === 'POST' && pathname === '/api/save-report') {
      const body = await readBodyJson(req)
      const result = await saveReportPipeline(body)
      sendJson(res, 200, result)
      return
    }

    // 9. Publish to Web (Cloudflare R2 + Git Commit + Git Push -> Vercel)
    if (req.method === 'POST' && pathname === '/api/publish') {
      const result = await publishToWeb()
      sendJson(res, 200, result)
      return
    }

    sendJson(res, 404, { ok: false, error: 'Endpoint không tồn tại' })
  } catch (err) {
    console.error('[Studio Error]', err)
    sendJson(res, 500, { ok: false, error: err?.message || String(err) })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log('======================================================================')
  console.log(`🚀 GEMINI SCORING STUDIO đang chạy tại: http://localhost:${PORT}`)
  console.log(`📂 Thư mục gom file 1-Click: ${PATHS.bundlesDir}`)
  console.log(`☁️  Thư mục Google Drive (.docx): ${PATHS.driveDir}`)
  console.log('🔌 Sẵn sàng kết nối với Chrome Extension trên https://gemini.google.com')
  console.log('======================================================================')
})
