'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  SEAFOOD_STOCKS,
  WEEKLY_MATERIAL_PRICES,
  VASEP_SECTOR_STATS,
  type SeafoodStockIntel,
  type RawMaterialWeeklyPrice,
  type VasepMarketData,
} from '@/lib/thuy-san-data';
import type {
  LiveSeafoodBundle,
  SeafoodMacroOverview,
  SeafoodCustomsMonthlyPoint,
  SeafoodFeedCommodity,
  SeafoodFreightSnapshot,
  VasepReferenceMeta,
} from '@/lib/thuy-san-server';
import { cn } from '@/lib/utils';
import { ChartWatermark } from '@/components/ChartWatermark';
import { ChartDownloadButton } from '@/components/ChartDownloadButton';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Fish,
  Anchor,
  Search,
  Filter,
  BarChart3,
  Calendar,
  Layers,
  ShieldCheck,
  Building2,
  ChevronRight,
  ExternalLink,
  Sparkles,
  ArrowUpRight,
  Globe2,
  CheckCircle2,
  AlertTriangle,
  Scale,
  DollarSign,
  Maximize2,
  Ship,
  FileText,
  Activity,
  Download,
  RefreshCw,
  Wheat,
} from 'lucide-react';

type SeafoodTabId = 'STOCKS' | 'PRICES' | 'EXPORTS' | 'LOGISTICS';
type PriceGroupFilter = 'ALL' | 'PANGASIUS_CLAM' | 'SHRIMP';

const SEAFOOD_TAB_PARAM_TO_ID: Record<string, SeafoodTabId> = {
  stocks: 'STOCKS',
  prices: 'PRICES',
  exports: 'EXPORTS',
  logistics: 'LOGISTICS',
};

const SEAFOOD_TAB_ID_TO_PARAM: Record<SeafoodTabId, string> = {
  STOCKS: 'stocks',
  PRICES: 'prices',
  EXPORTS: 'exports',
  LOGISTICS: 'logistics',
};

const DEFAULT_MACRO_OVERVIEW: SeafoodMacroOverview = {
  periodLabel: '11T/2026',
  monthLabel: 'Tháng 11',
  totalExportBillionUSD: 11.5,
  growthYtdYoY: 11.7,
  latestMonthExportBillionUSD: 1.1,
  latestMonthGrowthYoY: 13.2,
  pangasiusYtdBillionUSD: 2.19,
  pangasiusYtdGrowthYoY: 10.5,
  pangasiusMonthGrowthYoY: 14.5,
  shrimpYtdBillionUSD: 4.61,
  shrimpYtdGrowthYoY: 8.0,
  shrimpMonthGrowthYoY: 0.5,
};

function formatSignedPct(val: number): string {
  return `${val > 0 ? `+${val}` : val}%`;
}

function formatPriceK(val: number): string {
  return `${val.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}k`;
}

function formatPeSub(stock: SeafoodStockIntel): string {
  if (stock.ktplRate != null && stock.ktplRate > 0) {
    return `BC ${stock.pe}x · KTPL ${stock.ktplRate}%`;
  }
  if (stock.ktplRate === 0) {
    return `BC ${stock.pe}x · KTPL 0%`;
  }
  return `P/B ${stock.pb}x`;
}

function formatCommodityPrice(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: val < 10 ? 2 : 1,
    maximumFractionDigits: val < 10 ? 2 : 2,
  });
}

