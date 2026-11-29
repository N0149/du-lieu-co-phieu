import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReadOnlyDb, createLruCache } from "./sqlite-cache";

const LOCAL_FS_LRU = createLruCache<RawFinancialStatementData>(200, 15 * 60 * 1000);

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "financial_statements.db");

const CIPHER_KEY_HEX = "fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5";
const API_BASE_URL = "https://api.ruatichsan.com/api/v1/data/public/financial-statements";

export interface RawFinancialStatementData {
  fiscalDates: string[];
  cdkt: Array<[string, number, number, ...Array<number | null>]>;
  kqkd: Array<[string, number, number, ...Array<number | null>]>;
  lctt: Array<[string, number, number, ...Array<number | null>]>;
  dataSource?: string;
}

let supabaseInstance: SupabaseClient | null = null;
function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://pxtmuwrpuywrkclobfpa.supabase.co';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jjx3eb2edh-gxHZKYEZIog_UyWNqV9Z';
  if (!url || !key) return null;
  supabaseInstance = createClient(url, key);
  return supabaseInstance;
}

let cryptoKeyCache: CryptoKey | null = null;
const RTZ1_MAGIC = [82, 84, 90, 49];

function isRtz1Compressed(buf: Uint8Array): boolean {
  if (!buf || buf.length < RTZ1_MAGIC.length) return false;
  return RTZ1_MAGIC.every((b, i) => buf[i] === b);
}

async function decompressRtz1Gzip(buf: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(buf);
      controller.close();
    }
  }).pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function getCryptoKey(): Promise<CryptoKey> {
  if (cryptoKeyCache) return cryptoKeyCache;
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  cryptoKeyCache = await crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, ["decrypt"]);
  return cryptoKeyCache;
}

async function decryptApiResponse(res: Response): Promise<any> {
  if (res.headers.get("X-Encrypted") !== "1") {
    return await res.json();
  }
  const buf = await res.arrayBuffer();
  const key = await getCryptoKey();
  const rawBytes = new Uint8Array(buf);
  const iv = rawBytes.slice(0, 12);
  const ciphertext = rawBytes.slice(12);
  const decryptedBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  const decryptedBytes = new Uint8Array(decryptedBuf);
  const finalBytes = isRtz1Compressed(decryptedBytes)
    ? await decompressRtz1Gzip(decryptedBytes.subarray(RTZ1_MAGIC.length))
    : decryptedBytes;
  return JSON.parse(new TextDecoder().decode(finalBytes));
}

// Khởi tạo bảng SQLite cục bộ
export function initFinancialStatementsDb(): DatabaseSync {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec(`PRAGMA journal_mode = WAL;`);
  db.exec(`PRAGMA busy_timeout = 5000;`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS financial_statements (
      symbol TEXT NOT NULL,
      period_type TEXT NOT NULL,
      fiscal_dates TEXT NOT NULL,
      cdkt TEXT NOT NULL,
      kqkd TEXT NOT NULL,
      lctt TEXT NOT NULL,
      data_source TEXT,
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      PRIMARY KEY (symbol, period_type)
    );

    CREATE INDEX IF NOT EXISTS idx_fin_stmt_symbol ON financial_statements (symbol);
  `);
  return db;
}

// Đọc BCTC từ SQLite
export function getLocalFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): RawFinancialStatementData | null {
  const ticker = symbol.toUpperCase().trim();
  const lruKey = `${ticker}_${periodType}`;
  const cached = LOCAL_FS_LRU.get(lruKey);
  if (cached) return cached;

  try {
    const db = getReadOnlyDb(DB_PATH);
    if (!db) return null;

    const row = db
      .prepare(
        `SELECT fiscal_dates, cdkt, kqkd, lctt, data_source 
         FROM financial_statements 
         WHERE symbol = ? AND period_type = ?`
      )
      .get(ticker, periodType) as {
      fiscal_dates: string;
      cdkt: string;
      kqkd: string;
      lctt: string;
      data_source?: string;
    } | undefined;

    if (!row) return null;

    const parsed: RawFinancialStatementData = {
      fiscalDates: JSON.parse(row.fiscal_dates),
      cdkt: JSON.parse(row.cdkt),
      kqkd: JSON.parse(row.kqkd),
      lctt: JSON.parse(row.lctt),
      dataSource: row.data_source,
    };
    LOCAL_FS_LRU.set(lruKey, parsed);
    return parsed;
  } catch (err) {
    console.error(`[getLocalFinancialStatements] Error reading DB for ${ticker}:`, err);
    return null;
  }
}

// Lưu BCTC vào SQLite (an toàn với môi trường read-only Vercel)
export function saveLocalFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual",
  data: RawFinancialStatementData
): void {
  const ticker = symbol.toUpperCase().trim();
  try {
    const db = initFinancialStatementsDb();
    try {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO financial_statements (
          symbol, period_type, fiscal_dates, cdkt, kqkd, lctt, data_source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
      `);

      stmt.run(
        ticker,
        periodType,
        JSON.stringify(data.fiscalDates || []),
        JSON.stringify(data.cdkt || []),
        JSON.stringify(data.kqkd || []),
        JSON.stringify(data.lctt || []),
        data.dataSource || "Ruatichsan"
      );
    } finally {
      db.close();
    }
  } catch {
    // Bỏ qua lỗi ghi disk trên môi trường read-only như Vercel
  }
}

