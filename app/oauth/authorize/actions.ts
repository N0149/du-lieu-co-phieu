'use server'

import { redirect } from 'next/navigation'
import { createAuthCode, isTrustedOAuthRedirectUri } from '@/lib/mcp/oauth'
import { resolveCurrentMcpUser } from '@/lib/mcp/vip-status'

export async function approveOAuthAction(formData: FormData) {
  const clientId = (formData.get('client_id') as string) || ''
  const redirectUri = (formData.get('redirect_uri') as string) || ''
  const state = (formData.get('state') as string) || ''
  const codeChallenge = (formData.get('code_challenge') as string) || ''
  const codeChallengeMethod = (formData.get('code_challenge_method') as string) || 'S256'

  if (!isTrustedOAuthRedirectUri(redirectUri, clientId)) {
    console.warn(`[OAuth Security] Chặn redirect_uri không hợp lệ hoặc không thuộc whitelist: "${redirectUri}"`)
    redirect('/')
  }

  if (codeChallenge && codeChallengeMethod !== 'S256') {
    console.warn(`[OAuth Security] Chặn code_challenge_method không hợp lệ: "${codeChallengeMethod}"`)
    redirect('/')
  }

  // BẮT BUỘC đăng nhập trước khi cấp quyền OAuth (chặn tuyệt đối cấp token guest vô hạn)
  const user = await resolveCurrentMcpUser()
  if (!user || !user.userId || !user.email) {
    const returnParams = new URLSearchParams()
    if (clientId) returnParams.set('client_id', clientId)
    if (redirectUri) returnParams.set('redirect_uri', redirectUri)
    if (state) returnParams.set('state', state)
    if (codeChallenge) returnParams.set('code_challenge', codeChallenge)
    if (codeChallengeMethod) returnParams.set('code_challenge_method', codeChallengeMethod)
    const nextPath = `/oauth/authorize?${returnParams.toString()}`
    redirect(`/auth/google?next=${encodeURIComponent(nextPath)}`)
  }

  const isVip = Boolean(user.isVip)
  const scope = isVip ? 'mcp mcp:vip' : 'mcp'

  const code = createAuthCode({
    userId: user.userId,
    email: user.email,
    clientId,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    scope,
  })

  const targetUrl = new URL(redirectUri)
  targetUrl.searchParams.set('code', code)
  if (state) {
    targetUrl.searchParams.set('state', state)
  }

  redirect(targetUrl.toString())
}

export async function denyOAuthAction(formData: FormData) {
  const clientId = (formData.get('client_id') as string) || ''
  const redirectUri = (formData.get('redirect_uri') as string) || ''
  const state = (formData.get('state') as string) || ''

  if (!isTrustedOAuthRedirectUri(redirectUri, clientId)) {
    redirect('/')
  }

  const targetUrl = new URL(redirectUri)
  targetUrl.searchParams.set('error', 'access_denied')
  if (state) {
    targetUrl.searchParams.set('state', state)
  }

  redirect(targetUrl.toString())
}
