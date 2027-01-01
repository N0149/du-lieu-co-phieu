'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  MaritimeStock,
  StockCardIntelSummary,
  NON_LISTED_MARITIME_TICKERS,
  formatDWT,
} from '@/lib/maritime-types'
import {
  Ship,
  ArrowRight,
  CheckCircle,
  Layers,
  MapPin,
  Navigation,
  Crown,
  Search,
  TrendingUp,
  TrendingDown,
} from 'lucide-react'
import { useAuth } from '@/lib/use-auth'
import { VipUpgradeModal } from '@/components/auth/VipUpgradeModal'

interface Props {
  stocks: MaritimeStock[]
  stocksIntel: Record<string, StockCardIntelSummary>
}

function classifyMacroRegion(regionText?: string): 'bac' | 'trung' | 'nam' | 'other' {
  const r = (regionText || '').toLowerCase()
  if (r.includes('hải phòng') || r.includes('quảng ninh') || r.includes('bắc')) return 'bac'
  if (r.includes('đà nẵng') || r.includes('trung') || r.includes('quy nhơn')) return 'trung'
  if (
    r.includes('hcm') ||
    r.includes('hồ chí minh') ||
    r.includes('đồng nai') ||
    r.includes('vũng tàu') ||
    r.includes('cái mép') ||
    r.includes('bà rịa') ||
    r.includes('nam')
  ) {
    return 'nam'
  }
  return 'other'
}

