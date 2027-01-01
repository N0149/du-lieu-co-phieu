// ─────────────────────────────────────────────────────────────────────────────
// app/mcp/route.ts — Remote Model Context Protocol (MCP) Server
// Hỗ trợ kết nối trực tiếp với Google Gemini Web, Claude, ChatGPT, Grok
// ─────────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from 'next/server'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { LATEST_PROTOCOL_VERSION, SUPPORTED_PROTOCOL_VERSIONS } from '@modelcontextprotocol/sdk/types.js'
import { createDulieudautuMcpServer } from '@/lib/mcp/server'
import {
  getBaseUrl,
  verifyAccessToken,
  MCP_CORS_HEADERS,
} from '@/lib/mcp/oauth'
import {
  checkMcpDailyLimit,
  checkMcpTickerQuota,
  MCP_FREE_DAILY_LIMIT,
  MCP_VIP_DAILY_LIMIT,
} from '@/lib/rate-limiter'
import { verifyLiveMcpVip } from '@/lib/mcp/vip-status'
import { sendDiscordNotification } from '@/lib/discord-notify'
import { isAdminEmail } from '@/lib/admin-auth'
import { checkInMemoryRateLimit, getClientIp, SCRAPER_USER_AGENTS } from '@/lib/security'

const MCP_ALERT_COOLDOWN_MS = 30 * 60 * 1000
const MAX_ALERT_COOLDOWN_ENTRIES = 1000
const mcpAlertCooldownMap = new Map<string, number>()

async function notifyMcpSuspiciousActivity(opts: {
  userKey: string
  email: string
  ip: string
  userAgent: string
  reason: string
  tickers?: string[]
}) {
  const now = Date.now()
  if (mcpAlertCooldownMap.size >= MAX_ALERT_COOLDOWN_ENTRIES) {
    for (const [k, ts] of mcpAlertCooldownMap.entries()) {
      if (now - ts >= MCP_ALERT_COOLDOWN_MS) mcpAlertCooldownMap.delete(k)
    }
    if (mcpAlertCooldownMap.size >= MAX_ALERT_COOLDOWN_ENTRIES) {
      const oldestKey = mcpAlertCooldownMap.keys().next().value
      if (oldestKey) mcpAlertCooldownMap.delete(oldestKey)
    }
  }

  const lastAlert = mcpAlertCooldownMap.get(opts.userKey) || 0
  if (now - lastAlert < MCP_ALERT_COOLDOWN_MS) return
  mcpAlertCooldownMap.set(opts.userKey, now)

  await sendDiscordNotification({
    title: '🚨 Cảnh báo hành vi bất thường trên MCP Server',
    description: opts.reason,
    color: 0xef4444,
    fields: [
      { name: 'Tài khoản', value: opts.email, inline: true },
      { name: 'IP', value: opts.ip || 'unknown', inline: true },
      { name: 'User-Agent', value: `\`${(opts.userAgent || 'none').slice(0, 120)}\``, inline: false },
      ...(opts.tickers && opts.tickers.length > 0
        ? [{ name: `Các mã đã gọi (${opts.tickers.length})`, value: opts.tickers.join(', ').slice(0, 500), inline: false }]
        : []),
      { name: 'Kiểm tra / Thu hồi VIP', value: 'https://www.dulieudautu.com/admin', inline: false },
    ],
  })
}

function extractRequestedSymbols(toolName: string, args: Record<string, any> | undefined): string[] {
  if (!args || typeof args !== 'object') return []
  const symbols: string[] = []
  if (typeof args.symbol === 'string') symbols.push(args.symbol)
  if (typeof args.ticker === 'string') symbols.push(args.ticker)
  if (Array.isArray(args.symbols)) {
    for (const s of args.symbols) {
      if (typeof s === 'string') symbols.push(s)
    }
  }
  if (Array.isArray(args.tickers)) {
    for (const s of args.tickers) {
      if (typeof s === 'string') symbols.push(s)
    }
  }
  void toolName
  return symbols
}

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Trích xuất và xác thực token truy cập từ Authorization Bearer header (không nhận qua query string để tránh lộ token trong log) */
function extractAuthToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization') || ''
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim()
    return token || null
  }
  return null
}

