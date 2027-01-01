import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { Redis } from '@upstash/redis'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendDiscordNotification } from '@/lib/discord-notify'
import { MIN_VIP_AMOUNT, resolveVipPlanByAmount as resolvePlanFromEntitlements } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com').replace(/\/$/, '')

function safeSecretEqual(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false
  const a = Buffer.from(candidate, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/**
 * VIP Webhook Handler tự động kích hoạt VIP khi có tiền vào tài khoản ngân hàng.
 * Tương thích chính thức với:
 * 1. SePay (sepay.vn - Hỗ trợ header Authorization: Apikey <SECRET>)
 * 2. Casso (casso.vn)
 * 3. Webhook thủ công / tự động hóa
 *
 * Cú pháp chuyển khoản định danh: nap <ten_tai_khoan>
 * Ví dụ: "nap bigzero0149" hoặc "nap nguyenanh123"
 */

const processedTxMemory = new Set<string>()

const hasRedis = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
)
const redis = hasRedis
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null

function resolveVipPlanByAmount(amount: number): {
  planId: string
  planName: string
  days: number
} | null {
  const plan = resolvePlanFromEntitlements(amount)
  if (!plan) return null
  return { planId: plan.id, planName: plan.label, days: plan.days }
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`
}

function extractAccountIdentifier(rawContent: string): string | null {
  // Ưu tiên khớp chuẩn "nap <identifier>" (cho phép có hoặc không có khoảng trắng sau nap nếu ngân hàng ghép chữ)
  const spacedMatch = rawContent.match(/(?:^|[^a-zA-Z0-9])nap\s+([a-zA-Z0-9_.-]{3,64})/i)
  if (spacedMatch?.[1]) {
    return spacedMatch[1].trim()
  }
  const compactMatch = rawContent.match(/(?:^|[^a-zA-Z0-9])nap([a-zA-Z0-9]{4,64})/i)
  if (compactMatch?.[1]) {
    return compactMatch[1].trim()
  }
  return null
}

async function listAllUsers(adminSb: NonNullable<ReturnType<typeof createAdminClient>>) {
  const allUsers: any[] = []
  const perPage = 1000
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await adminSb.auth.admin.listUsers({ page, perPage })
    if (error) {
      throw new Error(error.message || 'Không thể truy vấn danh sách người dùng Supabase')
    }
    const users = data?.users || []
    allUsers.push(...users)
    if (users.length < perPage) break
  }
  return allUsers
}

interface MatchUserResult {
  user: any | null
  ambiguousEmails?: string[]
}

/**
 * Tìm tài khoản người dùng an toàn:
 * - TUYỆT ĐỐI KHÔNG đọc `user_metadata` (user có thể tự sửa qua Supabase SDK để chiếm giao dịch).
 * - Chỉ tin tưởng `email`, `app_metadata.payment_code` (do server cấp), hoặc tiền tố `id` Supabase.
 * - Phát hiện trùng lặp (VD 2 user cùng emailPrefix khác domain) và trả về danh sách để Admin duyệt tay.
 */
function findMatchingUser(users: any[], accountIdentifier: string): MatchUserResult {
  const targetLower = accountIdentifier.toLowerCase()
  const targetAlphaNum = targetLower.replace(/[^a-z0-9]/g, '')

  // 1. Khớp định danh duy nhất tuyệt đối: full email, app_metadata.payment_code hoặc UUID prefix (>= 8 ký tự)
  const uniqueExact = users.find((u) => {
    const emailLower = (u.email || '').toLowerCase()
    const serverPaymentCode = ((u.app_metadata?.payment_code || '') as string).trim().toLowerCase()
    const idPrefix = (u.id || '').replace(/-/g, '').slice(0, 10).toLowerCase()

    return (
      emailLower === targetLower ||
      (serverPaymentCode && serverPaymentCode === targetLower) ||
      (targetLower.length >= 8 && idPrefix === targetLower)
    )
  })
  if (uniqueExact) return { user: uniqueExact }

  // 2. Khớp chính xác emailPrefix (kiểm tra trùng lặp giữa các domain email khác nhau)
  const prefixMatches = users.filter((u) => {
    const emailPrefix = ((u.email || '').toLowerCase().split('@')[0] || '').trim()
    return emailPrefix === targetLower
  })
  if (prefixMatches.length === 1) return { user: prefixMatches[0] }
  if (prefixMatches.length > 1) {
    return {
      user: null,
      ambiguousEmails: prefixMatches.map((u) => u.email || u.id),
    }
  }

  // 3. Fallback: ngân hàng thường bỏ dấu '.' / '_' / '-' khỏi nội dung CK
  if (targetAlphaNum.length >= 4) {
    const normalizedMatches = users.filter((u) => {
      const emailPrefixNorm = ((u.email || '').toLowerCase().split('@')[0] || '').replace(
        /[^a-z0-9]/g,
        ''
      )
      return emailPrefixNorm === targetAlphaNum
    })
    if (normalizedMatches.length === 1) {
      return { user: normalizedMatches[0] }
    }
    if (normalizedMatches.length > 1) {
      return {
        user: null,
        ambiguousEmails: normalizedMatches.map((u) => u.email || u.id),
      }
    }
  }

  return { user: null }
}

async function claimTransactionId(txKey: string): Promise<boolean> {
  if (!txKey) return true
  if (processedTxMemory.has(txKey)) return false

  if (redis) {
    try {
      const result = await redis.set(`sepay:tx:${txKey}`, '1', { nx: true, ex: 60 * 60 * 24 * 30 })
      if (result === null) {
        return false
      }
    } catch (err) {
      console.warn('[VIP PAYMENT WEBHOOK] Lỗi Redis idempotency, dùng fallback:', err)
    }
  }

  processedTxMemory.add(txKey)
  if (processedTxMemory.size > 5000) {
    const first = processedTxMemory.values().next().value
    if (first) processedTxMemory.delete(first)
  }
  return true
}

export async function GET() {
  return NextResponse.json({
    status: 'ready',
    service: 'Dữ Liệu Đầu Tư - Automatic VIP Payment Webhook',
  })
}

export async function POST(req: NextRequest) {
  try {
    // 1. Fail-closed: BẮT BUỘC phải có PAYMENT_WEBHOOK_SECRET và xác thực constant-time qua HTTP header
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim()
    if (!webhookSecret) {
      console.error('[VIP PAYMENT WEBHOOK] Thiếu biến môi trường PAYMENT_WEBHOOK_SECRET — từ chối mọi giao dịch để bảo mật.')
      return NextResponse.json(
        { error: 'Webhook chưa được cấu hình mã xác thực bảo mật trên máy chủ.' },
        { status: 503 }
      )
    }

    const authHeader = (req.headers.get('authorization') || '').trim()
    const secretHeader = (
      req.headers.get('x-api-key') ||
      req.headers.get('x-sepay-key') ||
      ''
    ).trim()

    // SePay dùng chuẩn: Authorization: Apikey <API_KEY>
    const isAuthorized =
      safeSecretEqual(authHeader, `Apikey ${webhookSecret}`) ||
      safeSecretEqual(authHeader, `Bearer ${webhookSecret}`) ||
      safeSecretEqual(authHeader, webhookSecret) ||
      safeSecretEqual(secretHeader, webhookSecret)

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Truy cập Webhook bị từ chối: Sai mã xác thực secret' },
        { status: 401 }
      )
    }

    const body = await req.json().catch(() => ({}))

    // 2. Bỏ qua giao dịch tiền RA (transferType === 'out') của SePay
    const transferType = String(body.transferType || body.data?.[0]?.transferType || '').toLowerCase()
    if (transferType && transferType !== 'in') {
      return NextResponse.json({
        success: true,
        ignored: true,
        message: `Bỏ qua giao dịch loại "${transferType}" (không phải tiền vào).`,
      })
    }

    // 3. Trích xuất nội dung, số tiền và mã giao dịch (Hỗ trợ SePay & Casso)
    const rawContent: string = String(
      body.content ||
        body.description ||
        body.data?.[0]?.description ||
        body.data?.[0]?.content ||
        ''
    ).trim()

    const rawAmount: number = Number(
      body.transferAmount ??
        body.amount ??
        body.data?.[0]?.amount ??
        body.data?.[0]?.transferAmount ??
        0
    )

    const txId = String(
      body.id ||
        body.referenceCode ||
        body.data?.[0]?.id ||
        body.data?.[0]?.tid ||
        ''
    ).trim()

    const gateway = String(body.gateway || body.bank_brand_name || 'TPBank / SePay')

    if (!rawContent) {
      return NextResponse.json(
        { error: 'Không tìm thấy nội dung chuyển khoản trong body payload' },
        { status: 400 }
      )
    }

    // 4. Chống xử lý trùng lặp nếu SePay/Casso retry webhook
    if (txId) {
      const claimed = await claimTransactionId(txId)
      if (!claimed) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          message: `Giao dịch ${txId} đã được xử lý trước đó.`,
        })
      }
    }

    // 5. Kiểm tra số tiền hợp lệ (tối thiểu 95.000đ)
    const planInfo = resolveVipPlanByAmount(rawAmount)
    if (!planInfo) {
      await sendDiscordNotification({
        title: '⚠️ Tiền vào chưa đủ mức VIP (95.000 đ)',
        color: 0xf59e0b,
        fields: [
          { name: 'Số tiền', value: formatVnd(rawAmount), inline: true },
          { name: 'Ngân hàng', value: gateway, inline: true },
          { name: 'Nội dung CK', value: `\`${rawContent.slice(0, 200)}\``, inline: false },
          { name: 'Xử lý nhanh', value: `${SITE_URL}/admin`, inline: false },
        ],
      })

      return NextResponse.json({
        success: false,
        message: `Số tiền ${formatVnd(rawAmount)} nhỏ hơn mức tối thiểu ${formatVnd(MIN_VIP_AMOUNT)} để kích hoạt VIP.`,
        rawAmount,
        rawContent,
      })
    }

    // 6. Phân tích cú pháp: nap <ten_tai_khoan>
    const accountIdentifier = extractAccountIdentifier(rawContent)
    if (!accountIdentifier) {
      await sendDiscordNotification({
        title: '⚠️ Nhận tiền nhưng khách GHI SAI CÚ PHÁP',
        description: 'Khách chuyển tiền nhưng thiếu cú pháp `nap <tên_tài_khoản>`. Hãy kiểm tra và nâng cấp 1 chạm trên trang Admin.',
        color: 0xf59e0b,
        fields: [
          { name: 'Số tiền', value: formatVnd(rawAmount), inline: true },
          { name: 'Gói tương ứng', value: planInfo.planName, inline: true },
          { name: 'Nội dung CK', value: `\`${rawContent.slice(0, 200)}\``, inline: false },
          { name: 'Nâng cấp nhanh', value: `${SITE_URL}/admin`, inline: false },
        ],
      })

      return NextResponse.json({
        success: false,
        message: 'Nội dung chuyển khoản không khớp cú pháp "nap <tên tài khoản>"',
        rawContent,
      })
    }

    // 7. Khởi tạo Supabase Admin Client & tìm người dùng
    const adminSb = createAdminClient()
    if (!adminSb) {
      return NextResponse.json(
        { error: 'Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server' },
        { status: 500 }
      )
    }

    const users = await listAllUsers(adminSb)
    const matchResult = findMatchingUser(users, accountIdentifier)
    const matchedUser = matchResult.user

    if (!matchedUser) {
      const isAmbiguous = Boolean(matchResult.ambiguousEmails && matchResult.ambiguousEmails.length > 1)
      await sendDiscordNotification({
        title: isAmbiguous
          ? '⚠️ Nhận tiền nhưng TRÙNG TÊN TÀI KHOẢN (Cần duyệt tay)'
          : '⚠️ Nhận tiền nhưng KHÔNG TÌM THẤY TÀI KHOẢN',
        description: isAmbiguous
          ? `Cú pháp \`nap ${accountIdentifier}\` khớp nhiều tài khoản (${matchResult.ambiguousEmails!.join(', ')}). Hệ thống tạm dừng tự kích hoạt để tránh cộng nhầm VIP.`
          : `Tìm thấy cú pháp \`nap ${accountIdentifier}\` nhưng không khớp user nào trên Supabase.`,
        color: 0xef4444,
        fields: [
          { name: 'Số tiền', value: formatVnd(rawAmount), inline: true },
          { name: 'Gói', value: planInfo.planName, inline: true },
          { name: 'Nội dung CK', value: `\`${rawContent.slice(0, 200)}\``, inline: false },
          { name: 'Nâng cấp tay', value: `${SITE_URL}/admin`, inline: false },
        ],
      })

      return NextResponse.json({
        success: false,
        ambiguous: isAmbiguous,
        message: isAmbiguous
          ? `Cú pháp nap "${accountIdentifier}" trùng nhiều tài khoản. Đã gửi cảnh báo để quản trị viên xác minh và kích hoạt thủ công.`
          : `Đã tìm thấy cú pháp nap "${accountIdentifier}", nhưng không tìm thấy tài khoản tương ứng trong hệ thống.`,
        accountIdentifier,
      })
    }

    // Kiểm tra chống trùng theo metadata lưu bền vững trong Supabase
    const previousTxIds: string[] = Array.isArray(matchedUser.app_metadata?.processed_tx_ids)
      ? matchedUser.app_metadata.processed_tx_ids
      : []
    if (txId && previousTxIds.includes(txId)) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        message: `Giao dịch ${txId} đã được ghi nhận trước đó cho ${matchedUser.email}.`,
      })
    }

    // 8. Tính toán thời hạn VIP được cộng thêm (CHỈ đọc từ app_metadata do server kiểm soát)
    const existingUntilStr =
      matchedUser.app_metadata?.vip_until ||
      matchedUser.app_metadata?.expires_at

    let baseTimestamp = Date.now()
    if (existingUntilStr && typeof existingUntilStr === 'string') {
      const existingTime = new Date(existingUntilStr).getTime()
      if (!Number.isNaN(existingTime) && existingTime > baseTimestamp) {
        baseTimestamp = existingTime
      }
    }

    const nowIso = new Date().toISOString()
    const newVipUntil = new Date(baseTimestamp + planInfo.days * 24 * 60 * 60 * 1000)
    const vipUntilFormatted = newVipUntil.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })

    const nextProcessedTxIds = txId
      ? [...previousTxIds.slice(-19), txId]
      : previousTxIds

    // 9. Cập nhật quyền VIP tức thì vào cả app_metadata và user_metadata
    const updatePayload = {
      is_vip: true,
      plan: planInfo.planId,
      status: 'active',
      vip_since: matchedUser.app_metadata?.vip_since || nowIso,
      vip_until: newVipUntil.toISOString(),
      expires_at: newVipUntil.toISOString(),
      updated_at: nowIso,
      last_payment: {
        txId: txId || null,
        amount: rawAmount,
        content: rawContent,
        gateway,
        referenceCode: body.referenceCode || body.data?.[0]?.tid || txId || null,
        paidAt: nowIso,
      },
    }

    const { error: updateErr } = await adminSb.auth.admin.updateUserById(matchedUser.id, {
      app_metadata: {
        ...(matchedUser.app_metadata || {}),
        ...updatePayload,
        processed_tx_ids: nextProcessedTxIds,
      },
      user_metadata: {
        ...(matchedUser.user_metadata || {}),
        ...updatePayload,
      },
    })

    if (updateErr) {
      console.error('[VIP PAYMENT WEBHOOK] Lỗi cập nhật Supabase user:', updateErr)
      return NextResponse.json(
        { error: 'Lỗi cập nhật quyền VIP cho người dùng' },
        { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
      )
    }

    console.log(
      `[VIP PAYMENT WEBHOOK] Kích hoạt thành công ${planInfo.planName} cho user: ${matchedUser.email} (Hạn đến: ${vipUntilFormatted})`
    )

    // 10. Thông báo tức thì qua Discord cho Admin
    await sendDiscordNotification({
      title: '💰 Khách vừa thanh toán & TỰ ĐỘNG LÊN VIP!',
      color: 0x10b981,
      fields: [
        { name: 'Khách hàng', value: matchedUser.email || matchedUser.id, inline: true },
        { name: 'Số tiền', value: formatVnd(rawAmount), inline: true },
        { name: 'Gói kích hoạt', value: `${planInfo.planName} (+${planInfo.days} ngày)`, inline: true },
        { name: 'Hạn VIP mới', value: vipUntilFormatted, inline: true },
        { name: 'Cổng / Ngân hàng', value: gateway, inline: true },
        { name: 'Mã GD', value: txId || 'Không có', inline: true },
      ],
      footer: 'Dữ Liệu Đầu Tư • Tự động kích hoạt VIP',
    })

    return NextResponse.json({
      success: true,
      message: `Kích hoạt thành công ${planInfo.planName} cho tài khoản ${matchedUser.email}`,
      user: {
        id: matchedUser.id,
        email: matchedUser.email,
        accountIdentifier,
      },
      plan: planInfo.planId,
      daysAdded: planInfo.days,
      vipUntil: newVipUntil.toISOString(),
      vipUntilFormatted,
    })
  } catch (error: any) {
    console.error('[VIP PAYMENT WEBHOOK] Lỗi xử lý:', error)
    return NextResponse.json(
      { error: 'Lỗi máy chủ khi xử lý giao dịch Webhook' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } }
    )
  }
}
