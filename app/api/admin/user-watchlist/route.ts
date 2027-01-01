// app/api/admin/user-watchlist/route.ts
// API trả về chi tiết danh mục Watchlist của 1 người dùng cụ thể (Chỉ dành cho Admin)

import { NextResponse } from 'next/server'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-auth'
import { getUserWatchlistDetails } from '@/lib/analytics-service'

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
        { error: `Tài khoản ${user.email} không có quyền truy cập.` },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId')?.trim()

    if (!userId) {
      return NextResponse.json(
        { error: 'Thiếu tham số userId.' },
        { status: 400 }
      )
    }

    const detail = await getUserWatchlistDetails(userId)

    return NextResponse.json({
      success: true,
      userId,
      watchlists: detail.watchlists,
      items: detail.items,
    })
  } catch (err: any) {
    console.error('[API /api/admin/user-watchlist] Lỗi:', err)
    return NextResponse.json(
      { error: err?.message || 'Lỗi xử lý máy chủ' },
      { status: 500 }
    )
  }
}
