'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  TrendingUp,
  BarChart3,
  Landmark,
  Download,
  Search,
  ChevronRight,
  Layers,
  Calendar,
  Filter,
  Eye,
  EyeOff,
  Building2,
  Package,
  CircleDollarSign,
  Activity,
  ArrowUpRight,
  AlertCircle,
  Loader2,
  FileText,
  SlidersHorizontal,
  X,
  GitCompareArrows,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  Cell,
  ReferenceLine,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  MacroMeta,
  MacroRecord,
  MacroSummaryItem,
  formatMacroValue,
  formatPeriodLabel,
  getEffectiveMacroUnit,
  isGrowthValueType,
} from '@/lib/macro-types';
import { cn } from '@/lib/utils';
import { ChartWatermark } from '@/components/ChartWatermark';
import { ChartDownloadButton } from '@/components/ChartDownloadButton';

interface MacroDashboardProps {
  initialCatalog: MacroMeta[];
  initialSummary: MacroSummaryItem[];
  initialRecord: MacroRecord;
  initialSlug: string;
  initialRecordIsPartial?: boolean;
}

const GROUP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dautu: Building2,
  hethongnganhang: Landmark,
  thitruongtiente: CircleDollarSign,
  tongsanphamquocnoi: TrendingUp,
  sanxuatvadichvu: Activity,
  tieudung: Layers,
  giaca: ArrowUpRight,
  giaodichquocte: Package,
  taikhoa: BarChart3,
};

const TIMEFRAME_LABELS: Record<string, string> = {
  quarterly: 'Theo Quý',
  monthly: 'Theo Tháng',
  yearly: 'Theo Năm',
  ytd: 'Lũy kế YTD',
  daily: 'Theo Ngày',
};

const VALUE_TYPE_LABELS: Record<string, string> = {
  value: 'Giá trị (Gốc)',
  qoq: '% Tăng trưởng QoQ',
  yoy: '% Tăng trưởng YoY',
  mom: '% Tăng trưởng MoM',
};

const FEATURED_KPI_SLUGS = [
  'gdp-thuc',
  'chi-so-gia-cpi',
  'tin-dung',
  'can-can-xuat-nhap-khau',
  'pmi-san-xuat',
  'cung-tien',
];

const YOY_HERO_KPI_SLUGS = new Set(['gdp-thuc', 'tin-dung', 'cung-tien', 'chi-so-gia-cpi']);

type ChartRangeKey = '1y' | '3y' | '5y' | 'all';
type ChartTypeMode = 'auto' | 'bar' | 'line';

function formatCompactScale(val: number | null | undefined, unit: string): string | null {
  if (val == null || isNaN(val)) return null;
  if (unit === 'Tỷ VND' && Math.abs(val) >= 1_000_000) {
    return `${(val / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} triệu tỷ`;
  }
  if (unit === 'Tỷ VND' && Math.abs(val) >= 1_000) {
    return `${(val / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} nghìn tỷ`;
  }
  return formatMacroValue(val, unit);
}

function getSliceCountForRange(range: ChartRangeKey, tf: string): number | null {
  if (range === 'all') return null;
  const years = range === '1y' ? 1 : range === '3y' ? 3 : 5;
  if (tf === 'monthly') return years * 12;
  if (tf === 'quarterly') return years * 4;
  if (tf === 'yearly') return years;
  if (tf === 'daily') return years * 250;
  return null;
}

function isValidDataset(ds: any): boolean {
  return Boolean(ds && Array.isArray(ds.headers) && ds.headers.length > 0 && Array.isArray(ds.parent) && ds.parent.length > 0);
}

function escapeCsvCell(val: string): string {
  return `"${String(val).replace(/"/g, '""')}"`;
}

