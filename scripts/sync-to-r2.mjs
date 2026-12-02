#!/usr/bin/env node
/**
 * scripts/sync-to-r2.mjs
 * Đồng bộ kho tài liệu (content/bctc, content/bctn, content/agm, content/nghien_cuu_ai,
 * data/financial_charts, data/valuation_history) lên Cloudflare R2 Object Storage.
 *
 * Chỉ upload file mới hoặc có MD5 thay đổi so với ETag trên R2 để tiết kiệm lượt ghi (Class A).
 * Tự động tạo & upload file `content_manifest.json` để Vercel tra cứu danh sách file không cần fs.readdirSync.
 *
 * Chạy: node scripts/sync-to-r2.mjs [--force] [--dry-run]
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const ROOT = process.cwd()

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx === -1) continue
    const key = trimmed.slice(0, idx).trim()
    const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvLocal()

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY
const BUCKET = process.env.R2_BUCKET_NAME || 'dulieudautu-data'
const PUBLIC_URL = (process.env.R2_PUBLIC_URL || 'https://cdn.dulieudautu.com').replace(/\/$/, '')

if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
  console.error('❌ Thiếu biến môi trường R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY trong .env.local')
  process.exit(1)
}

const FORCE = process.argv.includes('--force')
const DRY_RUN = process.argv.includes('--dry-run')
const CONCURRENCY = 12
const ENDPOINT_HOST = `${ACCOUNT_ID}.r2.cloudflarestorage.com`

const SYNC_DIRS = [
  'content/bctc',
  'content/bctn',
  'content/agm',
  'content/nghien_cuu_ai',
  'data/financial_charts',
  'data/valuation_history',
]

function hmac(key, data, encoding) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest(encoding)
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function md5Hex(data) {
  return crypto.createHash('md5').update(data).digest('hex')
}

function encodeS3Path(key) {
  return key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

/**
 * Ký request AWS Signature V4 cho Cloudflare R2 S3 API
 */
function signS3Request({ method, canonicalUri, canonicalQuery = '', payload = Buffer.alloc(0), extraHeaders = {} }) {
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const region = 'auto'
  const service = 's3'
  const payloadHash = sha256Hex(payload)

  const headers = {
    host: ENDPOINT_HOST,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...extraHeaders,
  }

  const sortedKeys = Object.keys(headers)
    .map((k) => k.toLowerCase())
    .sort()

  const canonicalHeaders = sortedKeys.map((k) => `${k}:${String(headers[k]).trim()}\n`).join('')
  const signedHeaders = sortedKeys.join(';')

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(Buffer.from(canonicalRequest, 'utf8')),
  ].join('\n')

  const kDate = hmac(`AWS4${SECRET_ACCESS_KEY}`, dateStamp)
  const kRegion = hmac(kDate, region)
  const kService = hmac(kRegion, service)
  const kSigning = hmac(kService, 'aws4_request')
  const signature = hmac(kSigning, stringToSign, 'hex')

  const authorization = `AWS4-HMAC-SHA256 Credential=${ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

  return {
    ...headers,
    Authorization: authorization,
  }
}

/**
 * Liệt kê toàn bộ object hiện có trên R2 kèm ETag (MD5) để skip các file không đổi
 */
async function listRemoteObjects() {
  const remoteMap = new Map()
  let continuationToken = null

  while (true) {
    const params = new URLSearchParams({ 'list-type': '2', 'max-keys': '1000' })
    if (continuationToken) {
      params.set('continuation-token', continuationToken)
    }
    // AWS SigV4 yêu cầu query params sắp xếp theo alphabet
    const sortedParams = new URLSearchParams([...params.entries()].sort((a, b) => a[0].localeCompare(b[0])))
    const canonicalQuery = sortedParams.toString().replace(/\+/g, '%20')
    const canonicalUri = `/${BUCKET}`

    const headers = signS3Request({
      method: 'GET',
      canonicalUri,
      canonicalQuery,
    })

    const url = `https://${ENDPOINT_HOST}${canonicalUri}?${canonicalQuery}`
    const res = await fetch(url, { method: 'GET', headers })
    if (!res.ok) {
      const txt = await res.text()
      throw new Error(`ListObjectsV2 failed (${res.status}): ${txt.slice(0, 300)}`)
    }

    const xml = await res.text()
    const contentBlocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/g) || []
    for (const block of contentBlocks) {
      const keyMatch = block.match(/<Key>([\s\S]*?)<\/Key>/)
      const etagMatch = block.match(/<ETag>([\s\S]*?)<\/ETag>/)
      if (keyMatch) {
        const key = keyMatch[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
        const etag = etagMatch ? etagMatch[1].replace(/&quot;|"/g, '').trim() : ''
        remoteMap.set(key, etag)
      }
    }

    const truncatedMatch = xml.match(/<IsTruncated>(true|false)<\/IsTruncated>/)
    const nextMatch = xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)
    if (truncatedMatch && truncatedMatch[1] === 'true' && nextMatch) {
      continuationToken = nextMatch[1]
    } else {
      break
    }
  }

  return remoteMap
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.md') return 'text/markdown; charset=utf-8'
  if (ext === '.json') return 'application/json; charset=utf-8'
  if (ext === '.txt') return 'text/plain; charset=utf-8'
  if (ext === '.html') return 'text/html; charset=utf-8'
  return 'application/octet-stream'
}

