export interface MacroMeta {
  group: string;
  groupKey: string;
  name: string;
  slug: string;
  apiPath: string;
  defaultTimeFrame: string;
  defaultValueType: string;
  supportedTimeFrames: string[];
  supportedValueTypes: string[];
  unit: string;
  description: string;
  updatedAt?: string;
  latestPeriod?: string | null;
  latestValue?: number | null;
}

export interface MacroChildMetric {
  id: string;
  name: string;
  column_name?: string;
  table_name?: string;
  level?: number;
  data: [number, number | null][]; // [timestamp, value]
  child?: MacroChildMetric[];
}

export interface MacroParentGroup {
  title: string;
  child: MacroChildMetric[];
}

export interface MacroDataset {
  title: string;
  headers: string[]; // ["06-2026", "03-2026", ...]
  parent: MacroParentGroup[];
}

export interface MacroRecord {
  meta: MacroMeta;
  datasets: {
    [timeFrame: string]: {
      [valueType: string]: MacroDataset;
    };
  };
}

export interface MacroCatalog {
  total: number;
  updatedAt: string;
  indicators: MacroMeta[];
}

export interface MacroSummaryItem {
  name: string;
  slug: string;
  group: string;
  groupKey: string;
  unit: string;
  description: string;
  defaultTimeFrame: string;
  defaultValueType: string;
  latestPeriod: string | null;
  latestValue: number | null;
  previousValue?: number | null;
  latestYoyValue?: number | null;
  latestYoyPeriod?: string | null;
  previousYoyValue?: number | null;
  updatedAt: string;
}

export interface MacroSummary {
  total: number;
  updatedAt: string;
  summary: MacroSummaryItem[];
}

// Kiểm tra kiểu giá trị tăng trưởng theo %
export function isGrowthValueType(valueType: string): boolean {
  return valueType === 'yoy' || valueType === 'qoq' || valueType === 'mom';
}

// Đơn vị hiển thị thực tế theo kiểu giá trị đang chọn (YoY/QoQ/MoM luôn là '%'; CPI giá trị gốc là 'Điểm')
export function getEffectiveMacroUnit(baseUnit: string, valueType: string): string {
  if (isGrowthValueType(valueType)) return '%';
  if (baseUnit.trim() === '% / Điểm') return 'Điểm';
  return baseUnit;
}

// Định dạng số hiển thị chuẩn Việt Nam (dùng được cả Client và Server)
export function formatMacroValue(val: number | null | undefined, unit?: string): string {
  if (val === null || val === undefined || isNaN(val)) return '—';

  const abs = Math.abs(val);
  let decimals = 2;
  if (abs >= 100000) decimals = 0;
  else if (abs >= 1000) decimals = 1;
  else if (abs < 1) decimals = 2;

  const formatted = new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(val);

  if (!unit) return formatted;
  return unit === '%' ? `${formatted}%` : `${formatted} ${unit}`;
}

// Chuyển đổi mã kỳ thành nhãn dễ đọc (hỗ trợ cả MM-YYYY và DD-MM-YYYY như OMO 01-11-2026)
export function formatPeriodLabel(header: string, timeFrame: string): string {
  if (!header) return '';
  const parts = header.split('-');
  let day = '';
  let monthStr = '';
  let year = '';

  if (parts.length === 2) {
    [monthStr, year] = parts;
  } else if (parts.length === 3) {
    // DD-MM-YYYY (vd: 01-11-2026) hoặc YYYY-MM-DD
    if (parts[0].length === 4) {
      [year, monthStr, day] = parts;
    } else {
      [day, monthStr, year] = parts;
    }
  } else {
    return header;
  }

  const m = parseInt(monthStr, 10);
  if (isNaN(m) || !year) return header;

  if (timeFrame === 'daily' && day) {
    return `${day.padStart(2, '0')}/${monthStr.padStart(2, '0')}/${year}`;
  }
  if (timeFrame === 'quarterly') {
    if (m <= 3) return `Q1-${year}`;
    if (m <= 6) return `Q2-${year}`;
    if (m <= 9) return `Q3-${year}`;
    return `Q4-${year}`;
  }
  if (timeFrame === 'monthly') {
    return `T${monthStr.padStart(2, '0')}/${year}`;
  }
  if (timeFrame === 'yearly') {
    return `Năm ${year}`;
  }
  return header;
}
