// app/api/analytics/track/route.ts
// Nhận beacon/event ghi nhận lượt xem trang ẩn danh (lưu bền vững vào Upstash Redis)

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { recordPageView } from '@/lib/analytics-service'
import { getClientIp, isScraperUserAgent } from '@/lib/security'
import { createClient } from '@/lib/supabase/server'

const BOT_UA_PATTERN = /bot|crawler|spider|slurp|lighthouse|pingdom|uptimerobot|headless|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot/i

export async function POST(request: NextRequest) {
  try {
    // Bỏ qua lượt truy cập từ môi trường dev cục bộ để không làm nhiễu số liệu thật
    const host = (request.headers.get('host') || '').toLowerCase()
    if (
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      host.startsWith('[::1]')
    ) {
      return NextResponse.json({ skipped: true, reason: 'local_dev' }, { status: 200 })
    }

    const userAgent = request.headers.get('user-agent') || ''

    // Không ghi nhận bot tìm kiếm, công cụ kiểm tra uptime hay scraper cào dữ liệu
    if (isScraperUserAgent(userAgent) || BOT_UA_PATTERN.test(userAgent)) {
      return NextResponse.json({ skipped: true }, { status: 200 })
    }

    const ip = getClientIp(request.headers)
    const body = await request.json().catch(() => ({}))
    const path = typeof body.path === 'string' ? body.path : '/'
    const referrer = typeof body.referrer === 'string' ? body.referrer : ''
    const clientVisitorId = typeof body.visitorId === 'string' ? body.visitorId : null
    const isInternalNav = Boolean(body.isInternalNav)

    // Chỉ gọi Supabase Auth nếu request thực sự có cookie phiên đăng nhập (giảm tải cho khách vãng lai)
    let userId: string | null = null
    let userEmail: string | null = null
    const cookieHeader = request.headers.get('cookie') || ''
    const hasSupabaseCookie = cookieHeader.includes('sb-') || cookieHeader.includes('supabase')

    if (hasSupabaseCookie) {
      try {
        const supabase = await createClient()
        if (supabase) {
          const { data: { user } } = await supabase.auth.getUser()
          if (user) {
            userId = user.id
            userEmail = user.email || null
          }
        }
      } catch {}
    }

    // Ghi nhận lượt xem trang (tự động loại bỏ Admin khỏi traffic công khai nhưng vẫn cập nhật last_seen)
    await recordPageView({
      path,
      referrer,
      userAgent,
      ip,
      userId,
      userEmail,
      clientVisitorId,
      isInternalNav,
    })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
