/**
 * Đồng bộ & biên dịch lại file data/screener_stocks_snapshot.json từ hệ thống SQLite & Manifest mới nhất.
 * Giúp Bộ lọc Cổ phiếu (/bo-loc) và MCP Server luôn đồng bộ dữ liệu tươi trên cả VPS lẫn Vercel Serverless.
 *
 * Cách dùng:
 *   node scripts/sync-screener-snapshot.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getEnrichedScreenerStocks } from '../lib/screener-data-service.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'screener_stocks_snapshot.json')

function stripNullish(obj) {
  const clean = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined) {
      clean[k] = v
    }
  }
  return clean
}

function main() {
  const start = Date.now()
  const stocks = getEnrichedScreenerStocks({ forceRebuildFromDb: true })

  if (!Array.isArray(stocks) || stocks.length === 0) {
    console.error('❌ Không thể biên dịch screener_stocks_snapshot.json: danh sách mã rỗng.')
    process.exit(1)
  }

  const compact = stocks.map(stripNullish)
  const tmpPath = `${OUTPUT_PATH}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(compact), 'utf-8')
  fs.renameSync(tmpPath, OUTPUT_PATH)

  const sizeMb = (fs.statSync(OUTPUT_PATH).size / (1024 * 1024)).toFixed(2)
  const elapsed = ((Date.now() - start) / 1000).toFixed(2)
  console.log(
    `✅ Đã cập nhật data/screener_stocks_snapshot.json: ${compact.length} mã (${sizeMb} MB) trong ${elapsed}s`
  )
}

main()
