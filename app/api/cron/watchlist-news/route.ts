import { NextRequest, NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRequestSupabaseUser } from '@/lib/supabase/server'
import { ADMIN_EMAILS, isAdminEmail } from '@/lib/admin-auth'
import { getLiveMarketDisclosures } from '@/lib/disclosures'
import { fetchAllFinancialNews } from '@/lib/news-service'
import { getInsiderActions } from '@/lib/insider-actions-service'
import { sendDiscordEmbeds, type DiscordNotifyOptions } from '@/lib/discord-notify'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const WATCHLIST_OWNER_EMAIL = ADMIN_EMAILS[0] || 'trungnhat232@gmail.com'
const REDIS_SEEN_KEY = '@watchlist_news:seen_v1'
const REDIS_INIT_KEY = '@watchlist_news:initialized_v1'

const hasRedis = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
)
const redis = hasRedis
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null

const memorySeenIds = new Set<string>()
let memoryInitialized = false
let cachedAdminUserId: string | null = null

interface AlertCandidate {
  id: string
  ticker: string
  kind: 'CBTT' | 'TIN_TUC' | 'NOI_BO'
  kindLabel: string
  title: string
  timeLabel: string
  sortTimestamp: number
  url: string
  source: string
  color: number
}

function parseFlexibleTime(str?: string): number {
  if (!str) return 0
  // dd/mm/yyyy
  const vnMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  if (vnMatch) {
    const d = new Date(`${vnMatch[3]}-${vnMatch[2]}-${vnMatch[1]}T09:00:00+07:00`)
    if (!Number.isNaN(d.getTime())) return d.getTime()
  }
  const iso = new Date(str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') + '+07:00' : str)
  return Number.isNaN(iso.getTime()) ? 0 : iso.getTime()
}

async function verifyCronOrAdminAccess(req: NextRequest): Promise<boolean> {
  // 1. Secret header / query (cho GitHub Actions / Vercel Cron)
  const expectedSecrets = [
    process.env.CRON_SECRET?.trim(),
    process.env.PAYMENT_WEBHOOK_SECRET?.trim(),
  ].filter(Boolean) as string[]

  if (expectedSecrets.length > 0) {
    const authHeader = (req.headers.get('authorization') || '').trim()
    const xCronSecret = (req.headers.get('x-cron-secret') || '').trim()
    const urlSecret = (req.nextUrl.searchParams.get('secret') || '').trim()

    for (const sec of expectedSecrets) {
      if (
        authHeader === `Bearer ${sec}` ||
        authHeader === `Apikey ${sec}` ||
        authHeader === sec ||
        xCronSecret === sec ||
        urlSecret === sec
      ) {
        return true
      }
    }
  }

  // 2. Hoặc phiên đăng nhập Admin trực tiếp từ trang /admin
  try {
    const { user } = await getRequestSupabaseUser(req)
    if (user?.email && isAdminEmail(user.email)) {
      return true
    }
  } catch {}

  return false
}

async function getAdminWatchlistTickers(): Promise<Set<string>> {
  const adminSb = createAdminClient()
  if (!adminSb) {
    throw new Error('Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server.')
  }

  if (!cachedAdminUserId) {
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await adminSb.auth.admin.listUsers({ page, perPage: 1000 })
      if (error) throw new Error(error.message)
      const users = data?.users || []
      const found = users.find(
        (u) => (u.email || '').toLowerCase() === WATCHLIST_OWNER_EMAIL.toLowerCase()
      )
      if (found) {
        cachedAdminUserId = found.id
        break
      }
      if (users.length < 1000) break
    }
  }

  if (!cachedAdminUserId) {
    throw new Error(`Không tìm thấy tài khoản ${WATCHLIST_OWNER_EMAIL} trên Supabase.`)
  }

  const { data: rows, error: wlErr } = await adminSb
    .from('watchlist_items')
    .select('ticker')
    .eq('user_id', cachedAdminUserId)

  if (wlErr) {
    throw new Error(`Lỗi đọc watchlist_items: ${wlErr.message}`)
  }

  return new Set(
    (rows || [])
      .map((r: any) => String(r.ticker || '').trim().toUpperCase())
      .filter(Boolean)
  )
}

