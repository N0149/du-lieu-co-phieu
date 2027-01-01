import { NextRequest, NextResponse } from 'next/server'
import {
  registerClient,
  isAllowedRegistrationRedirectUri,
  MCP_CORS_HEADERS,
} from '@/lib/mcp/oauth'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const limiter = checkInMemoryRateLimit(`rl:oauth-register:${ip}`, {
    windowMs: 60_000,
    max: 20,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'slow_down', error_description: 'Quá nhiều yêu cầu đăng ký ứng dụng. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', ...MCP_CORS_HEADERS } }
    )
  }

  try {
    const body = await req.json().catch(() => ({}))
    const clientName = typeof body.client_name === 'string' ? body.client_name : 'Gemini/Claude Assistant'
    const rawRedirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : []
    const validRedirectUris = rawRedirectUris.filter(
      (u: unknown): u is string => typeof u === 'string' && isAllowedRegistrationRedirectUri(u.trim())
    )

    if (rawRedirectUris.length === 0 || validRedirectUris.length !== rawRedirectUris.length) {
      return NextResponse.json(
        {
          error: 'invalid_redirect_uri',
          error_description:
            'redirect_uris bắt buộc sử dụng HTTPS thuộc nền tảng AI được hỗ trợ (Claude, ChatGPT, Gemini, Grok, Cursor, VS Code) hoặc http://localhost.',
        },
        { status: 400, headers: MCP_CORS_HEADERS }
      )
    }

    const client = registerClient(clientName, validRedirectUris)

    return NextResponse.json(
      {
        client_id: client.client_id,
        client_id_issued_at: Math.floor(client.created_at / 1000),
        client_name: client.client_name,
        grant_types: ['authorization_code', 'refresh_token'],
        redirect_uris: client.redirect_uris,
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      },
      {
        status: 201,
        headers: MCP_CORS_HEADERS,
      }
    )
  } catch (err: unknown) {
    console.error('[OAuth Register] Lỗi đăng ký client:', err)
    return NextResponse.json(
      { error: 'invalid_client_metadata', error_description: 'Dữ liệu đăng ký ứng dụng không hợp lệ' },
      { status: 400, headers: MCP_CORS_HEADERS }
    )
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: MCP_CORS_HEADERS,
  })
}
