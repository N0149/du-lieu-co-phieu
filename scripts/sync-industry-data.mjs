/**
 * Script tải và đồng bộ toàn bộ dữ liệu Đánh Giá Ngành ICB từ ruatichsan.com
 *
 * Dữ liệu bao gồm:
 * 1. Cây phân cấp ngành ICB (L1 -> L2 -> L3 -> L4 & mapping mã cổ phiếu): config/icb_hierarchy.json
 * 2. Tổng quan vốn hóa, P/E, P/B thị trường & từng ngành L2: config/sector_icb_summary.json
 * 3. Kết quả kinh doanh Doanh thu, LNST đa quý từ 2018 đến nay: config/icb_kqkd/{code}.json
 * 4. Bảng định giá P/E, P/B, P/S hiện tại vs lịch sử 1Y, 3Y, 5Y, 10Y: public/sector-valuation/overview
 * 5. Bộ chỉ số mạng nhện ngành Ngân hàng & Chứng khoán: spider/{banking,securities}_spider.json
 *
 * Cách dùng:
 *   node scripts/sync-industry-data.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const INDUSTRY_DIR = path.join(ROOT_DIR, 'data', 'industry');
const KQKD_DIR = path.join(INDUSTRY_DIR, 'kqkd');
const SPIDER_DIR = path.join(INDUSTRY_DIR, 'spider');

const CIPHER_KEY_HEX = 'fa4abc75c049cac6b2d58d501f183a3f4eeace7d3f79f37724b1737d095371e5';
const Hs = [82, 84, 90, 49]; // 'R', 'T', 'Z', '1'

function isGzip(bytes) {
  if (bytes.length < Hs.length) return false;
  return Hs.every((b, idx) => bytes[idx] === b);
}

async function decompressGzip(bytes) {
  const ds = new DecompressionStream('gzip');
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    }
  }).pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

let cryptoKeyCache = null;
async function getCryptoKey() {
  if (cryptoKeyCache) return cryptoKeyCache;
  const bytes = new Uint8Array(CIPHER_KEY_HEX.match(/.{2}/g).map((h) => parseInt(h, 16)));
  cryptoKeyCache = await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['decrypt']);
  return cryptoKeyCache;
}

async function decryptApiResponse(res) {
  if (res.headers.get('X-Encrypted') !== '1') {
    return await res.json();
  }
  const buf = await res.arrayBuffer();
  const key = await getCryptoKey();
  const rawBytes = new Uint8Array(buf);
  const iv = rawBytes.slice(0, 12);
  const ciphertext = rawBytes.slice(12);
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  let decryptedBytes = new Uint8Array(decryptedBuf);
  if (isGzip(decryptedBytes)) {
    decryptedBytes = await decompressGzip(decryptedBytes.subarray(Hs.length));
  }
  return JSON.parse(new TextDecoder().decode(decryptedBytes));
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

async function fetchJson(url, options = {}, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'application/json',
          ...options.headers,
        },
        ...options,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} when fetching ${url}`);
      }
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, attempt * 500));
    }
  }
}

function resolveCompleteMarketQuarterIso(marketKqkd) {
  const quarters = Array.isArray(marketKqkd?.quarters) ? marketKqkd.quarters : [];
  const revenues = Array.isArray(marketKqkd?.revenue) ? marketKqkd.revenue : [];
  if (quarters.length === 0) return '';
  let idx = quarters.length - 1;
  while (idx > 0) {
    const currRev = Number(revenues[idx]) || 0;
    const prevVals = [];
    for (let j = Math.max(0, idx - 4); j < idx; j++) {
      const v = Number(revenues[j]);
      if (Number.isFinite(v) && v > 0) prevVals.push(v);
    }
    const prevAvg = prevVals.length > 0 ? prevVals.reduce((a, b) => a + b, 0) / prevVals.length : 0;
    if (prevAvg > 0 && currRev < prevAvg * 0.4) {
      idx--;
    } else {
      break;
    }
  }
  return quarters[idx] || '';
}

async function syncIndustryData() {
  const startTime = Date.now();
  const skipManifest = process.argv.includes('--skip-manifest');
  const compileOnly = process.argv.includes('--compile-only');
  console.log('🚀 [Sync Industry] Bắt đầu đồng bộ dữ liệu ngành ICB...');

  ensureDir(INDUSTRY_DIR);
  ensureDir(KQKD_DIR);
  ensureDir(SPIDER_DIR);

  if (!compileOnly) {
    // 1. Tải icb_hierarchy.json, sector_icb_summary.json và sector_stocks.json
    console.log('📦 1/4 Đang tải cây ngành ICB & Tổng quan vốn hóa/định giá...');
    const hierarchy = await fetchJson('https://ruatichsan.com/config/icb_hierarchy.json');
    await new Promise((r) => setTimeout(r, 100));
    const summary = await fetchJson('https://ruatichsan.com/config/sector_icb_summary.json');
    await new Promise((r) => setTimeout(r, 100));
    const sectorStocks = await fetchJson('https://ruatichsan.com/config/sector_stocks.json').catch(() => null);

    fs.writeFileSync(
      path.join(INDUSTRY_DIR, 'icb_hierarchy.json'),
      JSON.stringify(hierarchy, null, 2),
      'utf-8'
    );
    fs.writeFileSync(
      path.join(INDUSTRY_DIR, 'sector_icb_summary.json'),
      JSON.stringify(summary, null, 2),
      'utf-8'
    );
    if (sectorStocks) {
      fs.writeFileSync(
        path.join(INDUSTRY_DIR, 'sector_stocks.json'),
        JSON.stringify(sectorStocks, null, 2),
        'utf-8'
      );
    }
    console.log('   ✅ Đã lưu icb_hierarchy.json, sector_icb_summary.json và sector_stocks.json');

    // 2. Tải toàn bộ KQKD: toàn thị trường ('market') và 19 ngành L2
    const l2Codes = Object.keys(summary.l2_sectors || {});
    const kqkdCodes = ['market', ...l2Codes];
    console.log(`📊 2/4 Đang tải KQKD cho ${kqkdCodes.length} nhóm ngành (Thị trường + 19 ngành L2)...`);

    let kqkdSuccessCount = 0;
    for (const code of kqkdCodes) {
      let attempts = 0;
      while (attempts < 3) {
        attempts++;
        try {
          const kqkdData = await fetchJson(`https://ruatichsan.com/config/icb_kqkd/${code}.json`);
          fs.writeFileSync(
            path.join(KQKD_DIR, `${code}.json`),
            JSON.stringify(kqkdData, null, 2),
            'utf-8'
          );
          kqkdSuccessCount++;
          break;
        } catch (err) {
          if (attempts >= 3) {
            console.warn(`   ⚠️ Không tải được KQKD cho mã ${code}:`, err.message);
          } else {
            await new Promise((r) => setTimeout(r, 200));
          }
        }
      }
    }
    console.log(`   ✅ Đã lưu ${kqkdSuccessCount}/${kqkdCodes.length} file KQKD`);

    // 3. Tải bảng Định giá tổng quan ngành (sector-valuation/overview)
    console.log('📈 3/4 Đang tải dữ liệu Định giá đa khung thời gian (1Y, 3Y, 5Y, 10Y)...');
    try {
      const valRes = await fetch('https://api.ruatichsan.com/api/v1/data/public/sector-valuation/overview', {
        headers: {
          Origin: 'https://ruatichsan.com',
          Referer: 'https://ruatichsan.com/',
        },
      });
      if (valRes.ok) {
        const valData = await decryptApiResponse(valRes);
        fs.writeFileSync(
          path.join(INDUSTRY_DIR, 'sector_valuation_overview.json'),
          JSON.stringify(valData, null, 2),
          'utf-8'
        );
        console.log(`   ✅ Đã lưu sector_valuation_overview.json (${valData.sectors?.length || 0} ngành)`);
      } else {
        console.warn(`   ⚠️ API sector-valuation trả về status ${valRes.status}`);
      }
    } catch (err) {
      console.warn('   ⚠️ Lỗi giải mã dữ liệu định giá ngành:', err.message);
    }

    // 4. Tải dữ liệu mạng nhện Spider Chart & Benchmark chuyên biệt (Ngân hàng & Chứng khoán)
    console.log('🕸️ 4/4 Đang tải bộ dữ liệu chuyên biệt Ngân hàng & Chứng khoán...');
    for (const spiderType of ['banking_spider', 'securities_spider']) {
      try {
        const spiderRes = await fetch(`https://api.ruatichsan.com/api/v1/data/public/industry-spider/${spiderType}`, {
          headers: {
            Origin: 'https://ruatichsan.com',
            Referer: 'https://ruatichsan.com/',
          },
        });
        if (spiderRes.ok) {
          const spiderData = await decryptApiResponse(spiderRes);
          fs.writeFileSync(
            path.join(SPIDER_DIR, `${spiderType}.json`),
            JSON.stringify(spiderData, null, 2),
            'utf-8'
          );
          console.log(`   ✅ Đã lưu spider/${spiderType}.json`);
        } else {
          console.warn(`   ⚠️ Status ${spiderRes.status} khi tải ${spiderType}`);
        }
      } catch (err) {
        console.warn(`   ⚠️ Lỗi tải spider/${spiderType}.json:`, err.message);
      }
    }

    // Tải banking-industry-benchmark (Cơ cấu kỳ hạn & nhóm khách hàng của 27 ngân hàng)
    try {
      const benchRes = await fetch('https://api.ruatichsan.com/api/v1/data/public/banking-industry-benchmark', {
        headers: {
          Origin: 'https://ruatichsan.com',
          Referer: 'https://ruatichsan.com/',
        },
      });
      if (benchRes.ok) {
        const benchData = await decryptApiResponse(benchRes);
        fs.writeFileSync(
          path.join(INDUSTRY_DIR, 'banking_benchmark.json'),
          JSON.stringify(benchData, null, 2),
          'utf-8'
        );
        console.log('   ✅ Đã lưu banking_benchmark.json (Cơ cấu cho vay 27 ngân hàng)');
      }
    } catch (err) {
      console.warn('   ⚠️ Lỗi tải banking_benchmark.json:', err.message);
    }

    // 5. Cập nhật danh mục & định giá realtime từng cổ phiếu từ LongLiveStock (bỏ qua nếu --skip-manifest)
    if (!skipManifest) {
      console.log('⚡ 5/5 Đang cập nhật giá & định giá chi tiết từng cổ phiếu...');
      try {
        const manifestDest = path.join(ROOT_DIR, 'data', 'longlive_manifest.json');
        const manifestRes = await fetchJson('https://longlivestock.com/data/manifest.json');
        if (manifestRes && Array.isArray(manifestRes.items)) {
          const customPath = path.join(ROOT_DIR, 'data', 'custom_stocks_manifest.json');
          if (fs.existsSync(customPath)) {
            try {
              const custom = JSON.parse(fs.readFileSync(customPath, 'utf8'));
              const existing = new Set(manifestRes.items.map((i) => i.t.toUpperCase()));
              for (const c of custom) {
                if (!existing.has(c.t.toUpperCase())) {
                  manifestRes.items.push(c);
                }
              }
              manifestRes.count = manifestRes.items.length;
            } catch {}
          }
          fs.writeFileSync(manifestDest, JSON.stringify(manifestRes, null, 2), 'utf-8');
          console.log(`   ✅ Đã cập nhật longlive_manifest.json (${manifestRes.items.length} mã cổ phiếu)`);
        }
      } catch (err) {
        console.warn('   ⚠️ Không tải được manifest:', err.message);
      }
    }
  }

  // 6. Biên dịch sẵn KQKD quý chuẩn + LNST TTM & VCSH từng mã từ SQLite sang stock_kqkd_latest.json v2 (< 2ms load cho /nganh SSR)
  try {
    const dbPath = path.join(ROOT_DIR, 'data', 'financial_statements.db');
    const marketKqkdPath = path.join(KQKD_DIR, 'market.json');
    if (fs.existsSync(dbPath) && fs.existsSync(marketKqkdPath)) {
      const marketKqkd = JSON.parse(fs.readFileSync(marketKqkdPath, 'utf-8'));
      const targetQuarterIso = resolveCompleteMarketQuarterIso(marketKqkd);
      const db = new DatabaseSync(dbPath, { open: true, readOnly: true });
      const rows = db
        .prepare("SELECT symbol, fiscal_dates, cdkt, kqkd FROM financial_statements WHERE period_type = 'quarter'")
        .all();
      const items = {};
      for (const row of rows) {
        const sym = String(row.symbol || '').toUpperCase().trim();
        if (!sym) continue;
        try {
          const dates = JSON.parse(row.fiscal_dates);
          if (!Array.isArray(dates) || dates.length === 0) continue;
          let dateIdx = targetQuarterIso ? dates.lastIndexOf(targetQuarterIso) : -1;
          if (dateIdx < 0 && targetQuarterIso) {
            for (let i = dates.length - 1; i >= 0; i--) {
              if (dates[i] <= targetQuarterIso) {
                dateIdx = i;
                break;
              }
            }
          }
          if (dateIdx < 0) dateIdx = dates.length - 1;
          const kqkd = JSON.parse(row.kqkd || '[]');
          if (!Array.isArray(kqkd)) continue;
          const extractVal = (r) => {
            const idx = r.length - dates.length + dateIdx;
            if (idx < 0 || idx >= r.length) return null;
            const v = Number(r[idx]);
            return Number.isFinite(v) ? v / 1e9 : null;
          };
          const extractLatestTtm = (r) => {
            const nums = [];
            for (let i = r.length - 1; i >= 3; i--) {
              if (typeof r[i] === 'number' && Number.isFinite(r[i])) {
                nums.push(r[i] / 1e9);
                if (nums.length === 4) break;
              }
            }
            if (nums.length < 4) return null;
            return Math.round(nums.reduce((a, b) => a + b, 0) * 10) / 10;
          };
          let rev = null, revP = 99, lnst = null, lnstP = 99, npmTtm = null, npmTtmP = 99;
          for (const r of kqkd) {
            if (!Array.isArray(r) || r.length < dates.length) continue;
            const label = String(r[0] || '').trim().toLowerCase();
            if (!label) continue;
            if (label === 'doanh thu thuần về bán hàng và cung cấp dịch vụ') { const v = extractVal(r); if (v !== null && revP > 1) { rev = v; revP = 1; } }
            else if (label === 'tổng thu nhập hoạt động') { const v = extractVal(r); if (v !== null && revP > 2) { rev = v; revP = 2; } }
            else if (label === 'doanh thu thuần về hoạt động kinh doanh' || label === 'doanh thu hoạt động' || label === 'doanh thu thuần từ hoạt động kinh doanh bảo hiểm') { const v = extractVal(r); if (v !== null && revP > 3) { rev = v; revP = 3; } }
            else if (label.startsWith('doanh thu thuần') && revP > 4) { const v = extractVal(r); if (v !== null) { rev = v; revP = 4; } }
            if (label === 'lợi nhuận sau thuế thu nhập doanh nghiệp') {
              const v = extractVal(r); if (v !== null && lnstP > 1) { lnst = v; lnstP = 1; }
              const ttm = extractLatestTtm(r); if (ttm !== null && npmTtmP > 2) { npmTtm = ttm; npmTtmP = 2; }
            } else if (label === 'lợi nhuận sau thuế của cổ đông công ty mẹ') {
              const v = extractVal(r); if (v !== null && lnstP > 2) { lnst = v; lnstP = 2; }
              const ttm = extractLatestTtm(r); if (ttm !== null && npmTtmP > 1) { npmTtm = ttm; npmTtmP = 1; }
            }
          }
          let equityQ = null;
          try {
            const cdkt = JSON.parse(row.cdkt || '[]');
            if (Array.isArray(cdkt)) {
              for (const r of cdkt) {
                if (!Array.isArray(r) || r.length < 4) continue;
                const label = String(r[0] || '').trim().toLowerCase();
                if (label === 'vốn chủ sở hữu' || label === 'nguồn vốn chủ sở hữu' || label === 'vốn và các quỹ') {
                  for (let i = r.length - 1; i >= 3; i--) {
                    if (typeof r[i] === 'number' && Number.isFinite(r[i])) {
                      equityQ = Math.round((r[i] / 1e9) * 10) / 10;
                      break;
                    }
                  }
                  if (equityQ !== null) break;
                }
              }
            }
          } catch {}
          if (rev !== null || lnst !== null || npmTtm !== null) {
            items[sym] = [
              rev !== null ? Math.round(rev * 10) / 10 : 0,
              lnst !== null ? Math.round(lnst * 10) / 10 : 0,
              npmTtm,
              equityQ,
            ];
          }
        } catch {}
      }
      db.close();
      const outPath = path.join(INDUSTRY_DIR, 'stock_kqkd_latest.json');
      fs.writeFileSync(
        `${outPath}.tmp`,
        JSON.stringify({ version: 2, quarter: targetQuarterIso, generatedAt: new Date().toISOString(), count: Object.keys(items).length, items }),
        'utf-8'
      );
      fs.renameSync(`${outPath}.tmp`, outPath);
      console.log(`   ✅ Đã biên dịch stock_kqkd_latest.json v2 (${Object.keys(items).length} mã, kỳ chuẩn ${targetQuarterIso})`);
    }
  } catch (err) {
    console.warn('   ⚠️ Không biên dịch được stock_kqkd_latest.json:', err.message);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n🎉 [Sync Industry] Hoàn tất đồng bộ dữ liệu ngành trong ${duration}s!`);
}

syncIndustryData().catch((err) => {
  console.error('❌ Lỗi tiến trình đồng bộ ngành:', err);
  process.exit(1);
});
