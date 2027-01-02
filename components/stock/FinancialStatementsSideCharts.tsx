"use client";

import React, { useState, useMemo, useRef } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Area,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend,
} from "recharts";
import {
  TrendingUp,
  Wallet,
  Activity,
  X,
  Maximize2,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { RawFinancialStatementData } from "@/lib/financial-statements-db";
import { detectFinancialSector } from "@/lib/financial-statement-order";
import {
  DetailedAssetChartCard,
  DetailedCapitalChartCard,
  DetailedCashFlowChartCard,
  RevenueChartCard,
  ProfitChartCard,
  CustomChartTooltip,
} from "@/components/stock/GeneralDetailedFinancialCharts";
import { ChartWatermark } from "@/components/ChartWatermark";
import { ChartDownloadButton } from "@/components/ChartDownloadButton";

export interface FinancialStatementsSideChartsProps {
  ticker: string;
  activeTab: "cdkt" | "kqkd" | "lctt";
  periodMode: "quarter" | "annual";
  statementData: RawFinancialStatementData | null;
  startIndex: number;
  endIndex: number;
  selectedRowChart: {
    title: string;
    allValues: (number | null)[];
  } | null;
  onClearSelectedRow: () => void;
  onExpandModal: (item: { title: string; allValues: (number | null)[] }) => void;
  onCloseSidePanel: () => void;
}

function fmtMetricVal(val: number | null | undefined, isPerShare = false): string {
  if (val == null || isNaN(Number(val))) return "—";
  const num = Number(val);
  if (num === 0) return "0";
  if (isPerShare) {
    return Math.round(num).toLocaleString("vi-VN");
  }
  const abs = Math.abs(num);
  const dec = abs >= 100 ? 0 : 1;
  return num.toLocaleString("vi-VN", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function fmtPeriodLabel(isoDate: string, mode: "quarter" | "annual"): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length < 2) return isoDate;
  const year = parts[0];
  const month = parseInt(parts[1], 10);
  if (mode === "annual") return year;
  const q = Math.ceil(month / 3);
  return `Q${q}/${year.slice(2)}`;
}

// Tìm dòng theo danh sách từ khóa ưu tiên (exact match trước, contains match sau)
function findRowValues(rows: any[][] | undefined, keywords: string[]): (number | null)[] | null {
  if (!rows || rows.length === 0) return null;
  for (const kw of keywords) {
    const target = kw.toLowerCase().trim();
    const row = rows.find(
      (r) => r[0] && String(r[0]).replace(/^_+/, "").toLowerCase().trim() === target
    );
    if (row) return row.slice(3) as (number | null)[];
  }
  for (const kw of keywords) {
    const target = kw.toLowerCase().trim();
    const row = rows.find(
      (r) => r[0] && String(r[0]).replace(/^_+/, "").toLowerCase().trim().includes(target)
    );
    if (row) return row.slice(3) as (number | null)[];
  }
  return null;
}

function findRowArr(arr: any[][], keywords: string[]): any[] | undefined {
  for (const kw of keywords) {
    const target = kw.toLowerCase().trim();
    const exact = arr.find(
      (r) => r[0] && String(r[0]).replace(/^_+/, "").toLowerCase().trim() === target
    );
    if (exact) return exact;
  }
  for (const kw of keywords) {
    const target = kw.toLowerCase().trim();
    const partial = arr.find(
      (r) => r[0] && String(r[0]).replace(/^_+/, "").toLowerCase().trim().includes(target)
    );
    if (partial) return partial;
  }
  return undefined;
}

// Bóc tách số liệu Cân đối kế toán & Lưu chuyển tiền cho doanh nghiệp thường
function buildBalancePoints(
  periodMode: "quarter" | "annual",
  data: RawFinancialStatementData | null | undefined
) {
  if (!data || !data.fiscalDates) return [];
  const dates = data.fiscalDates;
  const cdkt = data.cdkt || [];
  const lctt = data.lctt || [];

  if (!Array.isArray(dates) || dates.length === 0 || (cdkt.length === 0 && lctt.length === 0)) return [];

  // Tài sản
  const rTien = findRowArr(cdkt, ["Tiền và tương đương tiền", "Tiền và các khoản tương đương tiền"]);
  const rDTNH = findRowArr(cdkt, ["Đầu tư ngắn hạn", "Đầu tư tài chính ngắn hạn", "Các khoản đầu tư tài chính ngắn hạn"]);
  const rPT = findRowArr(cdkt, ["Các khoản phải thu", "Các khoản phải thu ngắn hạn"]);
  const rTK = findRowArr(cdkt, ["Hàng tồn kho, ròng", "Hàng tồn kho"]);
  const rTSCD = findRowArr(cdkt, ["Tài sản cố định"]);
  const rDTDH = findRowArr(cdkt, ["Đầu tư dài hạn", "Đầu tư tài chính dài hạn"]);
  const rTongTS = findRowArr(cdkt, ["TỔNG CỘNG TÀI SẢN", "Tổng tài sản"]);

  // Nguồn vốn
  const rVayNH = findRowArr(cdkt, ["Vay ngắn hạn", "Vay và nợ thuê tài chính ngắn hạn"]);
  const rVayDH = findRowArr(cdkt, ["Vay dài hạn", "Vay và nợ thuê tài chính dài hạn"]);
  const rPTNB = findRowArr(cdkt, ["Phải trả người bán", "Phải trả người bán ngắn hạn"]);
  const rNMTT = findRowArr(cdkt, ["Người mua trả tiền trước", "Người mua trả tiền trước ngắn hạn"]);
  const rVCSH = findRowArr(cdkt, ["Vốn chủ sở hữu"]);
  const rTongNV = findRowArr(cdkt, ["Tổng cộng nguồn vốn", "Tổng nguồn vốn"]);

  // Lưu chuyển tiền
  const rOCF = findRowArr(lctt, [
    "Lưu chuyển tiền tệ ròng từ các hoạt động sản xuất kinh doanh",
    "Lưu chuyển tiền thuần từ hoạt động kinh doanh",
    "Lưu chuyển tiền thuần từ các hoạt động sản xuất kinh doanh",
  ]);
  const rICF = findRowArr(lctt, ["Lưu chuyển tiền thuần từ hoạt động đầu tư"]);
  const rCFF = findRowArr(lctt, ["Lưu chuyển tiền thuần từ hoạt động tài chính"]);
  const rNet = findRowArr(lctt, ["Lưu chuyển tiền thuần trong kỳ"]);

  const isQuarter = periodMode === "quarter";
  const toBillion = (val: any) => Math.round((Number(val) || 0) / 1e8) / 10;

  return dates.map((d, i) => {
    const col = i + 3;
    const qMatch = d.match(/Q([1-4])/i);
    const qNum = isQuarter
      ? qMatch
        ? parseInt(qMatch[1], 10)
        : Math.ceil(parseInt(d.split("-")[1] || "1", 10) / 3)
      : null;

    const tien = toBillion(rTien ? rTien[col] : 0);
    const dtnh = toBillion(rDTNH ? rDTNH[col] : 0);
    const pt = toBillion(rPT ? rPT[col] : 0);
    const tk = toBillion(rTK ? rTK[col] : 0);
    const tscd = toBillion(rTSCD ? rTSCD[col] : 0);
    const dtdh = toBillion(rDTDH ? rDTDH[col] : 0);
    const tongTS = toBillion(rTongTS ? rTongTS[col] : 0);
    const tsKhac = Math.max(0, Math.round((tongTS - (tien + dtnh + pt + tk + tscd + dtdh)) * 10) / 10);

    const vnh = toBillion(rVayNH ? rVayNH[col] : 0);
    const vdh = toBillion(rVayDH ? rVayDH[col] : 0);
    const ptnb = toBillion(rPTNB ? rPTNB[col] : 0);
    const nmtt = toBillion(rNMTT ? rNMTT[col] : 0);
    const vcsh = toBillion(rVCSH ? rVCSH[col] : 0);
    const tongNV = toBillion(rTongNV ? rTongNV[col] : 0) || tongTS;
    const nvKhac = Math.max(0, Math.round((tongNV - (vnh + vdh + ptnb + nmtt + vcsh)) * 10) / 10);

    const ocf = toBillion(rOCF ? rOCF[col] : 0);
    const icf = toBillion(rICF ? rICF[col] : 0);
    const cff = toBillion(rCFF ? rCFF[col] : 0);
    const netCash = toBillion(rNet ? rNet[col] : 0);

    return {
      date: d,
      displayDate: fmtPeriodLabel(d, periodMode),
      quarterNum: qNum,
      tien,
      dtnh,
      pt,
      tk,
      tscd,
      dtdh,
      tsKhac,
      tongTS,
      vcsh,
      nmtt,
      ptnb,
      vdh,
      vnh,
      nvKhac,
      tongNV,
      ocf,
      icf,
      cff,
      netCash,
    };
  });
}

// Bóc tách cơ cấu Tài sản & Nguồn vốn chuyên biệt cho Ngân hàng (TT49)
function buildBankBalancePoints(
  periodMode: "quarter" | "annual",
  data: RawFinancialStatementData | null | undefined
) {
  if (!data || !data.fiscalDates || !data.cdkt) return [];
  const dates = data.fiscalDates;
  const cdkt = data.cdkt;

  const rChoVay = findRowArr(cdkt, ["Cho vay khách hàng"]);
  const rCKDT = findRowArr(cdkt, ["Chứng khoán đầu tư", "Chứng khoán đầu tư sẵn sàng để bán"]);
  const rTCTD = findRowArr(cdkt, [
    "Tiền, vàng gửi tại các TCTD khác và cho vay các TCTD khác",
    "Tiền gửi tại các TCTD khác và cho vay các TCTD khác",
    "Tiền gửi tại ngân hàng nhà nước",
  ]);
  const rNHNN = findRowArr(cdkt, ["Tiền gửi tại NHNN", "Tiền gửi tại Ngân hàng Nhà nước"]);
  const rTongTS = findRowArr(cdkt, ["TỔNG CỘNG TÀI SẢN", "Tổng tài sản"]);

  const rTienGuiKH = findRowArr(cdkt, ["Tiền gửi của khách hàng"]);
  const rGTCG = findRowArr(cdkt, ["Phát hành giấy tờ có giá"]);
  const rVayTCTD = findRowArr(cdkt, [
    "Tiền gửi và vay các TCTD khác",
    "Tiền gửi của các TCTD khác",
    "Các khoản nợ Chính phủ và NHNN",
  ]);
  const rVCSH = findRowArr(cdkt, ["Vốn chủ sở hữu", "Vốn và các quỹ"]);
  const rTongNV = findRowArr(cdkt, ["Tổng cộng nguồn vốn", "Tổng nguồn vốn"]);

  const toBillion = (val: any) => Math.round((Number(val) || 0) / 1e8) / 10;

  return dates.map((d, i) => {
    const col = i + 3;
    const choVay = Math.max(0, toBillion(rChoVay ? rChoVay[col] : 0));
    const ckDauTu = Math.max(0, toBillion(rCKDT ? rCKDT[col] : 0));
    const tienGuiTctd = Math.max(
      0,
      toBillion(rTCTD ? rTCTD[col] : 0) + (rNHNN && rNHNN !== rTCTD ? toBillion(rNHNN[col]) : 0)
    );
    const tongTS = Math.max(0, toBillion(rTongTS ? rTongTS[col] : 0));
    const tsKhac = Math.max(0, Math.round((tongTS - (choVay + ckDauTu + tienGuiTctd)) * 10) / 10);

    const tienGuiKH = Math.max(0, toBillion(rTienGuiKH ? rTienGuiKH[col] : 0));
    const gtcgVay = Math.max(
      0,
      toBillion(rGTCG ? rGTCG[col] : 0) + toBillion(rVayTCTD ? rVayTCTD[col] : 0)
    );
    const vcsh = Math.max(0, toBillion(rVCSH ? rVCSH[col] : 0));
    const tongNV = Math.max(0, toBillion(rTongNV ? rTongNV[col] : 0)) || tongTS;
    const nvKhac = Math.max(0, Math.round((tongNV - (tienGuiKH + gtcgVay + vcsh)) * 10) / 10);

    return {
      date: d,
      displayDate: fmtPeriodLabel(d, periodMode),
      choVay,
      ckDauTu,
      tienGuiTctd,
      tsKhac,
      tongTS,
      tienGuiKH,
      gtcgVay,
      vcsh,
      nvKhac,
      tongNV,
    };
  });
}

export function FinancialStatementsSideCharts({
  ticker,
  activeTab,
  periodMode,
  statementData,
  startIndex,
  endIndex,
  selectedRowChart,
  onClearSelectedRow,
  onExpandModal,
  onCloseSidePanel,
}: FinancialStatementsSideChartsProps) {
  const [periodLimit, setPeriodLimit] = useState<number | "all" | "sync">(16);
  const selectedRowChartRef = useRef<HTMLDivElement>(null);
  const bankAssetChartRef = useRef<HTMLDivElement>(null);
  const bankCapitalChartRef = useRef<HTMLDivElement>(null);

  const fmtCompactYAxis = (v: number) => {
    const abs = Math.abs(v);
    if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${Math.round(v / 1_000)}k`;
    return `${Math.round(v)}`;
  };

  const sector = useMemo(
    () => detectFinancialSector(statementData?.kqkd || [], statementData?.cdkt || []),
    [statementData]
  );

  // 1. DỮ LIỆU CÂN ĐỐI KẾ TOÁN & DÒNG TIỀN
  const allBalancePoints = useMemo(() => {
    if (!statementData) return [];
    return buildBalancePoints(periodMode, statementData);
  }, [periodMode, statementData]);

  const balancePoints = useMemo(() => {
    if (!allBalancePoints || allBalancePoints.length === 0) return [];
    if (periodLimit === "sync") return allBalancePoints.slice(startIndex, endIndex);
    if (typeof periodLimit === "number" && periodLimit > 0) return allBalancePoints.slice(-periodLimit);
    return allBalancePoints;
  }, [allBalancePoints, periodLimit, startIndex, endIndex]);

  const allBankPoints = useMemo(() => {
    if (sector !== "bank" || !statementData) return [];
    return buildBankBalancePoints(periodMode, statementData);
  }, [sector, periodMode, statementData]);

  const bankPoints = useMemo(() => {
    if (!allBankPoints.length) return [];
    if (periodLimit === "sync") return allBankPoints.slice(startIndex, endIndex);
    if (typeof periodLimit === "number" && periodLimit > 0) return allBankPoints.slice(-periodLimit);
    return allBankPoints;
  }, [allBankPoints, periodLimit, startIndex, endIndex]);

  // 2. DỮ LIỆU KẾT QUẢ KINH DOANH (Hỗ trợ đầy đủ DN thường, Ngân hàng, CTCK, Bảo hiểm)
  const kqkdPoints = useMemo(() => {
    if (!statementData?.kqkd || !statementData?.fiscalDates) return [];
    const kqkd = statementData.kqkd;
    const dates = statementData.fiscalDates;
    const isQuarter = periodMode === "quarter";

    const revKeywords =
      sector === "bank"
        ? [
            "Tổng thu nhập hoạt động",
            "Thu nhập lãi thuần",
            "Thu nhập lãi và các khoản thu nhập tương tự",
          ]
        : sector === "securities"
          ? ["Cộng doanh thu hoạt động", "Tổng doanh thu hoạt động", "Doanh thu hoạt động"]
          : sector === "insurance"
            ? [
                "Doanh thu thuần từ hoạt động kinh doanh bảo hiểm",
                "Doanh thu thuần hoạt động kinh doanh bảo hiểm",
                "Doanh thu phí bảo hiểm thuần",
                "Tổng doanh thu hoạt động kinh doanh bảo hiểm",
              ]
            : [
                "Doanh thu thuần về bán hàng và cung cấp dịch vụ",
                "Doanh thu thuần",
                "Doanh thu bán hàng và cung cấp dịch vụ",
                "Tổng doanh thu hoạt động",
              ];

    const rDT = findRowValues(kqkd, revKeywords);
    const rLNST = findRowValues(kqkd, [
      "Lợi nhuận của Cổ đông của Công ty mẹ",
      "Lợi nhuận sau thuế của cổ đông công ty mẹ",
      "Lợi nhuận sau thuế của công ty mẹ",
      "Lợi nhuận sau thuế thu nhập doanh nghiệp",
      "Lãi/(lỗ) thuần sau thuế",
      "Lợi nhuận sau thuế",
    ]);

    const findPrevYearIdx = (idx: number): number => {
      const curr = dates[idx];
      if (!curr || curr.length < 4) return -1;
      const yr = parseInt(curr.slice(0, 4), 10);
      if (!Number.isFinite(yr)) return -1;
      if (isQuarter && curr.length >= 7) {
        const exact = dates.indexOf(`${yr - 1}${curr.slice(4)}`);
        if (exact !== -1) return exact;
        const currQ = Math.ceil(parseInt(curr.slice(5, 7), 10) / 3);
        return dates.findIndex((dt) => {
          if (!dt || dt.length < 7) return false;
          return parseInt(dt.slice(0, 4), 10) === yr - 1 && Math.ceil(parseInt(dt.slice(5, 7), 10) / 3) === currQ;
        });
      }
      return dates.findIndex((dt) => dt && dt.length >= 4 && parseInt(dt.slice(0, 4), 10) === yr - 1);
    };

    const all = dates.map((d, i) => {
      const toBilNullable = (val: any): number | null => {
        if (val == null || Number.isNaN(Number(val))) return null;
        return Math.round((Number(val) / 1e8)) / 10;
      };

      const rawDT = rDT ? rDT[i] : null;
      const rawLNST = rLNST ? rLNST[i] : null;
      const doanhThu = toBilNullable(rawDT);
      const lnst = toBilNullable(rawLNST);

      const prevIdx = findPrevYearIdx(i);
      let tangTruongDT: number | null = null;
      let tangTruongLNST: number | null = null;

      if (prevIdx >= 0 && rDT && rawDT != null && rDT[prevIdx] != null) {
        const prevDT = Number(rDT[prevIdx]);
        if (prevDT > 0) {
          const pct = ((Number(rawDT) - prevDT) / prevDT) * 100;
          tangTruongDT = parseFloat(Math.max(-200, Math.min(500, pct)).toFixed(1));
        }
      }
      if (prevIdx >= 0 && rLNST && rawLNST != null && rLNST[prevIdx] != null) {
        const prevLNST = Number(rLNST[prevIdx]);
        if (prevLNST !== 0) {
          const pct = ((Number(rawLNST) - prevLNST) / Math.abs(prevLNST)) * 100;
          tangTruongLNST = parseFloat(Math.max(-200, Math.min(500, pct)).toFixed(1));
        }
      }

      const qMatch = d.match(/Q([1-4])/i);
      const qNum = isQuarter
        ? qMatch
          ? parseInt(qMatch[1], 10)
          : Math.ceil(parseInt(d.split("-")[1] || "1", 10) / 3)
        : null;

      return {
        date: d,
        displayDate: fmtPeriodLabel(d, periodMode),
        quarterNum: qNum,
        doanhThu,
        tangTruongDT,
        lnst,
        tangTruongLNST,
      };
    });

    if (periodLimit === "sync") return all.slice(startIndex, endIndex);
    if (typeof periodLimit === "number" && periodLimit > 0) return all.slice(-periodLimit);
    return all;
  }, [statementData, sector, periodMode, periodLimit, startIndex, endIndex]);

  // 3. DỮ LIỆU KHI CHỌN RIÊNG 1 DÒNG CHỈ TIÊU (Nhận diện EPS đơn vị VNĐ & đúng YoY theo Quý/Năm)
  const selectedRowData = useMemo(() => {
    if (!selectedRowChart || !statementData?.fiscalDates) return null;
    const allFiscalDates = statementData.fiscalDates;
    const lowerTitle = selectedRowChart.title.toLowerCase();
    const isPerShare =
      lowerTitle.includes("lãi cơ bản trên cổ phiếu") ||
      lowerTitle.includes("lãi suy giảm trên cổ phiếu");

    const all = allFiscalDates.map((d, i) => {
      const rawVal = selectedRowChart.allValues[i];
      const val =
        rawVal != null
          ? isPerShare
            ? Math.round(Number(rawVal) || 0)
            : Math.round((Number(rawVal) || 0) / 1e8) / 10
          : null;
      return {
        date: d,
        displayDate: fmtPeriodLabel(d, periodMode),
        val,
        rawVal,
      };
    });

    let points = all;
    let sliceStart = 0;
    if (periodLimit === "sync") {
      sliceStart = startIndex;
      points = all.slice(startIndex, endIndex);
    } else if (typeof periodLimit === "number" && periodLimit > 0) {
      sliceStart = Math.max(0, all.length - periodLimit);
      points = all.slice(sliceStart);
    }

    const validVals = points.filter((p) => p.val != null).map((p) => p.val as number);
    const latest = points[points.length - 1];
    const latestGlobalIdx = sliceStart + points.length - 1;
    let yoyPrevIdx = -1;
    const latestDateStr = allFiscalDates[latestGlobalIdx];
    if (latestDateStr && latestDateStr.length >= 4) {
      const yr = parseInt(latestDateStr.slice(0, 4), 10);
      if (periodMode === "quarter" && latestDateStr.length >= 7) {
        const exact = allFiscalDates.indexOf(`${yr - 1}${latestDateStr.slice(4)}`);
        if (exact !== -1) {
          yoyPrevIdx = exact;
        } else {
          const q = Math.ceil(parseInt(latestDateStr.slice(5, 7), 10) / 3);
          yoyPrevIdx = allFiscalDates.findIndex(
            (dt) =>
              dt &&
              dt.length >= 7 &&
              parseInt(dt.slice(0, 4), 10) === yr - 1 &&
              Math.ceil(parseInt(dt.slice(5, 7), 10) / 3) === q
          );
        }
      } else {
        yoyPrevIdx = allFiscalDates.findIndex(
          (dt) => dt && dt.length >= 4 && parseInt(dt.slice(0, 4), 10) === yr - 1
        );
      }
    }
    const yoyPrev = yoyPrevIdx >= 0 ? all[yoyPrevIdx] : null;

    const yoyPct =
      latest?.val != null && yoyPrev?.val != null && yoyPrev.val !== 0
        ? Number((((latest.val - yoyPrev.val) / Math.abs(yoyPrev.val)) * 100).toFixed(1))
        : null;

    const maxVal = validVals.length > 0 ? Math.max(...validVals) : 0;
    const minVal = validVals.length > 0 ? Math.min(...validVals) : 0;
    const avgVal =
      validVals.length > 0
        ? isPerShare
          ? Math.round(validVals.reduce((a, b) => a + b, 0) / validVals.length)
          : Math.round((validVals.reduce((a, b) => a + b, 0) / validVals.length) * 10) / 10
        : 0;

    return {
      points,
      latest,
      yoyPrev,
      yoyPct,
      maxVal,
      minVal,
      avgVal,
      isPerShare,
      unitText: isPerShare ? "VNĐ" : "tỷ",
    };
  }, [selectedRowChart, statementData, periodMode, periodLimit, startIndex, endIndex]);

  const isQuarter = periodMode === "quarter";
  const latestBalance = balancePoints[balancePoints.length - 1];
  const latestBank = bankPoints[bankPoints.length - 1];
  const latestKqkd = kqkdPoints[kqkdPoints.length - 1];

  return (
    <div className="space-y-3 w-full animate-in fade-in duration-200">
      {/* ── THANH CÔNG CỤ ĐỒNG BỘ & BỘ CHỌN SỐ KỲ ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-border/70 bg-card/95 p-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
              {activeTab === "cdkt" ? (
                <Wallet className="size-4" />
              ) : activeTab === "kqkd" ? (
                <TrendingUp className="size-4" />
              ) : (
                <Activity className="size-4" />
              )}
            </span>
            <div>
              <div className="flex items-center gap-1.5 font-bold text-xs text-foreground">
                <span>{selectedRowChart ? "Chỉ tiêu đang chọn" : "Biểu đồ đồng bộ BCTC"}</span>
                <span className="rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.2 text-[10px] font-extrabold text-sky-400">
                  {selectedRowChart
                    ? "Chi tiết"
                    : activeTab === "cdkt"
                      ? sector === "bank"
                        ? "CĐKT Ngân hàng"
                        : "Cân Đối Kế Toán"
                      : activeTab === "kqkd"
                        ? sector === "bank"
                          ? "KQKD Ngân hàng"
                          : "Kết Quả KD"
                        : "Lưu Chuyển Tiền"}
                </span>
              </div>
              <p className="text-[10.5px] text-muted-foreground truncate max-w-[230px]">
                {selectedRowChart
                  ? selectedRowChart.title
                  : `Chuỗi ${periodMode === "quarter" ? "Quý" : "Năm"} chuẩn hóa · Dữ Liệu Đầu Tư`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseSidePanel}
            className="sm:hidden flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            title="Đóng bảng biểu đồ"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {/* Bộ chọn số kỳ hiển thị */}
        <div className="flex items-center justify-between sm:justify-end gap-1 pt-1 sm:pt-0 border-t sm:border-t-0 border-border/50">
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-muted-foreground mr-0.5 hidden md:inline">Xem:</span>
            {[
              { label: "8 kỳ", value: 8 },
              { label: "12 kỳ", value: 12 },
              { label: "16 kỳ", value: 16 },
              { label: "Tất cả", value: "all" as const },
              { label: "Theo bảng", value: "sync" as const },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setPeriodLimit(opt.value)}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer",
                  periodLimit === opt.value
                    ? "bg-primary text-primary-foreground shadow-2xs font-bold"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
                title={
                  opt.value === "sync"
                    ? "Đồng bộ chính xác số cột với bảng BCTC bên trái"
                    : `Hiển thị ${opt.label} để nhìn tổng quan chu kỳ`
                }
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCloseSidePanel}
            className="hidden sm:flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer ml-1"
            title="Đóng bảng biểu đồ"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* ── TRƯỜNG HỢP 1: CHỌN RIÊNG 1 DÒNG CHỈ TIÊU TRONG BẢNG BCTC ── */}
      {selectedRowChart && selectedRowData ? (
        <div className="rounded-2xl border border-primary/40 bg-card/95 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
            <div className="min-w-0 pr-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                Chi tiết chỉ tiêu đã chọn
              </span>
              <h4 className="text-sm font-black text-foreground truncate" title={selectedRowChart.title}>
                {selectedRowChart.title}
              </h4>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <ChartDownloadButton
                targetRef={selectedRowChartRef}
                title={`${ticker} · ${selectedRowChart.title}`}
                subtitle={`${periodMode === "quarter" ? "Dữ liệu theo Quý" : "Dữ liệu theo Năm"} (${selectedRowData.isPerShare ? "VNĐ/cp" : "tỷ đồng"})`}
                fileName={`${ticker}-${selectedRowChart.title}`}
              />
              <button
                type="button"
                onClick={() => onExpandModal(selectedRowChart)}
                className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground bg-muted/60 hover:bg-muted px-2 py-1 rounded-md border border-border/50 cursor-pointer"
                title="Phóng lớn biểu đồ toàn màn hình"
              >
                <Maximize2 className="size-3 text-sky-400" />
                <span className="hidden sm:inline">Phóng to</span>
              </button>
              <button
                type="button"
                onClick={onClearSelectedRow}
                className="flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1 rounded-md border border-rose-500/30 cursor-pointer"
                title="Quay lại biểu đồ tổng quan theo tab"
              >
                <RotateCcw className="size-3" />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>

          {/* Thống kê nhanh */}
          <div className="grid grid-cols-3 gap-2 py-1 text-center bg-muted/30 rounded-xl p-2 border border-border/50">
            <div>
              <span className="text-[10px] text-muted-foreground block">
                Gần nhất {selectedRowData.yoyPct != null ? `(${selectedRowData.yoyPct > 0 ? "+" : ""}${selectedRowData.yoyPct}% YoY)` : ""}
              </span>
              <span className="font-mono text-xs font-bold text-foreground">
                {selectedRowData.latest?.val != null
                  ? `${fmtMetricVal(selectedRowData.latest.val, selectedRowData.isPerShare)} ${selectedRowData.unitText}`
                  : "—"}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">Cao nhất</span>
              <span className="font-mono text-xs font-bold text-emerald-400">
                {fmtMetricVal(selectedRowData.maxVal, selectedRowData.isPerShare)} {selectedRowData.unitText}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">Trung bình</span>
              <span className="font-mono text-xs font-bold text-sky-400">
                {fmtMetricVal(selectedRowData.avgVal, selectedRowData.isPerShare)} {selectedRowData.unitText}
              </span>
            </div>
          </div>

          <div ref={selectedRowChartRef} className="relative h-[230px] w-full pt-2">
            <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
            <ResponsiveContainer width="100%" height={230} minWidth={100} minHeight={230}>
              <ComposedChart data={selectedRowData.points} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="selectedRowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: "#888" }} />
                <YAxis
                  tick={{ fontSize: 9.5, fill: "#888" }}
                  tickFormatter={(v) =>
                    selectedRowData.isPerShare
                      ? Math.round(v).toLocaleString("vi-VN")
                      : Math.abs(v) < 10
                      ? Number(v).toFixed(1)
                      : `${Math.round(v)}`
                  }
                />
                <Tooltip
                  content={<CustomChartTooltip valueUnit={selectedRowData.unitText} />}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="val"
                  name={selectedRowChart.title}
                  stroke="#38bdf8"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill="url(#selectedRowGrad)"
                />
                <Bar
                  dataKey="val"
                  name={selectedRowChart.title}
                  tooltipType="none"
                  fill="#0284c7"
                  opacity={0.4}
                  radius={[2, 2, 0, 0]}
                  maxBarSize={20}
                />
                <ReferenceLine y={0} stroke="#64748b" strokeDasharray="2 2" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      {/* ── TRƯỜNG HỢP 2: SUB-TAB CÂN ĐỐI KẾ TOÁN ── */}
      {activeTab === "cdkt" && !selectedRowChart && (
        sector === "bank" && bankPoints.length > 0 ? (
          <div className="space-y-3.5">
            {/* Cơ cấu Tài sản Ngân hàng */}
            <div className="rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-foreground">Cơ Cấu Tài Sản Ngân Hàng (Tỷ đ)</h4>
                  <p className="text-[10.5px] text-muted-foreground">
                    Tổng TS gần nhất:{" "}
                    <strong className="font-mono text-foreground">
                      {latestBank ? fmtMetricVal(latestBank.tongTS) : "—"} tỷ
                    </strong>
                  </p>
                </div>
                <ChartDownloadButton
                  targetRef={bankAssetChartRef}
                  title={`${ticker} · Cơ Cấu Tài Sản Ngân Hàng`}
                  subtitle={`${periodMode === "quarter" ? "Dữ liệu theo Quý" : "Dữ liệu theo Năm"} (tỷ đồng)`}
                  fileName={`${ticker}-co-cau-tai-san-ngan-hang`}
                />
              </div>
              <div ref={bankAssetChartRef} className="relative h-[215px] w-full">
                <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
                <ResponsiveContainer width="100%" height={215}>
                  <BarChart data={bankPoints} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.22} />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: "#888" }} />
                    <YAxis
                      tick={{ fontSize: 9.5, fill: "#888" }}
                      tickFormatter={fmtCompactYAxis}
                    />
                    <Tooltip content={<CustomChartTooltip />} isAnimationActive={false} />
                    <Legend wrapperStyle={{ fontSize: "10px" }} />
                    <Bar dataKey="choVay" stackId="a" name="Cho vay KH" fill="#10b981" />
                    <Bar dataKey="ckDauTu" stackId="a" name="CK Đầu tư" fill="#38bdf8" />
                    <Bar dataKey="tienGuiTctd" stackId="a" name="NHNN & TCTD" fill="#f59e0b" />
                    <Bar dataKey="tsKhac" stackId="a" name="TS khác" fill="#64748b" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Cơ cấu Nguồn vốn Ngân hàng */}
            <div className="rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-foreground">Cơ Cấu Nguồn Vốn Ngân Hàng (Tỷ đ)</h4>
                  <p className="text-[10.5px] text-muted-foreground">
                    Tiền gửi KH:{" "}
                    <strong className="font-mono text-sky-400">
                      {latestBank ? fmtMetricVal(latestBank.tienGuiKH) : "—"} tỷ
                    </strong>{" "}
                    · VCSH:{" "}
                    <strong className="font-mono text-emerald-400">
                      {latestBank ? fmtMetricVal(latestBank.vcsh) : "—"} tỷ
                    </strong>
                  </p>
                </div>
                <ChartDownloadButton
                  targetRef={bankCapitalChartRef}
                  title={`${ticker} · Cơ Cấu Nguồn Vốn Ngân Hàng`}
                  subtitle={`${periodMode === "quarter" ? "Dữ liệu theo Quý" : "Dữ liệu theo Năm"} (tỷ đồng)`}
                  fileName={`${ticker}-co-cau-nguon-von-ngan-hang`}
                />
              </div>
              <div ref={bankCapitalChartRef} className="relative h-[215px] w-full">
                <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
                <ResponsiveContainer width="100%" height={215}>
                  <BarChart data={bankPoints} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.22} />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 9.5, fill: "#888" }} />
                    <YAxis
                      tick={{ fontSize: 9.5, fill: "#888" }}
                      tickFormatter={fmtCompactYAxis}
                    />
                    <Tooltip content={<CustomChartTooltip />} isAnimationActive={false} />
                    <Legend wrapperStyle={{ fontSize: "10px" }} />
                    <Bar dataKey="tienGuiKH" stackId="b" name="Tiền gửi KH" fill="#38bdf8" />
                    <Bar dataKey="gtcgVay" stackId="b" name="Vay TCTD & GTCG" fill="#f59e0b" />
                    <Bar dataKey="vcsh" stackId="b" name="Vốn CSH" fill="#10b981" />
                    <Bar dataKey="nvKhac" stackId="b" name="NV khác" fill="#64748b" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <DetailedAssetChartCard
              balancePoints={balancePoints}
              isQuarter={isQuarter}
              latestPoint={latestBalance}
              cardHeight={215}
            />
            <DetailedCapitalChartCard
              balancePoints={balancePoints}
              isQuarter={isQuarter}
              latestPoint={latestBalance}
              cardHeight={215}
            />
          </div>
        )
      )}

      {/* ── TRƯỜNG HỢP 3: SUB-TAB KẾT QUẢ KINH DOANH ── */}
      {activeTab === "kqkd" && !selectedRowChart && (
        <div className="space-y-3.5">
          <RevenueChartCard
            data={kqkdPoints}
            isQuarter={isQuarter}
            latest={latestKqkd}
            cardHeight={215}
            title={
              sector === "bank"
                ? "Tổng Thu Nhập Hoạt Động (Tỷ Đồng)"
                : sector === "securities"
                ? "Doanh Thu Hoạt Động (Tỷ Đồng)"
                : sector === "insurance"
                ? "Doanh Thu Thuần Bảo Hiểm (Tỷ Đồng)"
                : "Doanh Thu Thuần (Tỷ Đồng)"
            }
          />
          <ProfitChartCard
            data={kqkdPoints}
            isQuarter={isQuarter}
            latest={latestKqkd}
            cardHeight={215}
          />
        </div>
      )}

      {/* ── TRƯỜNG HỢP 4: SUB-TAB LƯU CHUYỂN TIỀN TỆ ── */}
      {activeTab === "lctt" && !selectedRowChart && (
        <div className="space-y-3.5">
          <DetailedCashFlowChartCard
            balancePoints={balancePoints}
            isQuarter={isQuarter}
            latestPoint={latestBalance}
            cardHeight={240}
          />
        </div>
      )}
    </div>
  );
}
