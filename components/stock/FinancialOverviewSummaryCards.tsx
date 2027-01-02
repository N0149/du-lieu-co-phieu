"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  LabelList,
  Cell,
  ReferenceLine,
} from "recharts";
import {
  TrendingUp,
  Landmark,
  FileText,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { RawFinancialStatementData } from "@/lib/financial-statements-db";
import {
  buildIncomeOverviewDataset,
  buildBalanceOverviewDataset,
  isAnnualFinancialCompany,
  type FinancialOverviewDataset,
  type OverviewSummarySeries,
} from "@/lib/financial-statement-order";

export interface PrecomputedFinancialOverview {
  defaultAnnual: boolean
  hasQuarter: boolean
  hasAnnual: boolean
  incomeQuarter: FinancialOverviewDataset | null
  incomeAnnual: FinancialOverviewDataset | null
  balanceQuarter: FinancialOverviewDataset | null
  balanceAnnual: FinancialOverviewDataset | null
}

export interface FinancialOverviewSummaryCardsProps {
  ticker: string;
  quarterData?: RawFinancialStatementData | null;
  annualData?: RawFinancialStatementData | null;
  precomputedOverview?: PrecomputedFinancialOverview | null;
  onViewFullReport?: (subtab: "kqkd" | "cdkt", period: "quarter" | "annual") => void;
}

function fmtBil(val: number | null | undefined, compact = false): string {
  if (val == null || Number.isNaN(Number(val))) return "—";
  const num = Number(val);
  if (num === 0) return "0";
  const abs = Math.abs(num);

  if (compact) {
    if (abs >= 1_000_000) {
      return `${(num / 1_000_000).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}tr tỷ`;
    }
    if (abs >= 10_000) {
      return `${(num / 1_000).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`;
    }
    if (abs >= 1_000) {
      return num.toLocaleString("vi-VN", { maximumFractionDigits: 0 });
    }
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
  }

  if (abs >= 1_000) {
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
  }
  return num.toLocaleString("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function fmtRatio(val: number | null | undefined): string {
  if (val == null || Number.isNaN(Number(val))) return "—";
  return `${Number(val).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
}

function fmtGrowthBadge(val: number | null | undefined): {
  text: string;
  isPositive: boolean;
  isNegative: boolean;
} | null {
  if (val == null || Number.isNaN(Number(val)) || !Number.isFinite(val)) return null;
  const clamped =
    Math.abs(val) > 999
      ? val > 0
        ? ">999%"
        : "<-999%"
      : `${Math.abs(val).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  return {
    text: clamped,
    isPositive: val > 0,
    isNegative: val < 0,
  };
}

function formatPeriodShort(isoDate: string, mode: "quarter" | "annual"): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length < 2) return isoDate;
  const year = parts[0];
  if (mode === "annual") return year;
  const month = parseInt(parts[1], 10);
  const q = Math.ceil(month / 3);
  return `Q${q}/${year.slice(2)}`;
}

interface SummaryCardProps {
  title: string;
  icon: "income" | "balance";
  dataset: FinancialOverviewDataset | null;
  periodMode: "quarter" | "annual";
  onChangePeriodMode: (mode: "quarter" | "annual") => void;
  hasQuarter: boolean;
  hasAnnual: boolean;
  loading: boolean;
  bar1Color: string;
  bar2Color: string;
  ctaLabel: string;
  onCtaClick?: () => void;
}

function FinancialSummaryCard({
  title,
  icon,
  dataset,
  periodMode,
  onChangePeriodMode,
  hasQuarter,
  hasAnnual,
  loading,
  bar1Color,
  bar2Color,
  ctaLabel,
  onCtaClick,
}: SummaryCardProps) {
  const [selectedSeries, setSelectedSeries] = useState<OverviewSummarySeries | null>(null);

  // Đóng panel lịch sử khi đổi kỳ
  useEffect(() => {
    setSelectedSeries(null);
  }, [periodMode, dataset?.latestLabel]);

  const historyChartData = useMemo(() => {
    if (!selectedSeries || !dataset) return [];
    const points: Array<{ period: string; value: number | null }> = [];
    const total = dataset.allDates.length;
    const start = Math.max(0, total - 12);
    for (let i = start; i < total; i++) {
      const v = selectedSeries.allValues[i];
      if (v != null) {
        points.push({
          period: formatPeriodShort(dataset.allDates[i], periodMode),
          value: Number(v.toFixed(selectedSeries.isRatio ? 2 : 1)),
        });
      }
    }
    return points;
  }, [selectedSeries, dataset, periodMode]);

  const kpi1Badge = fmtGrowthBadge(dataset?.primaryKpiYoY);
  const kpi2Badge = fmtGrowthBadge(dataset?.secondaryKpiYoY);

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
      <div className="p-4 sm:p-5 space-y-4">
        {/* ── HEADER: Icon + Title + Quý/Năm Toggle ── */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-xl border",
                icon === "income"
                  ? "bg-sky-500/12 border-sky-500/25 text-sky-400"
                  : "bg-emerald-500/12 border-emerald-500/25 text-emerald-400"
              )}
            >
              {icon === "income" ? <TrendingUp className="size-4.5" /> : <Landmark className="size-4.5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-[15px] font-bold text-foreground leading-tight truncate">
                {title}
              </h3>
              <p className="text-[11.5px] text-muted-foreground mt-0.5 truncate">
                {dataset?.latestLabel
                  ? `Kỳ mới nhất ${dataset.latestLabel} · đơn vị tỷ đồng`
                  : "Đơn vị tỷ đồng"}
              </p>
            </div>
          </div>

          {/* Toggle Quý | Năm */}
          <div className="inline-flex shrink-0 items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onChangePeriodMode("quarter")}
              disabled={!hasQuarter && periodMode !== "quarter"}
              className={cn(
                "rounded-md px-2.5 py-1 transition-all cursor-pointer",
                periodMode === "quarter"
                  ? "bg-background text-foreground shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
              )}
            >
              Quý
            </button>
            <button
              type="button"
              onClick={() => onChangePeriodMode("annual")}
              disabled={!hasAnnual && periodMode !== "annual"}
              className={cn(
                "rounded-md px-2.5 py-1 transition-all cursor-pointer",
                periodMode === "annual"
                  ? "bg-background text-foreground shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
              )}
            >
              Năm
            </button>
          </div>
        </div>

        {loading && !dataset ? (
          <div className="py-16 text-center text-xs text-muted-foreground">
            <div className="inline-block size-5 border-2 border-primary border-t-transparent rounded-full animate-spin mb-2" />
            <p>Đang tải số liệu tài chính...</p>
          </div>
        ) : !dataset ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Chưa có dữ liệu {periodMode === "quarter" ? "theo quý" : "theo năm"} cho mã này.
          </div>
        ) : (
          <>
            {/* ── 2 KPI NỔI BẬT ── */}
            <div className="grid grid-cols-2 gap-4 pt-0.5">
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium text-muted-foreground truncate">
                  {dataset.primaryKpiLabel}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                    {fmtBil(dataset.primaryKpiValue)}
                  </span>
                  {kpi1Badge && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
                        kpi1Badge.isPositive && "bg-emerald-500/15 text-emerald-400",
                        kpi1Badge.isNegative && "bg-rose-500/15 text-rose-400",
                        !kpi1Badge.isPositive && !kpi1Badge.isNegative && "bg-muted text-muted-foreground"
                      )}
                      title="So với cùng kỳ năm trước (YoY)"
                    >
                      <span>{kpi1Badge.isPositive ? "▲" : kpi1Badge.isNegative ? "▼" : ""}</span>
                      <span>{kpi1Badge.text}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[11.5px] font-medium text-muted-foreground truncate">
                  {dataset.secondaryKpiLabel}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                    {fmtBil(dataset.secondaryKpiValue)}
                  </span>
                  {kpi2Badge && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
                        kpi2Badge.isPositive && "bg-emerald-500/15 text-emerald-400",
                        kpi2Badge.isNegative && "bg-rose-500/15 text-rose-400",
                        !kpi2Badge.isPositive && !kpi2Badge.isNegative && "bg-muted text-muted-foreground"
                      )}
                      title="So với cùng kỳ năm trước (YoY)"
                    >
                      <span>{kpi2Badge.isPositive ? "▲" : kpi2Badge.isNegative ? "▼" : ""}</span>
                      <span>{kpi2Badge.text}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* ── BIỂU ĐỒ GỌN 5 KỲ ── */}
            <div className="space-y-2">
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={dataset.chartPoints}
                    margin={{ top: 22, right: 6, left: 6, bottom: 2 }}
                    barGap={3}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke="currentColor"
                      className="text-border/45"
                    />
                    <XAxis
                      dataKey="period"
                      axisLine={{ stroke: "currentColor", opacity: 0.2 }}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      dy={4}
                    />
                    <YAxis yAxisId="left" hide domain={["auto", "auto"]} />
                    <YAxis yAxisId="right" orientation="right" hide domain={["auto", "auto"]} />
                    <ReferenceLine yAxisId="left" y={0} stroke="currentColor" className="text-border/60" />
                    <RechartsTooltip
                      cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const d = payload[0].payload as {
                          period: string;
                          bar1: number | null;
                          bar2: number | null;
                          line: number | null;
                        };
                        return (
                          <div className="rounded-xl border border-border bg-popover/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur-md min-w-[190px] space-y-1.5">
                            <div className="font-bold text-foreground border-b border-border/60 pb-1">
                              {d.period}
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-muted-foreground">
                                <span className="size-2 rounded-xs" style={{ backgroundColor: bar1Color }} />
                                {dataset.bar1Label}
                              </span>
                              <span className="font-bold text-foreground tabular-nums">
                                {fmtBil(d.bar1)} tỷ
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-muted-foreground">
                                <span className="size-2 rounded-xs" style={{ backgroundColor: bar2Color }} />
                                {dataset.bar2Label}
                              </span>
                              <span className="font-bold text-foreground tabular-nums">
                                {fmtBil(d.bar2)} tỷ
                              </span>
                            </div>
                            {d.line != null && (
                              <div className="flex items-center justify-between gap-4 pt-0.5 border-t border-border/50">
                                <span className="flex items-center gap-1.5 text-muted-foreground">
                                  <span className="h-0.5 w-2.5 rounded-full bg-amber-400 inline-block" />
                                  {dataset.lineLabel}
                                </span>
                                <span
                                  className={cn(
                                    "font-bold tabular-nums",
                                    dataset.lineUnit === "%"
                                      ? d.line >= 0
                                        ? "text-emerald-400"
                                        : "text-rose-400"
                                      : "text-amber-400"
                                  )}
                                >
                                  {dataset.lineUnit === "%"
                                    ? `${d.line > 0 ? "+" : ""}${d.line.toFixed(1)}%`
                                    : `${d.line.toFixed(2)}x`}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="bar1"
                      fill={bar1Color}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    >
                      <LabelList
                        dataKey="bar1"
                        position="top"
                        formatter={(v: any) => (v != null ? fmtBil(Number(v), true) : "")}
                        style={{ fontSize: 10, fill: "var(--muted-foreground)", fontWeight: 600 }}
                      />
                    </Bar>
                    <Bar
                      yAxisId="left"
                      dataKey="bar2"
                      fill={bar2Color}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    >
                      {dataset.chartPoints.map((pt, idx) => (
                        <Cell
                          key={idx}
                          fill={pt.bar2 != null && pt.bar2 < 0 ? "#f43f5e" : bar2Color}
                        />
                      ))}
                      <LabelList
                        dataKey="bar2"
                        position="top"
                        formatter={(v: any) => (v != null ? fmtBil(Number(v), true) : "")}
                        style={{ fontSize: 10, fill: "var(--muted-foreground)", fontWeight: 600 }}
                      />
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="line"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={{ r: 3, fill: "#f59e0b", strokeWidth: 0 }}
                      activeDot={{ r: 4.5, fill: "#fbbf24" }}
                      connectNulls
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Legend gọn 1 hàng */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-xs" style={{ backgroundColor: bar1Color }} />
                  <span>{dataset.bar1Label}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-xs" style={{ backgroundColor: bar2Color }} />
                  <span>{dataset.bar2Label}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded-full bg-amber-400 inline-block" />
                  <span>{dataset.lineLabel}</span>
                </span>
              </div>
            </div>

            {/* ── PANEL LỊCH SỬ MỞ NHANH KHI BẤM VÀO 1 DÒNG TRONG BẢNG ── */}
            {selectedSeries && historyChartData.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/25 p-3 space-y-2 animate-in fade-in-50 duration-150">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-foreground truncate">
                    Lịch sử {historyChartData.length} kỳ: {selectedSeries.label}
                    <span className="ml-1.5 text-[10.5px] font-normal text-muted-foreground">
                      ({selectedSeries.isRatio ? "lần" : "tỷ đồng"})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSeries(null)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                    title="Đóng biểu đồ lịch sử"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <div className="h-[120px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={historyChartData} margin={{ top: 8, right: 6, left: 6, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" className="text-border/40" />
                      <XAxis
                        dataKey="period"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      />
                      <YAxis hide domain={["auto", "auto"]} />
                      <RechartsTooltip
                        cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null;
                          const item = payload[0].payload;
                          return (
                            <div className="rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
                              <span className="text-muted-foreground mr-2">{item.period}:</span>
                              <span className="font-bold text-foreground tabular-nums">
                                {selectedSeries.isRatio ? fmtRatio(item.value) : `${fmtBil(item.value)} tỷ`}
                              </span>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={22}>
                        {historyChartData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={entry.value != null && entry.value < 0 ? "#f43f5e" : bar1Color}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* ── BẢNG TÓM TẮT 5 DÒNG CỐT LÕI ── */}
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-border/70 text-[11px]">
                    <th className="py-2 pr-2 text-left font-medium text-muted-foreground w-[36%] whitespace-nowrap">
                      tỷ đ
                    </th>
                    {dataset.displayLabels.map((lbl, idx) => {
                      const isLatest = idx === dataset.displayLabels.length - 1;
                      return (
                        <th
                          key={lbl}
                          className={cn(
                            "py-2 px-1.5 text-right whitespace-nowrap",
                            isLatest
                              ? "font-bold text-foreground"
                              : "font-medium text-muted-foreground"
                          )}
                        >
                          {lbl}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {dataset.tableRows.map((row) => {
                    const isSelected = selectedSeries?.key === row.key;
                    return (
                      <tr
                        key={row.key}
                        onClick={() => setSelectedSeries(isSelected ? null : row)}
                        className={cn(
                          "transition-colors cursor-pointer",
                          isSelected ? "bg-primary/10" : "hover:bg-muted/35"
                        )}
                        title="Bấm để xem biểu đồ lịch sử 12 kỳ"
                      >
                        <td
                          className={cn(
                            "py-2.5 pr-2 text-left whitespace-nowrap max-w-[165px] truncate",
                            row.bold
                              ? "font-bold text-foreground"
                              : "font-medium text-muted-foreground"
                          )}
                        >
                          {row.label}
                        </td>
                        {dataset.displayIndices.map((dataIdx, colIdx) => {
                          const isLatest = colIdx === dataset.displayIndices.length - 1;
                          const val = row.allValues[dataIdx];
                          const formatted = row.isRatio ? fmtRatio(val) : fmtBil(val);
                          return (
                            <td
                              key={`${row.key}-${dataIdx}`}
                              className={cn(
                                "py-2.5 px-1.5 text-right whitespace-nowrap",
                                isLatest
                                  ? "font-bold text-foreground"
                                  : "font-normal text-muted-foreground",
                                val != null && val < 0 && !row.isRatio && "text-rose-400"
                              )}
                            >
                              {formatted}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-muted-foreground/80">
              Bấm vào tên dòng để xem biểu đồ lịch sử 12 kỳ gần nhất
            </p>
          </>
        )}
      </div>

      {/* ── NÚT CTA ĐÁY CARD ── */}
      {onCtaClick && (
        <div className="px-4 sm:px-5 pb-4">
          <button
            type="button"
            onClick={onCtaClick}
            className="w-full flex items-center justify-between rounded-xl border border-border/80 bg-muted/30 hover:bg-sky-500/10 hover:border-sky-500/35 px-3.5 py-2.5 text-xs font-semibold text-sky-400 transition-all cursor-pointer group"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="size-3.5" />
              <span>{ctaLabel}</span>
            </span>
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export function FinancialOverviewSummaryCards({
  ticker,
  quarterData: initialQuarterData,
  annualData: initialAnnualData,
  precomputedOverview,
  onViewFullReport,
}: FinancialOverviewSummaryCardsProps) {
  const [quarterData, setQuarterData] = useState<RawFinancialStatementData | null>(initialQuarterData || null);
  const [annualData, setAnnualData] = useState<RawFinancialStatementData | null>(initialAnnualData || null);
  const [loadingPeriods, setLoadingPeriods] = useState<{ quarter: boolean; annual: boolean }>({
    quarter: false,
    annual: false,
  });

  useEffect(() => {
    setQuarterData(initialQuarterData || null);
  }, [ticker, initialQuarterData]);

  useEffect(() => {
    setAnnualData(initialAnnualData || null);
  }, [ticker, initialAnnualData]);

  const defaultAnnual = useMemo(
    () =>
      precomputedOverview
        ? precomputedOverview.defaultAnnual
        : isAnnualFinancialCompany(quarterData, annualData),
    [precomputedOverview, quarterData, annualData]
  );

  const [incomePeriod, setIncomePeriod] = useState<"quarter" | "annual">(
    defaultAnnual ? "annual" : "quarter"
  );
  const [balancePeriod, setBalancePeriod] = useState<"quarter" | "annual">(
    defaultAnnual ? "annual" : "quarter"
  );

  // Đồng bộ lại mặc định khi đổi mã cổ phiếu
  useEffect(() => {
    const nextMode = precomputedOverview
      ? precomputedOverview.defaultAnnual
        ? "annual"
        : "quarter"
      : isAnnualFinancialCompany(initialQuarterData, initialAnnualData)
        ? "annual"
        : "quarter";
    setIncomePeriod(nextMode);
    setBalancePeriod(nextMode);
  }, [ticker, precomputedOverview, initialQuarterData, initialAnnualData]);

  const fetchAbortByPeriodRef = React.useRef<{
    quarter: AbortController | null;
    annual: AbortController | null;
  }>({ quarter: null, annual: null });

  useEffect(() => {
    setLoadingPeriods({ quarter: false, annual: false });
    return () => {
      fetchAbortByPeriodRef.current.quarter?.abort();
      fetchAbortByPeriodRef.current.annual?.abort();
    };
  }, [ticker]);

  // Fallback client fetch nếu thiếu dữ liệu kỳ đang chọn (tách controller riêng từng kỳ để không tự hủy chéo giữa 2 card)
  const ensurePeriodData = (period: "quarter" | "annual") => {
    if (precomputedOverview) {
      const hasPre =
        period === "quarter"
          ? Boolean(precomputedOverview.incomeQuarter || precomputedOverview.balanceQuarter)
          : Boolean(precomputedOverview.incomeAnnual || precomputedOverview.balanceAnnual);
      if (hasPre) return;
    }
    const cached = period === "quarter" ? quarterData : annualData;
    if (cached && cached.fiscalDates && cached.fiscalDates.length > 0) return;

    fetchAbortByPeriodRef.current[period]?.abort();
    const controller = new AbortController();
    fetchAbortByPeriodRef.current[period] = controller;

    setLoadingPeriods((prev) => ({ ...prev, [period]: true }));
    fetch(`/api/financials/${encodeURIComponent(ticker)}?period=${period}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data && Array.isArray(data.fiscalDates) && data.fiscalDates.length > 0) {
          if (period === "quarter") setQuarterData(data);
          else setAnnualData(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingPeriods((prev) => ({ ...prev, [period]: false }));
        }
      });
  };

  const handleIncomeModeChange = (mode: "quarter" | "annual") => {
    setIncomePeriod(mode);
    ensurePeriodData(mode);
  };

  const handleBalanceModeChange = (mode: "quarter" | "annual") => {
    setBalancePeriod(mode);
    ensurePeriodData(mode);
  };

  const incomeDataset = useMemo(() => {
    if (precomputedOverview) {
      const pre =
        incomePeriod === "quarter"
          ? precomputedOverview.incomeQuarter
          : precomputedOverview.incomeAnnual;
      if (pre) return pre;
    }
    return buildIncomeOverviewDataset(
      incomePeriod === "quarter" ? quarterData : annualData,
      incomePeriod
    );
  }, [precomputedOverview, quarterData, annualData, incomePeriod]);

  const balanceDataset = useMemo(() => {
    if (precomputedOverview) {
      const pre =
        balancePeriod === "quarter"
          ? precomputedOverview.balanceQuarter
          : precomputedOverview.balanceAnnual;
      if (pre) return pre;
    }
    return buildBalanceOverviewDataset(
      balancePeriod === "quarter" ? quarterData : annualData,
      balancePeriod
    );
  }, [precomputedOverview, quarterData, annualData, balancePeriod]);

  const hasQuarter = Boolean(
    precomputedOverview?.hasQuarter || (quarterData && quarterData.fiscalDates?.length > 0)
  );
  const hasAnnual = Boolean(
    precomputedOverview?.hasAnnual || (annualData && annualData.fiscalDates?.length > 0)
  );

  // Nếu hoàn toàn không có cả 2 dataset thì ẩn gọn
  if (!incomeDataset && !balanceDataset && !loadingPeriods.quarter && !loadingPeriods.annual) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
      <FinancialSummaryCard
        title="Kết quả kinh doanh"
        icon="income"
        dataset={incomeDataset}
        periodMode={incomePeriod}
        onChangePeriodMode={handleIncomeModeChange}
        hasQuarter={hasQuarter}
        hasAnnual={hasAnnual}
        loading={loadingPeriods[incomePeriod]}
        bar1Color="#3b82f6"
        bar2Color="#64748b"
        ctaLabel="Xem báo cáo đầy đủ"
        onCtaClick={
          onViewFullReport
            ? () => onViewFullReport("kqkd", incomePeriod)
            : undefined
        }
      />

      <FinancialSummaryCard
        title="Tài sản & Nguồn vốn"
        icon="balance"
        dataset={balanceDataset}
        periodMode={balancePeriod}
        onChangePeriodMode={handleBalanceModeChange}
        hasQuarter={hasQuarter}
        hasAnnual={hasAnnual}
        loading={loadingPeriods[balancePeriod]}
        bar1Color="#10b981"
        bar2Color="#6366f1"
        ctaLabel="Xem bảng cân đối đầy đủ"
        onCtaClick={
          onViewFullReport
            ? () => onViewFullReport("cdkt", balancePeriod)
            : undefined
        }
      />
    </div>
  );
}
