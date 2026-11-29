/**
 * Pure client-safe helpers & lightweight types for stock metadata.
 * Kept separate from `lib/longlivestock.ts` so client components never bundle
 * multi-megabyte server JSON files (company_core_cards.json, longlive_manifest.json).
 */

export interface LiteStockItem {
  t: string
  n: string
  e: string
  s: string
  g?: string
  s2?: string
}

/** Chuẩn hóa xâu tìm kiếm không dấu */
export function removeVietnameseAccents(str: string): string {
  try {
    return (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toUpperCase()
  } catch {
    return (str || '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase()
  }
}