function walkDir(relDir) {
  const fullDir = path.join(ROOT, relDir)
  if (!fs.existsSync(fullDir)) return []
  const results = []

  function recurse(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        recurse(fullPath)
      } else if (entry.isFile()) {
        const relKey = path.relative(ROOT, fullPath).replace(/\\/g, '/')
        results.push({ fullPath, key: relKey })
      }
    }
  }

  recurse(fullDir)
  return results
}

async function putObject(key, buffer, contentType) {
  const canonicalUri = `/${BUCKET}/${encodeS3Path(key)}`
  const headers = signS3Request({
    method: 'PUT',
    canonicalUri,
    payload: buffer,
    extraHeaders: {
      'content-type': contentType,
      'cache-control': 'public, max-age=3600, s-maxage=86400',
    },
  })

  const url = `https://${ENDPOINT_HOST}${canonicalUri}`
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...headers,
      'Content-Length': String(buffer.length),
    },
    body: buffer,
  })

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`PutObject ${key} failed (${res.status}): ${txt.slice(0, 200)}`)
  }
}

async function run() {
  const start = Date.now()
  console.log(`🚀 Bắt đầu đồng bộ lên Cloudflare R2 bucket "${BUCKET}" (${PUBLIC_URL})...`)

  const allFiles = []
  for (const dir of SYNC_DIRS) {
    const files = walkDir(dir)
    allFiles.push(...files)
  }
  console.log(`📁 Tổng số file local cần kiểm tra: ${allFiles.length}`)

  console.log('🔍 Đang kiểm tra danh sách file hiện có trên R2...')
  const remoteMap = await listRemoteObjects()
  console.log(`☁️  Đã có ${remoteMap.size} file trên R2.`)

  const toUpload = []
  let skipped = 0

  for (const item of allFiles) {
    const buf = fs.readFileSync(item.fullPath)
    const hash = md5Hex(buf)
    const remoteEtag = remoteMap.get(item.key)
    if (!FORCE && remoteEtag && remoteEtag === hash) {
      skipped++
      continue
    }
    toUpload.push({ ...item, buf })
  }

  console.log(`📦 Bỏ qua ${skipped} file không đổi | Cần upload: ${toUpload.length} file.`)

  if (!DRY_RUN && toUpload.length > 0) {
    let uploaded = 0
    let failed = 0
    let idx = 0

    async function worker() {
      while (idx < toUpload.length) {
        const current = toUpload[idx++]
        try {
          await putObject(current.key, current.buf, getContentType(current.key))
          uploaded++
          if (uploaded % 100 === 0 || uploaded === toUpload.length) {
            console.log(`   ⬆️  Đã upload ${uploaded}/${toUpload.length} file...`)
          }
        } catch (err) {
          failed++
          console.error(`   ❌ Lỗi upload ${current.key}:`, err.message)
        }
      }
    }

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
    if (failed > 0) {
      console.error(`⚠️ Có ${failed} file upload thất bại!`)
    }
  }

  // Tạo & upload content_manifest.json để Vercel biết chính xác file nào tồn tại trên R2
  const manifest = {
    generatedAt: new Date().toISOString(),
    publicUrl: PUBLIC_URL,
    totalFiles: allFiles.length,
    files: allFiles.map((f) => f.key).sort(),
  }
  const manifestBuf = Buffer.from(JSON.stringify(manifest), 'utf-8')
  const manifestPath = path.join(ROOT, 'data', 'r2_content_manifest.json')
  fs.writeFileSync(manifestPath, manifestBuf)

  if (!DRY_RUN) {
    await putObject('content_manifest.json', manifestBuf, 'application/json; charset=utf-8')
    console.log(`✅ Đã cập nhật content_manifest.json (${manifest.files.length} files, ${(manifestBuf.length / 1024).toFixed(1)} KB) lên R2 & data/r2_content_manifest.json`)
  }

  const sec = ((Date.now() - start) / 1000).toFixed(1)
  console.log(`🎉 Hoàn tất đồng bộ R2 trong ${sec}s!`)
}

run().catch((err) => {
  console.error('❌ Lỗi fatal:', err)
  process.exit(1)
})
