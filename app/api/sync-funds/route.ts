import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { syncFundsFromFmarket } from '@/lib/fund-service'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

function safeSecretEqual(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false
  const a = Buffer.from(candidate, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/**
 * Route tự động đồng bộ & cập nhật dữ liệu Quỹ Mở hàng tuần từ Fmarket.
 * Chỉ cho phép:
 * 1. Vercel Cron Job / VPS Cron kèm `Authorization: Bearer <CRON_SECRET>`
 * 2. Quản trị viên (Admin) đã đăng nhập gọi từ giao diện /quy-mo hoặc /admin
 */
export async function GET(request: NextRequest) {
  return handleSyncFunds(request)
}

export async function POST(request: NextRequest) {
  return handleSyncFunds(request)
}

async function handleSyncFunds(request: NextRequest) {
  // 1. Fail-closed trong production: bắt buộc có CRON_SECRET hợp lệ hoặc phiên Admin
  const authHeader = (request.headers.get('authorization') || '').trim()
  const cronSecret = process.env.CRON_SECRET?.trim()

  let isAuthorized = false

  if (cronSecret && safeSecretEqual(authHeader, `Bearer ${cronSecret}`)) {
    isAuthorized = true
  }

  if (!isAuthorized) {
    try {
      const { user } = await getRequestSupabaseUser(request)
      if (user?.email && isAdminEmail(user.email)) {
        isAuthorized = true
      }
    } catch {}
  }

  // Cho phép môi trường local development chạy thử nếu không cấu hình secret
  if (!isAuthorized && process.env.NODE_ENV !== 'production' && !cronSecret) {
    isAuthorized = true
  }

  if (!isAuthorized) {
    return NextResponse.json(
      { error: 'Unauthorized', message: 'Chỉ Cron hệ thống hoặc Quản trị viên mới có quyền kích hoạt đồng bộ dữ liệu quỹ.' },
      { status: 401 }
    )
  }

  const startTime = Date.now()
  try {
    // 2. Đồng bộ trực tiếp từ Fmarket API và tính toán lại toàn bộ Top Holdings
    const snapshot = await syncFundsFromFmarket()

    // 3. Làm tươi (Revalidate) lại trang /quy-mo để khách xem thấy dữ liệu mới ngay
    try {
      revalidatePath('/quy-mo')
    } catch (revalidateErr: any) {
      console.warn('[Sync Funds] Revalidate warning:', revalidateErr)
    }

    const durationMs = Date.now() - startTime

    return NextResponse.json({
      success: true,
      message: `Đồng bộ thành công ${snapshot.funds.length} quỹ mở thực tế từ hệ thống Fmarket!`,
      data: {
        timestamp: snapshot.lastUpdated,
        formattedDate: snapshot.formattedDate,
        updatedFundsCount: snapshot.funds.length,
        topStocksCount: snapshot.topStocks.length,
        topIndustriesCount: snapshot.topIndustries.length,
        durationMs,
      },
      snapshot, // Trả snapshot về để UI cập nhật ngay mà không phụ thuộc vào filesystem serverless
    })
  } catch (error: any) {
    console.error('[Sync Funds] Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi đồng bộ dữ liệu quỹ mở từ Fmarket. Vui lòng thử lại.',
        timestamp: new Date().toISOString(),
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
