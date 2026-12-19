'use client'

import React, { useState, useMemo } from 'react'
import { PortAuthority, formatDWT, formatCalls } from '@/lib/maritime-types'
import { Anchor, ChevronDown, ChevronUp, Navigation, Filter, MapPin, Eye, EyeOff, Building2 } from 'lucide-react'

interface Props {
  ports: PortAuthority[]
}

export function PortAuthoritiesStrip({ ports }: Props) {
  const [isOpen, setIsOpen] = useState<boolean>(false)
  const [selectedRegion, setSelectedRegion] = useState<string>('all')

  const regions = ['all', 'Bắc', 'Bắc Trung Bộ', 'Trung', 'Nam']

  const filteredPorts = useMemo(() => {
    if (selectedRegion === 'all') return ports
    return ports.filter((p) => p.region === selectedRegion)
  }, [ports, selectedRegion])

  return (
    <div className="rounded-xl border border-white/8 bg-[#212631] shadow-[0_4px_20px_rgba(0,0,0,0.25)] overflow-hidden transition-all duration-300">
      {/* Collapsible Header Banner */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between p-5 cursor-pointer hover:bg-white/[0.02] transition-colors select-none"
      >
        <div className="flex items-center gap-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm">
            <Building2 className="size-5" />
          </span>
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm sm:text-base font-bold text-[#F0F3F6] tracking-tight">
                Thống Kê {ports.length} Cảng Vụ Hàng Hải Toàn Quốc (Dữ Liệu Bổ Trợ)
              </h3>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] text-emerald-400 font-semibold border border-emerald-500/20">
                {ports.length} Cảng Vụ
              </span>
            </div>
            <p className="text-xs text-[#9EACB9] mt-0.5">
              {isOpen
                ? 'Nhấp để thu gọn danh mục cảng vụ'
                : 'Nhấp để mở rộng bảng theo dõi sản lượng DWT 30 ngày từng khu vực (Bắc, Trung, Nam)'}
            </p>
          </div>
        </div>

        {/* Toggle Button */}
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500/20 transition-all shrink-0 ml-2 shadow-xs"
        >
          {isOpen ? (
            <>
              <EyeOff className="size-3.5" />
              <span>Thu gọn</span>
              <ChevronUp className="size-3.5" />
            </>
          ) : (
            <>
              <Eye className="size-3.5" />
              <span>Mở rộng</span>
              <ChevronDown className="size-3.5" />
            </>
          )}
        </button>
      </div>

      {/* Expandable Body */}
      {isOpen && (
        <div className="p-4 sm:p-6 border-t border-[#1e2430] bg-[#12151c] space-y-5 animate-in fade-in zoom-in-98 duration-200">
          {/* Region Filter Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#1e2430]">
            <span className="text-xs text-slate-400 font-medium">Lọc theo khu vực địa lý:</span>
            <div className="flex flex-wrap items-center gap-1.5 bg-[#161a22] p-1 rounded-xl border border-[#1e2430] text-xs font-semibold">
              {regions.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRegion(r)}
                  className={`rounded-lg px-3 py-1.5 transition-all text-xs font-bold ${
                    selectedRegion === r
                      ? 'bg-teal-500 text-slate-950 shadow-md font-extrabold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2430]'
                  }`}
                >
                  {r === 'all' ? `Toàn quốc (${ports.length})` : r}
                </button>
              ))}
            </div>
          </div>

          {/* Grid of Port Authorities Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {filteredPorts.map((p) => {
              const calls30d = typeof p.calls_30d === 'number' ? p.calls_30d : 0
              const dwt30d = typeof p.dwt_30d === 'number' ? p.dwt_30d : 0

              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#1e2430] bg-[#161a22] p-4 shadow-sm hover:border-teal-500/40 hover:bg-[#1a1f2c] transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#12151c] px-2 py-0.5 text-[10px] font-bold text-teal-400 border border-[#1e2430]">
                        <MapPin className="size-2.5" />
                        {p.region || 'Cảng vụ'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 uppercase">{p.id}</span>
                    </div>

                    <h4 className="text-xs font-bold text-slate-100 group-hover:text-teal-300 transition-colors line-clamp-1 mb-2">
                      {p.name}
                    </h4>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[#1e2430] font-mono text-[11px]">
                    <div className="flex justify-between items-center text-slate-400">
                      <span className="font-sans text-[10px]">Lượt tàu:</span>
                      <span className="font-bold text-sky-400">
                        {calls30d > 0 ? formatCalls(calls30d) : 'Đang cập nhật'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-slate-400">
                      <span className="font-sans text-[10px]">Tổng DWT:</span>
                      <span className="font-bold text-emerald-400">
                        {dwt30d > 0 ? formatDWT(dwt30d) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
