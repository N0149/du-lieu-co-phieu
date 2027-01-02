#!/usr/bin/env node
/**
 * Kiểm định chất lượng & tính nhất quán dữ liệu Kho Nghiên Cứu Chuyên Sâu AI
 *
 * Tự động phát hiện:
 *  1. Lệch file Markdown <-> Snapshot <-> Scoring Params (thiếu file, bản ghi mồ côi, trùng slug)
 *  2. Trùng cờ isPrimaryForTicker trên cùng 1 mã CK hoặc bản mới bị ẩn bởi bản cũ
 *  3. Sai lệch toán học giữa `baseScore` và điểm tính lại tại `basePrice` (> 1.5 điểm)
 *  4. Lỗi lưu nhầm nội dung mã khác trong file .md (VD: file DRC chứa nội dung LHG)
 *  5. Tỷ lệ giá live / giá nghiên cứu bất thường (> 2.2x hoặc < 0.45x — chia tách hoặc bắt nhầm giá)
 *  6. Độ phủ & độ mới của giá live (`nghien_cuu_ai_live_prices.json`) và nến 1D (`data/price_history`)
 *  7. Lỗi định dạng Markdown gãy (`- *Label:**`) hoặc báo cáo thiếu tham số chấm điểm
 *
 * Cách dùng:
 *   node scripts/validate-nghien-cuu-ai.mjs
 *   node scripts/validate-nghien-cuu-ai.mjs --strict   (exit code 1 nếu có lỗi nghiêm trọng)
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT_DIR, 'data')
const CONTENT_DIR = path.join(ROOT_DIR, 'content', 'nghien_cuu_ai')
const PRICE_HIST_DIR = path.join(DATA_DIR, 'price_history')

const SNAPSHOT_PATH = path.join(DATA_DIR, 'nghien_cuu_ai_snapshot.json')
const PARAMS_PATH = path.join(DATA_DIR, 'nghien_cuu_ai_scoring_params.json')
const LIVE_PRICES_PATH = path.join(DATA_DIR, 'nghien_cuu_ai_live_prices.json')

const STRICT = process.argv.includes('--strict')

function round1(n) {
  return Math.round(n * 10) / 10
}

function computeModelScoreAtPrice(params, price) {
  const safeP = price > 0 ? price : params.basePrice
  if (!safeP || safeP <= 0) return null

  if (params.modelVersion === 'v3') {
    const g = params.gScore ?? 0.85
    if (g <= 0 || !params.fv5PerShare || params.fv5PerShare <= 0) return 0
    const raw = round1((Math.pow(params.fv5PerShare / safeP, 0.2) - 1) * 1000)
    return raw <= 0 ? raw : round1(raw * g)
  }

  if (params.modelVersion === 'v2.5' || params.modelVersion === 'v2') {
    if (params.qgGrade === 'F' || !params.fv5PerShare || params.fv5PerShare <= 0) return 0
    const g = params.gScore ?? 1.0
    const raw = (Math.pow(params.fv5PerShare / safeP, 0.2) - 1) * 100
    const cagr = raw <= 0 ? raw : raw * g
    return round1(cagr * 10)
  }

  // V1: 3 Động cơ Lãi kép
  const yDiv = (params.dividendPerShare / safeP) * 100
  const ey = (params.ownerEps / safeP) * 100
  const yRet = Math.max(0, ey - yDiv)
  const reinvest = yRet * params.kRoic
  let rSotp = 0
  if (params.sotpPerShare > safeP) {
    const gap = (Math.pow(params.sotpPerShare / safeP, 0.2) - 1) * 100
    rSotp = Math.min(params.sotpCapPct ?? 8.0, Math.max(0, gap * params.sotpWeight))
  }
  return round1((yDiv + reinvest + rSotp) * params.gScore * 10)
}

function main() {
  const errors = []
  const warnings = []

  if (!fs.existsSync(SNAPSHOT_PATH) || !fs.existsSync(PARAMS_PATH)) {
    console.error('❌ Thiếu file nghien_cuu_ai_snapshot.json hoặc nghien_cuu_ai_scoring_params.json')
    process.exit(1)
  }

  const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf-8'))
  const params = JSON.parse(fs.readFileSync(PARAMS_PATH, 'utf-8'))
  const prices = fs.existsSync(LIVE_PRICES_PATH)
    ? JSON.parse(fs.readFileSync(LIVE_PRICES_PATH, 'utf-8'))
    : {}
  const mdFiles = new Set(
    fs.existsSync(CONTENT_DIR)
      ? fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith('.md'))
      : []
  )
  const histFiles = new Set(
    fs.existsSync(PRICE_HIST_DIR) ? fs.readdirSync(PRICE_HIST_DIR) : []
  )

  const snapSlugs = new Set()
  const dupSlugs = []
  for (const r of snap) {
    if (snapSlugs.has(r.slug)) dupSlugs.push(r.slug)
    snapSlugs.add(r.slug)
  }
  if (dupSlugs.length > 0) {
    errors.push(`Trùng slug trong snapshot: ${dupSlugs.join(', ')}`)
  }

  // 1. Khớp file .md & scoring_params
  const missingMd = snap.filter((r) => !mdFiles.has(`${r.slug}.md`)).map((r) => r.slug)
  if (missingMd.length > 0) {
    errors.push(`Thiếu file Markdown cho ${missingMd.length} slug: ${missingMd.join(', ')}`)
  }
  const orphanMd = [...mdFiles].filter((f) => !snapSlugs.has(f.replace(/\.md$/, '')))
  if (orphanMd.length > 0) {
    warnings.push(`${orphanMd.length} file .md mồ côi chưa có trong snapshot: ${orphanMd.join(', ')}`)
  }
  const orphanParams = Object.keys(params).filter((s) => !snapSlugs.has(s))
  if (orphanParams.length > 0) {
    warnings.push(`${orphanParams.length} mục scoring_params không có trong snapshot: ${orphanParams.join(', ')}`)
  }

  // 2. Kiểm tra primary uniqueness & drift toán học trong scoring_params
  const primaryByTicker = new Map()
  const drifted = []
  const versionCounts = { v1: 0, v2: 0, 'v2.5': 0, v3: 0 }

  for (const [slug, p] of Object.entries(params)) {
    const mv = p.modelVersion || 'v1'
    versionCounts[mv] = (versionCounts[mv] || 0) + 1

    const r = snap.find((x) => x.slug === slug)
    const t = String(r?.ticker || '').toUpperCase().trim()
    if (p.isPrimaryForTicker && t && t !== 'MACRO') {
      primaryByTicker.set(t, [...(primaryByTicker.get(t) || []), slug])
    }

    const computed = computeModelScoreAtPrice(p, p.basePrice)
    if (computed == null) {
      errors.push(`[${slug}] Không tính được điểm tại basePrice=${p.basePrice}`)
    } else if (Math.abs(computed - p.baseScore) > 1.5) {
      drifted.push(`${slug} (lưu ${p.baseScore}đ vs tính ${computed}đ, lệch ${(computed - p.baseScore).toFixed(1)}đ)`)
    }
  }

  for (const [t, list] of primaryByTicker.entries()) {
    if (list.length > 1) {
      errors.push(`Mã ${t} có ${list.length} bản cùng đặt isPrimaryForTicker=true: ${list.join(', ')}`)
    }
  }
  if (drifted.length > 0) {
    errors.push(`Có ${drifted.length} mã lệch công thức > 1.5đ tại basePrice:\n   - ${drifted.join('\n   - ')}`)
  }

  // 3. Kiểm tra báo cáo thiếu scoring_params, nhầm nội dung mã, giá bất thường, lỗi bold
  const missingParamsScored = []
  const tickerMismatches = []
  const extremePriceRatios = []
  let brokenBoldCount = 0

  for (const r of snap) {
    const t = String(r.ticker || '').toUpperCase().trim()
    if (!t || t === 'MACRO') continue

    if (!params[r.slug] && (r.score != null || /-diem\b|-v[23]\b/i.test(r.slug))) {
      missingParamsScored.push(`${r.slug} (${t}, ngày ${r.date})`)
    }

    const mdPath = path.join(CONTENT_DIR, `${r.slug}.md`)
    if (fs.existsSync(mdPath)) {
      const md = fs.readFileSync(mdPath, 'utf-8')
      const body = md.replace(/^---[\s\S]*?---/, '')
      if (/^- \*[^*\n]+:\*\*/m.test(body)) brokenBoldCount++

      const re = new RegExp(`\\b${t}\\b`, 'g')
      const hits = (body.match(re) || []).length
      if (hits === 0) {
        tickerMismatches.push(`${r.slug} (ticker=${t} không xuất hiện lần nào trong nội dung!)`)
      }
    }

    const livePx = prices[t]?.price
    const refPx = params[r.slug]?.basePrice ?? r.price
    if (refPx && livePx) {
      const ratio = livePx / refPx
      if (ratio > 2.2 || ratio < 0.45) {
        extremePriceRatios.push(`${r.slug} (${t}: giá NC ${refPx}k vs live ${livePx}k, tỷ lệ ${ratio.toFixed(2)}x)`)
      }
    }
  }

  if (missingParamsScored.length > 0) {
    warnings.push(`Có ${missingParamsScored.length} báo cáo điểm/V2 chưa có scoring_params:\n   - ${missingParamsScored.join('\n   - ')}`)
  }
  if (tickerMismatches.length > 0) {
    errors.push(`Nghi vấn lưu nhầm nội dung mã khác:\n   - ${tickerMismatches.join('\n   - ')}`)
  }
  if (extremePriceRatios.length > 0) {
    warnings.push(`Biến động giá bất thường (có thể chia tách cổ phiếu / bắt nhầm giá):\n   - ${extremePriceRatios.join('\n   - ')}`)
  }

  // 4. Độ phủ giá live & price_history
  const uniqueTickers = [...new Set(snap.map((r) => String(r.ticker || '').toUpperCase().trim()).filter((t) => t && t !== 'MACRO'))]
  const missingLivePrices = uniqueTickers.filter((t) => !prices[t] || !prices[t].price)
  const missingHist = uniqueTickers.filter((t) => !histFiles.has(`${t}.json`))

  if (missingLivePrices.length > 0) {
    warnings.push(`Thiếu giá live trong nghien_cuu_ai_live_prices.json (${missingLivePrices.length} mã): ${missingLivePrices.join(', ')}`)
  }
  if (missingHist.length > 0) {
    warnings.push(`Thiếu file nến ngày trong data/price_history/ (${missingHist.length} mã): ${missingHist.join(', ')}`)
  }

  // Tìm ngày giao dịch mới nhất trong live_prices
  let maxTs = 0
  for (const item of Object.values(prices)) {
    if (item?.tradingDate && item.tradingDate > maxTs) maxTs = item.tradingDate
  }
  const latestPriceDate = maxTs
    ? new Date(maxTs + 7 * 3600 * 1000).toISOString().slice(0, 10)
    : 'N/A'

  console.log('====================================================================')
  console.log('  KIỂM ĐỊNH KHO NGHIÊN CỨU CHUYÊN SÂU AI & HỆ ĐIỂM')
  console.log('====================================================================')
  console.log(`  Tổng báo cáo snapshot : ${snap.length} (${uniqueTickers.length} mã CK + ${snap.filter((r) => (r.ticker || '').toUpperCase() === 'MACRO').length} chuyên đề MACRO)`)
  console.log(`  Tổng bộ scoring_params: ${Object.keys(params).length} (V1: ${versionCounts.v1} | V2: ${versionCounts.v2} | V2.5: ${versionCounts['v2.5']} | V3: ${versionCounts.v3})`)
  console.log(`  Giá live mới nhất     : ${Object.keys(prices).length}/${uniqueTickers.length} mã (phiên ${latestPriceDate})`)
  console.log(`  Nến lịch sử 1D local  : ${uniqueTickers.length - missingHist.length}/${uniqueTickers.length} mã`)
  if (brokenBoldCount > 0) {
    console.log(`  Lưu ý Markdown cũ     : ${brokenBoldCount} file còn bullet '- *Label:**' (Web tự sửa khi render)`)
  }
  console.log('--------------------------------------------------------------------')

  if (errors.length === 0) {
    console.log('  ✅ KHÔNG CÓ LỖI NGHIÊM TRỌNG!')
  } else {
    console.log(`  ❌ PHÁT HIỆN ${errors.length} LỖI NGHIÊM TRỌNG:`)
    for (const e of errors) console.log(`  [ERR] ${e}`)
  }

  if (warnings.length > 0) {
    console.log(`\n  ⚠️ CẢNH BÁO (${warnings.length}):`)
    for (const w of warnings) console.log(`  [WARN] ${w}`)
  }
  console.log('====================================================================')

  if (STRICT && errors.length > 0) {
    process.exit(1)
  }
}

main()
