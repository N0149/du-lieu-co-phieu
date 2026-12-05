// ─────────────────────────────────────────────────────────────────────────────
// lib/rate-limiter.ts — Giới hạn số lượt hỏi AI & MCP (Upstash Redis + In-Memory Fallback)
// ─────────────────────────────────────────────────────────────────────────────

import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

const hasRedis = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
)

const redis = hasRedis
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null

/** Giới hạn 40 lượt hỏi / ngày (24 giờ) cho người dùng miễn phí */
export const FREE_DAILY_LIMIT = 40

/** Giới hạn 5 lượt hỏi MCP / 24h cho người dùng miễn phí (Dùng thử trước khi lên VIP) */
export const MCP_FREE_DAILY_LIMIT = 5

/** Giới hạn 45 lượt gọi MCP / 24h cho thành viên VIP (đủ cho phân tích chuyên sâu, chống cào hàng loạt) */
export const MCP_VIP_DAILY_LIMIT = 45

/** Giới hạn số mã cổ phiếu khác nhau được tra cứu qua MCP trong 24h */
export const MCP_FREE_MAX_TICKERS = 3
export const MCP_VIP_MAX_TICKERS = 15

/** Giới hạn 150 lượt hỏi AI Chat trên web / ngày cho thành viên VIP */
export const VIP_DAILY_LIMIT = 150

export const freeRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(FREE_DAILY_LIMIT, '1 d'),
      prefix: '@ratelimit:free',
      analytics: true,
    })
  : null

export const vipRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(VIP_DAILY_LIMIT, '1 d'),
      prefix: '@ratelimit:vip',
      analytics: true,
    })
  : null

export const mcpRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(MCP_FREE_DAILY_LIMIT, '1 d'),
      prefix: '@ratelimit:mcp_v3',
      analytics: true,
    })
  : null

export const mcpVipRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(MCP_VIP_DAILY_LIMIT, '1 d'),
      prefix: '@ratelimit:mcp_vip_v1',
      analytics: true,
    })
  : null

export type RateLimitResult = {
  success: boolean
  limit: number
  remaining: number
  reset: number
}

// In-Memory Fallback đảm bảo luôn giới hạn được kể cả khi chưa cấu hình Redis
type InMemoryUsage = {
  count: number
  windowStart: number
}
const inMemoryUsageMap = new Map<string, InMemoryUsage>()

// Dọn dẹp cache RAM cũ mỗi 30 phút
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [key, record] of inMemoryUsageMap.entries()) {
      if (now - record.windowStart > 24 * 60 * 60 * 1000) {
        inMemoryUsageMap.delete(key)
      }
    }
  }, 30 * 60 * 1000)
}

function checkInMemoryFallback(identifier: string, limit: number): RateLimitResult {
  const now = Date.now()
  const windowMs = 24 * 60 * 60 * 1000 // 24 giờ
  let record = inMemoryUsageMap.get(identifier)

  if (!record || now - record.windowStart >= windowMs) {
    record = { count: 1, windowStart: now }
    inMemoryUsageMap.set(identifier, record)
    return {
      success: true,
      limit,
      remaining: limit - 1,
      reset: Math.ceil((now + windowMs) / 1000),
    }
  }

  record.count += 1
  const remaining = Math.max(0, limit - record.count)
  const reset = Math.ceil((record.windowStart + windowMs) / 1000)

  if (record.count > limit) {
    return {
      success: false,
      limit,
      remaining: 0,
      reset,
    }
  }

  return {
    success: true,
    limit,
    remaining,
    reset,
  }
}

/**
 * Kiểm tra giới hạn số lượt hỏi AI trên website.
 * - Người dùng miễn phí (Khách vãng lai / Dùng thử): 40 lượt / 24 giờ.
 * - Thành viên VIP: 150 lượt / 24 giờ.
 */
export async function checkRateLimit(
  identifier: string,
  isVip: boolean = false
): Promise<RateLimitResult> {
  const limit = isVip ? VIP_DAILY_LIMIT : FREE_DAILY_LIMIT
  const limiter = isVip ? vipRateLimiter : freeRateLimiter

  if (!limiter) {
    return checkInMemoryFallback(`ai:${identifier}`, limit)
  }

  try {
    const res = await limiter.limit(identifier)
    return {
      success: res.success,
      limit: res.limit,
      remaining: res.remaining,
      reset: res.reset,
    }
  } catch (err) {
    console.warn('[rate-limiter] Lỗi kết nối Upstash Redis, fallback in-memory:', err)
    return checkInMemoryFallback(`ai:${identifier}`, limit)
  }
}

