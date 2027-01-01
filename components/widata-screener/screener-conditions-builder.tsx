'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { RotateCcw, Save, Filter, X, Calculator, Pencil, Share2, Check } from 'lucide-react'
import {
  type ActiveCondition,
  type ScreenerCriterion,
  type CustomRatioConfig,
  CRITERIA_MAP,
  calcCustomRatioValue,
} from './screener-constants'
import type { ScreenerStockItem } from '@/lib/screener-data-service'
import { cn } from '@/lib/utils'

interface ScreenerConditionsBuilderProps {
  conditions: ActiveCondition[]
  stocks?: ScreenerStockItem[]
  onUpdateCondition: (
    criterionId: string,
    updates: Partial<ActiveCondition>,
  ) => void
  onRemoveCondition: (criterionId: string) => void
  onResetConditions: () => void
  onSavePreset: (name: string) => void
  onShareFilter?: () => Promise<boolean>
  onRunFilter: () => void
  onOpenCustomRatioModal?: () => void
  onEditCustomRatio?: (config: CustomRatioConfig) => void
  matchingCount: number
  hasAnyFilter?: boolean
}

/**
 * Thanh trượt 2 đầu (Dual Range Slider) chuẩn WiData
 * - Nút tròn màu trắng ở 2 đầu
 * - Dải màu xanh dương ở giữa
 * - Track mỏng trải dài 100% chiều ngang
 */
function DualRangeSlider({
  min,
  max,
  step,
  val1,
  val2,
  onChange,
}: {
  min: number
  max: number
  step: number
  val1: number
  val2: number
  onChange: (v1: number, v2: number) => void
}) {
  const [activeThumb, setActiveThumb] = useState<'min' | 'max' | null>(null)
  const clampedV1 = Math.min(max, Math.max(min, val1))
  const clampedV2 = Math.min(max, Math.max(min, val2))
  const rangeSpan = max - min || 1
  const leftPercent = Math.min(100, Math.max(0, ((clampedV1 - min) / rangeSpan) * 100))
  const rightPercent = Math.min(100, Math.max(0, ((clampedV2 - min) / rangeSpan) * 100))
  const widthPercent = Math.max(0, rightPercent - leftPercent)

  return (
    <div className="relative w-full h-5 flex items-center select-none py-1">
      {/* 1. Track nền màu xám/xanh tối */}
      <div className="absolute left-0 right-0 h-[2px] rounded-full bg-[#202b3f]" />

      {/* 2. Dải active màu xanh dương giữa 2 nút */}
      <div
        className="absolute h-[2px] bg-[#2563eb] rounded-full pointer-events-none transition-all duration-75"
        style={{
          left: `${leftPercent}%`,
          width: `${widthPercent}%`,
        }}
      />

      {/* 3. Input kéo Min (Bên trái) */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampedV1}
        onPointerDown={() => setActiveThumb('min')}
        onPointerUp={() => setActiveThumb(null)}
        onChange={(e) => {
          const v = Math.min(Number(e.target.value), clampedV2)
          onChange(v, clampedV2)
        }}
        style={{
          zIndex: activeThumb === 'min' ? 30 : leftPercent > 50 ? 20 : 10,
        }}
        className="widata-range-slider absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none cursor-pointer"
      />

      {/* 4. Input kéo Max (Bên phải) */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampedV2}
        onPointerDown={() => setActiveThumb('max')}
        onPointerUp={() => setActiveThumb(null)}
        onChange={(e) => {
          const v = Math.max(Number(e.target.value), clampedV1)
          onChange(clampedV1, v)
        }}
        style={{
          zIndex: activeThumb === 'max' ? 30 : rightPercent < 50 ? 20 : 15,
        }}
        className="widata-range-slider absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none cursor-pointer"
      />
    </div>
  )
}

/**
 * Từng dòng chỉ tiêu đã chọn
 * - Hàng trên: Tên chỉ tiêu bên trái, 2 pill input [val1 %-] [val2 %] + nút (x) bên phải
 * - Hàng dưới: DualRangeSlider full-width (chống outlier theo phân vị, hỗ trợ đầy đủ gt/lt/between/eq)
 */