export function MacroDashboard({
  initialCatalog,
  initialSummary,
  initialRecord,
  initialSlug,
  initialRecordIsPartial = false,
}: MacroDashboardProps) {
  const searchParams = useSearchParams();
  const [currentSlug, setCurrentSlug] = useState<string>(initialSlug);
  const currentSlugRef = useRef<string>(initialSlug);
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentRecord, setCurrentRecord] = useState<MacroRecord>(initialRecord);
  const [timeFrame, setTimeFrame] = useState<string>(initialRecord.meta.defaultTimeFrame);
  const [valueType, setValueType] = useState<string>(initialRecord.meta.defaultValueType);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [showChart, setShowChart] = useState<boolean>(true);
  const [selectedMetricId, setSelectedMetricId] = useState<string | null>(null);
  const [compareMetricId, setCompareMetricId] = useState<string>('');
  const [chartRange, setChartRange] = useState<ChartRangeKey>('all');
  const [chartType, setChartType] = useState<ChartTypeMode>('auto');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [hydratingFull, setHydratingFull] = useState<boolean>(initialRecordIsPartial);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recordCacheRef = useRef<Map<string, MacroRecord>>(
    initialRecordIsPartial ? new Map() : new Map([[initialSlug, initialRecord]])
  );

  useEffect(() => {
    currentSlugRef.current = currentSlug;
  }, [currentSlug]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const ensureFullInitialRecord = useCallback(async () => {
    if (recordCacheRef.current.has(initialSlug)) {
      const full = recordCacheRef.current.get(initialSlug)!;
      if (currentSlugRef.current === initialSlug) {
        setCurrentRecord(full);
      }
      setHydratingFull(false);
      return full;
    }
    setHydratingFull(true);
    try {
      const res = await fetch(`/api/macro/${encodeURIComponent(initialSlug)}`);
      if (!res.ok) return null;
      const fullData: MacroRecord = await res.json();
      if (fullData?.datasets) {
        recordCacheRef.current.set(initialSlug, fullData);
        if (currentSlugRef.current === initialSlug) {
          setCurrentRecord(fullData);
        }
        return fullData;
      }
    } catch {
      // Cho phép thử lại khi người dùng bấm đổi khung thời gian / kiểu giá trị
    } finally {
      setHydratingFull(false);
    }
    return null;
  }, [initialSlug]);

  // Nếu SSR chỉ nhúng 1 khung mặc định để tiết kiệm ~155KB HTML/RSC, tự nạp ngầm toàn bộ khung còn lại sau khi mount
  useEffect(() => {
    if (!initialRecordIsPartial) return;
    ensureFullInitialRecord();
  }, [initialRecordIsPartial, ensureFullInitialRecord]);

  // Chọn 6 thẻ KPI nổi bật từ initialSummary (tận dụng dữ liệu tóm tắt đã load SSR)
  const featuredKpis = useMemo(() => {
    if (!initialSummary || initialSummary.length === 0) return [];
    const bySlug = new Map(initialSummary.map((s) => [s.slug, s]));
    const picked: MacroSummaryItem[] = [];
    for (const slug of FEATURED_KPI_SLUGS) {
      const found = bySlug.get(slug);
      if (found && found.latestValue !== null && picked.length < 6) {
        picked.push(found);
      }
    }
    if (picked.length < 6) {
      for (const item of initialSummary) {
        if (picked.length >= 6) break;
        if (item.latestValue !== null && !picked.some((p) => p.slug === item.slug)) {
          picked.push(item);
        }
      }
    }
    return picked;
  }, [initialSummary]);

  // Nhóm các chỉ tiêu trong Catalog theo Group
  const groupedIndicators = useMemo(() => {
    const map = new Map<string, { groupName: string; groupKey: string; items: MacroMeta[] }>();

    initialCatalog.forEach((item) => {
      if (
        searchQuery &&
        !item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !item.description.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return;
      }

      if (!map.has(item.groupKey)) {
        map.set(item.groupKey, {
          groupName: item.group,
          groupKey: item.groupKey,
          items: [],
        });
      }
      map.get(item.groupKey)!.items.push(item);
    });

    return Array.from(map.values());
  }, [initialCatalog, searchQuery]);

  const applyLoadedRecord = useCallback(
    (slug: string, data: MacroRecord, syncUrl: boolean) => {
      const validTfs = Object.keys(data.datasets || {}).filter((tf) =>
        Object.values(data.datasets?.[tf] || {}).some((ds) => isValidDataset(ds))
      );
      const nextTf = validTfs.includes(data.meta.defaultTimeFrame)
        ? data.meta.defaultTimeFrame
        : validTfs[0] || data.meta.defaultTimeFrame;
      const validVts = Object.keys(data.datasets?.[nextTf] || {}).filter((vt) =>
        isValidDataset(data.datasets?.[nextTf]?.[vt])
      );
      const nextVt = validVts.includes(data.meta.defaultValueType)
        ? data.meta.defaultValueType
        : validVts[0] || data.meta.defaultValueType;

      setCurrentSlug(slug);
      setCurrentRecord(data);
      setTimeFrame(nextTf);
      setValueType(nextVt);
      setSelectedMetricId(null);
      setCompareMetricId('');
      setTableSearch('');
      setMobileMenuOpen(false);

      if (syncUrl && typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (slug === initialSlug) {
          url.searchParams.delete('chi-tieu');
        } else {
          url.searchParams.set('chi-tieu', slug);
        }
        window.history.pushState({}, '', url.toString());
      }
    },
    [initialSlug]
  );

  // Đổi chỉ tiêu vĩ mô khi click ở sidebar / KPI Strip hoặc từ URL query (có RAM cache client 0ms)
  const handleSelectIndicator = useCallback(
    async (slug: string, syncUrl = true) => {
      if (slug === currentSlug) return;

      const cached = recordCacheRef.current.get(slug);
      if (cached) {
        abortRef.current?.abort();
        setLoadingSlug(null);
        setErrorMsg(null);
        applyLoadedRecord(slug, cached, syncUrl);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoadingSlug(slug);
      setErrorMsg(null);

      try {
        const res = await fetch(`/api/macro/${slug}`, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`Không thể tải dữ liệu chỉ tiêu (HTTP ${res.status})`);
        }
        const data: MacroRecord = await res.json();
        recordCacheRef.current.set(slug, data);
        applyLoadedRecord(slug, data, syncUrl);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        console.error('Lỗi tải chỉ tiêu vĩ mô:', err);
        setErrorMsg(err?.message || 'Lỗi kết nối khi tải chỉ tiêu vĩ mô, vui lòng thử lại.');
      } finally {
        if (abortRef.current === controller) {
          setLoadingSlug(null);
        }
      }
    },
    [currentSlug, applyLoadedRecord]
  );

  // Hỗ trợ deep-link URL (?chi-tieu=gdp-thuc) & nút Back/Forward trình duyệt
  useEffect(() => {
    const paramSlug = searchParams.get('chi-tieu');
    if (
      paramSlug &&
      paramSlug !== currentSlug &&
      initialCatalog.some((item) => item.slug === paramSlug)
    ) {
      handleSelectIndicator(paramSlug, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const nextSlug = sp.get('chi-tieu') || initialSlug;
      if (
        nextSlug !== currentSlugRef.current &&
        initialCatalog.some((item) => item.slug === nextSlug)
      ) {
        handleSelectIndicator(nextSlug, false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleSelectIndicator, initialCatalog, initialSlug]);

  // Luôn hiển thị đầy đủ khung thời gian/kiểu giá trị khai báo để chống giật layout (layout shift) lúc hydrate SSR partial
  const isCurrentPartial =
    initialRecordIsPartial && currentSlug === initialSlug && !recordCacheRef.current.has(initialSlug);

  const availableTimeFrames = useMemo(() => {
    if (isCurrentPartial) {
      return currentRecord.meta.supportedTimeFrames || [currentRecord.meta.defaultTimeFrame];
    }
    const validKeys = Object.keys(currentRecord.datasets || {}).filter((tf) =>
      Object.values(currentRecord.datasets?.[tf] || {}).some((ds) => isValidDataset(ds))
    );
    const ordered = currentRecord.meta.supportedTimeFrames.filter((tf) => validKeys.includes(tf));
    return ordered.length > 0 ? ordered : validKeys;
  }, [currentRecord, isCurrentPartial]);

  const effectiveTimeFrame = useMemo(() => {
    if (availableTimeFrames.includes(timeFrame)) return timeFrame;
    return availableTimeFrames[0] || timeFrame;
  }, [availableTimeFrames, timeFrame]);

  const availableValueTypes = useMemo(() => {
    if (isCurrentPartial) {
      return (currentRecord.meta.supportedValueTypes || [currentRecord.meta.defaultValueType]).filter(
        (vt) => !(effectiveTimeFrame === 'yearly' && vt === 'qoq')
      );
    }
    const tfData = currentRecord.datasets?.[effectiveTimeFrame];
    if (!tfData) return [];
    const validKeys = Object.keys(tfData).filter((vt) => isValidDataset(tfData[vt]));
    const ordered = currentRecord.meta.supportedValueTypes.filter((vt) => validKeys.includes(vt));
    return ordered.length > 0 ? ordered : validKeys;
  }, [currentRecord, effectiveTimeFrame, isCurrentPartial]);

  const effectiveValueType = useMemo(() => {
    if (availableValueTypes.includes(valueType)) return valueType;
    return availableValueTypes[0] || valueType;
  }, [availableValueTypes, valueType]);

  const handleTimeFrameChange = async (tf: string) => {
    setTimeFrame(tf);
    let rec = currentRecord;
    if (isCurrentPartial && !rec.datasets?.[tf]) {
      const loaded = await ensureFullInitialRecord();
      if (loaded) rec = loaded;
    }
    const tfData = rec.datasets?.[tf] || {};
    const nextVts = Object.keys(tfData).filter((vt) => isValidDataset(tfData[vt]));
    if (nextVts.length > 0 && !nextVts.includes(valueType)) {
      setValueType(nextVts.includes('value') ? 'value' : nextVts[0]);
    } else if (tf === 'yearly' && valueType === 'qoq') {
      setValueType('yoy');
    }
  };

  const handleValueTypeChange = async (vt: string) => {
    setValueType(vt);
    if (isCurrentPartial && !currentRecord.datasets?.[effectiveTimeFrame]?.[vt]) {
      await ensureFullInitialRecord();
    }
  };

  // Đơn vị thực tế (tự động đổi sang '%' khi xem YoY/QoQ/MoM)
  const effectiveUnit = useMemo(
    () => getEffectiveMacroUnit(currentRecord.meta.unit, effectiveValueType),
    [currentRecord.meta.unit, effectiveValueType]
  );
  const isGrowthMode = isGrowthValueType(effectiveValueType);

  // Trích xuất dataset hiện tại dựa trên effectiveTimeFrame và effectiveValueType
  const activeDataset = useMemo(() => {
    return currentRecord.datasets?.[effectiveTimeFrame]?.[effectiveValueType] || null;
  }, [currentRecord, effectiveTimeFrame, effectiveValueType]);

  // Các mốc kỳ hiển thị ở header bảng
  const headers = useMemo(() => {
    return activeDataset?.headers || [];
  }, [activeDataset]);

  // Nhãn kỳ gần nhất chuẩn hóa
  const latestPeriodLabel = useMemo(() => {
    const raw = headers[0] || currentRecord.meta.latestPeriod || '';
    return raw ? formatPeriodLabel(raw, effectiveTimeFrame) : '';
  }, [headers, currentRecord.meta.latestPeriod, effectiveTimeFrame]);

  // Toàn bộ các dòng dữ liệu phẳng để hiển thị
  const tableRows = useMemo(() => {
    if (!activeDataset?.parent) return [];
    const rows: Array<{
      id: string;
      name: string;
      isParentTitle?: boolean;
      level: number;
      data: [number, number | null][];
    }> = [];

    activeDataset.parent.forEach((parentGroup) => {
      if (parentGroup.title) {
        rows.push({
          id: `parent_${parentGroup.title}`,
          name: parentGroup.title,
          isParentTitle: true,
          level: 0,
          data: [],
        });
      }

      parentGroup.child?.forEach((child) => {
        if (tableSearch && !child.name.toLowerCase().includes(tableSearch.toLowerCase())) {
          return;
        }

        rows.push({
          id: child.id || child.name,
          name: child.name,
          level: child.level || 1,
          data: child.data || [],
        });
      });
    });

    return rows;
  }, [activeDataset, tableSearch]);

  // Danh sách các dòng số liệu hợp lệ (không phải tiêu đề nhóm) dùng cho biểu đồ & so sánh 2 dòng
  const selectableDataRows = useMemo(
    () => tableRows.filter((r) => !r.isParentTitle && r.data.length > 0),
    [tableRows]
  );

  // Dữ liệu cho biểu đồ Recharts (hỗ trợ lọc khoảng kỳ 1Y/3Y/5Y/All và so sánh 2 dòng song song)
  const chartData = useMemo(() => {
    if (!selectableDataRows.length || !headers.length) return null;

    const targetRow = selectedMetricId
      ? selectableDataRows.find((r) => r.id === selectedMetricId) || selectableDataRows[0]
      : selectableDataRows.find(
          (r) =>
            (r.name.includes('Bơm/hút ròng') || r.name.toLowerCase() === currentRecord.meta.name.toLowerCase()) &&
            r.data[0]?.[1] !== null
        ) ||
        selectableDataRows.find((r) => r.data[0]?.[1] !== null) ||
        selectableDataRows.find((r) => r.data.some((pt) => pt[1] !== null)) ||
        selectableDataRows[0];

    if (!targetRow || !targetRow.data) return null;

    const compareRow =
      compareMetricId && compareMetricId !== targetRow.id
        ? selectableDataRows.find((r) => r.id === compareMetricId) || null
        : null;

    const rawPoints = headers
      .map((periodKey, idx) => {
        const item = targetRow.data[idx];
        const cmpItem = compareRow?.data[idx];
        const label = formatPeriodLabel(periodKey, effectiveTimeFrame);
        const val = item && item[1] !== null && item[1] !== undefined ? Number(item[1]) : null;
        const cmpVal = cmpItem && cmpItem[1] !== null && cmpItem[1] !== undefined ? Number(cmpItem[1]) : null;
        return {
          period: label,
          timestamp: item?.[0] ?? idx,
          value: val !== null && Number.isFinite(val) ? val : null,
          compareValue: cmpVal !== null && Number.isFinite(cmpVal) ? cmpVal : null,
        };
      })
      .filter((p) => p.value !== null || p.compareValue !== null)
      .reverse();

    const maxPeriods = getSliceCountForRange(chartRange, effectiveTimeFrame);
    const points = maxPeriods && rawPoints.length > maxPeriods ? rawPoints.slice(-maxPeriods) : rawPoints;

    const hasNegative = points.some(
      (p) => (p.value ?? 0) < 0 || (p.compareValue ?? 0) < 0
    );

    return {
      metricId: targetRow.id,
      metricName: targetRow.name,
      compareMetricName: compareRow?.name || null,
      points,
      hasNegative,
    };
  }, [selectableDataRows, headers, selectedMetricId, compareMetricId, effectiveTimeFrame, currentRecord.meta.name, chartRange]);

  // Xuất file CSV (escape chuẩn RFC-4180)
  const handleExportCsv = () => {
    if (!tableRows.length || !headers.length) return;

    const formattedHeaders = [
      escapeCsvCell(`Chỉ tiêu (${effectiveUnit})`),
      ...headers.map((h) => escapeCsvCell(formatPeriodLabel(h, effectiveTimeFrame))),
    ];
    const csvLines = [formattedHeaders.join(',')];

    tableRows.forEach((row) => {
      if (row.isParentTitle) {
        csvLines.push(escapeCsvCell(row.name));
        return;
      }
      const values = row.data.map((d) => (d[1] !== null ? d[1] : ''));
      csvLines.push([escapeCsvCell(row.name), ...values].join(','));
    });

    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Du-lieu-vi-mo-${currentRecord.meta.slug}-${effectiveTimeFrame}-${effectiveValueType}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeChartMetricId = chartData?.metricId || selectedMetricId;

  return (
    <div className="flex flex-col lg:flex-row gap-4 min-h-[calc(100vh-8rem)]">
      {/* 0. THANH CHỌN NHANH CHỈ TIÊU TRÊN MOBILE (< lg) — Đưa KPI & Biểu đồ lên ngay đầu màn hình */}
      <div className="lg:hidden rounded-xl border border-white/10 bg-[#14171f] p-2.5 space-y-2">
        <div className="flex items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <Landmark className="size-4" />
          </span>
          <select
            aria-label="Chọn chỉ tiêu kinh tế vĩ mô"
            value={currentSlug}
            onChange={(e) => handleSelectIndicator(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0e1117] px-2.5 py-2 text-xs font-bold text-[#F0F3F6] focus:border-emerald-500 focus:outline-none"
          >
            {groupedIndicators.map((grp) => (
              <optgroup key={grp.groupKey} label={grp.groupName}>
                {grp.items.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
              mobileMenuOpen
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : 'border-white/10 bg-white/5 text-[#9EACB9]'
            )}
          >
            {mobileMenuOpen ? <X className="size-3.5" /> : <SlidersHorizontal className="size-3.5" />}
            <span>Danh mục</span>
          </button>
        </div>
      </div>

      {/* 1. THANH MENU BÊN TRÁI: CÂY DANH MỤC VĨ MÔ (Ẩn mặc định trên mobile trừ khi bật "Danh mục") */}
      <aside
        className={cn(
          'w-full lg:w-72 shrink-0 bg-[#14171f] border border-white/8 rounded-xl p-3 flex-col gap-3',
          mobileMenuOpen ? 'flex' : 'hidden lg:flex'
        )}
      >
        <div className="flex items-center justify-between pb-2 border-b border-white/8">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Landmark className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#F0F3F6] leading-tight">Chỉ Số Vĩ Mô</h2>
              <span className="text-[10px] text-[#8B98A5]">Việt Nam & Toàn Cầu</span>
            </div>
          </div>
          <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
            {initialCatalog.length} chỉ tiêu
          </span>
        </div>

        {/* Ô tìm kiếm danh mục */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-[#8B98A5]" />
          <input
            type="text"
            placeholder="Tìm chỉ số vĩ mô..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#0e1117] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#F0F3F6] placeholder-[#64748b] focus:outline-none focus:border-emerald-500/50 transition-colors"
          />
        </div>

        {/* Danh sách các nhóm và chỉ số */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[70vh] lg:max-h-[calc(100vh-16rem)]">
          {groupedIndicators.map((grp) => {
            const GroupIcon = GROUP_ICONS[grp.groupKey] || Layers;
            return (
              <div key={grp.groupKey} className="space-y-1">
                <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold text-[#8B98A5] uppercase tracking-wider">
                  <GroupIcon className="size-3.5 text-emerald-400/70" />
                  <span>{grp.groupName}</span>
                </div>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const isActive = item.slug === currentSlug;
                    const isItemLoading = loadingSlug === item.slug;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => handleSelectIndicator(item.slug)}
                        className={cn(
                          'w-full flex items-center justify-between text-left px-2.5 py-2 rounded-lg text-xs transition-all cursor-pointer',
                          isActive
                            ? 'bg-emerald-500/15 text-emerald-400 font-semibold border border-emerald-500/30 shadow-xs'
                            : 'text-[#9EACB9] hover:bg-white/5 hover:text-[#F0F3F6]'
                        )}
                      >
                        <span className="truncate pr-2">{item.name}</span>
                        {isItemLoading ? (
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-emerald-400" />
                        ) : (
                          isActive && <ChevronRight className="size-3.5 shrink-0 text-emerald-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* 2. KHU VỰC NỘI DUNG CHÍNH: KPI NHANH, TIÊU ĐỀ, BỘ LỌC, BIỂU ĐỒ & BẢNG SỐ LIỆU */}
      <section className="flex-1 flex flex-col gap-4 min-w-0">
        {/* Dải thẻ KPI Vĩ Mô Nổi Bật (Hiển thị % YoY trực quan cho GDP/Tín dụng/M2/CPI, ngưỡng 50 cho PMI & xuất/nhập siêu) */}
        {featuredKpis.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            {featuredKpis.map((kpi) => {
              const isSelectedKpi = kpi.slug === currentSlug;
              const useYoyHero =
                YOY_HERO_KPI_SLUGS.has(kpi.slug) && kpi.latestYoyValue != null;
              const heroVal = useYoyHero ? kpi.latestYoyValue : kpi.latestValue;
              const prevHeroVal = useYoyHero ? kpi.previousYoyValue : kpi.previousValue;
              const heroUnit = useYoyHero
                ? '%'
                : getEffectiveMacroUnit(kpi.unit, kpi.defaultValueType);
              const kpiPeriodRaw = useYoyHero
                ? kpi.latestYoyPeriod || kpi.latestPeriod
                : kpi.latestPeriod;
              const kpiPeriod = kpiPeriodRaw
                ? formatPeriodLabel(kpiPeriodRaw, kpi.defaultTimeFrame)
                : '';

              const isPmi = kpi.slug === 'pmi-san-xuat';
              const isTradeBalance = kpi.slug === 'can-can-xuat-nhap-khau';
              const delta =
                heroVal != null && prevHeroVal != null
                  ? Number((heroVal - prevHeroVal).toFixed(2))
                  : null;
              const compactScale =
                useYoyHero && kpi.defaultValueType !== 'yoy'
                  ? formatCompactScale(kpi.latestValue, kpi.unit)
                  : null;

              const heroColorClass = isPmi
                ? (heroVal ?? 0) >= 50
                  ? 'text-emerald-400'
                  : 'text-rose-400'
                : isTradeBalance || useYoyHero
                ? (heroVal ?? 0) >= 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
                : 'text-[#F0F3F6]';

              return (
                <button
                  key={kpi.slug}
                  type="button"
                  onClick={() => handleSelectIndicator(kpi.slug)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-all cursor-pointer flex flex-col justify-between',
                    isSelectedKpi
                      ? 'border-emerald-500/40 bg-emerald-500/10 shadow-sm'
                      : 'border-white/8 bg-[#14171f] hover:border-white/20 hover:bg-[#191d27]'
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#8B98A5]">
                      {kpi.name}
                    </span>
                    {kpiPeriod && (
                      <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-mono text-[#9EACB9]">
                        {kpiPeriod}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <p className={cn('truncate font-mono text-base font-black', heroColorClass)}>
                      {useYoyHero && (heroVal ?? 0) > 0 ? '+' : ''}
                      {isTradeBalance && (heroVal ?? 0) > 0 ? '+' : ''}
                      {formatMacroValue(heroVal, heroUnit)}
                    </p>
                    {useYoyHero && (
                      <span className="text-[9.5px] font-semibold text-[#64748b] shrink-0">YoY</span>
                    )}
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                    {isPmi && heroVal != null ? (
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 font-semibold',
                          heroVal >= 50
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        )}
                      >
                        {heroVal >= 50 ? 'Mở rộng (>50)' : 'Thu hẹp (<50)'}
                      </span>
                    ) : isTradeBalance && heroVal != null ? (
                      <span className={heroVal >= 0 ? 'text-emerald-400/90 font-medium' : 'text-rose-400/90 font-medium'}>
                        {heroVal >= 0 ? 'Xuất siêu' : 'Nhập siêu'}
                      </span>
                    ) : compactScale ? (
                      <span className="truncate font-mono text-[#8B98A5]">{compactScale}</span>
                    ) : (
                      <span className="text-[#64748b]">So kỳ trước</span>
                    )}

                    {delta !== null && (
                      <span
                        className={cn(
                          'shrink-0 font-mono font-semibold',
                          delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-[#8B98A5]'
                        )}
                        title="Chênh lệch so với kỳ liền trước"
                      >
                        {delta > 0 ? '▲' : delta < 0 ? '▼' : '–'}
                        {useYoyHero || isPmi
                          ? `${Math.abs(delta).toFixed(1)}${useYoyHero ? 'đ%' : ''}`
                          : formatMacroValue(Math.abs(delta))}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Thông báo lỗi nếu tải chỉ tiêu thất bại */}
        {errorMsg && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-[11px] font-semibold text-rose-200 hover:underline cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Banner tiêu đề chỉ tiêu đang xem */}
        <div className="bg-[#14171f] border border-white/8 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                {currentRecord.meta.group}
              </span>
              <span className="text-xs text-[#8B98A5]">
                Đơn vị: <strong className="text-[#F0F3F6]">{effectiveUnit}</strong>
              </span>
              {latestPeriodLabel && (
                <span className="text-[11px] text-[#8B98A5] bg-white/5 px-2 py-0.5 rounded">
                  Kỳ gần nhất: <strong className="text-[#F0F3F6] font-mono">{latestPeriodLabel}</strong>
                </span>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-[#F0F3F6] tracking-tight">
              {currentRecord.meta.name.toUpperCase()}
            </h1>
            <p className="text-xs text-[#8B98A5] line-clamp-1">{currentRecord.meta.description}</p>
          </div>

          {/* Công cụ thao tác bên phải + Liên kết nhanh sang Thị trường & Báo cáo Vĩ mô */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Link
              href="/thi-truong"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#9EACB9] hover:text-[#F0F3F6] transition-colors"
            >
              <TrendingUp className="size-3.5 text-emerald-400" />
              <span>Thị trường</span>
            </Link>

            <Link
              href="/thi-truong?tab=reports"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#9EACB9] hover:text-[#F0F3F6] transition-colors"
            >
              <FileText className="size-3.5 text-sky-400" />
              <span>Báo cáo Vĩ mô</span>
            </Link>

            <Link
              href="/xuat-nhap-khau"
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors',
                ['can-can-xuat-nhap-khau', 'gia-tri-xuat-khau', 'gia-tri-nhap-khau'].includes(currentRecord.meta.slug)
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25 font-semibold'
                  : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#9EACB9] hover:text-[#F0F3F6]'
              )}
              title="Xem chi tiết 92 mặt hàng Hải quan, phân bổ thị trường Mỹ/EU/TQ và 61 mã cổ phiếu XNK"
            >
              <Package className="size-3.5 text-teal-400" />
              <span>Hải quan XNK</span>
            </Link>

            <button
              type="button"
              onClick={() => setShowChart(!showChart)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F0F3F6] transition-colors cursor-pointer"
            >
              {showChart ? <EyeOff className="size-3.5 text-amber-400" /> : <Eye className="size-3.5 text-emerald-400" />}
              <span>{showChart ? 'Ẩn đồ thị' : 'Hiện đồ thị'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-400 transition-colors shadow-xs cursor-pointer"
            >
              <Download className="size-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Thanh Điều khiển Bộ lọc: Khung thời gian & Kiểu giá trị */}
        <div className="bg-[#14171f] border border-white/8 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          {/* Bộ chọn khung thời gian (Quarterly, Monthly, Yearly) */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-[#8B98A5] flex items-center gap-1">
              <Calendar className="size-3.5 text-emerald-400" />
              <span>Khung thời gian:</span>
            </span>
            <div className="flex items-center gap-1 bg-[#0e1117] p-0.5 rounded-lg border border-white/8">
              {availableTimeFrames.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => handleTimeFrameChange(tf)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                    effectiveTimeFrame === tf
                      ? 'bg-emerald-500 text-white shadow-xs font-semibold'
                      : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                  )}
                >
                  {TIMEFRAME_LABELS[tf] || tf}
                </button>
              ))}
            </div>
          </div>

          {/* Bộ chọn kiểu giá trị (Value, QoQ, YoY — khớp chính xác với khung thời gian đang chọn) */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-[#8B98A5] flex items-center gap-1">
              <Filter className="size-3.5 text-emerald-400" />
              <span>Kiểu giá trị:</span>
            </span>
            <div className="flex items-center gap-1 bg-[#0e1117] p-0.5 rounded-lg border border-white/8">
              {availableValueTypes.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => handleValueTypeChange(vt)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                    effectiveValueType === vt
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-semibold'
                      : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                  )}
                >
                  {VALUE_TYPE_LABELS[vt] || vt}
                </button>
              ))}
            </div>
            {hydratingFull && (
              <Loader2 className="size-3.5 animate-spin text-emerald-400" aria-label="Đang nạp đủ khung dữ liệu" />
            )}
          </div>

          {/* Ô lọc nhanh chỉ tiêu trong bảng */}
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-2.5 top-2 size-3.5 text-[#8B98A5]" />
            <input
              type="text"
              placeholder="Lọc chỉ tiêu trong bảng..."
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              className="w-full bg-[#0e1117] border border-white/10 rounded-lg pl-8 pr-3 py-1 text-xs text-[#F0F3F6] placeholder-[#64748b] focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        {/* 3. BIỂU ĐỒ DIỄN BIẾN LỊCH SỬ (RECHARTS — Hỗ trợ lọc 1Y/3Y/5Y/All, Cột/Đường & So sánh 2 dòng) */}
        {showChart && chartData && chartData.points && chartData.points.length > 0 && (
          <div ref={chartContainerRef} className="bg-[#14171f] border border-white/8 rounded-xl p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/8 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex size-6 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-400 shrink-0">
                  <BarChart3 className="size-3.5" />
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-[#F0F3F6] truncate">
                  {chartData.metricName}
                  {chartData.compareMetricName ? ` vs ${chartData.compareMetricName}` : ''} ({effectiveUnit})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* So sánh thêm 1 dòng khác trong bảng */}
                {selectableDataRows.length > 1 && (
                  <div className="flex items-center gap-1">
                    <GitCompareArrows className="size-3.5 text-sky-400 shrink-0" />
                    <select
                      aria-label="So sánh thêm chỉ tiêu phụ"
                      value={compareMetricId}
                      onChange={(e) => setCompareMetricId(e.target.value)}
                      className="max-w-[165px] rounded-lg border border-white/10 bg-[#0e1117] px-2 py-1 text-[11px] text-[#F0F3F6] focus:border-sky-500 focus:outline-none cursor-pointer"
                    >
                      <option value="">So sánh thêm...</option>
                      {selectableDataRows
                        .filter((r) => r.id !== activeChartMetricId)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {/* Bộ chọn khoảng thời gian 1Y / 3Y / 5Y / All */}
                <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0e1117] p-0.5 text-[11px]">
                  {(['1y', '3y', '5y', 'all'] as ChartRangeKey[]).map((rk) => (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setChartRange(rk)}
                      className={cn(
                        'rounded px-2 py-0.5 font-mono font-semibold uppercase transition-colors cursor-pointer',
                        chartRange === rk
                          ? 'bg-emerald-500 text-white'
                          : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                      )}
                    >
                      {rk}
                    </button>
                  ))}
                </div>

                {/* Chế độ hiển thị biểu đồ */}
                <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0e1117] p-0.5 text-[11px]">
                  {(
                    [
                      { key: 'auto', label: 'Tự động' },
                      { key: 'bar', label: 'Cột' },
                      { key: 'line', label: 'Đường' },
                    ] as Array<{ key: ChartTypeMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setChartType(m.key)}
                      className={cn(
                        'rounded px-2 py-0.5 font-medium transition-colors cursor-pointer',
                        chartType === m.key
                          ? 'bg-white/15 text-[#F0F3F6] font-semibold'
                          : 'text-[#8B98A5] hover:text-[#F0F3F6]'
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] text-[#8B98A5] hidden sm:inline">
                  {chartData.points.length} kỳ
                </span>

                <ChartDownloadButton
                  targetRef={chartContainerRef}
                  title={`${currentRecord.meta.name} — ${chartData.metricName}`}
                  subtitle={`${VALUE_TYPE_LABELS[effectiveValueType] || effectiveValueType} (${effectiveUnit}) · ${TIMEFRAME_LABELS[effectiveTimeFrame] || effectiveTimeFrame}`}
                  fileName={`vi-mo-${currentRecord.meta.slug}-${effectiveTimeFrame}-${effectiveValueType}`}
                  size="xs"
                />
              </div>
            </div>

            <div className="relative h-64 sm:h-72 w-full">
              <ChartWatermark domain="dulieudautu.com" brandName="Dữ Liệu Đầu Tư" size="md" />
              <ResponsiveContainer width="100%" height="100%">
                {(() => {
                  const hasCompare = Boolean(chartData.compareMetricName);
                  const resolvedType: 'bar' | 'line' | 'area' =
                    chartType === 'bar'
                      ? 'bar'
                      : chartType === 'line'
                      ? 'line'
                      : hasCompare
                      ? 'line'
                      : chartData.hasNegative
                      ? 'bar'
                      : 'area';

                  const yTickFmt = (val: number) =>
                    isGrowthMode
                      ? `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val)}%`
                      : new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(val);

                  const tooltipFmt = (val: any, name: any) => [
                    formatMacroValue(Number(val), effectiveUnit),
                    name === 'compareValue' ? chartData.compareMetricName || 'So sánh' : chartData.metricName,
                  ];

                  if (resolvedType === 'bar') {
                    return (
                      <BarChart data={chartData.points} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis dataKey="period" stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#ffffff15' }} />
                        <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#ffffff15' }} tickFormatter={yTickFmt} />
                        <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.6} />
                        {currentRecord.meta.slug === 'pmi-san-xuat' && (
                          <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" strokeOpacity={0.75} />
                        )}
                        <Tooltip
                          contentStyle={{ backgroundColor: '#14171f', borderColor: '#ffffff20', borderRadius: '8px', color: '#F0F3F6', fontSize: '12px' }}
                          formatter={tooltipFmt}
                          labelFormatter={(label) => `Kỳ: ${label}`}
                        />
                        <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={28} fill="#10b981">
                          {!hasCompare &&
                            chartData.points.map((pt, idx) => (
                              <Cell key={idx} fill={(pt.value ?? 0) >= 0 ? '#10b981' : '#f43f5e'} fillOpacity={0.85} />
                            ))}
                        </Bar>
                        {hasCompare && (
                          <Bar dataKey="compareValue" radius={[3, 3, 0, 0]} maxBarSize={28} fill="#38bdf8" fillOpacity={0.85} />
                        )}
                      </BarChart>
                    );
                  }

                  if (resolvedType === 'line') {
                    return (
                      <LineChart data={chartData.points} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis dataKey="period" stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#ffffff15' }} />
                        <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#ffffff15' }} tickFormatter={yTickFmt} />
                        {currentRecord.meta.slug === 'pmi-san-xuat' && (
                          <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" strokeOpacity={0.75} />
                        )}
                        {(isGrowthMode || chartData.hasNegative) && (
                          <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.5} />
                        )}
                        <Tooltip
                          contentStyle={{ backgroundColor: '#14171f', borderColor: '#ffffff20', borderRadius: '8px', color: '#F0F3F6', fontSize: '12px' }}
                          formatter={tooltipFmt}
                          labelFormatter={(label) => `Kỳ: ${label}`}
                        />
                        <Line type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2.2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} connectNulls />
                        {hasCompare && (
                          <Line type="monotone" dataKey="compareValue" stroke="#38bdf8" strokeWidth={2.2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} connectNulls />
                        )}
                      </LineChart>
                    );
                  }

                  return (
                    <AreaChart data={chartData.points} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="macroGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                      <XAxis dataKey="period" stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#ffffff15' }} />
                      <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#ffffff15' }} tickFormatter={yTickFmt} />
                      {currentRecord.meta.slug === 'pmi-san-xuat' && (
                        <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" strokeOpacity={0.75} />
                      )}
                      {isGrowthMode && (
                        <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.5} />
                      )}
                      <Tooltip
                        contentStyle={{ backgroundColor: '#14171f', borderColor: '#ffffff20', borderRadius: '8px', color: '#F0F3F6', fontSize: '12px' }}
                        formatter={tooltipFmt}
                        labelFormatter={(label) => `Kỳ: ${label}`}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#10b981"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#macroGradient)"
                      />
                    </AreaChart>
                  );
                })()}
              </ResponsiveContainer>
            </div>

            {chartData.compareMetricName && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#9EACB9]">
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-xs bg-emerald-500" />
                  <span>{chartData.metricName}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-xs bg-sky-400" />
                  <span>{chartData.compareMetricName}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. BẢNG SỐ LIỆU CHUYÊN SÂU (DATA TABLE) */}
        <div className="bg-[#14171f] border border-white/8 rounded-xl overflow-hidden shadow-xs">
          <div className="p-3 border-b border-white/8 flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#F0F3F6] uppercase tracking-wider">
                Bảng Số Liệu Chi Tiết ({effectiveUnit})
              </span>
            </div>
            <span className="text-[11px] text-[#8B98A5]">
              Click vào 1 dòng để vẽ biểu đồ · Cuộn ngang xem các kỳ lịch sử
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#0e1117] text-[#8B98A5]">
                  <th className="sticky left-0 z-20 bg-[#0e1117] px-4 py-3 text-left font-semibold min-w-[260px] border-r border-white/8">
                    Chỉ tiêu kinh tế
                  </th>
                  {headers.map((hdr) => (
                    <th
                      key={hdr}
                      className="px-3 py-3 text-right font-semibold whitespace-nowrap min-w-[100px]"
                    >
                      {formatPeriodLabel(hdr, effectiveTimeFrame)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-[#D1D5DB]">
                {tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={headers.length + 1} className="px-4 py-8 text-center text-[#64748b]">
                      Không tìm thấy dữ liệu phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  tableRows.map((row) => {
                    if (row.isParentTitle) {
                      return (
                        <tr key={row.id} className="bg-white/[0.04] font-bold text-emerald-400">
                          <td
                            colSpan={headers.length + 1}
                            className="sticky left-0 z-10 px-4 py-2.5 text-left uppercase tracking-wider text-[11px]"
                          >
                            {row.name}
                          </td>
                        </tr>
                      );
                    }

                    const isSelected = activeChartMetricId === row.id;
                    const isCompared = compareMetricId === row.id;

                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedMetricId(row.id)}
                        className={cn(
                          'transition-colors cursor-pointer group',
                          isSelected
                            ? 'bg-emerald-500/10 text-emerald-300 font-semibold'
                            : isCompared
                            ? 'bg-sky-500/10 text-sky-300 font-medium'
                            : 'hover:bg-white/[0.03]'
                        )}
                      >
                        {/* Cột tên chỉ tiêu cố định (Sticky left) */}
                        <td
                          className={cn(
                            'sticky left-0 z-10 px-4 py-2.5 text-left border-r border-white/8 transition-colors',
                            isSelected
                              ? 'bg-[#182622] text-emerald-300 font-medium'
                              : isCompared
                              ? 'bg-[#15222e] text-sky-300 font-medium'
                              : 'bg-[#14171f] group-hover:bg-[#191d27] text-[#F0F3F6]'
                          )}
                          style={{ paddingLeft: `${Math.max(16, (row.level || 1) * 16)}px` }}
                        >
                          <div className="flex items-center gap-1.5">
                            {isSelected && <span className="size-1.5 rounded-full bg-emerald-400 shrink-0" />}
                            {!isSelected && isCompared && <span className="size-1.5 rounded-full bg-sky-400 shrink-0" />}
                            {row.level > 1 && <span className="text-[#64748b]">└─</span>}
                            <span className="truncate">{row.name}</span>
                          </div>
                        </td>

                        {/* Các cột số liệu theo từng kỳ */}
                        {headers.map((_, colIdx) => {
                          const point = row.data?.[colIdx];
                          const val = point ? point[1] : null;
                          return (
                            <td
                              key={colIdx}
                              className={cn(
                                'px-3 py-2.5 text-right font-mono whitespace-nowrap',
                                val !== null && val < 0 && 'text-rose-400 font-semibold',
                                isGrowthMode && val !== null && val > 0 && 'text-emerald-400 font-medium'
                              )}
                            >
                              {val !== null
                                ? isGrowthMode
                                  ? `${val > 0 ? '+' : ''}${formatMacroValue(val, '%')}`
                                  : formatMacroValue(val)
                                : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
