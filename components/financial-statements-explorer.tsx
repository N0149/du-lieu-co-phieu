"use client";

import { useState, useMemo, useEffect, useRef, Fragment } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import {
  FileSpreadsheet,
  Download,
  Activity,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Table as TableIcon,
  X,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Search,
  AlertCircle,
  RotateCcw,
  Percent,
} from "lucide-react";
import { useAuth } from "@/lib/use-auth";
import { AuthModal } from "@/components/auth/AuthModal";
import { removeVietnameseAccents } from "@/lib/stock-utils";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from "recharts";
import { cn } from "@/lib/utils";
import { ChartWatermark } from "@/components/ChartWatermark";
import type { StockFinancialYear } from "@/lib/longlivestock";
import type { RawFinancialStatementData } from "@/lib/financial-statements-db";
import { WiDataFinancialRatiosDashboard } from "@/components/stock/WiDataFinancialRatiosDashboard";
import type { BctcReportData, BctcNoteItem } from "@/lib/bctc-service";
import { findMatchingNote, getNoteShortBadge } from "@/lib/bctc-note-matcher";
import { FinancialNoteModal } from "@/components/stock/financial-note-modal";
import { FinancialStatementsSideCharts } from "@/components/stock/FinancialStatementsSideCharts";
import { AuthGate } from "@/components/auth/AuthGate";
import { sortKqkdRows, sortCdktRows } from "@/lib/financial-statement-order";

export type FinancialTab = "cdkt" | "kqkd" | "lctt" | "ratios";
export type FinancialUnit = "bil" | "mil" | "thou" | "one";

interface FinancialStatementsExplorerProps {
  ticker: string;
  financials?: StockFinancialYear[];
  initialData?: RawFinancialStatementData | null;
  initialAnnualData?: RawFinancialStatementData | null;
  detailedSnapshot?: any;
  bctcDataHopNhat?: BctcReportData | null;
  bctcDataCongTyMe?: BctcReportData | null;
  onSelectTab?: (tab: any) => void;
  requestedView?: {
    subtab: "kqkd" | "cdkt";
    period: "quarter" | "annual";
    seq: number;
  } | null;
  isLoggedIn?: boolean;
  isVip?: boolean;
}


/**
 * Nhận diện doanh nghiệp chỉ công bố BCTC theo năm (hoặc số liệu quý đã ngừng/lạc hậu từ nhiều năm trước).
 * Ví dụ điển hình: NAS (quý dừng ở 2017, năm có đến 2025), VES, GVT, HLB...
 * Giúp tự động mở BCTC và Biểu đồ theo Năm mà không cần người dùng chọn thủ công.
 */
export function isAnnualFinancialCompany(
  quarterData?: { fiscalDates?: string[] } | null,
  annualData?: { fiscalDates?: string[] } | null
): boolean {
  const qDates = quarterData?.fiscalDates || [];
  const aDates = annualData?.fiscalDates || [];
  const qLen = qDates.length;
  const aLen = aDates.length;

  if (aLen === 0) return false;
  if (qLen === 0) return true;

  const latestQ = qDates[qLen - 1];
  const latestA = aDates[aLen - 1];
  const qYear = parseInt(latestQ.slice(0, 4), 10);
  const aYear = parseInt(latestA.slice(0, 4), 10);

  // Năm của báo cáo năm mới hơn năm của báo cáo quý (ví dụ NAS: quý dừng ở 2017, năm có đến 2025)
  if (aYear > qYear) return true;
  // Dữ liệu quý quá ít (<= 4 kỳ) trong khi năm có nhiều kỳ (>= 4 kỳ) và năm báo cáo năm >= năm quý
  if (qLen <= 4 && aLen >= 4 && aYear >= qYear) return true;

  return false;
}

function formatPeriodLabel(isoDate: string, mode: "quarter" | "annual"): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length < 2) return isoDate;
  const year = parts[0];
  const month = parseInt(parts[1], 10);

  if (mode === "annual") {
    return `${year}`;
  }

  let q = "Q1";
  if (month >= 1 && month <= 3) q = "Q1";
  else if (month >= 4 && month <= 6) q = "Q2";
  else if (month >= 7 && month <= 9) q = "Q3";
  else q = "Q4";

  return `${q} ${year}`;
}

function fmtValue(val: number | null | undefined, unitDivider = 1_000_000_000): string {
  if (val == null || isNaN(Number(val))) return "—";
  const num = Number(val) / unitDivider;
  if (num === 0) return "0";
  const abs = Math.abs(num);
  const maxDec = unitDivider >= 1_000_000_000 ? 1 : 0;
  const hasDec = maxDec > 0 && Math.round(abs * 10) % 10 !== 0;
  return num.toLocaleString("vi-VN", {
    minimumFractionDigits: hasDec ? 1 : 0,
    maximumFractionDigits: maxDec,
  });
}

function isPerShareLineItem(name: string): boolean {
  const lower = (name || "").toLowerCase();
  return (
    lower.includes("lãi cơ bản trên cổ phiếu") ||
    lower.includes("lãi suy giảm trên cổ phiếu")
  );
}

