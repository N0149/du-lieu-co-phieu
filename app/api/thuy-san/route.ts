import { NextRequest, NextResponse } from 'next/server';
import { getLiveSeafoodBundle } from '@/lib/thuy-san-server';
import { getRequestSupabaseUser } from '@/lib/supabase/server';
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security';

export const dynamic = 'force-dynamic';

const PRIVATE_CACHE_HEADERS = {
  'Cache-Control': 'private, max-age=60, stale-while-revalidate=300',
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
};

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const limiter = checkInMemoryRateLimit(`rl:seafood:${ip}`, {
    windowMs: 60_000,
    max: 90,
  });
  if (!limiter.success) {
    return NextResponse.json(
      { success: false, error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } },
    );
  }

  const { user } = await getRequestSupabaseUser(request);
  if (!user) {
    return NextResponse.json(
      { success: false, error: 'Vui lòng đăng nhập tài khoản để xem dữ liệu ngành thủy sản.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }

  try {
    const bundle = await getLiveSeafoodBundle();
    return NextResponse.json(
      {
        success: true,
        ...bundle,
      },
      { headers: PRIVATE_CACHE_HEADERS },
    );
  } catch (error) {
    console.error('[api/thuy-san] GET error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi tải dữ liệu ngành thủy sản. Vui lòng thử lại.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }
}
