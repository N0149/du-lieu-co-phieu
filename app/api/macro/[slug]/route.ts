import { NextRequest, NextResponse } from 'next/server';
import { getMacroIndicator, getMacroCatalog, getMacroSummary } from '@/lib/macro-service';
import { checkInMemoryRateLimit, getClientIp } from '@/lib/security';

const SLUG_REGEX = /^[a-z0-9-]+$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(request.headers);
  const limiter = checkInMemoryRateLimit(`rl:api-macro:${ip}`, {
    windowMs: 60_000,
    max: 60,
  });
  if (!limiter.success) {
    return NextResponse.json(
      { error: 'Tần suất yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429, headers: { 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } }
    );
  }

  try {
    const { slug } = await params;

    if (!slug || slug.length > 64 || !SLUG_REGEX.test(slug)) {
      return NextResponse.json(
        { error: 'Mã chỉ tiêu vĩ mô không hợp lệ' },
        { status: 400 }
      );
    }

    const cacheHeaders = {
      'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=600',
    };

    if (slug === 'catalog') {
      const catalog = getMacroCatalog();
      if (!catalog) {
        return NextResponse.json({ error: 'Không tìm thấy catalog' }, { status: 404 });
      }
      return NextResponse.json(catalog, { headers: cacheHeaders });
    }

    if (slug === 'summary') {
      const summary = getMacroSummary();
      if (!summary) {
        return NextResponse.json({ error: 'Không tìm thấy summary' }, { status: 404 });
      }
      return NextResponse.json(summary, { headers: cacheHeaders });
    }

    const data = getMacroIndicator(slug);
    if (!data) {
      return NextResponse.json({ error: 'Không tìm thấy chỉ tiêu vĩ mô yêu cầu' }, { status: 404 });
    }

    return NextResponse.json(data, { headers: cacheHeaders });
  } catch (err) {
    console.error('[API /api/macro] Lỗi xử lý:', err);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