function calcGrowth(curr: number | null | undefined, prev: number | null | undefined): number | null {
  if (curr == null || prev == null || prev === 0) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function formatGrowthDisplay(
  curr: number | null | undefined,
  prev: number | null | undefined
): { text: string; tone: "pos" | "neg" | "neutral" } | null {
  if (curr == null || prev == null || prev === 0) return null;
  if (prev < 0 && curr > 0) return { text: "Lỗ → Lãi", tone: "pos" };
  if (prev > 0 && curr < 0) return { text: "Lãi → Lỗ", tone: "neg" };
  const pct = ((curr - prev) / Math.abs(prev)) * 100;
  if (!Number.isFinite(pct)) return null;
  if (pct >= 1000) return { text: ">+999%", tone: "pos" };
  if (pct <= -1000) return { text: "<-999%", tone: "neg" };
  return {
    text: `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`,
    tone: pct > 0 ? "pos" : pct < 0 ? "neg" : "neutral",
  };
}

// Font hệ thống chuẩn Ruatichsan / iOS / MacOS / Bloomberg
const RUATICHSAN_FONT_STYLE = {
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  fontVariantNumeric: "tabular-nums" as const,
};

export interface StatementTreeNode {
  idx: number;
  row: any[];
  name: string;
  displayName: string;
  level: number;
  parentId: number | null;
  hasChildren: boolean;
}

const CDKT_L0 = new Set([
  "TÀI SẢN NGẮN HẠN",
  "TÀI SẢN DÀI HẠN",
  "TỔNG CỘNG TÀI SẢN",
  "TỔNG TÀI SẢN",
  "NỢ PHẢI TRẢ",
  "TỔNG NỢ PHẢI TRẢ",
  "VỐN CHỦ SỞ HỮU",
  "TỔNG CỘNG NGUỒN VỐN",
  "TỔNG NGUỒN VỐN",
  "TỔNG CỘNG NGUỒN VỐN (TRƯỚC 2015)",
  "A. TÀI SẢN CỦA CÔNG TY CHỨNG KHOÁN (CTCK) VÀ TÀI SẢN QUẢN LÝ THEO CAM KẾT",
  "B. TÀI SẢN VÀ CÁC KHOẢN PHẢI TRẢ VỀ TÀI SẢN QUẢN LÝ CAM KẾT VỚI KHÁCH HÀNG",
  "CÁC CHỈ TIÊU NGOÀI BÁO CÁO TÌNH HÌNH TÀI CHÍNH",
]);

const CDKT_L1 = new Set([
  "TIỀN VÀ TƯƠNG ĐƯƠNG TIỀN",
  "TIỀN VÀ CÁC KHOẢN TƯƠNG ĐƯƠNG TIỀN",
  "ĐẦU TƯ NGẮN HẠN",
  "ĐẦU TƯ TÀI CHÍNH NGẮN HẠN",
  "CÁC KHOẢN ĐẦU TƯ TÀI CHÍNH NGẮN HẠN",
  "CÁC KHOẢN PHẢI THU",
  "CÁC KHOẢN PHẢI THU NGẮN HẠN",
  "HÀNG TỒN KHO, RÒNG",
  "HÀNG TỒN KHO",
  "TÀI SẢN LƯU ĐỘNG KHÁC",
  "TÀI SẢN NGẮN HẠN KHÁC",
  "PHẢI THU DÀI HẠN",
  "CÁC KHOẢN PHẢI THU DÀI HẠN",
  "TÀI SẢN CỐ ĐỊNH",
  "GIÁ TRỊ RÒNG TÀI SẢN ĐẦU TƯ",
  "BẤT ĐỘNG SẢN ĐẦU TƯ",
  "TÀI SẢN DỞ DANG DÀI HẠN",
  "ĐẦU TƯ DÀI HẠN",
  "ĐẦU TƯ TÀI CHÍNH DÀI HẠN",
  "GÓP VỐN, ĐẦU TƯ DÀI HẠN",
  "TÀI SẢN DÀI HẠN KHÁC",
  "NỢ NGẮN HẠN",
  "NỢ DÀI HẠN",
  "VỐN VÀ CÁC QUỸ",
  "VỐN NGÂN SÁCH NHÀ NƯỚC VÀ QUỸ KHÁC",
  "LỢI ÍCH CỦA CỔ ĐÔNG THIỂU SỐ",
  "LỢI ÍCH CỔ ĐÔNG KHÔNG KIỂM SOÁT",
  // Chuẩn BCTC Ngân hàng (TT49)
  "TIỀN MẶT, VÀNG BẠC, ĐÁ QUÝ",
  "TIỀN GỬI TẠI NGÂN HÀNG NHÀ NƯỚC",
  "TIỀN GỬI TẠI NHNN",
  "TIỀN, VÀNG GỬI TẠI CÁC TCTD KHÁC VÀ CHO VAY CÁC TCTD KHÁC",
  "CHỨNG KHOÁN KINH DOANH",
  "CHO VAY KHÁCH HÀNG",
  "CHỨNG KHOÁN ĐẦU TƯ",
  "CÁC KHOẢN NỢ CHÍNH PHỦ VÀ NHNN",
  "TIỀN GỬI VÀ VAY CÁC TCTD KHÁC",
  "TIỀN GỬI CỦA KHÁCH HÀNG",
  "PHÁT HÀNH GIẤY TỜ CÓ GIÁ",
  "CÁC KHOẢN NỢ KHÁC",
]);

function buildStatementTree(rows: any[][], tab: FinancialTab): StatementTreeNode[] {
  if (!rows || rows.length === 0) return [];

  if (tab === "cdkt") {
    const hasInventoryNet = rows.some((r) => String(r[0] || "").includes("Hàng tồn kho, ròng"));

    let curL0: number | null = null;
    let curL1: number | null = null;
    let curL2: number | null = null;

    const items: StatementTreeNode[] = rows.map((r, idx) => {
      const rawName = String(r[0] || "");
      const isUnderscored = rawName.startsWith("_");
      const cleanName = rawName.replace(/^_+/, "").trim();
      const upperName = cleanName.toUpperCase();

      let level = 2;
      let parentId: number | null = null;

      // Level 0
      if (!isUnderscored && (CDKT_L0.has(upperName) || (upperName === cleanName && cleanName.length > 5 && !cleanName.includes("TSCĐ")))) {
        level = 0;
        curL0 = idx;
        curL1 = null;
        curL2 = null;
        parentId = null;
      }
      // Level 1
      else if (!isUnderscored && CDKT_L1.has(upperName)) {
        if (hasInventoryNet && upperName === "HÀNG TỒN KHO") {
          level = 2;
          parentId = curL1 != null ? curL1 : curL0;
        } else {
          level = 1;
          curL1 = idx;
          curL2 = null;
          parentId = curL0;
        }
      }
      // Level 3 (Nguyên giá / Khấu hao / Hao mòn của TSCĐ)
      else if (curL2 != null && (cleanName.startsWith("Nguyên giá") || cleanName.startsWith("Khấu hao") || cleanName.startsWith("Hao mòn"))) {
        level = 3;
        parentId = curL2;
      }
      // Level 2 có con (TSCĐ hữu hình, vô hình, thuê TC, BĐS đầu tư)
      else if (cleanName.includes("TSCĐ") || cleanName.includes("tài sản cố định") || cleanName.includes("tài sản đầu tư")) {
        level = 2;
        curL2 = idx;
        parentId = curL1 != null ? curL1 : curL0;
      }
      // Level 2 thông thường
      else {
        level = 2;
        curL2 = null;
        parentId = curL1 != null ? curL1 : curL0;
      }

      return {
        idx,
        row: r,
        name: rawName,
        displayName: cleanName,
        level,
        parentId,
        hasChildren: false,
      };
    });

    for (const item of items) {
      if (item.parentId != null && items[item.parentId]) {
        items[item.parentId].hasChildren = true;
      }
    }

    return items;
  }

  if (tab === "kqkd") {
    const PARENT_MAP: Record<string, string[]> = {
      "các khoản giảm trừ doanh thu": [
        "doanh thu bán hàng và cung cấp dịch vụ",
        "tổng doanh thu hoạt động kinh doanh",
      ],
      "chi phí lãi vay": ["chi phí tài chính"],
      "trong đó: chi phí lãi vay": ["chi phí tài chính"],
      "thuế thu nhập doanh nghiệp - hiện thời": [
        "chi phí thuế thu nhập doanh nghiệp",
        "chi phí thuế tndn",
      ],
      "chi phí thuế tndn hiện hành": [
        "chi phí thuế thu nhập doanh nghiệp",
        "chi phí thuế tndn",
      ],
      "thuế thu nhập doanh nghiệp - hoãn lại": [
        "chi phí thuế thu nhập doanh nghiệp",
        "chi phí thuế tndn",
      ],
      "chi phí thuế tndn hoãn lại": [
        "chi phí thuế thu nhập doanh nghiệp",
        "chi phí thuế tndn",
      ],
      "lợi ích của cổ đông thiểu số": [
        "lợi nhuận sau thuế thu nhập doanh nghiệp",
        "lãi/(lỗ) thuần sau thuế",
      ],
      "lợi ích của cổ đông không kiểm soát": [
        "lợi nhuận sau thuế thu nhập doanh nghiệp",
        "lãi/(lỗ) thuần sau thuế",
      ],
      "lợi nhuận của cổ đông của công ty mẹ": [
        "lợi nhuận sau thuế thu nhập doanh nghiệp",
        "lãi/(lỗ) thuần sau thuế",
      ],
      "lợi nhuận sau thuế của cổ đông công ty mẹ": [
        "lợi nhuận sau thuế thu nhập doanh nghiệp",
        "lãi/(lỗ) thuần sau thuế",
      ],
      "lợi nhuận sau thuế của công ty mẹ": [
        "lợi nhuận sau thuế thu nhập doanh nghiệp",
        "lãi/(lỗ) thuần sau thuế",
      ],
    };

    const nameToIdx = new Map<string, number>();
    rows.forEach((r, idx) => {
      nameToIdx.set(String(r[0] || "").replace(/^_+/, "").trim().toLowerCase(), idx);
    });

    const items: StatementTreeNode[] = rows.map((r, idx) => {
      const cleanName = String(r[0] || "").replace(/^_+/, "").trim();
      const parentCandidates = PARENT_MAP[cleanName.toLowerCase()];
      let parentId: number | null = null;
      if (parentCandidates) {
        for (const pName of parentCandidates) {
          const foundIdx = nameToIdx.get(pName);
          if (foundIdx != null && foundIdx !== idx) {
            parentId = foundIdx;
            break;
          }
        }
      }
      const level = parentId != null ? 1 : 0;
      return {
        idx,
        row: r,
        name: String(r[0] || ""),
        displayName: cleanName,
        level,
        parentId,
        hasChildren: false,
      };
    });

    items.forEach((item) => {
      if (item.parentId != null && items[item.parentId]) {
        items[item.parentId].hasChildren = true;
      }
    });

    return items;
  }

  if (tab === "lctt") {
    return buildLcttTree(rows);
  }

  return rows.map((r, idx) => ({
    idx,
    row: r,
    name: String(r[0] || ""),
    displayName: String(r[0] || "").replace(/^_+/, "").trim(),
    level: 0,
    parentId: null,
    hasChildren: false,
  }));
}

function getLcttPriority(name: string, group: "adj" | "vld" | "dt" | "tc"): number {
  const s = name.toLowerCase();
  if (group === "adj") {
    if (s.includes("khấu hao")) return 1;
    if (s.includes("dự phòng")) return 2;
    if (s.includes("chênh lệch tỷ giá") || s.includes("tỷ giá hối đoái")) return 3;
    if (s.includes("thanh lý tài sản") || s.includes("thanh lý tscđ")) return 4;
    if (s.includes("hoạt động đầu tư")) return 5;
    if (s.includes("chi phí lãi vay") || s.includes("lãi vay")) return 6;
    if (s.includes("thu lãi") || s.includes("cổ tức")) return 7;
    if (s.includes("phân bổ") || s.includes("lợi thế thương mại")) return 8;
    if (s.includes("công ty liên kết")) return 9;
    if (s.includes("xóa sổ")) return 10;
    if (s.includes("lãi tiền gửi") || s.includes("thu nhập lãi")) return 11;
    if (s.includes("điều chỉnh khác")) return 12;
    return 99;
  }
  if (group === "vld") {
    if (s.includes("phải thu")) return 1;
    if (s.includes("hàng tồn kho")) return 2;
    if (s.includes("phải trả")) return 3;
    if (s.includes("chi phí trả trước")) return 4;
    if (s.includes("chứng khoán kinh doanh")) return 5;
    if (s.includes("lãi vay đã trả")) return 6;
    if (s.includes("thuế thu nhập") || s.includes("thuế tndn")) return 7;
    if (s.includes("thu khác")) return 8;
    if (s.includes("chi khác")) return 9;
    return 99;
  }
  if (group === "dt") {
    if (s.includes("mua sắm") || s.includes("xây dựng")) return 1;
    if (s.includes("thanh lý") || s.includes("nhượng bán")) return 2;
    if (s.includes("cho vay") || s.includes("mua các công cụ nợ")) return 3;
    if (s.includes("thu hồi cho vay") || s.includes("bán lại các công cụ nợ")) return 4;
    if (s.includes("đầu tư góp vốn") || s.includes("chi đầu tư")) return 5;
    if (s.includes("thu hồi đầu tư") || s.includes("thu từ đầu tư")) return 6;
    if (s.includes("thu lãi") || s.includes("cổ tức")) return 7;
    return 99;
  }
  if (group === "tc") {
    if (s.includes("phát hành") || s.includes("tăng vốn")) return 1;
    if (s.includes("trả lại vốn") || s.includes("trả vốn") || s.includes("mua lại")) return 2;
    if (s.includes("đi vay") || s.includes("thu được các khoản")) return 3;
    if (s.includes("trả nợ gốc vay")) return 4;
    if (s.includes("thuê tài chính")) return 5;
    if (s.includes("cổ tức")) return 6;
    if (s.includes("tiền lãi đã nhận")) return 7;
    return 99;
  }
  return 99;
}

function buildLcttTree(rows: any[][]): StatementTreeNode[] {
  if (!rows || rows.length === 0) return [];

  const usedIndices = new Set<number>();

  const findRows = (pred: (name: string) => boolean): { origIdx: number; row: any[] }[] => {
    const res: { origIdx: number; row: any[] }[] = [];
    rows.forEach((r, idx) => {
      if (usedIndices.has(idx)) return;
      const name = String(r[0] || "").replace(/^_+/, "").trim();
      if (pred(name)) {
        res.push({ origIdx: idx, row: r });
        usedIndices.add(idx);
      }
    });
    return res;
  };

  const findOne = (pred: (name: string) => boolean): { origIdx: number; row: any[] } | null => {
    for (let idx = 0; idx < rows.length; idx++) {
      if (usedIndices.has(idx)) continue;
      const r = rows[idx];
      const name = String(r[0] || "").replace(/^_+/, "").trim();
      if (pred(name)) {
        usedIndices.add(idx);
        return { origIdx: idx, row: r };
      }
    }
    return null;
  };

  // 1. Lợi nhuận trước thuế (Mục 1)
  const lntt = findOne((n) => {
    const s = n.toLowerCase();
    return s.includes("lợi nhuận trước thuế") || s.includes("lợi nhuận/(lỗ) trước thuế");
  });

  // 4. Dòng tổng kết Lưu chuyển tiền thuần từ HĐKD
  const kdTotal = findOne((n) => {
    const s = n.toLowerCase();
    return (
      s.includes("lưu chuyển tiền thuần từ hoạt động kinh doanh") ||
      s.includes("lưu chuyển tiền tệ ròng từ các hoạt động sản xuất kinh doanh") ||
      s.includes("lưu chuyển tiền thuần từ các hoạt động sản xuất kinh doanh")
    );
  });

  // 5. Dòng tổng kết Lưu chuyển tiền thuần từ HĐ Đầu tư
  const dtTotal = findOne((n) => {
    const s = n.toLowerCase();
    return s.includes("lưu chuyển tiền thuần từ hoạt động đầu tư");
  });

  // 6. Dòng tổng kết Lưu chuyển tiền thuần từ HĐ Tài chính
  const tcTotal = findOne((n) => {
    const s = n.toLowerCase();
    return s.includes("lưu chuyển tiền thuần từ hoạt động tài chính");
  });

  // 7. Các chỉ tiêu cuối kỳ
  const netInPeriod = findOne((n) => n.toLowerCase().includes("lưu chuyển tiền thuần trong kỳ"));
  const cashStart = findOne((n) => n.toLowerCase().includes("đầu kỳ") && !n.toLowerCase().includes("điều chỉnh lại"));
  const fxEffect = findOne((n) => n.toLowerCase().includes("thay đổi tỷ giá") || n.toLowerCase().includes("quy đổi ngoại tệ"));
  const cashEnd = findOne((n) => n.toLowerCase().includes("cuối kỳ") && !n.toLowerCase().includes("điều chỉnh lại"));

  // 2. Các khoản điều chỉnh
  const adjKeywords = [
    "khấu hao", "dự phòng", "chênh lệch tỷ giá", "thanh lý tài sản cố định",
    "thanh lý tscđ", "hoạt động đầu tư", "chi phí lãi vay", "thu lãi và cổ tức",
    "phân bổ lợi thế thương mại", "điều chỉnh khác", "công ty liên kết",
    "xóa sổ tài sản cố định", "lãi tiền gửi", "thu nhập lãi", "chi trực tiếp từ lợi nhuận"
  ];
  const adjRows = findRows((n) => {
    const s = n.toLowerCase();
    return adjKeywords.some((kw) => s.includes(kw)) && !s.includes("vốn lưu động");
  }).sort((a, b) => {
    return (
      getLcttPriority(String(a.row[0] || ""), "adj") -
      getLcttPriority(String(b.row[0] || ""), "adj")
    );
  });

  // 3. Lợi nhuận từ HĐKD trước thay đổi vốn lưu động & các khoản vốn lưu động
  const vldParent = findOne((n) => n.toLowerCase().includes("vốn lưu động"));
  const vldKeywords = [
    "phải thu", "hàng tồn kho", "phải trả", "chi phí trả trước", "chứng khoán kinh doanh",
    "lãi vay đã trả", "thuế thu nhập", "thu khác từ hoạt động kinh doanh",
    "chi khác cho hoạt động kinh doanh", "thu khác từ hđkd", "chi khác cho hđkd"
  ];
  const vldRows = findRows((n) => {
    const s = n.toLowerCase();
    return vldKeywords.some((kw) => s.includes(kw));
  }).sort((a, b) => {
    return (
      getLcttPriority(String(a.row[0] || ""), "vld") -
      getLcttPriority(String(b.row[0] || ""), "vld")
    );
  });

  // Chi tiết HĐ Đầu tư
  const dtKeywords = [
    "mua sắm", "xây dựng tscđ", "thanh lý, nhượng bán", "cho vay", "công cụ nợ",
    "góp vốn", "thu lãi cho vay, cổ tức"
  ];
  const dtRows = findRows((n) => {
    const s = n.toLowerCase();
    return dtKeywords.some((kw) => s.includes(kw));
  }).sort((a, b) => {
    return (
      getLcttPriority(String(a.row[0] || ""), "dt") -
      getLcttPriority(String(b.row[0] || ""), "dt")
    );
  });

  // Chi tiết HĐ Tài chính
  const tcKeywords = [
    "phát hành cổ phiếu", "tăng vốn cổ phần", "trả lại vốn góp", "trả vốn góp",
    "mua lại cổ phiếu", "đi vay", "trả nợ gốc", "cổ tức", "tiền lãi đã nhận"
  ];
  const tcRows = findRows((n) => {
    const s = n.toLowerCase();
    return tcKeywords.some((kw) => s.includes(kw));
  }).sort((a, b) => {
    return (
      getLcttPriority(String(a.row[0] || ""), "tc") -
      getLcttPriority(String(b.row[0] || ""), "tc")
    );
  });

  // Bất kỳ hàng nào còn sót lại
  const remainingRows: { origIdx: number; row: any[] }[] = [];
  rows.forEach((r, idx) => {
    if (!usedIndices.has(idx)) {
      remainingRows.push({ origIdx: idx, row: r });
    }
  });

  // Fallback an toàn: Nếu không nhận diện được bất kỳ cấu trúc LCTT cơ bản nào
  if (!lntt && !kdTotal && !dtTotal && !tcTotal && adjRows.length === 0 && vldRows.length === 0) {
    return rows.map((r, idx) => ({
      idx,
      row: r,
      name: String(r[0] || ""),
      displayName: String(r[0] || "").replace(/^_+/, "").trim(),
      level: 0,
      parentId: null,
      hasChildren: false,
    }));
  }

  // Tạo cây nodes chuẩn mực Mẫu B03-DN / FireAnt
  const items: StatementTreeNode[] = [];

  const addNode = (
    name: string,
    displayName: string,
    level: number,
    parentId: number | null,
    row: any[],
    hasChildren = false
  ): number => {
    const newIdx = items.length;
    items.push({
      idx: newIdx,
      row,
      name,
      displayName,
      level,
      parentId,
      hasChildren,
    });
    return newIdx;
  };

  // 1. Dòng Lợi nhuận trước thuế
  if (lntt) {
    addNode(
      String(lntt.row[0] || ""),
      "1. Lợi nhuận trước thuế",
      1,
      null,
      lntt.row,
      false
    );
  }

  // 2. Dòng Điều chỉnh cho các khoản (Tổng hợp)
  const numCols = rows[0]?.length ? rows[0].length - 3 : 0;
  const existingDieuChinh = findOne((n) => n.toLowerCase().includes("điều chỉnh cho các khoản"));
  let dieuChinhRowData = existingDieuChinh?.row;

  if (!dieuChinhRowData) {
    const synthAdjVals: (number | null)[] = new Array(numCols).fill(0);
    // Tính theo công thức chuẩn VAS: Điều chỉnh = Lợi nhuận trước VLĐ - Lợi nhuận trước thuế
    if (vldParent && lntt) {
      for (let c = 0; c < numCols; c++) {
        const vVld = vldParent.row[3 + c];
        const vLntt = lntt.row[3 + c];
        if (vVld != null && vLntt != null) {
          synthAdjVals[c] = Number(vVld) - Number(vLntt);
        }
      }
    } else {
      adjRows.forEach(({ row }) => {
        for (let c = 0; c < numCols; c++) {
          const v = row[3 + c];
          if (v != null && !isNaN(Number(v))) {
            synthAdjVals[c] = (synthAdjVals[c] || 0) + Number(v);
          }
        }
      });
    }

    dieuChinhRowData = [
      "2. Điều chỉnh cho các khoản",
      0,
      "virtual_dieu_chinh",
      ...synthAdjVals,
    ];
  }

  const dieuChinhParentIdx = addNode(
    "2. Điều chỉnh cho các khoản",
    "2. Điều chỉnh cho các khoản",
    1,
    null,
    dieuChinhRowData,
    adjRows.length > 0
  );

  adjRows.forEach(({ row }) => {
    const clean = String(row[0] || "").replace(/^_+/, "").trim();
    addNode(String(row[0] || ""), clean, 2, dieuChinhParentIdx, row, false);
  });

  // 3. Lợi nhuận từ HĐKD trước thay đổi vốn lưu động
  const vldRowData = vldParent?.row || [
    "3. Lợi nhuận từ HĐKD trước thay đổi vốn lưu động",
    0,
    "virtual_vld",
    ...new Array(numCols).fill(0),
  ];
  const vldParentIdx = addNode(
    String(vldRowData[0] || ""),
    "3. Lợi nhuận từ HĐKD trước thay đổi vốn lưu động",
    1,
    null,
    vldRowData,
    vldRows.length > 0
  );

  vldRows.forEach(({ row }) => {
    const clean = String(row[0] || "").replace(/^_+/, "").trim();
    addNode(String(row[0] || ""), clean, 2, vldParentIdx, row, false);
  });

  // 4. Lưu chuyển tiền thuần từ HĐKD
  if (kdTotal) {
    addNode(
      String(kdTotal.row[0] || ""),
      "Lưu chuyển tiền thuần từ hoạt động kinh doanh",
      0,
      null,
      kdTotal.row,
      false
    );
  }

  // 5. Lưu chuyển tiền thuần từ HĐ Đầu tư
  const dtRowData = dtTotal?.row || [
    "Lưu chuyển tiền thuần từ hoạt động đầu tư",
    0,
    "virtual_dt",
    ...new Array(numCols).fill(0),
  ];
  const dtParentIdx = addNode(
    String(dtRowData[0] || ""),
    "Lưu chuyển tiền thuần từ hoạt động đầu tư",
    0,
    null,
    dtRowData,
    dtRows.length > 0
  );

  dtRows.forEach(({ row }) => {
    const clean = String(row[0] || "").replace(/^_+/, "").trim();
    addNode(String(row[0] || ""), clean, 2, dtParentIdx, row, false);
  });

  // 6. Lưu chuyển tiền thuần từ HĐ Tài chính
  const tcRowData = tcTotal?.row || [
    "Lưu chuyển tiền thuần từ hoạt động tài chính",
    0,
    "virtual_tc",
    ...new Array(numCols).fill(0),
  ];
  const tcParentIdx = addNode(
    String(tcRowData[0] || ""),
    "Lưu chuyển tiền thuần từ hoạt động tài chính",
    0,
    null,
    tcRowData,
    tcRows.length > 0
  );

  tcRows.forEach(({ row }) => {
    const clean = String(row[0] || "").replace(/^_+/, "").trim();
    addNode(String(row[0] || ""), clean, 2, tcParentIdx, row, false);
  });

  // 7. Các chỉ tiêu cuối kỳ
  if (netInPeriod) {
    addNode(
      String(netInPeriod.row[0] || ""),
      "Lưu chuyển tiền thuần trong kỳ",
      0,
      null,
      netInPeriod.row,
      false
    );
  }
  if (cashStart) {
    addNode(
      String(cashStart.row[0] || ""),
      "Tiền và tương đương tiền đầu kỳ",
      1,
      null,
      cashStart.row,
      false
    );
  }
  if (fxEffect) {
    addNode(
      String(fxEffect.row[0] || ""),
      "Ảnh hưởng của thay đổi tỷ giá hối đoái quy đổi ngoại tệ",
      1,
      null,
      fxEffect.row,
      false
    );
  }
  if (cashEnd) {
    addNode(
      String(cashEnd.row[0] || ""),
      "Tiền và tương đương tiền cuối kỳ",
      0,
      null,
      cashEnd.row,
      false
    );
  }

  // 8. Bổ sung các hàng còn lại (nếu có để không bị sót bất kỳ dữ liệu nào)
  remainingRows.forEach(({ row }) => {
    const clean = String(row[0] || "").replace(/^_+/, "").trim();
    addNode(String(row[0] || ""), clean, 1, null, row, false);
  });

  return items;
}

// Biểu đồ xu hướng mini dạng cột (5-6 cột cyan) chuẩn FireAnt / Simplize
function MiniTrendSparkline({ values }: { values: (number | null)[] }) {
  const validNumbers = values.filter((v): v is number => v != null && !isNaN(v));
  if (!validNumbers.length || validNumbers.every((v) => v === 0)) {
    return <div className="w-[44px] h-[15px]" />;
  }

  const maxAbs = Math.max(...validNumbers.map((v) => Math.abs(v)), 1);

  return (
    <div className="inline-flex items-end justify-center gap-[2px] h-[15px] w-[44px] select-none">
      {values.map((v, i) => {
        if (v == null || isNaN(v) || v === 0) {
          return (
            <span
              key={i}
              className="w-[3px] h-[1.5px] rounded-xs bg-slate-700/60 shrink-0"
              title={v === 0 ? "0" : "—"}
            />
          );
        }

        const isNeg = v < 0;
        const ratio = Math.abs(v) / maxAbs;
        const heightPx = Math.max(3, Math.round(ratio * 15));

        return (
          <span
            key={i}
            style={{ height: `${heightPx}px` }}
            className={cn(
              "w-[3px] rounded-xs shrink-0 transition-all",
              isNeg ? "bg-rose-400" : "bg-teal-400"
            )}
            title={typeof v === "number" ? v.toLocaleString("vi-VN") : String(v)}
          />
        );
      })}
    </div>
  );
}

interface FinancialItemChartModalProps {
  ticker: string;
  title: string;
  allValues: (number | null)[];
  allFiscalDates: string[];
  initialUnit: FinancialUnit;
  periodMode: "quarter" | "annual";
  onClose: () => void;
}

// Cửa sổ phóng lớn biểu đồ chi tiết khi bấm vào biểu đồ mini
function FinancialItemChartModal({
  ticker,
  title,
  allValues,
  allFiscalDates,
  initialUnit,
  periodMode,
  onClose,
}: FinancialItemChartModalProps) {
  const [rangeCount, setRangeCount] = useState<number>(16);
  const [modalUnit, setModalUnit] = useState<FinancialUnit>(initialUnit);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = origOverflow;
    };
  }, [onClose]);

  const isPerShare = isPerShareLineItem(title);
  const modalUnitDivider = isPerShare
    ? 1
    : modalUnit === "bil"
      ? 1_000_000_000
      : modalUnit === "mil"
        ? 1_000_000
        : modalUnit === "thou"
          ? 1_000
          : 1;
  const modalUnitLabel = isPerShare
    ? "VNĐ/cp"
    : modalUnit === "bil"
      ? "Tỷ đồng"
      : modalUnit === "mil"
        ? "Triệu đồng"
        : modalUnit === "thou"
          ? "Nghìn đồng"
          : "Đồng";

  const totalAvailable = allFiscalDates.length;
  const count = rangeCount === 0 ? totalAvailable : Math.min(rangeCount, totalAvailable);
  const sliceStart = Math.max(0, totalAvailable - count);

  const slicedDates = useMemo(() => allFiscalDates.slice(sliceStart), [allFiscalDates, sliceStart]);
  const slicedValues = useMemo(() => allValues.slice(sliceStart), [allValues, sliceStart]);

  const chartData = useMemo(() => {
    return slicedDates.map((dateStr, idx) => {
      const globalIdx = sliceStart + idx;
      const rawVal = slicedValues[idx];
      const prevVal = globalIdx > 0 ? allValues[globalIdx - 1] : null;
      const yoyOffset = periodMode === "quarter" ? 4 : 1;
      const prevYoYVal = globalIdx >= yoyOffset ? allValues[globalIdx - yoyOffset] : null;

      const qoq = calcGrowth(rawVal, prevVal);
      const yoy = calcGrowth(rawVal, prevYoYVal);

      return {
        date: dateStr,
        period: formatPeriodLabel(dateStr, periodMode),
        rawVal,
        scaledVal: rawVal != null ? Number((rawVal / modalUnitDivider).toFixed(2)) : null,
        qoq,
        yoy,
      };
    });
  }, [slicedDates, slicedValues, sliceStart, allValues, periodMode, modalUnitDivider]);

  const stats = useMemo(() => {
    const validData = chartData.filter((d): d is typeof d & { rawVal: number } => d.rawVal != null && !isNaN(d.rawVal));
    if (!validData.length) return null;

    const latest = validData[validData.length - 1];
    let maxItem = validData[0];
    let minItem = validData[0];
    let sum = 0;

    for (const item of validData) {
      if (item.rawVal > maxItem.rawVal) maxItem = item;
      if (item.rawVal < minItem.rawVal) minItem = item;
      sum += item.rawVal;
    }

    const avgVal = sum / validData.length;

    return {
      latest,
      maxItem,
      minItem,
      avgVal,
    };
  }, [chartData]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="portal-modal-overlay fixed inset-0 z-[99999] flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm animate-in fade-in duration-150"
      style={{ zIndex: 999999 }}
      onClick={onClose}
    >
      <div
        className="portal-modal-content relative w-full max-w-4xl rounded-2xl border border-slate-700/80 bg-[#121722] p-4 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-150 flex flex-col gap-4 text-foreground max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{ ...RUATICHSAN_FONT_STYLE, zIndex: 1000000 }}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30 shrink-0">
              <BarChart3 className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-teal-500/20 px-2 py-0.5 text-xs font-bold text-teal-300 font-mono">
                  {ticker}
                </span>
                <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  {title}
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Xu hướng biến động qua {chartData.length} kỳ ({periodMode === "quarter" ? "Quý" : "Năm"}) · Rê chuột vào từng cột để xem chi tiết
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Bộ chọn đơn vị */}
            <div className="relative">
              <select
                value={modalUnit}
                onChange={(e) => setModalUnit(e.target.value as FinancialUnit)}
                className="h-7 appearance-none rounded-lg border border-slate-700 bg-[#1c2331] pl-2.5 pr-6 text-xs font-semibold text-slate-200 outline-none hover:border-slate-500 cursor-pointer"
              >
                <option value="bil">Tỷ đồng</option>
                <option value="mil">Triệu đồng</option>
                <option value="thou">Nghìn đồng</option>
                <option value="one">Đồng</option>
              </select>
              <ChevronsUpDown className="pointer-events-none absolute right-1.5 top-1/2 size-3 -translate-y-1/2 text-slate-400" />
            </div>

            {/* Nút đóng */}
            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-lg border border-slate-700 bg-[#1c2331] flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer transition-colors"
              title="Đóng cửa sổ (Esc)"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* 4 Thẻ chỉ số tổng quan */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-800 bg-[#171d2b] p-3">
              <span className="text-[11px] font-medium text-slate-400">Kỳ mới nhất ({stats.latest.period})</span>
              <p className="text-base sm:text-lg font-bold text-teal-300 font-mono mt-0.5">
                {fmtValue(stats.latest.rawVal, modalUnitDivider)}
              </p>
              <div className="flex items-center gap-1 mt-0.5 text-[11px]">
                {stats.latest.yoy != null ? (
                  <span className={cn("font-semibold flex items-center gap-0.5", stats.latest.yoy > 0 ? "text-emerald-400" : stats.latest.yoy < 0 ? "text-rose-400" : "text-slate-400")}>
                    {stats.latest.yoy > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                    {stats.latest.yoy > 0 ? "+" : ""}{stats.latest.yoy.toFixed(1)}% YoY
                  </span>
                ) : (
                  <span className="text-slate-500">Chưa có số cùng kỳ</span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#171d2b] p-3">
              <span className="text-[11px] font-medium text-slate-400">Đỉnh cao nhất ({stats.maxItem.period})</span>
              <p className="text-base sm:text-lg font-bold text-white font-mono mt-0.5">
                {fmtValue(stats.maxItem.rawVal, modalUnitDivider)}
              </p>
              <span className="text-[11px] text-slate-400">{modalUnitLabel}</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#171d2b] p-3">
              <span className="text-[11px] font-medium text-slate-400">Đáy thấp nhất ({stats.minItem.period})</span>
              <p className="text-base sm:text-lg font-bold text-slate-300 font-mono mt-0.5">
                {fmtValue(stats.minItem.rawVal, modalUnitDivider)}
              </p>
              <span className="text-[11px] text-slate-400">{modalUnitLabel}</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#171d2b] p-3">
              <span className="text-[11px] font-medium text-slate-400">Trung bình {chartData.length} kỳ</span>
              <p className="text-base sm:text-lg font-bold text-slate-300 font-mono mt-0.5">
                {fmtValue(stats.avgVal, modalUnitDivider)}
              </p>
              <span className="text-[11px] text-slate-400">{modalUnitLabel}</span>
            </div>
          </div>
        )}

        {/* Toolbar chọn số kỳ hiển thị */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs font-semibold text-slate-300">Biểu đồ lịch sử ({modalUnitLabel})</span>
          <div className="flex items-center rounded-lg border border-slate-800 bg-[#171d2b] p-0.5 text-xs">
            {[8, 12, 16, 20, 0].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRangeCount(n)}
                className={cn(
                  "rounded px-2.5 py-1 font-semibold transition-colors cursor-pointer text-[11px]",
                  rangeCount === n
                    ? "bg-teal-500/20 text-teal-300 font-bold border border-teal-500/30"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                {n === 0 ? `Tất cả (${totalAvailable})` : `${n} kỳ`}
              </button>
            ))}
          </div>
        </div>

        {/* Khung Biểu đồ Recharts */}
        <div className="relative h-[320px] sm:h-[350px] w-full rounded-xl border border-slate-800/80 bg-[#0f141d] p-3 pt-4">
          <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 15, right: 15, left: -5, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis
                dataKey="period"
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                interval={chartData.length > 20 ? 1 : 0}
              />
              <YAxis
                tick={{ fontSize: 10.5, fill: "#94a3b8" }}
                tickFormatter={(v) => fmtValue(v * modalUnitDivider, modalUnitDivider)}
              />
              <ReferenceLine y={0} stroke="#475569" />
              <RechartsTooltip
                cursor={{ fill: "rgba(20, 184, 166, 0.08)" }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="rounded-xl border border-slate-700 bg-[#0f172a]/95 p-3 text-xs shadow-2xl backdrop-blur-md min-w-[200px]">
                      <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-1.5 mb-2 font-bold">
                        <span className="text-sm font-extrabold text-teal-300">{d.period}</span>
                        <span className="text-[11px] text-slate-400 font-mono font-normal">Kỳ kết thúc {d.date}</span>
                      </div>
                      <div className="flex items-center justify-between gap-6 py-0.5">
                        <span className="text-slate-400 font-medium">Giá trị:</span>
                        <span className="font-mono font-bold text-white text-[13.5px]">
                          {d.rawVal != null ? fmtValue(d.rawVal, modalUnitDivider) : "—"} {modalUnitLabel}
                        </span>
                      </div>
                      {d.qoq != null && (
                        <div className="flex items-center justify-between gap-6 py-0.5">
                          <span className="text-slate-400">Tăng QoQ:</span>
                          <span className={cn("font-mono font-bold", d.qoq > 0 ? "text-emerald-400" : d.qoq < 0 ? "text-rose-400" : "text-slate-400")}>
                            {d.qoq > 0 ? "+" : ""}{d.qoq.toFixed(1)}%
                          </span>
                        </div>
                      )}
                      {d.yoy != null && (
                        <div className="flex items-center justify-between gap-6 py-0.5">
                          <span className="text-slate-400">Tăng YoY:</span>
                          <span className={cn("font-mono font-bold", d.yoy > 0 ? "text-emerald-400" : d.yoy < 0 ? "text-rose-400" : "text-slate-400")}>
                            {d.yoy > 0 ? "+" : ""}{d.yoy.toFixed(1)}%
                          </span>
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Bar dataKey="scaledVal" name={title} radius={[4, 4, 0, 0]} maxBarSize={32}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={index}
                    fill={entry.rawVal != null && entry.rawVal < 0 ? "#f43f5e" : "#14b8a6"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function FinancialStatementsExplorer({
  ticker,
  initialData,
  initialAnnualData,
  bctcDataHopNhat,
  bctcDataCongTyMe,
  onSelectTab,
  requestedView,
  isLoggedIn: serverIsLoggedIn,
  isVip: serverIsVip,
}: FinancialStatementsExplorerProps) {
  const { isLoggedIn: clientIsLoggedIn } = useAuth();
  const isAuthenticated = Boolean(serverIsLoggedIn) || clientIsLoggedIn;
  const [authModalConfig, setAuthModalConfig] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
  }>({
    open: false,
    title: "Đăng nhập tài khoản",
    subtitle: "",
  });
  const searchParams = useSearchParams();
  const urlSubtab = searchParams?.get("subtab");
  const urlPeriod = searchParams?.get("period");
  const [activeTab, setActiveTab] = useState<FinancialTab>(
    urlSubtab === "lctt" || urlSubtab === "lctt_direct"
      ? "lctt"
      : urlSubtab === "kqkd" || urlSubtab === "cdkt" || urlSubtab === "ratios"
        ? (urlSubtab as FinancialTab)
        : "cdkt"
  );

  // Tự động nhận diện doanh nghiệp báo cáo theo năm (ví dụ NAS chỉ có số liệu quý cũ từ 2017, trong khi số liệu năm cập nhật đến 2025)
  const isAnnualDefault = useMemo(() => {
    if (urlPeriod === "annual") return true;
    if (urlPeriod === "quarter") return false;
    return isAnnualFinancialCompany(initialData, initialAnnualData);
  }, [urlPeriod, initialData, initialAnnualData]);

  const [periodMode, setPeriodMode] = useState<"quarter" | "annual">(() => {
    return isAnnualDefault ? "annual" : "quarter";
  });

  const userManuallyChangedPeriodRef = useRef(false);
  const lastTickerRef = useRef(ticker);
  const [periodCount, setPeriodCount] = useState<number>(5);
  const [dateOffset, setDateOffset] = useState<number>(0);
  const [showYoY, setShowYoY] = useState<boolean>(false);
  const [showQoQ, setShowQoQ] = useState<boolean>(false);
  const [showCommonSize, setShowCommonSize] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [unit, setUnit] = useState<FinancialUnit>("bil");
  const [showSideCharts, setShowSideCharts] = useState<boolean>(true);

  // Đồng bộ khi người dùng bấm "Xem báo cáo đầy đủ" từ Card Tóm Tắt trên Tab Tổng Quan
  useEffect(() => {
    if (!requestedView) return;
    setActiveTab(requestedView.subtab);
    userManuallyChangedPeriodRef.current = true;
    setPeriodMode(requestedView.period);
    setDateOffset(0);
  }, [requestedView]);
  const [selectedRowForSideChart, setSelectedRowForSideChart] = useState<{
    title: string;
    allValues: (number | null)[];
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState<number>(0);
  const [liveBctcHopNhat, setLiveBctcHopNhat] = useState<BctcReportData | null>(bctcDataHopNhat || null);
  const [liveBctcCongTyMe, setLiveBctcCongTyMe] = useState<BctcReportData | null>(bctcDataCongTyMe || null);

  // Chỉ tải Thuyết minh BCTC khi người dùng đã đăng nhập (tránh gọi API thừa cho khách vãng lai)
  useEffect(() => {
    if (bctcDataHopNhat || bctcDataCongTyMe) {
      setLiveBctcHopNhat(bctcDataHopNhat || null);
      setLiveBctcCongTyMe(bctcDataCongTyMe || null);
      return;
    }
    if (!isAuthenticated) {
      setLiveBctcHopNhat(null);
      setLiveBctcCongTyMe(null);
      return;
    }
    const controller = new AbortController();
    fetch(`/api/stock/${encodeURIComponent(ticker)}/bctc`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setLiveBctcHopNhat(data.bctcDataHopNhat || null);
        setLiveBctcCongTyMe(data.bctcDataCongTyMe || null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [ticker, bctcDataHopNhat, bctcDataCongTyMe, isAuthenticated]);

  const [chartModalItem, setChartModalItem] = useState<{
    title: string;
    allValues: (number | null)[];
  } | null>(null);

  // Modal hiển thị Thuyết minh BCTC khi người dùng click vào số liệu
  const [activeNoteModal, setActiveNoteModal] = useState<{
    isOpen: boolean;
    rowName: string;
    periodLabel: string;
    cellValueFormatted: string;
    noteHopNhat: BctcNoteItem | null;
    noteCongTyMe: BctcNoteItem | null;
    initialType: "HopNhat" | "CongTyMe";
  } | null>(null);

  const openNoteModal = (
    rowName: string,
    periodLabel: string,
    cellValueFormatted: string,
    noteHopNhat: BctcNoteItem | null,
    noteCongTyMe: BctcNoteItem | null
  ) => {
    if (!isAuthenticated) {
      setAuthModalConfig({
        open: true,
        title: "Mở khóa Thuyết minh Báo cáo Tài chính",
        subtitle: "Đăng nhập tài khoản để xem chi tiết thuyết minh các khoản mục tài sản, nợ và chi phí.",
      });
      return;
    }
    setActiveNoteModal({
      isOpen: true,
      rowName,
      periodLabel,
      cellValueFormatted,
      noteHopNhat,
      noteCongTyMe,
      initialType: noteHopNhat ? "HopNhat" : "CongTyMe",
    });
  };

  const [quarterData, setQuarterData] = useState<RawFinancialStatementData | null>(initialData || null);
  const [annualData, setAnnualData] = useState<RawFinancialStatementData | null>(initialAnnualData || null);
  const [emptyPeriods, setEmptyPeriods] = useState<{ quarter?: boolean; annual?: boolean }>({});

  // Khi đổi ticker: reset sạch dữ liệu & bộ lọc tránh dính số liệu BCTC của mã trước
  useEffect(() => {
    if (lastTickerRef.current !== ticker) {
      lastTickerRef.current = ticker;
      userManuallyChangedPeriodRef.current = false;
      setQuarterData(initialData || null);
      setAnnualData(initialAnnualData || null);
      setEmptyPeriods({});
      setFetchError(null);
      setSearchQuery("");
      setSelectedRowForSideChart(null);
      setDateOffset(0);
      const shouldBeAnnual = isAnnualFinancialCompany(initialData, initialAnnualData);
      setPeriodMode(shouldBeAnnual ? "annual" : "quarter");
    }
  }, [ticker, initialData, initialAnnualData]);

  // Đồng bộ khi prop SSR cập nhật cho cùng ticker
  useEffect(() => {
    if (initialData && Array.isArray(initialData.fiscalDates) && initialData.fiscalDates.length > 0) {
      setQuarterData(initialData);
    }
  }, [initialData]);

  useEffect(() => {
    if (initialAnnualData && Array.isArray(initialAnnualData.fiscalDates) && initialAnnualData.fiscalDates.length > 0) {
      setAnnualData(initialAnnualData);
    }
  }, [initialAnnualData]);

  // Nếu ban đầu client chưa có initialData nhưng sau khi nạp dữ liệu nhận diện là công ty báo cáo năm
  useEffect(() => {
    if (!userManuallyChangedPeriodRef.current && !urlPeriod) {
      if (isAnnualFinancialCompany(quarterData, annualData) && periodMode !== "annual") {
        setPeriodMode("annual");
      }
    }
  }, [quarterData, annualData, urlPeriod, periodMode]);

  const statementData = periodMode === "quarter" ? quarterData : annualData;

  // Tải dữ liệu BCTC khi đổi mã hoặc đổi kỳ (quarter / annual) nếu chưa có trong cache
  useEffect(() => {
    const currentCached = periodMode === "quarter" ? quarterData : annualData;
    if (currentCached && Array.isArray(currentCached.fiscalDates) && currentCached.fiscalDates.length > 0) {
      setFetchError(null);
      return;
    }
    if (emptyPeriods[periodMode] && retryTick === 0) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);
    setDateOffset(0);

    fetch(`/api/financials/${encodeURIComponent(ticker)}?period=${periodMode}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data && Array.isArray(data.fiscalDates) && data.fiscalDates.length > 0) {
          if (periodMode === "quarter") {
            setQuarterData(data);
          } else {
            setAnnualData(data);
          }
          setEmptyPeriods((prev) => ({ ...prev, [periodMode]: false }));
        } else {
          setEmptyPeriods((prev) => ({ ...prev, [periodMode]: true }));
          if (
            periodMode === "quarter" &&
            !userManuallyChangedPeriodRef.current &&
            !urlPeriod
          ) {
            // Doanh nghiệp không có BCTC quý (chỉ công bố năm) -> tự chuyển sang kỳ Năm
            setPeriodMode("annual");
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        console.error("Lỗi tải BCTC:", err);
        setFetchError("Không thể tải dữ liệu Báo Cáo Tài Chính. Vui lòng kiểm tra kết nối và thử lại.");
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [ticker, periodMode, quarterData, annualData, retryTick, urlPeriod, emptyPeriods]);

  // Reset offset khi đổi số kỳ
  useEffect(() => {
    setDateOffset(0);
  }, [periodCount]);

  // Danh sách toàn bộ các mốc thời gian từ API
  const allFiscalDates = statementData?.fiscalDates || [];

  // Với khách vãng lai: chỉ hiển thị tối đa 4 kỳ gần nhất
  const effectivePeriodCount = !isAuthenticated ? Math.min(periodCount, 4) : periodCount;
  const effectiveOffset = !isAuthenticated ? 0 : dateOffset;

  // Tính toán khung cửa sổ thời gian (Pagination window)
  const count = effectivePeriodCount === 0 ? allFiscalDates.length : effectivePeriodCount;
  const maxOffset = Math.max(0, allFiscalDates.length - count);
  const currentOffset = Math.min(effectiveOffset, maxOffset);

  const endIndex = allFiscalDates.length - currentOffset;
  const startIndex = Math.max(0, endIndex - count);

  const selectedDates = useMemo(() => {
    return allFiscalDates.slice(startIndex, endIndex);
  }, [allFiscalDates, startIndex, endIndex]);


  const canGoBack = startIndex > 0;
  const canGoForward = currentOffset > 0;

  const handlePrevPeriods = () => {
    if (!isAuthenticated) {
      setAuthModalConfig({
        open: true,
        title: "Mở khóa toàn bộ 16 năm lịch sử BCTC",
        subtitle: "Đăng nhập tài khoản miễn phí để tra cứu các kỳ báo cáo tài chính trong quá khứ.",
      });
      return;
    }
    setDateOffset((prev) => Math.min(prev + 1, maxOffset));
  };

  const handleNextPeriods = () => {
    setDateOffset((prev) => Math.max(0, prev - 1));
  };

  // Lấy các dòng dữ liệu của tab hiện tại (cdkt, kqkd, lctt) và đảm bảo đúng thứ tự chuẩn VAS
  const currentRows = useMemo(() => {
    if (!statementData) return [];
    if (activeTab === "cdkt") return sortCdktRows(statementData.cdkt || [], statementData.kqkd || []);
    if (activeTab === "kqkd") return sortKqkdRows(statementData.kqkd || [], statementData.cdkt || []);
    if (activeTab === "lctt") return statementData.lctt || [];
    return [];
  }, [statementData, activeTab]);

  const [collapsedSet, setCollapsedSet] = useState<Set<number>>(new Set());

  // Cây phân cấp các chỉ tiêu BCTC
  const treeNodes = useMemo(() => {
    return buildStatementTree(currentRows, activeTab);
  }, [currentRows, activeTab]);

  // Reset trạng thái thu gọn & hàng chọn khi chuyển tab (cdkt, kqkd, lctt)
  useEffect(() => {
    if (activeTab === "cdkt" && treeNodes.length > 35) {
      const next = new Set<number>();
      treeNodes.forEach((node) => {
        if (node.level === 1 && node.hasChildren) {
          next.add(node.idx);
        }
      });
      setCollapsedSet(next);
    } else {
      setCollapsedSet(new Set());
    }
    setSelectedRowForSideChart(null);
  }, [activeTab, treeNodes]);

  // Memoize ánh xạ Thuyết minh cho từng dòng (tránh quét regex lặp lại 200+ lần mỗi lần re-render)
  const noteByRowIdx = useMemo(() => {
    const map = new Map<number, { hopNhat: BctcNoteItem | null; congTyMe: BctcNoteItem | null }>();
    const hnNotes = liveBctcHopNhat?.notes;
    const ctmNotes = liveBctcCongTyMe?.notes;
    if (!hnNotes?.length && !ctmNotes?.length) return map;
    for (const node of treeNodes) {
      const label = node.displayName || node.name;
      const hopNhat = findMatchingNote(label, activeTab, hnNotes);
      const congTyMe = findMatchingNote(label, activeTab, ctmNotes);
      if (hopNhat || congTyMe) {
        map.set(node.idx, { hopNhat, congTyMe });
      }
    }
    return map;
  }, [treeNodes, activeTab, liveBctcHopNhat?.notes, liveBctcCongTyMe?.notes]);

  // Lọc tìm kiếm khoản mục (không dấu, tự động giữ lại nhánh cha để dễ nhìn ngữ cảnh)
  const searchFilterInfo = useMemo(() => {
    const q = removeVietnameseAccents(searchQuery.trim().toLowerCase());
    if (!q) return { active: false, visibleSet: null as Set<number> | null, matchSet: null as Set<number> | null, matchCount: 0 };
    const matchSet = new Set<number>();
    const visibleSet = new Set<number>();
    for (const node of treeNodes) {
      const norm = removeVietnameseAccents((node.displayName || node.name).toLowerCase());
      if (norm.includes(q)) {
        matchSet.add(node.idx);
        visibleSet.add(node.idx);
        let p = node.parentId;
        while (p != null) {
          visibleSet.add(p);
          p = treeNodes[p]?.parentId ?? null;
        }
      }
    }
    return { active: true, visibleSet, matchSet, matchCount: matchSet.size };
  }, [treeNodes, searchQuery]);

  // Mẫu số cho chế độ % Cơ cấu (Common-size): Tổng TS cho CĐKT, Doanh thu thuần / TOI cho KQKD
  const commonSizeBaseValues = useMemo<(number | null)[] | null>(() => {
    if (!showCommonSize || (activeTab !== "cdkt" && activeTab !== "kqkd") || !currentRows.length) {
      return null;
    }
    const candidates =
      activeTab === "cdkt"
        ? ["tổng cộng tài sản", "tổng tài sản", "tổng cộng nguồn vốn", "tổng nguồn vốn"]
        : [
            "doanh thu thuần về bán hàng và cung cấp dịch vụ",
            "doanh thu thuần",
            "tổng thu nhập hoạt động",
            "thu nhập lãi thuần",
            "cộng doanh thu hoạt động",
            "doanh thu hoạt động",
            "doanh thu thuần hoạt động kinh doanh bảo hiểm",
          ];
    for (const target of candidates) {
      const exact = currentRows.find(
        (r) => String(r[0] || "").replace(/^_+/, "").trim().toLowerCase() === target
      );
      if (exact) return exact.slice(3) as (number | null)[];
    }
    for (const target of candidates) {
      const partial = currentRows.find((r) =>
        String(r[0] || "").replace(/^_+/, "").trim().toLowerCase().includes(target)
      );
      if (partial) return partial.slice(3) as (number | null)[];
    }
    return null;
  }, [showCommonSize, activeTab, currentRows]);

  // Cột TTM (Lũy kế 4 quý gần nhất) cho KQKD & LCTT khi xem theo Quý ở trang mới nhất
  const showTtmColumn =
    (activeTab === "kqkd" || activeTab === "lctt") &&
    periodMode === "quarter" &&
    allFiscalDates.length >= 4 &&
    currentOffset === 0;

  const computeRowTtm = (node: StatementTreeNode, allVals: (number | null)[]): number | null => {
    if (!showTtmColumn || allVals.length < 4) return null;
    const lower = (node.displayName || node.name).toLowerCase();
    // Với dòng số dư tiền đầu/cuối kỳ trên LCTT: không cộng dồn 4 quý
    if (activeTab === "lctt" && lower.includes("đầu kỳ")) return null;
    if (activeTab === "lctt" && lower.includes("cuối kỳ")) {
      const latest = allVals[allVals.length - 1];
      return latest != null && !isNaN(Number(latest)) ? Number(latest) : null;
    }
    const last4 = allVals.slice(-4);
    let sum = 0;
    let validCount = 0;
    for (const v of last4) {
      if (v != null && !isNaN(Number(v))) {
        sum += Number(v);
        validCount++;
      }
    }
    return validCount >= 4 ? sum : null;
  };

  const toggleCollapse = (idx: number) => {
    setCollapsedSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const expandAll = () => {
    setCollapsedSet(new Set());
  };

  const collapseAll = () => {
    const next = new Set<number>();
    treeNodes.forEach((node) => {
      if (node.hasChildren) {
        next.add(node.idx);
      }
    });
    setCollapsedSet(next);
  };

  const unitDivider =
    unit === "bil" ? 1_000_000_000 : unit === "mil" ? 1_000_000 : unit === "thou" ? 1_000 : 1;

  // Xuất file Excel CSV bằng Blob (an toàn với ký tự #, % và bảng 16 năm; giữ nguyên đơn vị VNĐ cho EPS)
  const handleExportCsv = () => {
    if (!isAuthenticated) {
      setAuthModalConfig({
        open: true,
        title: "Đăng nhập để xuất file Excel",
        subtitle: "Tải toàn bộ bảng số liệu báo cáo tài chính về máy tính dạng file Excel/CSV.",
      });
      return;
    }
    if (!selectedDates.length || !treeNodes.length) return;

    const unitSuffix =
      unit === "bil" ? "Tỷ đ" : unit === "mil" ? "Triệu đ" : unit === "thou" ? "Nghìn đ" : "VNĐ";
    const headers = [
      `"Chỉ tiêu (${unitSuffix})"`,
      ...selectedDates.map((d) => `"${formatPeriodLabel(d, periodMode)}"`),
      ...(showTtmColumn ? ['"TTM (4Q)"'] : []),
    ];

    const rows = treeNodes
      .filter((node) => !searchFilterInfo.active || searchFilterInfo.visibleSet?.has(node.idx))
      .map((node) => {
        const name = node.displayName;
        const perShare = isPerShareLineItem(name);
        const divider = perShare ? 1 : unitDivider;
        const allVals = node.row.slice(3) as (number | null)[];
        const vals = allVals.slice(startIndex, endIndex);
        const formattedVals = vals.map((v) =>
          v != null && !isNaN(Number(v)) ? (perShare ? Math.round(Number(v)).toString() : (Number(v) / divider).toFixed(2)) : ""
        );
        if (showTtmColumn) {
          const ttmVal = computeRowTtm(node, allVals);
          formattedVals.push(
            ttmVal != null ? (perShare ? Math.round(ttmVal).toString() : (ttmVal / divider).toFixed(2)) : ""
          );
        }
        return [`"${name.replace(/"/g, '""')}"`, ...formattedVals];
      });

    const csvBody = "\uFEFF" + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${ticker}_BCTC_${activeTab.toUpperCase()}_${periodMode}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-800/80 bg-[#12161f] p-2 sm:p-3 shadow-sm" style={RUATICHSAN_FONT_STYLE}>
      {/* ── THANH ĐIỀU HƯỚNG TAB & CÔNG CỤ (TỐI ƯU MOBILE CUỘN NGANG + DESKTOP 1 DÒNG) ── */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 border-b border-slate-800/80 pb-2">
        {/* 4 SUB-TABS: Cân Đối Kế Toán | Kết Quả Kinh Doanh | Lưu Chuyển Tiền Tệ | Chỉ Số Tài Chính */}
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0 -mx-0.5 px-0.5">
          <button
            type="button"
            onClick={() => setActiveTab("cdkt")}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-xs font-bold transition-all cursor-pointer",
              activeTab === "cdkt"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-2xs"
                : "border border-slate-800/80 bg-[#1b222d] text-slate-400 hover:text-slate-200"
            )}
          >
            Cân Đối Kế Toán
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("kqkd")}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-xs font-bold transition-all cursor-pointer",
              activeTab === "kqkd"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-2xs"
                : "border border-slate-800/80 bg-[#1b222d] text-slate-400 hover:text-slate-200"
            )}
          >
            Kết Quả Kinh Doanh
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("lctt")}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-xs font-bold transition-all cursor-pointer",
              activeTab === "lctt"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-2xs"
                : "border border-slate-800/80 bg-[#1b222d] text-slate-400 hover:text-slate-200"
            )}
            title="Báo cáo Lưu chuyển tiền tệ (Mẫu B03-DN Gián tiếp)"
          >
            Lưu Chuyển Tiền Tệ
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ratios")}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-xs font-bold transition-all cursor-pointer",
              activeTab === "ratios"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-2xs"
                : "border border-slate-800/80 bg-[#1b222d] text-slate-400 hover:text-slate-200"
            )}
          >
            Chỉ Số Tài Chính
          </button>

          {/* Gợi ý tính năng xem Thuyết minh khi bấm số liệu */}
          {(liveBctcHopNhat?.hasReport || liveBctcCongTyMe?.hasReport) && (
            <div className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[11px] font-medium ml-1 shadow-2xs">
              <FileSpreadsheet className="size-3.5" />
              <span>Có Thuyết minh: Bấm vào ô số liệu hoặc thẻ xanh để xem</span>
            </div>
          )}
        </div>

        {/* Các công cụ phụ bên phải: Tìm khoản mục, Mở hết/Gọn hết, Số kỳ, % Cơ cấu, QoQ/YoY, Xuất Excel */}
        {activeTab !== "ratios" && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {/* Ô tìm kiếm nhanh khoản mục */}
            <div className="relative w-full sm:w-[165px] md:w-[185px]">
              <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm khoản mục..."
                className="h-6.5 w-full rounded border border-slate-700/90 bg-[#1b222d] pl-6.5 pr-6 text-[11px] text-slate-200 placeholder:text-slate-500 outline-none focus:border-emerald-500/60"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  title="Xóa từ khóa tìm kiếm"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={expandAll}
                className="rounded px-2 py-1 text-[11px] font-semibold bg-[#1b222d] hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 cursor-pointer transition-colors"
                title="Mở rộng tất cả các danh mục"
              >
                + Mở hết
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="rounded px-2 py-1 text-[11px] font-semibold bg-[#1b222d] hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 cursor-pointer transition-colors"
                title="Thu gọn tất cả các danh mục"
              >
                - Gọn hết
              </button>
            </div>

            <div className="flex items-center gap-1 text-slate-400">
              <span className="text-[11.5px]">Kỳ:</span>
              <select
                value={periodCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!isAuthenticated && (val > 4 || val === 0)) {
                    setAuthModalConfig({
                      open: true,
                      title: "Mở khóa toàn bộ 16 năm BCTC",
                      subtitle: "Đăng nhập tài khoản miễn phí bằng Google để xem đầy đủ các kỳ BCTC và lịch sử đa năm.",
                    });
                    return;
                  }
                  setPeriodCount(val);
                }}
                className="h-6.5 rounded border border-slate-700 bg-[#1b222d] px-1.5 text-xs font-semibold text-slate-200 outline-none hover:border-slate-500 cursor-pointer"
              >
                <option value={4}>4</option>
                <option value={5}>5</option>
                <option value={6}>6</option>
                <option value={8}>8</option>
                <option value={12}>12</option>
                <option value={16}>16</option>
                <option value={0}>Tất cả ({allFiscalDates.length})</option>
              </select>
            </div>

            {(activeTab === "cdkt" || activeTab === "kqkd") && (
              <button
                type="button"
                onClick={() => setShowCommonSize((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-0.5 rounded px-2 py-1 text-[11px] font-semibold border transition-all cursor-pointer",
                  showCommonSize
                    ? "border-amber-500 bg-amber-500 text-black"
                    : "border-slate-700 bg-[#1b222d] text-slate-400 hover:text-amber-300 hover:border-amber-500/40"
                )}
                title={
                  activeTab === "cdkt"
                    ? "Hiển thị % tỷ trọng mỗi khoản mục trên Tổng Tài Sản"
                    : "Hiển thị % tỷ trọng mỗi khoản mục trên Doanh Thu Thuần / Tổng Thu Nhập"
                }
              >
                <Percent className="size-2.5" />
                <span>Cơ cấu</span>
              </button>
            )}

            {periodMode === "quarter" && (
              <button
                type="button"
                onClick={() => setShowQoQ(!showQoQ)}
                className={cn(
                  "rounded px-2 py-1 text-[11px] font-semibold border transition-all cursor-pointer",
                  showQoQ
                    ? "border-purple-500 bg-purple-600 text-white"
                    : "border-slate-700 bg-[#1b222d] text-slate-400 hover:text-purple-300 hover:border-purple-500/40"
                )}
                title="Bật/Tắt dòng % tăng trưởng QoQ"
              >
                QoQ
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowYoY(!showYoY)}
              className={cn(
                "rounded px-2 py-1 text-[11px] font-semibold border transition-all cursor-pointer",
                showYoY
                  ? "border-sky-500 bg-sky-600 text-white"
                  : "border-slate-700 bg-[#1b222d] text-slate-400 hover:text-sky-300 hover:border-sky-500/40"
              )}
              title="Bật/Tắt dòng % tăng trưởng YoY"
            >
              YoY
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || !currentRows.length}
              className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold text-slate-300 bg-[#1b222d] border border-slate-700 hover:text-emerald-400 hover:border-emerald-500/40 hover:bg-slate-700/60 disabled:opacity-40 cursor-pointer transition-colors"
              title="Xuất file Excel CSV"
            >
              <Download className="size-3" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSideCharts(!showSideCharts)}
              className={cn(
                "inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold border transition-all cursor-pointer",
                showSideCharts
                  ? "border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
                  : "border-slate-700 bg-[#1b222d] text-slate-400 hover:text-white hover:bg-slate-700/60"
              )}
              title={showSideCharts ? "Tắt cột biểu đồ bên cạnh để mở rộng toàn màn hình" : "Bật cột biểu đồ phân tích bên cạnh bảng BCTC"}
            >
              <BarChart3 className={cn("size-3", showSideCharts ? "text-teal-400" : "text-slate-400")} />
              <span>{showSideCharts ? "Biểu đồ: Bật" : "Biểu đồ: Tắt"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Thanh báo kết quả tìm kiếm khoản mục */}
      {searchFilterInfo.active && activeTab !== "ratios" && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11.5px] text-emerald-300">
          <span>
            Tìm thấy <strong>{searchFilterInfo.matchCount}</strong> khoản mục khớp từ khóa &ldquo;{searchQuery.trim()}&rdquo;
          </span>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="text-emerald-200 hover:text-white underline cursor-pointer"
          >
            Xóa lọc
          </button>
        </div>
      )}

      {/* ── BẢNG BCTC CHÍNH HOẶC DASHBOARD CHỈ SỐ TÀI CHÍNH (GATED 50% VIEW CHO KHÁCH) ── */}
      <AuthGate
        isLoggedIn={isAuthenticated}
        variant="blur"
        blurHeight={380}
        title="Mở khóa Toàn Bộ 3 Bảng Báo Cáo Tài Chính & Biểu Đồ (34 Quý / 16 Năm)"
        subtitle="Đăng nhập tài khoản miễn phí để xem đầy đủ 100% các dòng BCTC, 16 năm lịch sử, biểu đồ phân tích cơ cấu và xuất file Excel."
        features={[
          'Toàn bộ các khoản mục tài sản, nợ vay, doanh thu và dòng tiền kinh doanh',
          'Lịch sử 16 năm và 34 quý dữ liệu BCTC hoàn chỉnh',
          'Biểu đồ phân tích cơ cấu tài sản & nguồn vốn đồng bộ theo thời gian thực',
          'Tải báo cáo tài chính định dạng Excel / CSV',
        ]}
        ctaText="Đăng nhập để xem toàn bộ BCTC"
      >
      {activeTab === "ratios" ? (
        <WiDataFinancialRatiosDashboard ticker={ticker} />
      ) : loading ? (
        <div className="py-20 text-center text-muted-foreground text-sm">
          <div className="inline-block size-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2"></div>
          <p>Đang tải dữ liệu Báo Cáo Tài Chính ({periodMode === "quarter" ? "Quý" : "Năm"})...</p>
        </div>
      ) : fetchError ? (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-10 text-center text-sm text-rose-200">
          <AlertCircle className="mx-auto mb-2 size-8 text-rose-400" />
          <p className="font-semibold text-white">Tải dữ liệu Báo Cáo Tài Chính thất bại</p>
          <p className="text-xs mt-1 text-rose-200/80">{fetchError}</p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-4 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30 transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Thử lại
          </button>
        </div>
      ) : currentRows.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#141922] p-12 text-center text-sm text-muted-foreground">
          <TableIcon className="mx-auto mb-2 size-8 text-muted-foreground/40" />
          <p className="font-semibold text-foreground">Không có dữ liệu Báo Cáo Tài Chính cho kỳ này</p>
          <p className="text-xs mt-1">Dữ liệu BCTC đang được cập nhật hoặc mã cổ phiếu chưa công bố.</p>
          <button
            type="button"
            onClick={() => {
              setEmptyPeriods((prev) => ({ ...prev, [periodMode]: false }));
              setRetryTick((t) => t + 1);
            }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Tải lại dữ liệu
          </button>
        </div>
      ) : (
        <div className={cn("w-full items-start", showSideCharts ? "grid grid-cols-1 lg:grid-cols-12 gap-3.5" : "block")}>
          {/* CỘT TRÁI: BẢNG BÁO CÁO TÀI CHÍNH (Mở rộng 100% khi tắt Biểu đồ) */}
          <div
            className={cn(
              "min-w-0 w-full",
              showSideCharts ? "lg:col-span-7 xl:col-span-8 2xl:col-span-8" : "w-full"
            )}
          >
            <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#141922] shadow-sm transition-all w-full">
              {/* Thanh điều khiển kỳ & đơn vị riêng cho điện thoại (để cột Tên chỉ tiêu không bị ép rộng che mất số liệu) */}
              <div className="flex sm:hidden flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 bg-[#161c24] px-2 py-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handlePrevPeriods}
                    disabled={!canGoBack}
                    className="size-7 rounded flex items-center justify-center bg-[#252f3f] border border-slate-700 text-slate-300 hover:text-white disabled:opacity-25 cursor-pointer"
                    title={periodMode === "quarter" ? "Lùi về 1 quý trước" : "Lùi về 1 năm trước"}
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPeriods}
                    disabled={!canGoForward}
                    className="size-7 rounded flex items-center justify-center bg-[#252f3f] border border-slate-700 text-slate-300 hover:text-white disabled:opacity-25 cursor-pointer"
                    title={periodMode === "quarter" ? "Tiến tới 1 quý sau" : "Tiến tới 1 năm sau"}
                  >
                    <ChevronRight className="size-3.5" />
                  </button>

                  <div className="relative">
                    <select
                      value={periodMode}
                      onChange={(e) => {
                        userManuallyChangedPeriodRef.current = true;
                        setPeriodMode(e.target.value as "quarter" | "annual");
                      }}
                      className="h-7 appearance-none rounded border border-slate-700 bg-[#252f3f] pl-2 pr-5 text-[11px] font-semibold text-slate-200 outline-none cursor-pointer"
                    >
                      <option value="quarter">Theo quý</option>
                      <option value="annual">Theo năm</option>
                    </select>
                    <ChevronsUpDown className="pointer-events-none absolute right-1 top-1/2 size-3 -translate-y-1/2 text-slate-400" />
                  </div>

                  <div className="relative">
                    <select
                      value={unit}
                      onChange={(e) => setUnit(e.target.value as FinancialUnit)}
                      className="h-7 appearance-none rounded border border-slate-700 bg-[#252f3f] pl-2 pr-5 text-[11px] font-semibold text-slate-200 outline-none cursor-pointer"
                    >
                      <option value="bil">Tỷ đồng</option>
                      <option value="mil">Triệu đ</option>
                      <option value="thou">Nghìn đ</option>
                      <option value="one">Đồng</option>
                    </select>
                    <ChevronsUpDown className="pointer-events-none absolute right-1 top-1/2 size-3 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>

                <span className="text-[10px] text-slate-400 font-medium">
                  ← Vuốt ngang →
                </span>
              </div>

              <div className="overflow-x-auto w-full touch-pan-x">
                <table
                  className="w-max min-w-full text-left border-collapse select-none transition-all"
                  style={RUATICHSAN_FONT_STYLE}
                >
              <thead>
                <tr className="sticky top-0 z-20 bg-[#161c24] text-slate-300 border-b border-slate-700/70">
                  {/* Cột 1: Mobile hiện nhãn gọn "Chỉ tiêu", Desktop hiện Controls */}
                  <th
                    className={cn(
                      "py-2 px-2 sm:px-3 sticky left-0 z-30 bg-[#161c24] border-r border-slate-700/60 transition-all",
                      showSideCharts
                        ? "w-[148px] min-w-[140px] max-w-[162px] sm:w-[300px] md:w-[340px] sm:min-w-[265px] sm:max-w-[360px]"
                        : "w-[148px] min-w-[140px] max-w-[162px] sm:w-[330px] md:w-[380px] sm:min-w-[300px]"
                    )}
                  >
                    <div className="flex sm:hidden items-center justify-between gap-1 text-[11px] font-bold text-slate-200">
                      <span>Chỉ tiêu</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-mono text-emerald-400">
                        {unit === "bil" ? "Tỷ" : unit === "mil" ? "Triệu" : unit === "thou" ? "Nghìn" : "đ"}
                      </span>
                    </div>

                    <div className="hidden sm:flex items-center gap-1.5 sm:gap-2">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={handlePrevPeriods}
                          disabled={!canGoBack}
                          className="size-6.5 rounded flex items-center justify-center bg-[#252f3f] border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          title={periodMode === "quarter" ? "Lùi về 1 quý trước" : "Lùi về 1 năm trước"}
                        >
                          <ChevronLeft className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextPeriods}
                          disabled={!canGoForward}
                          className="size-6.5 rounded flex items-center justify-center bg-[#252f3f] border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          title={periodMode === "quarter" ? "Tiến tới 1 quý sau" : "Tiến tới 1 năm sau"}
                        >
                          <ChevronRight className="size-3.5" />
                        </button>
                      </div>

                      <div className="relative">
                        <select
                          value={periodMode}
                          onChange={(e) => {
                            userManuallyChangedPeriodRef.current = true;
                            setPeriodMode(e.target.value as "quarter" | "annual");
                          }}
                          className="h-6.5 appearance-none rounded border border-slate-700 bg-[#252f3f] pl-2.5 pr-6 text-xs font-semibold text-slate-200 outline-none hover:border-slate-500 cursor-pointer"
                        >
                          <option value="quarter">Theo quý</option>
                          <option value="annual">Theo năm</option>
                        </select>
                        <ChevronsUpDown className="pointer-events-none absolute right-1.5 top-1/2 size-3 -translate-y-1/2 text-slate-400" />
                      </div>

                      <div className="relative">
                        <select
                          value={unit}
                          onChange={(e) => setUnit(e.target.value as FinancialUnit)}
                          className="h-6.5 appearance-none rounded border border-slate-700 bg-[#252f3f] pl-2.5 pr-6 text-xs font-semibold text-slate-200 outline-none hover:border-slate-500 cursor-pointer"
                        >
                          <option value="bil">Tỷ đồng</option>
                          <option value="mil">Triệu đồng</option>
                          <option value="thou">Nghìn đồng</option>
                          <option value="one">Đồng</option>
                        </select>
                        <ChevronsUpDown className="pointer-events-none absolute right-1.5 top-1/2 size-3 -translate-y-1/2 text-slate-400" />
                      </div>
                    </div>
                  </th>

                  {/* Cột 2: Header cho Sparkline (ẩn trên mobile để dành diện tích cho số liệu) */}
                  <th
                    className="hidden sm:table-cell w-[48px] min-w-[48px] max-w-[48px] py-2 px-1 text-center bg-[#161c24] border-b border-slate-700/70 font-normal"
                    title="Biểu đồ xu hướng (Bấm vào cột để phóng to biểu đồ chi tiết)"
                  />

                  {/* Cột 3..N: Các kỳ */}
                  {selectedDates.map((dateStr, idx) => {
                    const isLatest = idx === selectedDates.length - 1 && currentOffset === 0;

                    const thHighlightStyle: React.CSSProperties = {
                      ...RUATICHSAN_FONT_STYLE,
                      backgroundColor: isLatest
                        ? "rgba(14, 165, 233, 0.08)"
                        : undefined,
                      borderBottom: isLatest
                        ? "2px solid rgba(56, 189, 248, 0.5)"
                        : undefined,
                    };

                    return (
                      <th
                        key={dateStr}
                        style={thHighlightStyle}
                        className={cn(
                          "w-[78px] min-w-[74px] sm:w-[100px] sm:min-w-[85px] max-w-[110px] px-1.5 sm:px-3 py-2 text-right whitespace-nowrap text-[11px] sm:text-[13px] font-bold transition-colors select-none tracking-tight",
                          isLatest
                            ? "text-sky-200 font-bold"
                            : "text-slate-200"
                        )}
                        title={formatPeriodLabel(dateStr, periodMode)}
                      >
                        {formatPeriodLabel(dateStr, periodMode)}
                      </th>
                    );
                  })}

                  {/* Cột TTM (Lũy kế 4 quý gần nhất) cho KQKD & LCTT */}
                  {showTtmColumn && (
                    <th
                      className="w-[82px] min-w-[78px] sm:w-[104px] sm:min-w-[90px] px-1.5 sm:px-3 py-2 text-right whitespace-nowrap text-[11px] sm:text-[13px] font-extrabold text-emerald-300 border-l border-emerald-500/25 bg-emerald-500/[0.08] border-b-2 border-b-emerald-400/60"
                      title="Lũy kế 4 quý gần nhất (Trailing Twelve Months)"
                    >
                      TTM
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {searchFilterInfo.active && searchFilterInfo.matchCount === 0 ? (
                  <tr>
                    <td
                      colSpan={selectedDates.length + 2 + (showTtmColumn ? 1 : 0)}
                      className="py-10 text-center text-xs text-slate-400"
                    >
                      Không tìm thấy khoản mục nào khớp với &ldquo;{searchQuery.trim()}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  treeNodes.map((node) => {
                  const rIdx = node.idx;
                  const row = node.row;

                  // Lọc theo ô tìm kiếm khoản mục (khi đang tìm, tự động bỏ qua trạng thái thu gọn để hiện rõ kết quả)
                  if (searchFilterInfo.active) {
                    if (!searchFilterInfo.visibleSet?.has(node.idx)) return null;
                  } else {
                    let isHidden = false;
                    let curParent = node.parentId;
                    while (curParent != null) {
                      if (collapsedSet.has(curParent)) {
                        isHidden = true;
                        break;
                      }
                      curParent = treeNodes[curParent]?.parentId ?? null;
                    }
                    if (isHidden) return null;
                  }

                  const isSearchMatch = Boolean(searchFilterInfo.active && searchFilterInfo.matchSet?.has(node.idx));
                  const isCollapsed = !searchFilterInfo.active && collapsedSet.has(node.idx);
                  const rowCode = String(row[2] || rIdx);
                  const allValues = (row.slice(3) as (number | null)[]);
                  const values = allValues.slice(startIndex, endIndex);
                  const isPerShareRow = isPerShareLineItem(node.displayName);
                  const effectiveDivider = isPerShareRow ? 1 : unitDivider;
                  const ttmVal = showTtmColumn ? computeRowTtm(node, allValues) : null;

                  const isMajor = node.level === 0;
                  const isSub = node.level === 1;

                  const rowBgClass = isMajor
                    ? "bg-[#161c24] hover:bg-[#1f2633]"
                    : isSub
                    ? "bg-[#252f3f] hover:bg-[#2d384c]"
                    : "bg-[#1b222d] hover:bg-[#222938]";

                  const stickyBgClass = isMajor
                    ? "bg-[#161c24] group-hover:bg-[#1f2633]"
                    : isSub
                    ? "bg-[#252f3f] group-hover:bg-[#2d384c]"
                    : "bg-[#1b222d] group-hover:bg-[#222938]";

                  const padLeftClass =
                    node.level === 0
                      ? "pl-1.5 sm:pl-3"
                      : node.level === 1
                      ? "pl-3 sm:pl-6"
                      : node.level === 2
                      ? "pl-4.5 sm:pl-9"
                      : "pl-6 sm:pl-12";

                  const subRowPadLeft =
                    node.level === 0
                      ? "pl-4 sm:pl-8"
                      : node.level === 1
                      ? "pl-6 sm:pl-11"
                      : node.level === 2
                      ? "pl-7.5 sm:pl-14"
                      : "pl-9 sm:pl-17";

                  const isLatestColumn = (cIdx: number) => cIdx === values.length - 1 && currentOffset === 0;

                  // Lấy ánh xạ Thuyết minh đã được memoize
                  const noteEntry = noteByRowIdx.get(node.idx);
                  const noteHopNhat = noteEntry?.hopNhat || null;
                  const noteCongTyMe = noteEntry?.congTyMe || null;
                  const matchedNote = noteHopNhat || noteCongTyMe;
                  const isSelectedThisRow = selectedRowForSideChart?.title === node.displayName;
                  const stickyWidthClass = showSideCharts
                    ? "w-[148px] min-w-[140px] max-w-[162px] sm:w-[300px] md:w-[340px] sm:min-w-[265px] sm:max-w-[360px]"
                    : "w-[148px] min-w-[140px] max-w-[162px] sm:w-[330px] md:w-[380px] sm:min-w-[300px]";

                  return (
                    <Fragment key={`${rowCode}_${rIdx}`}>
                      {/* 1. DÒNG CHÍNH */}
                      <tr
                        className={cn(
                          "group transition-colors fast-table-row",
                          rowBgClass,
                          isSelectedThisRow && "bg-teal-500/10",
                          isSearchMatch && "ring-1 ring-inset ring-emerald-500/35"
                        )}
                      >
                        {/* Cột tiêu chí (Sticky Left) */}
                        <td
                          className={cn(
                            "py-1.5 sm:py-2.5 pr-1.5 sm:pr-2 sticky left-0 z-10 border-r border-slate-700/60 shadow-[2px_0_5px_rgba(0,0,0,0.18)] transition-colors",
                            stickyWidthClass,
                            stickyBgClass,
                            padLeftClass
                          )}
                        >
                          <div className="flex items-center gap-1 sm:gap-2">
                            {node.hasChildren ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleCollapse(node.idx);
                                }}
                                className="size-4 sm:size-4.5 rounded flex items-center justify-center font-bold text-slate-300 hover:text-white hover:bg-slate-700/60 cursor-pointer shrink-0 select-none transition-colors"
                                title={isCollapsed ? "Mở rộng danh mục này" : "Thu gọn danh mục này"}
                              >
                                <span
                                  className={cn(
                                    "text-[12px] sm:text-[13px] font-bold leading-none select-none",
                                    isCollapsed ? "text-emerald-400" : "text-slate-400"
                                  )}
                                >
                                  {isCollapsed ? "+" : "−"}
                                </span>
                              </button>
                            ) : (
                              <span className="size-3 sm:size-4.5 shrink-0 inline-block" />
                            )}

                            <span
                              onClick={() => node.hasChildren && toggleCollapse(node.idx)}
                              className={cn(
                                "line-clamp-2 whitespace-normal leading-snug sm:line-clamp-none sm:truncate",
                                node.hasChildren && "cursor-pointer select-none",
                                isMajor && "uppercase tracking-wide text-[10.5px] sm:text-[13px] font-black text-slate-100",
                                !isMajor && isSub && "text-[11px] sm:text-[13px] font-bold text-white",
                                !isMajor && !isSub && node.level === 2 && "text-[11px] sm:text-[12.5px] font-semibold text-slate-200",
                                !isMajor && !isSub && node.level > 2 && "text-[10.5px] sm:text-[12px] text-slate-300",
                                isSearchMatch && "text-emerald-300"
                              )}
                              title={node.displayName}
                            >
                              {node.displayName}
                            </span>

                            {/* Badge Thuyết minh BCTC nếu có */}
                            {matchedNote && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const latestPeriod = selectedDates.length > 0
                                    ? formatPeriodLabel(selectedDates[selectedDates.length - 1], periodMode)
                                    : "";
                                  const latestVal = values.length > 0 ? fmtValue(values[values.length - 1], effectiveDivider) : "—";
                                  openNoteModal(
                                    node.displayName,
                                    latestPeriod,
                                    latestVal,
                                    noteHopNhat,
                                    noteCongTyMe
                                  );
                                }}
                                className="ml-auto inline-flex items-center gap-0.5 px-1 sm:px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 hover:text-emerald-300 transition-colors shrink-0 cursor-pointer shadow-2xs"
                                title={`Xem Thuyết minh BCTC: ${matchedNote.rawTitle || matchedNote.title}`}
                              >
                                <span>{getNoteShortBadge(matchedNote)}</span>
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Cột Biểu đồ xu hướng Sparkline */}
                        {(() => {
                          const hasAnyData = allValues.some((v) => v != null && v !== 0);
                          return (
                            <td
                              onClick={(e) => {
                                e.stopPropagation();
                                if (hasAnyData) {
                                  if (showSideCharts) {
                                    setSelectedRowForSideChart({
                                      title: node.displayName,
                                      allValues,
                                    });
                                  } else {
                                    setChartModalItem({
                                      title: node.displayName,
                                      allValues,
                                    });
                                  }
                                }
                              }}
                              className={cn(
                                "hidden sm:table-cell w-[48px] min-w-[48px] max-w-[48px] px-1 py-2 sm:py-2.5 text-center align-middle transition-colors select-none",
                                hasAnyData && "cursor-pointer hover:bg-teal-500/20 group/spark",
                                isSelectedThisRow && "bg-teal-500/20 ring-1 ring-inset ring-teal-500/40"
                              )}
                              title={
                                hasAnyData
                                  ? showSideCharts
                                    ? `Bấm để xem biểu đồ chi tiết bên cạnh: ${node.displayName}`
                                    : `Bấm để phóng to biểu đồ chi tiết: ${node.displayName}`
                                  : undefined
                              }
                            >
                              <div
                                className={cn(
                                  "inline-flex items-center justify-center transition-transform duration-150",
                                  hasAnyData && "group-hover/spark:scale-125"
                                )}
                              >
                                <MiniTrendSparkline values={values} />
                              </div>
                            </td>
                          );
                        })()}

                        {/* Các cột số liệu theo kỳ (bấm trực tiếp vào số liệu có Thuyết minh để mở chi tiết) */}
                        {values.map((val, cIdx) => {
                          const formatted = fmtValue(val, effectiveDivider);
                          const isLatest = isLatestColumn(cIdx);
                          const colDate = selectedDates[cIdx];
                          const canClickNote = Boolean(matchedNote && val != null);

                          const cellStyle: React.CSSProperties = {
                            backgroundColor: isLatest
                              ? "rgba(14, 165, 233, 0.05)"
                              : undefined,
                          };

                          return (
                            <td
                              key={cIdx}
                              style={cellStyle}
                              onClick={
                                canClickNote
                                  ? (e) => {
                                      e.stopPropagation();
                                      openNoteModal(
                                        node.displayName,
                                        formatPeriodLabel(colDate, periodMode),
                                        formatted,
                                        noteHopNhat,
                                        noteCongTyMe
                                      );
                                    }
                                  : undefined
                              }
                              title={
                                canClickNote
                                  ? `Bấm để xem Thuyết minh (${formatPeriodLabel(colDate, periodMode)}): ${matchedNote?.rawTitle || matchedNote?.title || node.displayName}`
                                  : undefined
                              }
                              className={cn(
                                "w-[78px] min-w-[74px] sm:w-[100px] sm:min-w-[85px] max-w-[110px] px-1.5 sm:px-3 py-1.5 sm:py-2.5 text-right whitespace-nowrap align-middle font-mono tabular-nums tracking-tight text-[11.5px] sm:text-[13.5px]",
                                canClickNote && "cursor-pointer hover:bg-emerald-500/12"
                              )}
                            >
                              {val == null ? (
                                <span className="text-slate-600 font-sans">—</span>
                              ) : val === 0 ? (
                                <span className="text-slate-500 font-normal">0</span>
                              ) : val < 0 ? (
                                <span
                                  className={cn(
                                    "text-rose-400",
                                    isLatest || isMajor ? "font-bold" : "font-medium",
                                    isMajor && "text-[12px] sm:text-[14px]",
                                    canClickNote && "underline decoration-emerald-500/35 decoration-dotted underline-offset-4"
                                  )}
                                >
                                  {formatted}
                                </span>
                              ) : (
                                <span
                                  className={cn(
                                    isLatest
                                      ? "font-bold text-white"
                                      : isMajor || isSub
                                        ? "font-semibold text-slate-200"
                                        : "font-normal text-slate-300",
                                    canClickNote && "underline decoration-emerald-500/35 decoration-dotted underline-offset-4"
                                  )}
                                >
                                  {formatted}
                                </span>
                              )}
                            </td>
                          );
                        })}

                        {/* Cột TTM (Lũy kế 4 quý gần nhất) */}
                        {showTtmColumn && (
                          <td className="w-[82px] min-w-[78px] sm:w-[104px] sm:min-w-[90px] px-1.5 sm:px-3 py-1.5 sm:py-2.5 text-right whitespace-nowrap align-middle font-mono tabular-nums tracking-tight text-[11.5px] sm:text-[13.5px] border-l border-emerald-500/20 bg-emerald-500/[0.04]">
                            {ttmVal == null ? (
                              <span className="text-slate-600 font-sans">—</span>
                            ) : (
                              <span
                                className={cn(
                                  "font-bold",
                                  ttmVal < 0 ? "text-rose-400" : "text-emerald-300"
                                )}
                              >
                                {fmtValue(ttmVal, effectiveDivider)}
                              </span>
                            )}
                          </td>
                        )}
                      </tr>

                      {/* 2. DÒNG CON % CƠ CẤU (Common-size) */}
                      {showCommonSize && commonSizeBaseValues && !isPerShareRow && (
                        <tr className="group transition-colors border-b border-slate-800/80 bg-amber-950/15 hover:bg-amber-950/25 fast-table-subrow">
                          <td
                            className={cn(
                              "py-1 sm:py-1.5 pr-1.5 sm:pr-2 sticky left-0 z-10 bg-[#211d14] border-r border-slate-700/60 shadow-[2px_0_5px_rgba(0,0,0,0.18)] transition-colors",
                              stickyWidthClass,
                              subRowPadLeft
                            )}
                          >
                            <div className="flex items-center gap-1 sm:gap-1.5">
                              <span className="hidden sm:inline text-slate-600 tracking-wider text-xs">......</span>
                              <Percent className="size-3 text-amber-400 shrink-0" />
                              <span className="font-bold text-amber-300 text-[10.5px] sm:text-xs">
                                {activeTab === "cdkt" ? "% Tổng TS" : "% Doanh thu"}
                              </span>
                            </div>
                          </td>
                          <td className="hidden sm:table-cell w-[48px] min-w-[48px] max-w-[48px] px-1 py-1.5 text-center align-middle" />
                          {values.map((val, cIdx) => {
                            const globalIdx = startIndex + cIdx;
                            const baseVal = commonSizeBaseValues[globalIdx];
                            const pct =
                              val != null && baseVal != null && baseVal !== 0
                                ? (Number(val) / Math.abs(Number(baseVal))) * 100
                                : null;
                            return (
                              <td
                                key={cIdx}
                                className="w-[78px] min-w-[74px] sm:w-[100px] sm:min-w-[85px] max-w-[110px] px-1.5 sm:px-3 py-1 sm:py-1.5 text-right whitespace-nowrap align-middle font-mono tabular-nums tracking-tight text-[10.5px] sm:text-xs text-amber-200/90"
                              >
                                {pct != null && Number.isFinite(pct) ? `${pct.toFixed(1)}%` : "—"}
                              </td>
                            );
                          })}
                          {showTtmColumn && (() => {
                            const baseLast4 = commonSizeBaseValues.slice(-4);
                            const baseSum =
                              baseLast4.length === 4 && baseLast4.every((b) => b != null && !isNaN(Number(b)))
                                ? baseLast4.reduce((a, b) => (a || 0) + Number(b || 0), 0)
                                : null;
                            const ttmPct =
                              ttmVal != null && baseSum != null && baseSum !== 0
                                ? (ttmVal / Math.abs(baseSum)) * 100
                                : null;
                            return (
                              <td className="w-[82px] min-w-[78px] sm:w-[104px] sm:min-w-[90px] px-1.5 sm:px-3 py-1 sm:py-1.5 text-right whitespace-nowrap align-middle font-mono tabular-nums tracking-tight text-[10.5px] sm:text-xs text-amber-200/90 border-l border-emerald-500/20 bg-emerald-500/[0.03]">
                                {ttmPct != null && Number.isFinite(ttmPct) ? `${ttmPct.toFixed(1)}%` : "—"}
                              </td>
                            );
                          })()}
                        </tr>
                      )}

                      {/* 3. DÒNG CON TĂNG TRƯỞNG QoQ */}
                      {showQoQ && periodMode === "quarter" && (
                        <tr className="group transition-colors border-b border-slate-800/80 bg-purple-950/20 hover:bg-purple-950/30 fast-table-subrow">
                          <td
                            className={cn(
                              "py-1 sm:py-1.5 pr-1.5 sm:pr-2 sticky left-0 z-10 bg-[#1e1b2e] border-r border-slate-700/60 shadow-[2px_0_5px_rgba(0,0,0,0.18)] transition-colors",
                              stickyWidthClass,
                              subRowPadLeft
                            )}
                          >
                            <div className="flex items-center gap-1 sm:gap-1.5">
                              <span className="hidden sm:inline text-slate-600 tracking-wider text-xs">......</span>
                              <Activity className="size-3 text-purple-400 shrink-0" />
                              <span className="font-bold text-purple-300 text-[10.5px] sm:text-xs">QoQ</span>
                            </div>
                          </td>
                          <td className="hidden sm:table-cell w-[48px] min-w-[48px] max-w-[48px] px-1 py-1.5 text-center align-middle" />
                          {values.map((val, cIdx) => {
                            const globalIdx = startIndex + cIdx;
                            const prevQoQVal = globalIdx > 0 ? allValues[globalIdx - 1] : null;
                            const g = formatGrowthDisplay(val, prevQoQVal);
                            return (
                              <td
                                key={cIdx}
                                className="w-[78px] min-w-[74px] sm:w-[100px] sm:min-w-[85px] max-w-[110px] px-1.5 sm:px-3 py-1 sm:py-1.5 text-right whitespace-nowrap align-middle font-mono tabular-nums tracking-tight text-[10.5px] sm:text-xs transition-colors"
                              >
                                {g ? (
                                  <span
                                    className={cn(
                                      "font-semibold",
                                      g.tone === "pos"
                                        ? "text-emerald-400"
                                        : g.tone === "neg"
                                          ? "text-rose-400"
                                          : "text-slate-500"
                                    )}
                                  >
                                    {g.text}
                                  </span>
                                ) : (
                                  <span className="text-slate-600 font-sans">—</span>
                                )}
                              </td>
                            );
                          })}
                          {showTtmColumn && (
                            <td className="border-l border-emerald-500/20 bg-emerald-500/[0.03] px-1.5 sm:px-3 text-right text-slate-600 text-xs">
                              —
                            </td>
                          )}
                        </tr>
                      )}

                      {/* 4. DÒNG CON TĂNG TRƯỞNG YoY */}
                      {showYoY && (
                        <tr className="group transition-colors border-b border-slate-800/80 bg-sky-950/20 hover:bg-sky-950/30 fast-table-subrow">
                          <td
                            className={cn(
                              "py-1 sm:py-1.5 pr-1.5 sm:pr-2 sticky left-0 z-10 bg-[#172230] border-r border-slate-700/60 shadow-[2px_0_5px_rgba(0,0,0,0.18)] transition-colors",
                              stickyWidthClass,
                              subRowPadLeft
                            )}
                          >
                            <div className="flex items-center gap-1 sm:gap-1.5">
                              <span className="hidden sm:inline text-slate-600 tracking-wider text-xs">......</span>
                              <Activity className="size-3 text-sky-400 shrink-0" />
                              <span className="font-bold text-sky-300 text-[10.5px] sm:text-xs">YoY</span>
                            </div>
                          </td>
                          <td className="hidden sm:table-cell w-[48px] min-w-[48px] max-w-[48px] px-1 py-1.5 text-center align-middle" />
                          {values.map((val, cIdx) => {
                            const globalIdx = startIndex + cIdx;
                            const yoyOffset = periodMode === "quarter" ? 4 : 1;
                            const prevYoYVal = globalIdx >= yoyOffset ? allValues[globalIdx - yoyOffset] : null;
                            const g = formatGrowthDisplay(val, prevYoYVal);
                            return (
                              <td
                                key={cIdx}
                                className="w-[78px] min-w-[74px] sm:w-[100px] sm:min-w-[85px] max-w-[110px] px-1.5 sm:px-3 py-1 sm:py-1.5 text-right whitespace-nowrap align-middle font-mono tabular-nums tracking-tight text-[10.5px] sm:text-xs transition-colors"
                              >
                                {g ? (
                                  <span
                                    className={cn(
                                      "font-semibold",
                                      g.tone === "pos"
                                        ? "text-emerald-400"
                                        : g.tone === "neg"
                                          ? "text-rose-400"
                                          : "text-slate-500"
                                    )}
                                  >
                                    {g.text}
                                  </span>
                                ) : (
                                  <span className="text-slate-600 font-sans">—</span>
                                )}
                              </td>
                            );
                          })}
                          {showTtmColumn && (
                            <td className="border-l border-emerald-500/20 bg-emerald-500/[0.03] px-1.5 sm:px-3 text-right text-slate-600 text-xs">
                              —
                            </td>
                          )}
                        </tr>
                      )}
                    </Fragment>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CỘT PHẢI: BIỂU ĐỒ NGỮ CẢNH THEO SUB-TAB HOẶC CHỈ TIÊU ĐANG CHỌN */}
      {showSideCharts && (
        <div className="lg:col-span-5 xl:col-span-4 2xl:col-span-4 w-full min-w-0 lg:sticky lg:top-20 space-y-3">
          <FinancialStatementsSideCharts
            ticker={ticker}
            activeTab={activeTab as "cdkt" | "kqkd" | "lctt"}
            periodMode={periodMode}
            statementData={statementData}
            startIndex={startIndex}
            endIndex={endIndex}
            selectedRowChart={selectedRowForSideChart}
            onClearSelectedRow={() => setSelectedRowForSideChart(null)}
            onExpandModal={(item) => setChartModalItem(item)}
            onCloseSidePanel={() => setShowSideCharts(false)}
          />
        </div>
      )}
    </div>
  )}
      </AuthGate>

      {chartModalItem && (
        <FinancialItemChartModal
          ticker={ticker}
          title={chartModalItem.title}
          allValues={chartModalItem.allValues}
          allFiscalDates={allFiscalDates}
          initialUnit={unit}
          periodMode={periodMode}
          onClose={() => setChartModalItem(null)}
        />
      )}

      {authModalConfig.open && (
        <AuthModal
          open={authModalConfig.open}
          onClose={() => setAuthModalConfig((prev) => ({ ...prev, open: false }))}
          title={authModalConfig.title}
          subtitle={authModalConfig.subtitle}
        />
      )}

      {activeNoteModal && (
        <FinancialNoteModal
          isOpen={activeNoteModal.isOpen}
          onClose={() => setActiveNoteModal(null)}
          ticker={ticker}
          rowName={activeNoteModal.rowName}
          periodLabel={activeNoteModal.periodLabel}
          cellValueFormatted={activeNoteModal.cellValueFormatted}
          noteHopNhat={activeNoteModal.noteHopNhat}
          noteCongTyMe={activeNoteModal.noteCongTyMe}
          initialReportType={activeNoteModal.initialType}
          hasHopNhat={Boolean(liveBctcHopNhat?.hasReport)}
          hasCongTyMe={Boolean(liveBctcCongTyMe?.hasReport)}
          onNavigateToFullReport={() => {
            if (onSelectTab) {
              const targetTab =
                activeNoteModal?.periodLabel?.includes("Q3") ||
                activeNoteModal?.periodLabel?.includes("3/2026")
                  ? "bctc-q3"
                  : "bctc-ban-nien";
              onSelectTab(targetTab);
            }
          }}
        />
      )}
    </div>
  );
}