function checkMcpIpBurstLimit(req: NextRequest): NextResponse | null {
  const ip = getClientIp(req.headers)
  const limiter = checkInMemoryRateLimit(`rl:mcp-endpoint:${ip}`, {
    windowMs: 60_000,
    max: 120,
  })
  if (!limiter.success) {
    return new NextResponse(
      JSON.stringify({ error: 'too_many_requests', message: 'Tần suất yêu cầu quá cao. Vui lòng thử lại sau 1 phút.' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': '60',
          ...MCP_CORS_HEADERS,
        },
      }
    )
  }
  return null
}

/** Chuẩn hóa header MCP-Protocol-Version nếu client mới (vd Claude 2026-xx) gửi phiên bản vượt quá SDK hiện tại */
async function normalizeMcpRequest(req: NextRequest): Promise<Request> {
  const protoVer = req.headers.get('mcp-protocol-version')
  if (!protoVer || (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(protoVer)) {
    return req
  }
  const headers = new Headers(req.headers)
  headers.set('mcp-protocol-version', LATEST_PROTOCOL_VERSION)
  if (req.method === 'GET' || req.method === 'HEAD') {
    return new Request(req.url, { method: req.method, headers })
  }
  const bodyText = await req.text()
  return new Request(req.url, { method: req.method, headers, body: bodyText })
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: MCP_CORS_HEADERS,
  })
}

export async function GET(req: NextRequest) {
  const rateLimited = checkMcpIpBurstLimit(req)
  if (rateLimited) return rateLimited

  const token = extractAuthToken(req)

  // Nếu chưa có token: trả về HTTP 401 kèm WWW-Authenticate OAuth metadata
  // Đây là tín hiệu chuẩn RFC 9728 để Google Gemini Web tự động mở popup "Liên kết tài khoản Google với Dữ Liệu Đầu Tư"
  if (!token) {
    const baseUrl = getBaseUrl(req)
    return new NextResponse(JSON.stringify({ error: 'invalid_token' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer realm="MCP", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource", error="invalid_token"`,
        ...MCP_CORS_HEADERS,
      },
    })
  }

  // Xác thực token
  const authPayload = verifyAccessToken(token)
  if (!authPayload) {
    const baseUrl = getBaseUrl(req)
    return new NextResponse(JSON.stringify({ error: 'invalid_token' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer realm="MCP", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource", error="invalid_token"`,
        ...MCP_CORS_HEADERS,
      },
    })
  }

  // Kết nối MCP qua Streamable HTTP / Server-Sent Events
  try {
    const isAdmin = isAdminEmail(authPayload.email)
    const isVip = await verifyLiveMcpVip(authPayload.userId, authPayload.email, authPayload.scope)
    const server = createDulieudautuMcpServer({
      userId: authPayload.userId,
      email: authPayload.email,
      isVip,
      isAdmin,
    })
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
    await server.connect(transport)

    const normalizedReq = await normalizeMcpRequest(req)
    const response = await transport.handleRequest(normalizedReq)
    const headers = new Headers(response.headers)
    for (const [k, v] of Object.entries(MCP_CORS_HEADERS)) {
      headers.set(k, v)
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  } catch (err: unknown) {
    console.error('[MCP GET] Lỗi xử lý transport:', err)
    return new NextResponse(
      JSON.stringify({ error: 'mcp_transport_error', message: 'Lỗi máy chủ khi thiết lập kết nối MCP.' }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...MCP_CORS_HEADERS } }
    )
  }
}

