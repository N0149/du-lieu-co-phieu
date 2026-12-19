'use client'

import { useState } from 'react'
import {
  Bookmark,
  BookmarkPlus,
  Trash2,
  Share2,
  Check,
  CheckCircle2,
  Search,
  Filter,
  Sparkles,
} from 'lucide-react'
import { PRESET_FILTERS, type PresetFilter } from './screener-constants'
import { cn } from '@/lib/utils'

interface ScreenerSavedFiltersPanelProps {
  customPresets: PresetFilter[]
  activePresetId: string | null
  onSelectPreset: (preset: PresetFilter) => void
  onDeleteCustomPreset: (id: string) => void
}

export function ScreenerSavedFiltersPanel({
  customPresets,
  activePresetId,
  onSelectPreset,
  onDeleteCustomPreset,
}: ScreenerSavedFiltersPanelProps) {
  const [activeTab, setActiveTab] = useState<'goi_y' | 'ca_nhan'>('goi_y')
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const listForTab = activeTab === 'goi_y' ? PRESET_FILTERS : customPresets

  const filteredPresets = listForTab.filter((p) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase().trim()
    return (
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
    )
  })

  const handleShare = (preset: PresetFilter, e: React.MouseEvent) => {
    e.stopPropagation()
    const payload = {
      conditions: preset.conditions,
      exchange: preset.exchange || '',
      sector: preset.sector || '',
    }
    const encoded = encodeURIComponent(JSON.stringify(payload))
    const url = `${window.location.origin}/bo-loc?filter=${encoded}`
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(preset.id)
      setTimeout(() => setCopiedId(null), 2000)
    })
  }

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (confirm('Bạn có chắc muốn xóa bộ lọc cá nhân này?')) {
      onDeleteCustomPreset(id)
    }
  }

  return (
    <div className="flex h-full w-full flex-col border-l border-white/10 bg-[#141822] text-foreground">
      {/* Header Panel với 2 tab: Gợi ý chiến lược | Cá nhân */}
      <div className="flex items-center gap-1 border-b border-white/10 bg-[#121620] p-1.5 text-xs font-medium">
        <button
          type="button"
          onClick={() => {
            setActiveTab('goi_y')
            setSearchQuery('')
          }}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 transition-colors cursor-pointer',
            activeTab === 'goi_y'
              ? 'bg-[#20293a] text-white font-bold shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Sparkles className="size-3.5 text-amber-400" />
          <span>Gợi ý</span>
          <span className="rounded-full bg-white/10 px-1.5 py-0.2 text-[10px] font-bold">
            {PRESET_FILTERS.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('ca_nhan')
            setSearchQuery('')
          }}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 transition-colors cursor-pointer',
            activeTab === 'ca_nhan'
              ? 'bg-[#20293a] text-white font-bold shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Bookmark className="size-3.5 text-primary" />
          <span>Cá nhân</span>
          <span className="rounded-full bg-primary/20 px-1.5 py-0.2 text-[10px] font-bold text-primary">
            {customPresets.length}
          </span>
        </button>
      </div>

      {/* Ô tìm kiếm bộ lọc */}
      {listForTab.length >= 3 && (
        <div className="border-b border-white/10 bg-[#121620] p-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder={activeTab === 'goi_y' ? 'Tìm chiến lược gợi ý...' : 'Tìm bộ lọc đã lưu...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 w-full rounded border border-white/15 bg-[#1a202c] pl-7 pr-2.5 text-[11px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Danh sách bộ lọc */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {listForTab.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center p-4 text-center">
            <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
              <BookmarkPlus className="size-5" />
            </div>
            <p className="text-xs font-semibold text-foreground">Chưa có bộ lọc cá nhân</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Hãy chọn các tiêu chí BCTC và bấm nút &ldquo;Lưu bộ lọc&rdquo; để lưu lại vào đây sử dụng bất cứ lúc nào.
            </p>
          </div>
        ) : filteredPresets.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            Không tìm thấy bộ lọc phù hợp.
          </div>
        ) : (
          filteredPresets.map((preset) => {
            const isActive = preset.id === activePresetId
            const isCustom = preset.category === 'ca_nhan'
            return (
              <div
                key={preset.id}
                onClick={() => onSelectPreset(preset)}
                className={cn(
                  'group relative flex cursor-pointer flex-col rounded-lg border p-2.5 text-xs transition-all',
                  isActive
                    ? 'border-primary/50 bg-primary/10 shadow-xs'
                    : 'border-white/10 bg-[#1a202c] hover:border-white/20 hover:bg-[#202737]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isActive ? (
                      <CheckCircle2 className="size-3.5 text-primary shrink-0" />
                    ) : preset.icon ? (
                      <span className="text-xs shrink-0">{preset.icon}</span>
                    ) : (
                      <Filter className="size-3 text-muted-foreground shrink-0" />
                    )}
                    <span
                      className={cn(
                        'font-bold truncate text-xs',
                        isActive ? 'text-primary' : 'text-white',
                      )}
                      title={preset.name}
                    >
                      {preset.name}
                    </span>
                  </div>

                  {/* Nút hành động: Chia sẻ & Xóa (chỉ xóa với bộ lọc cá nhân) */}
                  <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => handleShare(preset, e)}
                      title="Sao chép liên kết chia sẻ bộ lọc"
                      className="rounded p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground transition-colors"
                    >
                      {copiedId === preset.id ? (
                        <Check className="size-3 text-positive" />
                      ) : (
                        <Share2 className="size-3" />
                      )}
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={(e) => handleDelete(preset.id, e)}
                        title="Xóa bộ lọc này"
                        className="rounded p-1 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    )}
                  </div>
                </div>

                {preset.description && activeTab === 'goi_y' && (
                  <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
                    {preset.description}
                  </p>
                )}

                {/* Thông tin số lượng tiêu chí */}
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{preset.conditions.length} điều kiện lọc</span>
                  {preset.exchange && (
                    <span className="rounded bg-white/10 px-1.5 py-0.2 text-[10px] font-medium text-slate-300">
                      {preset.exchange}
                    </span>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
