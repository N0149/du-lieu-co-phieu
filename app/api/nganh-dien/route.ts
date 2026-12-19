import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { revalidatePath } from 'next/cache';
import {
  POWER_STOCKS,
  RESERVOIRS_HYDRO_DATA,
  HOURLY_SMP_PRICES,
  DAILY_GENERATION_BY_FUEL,
  DAILY_GENERATION_BY_OWNER,
  EAV_REGULATION_DOCS,
  type PowerStockIntel,
} from '@/lib/nganh-dien-data';
import { getEnrichedPowerStocks } from '@/lib/nganh-dien-live-service';
import { readLiveJsonFile, invalidateLiveJsonFile } from '@/lib/live-json-cache';
import { getRequestSupabaseUser } from '@/lib/supabase/server';
import { isAdminEmail } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const execFileAsync = promisify(execFile);
const OFFLINE_DIR = path.join(process.cwd(), 'data', 'nganh_dien');
const SYNC_SCRIPT = path.join(process.cwd(), 'scripts', 'sync_nganh_dien_offline.py');

const OFFLINE_JSON_FILES = [
  'nsmo_chu_so_huu.json',
  'nsmo_loai_hinh_nguon.json',
  'nsmo_smp_48_chu_ky.json',
  'eav_quan_trac_ho_chua.json',
  'nsmo_tong_quan_he_thong.json',
  'eav_bieu_gia_act_tranh_duoc.json',
  'sync_metadata.json',
];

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
    if (!fs.existsSync(OFFLINE_DIR)) {
      fs.mkdirSync(OFFLINE_DIR, { recursive: true });
    }
    const stocksFile = path.join(OFFLINE_DIR, 'power_stocks_36_intel.json');
    const payload = {
      updatedAt: new Date().toISOString(),
      totalStocks: stocks.length,
      totalPlants: stocks.reduce((acc, s) => acc + s.powerPlants.length, 0),
      totalCapacityMW: stocks.reduce((acc, s) => acc + s.totalCapacityMW, 0),
      stocks,
    };
    const tmpPath = `${stocksFile}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpPath, stocksFile);
  } catch (err) {
    console.error('Error saving offline power stocks file:', err);
  }
}

function readOfflineJson<T>(filename: string, fallback: T): T {
  return readLiveJsonFile<T>(path.join(OFFLINE_DIR, filename), fallback, 15_000);
}

let inFlightSyncPromise: Promise<boolean> | null = null;

async function runOfflineSyncScriptAsync(): Promise<boolean> {
  if (inFlightSyncPromise) return inFlightSyncPromise;
  inFlightSyncPromise = (async () => {
    try {
      if (!fs.existsSync(SYNC_SCRIPT)) return false;
      const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
      try {
        await execFileAsync(pythonBin, [SYNC_SCRIPT], {
          cwd: process.cwd(),
          timeout: 35_000,
        });
      } catch {
        // Fallback sang lệnh python nếu python3 không tồn tại
        await execFileAsync('python', [SYNC_SCRIPT], {
          cwd: process.cwd(),
          timeout: 35_000,
        });
      }
      for (const file of OFFLINE_JSON_FILES) {
        invalidateLiveJsonFile(path.join(OFFLINE_DIR, file));
      }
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

async function buildPowerPayload() {
  const liveStocks = await getEnrichedPowerStocks();

  const offlineOwner = readOfflineJson('nsmo_chu_so_huu.json', {
    source: 'https://www.nsmo.vn/',
    data: DAILY_GENERATION_BY_OWNER,
  });

  const offlineFuel = readOfflineJson('nsmo_loai_hinh_nguon.json', {
    source: 'https://www.nsmo.vn/',
    data: DAILY_GENERATION_BY_FUEL,
  });

  const offlineSmp = readOfflineJson('nsmo_smp_48_chu_ky.json', {
    source: 'https://www.nsmo.vn/',
    cycles: HOURLY_SMP_PRICES,
  });

  const offlineReservoirs = readOfflineJson('eav_quan_trac_ho_chua.json', {
    source: 'https://hochuathuydien.evn.com.vn/',
    reservoirs: RESERVOIRS_HYDRO_DATA,
  });

  const offlineSystem = readOfflineJson('nsmo_tong_quan_he_thong.json', {
    source: 'https://www.nsmo.vn/',
    pMaxMW: 51207.4,
    pMaxTime: '17:50',
    totalGenerationMillionKWh: 1051.9,
  });

  const offlineAct = readOfflineJson('eav_bieu_gia_act_tranh_duoc.json', null);
  const offlineMeta = readOfflineJson('sync_metadata.json', {
    lastSyncTime: new Date().toISOString(),
    status: 'OFFLINE_READY',
  });

  return {
    liveStocks,
    offlineOwner,
    offlineFuel,
    offlineSmp,
    offlineReservoirs,
    offlineSystem,
    offlineAct,
    offlineMeta,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') || 'all';

  try {
    // Tuyệt đối không chạy python sync hay ghi file đĩa trong luồng GET công khai (chống DoS & giữ tốc độ 0ms)
    const {
      liveStocks,
      offlineOwner,
      offlineFuel,
      offlineSmp,
      offlineReservoirs,
      offlineSystem,
      offlineAct,
      offlineMeta,
    } = await buildPowerPayload();

    const headers = {
      'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
    };

    if (type === 'stocks') {
      return NextResponse.json(
        {
          success: true,
          source: 'Internal DB (financial_statements.db + longlive_manifest.json + agm_ktpl_snapshot.json)',
          count: liveStocks.length,
          data: liveStocks,
        },
        { headers }
      );
    }

    if (type === 'hydro') {
      return NextResponse.json(
        {
          success: true,
          source: 'Offline data/nganh_dien/eav_quan_trac_ho_chua.json',
          count: (offlineReservoirs as any)?.reservoirs?.length || RESERVOIRS_HYDRO_DATA.length,
          data: (offlineReservoirs as any)?.reservoirs || RESERVOIRS_HYDRO_DATA,
        },
        { headers }
      );
    }

    if (type === 'market') {
      return NextResponse.json(
        {
          success: true,
          source: 'Offline data/nganh_dien/nsmo_*.json',
          smp: (offlineSmp as any)?.cycles || HOURLY_SMP_PRICES,
          fuelDistribution: (offlineFuel as any)?.data || DAILY_GENERATION_BY_FUEL,
          ownerDistribution: (offlineOwner as any)?.data || DAILY_GENERATION_BY_OWNER,
          systemSummary: offlineSystem,
        },
        { headers }
      );
    }

    if (type === 'act') {
      return NextResponse.json(
        {
          success: true,
          source: 'Offline data/nganh_dien/eav_bieu_gia_act_tranh_duoc.json',
          data: offlineAct,
        },
        { headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        isOfflineStorage: true,
        storageDirectory: 'data/nganh_dien',
        updatedAt: (offlineMeta as any)?.lastSyncTime || new Date().toISOString(),
        metadata: offlineMeta,
        stocks: liveStocks,
        reservoirs: (offlineReservoirs as any)?.reservoirs || RESERVOIRS_HYDRO_DATA,
        smp: (offlineSmp as any)?.cycles || HOURLY_SMP_PRICES,
        fuelDistribution: (offlineFuel as any)?.data || DAILY_GENERATION_BY_FUEL,
        ownerDistribution: (offlineOwner as any)?.data || DAILY_GENERATION_BY_OWNER,
        systemSummary: offlineSystem,
        avoidedCostAct: offlineAct,
        regulations: EAV_REGULATION_DOCS,
      },
      { headers }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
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
      { status: 401 }
    );
  }

  try {
    const ok = await runOfflineSyncScriptAsync();
    const {
      liveStocks,
      offlineOwner,
      offlineFuel,
      offlineSmp,
      offlineReservoirs,
      offlineSystem,
      offlineAct,
      offlineMeta,
    } = await buildPowerPayload();

    ensureOfflineStocksFile(liveStocks);

    try {
      revalidatePath('/nganh-dien');
    } catch {}

    return NextResponse.json({
      success: true,
      syncedFromSource: ok,
      message: ok
        ? 'Đã đồng bộ và cập nhật toàn bộ dữ liệu NSMO & EAV mới nhất về data/nganh_dien'
        : 'Đã làm mới dữ liệu cổ phiếu điện (nguồn NSMO/EAV tạm giữ bản offline gần nhất)',
      updatedAt: (offlineMeta as any)?.lastSyncTime || new Date().toISOString(),
      timestamp: (offlineMeta as any)?.lastSyncTime || new Date().toISOString(),
      metadata: offlineMeta,
      stocks: liveStocks,
      reservoirs: (offlineReservoirs as any)?.reservoirs || RESERVOIRS_HYDRO_DATA,
      smp: (offlineSmp as any)?.cycles || HOURLY_SMP_PRICES,
      fuelDistribution: (offlineFuel as any)?.data || DAILY_GENERATION_BY_FUEL,
      ownerDistribution: (offlineOwner as any)?.data || DAILY_GENERATION_BY_OWNER,
      systemSummary: offlineSystem,
      avoidedCostAct: offlineAct,
      regulations: EAV_REGULATION_DOCS,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
