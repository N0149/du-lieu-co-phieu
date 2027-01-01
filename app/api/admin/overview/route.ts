// app/api/admin/overview/route.ts
// API trả về toàn bộ dữ liệu thống kê Quản trị viên (Chỉ trungnhat232@gmail.com)

import { NextResponse } from 'next/server'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-auth'
import {
  getAllUsers,
  getTrafficOverview,
  getWatchlistSummary,
  recordUserSession,
  recordUserActivity,
} from '@/lib/analytics-service'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const { supabase, user, error: authErr } = await getRequestSupabaseUser(request)

    if (!supabase && authErr?.includes('biến môi trường')) {
      return NextResponse.json(
        { error: 'Supabase chưa được cấu hình biến môi trường.' },
        { status: 500 }
      )
    }

    if (authErr || !user) {
      return NextResponse.json(
        { error: 'Vui lòng đăng nhập tài khoản Quản trị viên.' },
        { status: 401 }
      )
    }

    if (!isAdminEmail(user.email)) {
      return NextResponse.json(
        {
          error: `Tài khoản ${user.email} không có quyền truy cập trang quản trị.`,
        },
        { status: 403 }
      )
    }

    // Ghi nhận phiên & hoạt động tức thời của admin (await để dữ liệu cập nhật ngay)
    recordUserSession(user)
    await recordUserActivity(user.id)

    // Lấy dữ liệu song song
    const [userRes, traffic, watchlistSummary] = await Promise.all([
      getAllUsers(),
      getTrafficOverview(),
      getWatchlistSummary(),
    ])

    return NextResponse.json({
      success: true,
      admin: {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.full_name || 'Quản trị viên',
      },
      hasServiceRoleKey: userRes.hasServiceRoleKey,
      adminApiError: userRes.adminApiError || null,
      usersSource: userRes.source,
      users: userRes.users,
      traffic,
      topStocks: watchlistSummary.topStocks,
      watchlistSummary,
      timestamp: new Date().toISOString(),
    })
  } catch (err: any) {
    console.error('[API /api/admin/overview] Lỗi:', err)
    return NextResponse.json(
      { error: err.message || 'Lỗi xử lý máy chủ' },
      { status: 500 }
    )
  }
}
