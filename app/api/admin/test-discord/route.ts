import { NextRequest, NextResponse } from 'next/server'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-auth'
import { sendDiscordNotification } from '@/lib/discord-notify'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const { user } = await getRequestSupabaseUser(req)
  if (!user?.email || !isAdminEmail(user.email)) {
    return NextResponse.json(
      { error: 'Chỉ tài khoản Quản trị viên (trungnhat232@gmail.com) mới được test Discord.' },
      { status: 403 }
    )
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim()
  if (!webhookUrl) {
    return NextResponse.json(
      {
        error:
          'Chưa cấu hình biến môi trường DISCORD_WEBHOOK_URL trên server. Hãy kiểm tra lại Vercel Environment Variables và Redeploy.',
      },
      { status: 500 }
    )
  }

  const vnTime = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
  const ok = await sendDiscordNotification({
    title: '✅ Test Kết Nối Discord Thành Công!',
    description:
      'Hệ thống cảnh báo tự động của **dulieudautu.com** đã thông suốt tới kênh Discord của bạn.',
    color: 0x10b981,
    fields: [
      { name: 'Admin thực hiện', value: user.email, inline: true },
      { name: 'Thời gian (VN)', value: vnTime, inline: true },
      {
        name: 'Các loại thông báo đang bật',
        value: [
          '• 💰 Thanh toán SePay tự động lên VIP / sai cú pháp / thiếu tiền',
          '• 👑 Kích hoạt hoặc thu hồi VIP thủ công trên `/admin`',
          '• 🤖 Hoạt động test MCP (Admin) & cảnh báo cào dữ liệu MCP',
          '• 🛡️ Cảnh báo vượt ngưỡng tải tài liệu BCTC/BCTN/AI trên Web',
        ].join('\n'),
        inline: false,
      },
    ],
    footer: 'Dữ Liệu Đầu Tư • Hệ thống giám sát Realtime',
  })

  if (!ok) {
    return NextResponse.json(
      {
        error:
          'Gửi tới DISCORD_WEBHOOK_URL thất bại. Hãy kiểm tra lại xem Webhook trên Discord còn tồn tại hoặc URL có bị dư ký tự không.',
      },
      { status: 502 }
    )
  }

  return NextResponse.json({
    success: true,
    message: `Đã gửi tin nhắn test thành công tới Discord từ tài khoản ${user.email}! Hãy kiểm tra kênh Discord của bạn.`,
  })
}
