'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  ExternalLink,
  PieChart,
  ShieldCheck,
  TrendingUp,
  Calculator,
  Layers,
  Scale,
  Wallet,
} from 'lucide-react'
import Link from 'next/link'
import type { Fund } from '@/lib/funds-types'
import { fmtNum, fmtPct } from '@/lib/format'
import { FundNavChart } from '@/components/funds/fund-nav-chart'
import { FundSipCalculator } from '@/components/funds/fund-sip-calculator'

type ModalTab = 'overview' | 'chart' | 'sip'

interface FundDetailModalProps {
  fund: Fund | null
  onClose: () => void
  onPinCompare?: (fund: Fund) => void
}

function retClass(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'text-[#8B949E]'
  return val >= 0 ? 'text-emerald-400' : 'text-rose-400'
}

export function FundDetailModal({ fund, onClose, onPinCompare }: FundDetailModalProps) {
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<ModalTab>('overview')

  useEffect(() => {
    setMounted(true)
  }, [])

  // Reset tab về Tổng quan mỗi khi mở quỹ mới
  useEffect(() => {
    if (fund?.id) setActiveTab('overview')
  }, [fund?.id])

  useEffect(() => {
    if (!fund) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [fund, onClose])

  if (!fund || !mounted) return null

  const maxHoldingWeight = Math.max(...fund.holdings.map((h) => h.weight), 1)
  const industries = Array.isArray(fund.industries) ? fund.industries : []
  const topIndustriesList = industries.slice(0, 8)
  const otherIndustriesWeight = Number(
    industries
      .slice(8)
      .reduce((s, x) => s + x.weight, 0)
      .toFixed(2),
  )
  const maxIndustryWeight = Math.max(...topIndustriesList.map((i) => i.weight), otherIndustriesWeight, 1)

  const hasAssetMix =
    fund.stockPercent != null ||
    fund.bondPercent != null ||
    fund.cashPercent != null ||
    fund.otherPercent != null

  const assetSegments = hasAssetMix
    ? [
        { label: 'Cổ phiếu', value: fund.stockPercent ?? 0, color: 'bg-emerald-500', text: 'text-emerald-400' },
        { label: 'Trái phiếu', value: fund.bondPercent ?? 0, color: 'bg-amber-500', text: 'text-amber-300' },
        { label: 'Tiền mặt', value: fund.cashPercent ?? 0, color: 'bg-sky-400', text: 'text-sky-300' },
        { label: 'Khác', value: fund.otherPercent ?? 0, color: 'bg-slate-500', text: 'text-slate-300' },
      ].filter((s) => s.value > 0)
    : []

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'equity':
        return 'Quỹ Cổ Phiếu'
      case 'bond':
        return 'Quỹ Trái Phiếu'
      case 'balanced':
        return 'Quỹ Cân Bằng'
      default:
        return category
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết quỹ ${fund.code}`}
      onClick={onClose}
      className="portal-modal-overlay fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200"
      style={{ zIndex: 999999 }}
    >
      <div
        className="portal-modal-content relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-white/10 bg-[#161922] shadow-2xl overflow-hidden text-[#D0D7DE]"
        style={{ zIndex: 1000000 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header modal */}
        <div className="border-b border-white/8 bg-[#1A1E29] px-5 pt-4 pb-3 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-400 border border-emerald-500/30">
                  {fund.code}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-[#9EACB9]">
                  {getCategoryLabel(fund.category)}
                </span>
                {fund.riskLevel && (
                  <span className="rounded bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">
                    Rủi ro: {fund.riskLevel}
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-base font-bold text-[#F0F3F6] sm:text-xl">{fund.name}</h2>
              <p className="text-xs text-[#9EACB9]">
                Quản lý bởi: <span className="font-semibold text-emerald-400">{fund.issuer}</span>
                {fund.issuerFullName &&
                  fund.issuerFullName.toLowerCase() !== fund.issuer.toLowerCase() && (
                    <span className="text-[#8B949E]"> · {fund.issuerFullName}</span>
                  )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="rounded-lg p-1.5 text-[#9EACB9] transition-colors hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Modal Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {(
              [
                { key: 'overview', label: 'Tổng quan & Danh mục', icon: PieChart },
                { key: 'chart', label: 'Biểu đồ NAV vs VN-Index', icon: TrendingUp },
                { key: 'sip', label: 'Giả lập Đầu tư SIP', icon: Calculator },
              ] as const
            ).map((t) => {
              const Icon = t.icon
              const active = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                      : 'bg-white/[0.04] text-[#9EACB9] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="size-3.5" />
                  <span>{t.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Modal body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'overview' && (
            <>
              {/* Thông tin thống kê nhanh */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded-xl border border-white/6 bg-white/[0.02] p-3 text-center">
                  <div className="text-[11px] text-[#9EACB9]">Giá NAV gần nhất</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#F0F3F6]">
                    {fmtNum(fund.nav, 0)} đ
                  </div>
                  <div className="text-[10px] text-[#8B949E] mt-0.5">Ngày {fund.navDate}</div>
                </div>

                <div className="rounded-xl border border-white/6 bg-white/[0.02] p-3 text-center">
                  <div className="text-[11px] text-[#9EACB9]">Lợi nhuận 1 năm</div>
                  <div className={`mt-1 font-mono text-base font-bold ${retClass(fund.return1Y)}`}>
                    {fmtPct(fund.return1Y, 2)}
                  </div>
                  <div className="text-[10px] text-[#8B949E] mt-0.5">
                    6T: {fmtPct(fund.return6M, 1)}
                  </div>
                </div>

                <div className="rounded-xl border border-white/6 bg-white/[0.02] p-3 text-center">
                  <div className="text-[11px] text-[#9EACB9]">Lợi nhuận 3 năm</div>
                  <div className={`mt-1 font-mono text-base font-bold ${retClass(fund.return3Y)}`}>
                    {fmtPct(fund.return3Y, 2)}
                  </div>
                  <div className="text-[10px] text-[#8B949E] mt-0.5">
                    CAGR: {fmtPct(fund.cagr3Y, 1)}/năm
                  </div>
                </div>

                <div className="rounded-xl border border-white/6 bg-white/[0.02] p-3 text-center">
                  <div className="text-[11px] text-[#9EACB9]">Lợi nhuận 5 năm</div>
                  <div className={`mt-1 font-mono text-base font-bold ${retClass(fund.return5Y)}`}>
                    {fmtPct(fund.return5Y, 2)}
                  </div>
                  <div className="text-[10px] text-[#8B949E] mt-0.5">
                    YTD: {fmtPct(fund.ytdReturn, 2)}
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-1 rounded-xl border border-white/6 bg-white/[0.02] p-3 text-center">
                  <div className="text-[11px] text-[#9EACB9]">Từ khi lập</div>
                  <div className={`mt-1 font-mono text-base font-bold ${retClass(fund.returnInception)}`}>
                    {fmtPct(fund.returnInception, 2)}
                  </div>
                  <div className="text-[10px] text-[#8B949E] mt-0.5">
                    {fund.inceptionDate ? `Từ ${fund.inceptionDate}` : 'Từ khi thành lập'}
                  </div>
                </div>
              </div>

              {/* Mô tả & Thông tin quy mô */}
              <div className="rounded-xl border border-white/6 bg-white/[0.02] p-4 text-xs">
                <p className="leading-relaxed text-[#D0D7DE]">
                  {fund.description || 'Quỹ đầu tư mở được quản lý chuyên nghiệp theo quy định UBCKNN.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 pt-3 border-t border-white/6 text-[#9EACB9]">
                  {fund.aumBillionVnd != null && fund.aumBillionVnd > 0 && (
                    <div>
                      Quy mô tài sản (AUM):{' '}
                      <span className="font-semibold text-[#F0F3F6]">
                        ~{fmtNum(fund.aumBillionVnd, fund.aumBillionVnd < 100 ? 1 : 0)} tỷ VNĐ
                      </span>
                    </div>
                  )}
                  {fund.managementFee != null && fund.managementFee > 0 && (
                    <div>
                      Phí quản lý:{' '}
                      <span className="font-semibold text-[#F0F3F6]">
                        {fund.managementFee}% / năm
                      </span>
                    </div>
                  )}
                  {fund.buyMinVnd != null && fund.buyMinVnd > 0 && (
                    <div>
                      Mua tối thiểu:{' '}
                      <span className="font-semibold text-[#F0F3F6]">
                        {fmtNum(fund.buyMinVnd, 0)} đ
                      </span>
                    </div>
                  )}
                  {fund.inceptionDate && (
                    <div>
                      Ngày thành lập:{' '}
                      <span className="font-semibold text-[#F0F3F6]">{fund.inceptionDate}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Cơ cấu phân bổ tài sản (Cổ phiếu / Trái phiếu / Tiền mặt) */}
              {assetSegments.length > 0 && (
                <div className="rounded-xl border border-white/8 bg-[#141720] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-[#F0F3F6]">
                      <Wallet className="size-3.5 text-sky-400" />
                      Cơ cấu phân bổ tài sản
                    </span>
                    {fund.holdingsReportDate && (
                      <span className="text-[11px] text-[#8B949E]">
                        Kỳ báo cáo {fund.holdingsReportDate}
                      </span>
                    )}
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    {assetSegments.map((seg) => (
                      <div
                        key={seg.label}
                        className={seg.color}
                        style={{ width: `${Math.min(100, seg.value)}%` }}
                        title={`${seg.label}: ${seg.value.toFixed(2)}%`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                    {assetSegments.map((seg) => (
                      <div key={seg.label} className="inline-flex items-center gap-1.5">
                        <span className={`size-2 rounded-full ${seg.color}`} />
                        <span className="text-[#9EACB9]">{seg.label}:</span>
                        <span className={`font-mono font-bold ${seg.text}`}>
                          {seg.value.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Cơ cấu phân bổ ngành đầy đủ */}
              {topIndustriesList.length > 0 && (
                <div className="rounded-xl border border-white/8 bg-[#141720] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-[#F0F3F6]">
                      <Layers className="size-3.5 text-blue-400" />
                      Phân bổ theo Ngành nghề ({industries.length} ngành)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs">
                    {topIndustriesList.map((ind) => (
                      <div key={ind.industry} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#D0D7DE] truncate">{ind.industry}</span>
                          <span className="font-mono font-semibold text-blue-400 shrink-0">
                            {ind.weight.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${Math.min(100, (ind.weight / maxIndustryWeight) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                    {otherIndustriesWeight > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#8B949E]">Các ngành khác ({industries.length - 8})</span>
                          <span className="font-mono font-semibold text-[#9EACB9] shrink-0">
                            {otherIndustriesWeight.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-slate-500"
                            style={{
                              width: `${Math.min(100, (otherIndustriesWeight / maxIndustryWeight) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Top danh mục nắm giữ */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-[#F0F3F6]">
                    <PieChart className="size-4 text-emerald-400" />
                    Danh mục tài sản &amp; Top cổ phiếu nắm giữ
                  </h4>
                  <span className="text-xs text-[#9EACB9]">
                    {fund.holdingsReportDate ? `Báo cáo ${fund.holdingsReportDate} · ` : ''}
                    {fund.holdings.length} tài sản chính
                  </span>
                </div>

                {fund.holdings.length === 0 ? (
                  <div className="rounded-xl border border-white/8 bg-[#141720] p-6 text-center text-xs text-[#8B949E]">
                    Chưa có dữ liệu danh mục nắm giữ chi tiết cho quỹ này từ báo cáo gần nhất.
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-white/8 bg-[#141720]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/6 bg-white/[0.02] text-[11px] text-[#9EACB9]">
                          <th className="py-2.5 pl-4 pr-2">Mã tài sản</th>
                          <th className="py-2.5 px-3">Tên tài sản</th>
                          <th className="py-2.5 px-3">Ngành nghề</th>
                          <th className="py-2.5 pl-3 pr-4 text-right">Tỷ trọng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {fund.holdings.map((h, idx) => {
                          const cleanSym = (h.symbol || '').trim().toUpperCase()
                          const isStock =
                            h.assetType === 'bond'
                              ? false
                              : h.assetType === 'stock'
                                ? true
                                : /^[A-Z]{3}$/.test(cleanSym) && h.industry !== 'Trái phiếu'
                          return (
                            <tr key={`${h.symbol}-${idx}`} className="hover:bg-white/[0.02]">
                              <td className="py-2.5 pl-4 pr-2 font-mono font-bold">
                                {isStock ? (
                                  <Link
                                    href={`/stock/${cleanSym}`}
                                    className="text-emerald-400 hover:underline inline-flex items-center gap-1"
                                  >
                                    {cleanSym}
                                    <ExternalLink className="size-2.5 opacity-70" />
                                  </Link>
                                ) : (
                                  <span className="text-amber-400">{h.symbol}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-[#F0F3F6]">{h.name}</td>
                              <td className="py-2.5 px-3 text-[#9EACB9]">{h.industry}</td>
                              <td className="py-2.5 pl-3 pr-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <div className="h-1.5 w-12 overflow-hidden rounded-full bg-white/10">
                                    <div
                                      className="h-full rounded-full bg-emerald-500"
                                      style={{ width: `${Math.min(100, (h.weight / maxHoldingWeight) * 100)}%` }}
                                    />
                                  </div>
                                  <span className="font-mono font-semibold text-emerald-400">
                                    {h.weight.toFixed(1)}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'chart' && (
            <FundNavChart fund1={fund} defaultRange="1Y" height={280} />
          )}

          {activeTab === 'sip' && <FundSipCalculator fund={fund} />}
        </div>

        {/* Footer modal */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-[#1A1E29] px-5 py-3 text-xs text-[#9EACB9]">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="size-4 text-emerald-400" />
            <span>Quỹ mở được UBCKNN cấp phép hoạt động</span>
          </div>
          <div className="flex items-center gap-2">
            {onPinCompare && (
              <button
                type="button"
                onClick={() => {
                  onPinCompare(fund)
                  onClose()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/35 bg-blue-500/15 px-3 py-1.5 font-semibold text-blue-300 transition-colors hover:bg-blue-500/25 hover:text-white cursor-pointer"
              >
                <Scale className="size-3.5" />
                <span>Đưa vào So sánh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-white/10 px-4 py-1.5 font-medium text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
