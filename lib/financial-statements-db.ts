import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReadOnlyDb, createLruCache } from "./sqlite-cache";

const LOCAL_FS_LRU = createLruCache<RawFinancialStatementData>(200, 15 * 60 * 1000);
const CLOUD_FS_LRU = createLruCache<RawFinancialStatementData>(300, 10 * 60 * 1000);
const FS_NEGATIVE_LRU = createLruCache<boolean>(500, 60 * 1000);

const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data");
const DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, "financial_statements.db");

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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  supabaseInstance = createClient(url, key);
  return supabaseInstance;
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
  const lruKey = `${ticker}_${periodType}`;
  if (data?.fiscalDates?.length) {
    LOCAL_FS_LRU.set(lruKey, data);
  }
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

// Đọc BCTC từ Supabase Cloud Database (<25ms, LRU giới hạn bộ nhớ + negative cache 60s)
export async function getSupabaseFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): Promise<RawFinancialStatementData | null> {
  const ticker = symbol.toUpperCase().trim();
  const cacheKey = `${ticker}_${periodType}`;
  const cached = CLOUD_FS_LRU.get(cacheKey);
  if (cached) {
    return cached;
  }
  if (FS_NEGATIVE_LRU.get(cacheKey)) {
    return null;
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

    if (error || !data || !data.fiscal_dates) {
      if (!error) FS_NEGATIVE_LRU.set(cacheKey, true);
      return null;
    }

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

    CLOUD_FS_LRU.set(cacheKey, result);
    LOCAL_FS_LRU.set(cacheKey, result);
    return result;
  } catch (err) {
    console.error(`[getSupabaseFinancialStatements] Lỗi truy vấn ${ticker}:`, err);
    return null;
  }
}

// Hàm đọc BCTC thống nhất 2 lớp: SQLite Local -> Supabase Cloud (kèm LRU & negative cache)
export async function getFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): Promise<RawFinancialStatementData | null> {
  const ticker = symbol.toUpperCase().trim();
  if (!ticker) return null;

  const cacheKey = `${ticker}_${periodType}`;
  if (FS_NEGATIVE_LRU.get(cacheKey)) {
    return null;
  }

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

  FS_NEGATIVE_LRU.set(cacheKey, true);
  return null;
}

// Tải từ nguồn chính thức (Online Fallback) và tự động Cache (Tương thích ngược)
export async function fetchAndCacheFinancialStatements(
  symbol: string,
  periodType: "quarter" | "annual" = "quarter"
): Promise<RawFinancialStatementData | null> {
  return getFinancialStatements(symbol, periodType);
}
