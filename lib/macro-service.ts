import path from 'path';
import { readLiveJsonFile } from './live-json-cache';
import {
  MacroMeta,
  MacroRecord,
  MacroCatalog,
  MacroSummary,
} from './macro-types';

export * from './macro-types';

const MACRO_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'macro');

// Lấy danh mục tất cả chỉ tiêu vĩ mô (RAM cache 0ms + tự làm mới theo mtimeMs)
export function getMacroCatalog(): MacroCatalog | null {
  return readLiveJsonFile<MacroCatalog | null>(path.join(MACRO_DIR, 'catalog.json'), null);
}

// Lấy bản tin tóm tắt chỉ số mới nhất (RAM cache 0ms + tự làm mới theo mtimeMs)
export function getMacroSummary(): MacroSummary | null {
  return readLiveJsonFile<MacroSummary | null>(path.join(MACRO_DIR, 'summary.json'), null);
}

function pickPrimaryChild(ds: MacroRecord['datasets'][string][string] | undefined, indicatorName: string) {
  const children = ds?.parent?.[0]?.child || [];
  return (
    children.find(
      (c) =>
        c.name &&
        (c.name.includes('Bơm/hút ròng') || c.name.toLowerCase() === indicatorName.toLowerCase()) &&
        c.data?.[0]?.[1] !== null
    ) ||
    children.find((c) => c.data && c.data.length > 0 && c.data[0][1] !== null) ||
    children[0]
  );
}

/**
 * Bản tóm tắt vĩ mô nâng cao cho KPI Cards: tự động bổ sung % YoY & kỳ liền trước từ RAM cache 0ms
 */
export function getEnrichedMacroSummary(): MacroSummary | null {
  const base = getMacroSummary();
  if (!base || !Array.isArray(base.summary)) return base;

  const enriched = base.summary.map((item) => {
    const rec = getMacroIndicator(item.slug);
    if (!rec?.datasets) return item;

    const tf = item.defaultTimeFrame;
    const vt = item.defaultValueType;
    const defaultDs = rec.datasets[tf]?.[vt];
    const primary = pickPrimaryChild(defaultDs, item.name);
    const prevVal =
      primary?.data?.[1]?.[1] !== undefined && primary?.data?.[1]?.[1] !== null
        ? Number(primary.data[1][1])
        : null;

    let latestYoyValue: number | null = item.latestYoyValue ?? null;
    let latestYoyPeriod: string | null = item.latestYoyPeriod ?? null;
    let previousYoyValue: number | null = item.previousYoyValue ?? null;

    if (vt === 'yoy') {
      latestYoyValue = item.latestValue;
      latestYoyPeriod = item.latestPeriod;
      previousYoyValue = prevVal;
    } else {
      const yoyDs = rec.datasets[tf]?.['yoy'];
      if (yoyDs?.headers?.length) {
        const yoyChild = pickPrimaryChild(yoyDs, item.name);
        if (yoyChild?.data?.length) {
          const v0 = yoyChild.data[0]?.[1];
          const v1 = yoyChild.data[1]?.[1];
          latestYoyValue = v0 !== null && v0 !== undefined ? Number(v0) : null;
          previousYoyValue = v1 !== null && v1 !== undefined ? Number(v1) : null;
          latestYoyPeriod = yoyDs.headers[0] || item.latestPeriod;
        }
      }
    }

    return {
      ...item,
      previousValue: prevVal,
      latestYoyValue,
      latestYoyPeriod,
      previousYoyValue,
    };
  });

  return {
    ...base,
    summary: enriched,
  };
}

// Lấy chi tiết toàn bộ dữ liệu của một chỉ tiêu vĩ mô theo slug (RAM cache 0ms + tự làm mới theo mtimeMs)
export function getMacroIndicator(slug: string): MacroRecord | null {
  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) return null;
  const record = readLiveJsonFile<MacroRecord | null>(path.join(MACRO_DIR, `${slug}.json`), null);
  if (!record) return null;

  // Bổ sung latestPeriod từ dataset mặc định nếu file JSON chưa điền sẵn
  if (!record.meta.latestPeriod && record.datasets) {
    const defaultTf = record.meta.defaultTimeFrame;
    const defaultVt = record.meta.defaultValueType;
    const defaultDs =
      record.datasets[defaultTf]?.[defaultVt] ||
      Object.values(record.datasets[defaultTf] || {})[0] ||
      Object.values(Object.values(record.datasets)[0] || {})[0];
    const latestHeader = defaultDs?.headers?.[0] || null;
    if (latestHeader) {
      return {
        ...record,
        meta: {
          ...record.meta,
          latestPeriod: latestHeader,
        },
      };
    }
  }

  return record;
}