async function filterUnseenIds(candidates: AlertCandidate[]): Promise<{
  isFirstRun: boolean
  unseen: AlertCandidate[]
}> {
  if (candidates.length === 0) {
    return { isFirstRun: false, unseen: [] }
  }

  if (redis) {
    try {
      const initialized = await redis.get(REDIS_INIT_KEY)
      const existing = (await redis.smembers(REDIS_SEEN_KEY)) as string[]
      const seenSet = new Set<string>(Array.isArray(existing) ? existing : [])
      const unseen = candidates.filter((c) => !seenSet.has(c.id))

      // Đánh dấu toàn bộ candidates hiện tại đã thấy (giữ TTL 14 ngày)
      const idsToSave = candidates.map((c) => c.id)
      if (idsToSave.length > 0) {
        await redis.sadd(REDIS_SEEN_KEY, ...(idsToSave as [string, ...string[]]))
        await redis.expire(REDIS_SEEN_KEY, 60 * 60 * 24 * 14)
      }
      if (!initialized) {
        await redis.set(REDIS_INIT_KEY, new Date().toISOString())
        return { isFirstRun: true, unseen }
      }
      return { isFirstRun: false, unseen }
    } catch (err) {
      console.warn('[WatchlistNewsCron] Lỗi Upstash Redis, fallback RAM:', err)
    }
  }

  const wasInit = memoryInitialized
  memoryInitialized = true
  const unseen = candidates.filter((c) => !memorySeenIds.has(c.id))
  for (const c of candidates) memorySeenIds.add(c.id)
  return { isFirstRun: !wasInit, unseen }
}