function ConditionRow({
  cond,
  meta,
  sliderMin,
  sliderMax,
  onUpdate,
  onRemove,
  onEdit,
}: {
  cond: ActiveCondition
  meta: ScreenerCriterion
  sliderMin: number
  sliderMax: number
  onUpdate: (updates: Partial<ActiveCondition>) => void
  onRemove: () => void
  onEdit?: () => void
}) {
  // Ánh xạ chính xác các toán tử gt / lt / eq / between sang 2 đầu [effV1, effV2]
  const effV1 =
    cond.operator === 'lt'
      ? sliderMin
      : cond.value1
  const effV2 =
    cond.operator === 'lt'
      ? cond.value1
      : cond.operator === 'gt'
        ? sliderMax
        : cond.operator === 'eq'
          ? cond.value1
          : (cond.value2 ?? sliderMax)

  const minBound = Math.min(sliderMin, effV1)
  const maxBound = Math.max(sliderMax, effV2)

  // Local state để người dùng gõ số âm, số thập phân không bị giật
  const [text1, setText1] = useState(String(effV1))
  const [text2, setText2] = useState(String(effV2))

  useEffect(() => {
    setText1(String(effV1))
  }, [effV1])

  useEffect(() => {
    setText2(String(effV2))
  }, [effV2])

  const commitRange = (nextV1: number, nextV2: number) => {
    const low = Math.min(nextV1, nextV2)
    const high = Math.max(nextV1, nextV2)
    // Giữ toán tử mở (gt / lt) nếu người dùng chỉ giới hạn 1 đầu, chuyển sang between khi giới hạn cả 2 đầu
    if (cond.operator === 'gt' && high >= maxBound) {
      onUpdate({ operator: 'gt', value1: low, value2: undefined })
    } else if (cond.operator === 'lt' && low <= minBound) {
      onUpdate({ operator: 'lt', value1: high, value2: undefined })
    } else {
      onUpdate({ operator: 'between', value1: low, value2: high })
    }
  }

  const handleBlur1 = () => {
    let num = parseFloat(text1)
    if (isNaN(num)) num = effV1
    const nextV1 = Math.min(num, effV2)
    setText1(String(nextV1))
    commitRange(nextV1, effV2)
  }

  const handleBlur2 = () => {
    let num = parseFloat(text2)
    if (isNaN(num)) num = effV2
    const nextV2 = Math.max(num, effV1)
    setText2(String(nextV2))
    commitRange(effV1, nextV2)
  }

  return (
    <div className="group flex flex-col py-2.5 border-b border-white/5 last:border-b-0">
      {/* HÀNG TRÊN: Tên chỉ tiêu (Trái) & 2 ô pill input + nút (x) (Phải) */}
      <div className="flex items-center justify-between gap-3">
        {/* Tên chỉ tiêu */}
        <div className="flex items-center gap-1.5 min-w-0 pr-2">
          <span className="text-xs md:text-[13px] font-medium text-[#e2e8f0] truncate" title={meta.label}>
            {meta.label}
          </span>
          {cond.operator === 'gt' && (
            <span
              title="Điều kiện mở đầu trên (không giới hạn trần)"
              className="shrink-0 rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.2 text-[10px] font-mono font-semibold text-emerald-300"
            >
              ≥ {cond.value1}
            </span>
          )}
          {cond.operator === 'lt' && (
            <span
              title="Điều kiện mở đầu dưới (không giới hạn sàn)"
              className="shrink-0 rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.2 text-[10px] font-mono font-semibold text-sky-300"
            >
              ≤ {cond.value1}
            </span>
          )}
          {cond.customRatio && (
            <span className="shrink-0 rounded bg-indigo-500/25 border border-indigo-400/30 px-1.5 py-0.2 text-[10px] font-semibold text-indigo-300">
              Tùy chỉnh
            </span>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Chỉnh sửa công thức tỷ lệ"
              className="text-muted-foreground hover:text-indigo-400 transition-colors shrink-0 p-0.5"
            >
              <Pencil className="size-3" />
            </button>
          )}
        </div>

        {/* Cụm input pill & nút xóa */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Ô Min: [ value1 % - ] */}
          <div className="flex items-center rounded bg-[#202737] px-2 py-0.5 border border-white/10 hover:border-white/20 transition-colors">
            <input
              type="text"
              value={text1}
              onChange={(e) => {
                const val = e.target.value
                setText1(val)
                const num = parseFloat(val)
                if (!isNaN(num) && num <= effV2) {
                  commitRange(num, effV2)
                }
              }}
              onBlur={handleBlur1}
              className="w-13 md:w-16 bg-transparent text-right font-mono text-xs font-semibold text-white outline-none"
            />
            <span className="ml-1 text-[11px] font-medium text-slate-400 select-none">
              {meta.unit} -
            </span>
          </div>

          {/* Ô Max: [ value2 % ] */}
          <div className="flex items-center rounded bg-[#202737] px-2 py-0.5 border border-white/10 hover:border-white/20 transition-colors">
            <input
              type="text"
              value={text2}
              onChange={(e) => {
                const val = e.target.value
                setText2(val)
                const num = parseFloat(val)
                if (!isNaN(num) && num >= effV1) {
                  commitRange(effV1, num)
                }
              }}
              onBlur={handleBlur2}
              className="w-13 md:w-16 bg-transparent text-right font-mono text-xs font-semibold text-white outline-none"
            />
            <span className="ml-1 text-[11px] font-medium text-slate-400 select-none">
              {meta.unit}
            </span>
          </div>

          {/* Nút xóa tròn mờ với dấu x */}
          <button
            type="button"
            onClick={onRemove}
            title="Xóa chỉ tiêu này"
            className="flex size-5 items-center justify-center rounded-full bg-white/10 text-slate-400 hover:bg-red-500/20 hover:text-red-400 transition-colors"
          >
            <X className="size-3 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* HÀNG DƯỚI: Thanh trượt 2 đầu (Dual Slider) full-width */}
      <div className="mt-1.5 w-full">
        <DualRangeSlider
          min={minBound}
          max={maxBound}
          step={meta.step}
          val1={effV1}
          val2={effV2}
          onChange={(v1, v2) => {
            commitRange(v1, v2)
          }}
        />
      </div>
    </div>
  )
}

