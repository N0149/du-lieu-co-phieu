// lib/content-guard.ts
// Bảo vệ tài sản trí tuệ lõi ở tầng Server:
// 1. Không gửi toàn văn VIP/Member xuống trình duyệt khi chưa đủ quyền (tránh xem View Source / DevTools / giả Referer).
// 2. Chống cào hàng loạt bằng giới hạn số mã cổ phiếu khác nhau / 24h theo tài khoản (Upstash Redis + cảnh báo Discord).

import { Redis } from '@upstash/redis'
import { isAdminEmail, isVipUser } from '@/lib/admin-auth'
import { TIER_QUOTAS } from '@/lib/entitlements'
import { sendDiscordNotification } from '@/lib/discord-notify'
import type { UserAuthProfile } from '@/lib/article-interactions-service'
import {
  sanitizeNghienCuuAiReportForPublic,
  type NghienCuuAiDetail,
} from '@/lib/nghien-cuu-ai-service'
import type { BctcReportData } from '@/lib/bctc-service'
import type { BctnReportData } from '@/lib/bctn-service'
import type { AgmReportData } from '@/lib/agm-service'

const hasRedis = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
)
const redis = hasRedis
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null

const MEMBER_MAX_DOC_TICKERS_PER_DAY = TIER_QUOTAS.webDocsDailyTickers.member
const VIP_MAX_DOC_TICKERS_PER_DAY = TIER_QUOTAS.webDocsDailyTickers.vip
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://dulieudautu.com').replace(/\/$/, '')

const memTickerMap = new Map<string, { tickers: Set<string>; windowStart: number }>()
const alertCooldown = new Map<string, number>()

function getVnDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
  }
}

if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [k, v] of memTickerMap.entries()) {
      if (now - v.windowStart > 24 * 60 * 60 * 1000) memTickerMap.delete(k)
    }
    for (const [k, ts] of alertCooldown.entries()) {
      if (now - ts > 60 * 60 * 1000) alertCooldown.delete(k)
    }
  }, 30 * 60 * 1000)
}

export interface DocQuotaCheckResult {
  allowed: boolean
  usedCount: number
  maxTickers: number
}

/**
 * Giới hạn số mã cổ phiếu khác nhau mà 1 tài khoản web có thể tải tài liệu sâu (BCTC/BCTN/AGM/AI) trong 24h.
 * - Admin: không giới hạn
 * - VIP: tối đa 80 mã khác nhau / 24h
 * - Thành viên miễn phí: tối đa 25 mã khác nhau / 24h
 */
export async function checkWebDocumentQuota(
  user: UserAuthProfile,
  ticker: string,
  docKind: 'BCTC' | 'BCTN' | 'AGM' | 'AI_RESEARCH',
  clientIp = ''
): Promise<DocQuotaCheckResult> {
  if (isAdminEmail(user.email)) {
    return { allowed: true, usedCount: 0, maxTickers: 9999 }
  }

  const sym = ticker.toUpperCase().trim()
  const vip = Boolean(user.isVip) || isVipUser(user)
  const maxTickers = vip ? VIP_MAX_DOC_TICKERS_PER_DAY : MEMBER_MAX_DOC_TICKERS_PER_DAY
  const dayKey = getVnDateKey()
  const userKey = user.id || user.email
  const redisKey = `@ratelimit:web_docs:${dayKey}:${userKey}`

  let usedCount = 0
  let allowed = true
  let tickersList: string[] = [sym]
  let checkedByRedis = false

  if (redis) {
    try {
      const existing = (await redis.smembers(redisKey)) as string[]
      const merged = new Set<string>(Array.isArray(existing) ? existing : [])
      merged.add(sym)
      usedCount = merged.size
      tickersList = Array.from(merged)
      if (merged.size > maxTickers) {
        allowed = false
      } else {
        await redis.sadd(redisKey, sym)
        await redis.expire(redisKey, 60 * 60 * 24)
      }
      checkedByRedis = true
    } catch {
      // Redis lỗi/timeout -> tự động fallback xuống giới hạn in-memory bên dưới
      checkedByRedis = false
    }
  }

  if (!checkedByRedis) {
    const now = Date.now()
    const memKey = `${dayKey}:${userKey}`
    let rec = memTickerMap.get(memKey)
    if (!rec || now - rec.windowStart >= 24 * 60 * 60 * 1000) {
      rec = { tickers: new Set<string>(), windowStart: now }
      memTickerMap.set(memKey, rec)
    }
    const preview = new Set(rec.tickers)
    preview.add(sym)
    usedCount = preview.size
    tickersList = Array.from(preview)
    if (preview.size > maxTickers) {
      allowed = false
    } else {
      rec.tickers.add(sym)
    }
  }

  if (!allowed) {
    const lastAlert = alertCooldown.get(userKey) || 0
    if (Date.now() - lastAlert > 30 * 60 * 1000) {
      alertCooldown.set(userKey, Date.now())
      await sendDiscordNotification({
        title: '🚨 Chặn nghi vấn cào tài liệu hàng loạt trên Web',
        description: `Tài khoản đã chạm giới hạn **${maxTickers} mã khác nhau/24h** khi gọi API **${docKind}**.`,
        color: 0xef4444,
        fields: [
          { name: 'Tài khoản', value: user.email || user.id, inline: true },
          { name: 'Gói', value: vip ? 'VIP' : 'Miễn phí', inline: true },
          { name: 'IP', value: clientIp || 'unknown', inline: true },
          { name: `Các mã gần đây (${tickersList.length})`, value: tickersList.slice(0, 30).join(', '), inline: false },
          { name: 'Quản lý Admin', value: `${SITE_URL}/admin`, inline: false },
        ],
      })
    }
  }

  return { allowed, usedCount, maxTickers }
}