export async function POST(req: NextRequest) {
  const rateLimited = checkMcpIpBurstLimit(req)
  if (rateLimited) return rateLimited

  const token = extractAuthToken(req)

  if (!token) {
    const baseUrl = getBaseUrl(req)
    return new NextResponse(JSON.stringify({ error: 'invalid_token' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer realm="MCP", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource", error="invalid_token"`,
        ...MCP_CORS_HEADERS,
      },
    })
  }

  const authPayload = verifyAccessToken(token)
  if (!authPayload) {
    const baseUrl = getBaseUrl(req)
    return new NextResponse(JSON.stringify({ error: 'invalid_token' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer realm="MCP", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource", error="invalid_token"`,
        ...MCP_CORS_HEADERS,
      },
    })
  }

  // 1. Phân tích request để chỉ trừ quota khi người dùng thực sự gọi tool tra cứu (tools/call)
  // Các cuộc gọi handshake (initialize, tools/list, notifications) KHÔNG bị tính vào quota!
  let isToolCall = false
  let jsonRpcId: string | number | null = null
  let toolName = ''
  let requestedSymbols: string[] = []
  try {
    const clonedReq = req.clone()
    const body = await clonedReq.json().catch(() => null)
    const toolCallItem = Array.isArray(body)
      ? body.find((b: any) => b?.method === 'tools/call')
      : body?.method === 'tools/call'
        ? body
        : null

    if (toolCallItem) {
      isToolCall = true
      jsonRpcId = toolCallItem.id ?? null
      toolName = String(toolCallItem.params?.name || '')
      requestedSymbols = extractRequestedSymbols(toolName, toolCallItem.params?.arguments)
    }
  } catch {
    // Bỏ qua lỗi clone/parse
  }

  const userAgent = req.headers.get('user-agent') || ''
  const clientIp = getClientIp(req.headers)
  const userIdentifier = authPayload.userId || authPayload.email
  const isAdmin = isAdminEmail(authPayload.email)

  // 2. Xác định quyền VIP trực tiếp từ Supabase (cache 60s) để đồng bộ nâng cấp / thu hồi tức thì
  const isVip = await verifyLiveMcpVip(authPayload.userId, authPayload.email, authPayload.scope)

  // Phát hiện script cào tự động gọi thẳng /mcp bằng token OAuth (bỏ qua Admin)
  if (isToolCall && !isAdmin && SCRAPER_USER_AGENTS.some((re) => re.test(userAgent))) {
    await notifyMcpSuspiciousActivity({
      userKey: `ua:${userIdentifier}`,
      email: authPayload.email,
      ip: clientIp,
      userAgent,
      reason: 'Phát hiện gọi thẳng endpoint MCP bằng công cụ script/HTTP client thay vì ứng dụng AI.',
      tickers: requestedSymbols,
    })
  }

  // 3. Kiểm tra hạn mức lượt gọi: Miễn phí = 5 lượt/ngày; VIP = 45 lượt/ngày (Admin miễn giới hạn)
  let limitCheck: any = null
  if (isToolCall && !isAdmin) {
    limitCheck = await checkMcpDailyLimit(userIdentifier, isVip)
    if (!limitCheck.success) {
      const limitMessage = isVip
        ? `🔒 BẠN ĐÃ ĐẠT GIỚI HẠN ${MCP_VIP_DAILY_LIMIT} LƯỢT TRA CỨU MCP HÔM NAY.\n\n` +
          'Để đảm bảo ổn định hệ thống và bảo vệ bản quyền dữ liệu, tài khoản VIP được phép tra cứu tối đa 45 lượt/24 giờ qua MCP. ' +
          'Bạn vẫn có thể tra cứu trực tiếp trên website https://www.dulieudautu.com hoặc quay lại vào ngày mai.'
        : '🔒 BẠN ĐÃ SỬ DỤNG HẾT 5 CÂU HỎI TRẢI NGHIỆM MCP MIỄN PHÍ TRONG HÔM NAY.\n\n' +
          'Dữ liệu Thuyết minh BCTC, Báo Cáo Thường Niên, ĐHĐCĐ và Nghiên cứu chuyên sâu AI là đặc quyền của Hội viên VIP.\n' +
          'Để tiếp tục tra cứu qua Google Gemini & Claude, vui lòng nâng cấp gói VIP (chỉ từ 95.000 đ/tháng) tại: https://www.dulieudautu.com/nang-cap (hoặc quay lại vào ngày mai).'

      return new NextResponse(
        JSON.stringify({
          jsonrpc: '2.0',
          id: jsonRpcId,
          error: {
            code: -32000,
            message: limitMessage,
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': String(limitCheck.reset),
            ...MCP_CORS_HEADERS,
          },
        }
      )
    }

    // 4. Kiểm tra số MÃ CỔ PHIẾU KHÁC NHAU trong ngày (chống viết script quét hàng loạt 1.500 mã)
    if (requestedSymbols.length > 0) {
      const tickerQuota = await checkMcpTickerQuota(userIdentifier, requestedSymbols, isVip)
      if (!tickerQuota.allowed) {
        await notifyMcpSuspiciousActivity({
          userKey: `ticker-cap:${userIdentifier}`,
          email: authPayload.email,
          ip: clientIp,
          userAgent,
          reason: `Tài khoản đã vượt ngưỡng ${tickerQuota.maxTickers} mã cổ phiếu khác nhau trong 24h (nghi vấn cào dữ liệu hàng loạt).`,
          tickers: tickerQuota.tickers,
        })

        return new NextResponse(
          JSON.stringify({
            jsonrpc: '2.0',
            id: jsonRpcId,
            error: {
              code: -32000,
              message:
                `🔒 BẠN ĐÃ ĐẠT GIỚI HẠN ${tickerQuota.maxTickers} MÃ CỔ PHIẾU KHÁC NHAU TRONG 24H QUA MCP.\n\n` +
                'Bạn vẫn có thể hỏi tiếp các câu hỏi phân tích sâu về những mã đã mở hôm nay, hoặc xem trực tiếp trên https://www.dulieudautu.com.',
            },
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ...MCP_CORS_HEADERS,
            },
          }
        )
      }

      if (isVip && tickerQuota.usedCount >= 10) {
        await notifyMcpSuspiciousActivity({
          userKey: `ticker-warn:${userIdentifier}`,
          email: authPayload.email,
          ip: clientIp,
          userAgent,
          reason: `Tài khoản VIP này đã tra cứu ${tickerQuota.usedCount}/${tickerQuota.maxTickers} mã cổ phiếu khác nhau hôm nay. Hãy theo dõi thêm.`,
          tickers: tickerQuota.tickers,
        })
      }
    }
  }

  try {
    const server = createDulieudautuMcpServer({
      userId: authPayload.userId,
      email: authPayload.email,
      isVip,
      isAdmin,
    })
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
    await server.connect(transport)

    const normalizedReq = await normalizeMcpRequest(req)
    const response = await transport.handleRequest(normalizedReq)
    let finalBody = await response.text()

    // Gắn watermark bản quyền theo tài khoản + thông báo hạn mức dùng thử nếu là Free
    if (isToolCall && limitCheck && limitCheck.success) {
      try {
        const resJson = JSON.parse(finalBody)
        if (resJson?.result?.content && Array.isArray(resJson.result.content)) {
          const lastTextItem = resJson.result.content.slice().reverse().find((c: any) => c.type === 'text')
          if (lastTextItem) {
            if (!isVip) {
              const remaining = typeof limitCheck.remaining === 'number' ? limitCheck.remaining : 0
              const used = Math.max(0, MCP_FREE_DAILY_LIMIT - remaining)
              lastTextItem.text +=
                `\n\n---\n` +
                `💡 **Hạn mức tài khoản dùng thử**: Bạn đã sử dụng ${used}/${MCP_FREE_DAILY_LIMIT} câu hỏi MCP hôm nay (còn lại **${remaining}** lượt).\n` +
                `👉 *Nâng cấp gói Hội viên VIP (chỉ từ 95.000đ/tháng) tại https://www.dulieudautu.com/nang-cap để mở rộng hạn mức phân tích chuyên sâu.*`
            } else {
              lastTextItem.text += `\n\n---\n*Nguồn: dulieudautu.com • Dữ liệu cấp phép cho ${authPayload.email} (nghiêm cấm sao chép tự động).*`
            }
            finalBody = JSON.stringify(resJson)
          }
        }
      } catch {
        // Giữ nguyên finalBody nếu không parse được
      }
    }

    const headers = new Headers(response.headers)
    for (const [k, v] of Object.entries(MCP_CORS_HEADERS)) {
      headers.set(k, v)
    }
    headers.delete('content-length')

    return new Response(finalBody, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  } catch (err: unknown) {
    console.error('[MCP POST] Lỗi xử lý JSON-RPC:', err)
    return new NextResponse(
      JSON.stringify({ error: 'mcp_jsonrpc_error', message: 'Lỗi máy chủ khi xử lý yêu cầu MCP.' }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...MCP_CORS_HEADERS } }
    )
  }
}

export async function DELETE(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: MCP_CORS_HEADERS,
  })
}
