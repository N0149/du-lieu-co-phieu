/**
 * Sync Open-Ended Funds Data (Quỹ Mở) from Fmarket API
 * 
 * Nguồn dữ liệu: Fmarket API (https://api.fmarket.vn/res/products/filter)
 * Outputs:
 *   1. data/funds_snapshot.json (Primary snapshot)
 *   2. lib/funds-data.ts (TypeScript static fallback & definitions)
 * 
 * Cách chạy:
 *   node scripts/sync-funds.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const SNAPSHOT_PATH = path.join(DATA_DIR, 'funds_snapshot.json');
const MANIFEST_PATH = path.join(DATA_DIR, 'longlive_manifest.json');
const FUNDS_DATA_TS_PATH = path.join(ROOT_DIR, 'lib', 'funds-data.ts');

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function formatVnDate(d) {
  if (Number.isNaN(d.getTime())) return '';
  return VN_DATE_FORMATTER.format(d);
}

function getVnYear(d) {
  const parts = VN_DATE_FORMATTER.format(d).split('/');
  return Number(parts[2]) || d.getUTCFullYear();
}

const STOCK_NAMES = {
  VIC: 'Tập đoàn Vingroup',
  VHM: 'CTCP Vinhomes',
  VRE: 'Vincom Retail',
  HPG: 'Tập đoàn Hòa Phát',
  HSG: 'Tập đoàn Hoa Sen',
  NKG: 'Thép Nam Kim',
  FPT: 'Tập đoàn FPT',
  MWG: 'Thế Giới Di Động',
  FRT: 'Bán lẻ FPT (Long Châu)',
  DGW: 'Thế Giới Số (Digiworld)',
  PNJ: 'Vàng bạc Phú Nhuận',
  MSN: 'Tập đoàn Masan',
  VNM: 'Vinamilk',
  SAB: 'Sabeco',
  KDC: 'Tập đoàn KIDO',
  QNS: 'Đường Quảng Ngãi',
  VCB: 'Vietcombank',
  BID: 'BIDV',
  CTG: 'VietinBank',
  TCB: 'Techcombank',
  MBB: 'Ngân hàng Quân Đội',
  ACB: 'Ngân hàng Á Châu',
  VPB: 'VPBank',
  STB: 'Sacombank',
  HDB: 'HDBank',
  TPB: 'TPBank',
  VIB: 'VIBank',
  SHB: 'SHB',
  LPB: 'LPBank',
  MSB: 'MSB',
  OCB: 'OCB',
  SSB: 'SeABank',
  EIB: 'Eximbank',
  SSI: 'Chứng khoán SSI',
  VND: 'Chứng khoán VNDIRECT',
  VCI: 'Chứng khoán Vietcap',
  HCM: 'Chứng khoán HSC',
  MBS: 'Chứng khoán MB',
  SHS: 'Chứng khoán SHS',
  FTS: 'Chứng khoán FPT',
  BSI: 'Chứng khoán BSC',
  CTS: 'Chứng khoán VietinBank',
  KDH: 'Nhà Khang Điền',
  NLG: 'Nam Long',
  DXG: 'Đất Xanh',
  PDR: 'Phát Đạt',
  DIG: 'DIC Corp',
  BCM: 'Becamex IDC',
  KBC: 'Kinh Bắc',
  IDC: 'Tổng Công ty IDICO',
  SZC: 'Sonadezi Châu Đức',
  VGC: 'Viglacera',
  GMD: 'Gemadept',
  HAH: 'Vận tải Hải An',
  VOS: 'Vận tải biển VN',
  PVT: 'Vận tải Dầu khí',
  GAS: 'Tổng công ty Khí VN',
  PLX: 'Petrolimex',
  PVD: 'Khoan Dầu khí',
  PVS: 'Dịch vụ Kỹ thuật Dầu khí',
  BSR: 'Lọc hóa dầu Bình Sơn',
  POW: 'PV Power',
  REE: 'Cơ Điện Lạnh',
  GEG: 'Điện Gia Lai',
  PC1: 'Tập đoàn PC1',
  HDG: 'Hà Đô Group',
  DGC: 'Hóa chất Đức Giang',
  DCM: 'Đạm Cà Mau',
  DPM: 'Đạm Phú Mỹ',
  CSV: 'Hóa chất Cơ bản Miền Nam',
  VHC: 'Thủy sản Vĩnh Hoàn',
  ANV: 'Thủy sản Nam Việt',
  FMC: 'Thực phẩm Sao Ta',
  CTR: 'Công trình Viettel',
  VGI: 'Viettel Global',
  BVH: 'Tập đoàn Bảo Việt',
  BMI: 'Bảo hiểm Bảo Minh',
  PVI: 'Bảo hiểm PVI',
  BMP: 'Nhựa Bình Minh',
  NTP: 'Nhựa Tiền Phong',
};

function buildStockNameMap() {
  const map = {};
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      const raw = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
      if (Array.isArray(raw?.items)) {
        for (const item of raw.items) {
          const sym = typeof item?.t === 'string' ? item.t.trim().toUpperCase() : '';
          const name = typeof item?.n === 'string' ? item.n.trim() : '';
          if (sym && name) map[sym] = name;
        }
      }
    }
  } catch (e) {
    console.warn('⚠️ Không đọc được longlive_manifest.json, dùng fallback STOCK_NAMES:', e.message);
  }
  return { ...map, ...STOCK_NAMES };
}

export async function fetchAndSyncFunds() {
  console.log('⏳ [Fmarket] Đang kết nối API lấy danh sách quỹ mở...');

  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  };

  const rawRows = [];
  const pageSize = 100;
  for (let page = 1; page <= 10; page++) {
    const res = await fetch('https://api.fmarket.vn/res/products/filter', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        types: ['NEW_FUND', 'TRADING_FUND'],
        page,
        pageSize,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      throw new Error(`Fmarket HTTP Error ${res.status}: ${res.statusText}`);
    }

    const json = await res.json();
    const pageRows = json?.data?.rows;
    if (!Array.isArray(pageRows) || pageRows.length === 0) break;
    rawRows.push(...pageRows);

    const total = Number(json?.data?.total) || 0;
    if (rawRows.length >= total || pageRows.length < pageSize) break;
  }

  if (rawRows.length === 0) {
    throw new Error('Fmarket returned empty fund rows');
  }

  // Chống trùng lặp nếu phân trang chồng lấp
  const uniqueRowsMap = new Map();
  for (const r of rawRows) {
    if (r?.id != null && !uniqueRowsMap.has(r.id)) {
      uniqueRowsMap.set(r.id, r);
    }
  }
  const rows = Array.from(uniqueRowsMap.values());

  console.log(`✅ [Fmarket] Đã tải danh sách ${rows.length} quỹ. Đang lấy danh mục chi tiết từng quỹ...`);

  const details = {};
  const chunkSize = 10;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    process.stdout.write(`   Tải chi tiết quỹ ${i + 1} - ${Math.min(i + chunkSize, rows.length)} / ${rows.length}...\r`);
    const results = await Promise.all(
      chunk.map(async (f) => {
        try {
          const detailRes = await fetch(`https://api.fmarket.vn/res/products/${f.id}`, {
            headers,
            signal: AbortSignal.timeout(10_000),
          });
          if (detailRes.ok) {
            const d = await detailRes.json();
            return d?.data;
          }
        } catch (e) {
          console.warn(`Lỗi khi tải chi tiết quỹ ${f.shortName} (id ${f.id}):`, e.message);
        }
        return null;
      })
    );

    for (let j = 0; j < chunk.length; j++) {
      details[chunk[j].id] = results[j];
    }
  }
  console.log('\n✅ [Fmarket] Tải xong toàn bộ chi tiết danh mục!');

  const stockNameMap = buildStockNameMap();
  const stockCounts = {};
  const industryStats = {};

  const now = new Date();
  const formattedDate = formatVnDate(now);
  const currentVnYear = getVnYear(now);

  const funds = rows.map((r) => {
    const det = details[r.id];

    let cat = 'equity';
    const typeCode = r.dataFundAssetType?.code;
    if (typeCode === 'BOND') cat = 'bond';
    else if (typeCode === 'BALANCED') cat = 'balanced';

    const stockHoldings = (det?.productTopHoldingList || [])
      .filter((h) => Boolean(h?.stockCode))
      .map((h) => {
        const sym = String(h.stockCode).trim().toUpperCase();
        return {
          symbol: sym,
          name: stockNameMap[sym] || sym,
          industry: (h.industry || 'Khác').trim(),
          weight: Number((h.netAssetPercent || 0).toFixed(2)),
          assetType: 'stock',
        };
      });

    const bondHoldings = (det?.productTopHoldingBondList || [])
      .filter((h) => Boolean(h?.stockCode))
      .map((h) => {
        const sym = String(h.stockCode).trim();
        return {
          symbol: sym,
          name: sym,
          industry: (h.industry || 'Trái phiếu').trim(),
          weight: Number((h.netAssetPercent || 0).toFixed(2)),
          assetType: 'bond',
        };
      });

    // Sắp xếp toàn bộ holdings giảm dần theo tỷ trọng để Top 3 luôn chính xác
    const holdings = [...stockHoldings, ...bondHoldings].sort((a, b) => b.weight - a.weight);

    // Thống kê cổ phiếu (chống đếm trùng trong cùng 1 quỹ)
    const seenStocksInFund = new Set();
    for (const h of stockHoldings) {
      if (seenStocksInFund.has(h.symbol)) continue;
      seenStocksInFund.add(h.symbol);
      if (!stockCounts[h.symbol]) {
        stockCounts[h.symbol] = {
          symbol: h.symbol,
          name: h.name,
          industry: h.industry,
          fundCount: 0,
          totalWeight: 0,
        };
      }
      stockCounts[h.symbol].fundCount++;
      stockCounts[h.symbol].totalWeight += h.weight;
    }

    // Lưu cơ cấu phân bổ ngành đầy đủ vào từng quỹ & thống kê Top ngành khớp 100%
    const fundIndustryMap = new Map();
    if (Array.isArray(det?.productIndustriesHoldingList)) {
      for (const ind of det.productIndustriesHoldingList) {
        const indName = typeof ind?.industry === 'string' ? ind.industry.trim() : '';
        const pct = Number(ind?.assetPercent || 0);
        if (indName && Number.isFinite(pct) && pct > 0) {
          fundIndustryMap.set(indName, (fundIndustryMap.get(indName) || 0) + pct);
        }
      }
    }

    const industries = Array.from(fundIndustryMap.entries())
      .map(([industry, weight]) => ({
        industry,
        weight: Number(weight.toFixed(2)),
      }))
      .sort((a, b) => b.weight - a.weight);

    for (const ind of industries) {
      if (!industryStats[ind.industry]) {
        industryStats[ind.industry] = {
          industry: ind.industry,
          fundCount: 0,
          totalWeight: 0,
        };
      }
      industryStats[ind.industry].fundCount++;
      industryStats[ind.industry].totalWeight += ind.weight;
    }

    // Ngày định giá NAV thực tế (ưu tiên extra.lastNAVDate thay vì giờ chạy batch updateAt)
    const navTs = r.extra?.lastNAVDate || det?.extra?.lastNAVDate || r.productNavChange?.updateAt || r.updateAt;
    const navDate = navTs ? formatVnDate(new Date(navTs)) : '';

    // Ngày cập nhật báo cáo danh mục nắm giữ
    const reportTs =
      det?.productTopHoldingList?.[0]?.updateAt ||
      det?.productTopHoldingBondList?.[0]?.updateAt ||
      det?.fundReport?.reportTime;
    const holdingsReportDate = reportTs ? formatVnDate(new Date(reportTs)) : undefined;

    const inception = r.firstIssueAt ? formatVnDate(new Date(r.firstIssueAt)) : '';

    // Tính YTD
    let ytd = r.productNavChange?.navToLastYear ?? null;
    if (ytd == null && r.lastYearNav > 0 && r.nav > 0) {
      ytd = Number((((r.nav - r.lastYearNav) / r.lastYearNav) * 100).toFixed(2));
    } else if (ytd == null && r.firstIssueAt) {
      const year = getVnYear(new Date(r.firstIssueAt));
      if (year === currentVnYear) {
        ytd = r.productNavChange?.navToEstablish != null ? Number(r.productNavChange.navToEstablish.toFixed(2)) : null;
      }
    }

    // Quy mô tài sản (AUM) thực tế từ det.fundReport.totalAssetValue
    const rawAum =
      det?.fundReport?.totalAssetValue ||
      r.fundReport?.totalAssetValue ||
      r.issueValue ||
      0;
    const aumBillionVnd =
      typeof rawAum === 'number' && Number.isFinite(rawAum) && rawAum > 0
        ? Number((rawAum / 1e9).toFixed(1))
        : undefined;

    // Cơ cấu tài sản (Cổ phiếu / Trái phiếu / Tiền mặt / Khác) từ productAssetHoldingList
    let stockPercent = null;
    let bondPercent = null;
    let cashPercent = null;
    let otherPercent = null;
    if (Array.isArray(det?.productAssetHoldingList) && det.productAssetHoldingList.length > 0) {
      let s = 0, b = 0, c = 0, o = 0;
      let hasAny = false;
      for (const item of det.productAssetHoldingList) {
        const pct = Number(item?.assetPercent);
        if (!Number.isFinite(pct) || pct < 0) continue;
        hasAny = true;
        const assetCode = String(item?.assetType?.code || '').toUpperCase();
        if (assetCode === 'STOCK' || assetCode === 'EQUITY') s += pct;
        else if (assetCode === 'BOND') b += pct;
        else if (assetCode === 'CASH' || assetCode === 'MONEY') c += pct;
        else o += pct;
      }
      if (hasAny) {
        stockPercent = Number(s.toFixed(2));
        bondPercent = Number(b.toFixed(2));
        cashPercent = Number(c.toFixed(2));
        otherPercent = Number(o.toFixed(2));
      }
    }

    const toNumOrNull = (v) =>
      typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(2)) : null;

    const riskLevel =
      typeof (det?.riskLevel?.name || r.riskLevel?.name) === 'string'
        ? String(det?.riskLevel?.name || r.riskLevel?.name).trim()
        : undefined;

    const rawBuyMin = Number(det?.buyMinValue ?? r.buyMinValue);
    const buyMinVnd =
      Number.isFinite(rawBuyMin) && rawBuyMin > 0 ? Math.round(rawBuyMin) : undefined;

    const code = String(r.shortName || r.code || r.id).trim();

    return {
      id: code.toLowerCase(),
      fmarketId: r.id,
      code,
      name: (r.name || code).trim(),
      category: cat,
      issuer: (r.owner?.shortName || r.owner?.name || 'Khác').trim(),
      issuerFullName: (r.owner?.name || '').trim(),
      nav: r.nav || 0,
      navDate: navDate || formattedDate,
      ...(holdingsReportDate ? { holdingsReportDate } : {}),
      ytdReturn: ytd != null ? Number(ytd.toFixed(2)) : null,
      return1M: toNumOrNull(r.productNavChange?.navTo1Months),
      return3M: toNumOrNull(r.productNavChange?.navTo3Months),
      return6M: toNumOrNull(r.productNavChange?.navTo6Months),
      return1Y: toNumOrNull(r.productNavChange?.navTo12Months),
      return3Y: toNumOrNull(r.productNavChange?.navTo36Months),
      return5Y: toNumOrNull(r.productNavChange?.navTo60Months),
      cagr3Y: toNumOrNull(r.productNavChange?.annualizedReturn36Months),
      returnInception: toNumOrNull(r.productNavChange?.navToEstablish),
      ...(aumBillionVnd != null ? { aumBillionVnd } : {}),
      stockPercent,
      bondPercent,
      cashPercent,
      otherPercent,
      ...(riskLevel ? { riskLevel } : {}),
      ...(buyMinVnd != null ? { buyMinVnd } : {}),
      managementFee: r.managementFee || 0,
      inceptionDate: inception,
      description: (r.description || '').trim(),
      holdings,
      industries,
    };
  });

  // Top 10 cổ phiếu được quỹ nắm giữ nhiều nhất
  const topStocks = Object.values(stockCounts)
    .map((item, idx) => ({
      rank: idx + 1,
      symbol: item.symbol,
      name: item.name,
      industry: item.industry,
      fundCount: item.fundCount,
      avgWeight: Number((item.totalWeight / item.fundCount).toFixed(2)),
    }))
    .sort((a, b) => b.fundCount - a.fundCount || b.avgWeight - a.avgWeight)
    .slice(0, 10)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  // Top 10 ngành nghề
  const topIndustries = Object.values(industryStats)
    .map((item, idx) => ({
      rank: idx + 1,
      industry: item.industry,
      fundCount: item.fundCount,
      avgWeight: Number((item.totalWeight / item.fundCount).toFixed(2)),
    }))
    .sort((a, b) => b.fundCount - a.fundCount || b.avgWeight - a.avgWeight)
    .slice(0, 10)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const issuers = ['Tất cả tổ chức', ...new Set(funds.map((f) => f.issuer).filter(Boolean))];

  const snapshot = {
    lastUpdated: now.toISOString(),
    formattedDate,
    fundsCount: funds.length,
    funds,
    topStocks,
    topIndustries,
    issuers,
  };

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  // 1. Ghi atomic snapshot JSON
  const tmpSnapshotPath = `${SNAPSHOT_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmpSnapshotPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  fs.renameSync(tmpSnapshotPath, SNAPSHOT_PATH);
  console.log(`\n🎉 [Thành công] Đã lưu snapshot dữ liệu ${funds.length} quỹ vào ${SNAPSHOT_PATH}`);

  // 2. Cập nhật lib/funds-data.ts để static fallback luôn đồng bộ (re-export types từ funds-types)
  try {
    const tsContent = `// Dữ liệu quỹ mở Việt Nam (Open-ended Mutual Funds Vietnam)
// Tự động đồng bộ từ hệ thống dữ liệu thị trường Fmarket

import type {
  Fund,
  StockHoldingStats,
  IndustryHoldingStats,
} from './funds-types'

export type {
  FundCategory,
  FundHolding,
  FundIndustryWeight,
  Fund,
  StockHoldingStats,
  IndustryHoldingStats,
  FundSnapshotData,
} from './funds-types'
export { FUND_CATEGORIES } from './funds-types'

export const FUND_ISSUERS: string[] = ${JSON.stringify(issuers, null, 2)}

export const FUNDS_DATA: Fund[] = ${JSON.stringify(funds, null, 2)}

export const TOP_STOCK_HOLDINGS: StockHoldingStats[] = ${JSON.stringify(topStocks, null, 2)}

export const TOP_INDUSTRY_HOLDINGS: IndustryHoldingStats[] = ${JSON.stringify(topIndustries, null, 2)}
`;
    fs.writeFileSync(FUNDS_DATA_TS_PATH, tsContent, 'utf-8');
    console.log(`✅ [Thành công] Đã cập nhật TypeScript fallback vào ${FUNDS_DATA_TS_PATH}`);
  } catch (tsErr) {
    console.warn('⚠️ Lỗi khi ghi lib/funds-data.ts:', tsErr.message);
  }

  console.log(`   - Ngày cập nhật: ${formattedDate} (${snapshot.lastUpdated})`);
  console.log(`   - Tổng số quỹ: ${funds.length}`);
  console.log(`   - Số lượng cổ phiếu top: ${topStocks.length}`);
  console.log(`   - Số lượng ngành top: ${topIndustries.length}`);
  console.log(`   - Tổ chức phát hành: ${issuers.length - 1} tổ chức`);

  return snapshot;
}

// Nếu gọi trực tiếp từ dòng lệnh
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  fetchAndSyncFunds().catch((err) => {
    console.error('❌ Lỗi khi đồng bộ dữ liệu quỹ mở:', err);
    process.exit(1);
  });
}
