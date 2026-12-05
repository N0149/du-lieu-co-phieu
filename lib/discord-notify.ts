// lib/discord-notify.ts
// Gửi thông báo tức thì về kênh Discord cho Quản trị viên (thanh toán VIP & cảnh báo bảo mật MCP)

export interface DiscordEmbedField {
  name: string
  value: string
  inline?: boolean
}

export interface DiscordNotifyOptions {
  title: string
  description?: string
  color?: number
  fields?: DiscordEmbedField[]
  footer?: string
}

/**
 * Gửi embed thông báo về Discord Webhook (env: DISCORD_WEBHOOK_URL).
 * Không bao giờ ném lỗi làm gián đoạn luồng chính (webhook thanh toán / MCP).
 */
export async function sendDiscordNotification(opts: DiscordNotifyOptions): Promise<boolean> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim()
  if (!webhookUrl) return false

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        username: 'Dữ Liệu Đầu Tư • Alert',
        embeds: [
          {
            title: opts.title,
            description: opts.description,
            color: opts.color ?? 0x10b981,
            fields: opts.fields,
            footer: opts.footer ? { text: opts.footer } : undefined,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    })
    return res.ok
  } catch (err) {
    console.warn('[Discord Notify] Không thể gửi thông báo:', err)
    return false
  } finally {
    clearTimeout(timer)
  }
}