export function ScreenerConditionsBuilder({
  conditions,
  stocks = [],
  onUpdateCondition,
  onRemoveCondition,
  onResetConditions,
  onSavePreset,
  onShareFilter,
  onRunFilter,
  onOpenCustomRatioModal,
  onEditCustomRatio,
  matchingCount,
  hasAnyFilter,
}: ScreenerConditionsBuilderProps) {
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [shareCopied, setShareCopied] = useState(false)

  // Tính khoảng trượt thông minh (chống outlier theo phân vị P2-P98 kết hợp giới hạn chuẩn meta.min..meta.max)
  const sliderBoundsMap = useMemo(() => {
    const map = new Map<string, { min: number; max: number }>()
    if (stocks.length === 0) return map

    for (const cond of conditions) {
      let meta: ScreenerCriterion | undefined = CRITERIA_MAP.get(cond.criterionId)
      if (!meta && cond.customRatio) {
        meta = {
          id: cond.criterionId,
          label: cond.customRatio.name,
          category: 'chung',
          subCategory: 'Tỷ lệ tùy chỉnh',
          unit: cond.customRatio.unit,
          min: 0,
          max: cond.customRatio.unit === 'Tỷ VND' ? 50000 : 10,
          step: cond.customRatio.unit === '%' ? 1 : cond.customRatio.unit === 'Tỷ VND' ? 10 : 0.05,
          defaultValue: { operator: 'between', value1: 0, value2: 10 },
          description: `Tỷ lệ BCTC tùy chỉnh: ${cond.customRatio.name}`,
          getter: (s: ScreenerStockItem) => calcCustomRatioValue(s, cond.customRatio!),
        }
      }
      if (!meta) continue

      const vals: number[] = []
      for (const s of stocks) {
        const v = meta.getter(s)
        if (v != null && Number.isFinite(v)) {
          vals.push(v)
        }
      }

      if (vals.length > 0) {
        vals.sort((a, b) => a - b)
        let sMin: number
        let sMax: number
        if (vals.length >= 20) {
          const p2 = vals[Math.floor(vals.length * 0.02)]
          const p98 = vals[Math.min(vals.length - 1, Math.ceil(vals.length * 0.98))]
          sMin = cond.customRatio ? p2 : Math.max(meta.min, p2)
          sMax = cond.customRatio ? p98 : Math.min(meta.max, p98)
          // Đảm bảo khoảng trượt hợp lệ khi dữ liệu tập trung hẹp
          if (sMin >= sMax) {
            sMin = vals[0]
            sMax = vals[vals.length - 1]
          }
        } else {
          sMin = vals[0]
          sMax = vals[vals.length - 1]
        }

        if (sMin === sMax) {
          sMin = sMin - meta.step
          sMax = sMax + meta.step
        }

        map.set(cond.criterionId, {
          min: Math.floor(sMin * 100) / 100,
          max: Math.ceil(sMax * 100) / 100,
        })
      }
    }
    return map
  }, [stocks, conditions])

  const handleConfirmSave = () => {
    if (!saveName.trim()) return
    onSavePreset(saveName.trim())
    setSaveName('')
    setIsSaveModalOpen(false)
  }

  return (
    <div className="flex flex-col text-foreground">
      {/* Thẻ style cho range slider chuẩn CSS */}
      <style jsx global>{`
        .widata-range-slider::-webkit-slider-thumb {
          pointer-events: auto !important;
          -webkit-appearance: none !important;
          appearance: none !important;
          width: 14px !important;
          height: 14px !important;
          border-radius: 50% !important;
          background-color: #ffffff !important;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4) !important;
          cursor: pointer !important;
          transition: transform 0.1s ease;
        }
        .widata-range-slider::-webkit-slider-thumb:hover {
          transform: scale(1.15);
        }
        .widata-range-slider::-moz-range-thumb {
          pointer-events: auto !important;
          width: 14px !important;
          height: 14px !important;
          border-radius: 50% !important;
          background-color: #ffffff !important;
          border: none !important;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4) !important;
          cursor: pointer !important;
          transition: transform 0.1s ease;
        }
        .widata-range-slider::-moz-range-thumb:hover {
          transform: scale(1.15);
        }
        .widata-range-slider::-webkit-slider-runnable-track {
          -webkit-appearance: none !important;
          background: transparent !important;
          border: none !important;
        }
        .widata-range-slider::-moz-range-track {
          background: transparent !important;
          border: none !important;
        }
      `}</style>

      {/* Khung chứa: Header màu xanh navy chuẩn ảnh WiData */}
      <div className="overflow-hidden rounded-lg border border-[#212c42] bg-[#0e131f] shadow-sm">
        {/* Header: Thanh màu xanh navy "CHỈ TIÊU ĐÃ CHỌN" & Nút tạo tỷ lệ tùy chỉnh */}
        <div className="bg-[#1c2e56] px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              CHỈ TIÊU ĐÃ CHỌN
            </span>
            {conditions.length > 0 && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white">
                {conditions.length}
              </span>
            )}
          </div>

          {onOpenCustomRatioModal && (
            <button
              type="button"
              onClick={onOpenCustomRatioModal}
              className="flex items-center gap-1.5 rounded bg-indigo-500/25 border border-indigo-400/40 px-2.5 py-1 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/40 hover:text-white transition-all shadow-xs"
            >
              <Calculator className="size-3.5" />
              <span>+ Tự tạo tỷ lệ BCTC</span>
            </button>
          )}
        </div>

        {/* Nội dung danh sách điều kiện */}
        <div className="p-3 md:p-4 min-h-[160px]">
          {conditions.length === 0 ? (
            /* Trạng thái chưa có điều kiện */
            <div className="flex h-36 w-full flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-medium text-[#3b82f6]">
                Chọn các chỉ tiêu ở cây bên trái hoặc bấm &ldquo;+ Tự tạo tỷ lệ BCTC&rdquo; để thiết lập bộ lọc.
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Hỗ trợ kéo thanh trượt 2 đầu hoặc nhập số trực tiếp.
              </p>
            </div>
          ) : (
            /* Danh sách các dòng chỉ tiêu với slider 2 đầu */
            <div className="space-y-1">
              {conditions.map((cond) => {
                let meta: ScreenerCriterion | undefined = CRITERIA_MAP.get(cond.criterionId)
                if (!meta && cond.customRatio) {
                  meta = {
                    id: cond.criterionId,
                    label: cond.customRatio.name,
                    category: 'chung',
                    subCategory: 'Tỷ lệ tùy chỉnh',
                    unit: cond.customRatio.unit,
                    min: 0,
                    max: cond.customRatio.unit === 'Tỷ VND' ? 50000 : 10,
                    step: cond.customRatio.unit === '%' ? 1 : cond.customRatio.unit === 'Tỷ VND' ? 10 : 0.05,
                    defaultValue: { operator: 'between', value1: 0, value2: 10 },
                    description: `Tỷ lệ BCTC tùy chỉnh: ${cond.customRatio.name}`,
                    getter: (s: ScreenerStockItem) => calcCustomRatioValue(s, cond.customRatio!),
                  }
                }
                if (!meta) return null

                const bounds = sliderBoundsMap.get(cond.criterionId)
                const sliderMin = bounds ? bounds.min : meta.min
                const sliderMax = bounds ? bounds.max : meta.max

                return (
                  <ConditionRow
                    key={cond.criterionId}
                    cond={cond}
                    meta={meta}
                    sliderMin={sliderMin}
                    sliderMax={sliderMax}
                    onUpdate={(updates) => onUpdateCondition(cond.criterionId, updates)}
                    onRemove={() => onRemoveCondition(cond.criterionId)}
                    onEdit={cond.customRatio && onEditCustomRatio ? () => onEditCustomRatio(cond.customRatio!) : undefined}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Thanh nút công cụ dưới khung điều kiện */}
      <div className="mt-3 flex items-center justify-between">
        {/* Nút Đặt lại bên trái */}
        <button
          type="button"
          onClick={onResetConditions}
          disabled={!(hasAnyFilter ?? conditions.length > 0)}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <RotateCcw className="size-3.5" />
          <span>Đặt lại</span>
        </button>

        {/* Các nút hành động bên phải */}
        <div className="flex items-center gap-2">
          {/* Nút Chia sẻ liên kết bộ lọc hiện tại */}
          {onShareFilter && (
            <button
              type="button"
              onClick={async () => {
                const ok = await onShareFilter()
                if (ok) {
                  setShareCopied(true)
                  setTimeout(() => setShareCopied(false), 2000)
                }
              }}
              disabled={!(hasAnyFilter ?? conditions.length > 0)}
              title="Sao chép liên kết chia sẻ bộ lọc hiện tại"
              className="flex h-8 items-center gap-1.5 rounded border border-white/15 bg-[#1c222e] px-3 text-xs font-medium text-foreground hover:bg-[#252c3b] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              {shareCopied ? (
                <Check className="size-3.5 text-emerald-400" />
              ) : (
                <Share2 className="size-3.5 text-muted-foreground" />
              )}
              <span>{shareCopied ? 'Đã sao chép' : 'Chia sẻ'}</span>
            </button>
          )}

          {/* Nút Lưu bộ lọc */}
          <button
            type="button"
            onClick={() => setIsSaveModalOpen(true)}
            disabled={conditions.length === 0}
            className="flex h-8 items-center gap-1.5 rounded border border-white/15 bg-[#1c222e] px-3 text-xs font-medium text-foreground hover:bg-[#252c3b] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Save className="size-3.5 text-muted-foreground" />
            <span>Lưu bộ lọc</span>
          </button>

          {/* Nút Lọc dữ liệu */}
          <button
            type="button"
            onClick={onRunFilter}
            className="flex h-8 items-center gap-2 rounded bg-[#2563eb] px-4 text-xs font-semibold text-white shadow hover:bg-[#1d4ed8] active:scale-95 transition-all"
          >
            <Filter className="size-3.5 fill-current" />
            <span>Lọc dữ liệu</span>
            {matchingCount != null && (
              <span className="ml-0.5 rounded-full bg-black/25 px-1.5 py-0.2 font-mono text-[10px]">
                {matchingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Modal Lưu bộ lọc cá nhân */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#1b202a] p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-foreground">Lưu bộ lọc cá nhân</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Nhập tên gợi nhớ để lưu các điều kiện hiện tại vào tab &quot;Cá nhân&quot;.
            </p>

            <input
              type="text"
              placeholder="VD: Cổ phiếu tăng trưởng dở dang..."
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              autoFocus
              className="mt-3 h-9 w-full rounded-md border border-white/10 bg-[#12161f] px-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="h-8 rounded-lg border border-white/10 px-3 text-xs font-medium text-muted-foreground hover:bg-white/10 hover:text-foreground"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmSave}
                disabled={!saveName.trim()}
                className="h-8 rounded-lg bg-[#2563eb] px-4 text-xs font-bold text-white shadow hover:bg-[#1d4ed8] disabled:opacity-40"
              >
                Lưu lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
