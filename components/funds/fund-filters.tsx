'use client'

import { Search, ChevronDown, RotateCcw, X, Sparkles } from 'lucide-react'
import { type FundCategory, FUND_CATEGORIES } from '@/lib/funds-types'

export type FundPresetKey = 'none' | 'large_aum' | 'low_fee' | 'high_cash' | 'outperform_3y'

export const FUND_PRESETS: { key: Exclude<FundPresetKey, 'none'>; label: string; title: string }[] = [
  { key: 'large_aum', label: 'Quy mô ≥ 500 tỷ', title: 'Lọc các quỹ có quy mô tài sản (AUM) từ 500 tỷ VNĐ trở lên' },
  { key: 'low_fee', label: 'Phí QL ≤ 1,5%', title: 'Lọc các quỹ có phí quản lý thường niên từ 1,5%/năm trở xuống' },
  { key: 'high_cash', label: 'Nhiều tiền mặt ≥ 15%', title: 'Lọc các quỹ đang nắm giữ từ 15% tiền mặt & tương đương tiền trở lên' },
  { key: 'outperform_3y', label: 'Lãi 3 năm ≥ 30%', title: 'Lọc các quỹ có lợi nhuận tích lũy 3 năm từ 30% trở lên' },
]

interface FundFiltersProps {
  selectedCategory: FundCategory | 'all'
  onSelectCategory: (cat: FundCategory | 'all') => void
  selectedIssuer: string
  onSelectIssuer: (issuer: string) => void
  selectedPreset?: FundPresetKey
  onSelectPreset?: (preset: FundPresetKey) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  issuers?: string[]
  hasActiveFilters?: boolean
  onResetFilters?: () => void
}

export function FundFilters({
  selectedCategory,
  onSelectCategory,
  selectedIssuer,
  onSelectIssuer,
  selectedPreset = 'none',
  onSelectPreset,
  searchQuery,
  onSearchChange,
  issuers = ['Tất cả tổ chức'],
  hasActiveFilters = false,
  onResetFilters,
}: FundFiltersProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FUND_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.key
            return (
              <button
                type="button"
                key={cat.key}
                onClick={() => onSelectCategory(cat.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                    : 'border border-white/8 bg-[#181C26] text-[#9EACB9] hover:bg-white/5 hover:text-[#F0F3F6]'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>

        {/* Select Issuer & Search Box */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <select
              value={selectedIssuer}
              onChange={(e) => onSelectIssuer(e.target.value)}
              className="w-full sm:w-auto appearance-none rounded-lg border border-white/8 bg-[#181C26] px-3 py-1.5 pr-8 text-xs font-medium text-[#F0F3F6] focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              {issuers.map((issuer) => (
                <option key={issuer} value={issuer} className="bg-[#181C26] text-white">
                  {issuer === 'Tất cả tổ chức' ? 'Chọn tổ chức phát hành' : issuer}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#9EACB9]" />
          </div>

          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm mã quỹ, tên hoặc mã CP (MBB, FPT)..."
              className="w-full sm:w-64 rounded-lg border border-white/8 bg-[#181C26] pl-8 pr-8 py-1.5 text-xs text-[#F0F3F6] placeholder-[#8B949E] focus:border-blue-500 focus:outline-none"
            />
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#8B949E]" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#8B949E] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-[#181C26] px-2.5 py-1.5 text-xs font-medium text-[#9EACB9] hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              title="Xóa toàn bộ bộ lọc"
            >
              <RotateCcw className="size-3" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Filter Presets */}
      {onSelectPreset && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-[#8B949E] mr-1">
            <Sparkles className="size-3 text-amber-400" />
            Lọc nhanh:
          </span>
          {FUND_PRESETS.map((preset) => {
            const active = selectedPreset === preset.key
            return (
              <button
                key={preset.key}
                type="button"
                title={preset.title}
                onClick={() => onSelectPreset(active ? 'none' : preset.key)}
                className={`rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer border ${
                  active
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/8 bg-[#181C26] text-[#9EACB9] hover:border-white/20 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
