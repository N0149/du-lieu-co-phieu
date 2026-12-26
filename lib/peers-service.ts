import { fetchAndCacheFinancialStatements } from "./financial-statements-db";
import { getAllStocks } from "./longlivestock";

export interface PeerMetricItem {
  ticker: string;
  name: string;
  sector: string;
  price: number | null;
  marketCap: number | null; // Tỷ đồng
  pe: number | null;
  pb: number | null;
  lastDate: string;
  periodLabel: string;
  
  // Chỉ số tài chính (Tỷ đồng)
  equity: number | null; // Vốn chủ sở hữu
  assets: number | null; // Tổng tài sản
  inventory: number | null; // Hàng tồn kho
  receivables: number | null; // Khoản phải thu
  liabilities: number | null; // Nợ phải trả
  
  // Chỉ số kinh doanh (Tỷ đồng)
  revenue: number | null; // Doanh thu thuần
  grossProfit: number | null; // Lợi nhuận gộp
  netProfit: number | null; // Lợi nhuận sau thuế của CĐ công ty mẹ
  
  // Tỷ suất (%)
  grossMargin: number | null; // Biên LN gộp (%)
  netMargin: number | null; // Biên LN ròng (%)
  roe: number | null; // ROE (%)
  roa: number | null; // ROA (%)

  // Lịch sử các kỳ gần đây cho biểu đồ xu hướng
  history?: {
    date: string;
    label: string;
    revenue: number | null;
    netProfit: number | null;
    roe: number | null;
    roa: number | null;
    grossMargin: number | null;
    netMargin: number | null;
    equity: number | null;
    inventory: number | null;
    receivables: number | null;
    assets: number | null;
  }[];
}

function formatPeriodLabel(isoDate: string, mode: "quarter" | "annual"): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length < 2) return isoDate;
  const year = parts[0];
  const month = parseInt(parts[1], 10);

  if (mode === "annual") return `${year}`;

  let q = "Q1";
  if (month >= 1 && month <= 3) q = "Q1";
  else if (month >= 4 && month <= 6) q = "Q2";
  else if (month >= 7 && month <= 9) q = "Q3";
  else q = "Q4";

  return `${q}/${year.slice(-2)}`;
}

// Tìm dòng chính xác nhất theo ưu tiên
function findRow(
  rows: Array<[string, number, number, ...Array<number | null>]> | undefined,
  exactOrPriorityNames: string[]
): number[] | null {
  if (!rows || !Array.isArray(rows)) return null;

  // 1. Tìm exact match trước (không phân biệt hoa thường)
  for (const target of exactOrPriorityNames) {
    const row = rows.find((r) => r[0] && r[0].trim().toLowerCase() === target.toLowerCase());
    if (row && row.length > 3) {
      return row.slice(3) as number[];
    }
  }

  // 2. Tìm contains match với level 0 hoặc ưu tiên chuỗi ngắn
  for (const target of exactOrPriorityNames) {
    const matched = rows.filter((r) => r[0] && r[0].toLowerCase().includes(target.toLowerCase()));
    if (matched.length > 0) {
      // Ưu tiên dòng có level 0 nếu có
      const level0 = matched.find((r) => r[1] === 0);
      const chosen = level0 || matched[0];
      if (chosen && chosen.length > 3) {
        return chosen.slice(3) as number[];
      }
    }
  }

  return null;
}

