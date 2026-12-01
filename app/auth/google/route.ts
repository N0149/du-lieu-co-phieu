import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  createOAuthChallenge,
  getRequestOrigin,
  sanitizeNextPath,
  type GoogleOAuthTransaction,
} from '@/lib/auth/google-oauth'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const origin = getRequestOrigin(request)
  const next = sanitizeNextPath(searchParams.get('next'), '/danh-muc')

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()

  // Nếu đã cấu hình Google OAuth trực tiếp trên server -> Dùng redirect_uri của dulieudautu.com
  // để màn hình Google hiển thị "Tiếp tục tới dulieudautu.com" thay vì *.supabase.co
  if (clientId && clientSecret) {
    const { state, rawNonce, hashedNonce } = createOAuthChallenge()
    const redirectUri = `${origin}/auth/google/callback`

    const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    googleAuthUrl.searchParams.set('client_id', clientId)
    googleAuthUrl.searchParams.set('redirect_uri', redirectUri)
    googleAuthUrl.searchParams.set('response_type', 'code')
    googleAuthUrl.searchParams.set('scope', 'openid email profile')
    googleAuthUrl.searchParams.set('state', state)
    googleAuthUrl.searchParams.set('nonce', hashedNonce)
    googleAuthUrl.searchParams.set('prompt', 'select_account')

    const txPayload: GoogleOAuthTransaction = {
      state,
      nonce: rawNonce,
      redirectUri,
      next,
    }

    const response = NextResponse.redirect(googleAuthUrl.toString())
    response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, JSON.stringify(txPayload), {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin.startsWith('https://'),
      path: '/auth/google',
      maxAge: 600,
    })

    return response
  }

  // Fallback an toàn về Supabase OAuth mặc định nếu chưa thiết lập GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.redirect(`${origin}/?auth_error=1`)
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  })

  if (error || !data?.url) {
    console.error('[Auth Google] Fallback signInWithOAuth failed:', error?.message)
    return NextResponse.redirect(`${origin}/?auth_error=1`)
  }

  return NextResponse.redirect(data.url)
}
