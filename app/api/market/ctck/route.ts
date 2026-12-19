import { NextResponse } from 'next/server'
import { getCtckFullData } from '@/lib/ctck-service'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const { user } = await getRequestSupabaseUser(request)
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: 'Vui lòng đăng nhập tài khoản để xem đầy đủ thống kê CTCK',
        },
        {
          status: 401,
          headers: { 'Cache-Control': 'private, no-store' },
        }
      )
    }

    const data = getCtckFullData()
    return NextResponse.json(
      {
        success: true,
        data,
      },
      {
        headers: { 'Cache-Control': 'private, no-store' },
      }
    )
  } catch (error: any) {
    console.error('[CTCK API Error]:', error)
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Không thể tải dữ liệu thống kê CTCK',
      },
      { status: 500 }
    )
  }
}
