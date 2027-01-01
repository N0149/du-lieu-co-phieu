import { NextRequest, NextResponse } from 'next/server'
import {
  consumeAuthCode,
  verifyPkce,
  createAccessToken,
  createRefreshToken,
  verifyRefreshToken,
  MCP_CORS_HEADERS,
} from '@/lib/mcp/oauth'
import { verifyLiveMcpVip } from '@/lib/mcp/vip-status'
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const limiter = checkInMemoryRateLimit(`rl:oauth-token:${ip}`, {
    windowMs: 60_000,
    max: 60,
  })
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'slow_down', error_description: 'Quá nhiều yêu cầu cấp mã truy cập. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', ...MCP_CORS_HEADERS } }
    )
  }

  try {
    let grantType = ''
    let code = ''
    let redirectUri = ''
    let clientId = ''
    let codeVerifier = ''
    let refreshToken = ''

    const contentType = req.headers.get('content-type') || ''
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const formData = await req.formData()
      grantType = (formData.get('grant_type') as string) || ''
      code = (formData.get('code') as string) || ''
      redirectUri = (formData.get('redirect_uri') as string) || ''
      clientId = (formData.get('client_id') as string) || ''
      codeVerifier = (formData.get('code_verifier') as string) || ''
      refreshToken = (formData.get('refresh_token') as string) || ''
    } else {
      const body = await req.json().catch(() => ({}))
      grantType = body.grant_type || ''
      code = body.code || ''
      redirectUri = body.redirect_uri || ''
      clientId = body.client_id || ''
      codeVerifier = body.code_verifier || ''
      refreshToken = body.refresh_token || ''
    }

    if (grantType === 'authorization_code') {
      if (!code) {
        return NextResponse.json(
          { error: 'invalid_request', error_description: 'Thiếu mã code authorization' },
          { status: 400, headers: MCP_CORS_HEADERS }
        )
      }

      // Single-use verification (chống replay attack)
      const authData = consumeAuthCode(code)
      if (!authData) {
        return NextResponse.json(
          { error: 'invalid_grant', error_description: 'Mã code không hợp lệ, đã sử dụng hoặc đã hết hạn' },
          { status: 400, headers: MCP_CORS_HEADERS }
        )
      }

      // RFC 6749 §4.1.3: bắt buộc gửi redirect_uri khớp chính xác với redirect_uri lúc cấp code
      if (authData.redirectUri && redirectUri !== authData.redirectUri) {
        return NextResponse.json(
          { error: 'invalid_grant', error_description: 'redirect_uri bị thiếu hoặc không khớp với phiên xác thực' },
          { status: 400, headers: MCP_CORS_HEADERS }
        )
      }

      // Ràng buộc client_id với authorization code nếu có client_id
      if (clientId && authData.clientId && clientId !== authData.clientId) {
        return NextResponse.json(
          { error: 'invalid_grant', error_description: 'client_id không khớp với phiên xác thực' },
          { status: 400, headers: MCP_CORS_HEADERS }
        )
      }

      // Kiểm tra PKCE nếu có code_challenge
      if (authData.codeChallenge) {
        if (!codeVerifier) {
          return NextResponse.json(
            { error: 'invalid_grant', error_description: 'Thiếu code_verifier cho PKCE' },
            { status: 400, headers: MCP_CORS_HEADERS }
          )
        }
        const pkceValid = verifyPkce(codeVerifier, authData.codeChallenge, authData.codeChallengeMethod)
        if (!pkceValid) {
          return NextResponse.json(
            { error: 'invalid_grant', error_description: 'PKCE code_verifier không khớp' },
            { status: 400, headers: MCP_CORS_HEADERS }
          )
        }
      }

      const scope = authData.scope || 'mcp'
      const accessToken = createAccessToken(authData.userId, authData.email, scope)
      const newRefreshToken = createRefreshToken(authData.userId, authData.email)

      return NextResponse.json(
        {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 30 * 24 * 60 * 60, // 30 ngày
          scope,
          refresh_token: newRefreshToken,
        },
        {
          status: 200,
          headers: {
            'Cache-Control': 'no-store',
            ...MCP_CORS_HEADERS,
          },
        }
      )
    }

    if (grantType === 'refresh_token') {
      if (!refreshToken) {
        return NextResponse.json(
          { error: 'invalid_request', error_description: 'Thiếu mã refresh_token' },
          { status: 400, headers: MCP_CORS_HEADERS }
        )
      }

      const tokenPayload = verifyRefreshToken(refreshToken)
      if (!tokenPayload) {
        return NextResponse.json(
          { error: 'invalid_grant', error_description: 'Mã refresh_token không hợp lệ hoặc đã hết hạn' },
          { status: 400, headers: MCP_CORS_HEADERS }
        )
      }

      // Cấp mới access_token và refresh_token từ refresh_token hợp lệ (giữ đúng trạng thái VIP mới nhất)
      const liveIsVip = await verifyLiveMcpVip(tokenPayload.userId, tokenPayload.email)
      const refreshedScope = liveIsVip ? 'mcp mcp:vip' : 'mcp'
      const accessToken = createAccessToken(tokenPayload.userId, tokenPayload.email, refreshedScope)
      const newRefreshToken = createRefreshToken(tokenPayload.userId, tokenPayload.email)
      return NextResponse.json(
        {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 30 * 24 * 60 * 60,
          scope: refreshedScope,
          refresh_token: newRefreshToken,
        },
        {
          status: 200,
          headers: {
            'Cache-Control': 'no-store',
            ...MCP_CORS_HEADERS,
          },
        }
      )
    }

    return NextResponse.json(
      { error: 'unsupported_grant_type', error_description: 'Chỉ hỗ trợ authorization_code hoặc refresh_token' },
      { status: 400, headers: MCP_CORS_HEADERS }
    )
  } catch (err: unknown) {
    console.error('[OAuth Token] Lỗi xử lý cấp phát token:', err)
    return NextResponse.json(
      { error: 'server_error', error_description: 'Lỗi máy chủ khi cấp phát mã truy cập' },
      { status: 500, headers: MCP_CORS_HEADERS }
    )
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: MCP_CORS_HEADERS,
  })
}
