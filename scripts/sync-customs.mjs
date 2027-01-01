#!/usr/bin/env node
/**
 * scripts/sync-customs.mjs
 * Tự động kiểm tra & tải các kỳ công bố mới nhất từ cổng Tổng cục Hải quan (customs.gov.vn),
 * sau đó xuất lại toàn bộ snapshot JSON (cán cân, mặt hàng, tỉnh/thành, vận tải, thị trường).
 *
 * Cách chạy:
 *   pnpm sync-customs          # Chỉ rebuild JSON nếu có file PDF mới từ TCHQ
 *   pnpm sync-customs:force    # Ép rebuild toàn bộ JSON kể cả khi không có file mới
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const FORCE = process.argv.includes('--force')
const PYTHON = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3')

const now = new Date()
const toYear = now.getFullYear()
const fromYear = Math.max(2020, toYear - 1)

function runStep(label, args) {
  console.log(`\n[sync-customs] ▶ ${label}...`)
  const res = spawnSync(PYTHON, args, {
    cwd: ROOT,
    stdio: 'pipe',
    encoding: 'utf-8',
  })
  if (res.stdout) process.stdout.write(res.stdout)
  if (res.stderr) process.stderr.write(res.stderr)
  if (res.status !== 0) {
    throw new Error(`Bước "${label}" thất bại (exit code ${res.status})`)
  }
  return res.stdout || ''
}

function validateSnapshots() {
  const tbPath = path.join(ROOT, 'data', 'customs_trade_balance.json')
  const commPath = path.join(ROOT, 'data', 'customs_commodity_snapshot.json')
  const mktPath = path.join(ROOT, 'data', 'customs_market_breakdown.json')

  for (const p of [tbPath, commPath, mktPath]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Thiếu file snapshot sau khi xuất: ${p}`)
    }
  }

  const tb = JSON.parse(fs.readFileSync(tbPath, 'utf-8'))
  const comm = JSON.parse(fs.readFileSync(commPath, 'utf-8'))
  const mkt = JSON.parse(fs.readFileSync(mktPath, 'utf-8'))

  const seen = new Set()
  let dupes = 0
  for (const r of comm.rows || []) {
    const k = `${r.period_type}|${r.period_date}|${r.trade_type}|${r.dataset_category || 'main'}|${(r.name || '').trim()}`
    if (seen.has(k)) dupes++
    else seen.add(k)
  }

  const thang = (Array.isArray(tb) ? tb : []).filter((x) => x.period_type === 'THANG')
  const latestThang = thang[thang.length - 1]?.label || 'N/A'

  console.log('\n[sync-customs] ✅ Kiểm tra toàn vẹn snapshot:')
  console.log(`  - Cán cân thương mại : ${tb.length} kỳ (Tháng mới nhất: ${latestThang})`)
  console.log(`  - Mặt hàng (commodity): ${comm.rows?.length || 0} dòng (trùng lặp: ${dupes})`)
  console.log(
    `  - Phân bổ thị trường : ${Object.keys(mkt.commodities || {}).length} mặt hàng × ${(mkt.months || []).length} tháng`,
  )

  if (dupes > 0) {
    throw new Error(`Phát hiện ${dupes} dòng trùng lặp trong customs_commodity_snapshot.json`)
  }
}

try {
  const dlOutput = runStep(`Tải file mới từ TCHQ (${fromYear} → ${toYear})`, [
    'scripts/customs_etl/download_historical.py',
    '--from-year',
    String(fromYear),
    '--to-year',
    String(toYear),
    '--delay',
    '0.2',
  ])

  const matchNew = dlOutput.match(/Thành công mới:\s*(\d+)/)
  const newlyDownloaded = matchNew ? Number(matchNew[1]) : 0

  if (newlyDownloaded === 0 && !FORCE) {
    console.log(
      '\n[sync-customs] ℹ️ Không có kỳ công bố PDF mới trên cổng TCHQ. Bỏ qua rebuild (dùng --force để ép chạy lại).',
    )
    validateSnapshots()
    process.exit(0)
  }

  console.log(
    `\n[sync-customs] 🔄 Phát hiện ${newlyDownloaded} file mới${FORCE ? ' (chế độ --force)' : ''} → Xuất lại toàn bộ snapshot JSON...`,
  )
  runStep('Parse PDF & xuất snapshot JSON + Market Breakdown', [
    'scripts/customs_etl/main.py',
    '--export-json',
  ])

  validateSnapshots()
  console.log('\n[sync-customs] 🎉 Hoàn tất đồng bộ dữ liệu Hải quan TCHQ!')
} catch (err) {
  console.error('\n[sync-customs] ❌ Lỗi:', err?.message || err)
  process.exit(1)
}
