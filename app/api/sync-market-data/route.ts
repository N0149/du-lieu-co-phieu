import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { revalidatePath } from 'next/cache'
import fs from 'node:fs'
import path from 'node:path'
import { syncMarketDataFromSsi } from '@/lib/ssi-market-sync'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

function safeSecretEqual(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false
  const a = Buffer.from(candidate, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function GET(request: NextRequest) {
  return handleSync(request)
}

export async function POST(request: NextRequest) {
  return handleSync(request)
}

async function syncFallbackLonglivestock() {
  const results: { indices?: string; manifest?: string; errors: string[] } = {
    errors: [],
  }

  const indicesRes = await fetch('https://longlivestock.com/data/indices.json', {
    cache: 'no-store',
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(10_000),
  })

  if (indicesRes.ok) {
    const indicesData = await indicesRes.text()
    const indicesPath = path.join(process.cwd(), 'data', 'longlive_indices.json')
    try {
      fs.writeFileSync(indicesPath, indicesData, 'utf-8')
      results.indices = 'Đồng bộ indices.json (fallback) thành công'
    } catch {
      results.indices = 'Đã tải indices mới từ nguồn dự phòng'
    }
  } else {
    results.errors.push(`indices.json HTTP ${indicesRes.status}`)
  }

  const manifestRes = await fetch('https://longlivestock.com/data/manifest.json', {
    cache: 'no-store',
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(15_000),
  })

  if (manifestRes.ok) {
    const manifestData = await manifestRes.text()
    const manifestPath = path.join(process.cwd(), 'data', 'longlive_manifest.json')
    try {
      fs.writeFileSync(manifestPath, manifestData, 'utf-8')
      results.manifest = 'Đồng bộ manifest.json (fallback) thành công'
    } catch {
      results.manifest = 'Đã tải manifest mới từ nguồn dự phòng'
    }
  } else {
    results.errors.push(`manifest.json HTTP ${manifestRes.status}`)
  }

  return results
}

function revalidateMarketPages() {
  try {
    revalidatePath('/')
    revalidatePath('/tra-cuu')
    revalidatePath('/bo-loc')
    revalidatePath('/thi-truong')
    revalidatePath('/nghien-cuu-ai')
    revalidatePath('/stock/[symbol]', 'page')
  } catch {}
}

async function handleSync(request: NextRequest) {
  const authHeader = (request.headers.get('authorization') || '').trim()
  const cronSecret = process.env.CRON_SECRET?.trim()

  let isAuthorized = false

  if (cronSecret) {
    const url = new URL(request.url)
    const querySecret = (url.searchParams.get('secret') || '').trim()
    if (
      safeSecretEqual(authHeader, `Bearer ${cronSecret}`) ||
      safeSecretEqual(querySecret, cronSecret)
    ) {
      isAuthorized = true
    }
  }

  // Cho phép Quản trị viên (Admin) đã đăng nhập bấm nút "Làm mới giá" trực tiếp trên web
  if (!isAuthorized) {
    try {
      const { user } = await getRequestSupabaseUser(request)
      if (user?.email && isAdminEmail(user.email)) {
        isAuthorized = true
      }
    } catch {}
  }

  // Cho phép local development chạy thử khi chưa cấu hình secret
  if (!isAuthorized && process.env.NODE_ENV !== 'production' && !cronSecret) {
    isAuthorized = true
  }

  if (!isAuthorized) {
    return NextResponse.json(
      { error: 'Unauthorized', message: 'Yêu cầu mã xác thực CRON_SECRET hoặc tài khoản Quản trị viên.' },
      { status: 401 }
    )
  }

  const url = new URL(request.url)
  const forcedSource = url.searchParams.get('source')

  // 1. Nguồn chính: SSI iBoard (3 request song song cho toàn bộ HOSE/HNX/UPCoM + chỉ số, ~0.7s)
  if (forcedSource !== 'longlivestock') {
    try {
      const ssi = await syncMarketDataFromSsi()
      revalidateMarketPages()

      return NextResponse.json({
        success: true,
        source: 'ssi-iboard',
        timestamp: new Date().toISOString(),
        message: `Đã đồng bộ nội bộ ${ssi.totalQuotes} mã (HOSE ${ssi.exchanges.hose}, HNX ${ssi.exchanges.hnx}, UPCoM ${ssi.exchanges.upcom}) và ${ssi.updatedIndicesCount} chỉ số từ SSI iBoard trong ${ssi.durationMs}ms!`,
        results: ssi,
      })
    } catch (ssiErr: any) {
      console.warn('[Sync Market Data] SSI iBoard lỗi, tự động chuyển sang nguồn dự phòng:', ssiErr?.message)
      // Fallback sang longlivestock.com nếu SSI bảo trì
      try {
        const fallback = await syncFallbackLonglivestock()
        revalidateMarketPages()
        const success = fallback.errors.length === 0
        return NextResponse.json({
          success,
          source: 'longlivestock-fallback',
          ssiError: ssiErr?.message || 'SSI unavailable',
          timestamp: new Date().toISOString(),
          message: success
            ? 'SSI tạm lỗi — đã đồng bộ thành công qua nguồn dự phòng longlivestock.com!'
            : 'Đồng bộ dự phòng hoàn tất một phần',
          results: fallback,
        })
      } catch (fbErr: any) {
        console.error('[sync-market-data] Both SSI and fallback failed:', { ssiErr, fbErr })
        return NextResponse.json(
          {
            success: false,
            timestamp: new Date().toISOString(),
            error: 'Không thể đồng bộ dữ liệu thị trường từ cả nguồn chính và nguồn dự phòng.',
          },
          { status: 500 }
        )
      }
    }
  }

  // 2. Trường hợp ép dùng longlivestock thủ công (?source=longlivestock)
  try {
    const fallback = await syncFallbackLonglivestock()
    revalidateMarketPages()
    return NextResponse.json({
      success: fallback.errors.length === 0,
      source: 'longlivestock',
      timestamp: new Date().toISOString(),
      results: fallback,
    })
  } catch (error: any) {
    console.error('[sync-market-data] Manual longlivestock fallback failed:', error)
    return NextResponse.json(
      {
        success: false,
        timestamp: new Date().toISOString(),
        error: 'Lỗi không xác định khi đồng bộ dữ liệu thị trường.',
      },
      { status: 500 }
    )
  }
}