function formatPctBadge(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function formatIsoDateVN(raw?: string | null): string {
  if (!raw) return '';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : raw;
}

function escapeCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ThuySanDashboardProps {
  initialBundle?: LiveSeafoodBundle;
  stocks?: SeafoodStockIntel[];
  weeklyPrices?: RawMaterialWeeklyPrice[];
  sectorStats?: VasepMarketData[];
  macroOverview?: SeafoodMacroOverview;
  latestPeriodLabel?: string;
  priceUpdatedLabel?: string;
  bctcSourceLabel?: string;
}

export function ThuySanDashboard({
  initialBundle,
  stocks: propStocks,
  weeklyPrices: propWeeklyPrices,
  sectorStats: propSectorStats,
  macroOverview: propMacroOverview,
  latestPeriodLabel: propLatestPeriodLabel,
  priceUpdatedLabel: propPriceUpdatedLabel,
  bctcSourceLabel: propBctcSourceLabel,
}: ThuySanDashboardProps) {
  const hasHydratedProps = Boolean(initialBundle || (propStocks && propStocks.length > 0));
  const searchParams = useSearchParams();
  const urlTabParam = (searchParams.get('tab') || '').toLowerCase();

  // Dynamic bundle states (loaded from authenticated /api/thuy-san)
  const [stocks, setStocks] = useState<SeafoodStockIntel[]>(
    initialBundle?.stocks ?? propStocks ?? SEAFOOD_STOCKS,
  );
  const [weeklyPrices, setWeeklyPrices] = useState<RawMaterialWeeklyPrice[]>(
    initialBundle?.weeklyPrices ?? propWeeklyPrices ?? WEEKLY_MATERIAL_PRICES,
  );
  const [sectorStats, setSectorStats] = useState<VasepMarketData[]>(
    initialBundle?.sectorStats ?? propSectorStats ?? VASEP_SECTOR_STATS,
  );
  const [macroOverview, setMacroOverview] = useState<SeafoodMacroOverview>(
    initialBundle?.macroOverview ?? propMacroOverview ?? DEFAULT_MACRO_OVERVIEW,
  );
  const [customsMonthly, setCustomsMonthly] = useState<SeafoodCustomsMonthlyPoint[]>(
    initialBundle?.customsMonthly ?? [],
  );
  const [feedCommodities, setFeedCommodities] = useState<SeafoodFeedCommodity[]>(
    initialBundle?.feedCommodities ?? [],
  );
  const [wciFreight, setWciFreight] = useState<SeafoodFreightSnapshot | null>(
    initialBundle?.wciFreight ?? null,
  );
  const [vasepMeta, setVasepMeta] = useState<VasepReferenceMeta | null>(
    initialBundle?.vasepMeta ?? null,
  );
  const [latestPeriodLabel, setLatestPeriodLabel] = useState<string>(
    initialBundle?.latestPeriodLabel ?? propLatestPeriodLabel ?? 'Q3/2026',
  );
  const [priceUpdatedLabel, setPriceUpdatedLabel] = useState<string>(
    initialBundle?.priceUpdatedLabel ?? propPriceUpdatedLabel ?? 'Thị giá đồng bộ mới nhất',
  );
  const [bctcSourceLabel, setBctcSourceLabel] = useState<string>(
    initialBundle?.bctcSourceLabel ?? propBctcSourceLabel ?? 'BCTC & Hải quan VN',
  );

  // Loading & Error states
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(!hasHydratedProps);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Main Tab State synced with ?tab=
  const [activeTab, setActiveTab] = useState<SeafoodTabId>(
    () => SEAFOOD_TAB_PARAM_TO_ID[urlTabParam] || 'STOCKS',
  );

  useEffect(() => {
    const mapped = SEAFOOD_TAB_PARAM_TO_ID[urlTabParam];
    if (mapped) setActiveTab(mapped);
  }, [urlTabParam]);

  const handleSelectTab = useCallback((nextTab: SeafoodTabId) => {
    setActiveTab(nextTab);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextTab === 'STOCKS') {
      url.searchParams.delete('tab');
    } else {
      url.searchParams.set('tab', SEAFOOD_TAB_ID_TO_PARAM[nextTab]);
    }
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);

  // Chart group filter + export refs
  const [priceGroupFilter, setPriceGroupFilter] = useState<PriceGroupFilter>('ALL');
  const priceChartRef = useRef<HTMLDivElement>(null);
  const customsChartRef = useRef<HTMLDivElement>(null);

  // Stock Filter State
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedExchange, setSelectedExchange] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [ratingFilter, setRatingFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<'marketCap' | 'profitGrowthYoY' | 'pe' | 'revenueEst'>('profitGrowthYoY');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Selected Stock for Detail Inspection Card
  const [selectedStock, setSelectedStock] = useState<SeafoodStockIntel | null>(
    (initialBundle?.stocks ?? propStocks ?? SEAFOOD_STOCKS)[0] ?? null,
  );

  // Head-to-Head Compare State
  const [compareStock1, setCompareStock1] = useState<string>('FMC');
  const [compareStock2, setCompareStock2] = useState<string>('VHC');

  const fetchSeafoodBundle = useCallback(async (isManual = false) => {
    setLoadError(null);
    if (isManual) {
      setIsRefreshing(true);
    } else {
      setIsInitialLoading(true);
    }
    try {
      const res = await fetch('/api/thuy-san', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `Máy chủ trả về mã lỗi ${res.status}`);
      }
      if (Array.isArray(json.stocks) && json.stocks.length > 0) {
        setStocks(json.stocks);
        setSelectedStock((prev) =>
          prev
            ? json.stocks.find((s: SeafoodStockIntel) => s.ticker === prev.ticker) ?? json.stocks[0]
            : json.stocks[0],
        );
      }
      if (Array.isArray(json.weeklyPrices) && json.weeklyPrices.length > 0) {
        setWeeklyPrices(json.weeklyPrices);
      }
      if (Array.isArray(json.sectorStats) && json.sectorStats.length > 0) {
        setSectorStats(json.sectorStats);
      }
      if (json.macroOverview) setMacroOverview(json.macroOverview);
      if (Array.isArray(json.customsMonthly)) setCustomsMonthly(json.customsMonthly);
      if (Array.isArray(json.feedCommodities)) setFeedCommodities(json.feedCommodities);
      if (json.wciFreight !== undefined) setWciFreight(json.wciFreight);
      if (json.vasepMeta) setVasepMeta(json.vasepMeta);
      if (json.latestPeriodLabel) setLatestPeriodLabel(json.latestPeriodLabel);
      if (json.priceUpdatedLabel) setPriceUpdatedLabel(json.priceUpdatedLabel);
      if (json.bctcSourceLabel) setBctcSourceLabel(json.bctcSourceLabel);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (hasHydratedProps) return;
    fetchSeafoodBundle(false);
  }, [hasHydratedProps, fetchSeafoodBundle]);

  const resetFilters = useCallback(() => {
    setSelectedCategory('ALL');
    setSelectedExchange('ALL');
    setSearchQuery('');
    setRatingFilter('ALL');
  }, []);

  // Latest week info
  const latestWeek = weeklyPrices[0] ?? WEEKLY_MATERIAL_PRICES[0];
  const latestWeekShortDate = useMemo(() => {
    const parts = (latestWeek?.dateFormatted || '').split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : 'Mới nhất';
  }, [latestWeek]);

  // Dynamic top gainers & decliners from live stocks
  const bctcHighlight = useMemo(() => {
    const sorted = [...stocks].sort(
      (a, b) => b.q3Forecast.profitGrowthYoY - a.q3Forecast.profitGrowthYoY,
    );
    const gainers = sorted.slice(0, 2);
    const nextGainers = sorted.slice(2, 4);
    const decliners = [...sorted].reverse().slice(0, 2);
    return { gainers, nextGainers, decliners };
  }, [stocks]);

  // Filtered Stocks Memo
  const filteredStocks = useMemo(() => {
    return stocks
      .filter((stock) => {
        if (selectedCategory !== 'ALL' && stock.category !== selectedCategory) return false;
        if (selectedExchange !== 'ALL' && stock.exchange !== selectedExchange) return false;
        if (ratingFilter !== 'ALL' && stock.q3Forecast.rating !== ratingFilter) return false;
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase();
          const matchTicker = stock.ticker.toLowerCase().includes(query);
          const matchName = stock.name.toLowerCase().includes(query);
          const matchProduct = stock.mainProducts.some((p) => p.toLowerCase().includes(query));
          if (!matchTicker && !matchName && !matchProduct) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortField === 'pe') {
          const peA = a.peAdjusted || a.pe || 0;
          const peB = b.peAdjusted || b.pe || 0;
          const validA = peA > 0;
          const validB = peB > 0;
          if (validA && !validB) return -1;
          if (!validA && validB) return 1;
          if (!validA && !validB) return 0;
          return sortOrder === 'desc' ? peB - peA : peA - peB;
        }
        let valA: number;
        let valB: number;
        if (sortField === 'profitGrowthYoY') {
          valA = a.q3Forecast.profitGrowthYoY;
          valB = b.q3Forecast.profitGrowthYoY;
        } else if (sortField === 'marketCap') {
          valA = a.marketCap;
          valB = b.marketCap;
        } else {
          valA = a.q3Forecast.revenueEst;
          valB = b.q3Forecast.revenueEst;
        }
        return sortOrder === 'desc' ? valB - valA : valA - valB;
      });
  }, [stocks, selectedCategory, selectedExchange, ratingFilter, searchQuery, sortField, sortOrder]);

  // Chart data for Price Trends (Reverse to show chronological order)
  const priceChartData = useMemo(() => {
    return [...weeklyPrices].reverse().map((item) => ({
      date: item.period.split('–')[0].trim(),
      'Cá tra (0.7-1kg)': item.pangasius_white_meat,
      'Cá tra giống': item.pangasius_fingerling,
      'Tôm thẻ 50 con': item.white_shrimp_50,
      'Tôm thẻ 100 con': item.white_shrimp_100,
      'Tôm sú 30 con': item.black_tiger_shrimp_30,
      'Nghêu / Hàu': item.clam_mussel,
    }));
  }, [weeklyPrices]);

  const exportStocksCsv = useCallback(() => {
    if (filteredStocks.length === 0) return;
    downloadCsvFile(
      `thuy-san-${stocks.length}-co-phieu-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã CP',
        'Sàn',
        'Tên doanh nghiệp',
        'Phân ngành',
        'Thị giá (nghìn đ)',
        'Vốn hóa (Tỷ)',
        'P/E báo cáo',
        'KTPL (%)',
        'P/E thực tế',
        'P/B',
        'Cổ tức (%)',
        'Biên gộp (%)',
        'Tự chủ vùng nuôi',
        `Doanh thu ${latestPeriodLabel} (Tỷ)`,
        'DT YoY (%)',
        `LNST ${latestPeriodLabel} (Tỷ)`,
        'LNST YoY (%)',
        'Đánh giá',
      ],
      filteredStocks.map((s) => [
        s.ticker,
        s.exchange,
        s.name,
        s.category,
        s.currentPrice,
        s.marketCap,
        s.pe,
        s.ktplRate ?? '',
        s.peAdjusted ?? s.pe,
        s.pb,
        s.dividendYield ?? 0,
        s.grossMarginPct ?? '',
        s.farmingAutonomy.rate,
        s.q3Forecast.revenueEst,
        s.q3Forecast.revenueGrowthYoY,
        s.q3Forecast.profitEst,
        s.q3Forecast.profitGrowthYoY,
        s.q3Forecast.rating,
      ]),
    );
  }, [filteredStocks, stocks.length, latestPeriodLabel]);

  const exportWeeklyPricesCsv = useCallback(() => {
    if (weeklyPrices.length === 0) return;
    downloadCsvFile(
      `thuy-san-gia-nguyen-lieu-tuan-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Tuần báo cáo',
        'Ngày cập nhật',
        'Khu vực',
        'Cá tra thịt trắng (đ/kg)',
        'Biến động WoW (đ/kg)',
        'Cá tra giống (đ/kg)',
        'Tôm thẻ 100 con (đ/kg)',
        'Tôm thẻ 50 con (đ/kg)',
        'Tôm thẻ 30 con (đ/kg)',
        'Tôm sú 30 con (đ/kg)',
        'Nghêu / Hàu (đ/kg)',
        'Cá diêu hồng (đ/kg)',
      ],
      weeklyPrices.map((w) => [
        w.period,
        w.dateFormatted,
        w.region,
        w.pangasius_white_meat,
        w.pangasius_change_wow,
        w.pangasius_fingerling,
        w.white_shrimp_100,
        w.white_shrimp_50,
        w.white_shrimp_30,
        w.black_tiger_shrimp_30,
        w.clam_mussel,
        w.tilapia,
      ]),
    );
  }, [weeklyPrices]);

  // Comparison Stock 1 & 2 Objects
  const comp1 = useMemo(() => stocks.find((s) => s.ticker === compareStock1) || stocks[0], [stocks, compareStock1]);
  const comp2 = useMemo(() => stocks.find((s) => s.ticker === compareStock2) || stocks[1], [stocks, compareStock2]);

  if (isInitialLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-white/10 bg-[#141721] animate-pulse" />
          ))}
        </div>
        <div className="h-12 rounded-xl border border-white/10 bg-[#141721] animate-pulse" />
        <div className="h-[460px] rounded-xl border border-white/10 bg-[#141721] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-rose-400" />
            <span>
              <strong>Không thể tải dữ liệu mới nhất:</strong> {loadError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => fetchSeafoodBundle(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 border border-rose-400/40 px-3 py-1 font-bold text-rose-100 hover:bg-rose-500/30 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('size-3', isRefreshing && 'animate-spin')} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* 1. TOP KPI STRIP - METRICS CỐT LÕI TỪ HẢI QUAN VN, VASEP & BCTC ĐỒNG BỘ */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Xuất Khẩu Thủy Sản {macroOverview.periodLabel}</span>
            <span className="flex items-center text-emerald-400 font-semibold text-[11px]">
              <TrendingUp className="size-3 mr-0.5" /> {formatSignedPct(macroOverview.growthYtdYoY)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black text-white">
              {macroOverview.totalExportBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-slate-400">tỷ USD</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate">
            {macroOverview.monthLabel} ước đạt{' '}
            {macroOverview.latestMonthExportBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD (
            {formatSignedPct(macroOverview.latestMonthGrowthYoY)} YoY)
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Cá Tra ({macroOverview.pangasiusYtdBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} tỷ USD)
            </span>
            <span className="flex items-center text-emerald-400 font-semibold text-[11px]">
              <TrendingUp className="size-3 mr-0.5" /> {formatSignedPct(macroOverview.pangasiusYtdGrowthYoY)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black text-cyan-400">
              {macroOverview.monthLabel} {formatSignedPct(macroOverview.pangasiusMonthGrowthYoY)}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate">
            Trung Quốc-HK +28.6% | ASEAN +21.3%
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tôm Xuất Khẩu {macroOverview.periodLabel}</span>
            <span className="flex items-center text-emerald-400 font-semibold text-[11px]">
              <TrendingUp className="size-3 mr-0.5" /> {formatSignedPct(macroOverview.shrimpYtdGrowthYoY)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black text-emerald-400">
              {macroOverview.shrimpYtdBillionUSD.toLocaleString('vi-VN', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-slate-400">tỷ USD</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate">
            {macroOverview.monthLabel} {formatSignedPct(macroOverview.shrimpMonthGrowthYoY)} do thuế POR20 Mỹ &amp; cạnh tranh giá
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#141721] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Giá Cá Tra Nguyên Liệu</span>
            <span
              className={cn(
                'flex items-center font-semibold text-[11px]',
                latestWeek.pangasius_change_wow > 0
                  ? 'text-amber-400'
                  : latestWeek.pangasius_change_wow < 0
                    ? 'text-rose-400'
                    : 'text-slate-400',
              )}
            >
              {latestWeek.pangasius_change_wow > 0 && <TrendingUp className="size-3 mr-0.5" />}
              {latestWeek.pangasius_change_wow < 0 && <TrendingDown className="size-3 mr-0.5" />}
              {latestWeek.pangasius_change_wow > 0
                ? `+${latestWeek.pangasius_change_wow.toLocaleString('vi-VN')} đ`
                : latestWeek.pangasius_change_wow < 0
                  ? `${latestWeek.pangasius_change_wow.toLocaleString('vi-VN')} đ`
                  : 'Đi ngang'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black text-amber-400">
              {(latestWeek.pangasius_white_meat / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}k
            </span>
            <span className="text-xs text-slate-400">đ/kg</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate">
            Tuần {latestWeekShortDate} | Cá giống {(latestWeek.pangasius_fingerling / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}k đ/kg
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>BCTC Hợp Nhất {latestPeriodLabel}</span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">FULL</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-base font-black text-emerald-400 truncate">
              {bctcHighlight.gainers
                .map((s) => `${s.ticker} ${formatSignedPct(Math.round(s.q3Forecast.profitGrowthYoY))}`)
                .join(' • ')}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-300 truncate">
            {bctcHighlight.nextGainers
              .map((s) => `${s.ticker} ${formatSignedPct(Math.round(s.q3Forecast.profitGrowthYoY))}`)
              .join(' • ')}{' '}
            |{' '}
            {bctcHighlight.decliners
              .map((s) => `${s.ticker} ${formatSignedPct(Math.round(s.q3Forecast.profitGrowthYoY))}`)
              .join(' • ')}
          </div>
        </div>
      </div>

      {/* 2. SUB-NAVIGATION TABS */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSelectTab('STOCKS')}
            className={cn(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer',
              activeTab === 'STOCKS'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            )}
          >
            <Scale className="size-4" />
            <span>So Sánh {stocks.length} Cổ Phiếu Thủy Sản</span>
            <span className={cn(
              'ml-1 rounded px-1.5 py-0.2 text-[10px] font-bold',
              activeTab === 'STOCKS' ? 'bg-slate-950/20 text-slate-950' : 'bg-white/10 text-emerald-400'
            )}>
              {stocks.length} Mã
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('PRICES')}
            className={cn(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer',
              activeTab === 'PRICES'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            )}
          >
            <Calendar className="size-4" />
            <span>Bảng Giá Nguyên Liệu Hàng Tuần</span>
            <span
              className={cn(
                'ml-1 rounded px-1.5 py-0.2 text-[10px] font-bold',
                activeTab === 'PRICES'
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-amber-400/20 text-amber-300',
              )}
            >
              {latestWeekShortDate}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('EXPORTS')}
            className={cn(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer',
              activeTab === 'EXPORTS'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            )}
          >
            <Globe2 className="size-4" />
            <span>Kim Ngạch Xuất Khẩu Thị Trường</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('LOGISTICS')}
            className={cn(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer',
              activeTab === 'LOGISTICS'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            )}
          >
            <Ship className="size-4" />
            <span>Cước Tàu &amp; Thuế POR/CVD/IUU</span>
          </button>
        </div>

        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{bctcSourceLabel} | {priceUpdatedLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchSeafoodBundle(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141721] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
            title="Làm mới dữ liệu thủy sản từ máy chủ"
          >
            <RefreshCw className={cn('size-3 text-emerald-400', isRefreshing && 'animate-spin')} />
            <span>{isRefreshing ? 'Đang tải...' : 'Làm mới'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: SO SÁNH CỔ PHIẾU THỦY SẢN                               */}
      {/* ============================================================== */}
      {activeTab === 'STOCKS' && (
        <div className="space-y-6">
          {/* Controls Bar: Category Filter, Search & Sorting */}
          <div className="rounded-xl border border-white/10 bg-[#141721] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-400 mr-1 flex items-center gap-1">
                  <Filter className="size-3.5" /> Ngành:
                </span>
                {[
                  { id: 'ALL', label: `Tất cả (${stocks.length} mã)` },
                  { id: 'Cá tra', label: 'Cá tra (VHC, ANV, ACL, IDI, AAM, CCA)' },
                  { id: 'Tôm', label: 'Tôm (FMC, CMX, MPC, CAT)' },
                  { id: 'Nghêu & Nhuyễn thể', label: 'Nghêu (ABT)' },
                  { id: 'Surimi & Bột cá', label: 'Surimi & Bột cá (KHS)' },
                  { id: 'Thủy sản Đa ngành', label: 'Đa ngành (SEA, SJ1)' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      selectedCategory === cat.id
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Sàn Niêm Yết */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400 font-semibold">Sàn:</span>
                {['ALL', 'HOSE', 'HNX', 'UPCoM'].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setSelectedExchange(ex)}
                    className={cn(
                      'rounded px-2.5 py-1 text-xs font-semibold cursor-pointer',
                      selectedExchange === ex
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        : 'text-slate-400 hover:text-white'
                    )}
                  >
                    {ex === 'ALL' ? 'Tất cả' : ex}
                  </button>
                ))}
              </div>
            </div>

            {/* Row 2: Search, Rating Filter & Sort */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/5">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm mã cổ phiếu (VHC, FMC, SEA, SJ1, ABT...) hoặc sản phẩm..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0c0e14] py-1.5 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Đánh giá KQKD Filter */}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400">Đánh giá {latestPeriodLabel}:</span>
                  <select
                    value={ratingFilter}
                    onChange={(e) => setRatingFilter(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="ALL">Tất cả xếp hạng</option>
                    <option value="TĂNG TRƯỞNG MẠNH">TĂNG TRƯỞNG MẠNH</option>
                    <option value="TĂNG TRƯỞNG TÍCH CỰC">TĂNG TRƯỞNG TÍCH CỰC</option>
                    <option value="KHẢ QUAN">KHẢ QUAN</option>
                    <option value="ĐI NGANG">ĐI NGANG</option>
                    <option value="THẬN TRỌNG">THẬN TRỌNG</option>
                  </select>
                </div>

                {/* Sắp xếp */}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400">Sắp xếp:</span>
                  <select
                    value={sortField}
                    onChange={(e) => setSortField(e.target.value as any)}
                    className="rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="profitGrowthYoY">Tăng trưởng LN {latestPeriodLabel} (%)</option>
                    <option value="marketCap">Vốn hóa thị trường</option>
                    <option value="revenueEst">Doanh thu {latestPeriodLabel}</option>
                    <option value="pe">P/E thực tế (trừ KTPL)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
                    className="rounded border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    {sortOrder === 'desc' ? '↓ Giảm dần' : '↑ Tăng dần'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Comparison Selector (Head-to-head) */}
          <div className="rounded-xl border border-white/10 bg-gradient-to-r from-emerald-950/20 via-[#141721] to-cyan-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Scale className="size-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">So Sánh Đối Đầu Nhanh 2 Cổ Phiếu Thủy Sản</h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={compareStock1}
                  onChange={(e) => setCompareStock1(e.target.value)}
                  className="rounded border border-emerald-500/30 bg-[#0c0e14] px-2 py-1 font-bold text-emerald-400"
                >
                  {stocks.map((s) => (
                    <option key={s.ticker} value={s.ticker}>
                      {s.ticker} - {s.name}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400 font-bold">VS</span>
                <select
                  value={compareStock2}
                  onChange={(e) => setCompareStock2(e.target.value)}
                  className="rounded border border-cyan-500/30 bg-[#0c0e14] px-2 py-1 font-bold text-cyan-400"
                >
                  {stocks.map((s) => (
                    <option key={s.ticker} value={s.ticker}>
                      {s.ticker} - {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Comparison Side-by-side Table */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {([
                { comp: comp1, accent: 'emerald' as const },
                { comp: comp2, accent: 'cyan' as const },
              ]).map(({ comp, accent }) => {
                const periodLbl = comp.q3Forecast.periodLabel || latestPeriodLabel;
                return (
                  <div
                    key={comp.ticker}
                    className={cn(
                      'rounded-lg border bg-[#0e1118] p-3.5 space-y-2.5',
                      accent === 'emerald' ? 'border-emerald-500/30' : 'border-cyan-500/30',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/stock/${comp.ticker}`}
                        prefetch={false}
                        className="flex items-center gap-2 group"
                      >
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 text-xs font-black',
                            accent === 'emerald'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-cyan-500/20 text-cyan-400',
                          )}
                        >
                          {comp.ticker}
                        </span>
                        <span className="text-xs text-slate-300 font-semibold group-hover:text-white transition-colors">
                          {comp.name} ({comp.exchange})
                        </span>
                      </Link>
                      <span
                        className={cn(
                          'text-xs font-bold shrink-0',
                          comp.q3Forecast.profitGrowthYoY >= 0
                            ? accent === 'emerald'
                              ? 'text-emerald-400'
                              : 'text-cyan-400'
                            : 'text-rose-400',
                        )}
                      >
                        {comp.q3Forecast.rating}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center text-xs pt-1 border-t border-white/5">
                      <div className="rounded bg-white/5 p-1.5">
                        <div className="text-[10px] text-slate-400">DT {periodLbl}</div>
                        <div className="font-bold text-white">
                          {comp.q3Forecast.revenueEst.toLocaleString('vi-VN')} tỷ
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatSignedPct(comp.q3Forecast.revenueGrowthYoY)}
                        </div>
                      </div>
                      <div
                        className={cn(
                          'rounded p-1.5 border',
                          comp.q3Forecast.profitGrowthYoY >= 0
                            ? accent === 'emerald'
                              ? 'bg-emerald-500/10 border-emerald-500/20'
                              : 'bg-cyan-500/10 border-cyan-500/20'
                            : 'bg-rose-500/10 border-rose-500/20',
                        )}
                      >
                        <div
                          className={cn(
                            'text-[10px]',
                            comp.q3Forecast.profitGrowthYoY >= 0
                              ? accent === 'emerald'
                                ? 'text-emerald-300'
                                : 'text-cyan-300'
                              : 'text-rose-300',
                          )}
                        >
                          LNST {periodLbl}
                        </div>
                        <div
                          className={cn(
                            'font-bold',
                            comp.q3Forecast.profitGrowthYoY >= 0
                              ? accent === 'emerald'
                                ? 'text-emerald-400'
                                : 'text-cyan-400'
                              : 'text-rose-400',
                          )}
                        >
                          {comp.q3Forecast.profitEst.toLocaleString('vi-VN')} tỷ
                        </div>
                        <div className="text-[10px] text-slate-300">
                          {formatSignedPct(comp.q3Forecast.profitGrowthYoY)}
                        </div>
                      </div>
                      <div className="rounded bg-white/5 p-1.5">
                        <div className="text-[10px] text-slate-400">P/E Thực tế</div>
                        <div className="font-bold text-amber-300">{comp.peAdjusted ?? comp.pe}x</div>
                        <div className="text-[9px] text-slate-400">
                          {comp.ktplRate != null ? `KTPL ${comp.ktplRate}%` : `BC ${comp.pe}x`}
                        </div>
                      </div>
                      <div className="rounded bg-white/5 p-1.5">
                        <div className="text-[10px] text-slate-400">Biên gộp</div>
                        <div className="font-bold text-cyan-300">
                          {comp.grossMarginPct != null ? `${comp.grossMarginPct}%` : '—'}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {comp.farmingAutonomy.rate}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-slate-300">
                      <strong className="text-slate-400">Thị trường chủ lực:</strong>{' '}
                      {comp.keyMarkets.map((m) => `${m.market} (${m.share}%)`).join(', ')}
                    </div>
                    <div className="text-xs text-slate-400 italic">
                      &ldquo;{comp.q3Forecast.vasepSignal}&rdquo;
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Master Table of Seafood Stocks */}
          <div className="rounded-xl border border-white/10 bg-[#141721] overflow-hidden shadow-xl">
            <div className="p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="size-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  Bảng So Sánh Chỉ Số Chi Tiết {stocks.length} Doanh Nghiệp Thủy Sản ({filteredStocks.length} mã phù hợp)
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 hidden sm:inline">
                  Nhấp vào từng hàng để xem phân tích chi tiết
                </span>
                <button
                  type="button"
                  onClick={exportStocksCsv}
                  disabled={filteredStocks.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
                  title="Xuất bảng cổ phiếu thủy sản đang lọc ra file CSV"
                >
                  <Download className="size-3.5 text-emerald-400" />
                  <span>Xuất CSV</span>
                </button>
              </div>
            </div>

            {filteredStocks.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-300">
                  Không tìm thấy cổ phiếu thủy sản nào khớp bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  <span>Đặt lại bộ lọc</span>
                </button>
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-white/5 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3">Mã CP</th>
                    <th className="py-3 px-3">Phân Ngành</th>
                    <th className="py-3 px-3">Thị Trường Cốt Lõi</th>
                    <th className="py-3 px-3">Tự Chủ Vùng Nuôi</th>
                    <th className="py-3 px-3 text-right" title="P/E thực tế đã điều chỉnh trừ Quỹ Khen thưởng Phúc lợi">
                      Giá / P/E Thực
                    </th>
                    <th className="py-3 px-3 text-right">Vốn Hóa / Cổ Tức</th>
                    <th className="py-3 px-3 text-right">DT {latestPeriodLabel} / Biên Gộp</th>
                    <th className="py-3 px-3 text-right">LNST {latestPeriodLabel} (YoY)</th>
                    <th className="py-3 px-3 text-center">Đánh Giá</th>
                    <th className="py-3 px-3 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredStocks.map((stock) => {
                    const isSelected = selectedStock?.ticker === stock.ticker;
                    const peReal = stock.peAdjusted ?? stock.pe;
                    return (
                      <tr
                        key={stock.ticker}
                        onClick={() => setSelectedStock(stock)}
                        className={cn(
                          'cursor-pointer transition-colors hover:bg-white/5',
                          isSelected ? 'bg-emerald-500/10' : ''
                        )}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-emerald-400 text-sm">{stock.ticker}</span>
                            <span className="rounded bg-white/10 px-1.5 py-0.2 text-[9px] text-slate-400 font-semibold">
                              {stock.exchange}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[155px]">{stock.name}</div>
                        </td>

                        <td className="py-3 px-3">
                          <span className={cn(
                            'rounded-full px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap',
                            stock.category === 'Cá tra' ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30' :
                            stock.category === 'Tôm' ? 'bg-orange-500/15 text-orange-300 border border-orange-500/30' :
                            stock.category === 'Nghêu & Nhuyễn thể' ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' :
                            stock.category === 'Thủy sản Đa ngành' ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30' :
                            'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                          )}>
                            {stock.category}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-white font-medium truncate max-w-[170px]">
                            {stock.keyMarkets.slice(0, 2).map((m) => `${m.market} (${m.share}%)`).join(', ')}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {stock.keyMarkets[0]?.status} ({stock.keyMarkets[0]?.growthYoY > 0 ? `+${stock.keyMarkets[0]?.growthYoY}%` : `${stock.keyMarkets[0]?.growthYoY}%`})
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-semibold text-cyan-300">{stock.farmingAutonomy.rate}</div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[145px]">
                            {stock.farmingAutonomy.feedSelfSufficient ? '100% tự chủ thức ăn' : 'Thu mua / liên kết ngoài'}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono">
                          <div className="font-bold text-white">
                            {formatPriceK(stock.currentPrice)}{' '}
                            <span className="text-amber-300">· {peReal}x</span>
                          </div>
                          <div className="text-[10px] text-slate-400 font-sans" title={`P/E báo cáo: ${stock.pe}x | P/B: ${stock.pb}x`}>
                            {formatPeSub(stock)}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono">
                          <div className="font-medium text-slate-200">
                            {stock.marketCap.toLocaleString('vi-VN')} tỷ
                          </div>
                          <div className="text-[10px] text-emerald-400/90 font-sans">
                            {stock.dividendYield && stock.dividendYield > 0
                              ? `Cổ tức ${stock.dividendYield}%`
                              : `P/B ${stock.pb}x`}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono">
                          <div className="font-bold text-white">
                            {stock.q3Forecast.revenueEst.toLocaleString('vi-VN')} tỷ
                          </div>
                          <div className="text-[10px] font-sans">
                            <span
                              className={cn(
                                'font-semibold',
                                stock.q3Forecast.revenueGrowthYoY >= 0 ? 'text-emerald-400' : 'text-rose-400',
                              )}
                            >
                              {formatSignedPct(stock.q3Forecast.revenueGrowthYoY)}
                            </span>
                            {stock.grossMarginPct != null && (
                              <span className="text-cyan-300 ml-1">· BG {stock.grossMarginPct}%</span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono">
                          <div className={cn(
                            'font-black text-sm',
                            stock.q3Forecast.profitGrowthYoY >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          )}>
                            {stock.q3Forecast.profitEst.toLocaleString('vi-VN')} tỷ
                          </div>
                          <div className={cn(
                            'text-[10px] font-bold font-sans',
                            stock.q3Forecast.profitGrowthYoY >= 50 ? 'text-emerald-300' :
                            stock.q3Forecast.profitGrowthYoY > 0 ? 'text-teal-300' :
                            stock.q3Forecast.profitGrowthYoY < 0 ? 'text-rose-400' : 'text-slate-400'
                          )}>
                            {formatSignedPct(stock.q3Forecast.profitGrowthYoY)} YoY
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap',
                            stock.q3Forecast.rating === 'TĂNG TRƯỞNG MẠNH' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' :
                            stock.q3Forecast.rating === 'TĂNG TRƯỞNG TÍCH CỰC' ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30' :
                            stock.q3Forecast.rating === 'KHẢ QUAN' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' :
                            stock.q3Forecast.rating === 'THẬN TRỌNG' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                            'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          )}>
                            {stock.q3Forecast.rating}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <Link
                            href={`/stock/${stock.ticker}`}
                            prefetch={false}
                            className="inline-flex items-center gap-1 rounded bg-white/5 hover:bg-emerald-500 hover:text-slate-950 px-2 py-1 text-[10px] font-bold text-slate-300 transition-colors"
                          >
                            <span>BCTC</span>
                            <ArrowUpRight className="size-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>

          {/* Deep-dive Inspection Card for Selected Stock */}
          {selectedStock && (
            <div className="rounded-xl border border-emerald-500/30 bg-[#12151e] p-5 shadow-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 text-slate-950 font-black text-lg shadow-md shadow-emerald-500/20">
                    {selectedStock.ticker}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-white">{selectedStock.name}</h3>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-xs font-bold text-slate-300">
                        {selectedStock.exchange}
                      </span>
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-400">
                        {selectedStock.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Sản phẩm cốt lõi: {selectedStock.mainProducts.join(' • ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <div className="text-xs text-slate-400">
                      Kết Quả Kinh Doanh {selectedStock.q3Forecast.periodLabel || latestPeriodLabel}
                    </div>
                    <div className={cn(
                      'text-sm font-black',
                      selectedStock.q3Forecast.profitGrowthYoY >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    )}>
                      DT: {selectedStock.q3Forecast.revenueEst.toLocaleString('vi-VN')} tỷ | LNST:{' '}
                      {selectedStock.q3Forecast.profitEst.toLocaleString('vi-VN')} tỷ (
                      {formatSignedPct(selectedStock.q3Forecast.profitGrowthYoY)})
                    </div>
                  </div>
                  <Link
                    href={`/stock/${selectedStock.ticker}`}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 shadow-md"
                  >
                    <span>Xem BCTC Full</span>
                    <ExternalLink className="size-3.5" />
                  </Link>
                </div>
              </div>

              {/* 3 Detail Columns */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Col 1: Cơ Cấu Thị Trường & Tự Chủ Ao Nuôi */}
                <div className="rounded-lg border border-white/5 bg-[#0e1017] p-3.5 space-y-3">
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Globe2 className="size-3.5 text-cyan-400" />
                    <span>Cơ Cấu Thị Trường &amp; Vùng Nuôi</span>
                  </div>

                  <div className="space-y-2">
                    {selectedStock.keyMarkets.map((m, idx) => (
                      <div key={idx} className="text-xs">
                        <div className="flex justify-between font-semibold">
                          <span className="text-white">{m.market}</span>
                          <span className={cn(
                            m.status === 'Tăng mạnh' ? 'text-emerald-400 font-bold' :
                            m.status === 'Tăng ổn định' ? 'text-cyan-400' : 'text-slate-400'
                          )}>
                            {m.share}% ({m.growthYoY > 0 ? `+${m.growthYoY}%` : `${m.growthYoY}%`})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 italic">{m.note}</div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-white/5 text-xs">
                    <div className="text-slate-400 font-semibold mb-1">Mức độ tự chủ vùng nuôi:</div>
                    <div className="text-cyan-300 font-bold">{selectedStock.farmingAutonomy.rate} {selectedStock.farmingAutonomy.areaHa ? `(${selectedStock.farmingAutonomy.areaHa} ha)` : ''}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{selectedStock.farmingAutonomy.description}</p>
                  </div>
                </div>

                {/* Col 2: Luận Điểm & Động Lực Kỳ Gần Nhất */}
                <div className="rounded-lg border border-white/5 bg-[#0e1017] p-3.5 space-y-3">
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <TrendingUp className="size-3.5 text-emerald-400" />
                    <span>Động Lực Tăng Trưởng {selectedStock.q3Forecast.periodLabel || latestPeriodLabel}</span>
                  </div>

                  <ul className="space-y-2 text-xs">
                    {selectedStock.q3Forecast.drivers.map((d, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-slate-200">
                        <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{d}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2 border-t border-white/5">
                    <div className="text-xs font-semibold text-rose-300 mb-1 flex items-center gap-1">
                      <AlertTriangle className="size-3" /> Thách thức &amp; Rủi ro:
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-400">
                      {selectedStock.q3Forecast.headwinds.map((h, idx) => (
                        <li key={idx}>• {h}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Col 3: Tín Hiệu Chỉ Báo VASEP & Định Giá */}
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-3">
                  <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="size-3.5 text-emerald-400" />
                    <span>Tín Hiệu Ngành &amp; Định Giá Thực Tế</span>
                  </div>

                  <div className="rounded border border-emerald-500/30 bg-[#0e1017] p-3 text-xs text-emerald-200 leading-relaxed font-medium">
                    &ldquo;{selectedStock.q3Forecast.vasepSignal}&rdquo;
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 font-mono">
                    <div className="rounded bg-black/30 p-2">
                      <div className="text-[10px] text-slate-400 font-sans">P/E Thực Tế (trừ KTPL)</div>
                      <div className="text-sm font-bold text-amber-300">
                        {selectedStock.peAdjusted ?? selectedStock.pe}x
                      </div>
                      <div className="text-[9px] text-slate-400 font-sans">{formatPeSub(selectedStock)}</div>
                    </div>
                    <div className="rounded bg-black/30 p-2">
                      <div className="text-[10px] text-slate-400 font-sans">P/B · Cổ tức tiền</div>
                      <div className="text-sm font-bold text-white">{selectedStock.pb}x</div>
                      <div className="text-[9px] text-emerald-400 font-sans">
                        Cổ tức: {selectedStock.dividendYield ?? 0}%
                      </div>
                    </div>
                    <div className="rounded bg-black/30 p-2">
                      <div className="text-[10px] text-slate-400 font-sans">
                        DT {selectedStock.q2Actual.periodLabel || 'Kỳ trước'}
                      </div>
                      <div className="text-sm font-bold text-white">
                        {selectedStock.q2Actual.revenue.toLocaleString('vi-VN')} tỷ
                      </div>
                    </div>
                    <div className="rounded bg-black/30 p-2">
                      <div className="text-[10px] text-slate-400 font-sans">
                        LNST {selectedStock.q2Actual.periodLabel || 'Kỳ trước'} · Biên gộp
                      </div>
                      <div className="text-sm font-bold text-white">
                        {selectedStock.q2Actual.netProfit.toLocaleString('vi-VN')} tỷ
                        {selectedStock.grossMarginPct != null && (
                          <span className="text-[10px] text-cyan-300 ml-1">({selectedStock.grossMarginPct}%)</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: BẢNG GIÁ NGUYÊN LIỆU HÀNG TUẦN (VASEP & THỨC ĂN)       */}
      {/* ============================================================== */}
      {activeTab === 'PRICES' && (
        <div className="space-y-6">
          {vasepMeta && !vasepMeta.isLive && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200/95">
              <AlertTriangle className="size-4 shrink-0 text-amber-400 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="text-amber-300">Minh bạch mốc dữ liệu giá nguyên liệu VASEP ({vasepMeta.dataAsOf}):</strong>{' '}
                {vasepMeta.sourceNote}
              </p>
            </div>
          )}

          {/* Live Aquaculture Feed Input Commodities (Đậu tương, Khô đậu tương, Ngô, Lúa mì) */}
          {feedCommodities.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#141721] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Wheat className="size-4 text-amber-400" />
                    <span>Giá Nguyên Liệu Thức Ăn Thủy Sản Toàn Cầu (Chiếm 60–70% Giá Vốn Nuôi)</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Đồng bộ 0ms từ kho Hàng Hóa — chỉ báo sớm biến động biên lãi gộp nhóm tự chủ thức ăn &amp; nuôi trồng (ANV, VHC, FMC, MPC)
                  </p>
                </div>
                <Link
                  href="/hang-hoa"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 hover:text-white transition-colors"
                >
                  <span>Xem biểu đồ lịch sử trên Tab Hàng Hóa</span>
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {feedCommodities.map((item) => (
                  <Link
                    key={item.id}
                    href={`/hang-hoa?commodity=${item.id}`}
                    className="rounded-xl border border-white/10 bg-[#0e1118] p-3.5 hover:border-amber-500/40 transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">
                          {item.nameVi}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-mono text-slate-400">
                          {item.exchange}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-lg font-black font-mono text-amber-300">
                          {formatCommodityPrice(item.price)}
                        </span>
                        <span className="text-[10px] text-slate-400">{item.unit}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 border-y border-white/5 py-1.5 text-[10px] font-mono">
                      <div>
                        <span className="text-slate-500 block font-sans">1D</span>
                        <span
                          className={cn(
                            'font-bold',
                            (item.pct1d ?? 0) < 0
                              ? 'text-emerald-400'
                              : (item.pct1d ?? 0) > 0
                                ? 'text-rose-400'
                                : 'text-slate-300',
                          )}
                        >
                          {formatPctBadge(item.pct1d)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">1M</span>
                        <span
                          className={cn(
                            'font-bold',
                            (item.pct1m ?? 0) < 0
                              ? 'text-emerald-400'
                              : (item.pct1m ?? 0) > 0
                                ? 'text-rose-400'
                                : 'text-slate-300',
                          )}
                        >
                          {formatPctBadge(item.pct1m)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">YTD</span>
                        <span
                          className={cn(
                            'font-bold',
                            (item.pctYtd ?? 0) < 0
                              ? 'text-emerald-400'
                              : (item.pctYtd ?? 0) > 0
                                ? 'text-rose-400'
                                : 'text-slate-300',
                          )}
                        >
                          {formatPctBadge(item.pctYtd)}
                        </span>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-400 leading-relaxed line-clamp-2">
                      {item.impactNote}
                    </p>
                  </Link>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">
                * Quy ước màu theo chi phí thức ăn nuôi trồng: Giá nguyên liệu <span className="text-emerald-400 font-semibold">giảm (xanh)</span> giúp hạ giá thành nuôi cá/tôm; giá <span className="text-rose-400 font-semibold">tăng (đỏ)</span> tạo áp lực giá vốn.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-[#141721] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="size-4.5 text-amber-400" />
                  <span>Diễn Biến Giá Nguyên Liệu Thủy Sản Nội Địa Hàng Tuần (VASEP)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Dữ liệu cập nhật từ các Sở NN&amp;PTNT tỉnh Đồng Tháp, An Giang, Cà Mau, Bạc Liêu được VASEP công bố hàng tuần.
                </p>
              </div>
              <span className="rounded bg-amber-400/10 border border-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                Tuần {latestWeek.dateFormatted}: Cá tra thịt trắng {latestWeek.pangasius_white_meat.toLocaleString('vi-VN')} đ/kg | Cá giống {latestWeek.pangasius_fingerling.toLocaleString('vi-VN')} đ/kg
              </span>
            </div>

            {/* Price Group Switcher (tách trục Cá tra/Nghêu khỏi Tôm để thấy rõ biên độ biến động) & PNG Download */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400 font-semibold mr-1">Nhóm hiển thị:</span>
                {(
                  [
                    { id: 'ALL', label: 'Tất cả (6 mặt hàng)' },
                    { id: 'PANGASIUS_CLAM', label: 'Cá tra & Nghêu (25k–60k)' },
                    { id: 'SHRIMP', label: 'Nhóm Tôm thẻ & Tôm sú (85k–165k)' },
                  ] as const
                ).map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setPriceGroupFilter(grp.id)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                      priceGroupFilter === grp.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    {grp.label}
                  </button>
                ))}
              </div>

              <ChartDownloadButton
                targetRef={priceChartRef}
                title="Diễn Biến Giá Nguyên Liệu Thủy Sản Hàng Tuần (VNĐ/kg)"
                subtitle={`Nguồn: VASEP · Cập nhật tuần ${latestWeek.dateFormatted}`}
                fileName={`thuy-san-gia-nguyen-lieu-${new Date().toISOString().slice(0, 10)}`}
                size="xs"
              />
            </div>

            {/* Recharts Price Trends Line Chart */}
            <div ref={priceChartRef} className="relative h-72 w-full pt-2">
              <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={priceChartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#252a36" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={['auto', 'auto']} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f1218', borderColor: '#334155', fontSize: '12px' }}
                    formatter={(val: any) => [`${Number(val).toLocaleString('vi-VN')} đ/kg`]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  {(priceGroupFilter === 'ALL' || priceGroupFilter === 'PANGASIUS_CLAM') && (
                    <>
                      <Line type="monotone" dataKey="Cá tra (0.7-1kg)" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                      <Line type="monotone" dataKey="Cá tra giống" stroke="#818cf8" strokeWidth={2} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="Nghêu / Hàu" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                    </>
                  )}
                  {(priceGroupFilter === 'ALL' || priceGroupFilter === 'SHRIMP') && (
                    <>
                      <Line type="monotone" dataKey="Tôm thẻ 50 con" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="Tôm thẻ 100 con" stroke="#facc15" strokeWidth={1.5} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="Tôm sú 30 con" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Historical Weekly Data Table */}
          <div className="rounded-xl border border-white/10 bg-[#141721] overflow-hidden shadow-xl">
            <div className="p-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Bảng Thống Kê Giá Chi Tiết Theo Tuần (VNĐ/kg)
              </span>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">Đơn vị: Đồng/kg</span>
                <button
                  type="button"
                  onClick={exportWeeklyPricesCsv}
                  disabled={weeklyPrices.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
                  title="Xuất bảng giá nguyên liệu tuần ra file CSV"
                >
                  <Download className="size-3.5 text-amber-400" />
                  <span>Xuất CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-white/5 text-slate-400 uppercase text-[10px]">
                    <th className="py-2.5 px-3">Tuần Báo Cáo</th>
                    <th className="py-2.5 px-3">Ngày Cập Nhật</th>
                    <th className="py-2.5 px-3 text-right">Cá Tra Thịt Trắng</th>
                    <th className="py-2.5 px-3 text-right">Biến Động WoW</th>
                    <th className="py-2.5 px-3 text-right">Cá Tra Giống</th>
                    <th className="py-2.5 px-3 text-right">Tôm Thẻ 100c</th>
                    <th className="py-2.5 px-3 text-right">Tôm Thẻ 50c</th>
                    <th className="py-2.5 px-3 text-right">Tôm Thẻ 30c</th>
                    <th className="py-2.5 px-3 text-right">Tôm Sú 30c</th>
                    <th className="py-2.5 px-3 text-right">Nghêu / Hàu</th>
                    <th className="py-2.5 px-3 text-right">Cá Diêu Hồng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono">
                  {weeklyPrices.map((w, idx) => (
                    <tr key={idx} className="hover:bg-white/5 transition-colors">
                      <td className="py-2.5 px-3 font-sans font-semibold text-white">{w.period}</td>
                      <td className="py-2.5 px-3 font-sans text-slate-400">{w.dateFormatted}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-cyan-300">
                        {w.pangasius_white_meat.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {w.pangasius_change_wow > 0 ? (
                          <span className="text-emerald-400 font-bold">
                            (+) {w.pangasius_change_wow.toLocaleString('vi-VN')}
                          </span>
                        ) : w.pangasius_change_wow < 0 ? (
                          <span className="text-rose-400 font-bold">
                            (-) {Math.abs(w.pangasius_change_wow).toLocaleString('vi-VN')}
                          </span>
                        ) : (
                          <span className="text-slate-500">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right text-indigo-300 font-bold">
                        {w.pangasius_fingerling.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-300">
                        {w.white_shrimp_100.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-amber-300 font-semibold">
                        {w.white_shrimp_50.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-orange-400 font-bold">
                        {w.white_shrimp_30.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-400 font-bold">
                        {w.black_tiger_shrimp_30.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-400 font-bold">
                        {w.clam_mussel.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        {w.tilapia.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Impact Analysis Guide on Stock Gross Margin */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
              <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-emerald-400" />
                <span>Doanh Nghiệp Hưởng Lợi Khi Giá Nguyên Liệu Tăng</span>
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Khi giá cá tra nguyên liệu thị trường neo cao quanh{' '}
                <strong>{latestWeek.pangasius_white_meat.toLocaleString('vi-VN')} đ/kg</strong> và cá giống quanh{' '}
                <strong>{latestWeek.pangasius_fingerling.toLocaleString('vi-VN')} đ/kg</strong>:
              </p>
              <ul className="text-xs space-y-1.5 text-slate-300">
                <li>
                  <strong className="text-emerald-400">ANV (Nam Việt):</strong> Tự chủ 100% thức ăn và ao nuôi → Giá vốn không đổi, trong khi đối thủ phải mua cá giá cao → <strong>Biên gộp mở rộng mạnh khi giá bán tăng</strong>.
                </li>
                <li>
                  <strong className="text-emerald-400">VHC (Vĩnh Hoàn):</strong> Tự chủ 65–70% vùng nuôi chất lượng cao Sa Đéc → Duy trì ổn định biên lợi nhuận cao nhất ngành fillet cá tra.
                </li>
                <li>
                  <strong className="text-emerald-400">ACL (Cửu Long An Giang):</strong> Tự chủ &gt;85% ao nuôi → Hưởng trọn vẹn sóng tăng giá xuất khẩu sang Trung Quốc và Nam Mỹ mà không bị hụt nguồn cung.
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-2">
              <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="size-4 text-amber-400" />
                <span>Doanh Nghiệp Chịu Sức Ép Khi Giá Nguyên Liệu Tăng</span>
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Các doanh nghiệp phụ thuộc tỷ lệ lớn vào thu mua gom bên ngoài đầm:
              </p>
              <ul className="text-xs space-y-1.5 text-slate-300">
                <li>
                  <strong className="text-amber-400">AAM (Tự chủ 30-40%):</strong> Phải thu mua cá tra thị trường → Nếu giá bán xuất khẩu FOB không tăng tương ứng thì <strong>biên lợi nhuận gộp sẽ bị co lại</strong>.
                </li>
                <li>
                  <strong className="text-emerald-400">ABT (Đặc thù ngoại lệ):</strong> Nghêu là nhuyễn thể ăn phù du tự nhiên, không tốn thức ăn công nghiệp → Biên lãi gộp miễn nhiễm với giá thức ăn (đạt <strong>29,8%</strong> trong BCTC Q3/2026).
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: KIM NGẠCH XUẤT KHẨU HẢI QUAN VN & PHÂN NGÀNH VASEP     */}
      {/* ============================================================== */}
      {activeTab === 'EXPORTS' && (
        <div className="space-y-6">
          {/* Official Vietnam Customs 24-Month Seafood Export Chart */}
          {customsMonthly.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#141721] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 mb-1">
                    <Globe2 className="size-3" />
                    <span>DỮ LIỆU CHÍNH THỨC TỔNG CỤC HẢI QUAN VIỆT NAM (CN_08)</span>
                  </div>
                  <h3 className="text-base font-bold text-white">
                    Kim Ngạch Xuất Khẩu Thủy Sản Theo Tháng ({customsMonthly.length} Tháng Gần Nhất)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Cột xanh: Kim ngạch tháng (triệu USD) · Đường vàng: Tăng trưởng YoY cùng kỳ năm trước (%) — tự động cập nhật ngay khi Hải quan công bố kỳ mới.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/xuat-nhap-khau"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-white transition-colors"
                  >
                    <span>Xem chi tiết tại Tab Xuất Nhập Khẩu</span>
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                  <ChartDownloadButton
                    targetRef={customsChartRef}
                    title="Kim Ngạch Xuất Khẩu Hàng Thủy Sản Việt Nam Theo Tháng (Triệu USD)"
                    subtitle={`Nguồn: Tổng cục Hải quan VN · Cập nhật ${macroOverview.periodLabel}`}
                    fileName={`hai-quan-xuat-khau-thuy-san-${new Date().toISOString().slice(0, 10)}`}
                    size="xs"
                  />
                </div>
              </div>

              <div ref={customsChartRef} className="relative h-72 w-full">
                <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="sm" />
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={customsMonthly} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#252a36" vertical={false} />
                    <XAxis dataKey="label" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                    <YAxis
                      yAxisId="left"
                      stroke="#10b981"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `${v}`}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#f59e0b"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f1218', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                      labelStyle={{ color: '#fff', fontWeight: 'bold' }}
                      formatter={(val: any, name: any) => {
                        if (val == null) return ['—', name];
                        if (String(name).includes('YoY')) return [`${Number(val) > 0 ? '+' : ''}${val}%`, name];
                        return [`${Number(val).toLocaleString('vi-VN')} triệu USD`, name];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="valueMUSD"
                      name="Kim ngạch tháng (triệu USD)"
                      fill="#10b981"
                      fillOpacity={0.78}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="yoyPct"
                      name="Tăng trưởng YoY (%)"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      connectNulls={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {sectorStats.map((sec, idx) => (
              <div key={idx} className="rounded-xl border border-white/10 bg-[#141721] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 font-bold text-xs">
                      {idx + 1}
                    </span>
                    <h3 className="text-base font-bold text-white">{sec.sector}</h3>
                  </div>
                  <div className="text-right">
                    <div className="flex items-baseline justify-end gap-1.5">
                      <span className="text-xs text-slate-400">Lũy kế 11T (VASEP): </span>
                      <span className="text-sm font-black text-emerald-400">
                        {(sec.total11mUSD ?? sec.total10mUSD).toLocaleString('vi-VN')} tr USD ({formatSignedPct(sec.growth11mYoY ?? sec.growth10mYoY)})
                      </span>
                    </div>
                    <div className={cn(
                      'text-[11px] font-semibold',
                      (sec.novemberGrowthYoY ?? sec.octoberGrowthYoY) >= 0 ? 'text-cyan-300' : 'text-rose-400'
                    )}>
                      Tháng 11: {sec.novemberUSD ? `${sec.novemberUSD.toLocaleString('vi-VN')} tr USD ` : ''}({formatSignedPct(sec.novemberGrowthYoY ?? sec.octoberGrowthYoY)} YoY)
                    </div>
                  </div>
                </div>

                {/* Market Breakdown Table */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Thị Trường Nhập Khẩu Trọng Điểm (tham chiếu VASEP 9T/2026):
                  </div>
                  {sec.topMarkets.map((m, mIdx) => (
                    <div key={mIdx} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-200 font-medium">{m.country}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-white font-bold">{m.val9mUSD?.toLocaleString('vi-VN')} tr USD</span>
                          <span className={cn(
                            'text-[11px] font-bold',
                            m.growthYoY > 0 ? 'text-emerald-400' : 'text-rose-400'
                          )}>
                            {m.growthYoY > 0 ? `+${m.growthYoY}%` : `${m.growthYoY}%`}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full"
                          style={{ width: `${Math.min(m.sharePercent * 2, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded border border-white/5 bg-[#0c0e14] p-2.5 text-xs text-slate-300 leading-relaxed">
                  <strong className="text-slate-400">Nhận định VASEP:</strong> {sec.marketDrivers}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: CƯỚC TÀU DREWRY WCI LIVE & THUẾ POR/CVD/IUU            */}
      {/* ============================================================== */}
      {activeTab === 'LOGISTICS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/10 bg-[#141721] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Ship className="size-4.5 text-cyan-400" />
                <span>Cước Container Toàn Cầu (Drewry WCI Live) &amp; Reefer</span>
              </div>
              <Link
                href="/cang-bien/cuoc-van-tai"
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/20 hover:text-white transition-colors"
              >
                <span>Biểu đồ Cước biển</span>
                <ArrowUpRight className="size-3" />
              </Link>
            </div>

            {wciFreight && wciFreight.latestValue != null && (
              <div className="rounded-xl border border-cyan-500/30 bg-[#0e1118] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                      {wciFreight.name} (Live)
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 font-mono">
                      <span className="text-2xl font-black text-white">
                        ${wciFreight.latestValue.toLocaleString('en-US')}
                      </span>
                      <span className="text-xs text-slate-400">{wciFreight.unit}</span>
                      {wciFreight.changePct != null && (
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[11px] font-bold',
                            wciFreight.changePct > 0
                              ? 'bg-rose-500/20 text-rose-300'
                              : wciFreight.changePct < 0
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-white/10 text-slate-300',
                          )}
                        >
                          {wciFreight.changePct > 0 ? '+' : ''}
                          {wciFreight.changePct}%
                          {wciFreight.changeVal != null
                            ? ` (${wciFreight.changeVal > 0 ? '+' : ''}${wciFreight.changeVal})`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>
                  {wciFreight.latestDate && (
                    <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-mono text-slate-400">
                      Cập nhật {formatIsoDateVN(wciFreight.latestDate)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-mono pt-1 border-t border-white/5">
                  <div className="rounded bg-white/5 p-1.5">
                    <span className="text-[10px] text-slate-400 font-sans block">Thấp 52T</span>
                    <strong className="text-emerald-400">
                      {wciFreight.low52w != null ? `$${wciFreight.low52w.toLocaleString('en-US')}` : '—'}
                    </strong>
                  </div>
                  <div className="rounded bg-white/5 p-1.5">
                    <span className="text-[10px] text-slate-400 font-sans block">TB 52T</span>
                    <strong className="text-white">
                      {wciFreight.avg52w != null ? `$${Math.round(wciFreight.avg52w).toLocaleString('en-US')}` : '—'}
                    </strong>
                  </div>
                  <div className="rounded bg-white/5 p-1.5">
                    <span className="text-[10px] text-slate-400 font-sans block">Cao 52T</span>
                    <strong className="text-rose-400">
                      {wciFreight.high52w != null ? `$${wciFreight.high52w.toLocaleString('en-US')}` : '—'}
                    </strong>
                  </div>
                </div>

                {wciFreight.history.length >= 2 && (
                  <div className="h-32 w-full pt-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={wciFreight.history} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                        <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} tickFormatter={(d) => String(d).slice(5)} />
                        <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={['auto', 'auto']} width={42} />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f1218', borderColor: '#334155', fontSize: '11px' }}
                          formatter={(val: any) => [`$${Number(val).toLocaleString('en-US')}/FEU`, 'Drewry WCI']}
                        />
                        <Line type="monotone" dataKey="value" stroke="#22d3ee" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                Thủy sản xuất khẩu sử dụng container lạnh (<strong className="text-white">Reefer 40ft</strong>) thường có mức phụ phí cao hơn khoảng <strong className="text-cyan-300">+35% đến +60%</strong> so với chỉ số container khô chuẩn Drewry WCI ở trên.
              </p>

              <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-amber-200">
                <strong className="text-amber-300">Tác động cổ phiếu:</strong> CMX (xuất &gt;55% sang EU), VHC (xuất ~48% sang Mỹ) và FMC/MPC là các doanh nghiệp nhạy cảm nhất với biến động cước Drewry WCI. Cước hạ nhiệt giúp giảm chi phí bán hàng và mở rộng biên lợi nhuận ròng trực tiếp.
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#141721] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-3">
              <ShieldCheck className="size-4.5 text-emerald-400" />
              <span>Chính Sách Thuế Phòng Vệ &amp; Thẻ Vàng IUU</span>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="rounded-lg border border-white/5 bg-[#0e1118] p-3 space-y-1.5">
                <div className="font-bold text-white text-xs flex items-center justify-between">
                  <span>Thuế chống bán phá giá Cá tra vào Mỹ (POR19 &amp; POR20)</span>
                  <span className="text-emerald-400">VHC: 0 USD/kg</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  VHC tiếp tục duy trì mức thuế 0 USD/kg, giữ lợi thế cạnh tranh áp đảo tại thị trường Mỹ. ANV và các doanh nghiệp khác tiếp tục theo dõi kết quả các kỳ rà soát hành chính tiếp theo để mở rộng thị phần.
                </p>
              </div>

              <div className="rounded-lg border border-white/5 bg-[#0e1118] p-3 space-y-1.5">
                <div className="font-bold text-white text-xs flex items-center justify-between">
                  <span>Thuế chống trợ cấp (CVD) &amp; POR20 Tôm vào Mỹ</span>
                  <span className="text-cyan-400">Theo dõi sát biên Mỹ</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Mức thuế sơ bộ CVD của tôm Việt Nam có lợi thế tương đối so với Ấn Độ ở nhóm chế biến sâu (VAP) của FMC và MPC, song các doanh nghiệp vẫn cần quản trị rủi ro dự phòng thuế POR20.
                </p>
              </div>

              <div className="rounded-lg border border-white/5 bg-[#0e1118] p-3 space-y-1.5">
                <div className="font-bold text-white text-xs flex items-center justify-between">
                  <span>Tiến trình gỡ thẻ vàng IUU của Ủy ban Châu Âu (EC)</span>
                  <span className="text-amber-400">Đang theo dõi kết quả EC</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Tác động trực tiếp đến nhóm hải sản khai thác biển (KHS, SEA, cá ngừ &amp; mực/bạch tuộc xuất EU). Nếu gỡ thành công thẻ vàng IUU, chi phí kiểm soát hồ sơ nguồn gốc và thời gian thông quan vào EU sẽ giảm đáng kể.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