export async function getSingleStockPeerMetrics(
  ticker: string,
  period: "quarter" | "annual" = "quarter"
): Promise<PeerMetricItem | null> {
  const symbol = ticker.toUpperCase().trim();
  const allStocks = getAllStocks();
  const manifestItem = allStocks.find((s) => s.t === symbol);

  try {
    const data = await fetchAndCacheFinancialStatements(symbol, period);
    if (!data || !data.fiscalDates || data.fiscalDates.length === 0) {
      // Nếu chưa có BCTC chi tiết, fallback dữ liệu cơ bản từ manifest
      if (manifestItem) {
        return {
          ticker: symbol,
          name: manifestItem.n,
          sector: manifestItem.s || manifestItem.g || "Khác",
          price: manifestItem.px,
          marketCap: manifestItem.cap,
          pe: manifestItem.pe,
          pb: manifestItem.pb,
          lastDate: "",
          periodLabel: "",
          equity: null,
          assets: null,
          inventory: null,
          receivables: null,
          liabilities: null,
          revenue: null,
          grossProfit: null,
          netProfit: null,
          grossMargin: null,
          netMargin: null,
          roe: manifestItem.roe,
          roa: null,
        };
      }
      return null;
    }

    const dates = data.fiscalDates;
    const cdkt = data.cdkt || [];
    const kqkd = data.kqkd || [];

    const lastIdx = dates.length - 1;
    const lastDate = dates[lastIdx];
    const periodLabel = formatPeriodLabel(lastDate, period);

    // Lấy các chuỗi số liệu
    const equitySeries = findRow(cdkt, ["Vốn chủ sở hữu", "VỐN CHỦ SỞ HỮU", "Vốn và các quỹ"]);
    const assetsSeries = findRow(cdkt, ["TỔNG CỘNG TÀI SẢN", "Tổng cộng tài sản", "Tổng tài sản"]);
    const inventorySeries = findRow(cdkt, ["Hàng tồn kho", "HÀNG TỒN KHO"]);
    const receivablesSeries = findRow(cdkt, [
      "Các khoản phải thu ngắn hạn",
      "Phải thu ngắn hạn",
      "Các khoản phải thu",
    ]);
    const liabilitiesSeries = findRow(cdkt, ["NỢ PHẢI TRẢ", "Nợ phải trả", "Tổng nợ"]);

    const revenueSeries = findRow(kqkd, [
      "Doanh thu thuần về bán hàng và cung cấp dịch vụ",
      "Doanh thu thuần",
      "Tổng thu nhập hoạt động",
      "Thu nhập lãi thuần",
    ]);
    const grossProfitSeries = findRow(kqkd, [
      "Lợi nhuận gộp về bán hàng và cung cấp dịch vụ",
      "Lợi nhuận gộp",
    ]);
    const netProfitSeries = findRow(kqkd, [
      "Lợi nhuận của Cổ đông của Công ty mẹ",
      "Lãi/(lỗ) thuần sau thuế",
      "Lợi nhuận sau thuế thu nhập doanh nghiệp",
      "Lợi nhuận sau thuế",
    ]);

    // Giá trị kỳ gần nhất
    const equityVal = equitySeries ? equitySeries[lastIdx] : null;
    const assetsVal = assetsSeries ? assetsSeries[lastIdx] : null;
    const inventoryVal = inventorySeries ? inventorySeries[lastIdx] : null;
    const receivablesVal = receivablesSeries ? receivablesSeries[lastIdx] : null;
    const liabilitiesVal = liabilitiesSeries ? liabilitiesSeries[lastIdx] : null;

    const revenueVal = revenueSeries ? revenueSeries[lastIdx] : null;
    const grossProfitVal = grossProfitSeries ? grossProfitSeries[lastIdx] : null;
    const netProfitVal = netProfitSeries ? netProfitSeries[lastIdx] : null;

    // TTM profit cho ROE / ROA (xử lý chính xác giá trị 0 và số âm, tránh falsy bug)
    let netProfitTTM: number | null = null;
    if (period === "quarter" && netProfitSeries && netProfitSeries.length >= 4) {
      const last4 = netProfitSeries.slice(-4);
      if (last4.some((v) => v != null && Number.isFinite(v))) {
        netProfitTTM = last4.reduce((sum, v) => sum + (v || 0), 0);
      }
    } else if (netProfitVal != null && Number.isFinite(netProfitVal)) {
      netProfitTTM = netProfitVal;
    }

    const prevEqForRoe =
      equitySeries && lastIdx >= (period === "quarter" ? 4 : 1)
        ? equitySeries[lastIdx - (period === "quarter" ? 4 : 1)]
        : null;
    const avgEquityLatest =
      equityVal != null && equityVal > 0
        ? prevEqForRoe != null && prevEqForRoe > 0
          ? (equityVal + prevEqForRoe) / 2
          : equityVal
        : null;

    const prevAssForRoa =
      assetsSeries && lastIdx >= (period === "quarter" ? 4 : 1)
        ? assetsSeries[lastIdx - (period === "quarter" ? 4 : 1)]
        : null;
    const avgAssetsLatest =
      assetsVal != null && assetsVal > 0
        ? prevAssForRoa != null && prevAssForRoa > 0
          ? (assetsVal + prevAssForRoa) / 2
          : assetsVal
        : null;

    const grossMargin =
      revenueVal != null && grossProfitVal != null && revenueVal > 0
        ? Number(((grossProfitVal / revenueVal) * 100).toFixed(2))
        : null;
    const netMargin =
      revenueVal != null && netProfitVal != null && revenueVal > 0
        ? Number(((netProfitVal / revenueVal) * 100).toFixed(2))
        : null;
    const roe =
      avgEquityLatest != null && avgEquityLatest > 0 && netProfitTTM != null
        ? Number(((netProfitTTM / avgEquityLatest) * 100).toFixed(2))
        : manifestItem?.roe ?? null;
    const roa =
      avgAssetsLatest != null && avgAssetsLatest > 0 && netProfitTTM != null
        ? Number(((netProfitTTM / avgAssetsLatest) * 100).toFixed(2))
        : null;

    // Xây dựng chuỗi lịch sử lên tới 16 kỳ gần nhất cho biểu đồ xu hướng
    // LƯU Ý: period === 'annual' dùng LNST năm trực tiếp (KHÔNG nhân 4!);
    // period === 'quarter' dùng TTM 4 quý cộng dồn để tránh nhiễu mùa vụ.
    const historyCount = Math.min(16, dates.length);
    const startHIdx = dates.length - historyCount;
    const history: PeerMetricItem["history"] = [];

    for (let i = startHIdx; i < dates.length; i++) {
      const d = dates[i];
      const r = revenueSeries ? revenueSeries[i] : null;
      const np = netProfitSeries ? netProfitSeries[i] : null;
      const gp = grossProfitSeries ? grossProfitSeries[i] : null;
      const eq = equitySeries ? equitySeries[i] : null;
      const inv = inventorySeries ? inventorySeries[i] : null;
      const rec = receivablesSeries ? receivablesSeries[i] : null;
      const ass = assetsSeries ? assetsSeries[i] : null;

      let annualizedNp: number | null = null;
      if (period === "annual") {
        annualizedNp = np != null && Number.isFinite(np) ? np : null;
      } else if (netProfitSeries) {
        if (i >= 3) {
          const slice4 = netProfitSeries.slice(i - 3, i + 1);
          if (slice4.every((v) => v != null && Number.isFinite(v))) {
            annualizedNp = slice4.reduce((s, v) => s + v, 0);
          }
        } else if (np != null && Number.isFinite(np)) {
          annualizedNp = np * 4;
        }
      }

      const prevIdx = i - (period === "annual" ? 1 : 4);
      const prevEq = equitySeries && prevIdx >= 0 ? equitySeries[prevIdx] : null;
      const denomEq =
        eq != null && eq > 0 ? (prevEq != null && prevEq > 0 ? (eq + prevEq) / 2 : eq) : null;

      const prevAss = assetsSeries && prevIdx >= 0 ? assetsSeries[prevIdx] : null;
      const denomAss =
        ass != null && ass > 0 ? (prevAss != null && prevAss > 0 ? (ass + prevAss) / 2 : ass) : null;

      history.push({
        date: d,
        label: formatPeriodLabel(d, period),
        revenue: r != null ? r / 1e9 : null,
        netProfit: np != null ? np / 1e9 : null,
        equity: eq != null ? eq / 1e9 : null,
        inventory: inv != null ? inv / 1e9 : null,
        receivables: rec != null ? rec / 1e9 : null,
        assets: ass != null ? ass / 1e9 : null,
        grossMargin:
          r != null && gp != null && r > 0 ? Number(((gp / r) * 100).toFixed(2)) : null,
        netMargin:
          r != null && np != null && r > 0 ? Number(((np / r) * 100).toFixed(2)) : null,
        roe:
          denomEq != null && denomEq > 0 && annualizedNp != null
            ? Number(((annualizedNp / denomEq) * 100).toFixed(2))
            : null,
        roa:
          denomAss != null && denomAss > 0 && annualizedNp != null
            ? Number(((annualizedNp / denomAss) * 100).toFixed(2))
            : null,
      });
    }

    return {
      ticker: symbol,
      name: manifestItem?.n || symbol,
      sector: manifestItem?.s || manifestItem?.g || "Khác",
      price: manifestItem?.px || null,
      marketCap: manifestItem?.cap || null,
      pe: manifestItem?.pe || null,
      pb: manifestItem?.pb || null,
      lastDate,
      periodLabel,
      equity: equityVal != null ? equityVal / 1e9 : null,
      assets: assetsVal != null ? assetsVal / 1e9 : null,
      inventory: inventoryVal != null ? inventoryVal / 1e9 : null,
      receivables: receivablesVal != null ? receivablesVal / 1e9 : null,
      liabilities: liabilitiesVal != null ? liabilitiesVal / 1e9 : null,
      revenue: revenueVal != null ? revenueVal / 1e9 : null,
      grossProfit: grossProfitVal != null ? grossProfitVal / 1e9 : null,
      netProfit: netProfitVal != null ? netProfitVal / 1e9 : null,
      grossMargin,
      netMargin,
      roe,
      roa,
      history,
    };
  } catch (err) {
    console.error(`[getSingleStockPeerMetrics] Error for ${symbol}:`, err);
    return null;
  }
}

export async function getPeersComparisonData(
  symbols: string[],
  period: "quarter" | "annual" = "quarter"
): Promise<PeerMetricItem[]> {
  const uniqueSymbols = Array.from(new Set(symbols.map((s) => s.toUpperCase().trim())));
  const results = await Promise.all(
    uniqueSymbols.map((sym) => getSingleStockPeerMetrics(sym, period))
  );
  return results.filter((r): r is PeerMetricItem => r !== null);
}