/**
 * Kiểm tra giới hạn số lượt hỏi MCP (Google Gemini, Claude, v.v.).
 * - Miễn phí: 5 lượt / 24 giờ.
 * - VIP: 45 lượt / 24 giờ.
 */
export async function checkMcpDailyLimit(
  identifier: string,
  isVip: boolean = false
): Promise<RateLimitResult> {
  const limit = isVip ? MCP_VIP_DAILY_LIMIT : MCP_FREE_DAILY_LIMIT
  const limiter = isVip ? mcpVipRateLimiter : mcpRateLimiter

  if (!limiter) {
    return checkInMemoryFallback(`mcp:${identifier}`, limit)
  }

  try {
    const limitPromise = limiter.limit(`mcp:${identifier}`)
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Rate limiter timeout')), 1500)
    )
    const res = (await Promise.race([limitPromise, timeoutPromise])) as {
      success: boolean
      limit: number
      remaining: number
      reset: number
    }
    return {
      success: res.success,
      limit: res.limit,
      remaining: res.remaining,
      reset: res.reset,
    }
  } catch (err) {
    console.warn('[rate-limiter] Lỗi kết nối Upstash Redis cho MCP, fallback in-memory:', err)
    return checkInMemoryFallback(`mcp:${identifier}`, limit)
  }
}

type TickerWindow = {
  tickers: Set<string>
  windowStart: number
}
const inMemoryTickerMap = new Map<string, TickerWindow>()

export type TickerQuotaResult = {
  allowed: boolean
  usedCount: number
  maxTickers: number
  tickers: string[]
}

/**
 * Kiểm tra giới hạn số MÃ CỔ PHIẾU KHÁC NHAU được tra cứu qua MCP trong 24h.
 * - Khách thường: tối đa 3 mã khác nhau / 24h
 * - VIP: tối đa 15 mã khác nhau / 24h (hỏi nhiều câu trên cùng 1 mã không bị trừ thêm)
 */
export async function checkMcpTickerQuota(
  identifier: string,
  symbols: string[],
  isVip: boolean = false
): Promise<TickerQuotaResult> {
  const maxTickers = isVip ? MCP_VIP_MAX_TICKERS : MCP_FREE_MAX_TICKERS
  const cleanSymbols = Array.from(
    new Set(
      symbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{3,5}$/.test(s))
    )
  )

  if (cleanSymbols.length === 0) {
    return { allowed: true, usedCount: 0, maxTickers, tickers: [] }
  }

  const dayKey = new Date().toISOString().slice(0, 10)
  const redisKey = `@ratelimit:mcp_tickers:${dayKey}:${identifier}`

  if (redis) {
    try {
      const existing = (await redis.smembers(redisKey)) as string[]
      const merged = new Set<string>(Array.isArray(existing) ? existing : [])
      for (const sym of cleanSymbols) merged.add(sym)

      if (merged.size > maxTickers) {
        return {
          allowed: false,
          usedCount: Array.isArray(existing) ? existing.length : merged.size,
          maxTickers,
          tickers: Array.from(merged),
        }
      }

      await redis.sadd(redisKey, ...(cleanSymbols as [string, ...string[]]))
      await redis.expire(redisKey, 60 * 60 * 24)
      return {
        allowed: true,
        usedCount: merged.size,
        maxTickers,
        tickers: Array.from(merged),
      }
    } catch (err) {
      console.warn('[rate-limiter] Lỗi Redis checkMcpTickerQuota, dùng fallback RAM:', err)
    }
  }

  const now = Date.now()
  const windowMs = 24 * 60 * 60 * 1000
  const memKey = `${dayKey}:${identifier}`
  let rec = inMemoryTickerMap.get(memKey)
  if (!rec || now - rec.windowStart >= windowMs) {
    rec = { tickers: new Set<string>(), windowStart: now }
    inMemoryTickerMap.set(memKey, rec)
  }

  const preview = new Set(rec.tickers)
  for (const sym of cleanSymbols) preview.add(sym)

  if (preview.size > maxTickers) {
    return {
      allowed: false,
      usedCount: rec.tickers.size,
      maxTickers,
      tickers: Array.from(preview),
    }
  }

  for (const sym of cleanSymbols) rec.tickers.add(sym)
  return {
    allowed: true,
    usedCount: rec.tickers.size,
    maxTickers,
    tickers: Array.from(rec.tickers),
  }
}