export function MaritimeStockGrid({ stocks, stocksIntel }: Props) {
  const { isVip } = useAuth()
  const [vipModalOpen, setVipModalOpen] = useState(false)
  const [vipModalConfig, setVipModalConfig] = useState<{ title?: string; subtitle?: string }>({})
  const [typeFilter, setTypeFilter] = useState<'all' | 'pure' | 'multi'>('all')
  const [regionFilter, setRegionFilter] = useState<'all' | 'bac' | 'trung' | 'nam'>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return stocks.filter((s) => {
      const intel = stocksIntel[s.ticker.toUpperCase()] || {}
      const isPurePlay = Boolean(s.pure_play)
      if (typeFilter === 'pure' && !isPurePlay) return false
      if (typeFilter === 'multi' && isPurePlay) return false

      if (regionFilter !== 'all') {
        const regText = `${s.region || ''} ${intel.region || ''}`
        const isNationwide = regText.toLowerCase().includes('bắc') && regText.toLowerCase().includes('nam')
        const macro = classifyMacroRegion(regText)
        if (!isNationwide && macro !== regionFilter) return false
      }

      if (q) {
        const berthsText = (intel.berths || []).join(' ').toLowerCase()
        const hit =
          s.ticker.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          (s.region || '').toLowerCase().includes(q) ||
          berthsText.includes(q)
        if (!hit) return false
      }
      return true
    })
  }, [stocks, stocksIntel, typeFilter, regionFilter, searchQuery])

  return (
    <div className="space-y-5">
      {/* Header with Title & Stats */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/20 to-emerald-500/10 text-teal-400 border border-teal-500/30 shadow-md shadow-teal-500/5">
              <Ship className="size-4.5" />
            </span>
            <div>
              <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-100 flex items-center gap-2">
                <span>Mã Cổ Phiếu Cảng Biển &amp; Vận Tải Biển</span>
                <span className="text-xs font-semibold text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-500/20">
                  {filteredStocks.length}/{stocks.length} Doanh Nghiệp
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Theo dõi sản lượng DWT &amp; lượt tàu cập bến thực tế gắn liền với từng mã doanh nghiệp cảng
              </p>
            </div>
          </div>
        </div>

        {/* Quick Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px]">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã, tên cảng, bến..."
              className="w-full rounded-lg border border-white/10 bg-[#161a22] py-1.5 pl-8 pr-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-lg border border-white/10 bg-[#161a22] p-0.5 text-[11px] font-semibold">
            {(
              [
                ['all', 'Tất cả'],
                ['pure', 'Cảng thuần'],
                ['multi', 'Đa cảng'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  typeFilter === val
                    ? 'bg-teal-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-white/10 bg-[#161a22] p-0.5 text-[11px] font-semibold">
            {(
              [
                ['all', '3 Miền'],
                ['bac', 'Bắc'],
                ['trung', 'Trung'],
                ['nam', 'Nam'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRegionFilter(val)}
                className={`rounded-md px-2 py-1 transition cursor-pointer ${
                  regionFilter === val
                    ? 'bg-sky-500/25 text-sky-300 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid of Elevated Asset Cards */}
      {filteredStocks.length === 0 ? (
        <div className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-8 text-center text-xs text-slate-400 space-y-2">
          <p>Không tìm thấy doanh nghiệp cảng biển nào phù hợp với bộ lọc.</p>
          <button
            type="button"
            onClick={() => {
              setTypeFilter('all')
              setRegionFilter('all')
              setSearchQuery('')
            }}
            className="rounded-lg bg-teal-500/20 text-teal-300 px-3 py-1.5 font-semibold hover:bg-teal-500/30 transition cursor-pointer"
          >
            Xóa bộ lọc
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
        {filteredStocks.map((s) => {
          const tickerUpper = s.ticker.toUpperCase()
          const intel = stocksIntel[tickerUpper] || {}
          const berths = intel.berths || []
          const isPurePlay = Boolean(s.pure_play)
          const isNonListed = NON_LISTED_MARITIME_TICKERS.has(tickerUpper)
          const yoy = intel.yoyCallsPct

          return (
            <div
              key={s.ticker}
              className="group relative flex flex-col justify-between rounded-2xl border border-[#1e2430] bg-[#161a22] p-5 shadow-xl shadow-black/40 transition-all duration-300 hover:border-teal-500/60 hover:shadow-2xl hover:shadow-teal-500/10 hover:-translate-y-1 overflow-hidden"
            >
              {/* Subtle background glow effect on hover */}
              <div className="absolute -right-12 -top-12 size-32 rounded-full bg-teal-500/5 blur-2xl group-hover:bg-teal-500/15 transition-all pointer-events-none" />
              <div>
                {/* Top Row: Ticker & Category Badge */}
                <div className="flex items-start justify-between gap-2 mb-3 relative z-10">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold tracking-tight text-[#F0F3F6] group-hover:text-emerald-400 transition-colors">
                        {s.ticker}
                      </span>
                      {isNonListed && (
                        <span className="rounded bg-slate-700/70 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 border border-slate-600/60">
                          Chưa niêm yết
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-[#9EACB9] flex items-center gap-1">
                      <MapPin className="size-3 text-emerald-400/80 shrink-0" />
                      <span>{s.region || intel.region || 'Việt Nam'}</span>
                    </span>
                  </div>

                  {isPurePlay ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400 shrink-0">
                      <CheckCircle className="size-3 text-emerald-400" />
                      Cảng thuần
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-amber-400 shrink-0">
                      <Layers className="size-3 text-amber-400" />
                      {s.category === 'fleet' ? 'Đội tàu' : 'Đa cảng'}
                    </span>
                  )}
                </div>

                {/* Company Name */}
                <h4 className="text-sm font-bold text-[#F0F3F6] line-clamp-1 mb-2.5 group-hover:text-emerald-400 transition-colors">
                  {s.name}
                </h4>

                {/* Latest Closed Month Quick KPI */}
                {intel.latestClosedYm && (intel.latestClosedCalls || 0) > 0 && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-white/6 bg-[#12151c] px-2.5 py-1.5 text-[11px]">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block">
                        Chốt {intel.latestClosedYm}
                      </span>
                      <span className="font-mono font-bold text-slate-200">
                        {(intel.latestClosedCalls || 0).toLocaleString('vi-VN')} lượt
                        {(intel.latestClosedDwt || 0) > 0 && (
                          <span className="text-teal-400 font-semibold">
                            {' '}· {formatDWT(intel.latestClosedDwt)}
                          </span>
                        )}
                      </span>
                    </div>
                    {typeof yoy === 'number' && (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold border shrink-0 ${
                          yoy >= 0
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                        }`}
                        title="Tăng trưởng lượt tàu cùng kỳ năm trước (YoY)"
                      >
                        {yoy >= 0 ? <TrendingUp className="size-2.5" /> : <TrendingDown className="size-2.5" />}
                        {yoy >= 0 ? '+' : ''}
                        {yoy.toFixed(1)}%
                      </span>
                    )}
                  </div>
                )}

                {/* Scope Note / Description */}
                {s.scope_note && (
                  <p className="text-[11px] text-[#9EACB9] line-clamp-2 mb-3.5 leading-relaxed bg-[#1A1D26] p-2.5 rounded-lg border border-white/5">
                    {s.scope_note}
                  </p>
                )}

                {/* Attached Berths Chips */}
                {berths.length > 0 && (
                  <div className="mb-4">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[#9EACB9] mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1 text-emerald-400">
                        <Navigation className="size-3" />
                        Cầu bến ({berths.length}):
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {berths.slice(0, 3).map((b, i) => (
                        <span
                          key={i}
                          className="inline-block rounded bg-white/5 border border-white/8 px-1.5 py-0.5 text-[10px] text-[#9EACB9] font-mono truncate max-w-[130px]"
                          title={b}
                        >
                          {b}
                        </span>
                      ))}
                      {berths.length > 3 && (
                        <span className="inline-block rounded bg-white/5 px-1 py-0.5 text-[10px] text-[#9EACB9]">
                          +{berths.length - 3}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Button Link */}
              {isVip ? (
                <Link
                  href={`/cang/${s.ticker.toLowerCase()}`}
                  className="mt-2 inline-flex w-full items-center justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500 hover:text-white transition-all shadow-xs"
                >
                  <span>Xem Dữ Liệu Tàu &amp; DWT</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setVipModalConfig({
                      title: `Mở Khóa Dữ Liệu Tàu & DWT Chi Tiết Của ${s.ticker} (VIP)`,
                      subtitle: `Bóc tách sản lượng DWT theo tháng, danh sách 100+ chuyến tàu cập bến và phân tích biên lợi nhuận bến nước sâu của ${s.ticker} dành riêng cho Hội viên VIP.`,
                    })
                    setVipModalOpen(true)
                  }}
                  className="mt-2 inline-flex w-full items-center justify-between rounded-lg bg-gradient-to-r from-amber-500/15 to-amber-600/10 border border-amber-500/30 px-3 py-2 text-xs font-bold text-amber-300 hover:brightness-110 transition-all shadow-xs cursor-pointer group/btn"
                >
                  <span className="flex items-center gap-1.5">
                    <Crown className="size-3.5 text-amber-300 group-hover/btn:scale-110 transition-transform" />
                    <span>Xem Dữ Liệu Tàu &amp; DWT</span>
                  </span>
                  <span className="rounded bg-amber-500/25 px-1.5 py-0.2 text-[9px] font-black text-amber-300 border border-amber-500/40">
                    VIP
                  </span>
                </button>
              )}
            </div>
          )
        })}
      </div>
      )}

      {/* Modal Nâng Cấp VIP */}
      <VipUpgradeModal
        open={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        title={vipModalConfig.title}
        subtitle={vipModalConfig.subtitle}
      />
    </div>
  )
}