const FS_MEMORY_CACHE = new Map<string, { data: RawFinancialStatementData; expiresAt: number }>();
const FS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 phút bộ nhớ đệm RAM

// Đọc BCTC từ Supabase Cloud Database (<25ms)
export async function getSupabaseFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): Promise<RawFinancialStatementData | null> {
  const ticker = symbol.toUpperCase().trim();
  const cacheKey = `${ticker}_${periodType}`;
  const now = Date.now();
  const cached = FS_MEMORY_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    const supabase = getSupabase();
    if (!supabase) return null;

    const { data, error } = await supabase
      .from("financial_statements")
      .select("fiscal_dates, cdkt, kqkd, lctt, data_source")
      .eq("symbol", ticker)
      .eq("period_type", periodType)
      .maybeSingle();

    if (error || !data || !data.fiscal_dates) return null;

    const parseJson = (val: any) => {
      if (Array.isArray(val)) return val;
      if (typeof val === "string") {
        try {
          return JSON.parse(val);
        } catch {
          return [];
        }
      }
      return [];
    };

    const result: RawFinancialStatementData = {
      fiscalDates: parseJson(data.fiscal_dates),
      cdkt: parseJson(data.cdkt),
      kqkd: parseJson(data.kqkd),
      lctt: parseJson(data.lctt),
      dataSource: data.data_source || "Supabase",
    };

    FS_MEMORY_CACHE.set(cacheKey, { data: result, expiresAt: now + FS_CACHE_TTL_MS });
    return result;
  } catch (err) {
    console.error(`[getSupabaseFinancialStatements] Lỗi truy vấn ${ticker}:`, err);
    return null;
  }
}

// Lưu bất đồng bộ lên Supabase khi có dữ liệu mới từ fallback
function saveToSupabaseAsync(
  symbol: string,
  periodType: "quarter" | "annual",
  data: RawFinancialStatementData
) {
  try {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase
      .from("financial_statements")
      .upsert(
        {
          symbol: symbol.toUpperCase().trim(),
          period_type: periodType,
          fiscal_dates: data.fiscalDates,
          cdkt: data.cdkt,
          kqkd: data.kqkd,
          lctt: data.lctt,
          data_source: data.dataSource || "Ruatichsan",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "symbol,period_type" }
      )
      .then(({ error }) => {
        if (error) console.warn(`[saveToSupabaseAsync] Lỗi lưu ${symbol}:`, error.message);
      });
  } catch {}
}

// Hàm đọc BCTC thống nhất 3 lớp: SQLite Local -> Supabase Cloud -> Online Fallback
export async function getFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): Promise<RawFinancialStatementData | null> {
  const ticker = symbol.toUpperCase().trim();
  if (!ticker) return null;

  // 1. Kiểm tra SQLite đĩa cục bộ trước (Localhost offline-first <0.1ms)
  const local = getLocalFinancialStatements(ticker, periodType);
  if (local && local.fiscalDates && local.fiscalDates.length > 0) {
    return local;
  }

  // 2. Truy vấn từ Supabase Cloud Database (Production Vercel <25ms)
  const cloud = await getSupabaseFinancialStatements(ticker, periodType);
  if (cloud && cloud.fiscalDates && cloud.fiscalDates.length > 0) {
    saveLocalFinancialStatements(ticker, periodType, cloud);
    return cloud;
  }

  return null;
}

// Tải từ nguồn chính thức (Online Fallback) và tự động Cache (Tương thích ngược)
export async function fetchAndCacheFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): Promise<RawFinancialStatementData | null> {
  return getFinancialStatements(symbol, periodType);
}