const LOCKED_SECTION_HTML =
  '<p><em>Nội dung chi tiết được bảo vệ cho thành viên đăng nhập tại dulieudautu.com. Vui lòng đăng nhập để xem đầy đủ bảng số liệu và thuyết minh.</em></p>'

export function buildLockedAiPreviewHtml(summary?: string | null): string {
  const safeSummary = (summary || 'Báo cáo nghiên cứu chuyên sâu AI và mô hình định giá tài sản ngầm RNAV độc quyền dành riêng cho Hội viên VIP.')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  return [
    `<h2>Tổng quan định giá &amp; Luận điểm cốt lõi</h2>`,
    `<p>${safeSummary}</p>`,
    `<h3>1. Phân tích mô hình kinh doanh &amp; Lợi thế cạnh tranh</h3>`,
    `<p>Nội dung phân tích chuyên sâu 5 trụ cột, dự phóng doanh thu – lợi nhuận 3–5 năm và mô hình chiết khấu dòng tiền / RNAV được mở khóa tức thì cho Hội viên VIP.</p>`,
    `<h3>2. Định giá tài sản ngầm &amp; Kịch bản rủi ro</h3>`,
    `<p>Nâng cấp gói Hội viên VIP để đọc toàn văn báo cáo và bảng số liệu chi tiết.</p>`,
  ].join('\n')
}

export function sanitizeNghienCuuAiPreview(report: NghienCuuAiDetail): NghienCuuAiDetail & { isLockedPreview: true } {
  const safeBase = sanitizeNghienCuuAiReportForPublic(report)
  return {
    ...safeBase,
    markdown: '',
    contentHtml: buildLockedAiPreviewHtml(safeBase.summary),
    isLockedPreview: true,
  }
}

export function stripNghienCuuAiMarkdown(report: NghienCuuAiDetail): NghienCuuAiDetail {
  return {
    ...report,
    markdown: '',
  }
}

export function sanitizeBctcPreview(report: BctcReportData | null): BctcReportData | null {
  if (!report) return null
  return {
    ...report,
    sections: (report.sections || []).map((sec) => ({
      ...sec,
      rawMarkdown: '',
      contentHtml: LOCKED_SECTION_HTML,
    })),
    notes: [],
  }
}

export function stripBctcRawMarkdown(
  report: BctcReportData | null,
  options?: { preserveNotes?: boolean; notesOnly?: boolean }
): BctcReportData | null {
  if (!report) return null
  const preserveNotes = Boolean(options?.preserveNotes || options?.notesOnly)
  const notesOnly = Boolean(options?.notesOnly)
  return {
    ...report,
    sections: notesOnly
      ? []
      : (report.sections || []).map((sec) => ({
          ...sec,
          rawMarkdown: '',
        })),
    notes: preserveNotes
      ? (report.notes || []).map((n) => ({
          ...n,
          rawMarkdown: '',
        }))
      : undefined,
  }
}

export function sanitizeBctnPreview(report: BctnReportData | null): BctnReportData | null {
  if (!report) return null
  return {
    ...report,
    sections: (report.sections || []).map((sec) => ({
      ...sec,
      rawMarkdown: '',
      contentHtml: LOCKED_SECTION_HTML,
    })),
  }
}

export function stripBctnRawMarkdown(report: BctnReportData | null): BctnReportData | null {
  if (!report) return null
  return {
    ...report,
    sections: (report.sections || []).map((sec) => ({
      ...sec,
      rawMarkdown: '',
    })),
  }
}

export function sanitizeAgmPreview(report: AgmReportData | null): AgmReportData | null {
  if (!report) return null
  return {
    ...report,
    hasKtplInfo: report.hasKtplInfo ?? report.ktplRate != null,
    ktplRate: null,
    ktplVnd: null,
    sections: (report.sections || []).map((sec) => ({
      ...sec,
      rawMarkdown: '',
      contentHtml: LOCKED_SECTION_HTML,
    })),
  }
}

export function stripAgmRawMarkdown(report: AgmReportData | null, isVip = true): AgmReportData | null {
  if (!report) return null
  return {
    ...report,
    hasKtplInfo: report.hasKtplInfo ?? report.ktplRate != null,
    ktplRate: isVip ? report.ktplRate : null,
    ktplVnd: isVip ? report.ktplVnd : null,
    sections: (report.sections || []).map((sec) => ({
      ...sec,
      rawMarkdown: '',
    })),
  }
}
