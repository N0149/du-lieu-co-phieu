import { NextRequest, NextResponse } from 'next/server'
import {
  getCommunityPosts,
  createCommunityPost,
  deleteCommunityPost,
} from '@/lib/stock-community-service'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'
import { checkInMemoryRateLimit } from '@/lib/security'

export const dynamic = 'force-dynamic'

function sanitizeHttpsImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  const trimmed = raw.trim()
  if (trimmed.length > 1000) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return undefined
    return parsed.toString()
  } catch {
    return undefined
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params
    const ticker = symbol?.toUpperCase().trim()
    if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
      return NextResponse.json({ success: false, error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
    }

    const sortParam = request.nextUrl.searchParams.get('sort') === 'most_liked' ? 'most_liked' : 'newest'
    const user = await getAuthenticatedUser(request)

    const rawPosts = getCommunityPosts(ticker, user?.id, sortParam)
    // Bảo vệ quyền riêng tư: tuyệt đối không lộ email người dùng khác ra API công khai
    const posts = rawPosts.map((p) => ({
      ...p,
      userEmail: user?.id && p.userId === user.id ? p.userEmail : '',
    }))

    return NextResponse.json(
      {
        success: true,
        data: posts,
        total: posts.length,
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          Vary: 'Cookie, Authorization',
        },
      }
    )
  } catch (error: any) {
    console.error('[API GET /api/stock/[symbol]/community] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Lỗi tải bài viết cộng đồng' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params
    const ticker = symbol?.toUpperCase().trim()
    if (!ticker || !/^[A-Z0-9]{2,10}$/.test(ticker)) {
      return NextResponse.json({ success: false, error: 'Mã cổ phiếu không hợp lệ' }, { status: 400 })
    }

    const user = await getAuthenticatedUser(request)
    if (!user || !user.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập để đăng bài phân tích.' },
        { status: 401 }
      )
    }

    // Chống spam bài viết cộng đồng: tối đa 10 bài / 10 phút mỗi tài khoản
    const rl = checkInMemoryRateLimit(`rl:community:${user.id}`, {
      windowMs: 10 * 60_000,
      max: 10,
    })
    if (!rl.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'RATE_LIMITED',
          message: 'Bạn đăng bài quá nhanh. Vui lòng thử lại sau ít phút.',
        },
        { status: 429 }
      )
    }

    const body = await request.json()
    const content = typeof body.content === 'string' ? body.content.trim() : ''
    if (!content) {
      return NextResponse.json(
        { success: false, error: 'Nội dung bài viết không được để trống.' },
        { status: 400 }
      )
    }
    if (content.length > 5000) {
      return NextResponse.json(
        { success: false, error: 'Nội dung bài viết tối đa 5.000 ký tự.' },
        { status: 400 }
      )
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : undefined
    const safeImageUrl = sanitizeHttpsImageUrl(body.imageUrl)
    if (body.imageUrl && !safeImageUrl) {
      return NextResponse.json(
        { success: false, error: 'Đường dẫn ảnh minh họa phải là URL HTTPS hợp lệ.' },
        { status: 400 }
      )
    }

    const newPost = createCommunityPost(ticker, user, {
      title,
      content,
      sentiment: body.sentiment,
      tickers: Array.isArray(body.tickers) ? body.tickers.slice(0, 10) : undefined,
      imageUrl: safeImageUrl,
    })

    return NextResponse.json({
      success: true,
      data: newPost,
    })
  } catch (error: any) {
    console.error('[API POST /api/stock/[symbol]/community] Error:', error)
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi tạo bài viết cộng đồng' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const user = await getAuthenticatedUser(request)
    if (!user || !user.id) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập.' },
        { status: 401 }
      )
    }

    let postId = request.nextUrl.searchParams.get('postId')
    if (!postId) {
      try {
        const body = await request.json()
        postId = body.postId
      } catch {}
    }

    if (!postId) {
      return NextResponse.json({ success: false, error: 'Thiếu postId' }, { status: 400 })
    }

    const success = deleteCommunityPost(postId, user.id)
    return NextResponse.json({
      success,
      deletedId: postId,
    })
  } catch (error: any) {
    console.error('[API DELETE /api/stock/[symbol]/community] Error:', error)
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi xóa bài viết' },
      { status: 500 }
    )
  }
}