async function runWatchlistNewsCheck(manualTest = false) {
  const watchlistSet = await getAdminWatchlistTickers()
  if (watchlistSet.size === 0) {
    return {
      success: true,
      watchlistCount: 0,
      newItemsCount: 0,
      sentCount: 0,
      message: 'Watchlist hiện đang trống.',
    }
  }

  // Quét song song 3 nguồn live giống hệt trang /tin-tuc
  const [disclosuresRes, newsRes, insidersRes] = await Promise.allSettled([
    getLiveMarketDisclosures({ limit: 350, forceRefresh: true }),
    fetchAllFinancialNews(true),
    getInsiderActions({ force: true, limit: 80 }),
  ])

  const candidates: AlertCandidate[] = []
  const nowMs = Date.now()
  const cutoffMs = nowMs - 48 * 60 * 60 * 1000 // Chỉ xét tin trong 48h gần nhất

  // 1. Công bố thông tin (CBTT, Cổ tức, Nghị quyết, BCTC...)
  if (disclosuresRes.status === 'fulfilled') {
    for (const d of disclosuresRes.value || []) {
      const sym = String(d.symbol || '').toUpperCase().trim()
      if (!sym || !watchlistSet.has(sym)) continue
      const ts = parseFlexibleTime(d.published_at)
      if (ts > 0 && ts < cutoffMs) continue

      const isSpecial =
        d.doc_type === 'CO_TUC' ||
        d.doc_type === 'NGHI_QUYET_HDQT' ||
        d.doc_type === 'GIAO_DICH_NOI_BO' ||
        d.doc_type === 'CANH_BAO_KIEM_SOAT'

      candidates.push({
        id: `cbtt:${d.id || `${sym}:${d.title}`}`,
        ticker: sym,
        kind: 'CBTT',
        kindLabel: d.doc_type_label || d.doc_type || 'Công bố thông tin',
        title: d.title,
        timeLabel: d.published_at || 'Mới cập nhật',
        sortTimestamp: ts || nowMs,
        url: d.file_url || `https://www.dulieudautu.com/stock/${sym}`,
        source: d.exchange || 'CBTT',
        color:
          d.doc_type === 'CANH_BAO_KIEM_SOAT'
            ? 0xef4444
            : isSpecial
              ? 0xf59e0b
              : 0x10b981,
      })
    }
  }

  // 2. Tin tức báo chí tài chính (CafeF, VnEconomy, Vietstock, Vietnambiz, VietnamFinance)
  if (newsRes.status === 'fulfilled') {
    for (const n of newsRes.value || []) {
      const matchedTickers = (n.tickers || [])
        .map((t) => String(t.ticker || '').toUpperCase().trim())
        .filter((t) => watchlistSet.has(t))

      if (matchedTickers.length === 0) continue
      const ts = parseFlexibleTime(n.pubDate)
      if (ts > 0 && ts < cutoffMs) continue

      const primaryTicker = matchedTickers[0]
      candidates.push({
        id: `news:${n.id || n.link}`,
        ticker: matchedTickers.slice(0, 3).join(', '),
        kind: 'TIN_TUC',
        kindLabel: `Tin tức • ${n.source}`,
        title: n.title,
        timeLabel: n.relativeTime || new Date(ts || nowMs).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
        sortTimestamp: ts || nowMs,
        url: n.link || `https://www.dulieudautu.com/stock/${primaryTicker}`,
        source: n.source,
        color: 0x3b82f6,
      })
    }
  }

  // 3. Giao dịch nội bộ lãnh đạo & cổ đông lớn
  if (insidersRes.status === 'fulfilled') {
    for (const it of insidersRes.value || []) {
      const sym = String(it.symbol || '').toUpperCase().trim()
      if (!sym || !watchlistSet.has(sym)) continue
      const ts = parseFlexibleTime(it.date)
      if (ts > 0 && ts < cutoffMs) continue

      candidates.push({
        id: `insider:${it.id}`,
        ticker: sym,
        kind: 'NOI_BO',
        kindLabel: `Giao dịch nội bộ (${it.actionType === 'BUY' ? 'MUA' : it.actionType === 'SELL' ? 'BÁN' : 'GD'})`,
        title: `${it.name} (${it.position}) — ${it.transaction} ${it.sharesFormatted} cp${it.estimatedValue ? ` (~${it.estimatedValue.toFixed(1)} tỷ)` : ''}`,
        timeLabel: it.date,
        sortTimestamp: ts || nowMs,
        url: `https://www.dulieudautu.com/stock/${sym}`,
        source: 'Giao dịch nội bộ',
        color: it.actionType === 'BUY' ? 0x10b981 : it.actionType === 'SELL' ? 0xef4444 : 0xf59e0b,
      })
    }
  }

  // Sắp xếp mới nhất trước
  candidates.sort((a, b) => b.sortTimestamp - a.sortTimestamp)

  const { isFirstRun, unseen } = await filterUnseenIds(candidates)

  // Lần chạy khởi tạo đầu tiên: chỉ gửi tối đa 6 tin mới nhất để làm mốc, tránh spam 100+ tin cũ
  const toSend = isFirstRun ? unseen.slice(0, 6) : unseen.slice(0, 30)

  if (toSend.length === 0) {
    if (manualTest) {
      await sendDiscordEmbeds([
        {
          title: `✅ Đã quét ${watchlistSet.size} mã Watchlist — Không có tin mới`,
          description: `Hệ thống vừa kiểm tra 3 nguồn tin (CBTT, Báo tài chính, Giao dịch nội bộ) cho ${watchlistSet.size} mã của ${WATCHLIST_OWNER_EMAIL}. Hiện chưa phát sinh tin mới chưa báo.`,
          color: 0x64748b,
          footer: 'Dữ Liệu Đầu Tư • Watchlist Cloud Monitor',
        },
      ])
    }
    return {
      success: true,
      watchlistCount: watchlistSet.size,
      scannedCandidates: candidates.length,
      newItemsCount: 0,
      sentCount: 0,
      isFirstRun,
    }
  }

  const buildEmbed = (item: AlertCandidate): DiscordNotifyOptions => ({
    title: `${item.kindLabel} • [${item.ticker}]`,
    description: item.title,
    url: item.url,
    color: item.color,
    fields: [
      { name: 'Thời gian', value: item.timeLabel, inline: true },
      { name: 'Mở nhanh', value: `[Xem chi tiết](${item.url})`, inline: true },
    ],
    footer: `Watchlist ${watchlistSet.size} mã (${WATCHLIST_OWNER_EMAIL})`,
  })

  let ok = true
  if (toSend.length <= 3) {
    // Gửi từng tin với tiêu đề thật ngay trên dòng đầu (content) để điện thoại & smartwatch đọc được trọn tin
    for (let i = 0; i < toSend.length; i++) {
      const item = toSend[i]
      const cleanTitle = item.title.replace(/\s+/g, ' ').trim().slice(0, 175)
      const icon = item.kind === 'NOI_BO' ? '👤' : item.kind === 'TIN_TUC' ? '📰' : '🔔'
      const sent = await sendDiscordEmbeds([buildEmbed(item)], `${icon} **[${item.ticker}] ${cleanTitle}**`)
      if (!sent) ok = false
      if (i + 1 < toSend.length) {
        await new Promise((r) => setTimeout(r, 350))
      }
    }
  } else {
    const embeds = toSend.map(buildEmbed)
    const first = toSend[0]
    const firstTitle = first.title.replace(/\s+/g, ' ').trim().slice(0, 130)
    const extraTickers = Array.from(new Set(toSend.slice(1).map((x) => x.ticker))).slice(0, 6).join(', ')
    const headerText = isFirstRun
      ? `🚀 **[${first.ticker}] ${firstTitle}** (+${toSend.length - 1} tin mốc Watchlist ${watchlistSet.size} mã)`
      : `🔔 **[${first.ticker}] ${firstTitle}** (+${toSend.length - 1} tin mới: ${extraTickers})`
    ok = await sendDiscordEmbeds(embeds, headerText)
  }

  return {
    success: ok,
    watchlistCount: watchlistSet.size,
    scannedCandidates: candidates.length,
    newItemsCount: unseen.length,
    sentCount: toSend.length,
    isFirstRun,
  }
}

export async function GET(req: NextRequest) {
  const authorized = await verifyCronOrAdminAccess(req)
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const manualTest = req.nextUrl.searchParams.get('manual') === '1'
    const result = await runWatchlistNewsCheck(manualTest)
    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[WatchlistNewsCron] Lỗi:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'Internal error' },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  return GET(req)
}
