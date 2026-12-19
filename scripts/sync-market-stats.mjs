#!/usr/bin/env node
/**
 * scripts/sync-market-stats.mjs
 *
 * Đồng bộ tự động 3 bộ dữ liệu trọng yếu cho tab /thi-truong (kiến trúc VPS atomic write):
 *   1. data/pe_pb_vnindex.json        — Lịch sử P/E & P/B VN-Index từ 2005 đến phiên gần nhất (lịch tuần)
 *   2. data/ctck_margin_lending.json  — Dư nợ Margin, VCSH, Cổ phiếu/Trái phiếu & Dư địa 41 CTCK theo quý (lịch quý)
 *   3. data/brokerage_share_hose.json — Thị phần môi giới Top 10 sàn HOSE theo quý (lịch quý)
 *
 * Cách dùng:
 *   node scripts/sync-market-stats.mjs                # Đồng bộ cả 3 bộ dữ liệu (--mode=all)
 *   node scripts/sync-market-stats.mjs --mode=pe-pb   # Chỉ cập nhật P/E & P/B VN-Index (hàng tuần)
 *   node scripts/sync-market-stats.mjs --mode=ctck    # Chỉ cập nhật Margin CTCK & Thị phần HOSE (hàng quý)
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT_DIR, 'data')

const PE_PB_PATH = path.join(DATA_DIR, 'pe_pb_vnindex.json')
const INDUSTRY_PE_PB_PATH = path.join(DATA_DIR, 'industry', 'pe-pb.json')
const CTCK_MARGIN_PATH = path.join(DATA_DIR, 'ctck_margin_lending.json')
const BROKERAGE_SHARE_PATH = path.join(DATA_DIR, 'brokerage_share_hose.json')

const CIPHER_KEY = Buffer.from(
  'fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5',
  'hex',
)
const RTZ1_MAGIC = [82, 84, 90, 49] // 'RTZ1'

function atomicWriteJson(filePath, data, pretty = false) {
  const dir = path.dirname(filePath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`
  const content = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)
  fs.writeFileSync(tmpPath, content, 'utf-8')
  fs.renameSync(tmpPath, filePath)
}

function readJsonSafe(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    }
  } catch {}
  return null
}

async function fetchRuatichsanEncrypted(endpointPath) {
  const url = `https://api.ruatichsan.com/api/v1/data/public/${endpointPath}`
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      Origin: 'https://ruatichsan.com',
      Referer: 'https://ruatichsan.com/',
      Accept: '*/*',
    },
    signal: AbortSignal.timeout(20_000),
  })

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} từ ${url}`)
  }

  const rawBuf = Buffer.from(await res.arrayBuffer())
  if (res.headers.get('X-Encrypted') !== '1') {
    return JSON.parse(rawBuf.toString('utf-8'))
  }

  const iv = rawBuf.subarray(0, 12)
  const tag = rawBuf.subarray(rawBuf.length - 16)
  const ciphertext = rawBuf.subarray(12, rawBuf.length - 16)

  const decipher = crypto.createDecipheriv('aes-256-gcm', CIPHER_KEY, iv)
  decipher.setAuthTag(tag)
  let decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])

  if (
    decrypted.length >= 4 &&
    RTZ1_MAGIC.every((b, idx) => decrypted[idx] === b)
  ) {
    decrypted = zlib.gunzipSync(decrypted.subarray(4))
  }

  return JSON.parse(decrypted.toString('utf-8'))
}

// ============================================================================
// 1. ĐỒNG BỘ P/E & P/B VN-INDEX (data/pe_pb_vnindex.json)
// ============================================================================
async function syncPePbVnIndex() {
  console.log('\n📈 [1/3] Đang đồng bộ Lịch sử P/E & P/B VN-Index...')
  const existing = readJsonSafe(PE_PB_PATH)
  const prevCount = existing?.tradingDates?.length || 0
  const prevLast = existing?.tradingDates?.[prevCount - 1] || 'N/A'

  const parsed = await fetchRuatichsanEncrypted('pe-pb')
  if (
    !parsed ||
    !Array.isArray(parsed.tradingDates) ||
    !Array.isArray(parsed.PER) ||
    !Array.isArray(parsed.PBR) ||
    parsed.tradingDates.length < 1000 ||
    parsed.PER.length !== parsed.tradingDates.length ||
    parsed.PBR.length !== parsed.tradingDates.length
  ) {
    throw new Error('Dữ liệu pe-pb trả về không đúng cấu trúc chuẩn.')
  }

  if (prevCount > 0 && parsed.tradingDates.length < prevCount) {
    throw new Error(
      `Dữ liệu pe-pb mới (${parsed.tradingDates.length}) ít hơn bản hiện tại (${prevCount}) — hủy ghi để bảo vệ dữ liệu.`,
    )
  }

  atomicWriteJson(PE_PB_PATH, parsed, false)
  // Đồng bộ luôn bản sao trong data/industry/pe-pb.json nếu thư mục tồn tại
  if (fs.existsSync(path.dirname(INDUSTRY_PE_PB_PATH))) {
    atomicWriteJson(INDUSTRY_PE_PB_PATH, parsed, false)
  }

  const newLast = parsed.tradingDates[parsed.tradingDates.length - 1]
  const lastPe = parsed.PER[parsed.PER.length - 1]
  const lastPb = parsed.PBR[parsed.PBR.length - 1]
  console.log(
    `   ✅ Đã cập nhật data/pe_pb_vnindex.json: ${prevCount} (${prevLast}) ➔ ${parsed.tradingDates.length} phiên (${newLast} | P/E=${lastPe}, P/B=${lastPb})`,
  )
}

// ============================================================================
// 2. ĐỒNG BỘ MARGIN & VCSH 41 CTCK (data/ctck_margin_lending.json)
// ============================================================================
function dateToQuarterPeriod(dateStr) {
  const [y, m] = String(dateStr).split('-').map(Number)
  if (!y || !m) return null
  const q = Math.ceil(m / 3)
  return `${y}-Q${q}`
}

function round2(n) {
  return Math.round(n * 100) / 100
}

function findCdktValueBn(cdktRows, idx, keywords) {
  for (const kw of keywords) {
    const exact = cdktRows.find(
      (r) => typeof r?.[0] === 'string' && r[0].trim().toLowerCase() === kw,
    )
    if (exact && exact[3 + idx] != null && !Number.isNaN(Number(exact[3 + idx]))) {
      return Number(exact[3 + idx]) / 1e9
    }
  }
  return 0
}

/**
 * Fallback nội bộ: tính trực tiếp Margin/VCSH/FVTPL/Trái phiếu từ financial_statements.db
 * nếu nguồn API chính tạm gián đoạn.
 */
function buildCtckMarginFromLocalDb(existing) {
  const dbPath = path.join(DATA_DIR, 'financial_statements.db')
  if (!fs.existsSync(dbPath) || !existing?.ctck_symbols?.length) {
    return null
  }

  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    const stmt = db.prepare(
      'SELECT fiscal_dates, cdkt FROM financial_statements WHERE symbol = ? AND period_type = ?',
    )
    const periodSet = new Set()
    const companies = []

    for (const symbol of existing.ctck_symbols) {
      const row = stmt.get(symbol, 'quarter')
      if (!row) continue
      const dates = JSON.parse(row.fiscal_dates)
      const cdkt = JSON.parse(row.cdkt)
      const periods = []

      for (let i = 0; i < dates.length; i++) {
        const period = dateToQuarterPeriod(dates[i])
        if (!period || period < '2018-Q1') continue
        const marginDebt = round2(findCdktValueBn(cdkt, i, ['các khoản cho vay']))
        const vcsh = round2(findCdktValueBn(cdkt, i, ['vốn chủ sở hữu']))
        if (vcsh <= 0 && marginDebt <= 0) continue

        const coPhieu = round2(
          findCdktValueBn(cdkt, i, ['các tài sản tài chính ghi nhận thông qua lãi lỗ']),
        )
        const htm = findCdktValueBn(cdkt, i, ['đầu tư nắm giữ đến ngày đáo hạn'])
        const afs = findCdktValueBn(cdkt, i, ['các khoản tài chính sẵn sàng để bán'])
        const traiPhieu = round2(htm + afs)
        const duDia = round2(2 * vcsh - marginDebt)
        const marginVcshPct = vcsh > 0 ? round2((marginDebt / vcsh) * 100) : 0

        periodSet.add(period)
        periods.push({
          period,
          margin_debt: marginDebt,
          vcsh,
          co_phieu: coPhieu,
          trai_phieu: traiPhieu,
          du_dia: duDia,
          margin_vcsh_pct: marginVcshPct,
        })
      }

      if (periods.length > 0) {
        companies.push({ symbol, periods })
      }
    }

    const quarters = Array.from(periodSet).sort()
    const market_summary = []
    const top10_by_period = []

    for (const q of quarters) {
      let marginSum = 0
      let vcshSum = 0
      let cpSum = 0
      let tpSum = 0
      let reported = 0
      const list = []

      for (const comp of companies) {
        const p = comp.periods.find((x) => x.period === q)
        if (!p) continue
        reported++
        marginSum += p.margin_debt
        vcshSum += p.vcsh
        cpSum += p.co_phieu
        tpSum += p.trai_phieu
        list.push({ symbol: comp.symbol, margin_debt_bn: p.margin_debt })
      }

      if (reported < 10) continue
      const marginBn = round2(marginSum)
      const vcshBn = round2(vcshSum)
      const duDiaBn = round2(2 * vcshBn - marginBn)
      market_summary.push({
        period: q,
        margin_debt_bn: marginBn,
        vcsh_bn: vcshBn,
        co_phieu_bn: round2(cpSum),
        trai_phieu_bn: round2(tpSum),
        du_dia_bn: duDiaBn,
        margin_vcsh_pct: vcshBn > 0 ? round2((marginBn / vcshBn) * 100) : 0,
        ctck_reported: reported,
      })

      list.sort((a, b) => b.margin_debt_bn - a.margin_debt_bn)
      top10_by_period.push({
        period: q,
        companies: list.slice(0, 10).map((item) => ({
          symbol: item.symbol,
          margin_debt_bn: item.margin_debt_bn,
          market_share_pct: marginBn > 0 ? round2((item.margin_debt_bn / marginBn) * 100) : 0,
        })),
        total_bn: marginBn,
      })
    }

    const validQuarters = market_summary.map((s) => s.period)
    return {
      generated_at: new Date().toISOString(),
      source: 'local financial_statements.db (CDKT quarterly fallback)',
      ctck_symbols: existing.ctck_symbols,
      quarters: validQuarters,
      market_summary,
      companies,
      top10_by_period,
    }
  } finally {
    db.close()
  }
}

async function syncCtckMarginLending() {
  console.log('\n🏦 [2/3] Đang đồng bộ Dư nợ Margin & VCSH 41 CTCK...')
  const existing = readJsonSafe(CTCK_MARGIN_PATH)
  const prevLastQ = existing?.quarters?.[existing.quarters.length - 1] || 'N/A'

  let payload = null
  let sourceLabel = 'api.ruatichsan.com/margin-lending'

  try {
    const remote = await fetchRuatichsanEncrypted('margin-lending')
    if (
      remote &&
      Array.isArray(remote.quarters) &&
      remote.quarters.length >= 20 &&
      Array.isArray(remote.market_summary) &&
      Array.isArray(remote.companies) &&
      remote.companies.length >= 30
    ) {
      payload = remote
    }
  } catch (err) {
    console.warn(`   ⚠️ Nguồn chính margin-lending tạm lỗi (${err.message}), chuyển sang tính từ financial_statements.db...`)
  }

  if (!payload) {
    payload = buildCtckMarginFromLocalDb(existing)
    sourceLabel = 'local financial_statements.db'
  }

  if (!payload || !Array.isArray(payload.quarters) || payload.quarters.length < 20) {
    throw new Error('Không thể lấy dữ liệu Margin CTCK từ cả nguồn chính lẫn DB nội bộ.')
  }

  if (existing?.quarters?.length && payload.quarters.length < existing.quarters.length) {
    throw new Error(
      `Dữ liệu Margin mới (${payload.quarters.length} quý) ít hơn bản hiện tại (${existing.quarters.length} quý) — hủy ghi.`,
    )
  }

  atomicWriteJson(CTCK_MARGIN_PATH, payload, true)
  const newLastQ = payload.quarters[payload.quarters.length - 1]
  const latestSummary = payload.market_summary[payload.market_summary.length - 1]
  console.log(
    `   ✅ Đã cập nhật data/ctck_margin_lending.json (${sourceLabel}): ${prevLastQ} ➔ ${newLastQ} | Tổng Margin: ${Math.round(latestSummary?.margin_debt_bn || 0).toLocaleString('vi-VN')} tỷ (${latestSummary?.ctck_reported || 0} CTCK)`,
  )
}

// ============================================================================
// 3. ĐỒNG BỘ THỊ PHẦN MÔI GIỚI HOSE TOP 10 (data/brokerage_share_hose.json)
// ============================================================================
async function syncBrokerageShareHose() {
  console.log('\n🏆 [3/3] Đang đồng bộ Thị phần Môi giới Cổ phiếu sàn HOSE...')
  const existing = readJsonSafe(BROKERAGE_SHARE_PATH)
  const existingSorted = (existing?.data || [])
    .slice()
    .sort((a, b) => a.year - b.year || a.quarter - b.quarter)
  const prevLatest = existingSorted[existingSorted.length - 1]
  const prevLabel = prevLatest ? `Q${prevLatest.quarter}/${prevLatest.year}` : 'N/A'

  const qs = new URLSearchParams({
    code: '10',
    device_id: 'web1773971cqa9tfqibbvmfx1ejwxx8goumjmkz70w879895',
    device_name: 'INVALID',
    device_model: 'Web',
    network_carrier: 'INVALID',
    connection_type: 'INVALID',
    os: 'Chrome',
    os_version: '120.0.0.0',
    access_token: 'INVALID',
    push_token: 'INVALID',
    locale: 'vi',
  })

  const url = `https://api-finance-t19.24hmoney.vn/v1/ios/indices/brokerage-report-current-top?${qs}`
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15_000),
  })

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} từ 24hMoney brokerage-report-current-top`)
  }

  const json = await res.json()
  const payload = json?.data || json

  if (
    !payload ||
    !Array.isArray(payload.broker) ||
    payload.broker.length < 5 ||
    !Array.isArray(payload.data) ||
    payload.data.length < 10
  ) {
    throw new Error('Dữ liệu thị phần môi giới HOSE trả về không đúng cấu trúc.')
  }

  if (existingSorted.length > 0 && payload.data.length < existingSorted.length) {
    throw new Error(
      `Dữ liệu thị phần mới (${payload.data.length} quý) ít hơn bản hiện tại (${existingSorted.length} quý) — hủy ghi.`,
    )
  }

  atomicWriteJson(BROKERAGE_SHARE_PATH, payload, true)

  const newSorted = payload.data
    .slice()
    .sort((a, b) => a.year - b.year || a.quarter - b.quarter)
  const newLatest = newSorted[newSorted.length - 1]
  const newLabel = newLatest ? `Q${newLatest.quarter}/${newLatest.year}` : 'N/A'
  console.log(
    `   ✅ Đã cập nhật data/brokerage_share_hose.json: ${prevLabel} ➔ ${newLabel} (${payload.data.length} quý, ${payload.broker.length} CTCK Top 10)`,
  )
}

async function main() {
  const modeArg = process.argv.find((a) => a.startsWith('--mode='))
  const mode = (modeArg ? modeArg.split('=')[1] : 'all').toLowerCase()
  const startedAt = Date.now()

  console.log(`🚀 [sync-market-stats] Bắt đầu đồng bộ (mode=${mode})...`)
  let failed = 0

  if (mode === 'all' || mode === 'pe-pb') {
    try {
      await syncPePbVnIndex()
    } catch (err) {
      failed++
      console.error('   ❌ Lỗi đồng bộ P/E & P/B VN-Index:', err.message)
    }
  }

  if (mode === 'all' || mode === 'ctck') {
    try {
      await syncCtckMarginLending()
    } catch (err) {
      failed++
      console.error('   ❌ Lỗi đồng bộ Margin CTCK:', err.message)
    }

    try {
      await syncBrokerageShareHose()
    } catch (err) {
      failed++
      console.error('   ❌ Lỗi đồng bộ Thị phần Môi giới HOSE:', err.message)
    }
  }

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2)
  if (failed > 0) {
    console.error(`\n⚠️ [sync-market-stats] Hoàn tất với ${failed} lỗi trong ${elapsed}s.`)
    process.exit(1)
  }

  console.log(`\n🎉 [sync-market-stats] Hoàn tất đồng bộ thành công trong ${elapsed}s!`)
}

main().catch((err) => {
  console.error('❌ [sync-market-stats] Fatal error:', err)
  process.exit(1)
})
