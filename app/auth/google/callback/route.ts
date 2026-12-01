import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  getRequestOrigin,
  sanitizeNextPath,
  timingSafeEqualString,
  type GoogleOAuthTransaction,
} from '@/lib/auth/google-oauth'

function redirectWithClearedCookie(url: string, isHttps: boolean) {
  const response = NextResponse.redirect(url)
  response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/auth/google',
    maxAge: 0,
  })
  return response
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const origin = getRequestOrigin(request)
  const isHttps = origin.startsWith('https://')

  const oauthError = searchParams.get('error')
  if (oauthError) {
    if (oauthError === 'access_denied') {
      return redirectWithClearedCookie(`${origin}/`, isHttps)
    }
    console.error('[Auth Google Callback] Google OAuth error:', oauthError)
    return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
  }

  const code = searchParams.get('code')
  const returnedState = searchParams.get('state')
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()

  if (!code || !returnedState || !clientId || !clientSecret) {
    return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
  }

  const cookieStore = await cookies()
  const rawTxCookie = cookieStore.get(GOOGLE_OAUTH_COOKIE_NAME)?.value
  if (!rawTxCookie) {
    return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
  }

  let tx: GoogleOAuthTransaction
  try {
    tx = JSON.parse(rawTxCookie) as GoogleOAuthTransaction
  } catch {
    return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
  }

  if (
    !tx?.state ||
    !tx?.nonce ||
    !tx?.redirectUri ||
    !timingSafeEqualString(tx.state, returnedState)
  ) {
    console.error('[Auth Google Callback] State mismatch')
    return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: tx.redirectUri,
        grant_type: 'authorization_code',
      }),
      cache: 'no-store',
    })

    const tokenData = (await tokenRes.json()) as {
      id_token?: string
      error?: string
      error_description?: string
    }

    if (!tokenRes.ok || !tokenData.id_token) {
      console.error('[Auth Google Callback] Token exchange failed:', tokenData.error || tokenRes.status)
      return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
    }

    const supabase = await createClient()
    if (!supabase) {
      return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
    }

    const { error: signInError } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: tokenData.id_token,
      nonce: tx.nonce,
    })

    if (signInError) {
      console.error('[Auth Google Callback] Supabase signInWithIdToken failed:', signInError.message)
      return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
    }

    const next = sanitizeNextPath(tx.next, '/danh-muc')
    return redirectWithClearedCookie(`${origin}${next}`, isHttps)
  } catch (err) {
    console.error('[Auth Google Callback] Unexpected error:', err)
    return redirectWithClearedCookie(`${origin}/?auth_error=1`, isHttps)
  }
}
