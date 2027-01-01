import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { revalidatePath } from 'next/cache';
import { getLiveSeafoodBundle, invalidateSeafoodCache } from '@/lib/thuy-san-server';
import { invalidateLiveJsonFile } from '@/lib/live-json-cache';
import { getRequestSupabaseUser } from '@/lib/supabase/server';
import { isAdminEmail } from '@/lib/admin-auth';
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security';

export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);
const SYNC_SCRIPT = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'scripts',
  'sync-thuy-san-vasep.mjs',
);

const PRIVATE_CACHE_HEADERS = {
  'Cache-Control': 'private, max-age=60, stale-while-revalidate=300',
  Vary: 'Cookie, Authorization',
  'X-Robots-Tag': 'noindex',
};

function safeSecretEqual(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false;
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function isAuthorizedSyncRequest(request: NextRequest): Promise<boolean> {
  const authHeader = (request.headers.get('authorization') || '').trim();
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret && safeSecretEqual(authHeader, `Bearer ${cronSecret}`)) return true;

  try {
    const { user } = await getRequestSupabaseUser(request);
    if (user?.email && isAdminEmail(user.email)) return true;
  } catch {}

  if (process.env.NODE_ENV !== 'production' && !cronSecret) return true;
  return false;
}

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

export async function POST(request: NextRequest) {
  const authorized = await isAuthorizedSyncRequest(request);
  if (!authorized) {
    return NextResponse.json(
      {
        success: false,
        error: 'Unauthorized',
        message: 'Chỉ Cron hệ thống hoặc Quản trị viên mới được kích hoạt đồng bộ bản tin VASEP.',
      },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }

  try {
    let syncedFromSource = false;
    if (fs.existsSync(/*turbopackIgnore: true*/ SYNC_SCRIPT)) {
      try {
        await execFileAsync(process.execPath, [SYNC_SCRIPT], {
          cwd: /*turbopackIgnore: true*/ process.cwd(),
          timeout: 30_000,
        });
        syncedFromSource = true;
      } catch (err) {
        console.warn('[api/thuy-san] sync script failed, keeping existing snapshot:', err);
      }
    }

    invalidateLiveJsonFile(
      path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'thuy_san_vasep_snapshot.json'),
    );
    invalidateSeafoodCache();
    const bundle = await getLiveSeafoodBundle();
    try {
      revalidatePath('/thuy-san');
    } catch {}

    return NextResponse.json(
      {
        success: true,
        syncedFromSource,
        ...bundle,
      },
      { headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  } catch (error) {
    console.error('[api/thuy-san] POST error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi đồng bộ dữ liệu ngành thủy sản. Vui lòng thử lại.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }
}
