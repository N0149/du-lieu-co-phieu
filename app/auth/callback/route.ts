import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getRequestOrigin, sanitizeNextPath } from '@/lib/auth/google-oauth'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const origin = getRequestOrigin(request)
  const code = searchParams.get('code')
  // Lọc chặt `next` chống Open Redirect (chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng `/`)
  const next = sanitizeNextPath(searchParams.get('next'), '/danh-muc')

  if (code) {
    const supabase = await createClient()
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  // Nếu lỗi hoặc không có code, quay về trang chủ
  return NextResponse.redirect(`${origin}/?auth_error=1`)
}
