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
