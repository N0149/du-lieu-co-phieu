import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { revalidatePath } from 'next/cache';
import { POWER_STOCKS, type PowerStockIntel } from '@/lib/nganh-dien-data';
import {
  NGANH_DIEN_OFFLINE_DIR,
  getPowerDashboardBundle,
  invalidatePowerOfflineCache,
} from '@/lib/nganh-dien-live-service';
import { getRequestSupabaseUser } from '@/lib/supabase/server';
import { isAdminEmail } from '@/lib/admin-auth';
import { getClientIp, checkInMemoryRateLimit } from '@/lib/security';

export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);
const SYNC_SCRIPT = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'scripts',
  'sync_nganh_dien_offline.py',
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

  if (cronSecret && safeSecretEqual(authHeader, `Bearer ${cronSecret}`)) {
    return true;
  }

  try {
    const { user } = await getRequestSupabaseUser(request);
    if (user?.email && isAdminEmail(user.email)) {
      return true;
    }
  } catch {}

  if (process.env.NODE_ENV !== 'production' && !cronSecret) {
    return true;
  }

  return false;
}

function ensureOfflineStocksFile(stocks: PowerStockIntel[] = POWER_STOCKS) {
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ NGANH_DIEN_OFFLINE_DIR)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ NGANH_DIEN_OFFLINE_DIR, { recursive: true });
    }
    const stocksFile = path.join(/*turbopackIgnore: true*/ NGANH_DIEN_OFFLINE_DIR, 'power_stocks_36_intel.json');
    const payload = {
      updatedAt: new Date().toISOString(),
      totalStocks: stocks.length,
      totalPlants: stocks.reduce((acc, s) => acc + s.powerPlants.length, 0),
      totalCapacityMW: stocks.reduce((acc, s) => acc + s.totalCapacityMW, 0),
      stocks,
    };
    const tmpPath = `${stocksFile}.tmp.${process.pid}`;
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ stocksFile);
  } catch (err) {
    console.error('Error saving offline power stocks file:', err);
  }
}

let inFlightSyncPromise: Promise<boolean> | null = null;

async function runOfflineSyncScriptAsync(): Promise<boolean> {
  if (inFlightSyncPromise) return inFlightSyncPromise;
  inFlightSyncPromise = (async () => {
    try {
      if (!fs.existsSync(/*turbopackIgnore: true*/ SYNC_SCRIPT)) return false;
      const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
      try {
        await execFileAsync(pythonBin, [SYNC_SCRIPT], {
          cwd: /*turbopackIgnore: true*/ process.cwd(),
          timeout: 35_000,
        });
      } catch {
        await execFileAsync('python', [SYNC_SCRIPT], {
          cwd: /*turbopackIgnore: true*/ process.cwd(),
          timeout: 35_000,
        });
      }
      invalidatePowerOfflineCache();
      return true;
    } catch (err) {
      console.warn('[api/nganh-dien] Offline sync script error, keeping saved offline files:', err);
      return false;
    } finally {
      inFlightSyncPromise = null;
    }
  })();
  return inFlightSyncPromise;
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const limiter = checkInMemoryRateLimit(`rl:power:${ip}`, {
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
      { success: false, error: 'Vui lòng đăng nhập tài khoản để xem dữ liệu ngành điện NSMO & EAV.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') || 'all';

  try {
    const bundle = await getPowerDashboardBundle();

    if (type === 'stocks') {
      return NextResponse.json(
        {
          success: true,
          source: 'Internal DB (financial_statements.db + longlive_manifest.json + agm_ktpl_snapshot.json)',
          count: bundle.stocks.length,
          data: bundle.stocks,
        },
        { headers: PRIVATE_CACHE_HEADERS },
      );
    }

    if (type === 'hydro') {
      return NextResponse.json(
        {
          success: true,
          source: 'EAV Reservoir Snapshot',
          count: bundle.reservoirs.length,
          updatedAt: bundle.reservoirsUpdatedAt,
          data: bundle.reservoirs,
        },
        { headers: PRIVATE_CACHE_HEADERS },
      );
    }

    if (type === 'market') {
      return NextResponse.json(
        {
          success: true,
          source: 'NSMO System Snapshot',
          updatedAt: bundle.updatedAt,
          smp: bundle.smp,
          fuelDistribution: bundle.fuelDistribution,
          ownerDistribution: bundle.ownerDistribution,
          systemSummary: bundle.systemSummary,
        },
        { headers: PRIVATE_CACHE_HEADERS },
      );
    }

    if (type === 'act') {
      return NextResponse.json(
        {
          success: true,
          source: 'EAV Avoided Cost Tariff',
          data: bundle.avoidedCostAct,
        },
        { headers: PRIVATE_CACHE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        success: true,
        updatedAt: bundle.updatedAt,
        metadata: bundle.metadata,
        stocks: bundle.stocks,
        reservoirs: bundle.reservoirs,
        reservoirsUpdatedAt: bundle.reservoirsUpdatedAt,
        reservoirsMeta: bundle.reservoirsMeta,
        smp: bundle.smp,
        smpUpdatedAt: bundle.smpUpdatedAt,
        smpMeta: bundle.smpMeta,
        fuelDistribution: bundle.fuelDistribution,
        ownerDistribution: bundle.ownerDistribution,
        systemSummary: bundle.systemSummary,
        dailyHistory: bundle.dailyHistory,
        ensoOni: bundle.ensoOni,
        inputCommodities: bundle.inputCommodities,
        avoidedCostAct: bundle.avoidedCostAct,
        regulations: bundle.regulations,
      },
      { headers: PRIVATE_CACHE_HEADERS },
    );
  } catch (error) {
    console.error('[api/nganh-dien] GET error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi tải dữ liệu ngành điện. Vui lòng thử lại.',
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
        message: 'Chỉ Cron hệ thống hoặc Quản trị viên mới được kích hoạt đồng bộ dữ liệu NSMO & EAV.',
      },
      { status: 401, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }

  try {
    const ok = await runOfflineSyncScriptAsync();
    const bundle = await getPowerDashboardBundle();

    ensureOfflineStocksFile(bundle.stocks);

    try {
      revalidatePath('/nganh-dien');
    } catch {}

    return NextResponse.json(
      {
        success: true,
        syncedFromSource: ok,
        message: ok
          ? 'Đã đồng bộ và cập nhật toàn bộ dữ liệu NSMO & EAV mới nhất.'
          : 'Đã làm mới dữ liệu cổ phiếu điện (nguồn NSMO/EAV tạm giữ bản gần nhất).',
        updatedAt: bundle.updatedAt,
        timestamp: bundle.updatedAt,
        metadata: bundle.metadata,
        stocks: bundle.stocks,
        reservoirs: bundle.reservoirs,
        reservoirsUpdatedAt: bundle.reservoirsUpdatedAt,
        reservoirsMeta: bundle.reservoirsMeta,
        smp: bundle.smp,
        smpUpdatedAt: bundle.smpUpdatedAt,
        smpMeta: bundle.smpMeta,
        fuelDistribution: bundle.fuelDistribution,
        ownerDistribution: bundle.ownerDistribution,
        systemSummary: bundle.systemSummary,
        dailyHistory: bundle.dailyHistory,
        ensoOni: bundle.ensoOni,
        inputCommodities: bundle.inputCommodities,
        avoidedCostAct: bundle.avoidedCostAct,
        regulations: bundle.regulations,
      },
      { headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  } catch (error) {
    console.error('[api/nganh-dien] POST error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi đồng bộ dữ liệu ngành điện. Vui lòng thử lại.',
      },
      { status: 500, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } },
    );
  }
}
