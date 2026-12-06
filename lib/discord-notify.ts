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
  url?: string
  color?: number
  fields?: DiscordEmbedField[]
  footer?: string
}

/**
 * Gửi danh sách tối đa 10 embeds trong 1 lần gọi Discord Webhook (tự động chia batch & giãn nhịp tránh rate-limit).
 */
export async function sendDiscordEmbeds(
  embeds: DiscordNotifyOptions[],
  content?: string
): Promise<boolean> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim()
  if (!webhookUrl || embeds.length === 0) return false

  let allOk = true
  // Discord cho phép tối đa 10 embeds mỗi message
  for (let i = 0; i < embeds.length; i += 10) {
    const chunk = embeds.slice(i, i + 10)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          username: 'Dữ Liệu Đầu Tư • Alert',
          content: i === 0 ? content : undefined,
          embeds: chunk.map((opts) => ({
            title: opts.title.slice(0, 250),
            description: opts.description?.slice(0, 1800),
            url: opts.url,
            color: opts.color ?? 0x10b981,
            fields: opts.fields,
            footer: opts.footer ? { text: opts.footer } : undefined,
            timestamp: new Date().toISOString(),
          })),
        }),
      })
      if (!res.ok) allOk = false
    } catch (err) {
      console.warn('[Discord Notify] Lỗi gửi batch embeds:', err)
      allOk = false
    } finally {
      clearTimeout(timer)
    }

    if (i + 10 < embeds.length) {
      await new Promise((r) => setTimeout(r, 600))
    }
  }

  return allOk
}

/**
 * Gửi embed thông báo về Discord Webhook (env: DISCORD_WEBHOOK_URL).
 * Không bao giờ ném lỗi làm gián đoạn luồng chính (webhook thanh toán / MCP).
 */
export async function sendDiscordNotification(opts: DiscordNotifyOptions): Promise<boolean> {
  return sendDiscordEmbeds([opts])
}
