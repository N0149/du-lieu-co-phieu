'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ArrowUpDown, ArrowUp, ArrowDown, Info, RotateCcw, Scale } from 'lucide-react'
import type { Fund } from '@/lib/funds-types'
import { fmtNum, fmtPct } from '@/lib/format'

export type SortField =
  | 'nav'
  | 'aumBillionVnd'
  | 'cashPercent'
  | 'return1M'
  | 'return3M'
  | 'return6M'
  | 'ytdReturn'
  | 'return1Y'
  | 'return3Y'
  | 'cagr3Y'
  | 'return5Y'
  | 'returnInception'
  | 'managementFee'
  | 'name'

type SortOrder = 'asc' | 'desc'
type HorizonView = 'overview' | 'short' | 'long'

interface FundTableProps {
  funds: Fund[]
  defaultSortField?: SortField
  compareCodes?: [string | undefined, string | undefined]
  onPinCompare?: (fund: Fund) => void
  onSelectFund: (fund: Fund) => void
  onResetFilters?: () => void
}

function retColor(val: number | null | undefined, withBg = false): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'text-[#8B949E]'
  if (val >= 0) return withBg ? 'text-emerald-400 bg-emerald-500/10' : 'text-emerald-400'
  return withBg ? 'text-rose-400 bg-rose-500/10' : 'text-rose-400'
}

export function FundTable({
  funds,
  defaultSortField = 'ytdReturn',
  compareCodes,
  onPinCompare,
  onSelectFund,
  onResetFilters,
}: FundTableProps) {
  const [view, setView] = useState<HorizonView>('overview')
  const [sortField, setSortField] = useState<SortField>(defaultSortField)
  const [sortOrder, setSortOrder] = useState<SortOrder>(
    defaultSortField === 'name' || defaultSortField === 'managementFee' ? 'asc' : 'desc',
  )
  const userManuallySortedRef = useRef(false)

  useEffect(() => {
    if (!userManuallySortedRef.current) {
      setSortField(defaultSortField)
      setSortOrder(
        defaultSortField === 'name' || defaultSortField === 'managementFee' ? 'asc' : 'desc',
      )
    }
  }, [defaultSortField])

  const handleSort = (field: SortField) => {
    userManuallySortedRef.current = true
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder(field === 'name' || field === 'managementFee' ? 'asc' : 'desc')
    }
  }

  const sortedFunds = useMemo(() => {
    return [...funds].sort((a, b) => {
      if (sortField === 'name') {
        const cmp = a.code.localeCompare(b.code)
        return sortOrder === 'asc' ? cmp : -cmp
      }

      const aVal = a[sortField]
      const bVal = b[sortField]
      const aValid =
        typeof aVal === 'number' &&
        Number.isFinite(aVal) &&
        (sortField !== 'managementFee' || aVal > 0) &&
        (sortField !== 'aumBillionVnd' || aVal > 0)
      const bValid =
        typeof bVal === 'number' &&
        Number.isFinite(bVal) &&
        (sortField !== 'managementFee' || bVal > 0) &&
        (sortField !== 'aumBillionVnd' || bVal > 0)

      // Luôn đẩy các quỹ chưa có dữ liệu (null) xuống cuối bảng bất kể asc hay desc
      if (aValid && !bValid) return -1
      if (!aValid && bValid) return 1
      if (!aValid && !bValid) {
        return (b.return1Y ?? -999) - (a.return1Y ?? -999) || a.code.localeCompare(b.code)
      }

      const primaryDiff =
        sortOrder === 'asc'
          ? (aVal as number) - (bVal as number)
          : (bVal as number) - (aVal as number)
      if (primaryDiff !== 0) return primaryDiff

      // Tie-breaker thông minh khi bằng điểm
      return (
        (b.return1Y ?? -999) - (a.return1Y ?? -999) ||
        (b.return3Y ?? -999) - (a.return3Y ?? -999) ||
        (b.aumBillionVnd ?? -1) - (a.aumBillionVnd ?? -1) ||
        a.code.localeCompare(b.code)
      )
    })
  }, [funds, sortField, sortOrder])

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="size-3 text-[#6E7681]" />
    }
    return sortOrder === 'asc' ? (
      <ArrowUp className="size-3 text-blue-400" />
    ) : (
      <ArrowDown className="size-3 text-blue-400" />
    )
  }

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'equity':
        return <span className="text-[11px] text-emerald-400">Quỹ cổ phiếu</span>
      case 'bond':
        return <span className="text-[11px] text-amber-400">Quỹ trái phiếu</span>
      case 'balanced':
        return <span className="text-[11px] text-purple-400">Quỹ cân bằng</span>
      default:
        return null
    }
  }

  const totalCols = view === 'overview' ? 11 : view === 'short' ? 10 : 11

  return (
    <div className="overflow-hidden rounded-xl border border-white/8 bg-[#181C26] shadow-sm">
      {/* Horizon view switcher bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/6 bg-white/[0.015] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8B949E] mr-1">Khung chỉ số:</span>
          {(
            [
              { key: 'overview', label: 'Tổng quan (AUM · Tiền mặt · 1Y · 3Y)' },
              { key: 'short', label: 'Ngắn hạn (1T · 3T · 6T · YTD)' },
              { key: 'long', label: 'Dài hạn (1Y · 3Y · CAGR 3Y · 5Y)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setView(tab.key)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                view === tab.key
                  ? 'bg-blue-600/90 text-white'
                  : 'bg-white/[0.04] text-[#9EACB9] hover:bg-white/10 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="text-[11px] text-[#8B949E]">
          Đang hiển thị <strong className="text-white">{sortedFunds.length}</strong> quỹ mở
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/6 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-[#9EACB9]">
              <th
                onClick={() => handleSort('name')}
                className="sticky left-0 z-10 bg-[#181C26] cursor-pointer py-3 pl-4 pr-3 transition-colors hover:text-white min-w-[190px]"
              >
                <div className="flex items-center gap-1.5">
                  <span>Tên Quỹ</span>
                  {getSortIcon('name')}
                </div>
              </th>

              <th className="py-3 px-2.5">Tổ chức</th>

              {view === 'overview' && (
                <th className="py-3 px-2.5 min-w-[170px]">Top 3 Nắm Giữ</th>
              )}

              <th
                onClick={() => handleSort('nav')}
                className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Giá NAV</span>
                  {getSortIcon('nav')}
                </div>
              </th>

              <th
                onClick={() => handleSort('aumBillionVnd')}
                className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                title="Quy mô tổng tài sản ròng (tỷ VNĐ)"
              >
                <div className="flex items-center justify-end gap-1">
                  <span>AUM</span>
                  {getSortIcon('aumBillionVnd')}
                </div>
              </th>

              {view === 'overview' && (
                <>
                  <th
                    onClick={() => handleSort('cashPercent')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                    title="Tỷ trọng Tiền mặt & tương đương tiền (%)"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Tiền mặt</span>
                      {getSortIcon('cashPercent')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('ytdReturn')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>YTD</span>
                      {getSortIcon('ytdReturn')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('return1Y')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>1 Năm</span>
                      {getSortIcon('return1Y')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('return3Y')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>3 Năm</span>
                      {getSortIcon('return3Y')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('managementFee')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                    title="Phí quản lý thường niên (%/năm)"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Phí QL</span>
                      {getSortIcon('managementFee')}
                    </div>
                  </th>
                </>
              )}

              {view === 'short' && (
                <>
                  <th
                    onClick={() => handleSort('return1M')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>1 Tháng</span>
                      {getSortIcon('return1M')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('return3M')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>3 Tháng</span>
                      {getSortIcon('return3M')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('return6M')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>6 Tháng</span>
                      {getSortIcon('return6M')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('ytdReturn')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>YTD</span>
                      {getSortIcon('ytdReturn')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('cashPercent')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                    title="Tỷ trọng Tiền mặt & tương đương tiền (%)"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Tiền mặt</span>
                      {getSortIcon('cashPercent')}
                    </div>
                  </th>
                </>
              )}

              {view === 'long' && (
                <>
                  <th
                    onClick={() => handleSort('return1Y')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>1 Năm</span>
                      {getSortIcon('return1Y')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('return3Y')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>3 Năm</span>
                      {getSortIcon('return3Y')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('cagr3Y')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                    title="Lợi nhuận kép bình quân/năm trong 3 năm gần nhất"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>CAGR 3Y</span>
                      {getSortIcon('cagr3Y')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('return5Y')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>5 Năm</span>
                      {getSortIcon('return5Y')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('returnInception')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Từ lập</span>
                      {getSortIcon('returnInception')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('managementFee')}
                    className="cursor-pointer py-3 px-2.5 text-right transition-colors hover:text-white whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Phí QL</span>
                      {getSortIcon('managementFee')}
                    </div>
                  </th>
                </>
              )}

              <th className="py-3 pl-2 pr-4 text-center whitespace-nowrap">So sánh</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-white/6 text-[#D0D7DE]">
            {sortedFunds.length === 0 ? (
              <tr>
                <td colSpan={totalCols} className="py-10 text-center text-[#8B949E]">
                  <p>Không tìm thấy quỹ mở phù hợp với bộ lọc hiện tại.</p>
                  {onResetFilters && (
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Đặt lại bộ lọc</span>
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              sortedFunds.map((fund) => {
                const slot =
                  compareCodes?.[0] === fund.code
                    ? 1
                    : compareCodes?.[1] === fund.code
                      ? 2
                      : null

                return (
                  <tr
                    key={fund.id}
                    onClick={() => onSelectFund(fund)}
                    className="group cursor-pointer transition-colors hover:bg-white/[0.04]"
                  >
                    <td className="sticky left-0 z-10 bg-[#181C26] group-hover:bg-[#202532] transition-colors py-3 pl-4 pr-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 font-mono text-xs font-bold text-blue-400 border border-blue-500/20 group-hover:border-blue-400/50">
                          {fund.code.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[#F0F3F6] group-hover:text-blue-400">
                              {fund.code}
                            </span>
                            <span className="text-[11px] text-[#8B949E]">-</span>
                            {getCategoryBadge(fund.category)}
                          </div>
                          <div className="text-[11px] text-[#8B949E] line-clamp-1 max-w-[220px]">
                            {fund.name}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-2.5 font-medium text-[#9EACB9] whitespace-nowrap">
                      <span className="inline-block rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-[#D0D7DE]">
                        {fund.issuer}
                      </span>
                    </td>

                    {view === 'overview' && (
                      <td className="py-3 px-2.5" onClick={(e) => e.stopPropagation()}>
                        {fund.holdings.length === 0 ? (
                          <span className="text-[11px] text-[#6E7681]">Chưa công bố</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {fund.holdings.slice(0, 3).map((h, idx) => {
                              const sym = (h.symbol || '').trim().toUpperCase()
                              const isStock =
                                h.assetType === 'bond'
                                  ? false
                                  : h.assetType === 'stock'
                                    ? true
                                    : /^[A-Z]{3}$/.test(sym) && h.industry !== 'Trái phiếu'
                              return isStock ? (
                                <Link
                                  key={`${sym}-${idx}`}
                                  href={`/stock/${sym}`}
                                  prefetch={false}
                                  className="inline-flex items-center gap-1 rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-white transition-colors"
                                  title={`${h.name} (${h.industry}) · Tỷ trọng ${h.weight.toFixed(1)}%`}
                                >
                                  <span>{sym}</span>
                                  <span className="text-emerald-400/80 font-normal">
                                    {h.weight.toFixed(1)}%
                                  </span>
                                </Link>
                              ) : (
                                <span
                                  key={`${sym}-${idx}`}
                                  className="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300"
                                  title={`${h.name} · Tỷ trọng ${h.weight.toFixed(1)}%`}
                                >
                                  <span>{sym.slice(0, 8)}</span>
                                  <span className="text-amber-400/80 font-normal">
                                    {h.weight.toFixed(1)}%
                                  </span>
                                </span>
                              )
                            })}
                            {fund.holdings.length > 3 && (
                              <button
                                type="button"
                                onClick={() => onSelectFund(fund)}
                                className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-[#8B949E] hover:text-white cursor-pointer"
                                title={`Xem đủ ${fund.holdings.length} tài sản nắm giữ`}
                              >
                                +{fund.holdings.length - 3}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}

                    <td className="py-3 px-2.5 text-right whitespace-nowrap">
                      <div className="font-mono font-bold text-[#F0F3F6]">
                        {fmtNum(fund.nav, 0)} đ
                      </div>
                      <div className="text-[10px] text-[#8B949E]">NAV {fund.navDate}</div>
                    </td>

                    <td className="py-3 px-2.5 text-right font-mono whitespace-nowrap">
                      {fund.aumBillionVnd != null && fund.aumBillionVnd > 0 ? (
                        <span className="font-semibold text-[#F0F3F6]">
                          {fmtNum(fund.aumBillionVnd, fund.aumBillionVnd < 100 ? 1 : 0)}{' '}
                          <span className="text-[10px] font-normal text-[#8B949E]">tỷ</span>
                        </span>
                      ) : (
                        <span className="text-[#6E7681]">—</span>
                      )}
                    </td>

                    {view === 'overview' && (
                      <>
                        <td className="py-3 px-2.5 text-right font-mono whitespace-nowrap">
                          {fund.cashPercent != null ? (
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                fund.cashPercent >= 20
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'text-[#9EACB9]'
                              }`}
                              title={`Cổ phiếu ${fund.stockPercent ?? 0}% · Trái phiếu ${fund.bondPercent ?? 0}% · Tiền mặt ${fund.cashPercent}%`}
                            >
                              {fund.cashPercent.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-[#6E7681]">—</span>
                          )}
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={`inline-block px-1.5 py-0.5 rounded ${retColor(fund.ytdReturn, true)}`}>
                            {fmtPct(fund.ytdReturn, 2)}
                          </span>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return1Y)}>{fmtPct(fund.return1Y, 2)}</span>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return3Y)}>{fmtPct(fund.return3Y, 2)}</span>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono text-[#9EACB9] whitespace-nowrap">
                          {fund.managementFee != null && fund.managementFee > 0
                            ? `${fund.managementFee.toFixed(2).replace(/\.00$/, '')}%`
                            : '—'}
                        </td>
                      </>
                    )}

                    {view === 'short' && (
                      <>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return1M)}>{fmtPct(fund.return1M, 2)}</span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return3M)}>{fmtPct(fund.return3M, 2)}</span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return6M)}>{fmtPct(fund.return6M, 2)}</span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={`inline-block px-1.5 py-0.5 rounded ${retColor(fund.ytdReturn, true)}`}>
                            {fmtPct(fund.ytdReturn, 2)}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono whitespace-nowrap">
                          {fund.cashPercent != null ? (
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                fund.cashPercent >= 20
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'text-[#9EACB9]'
                              }`}
                            >
                              {fund.cashPercent.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-[#6E7681]">—</span>
                          )}
                        </td>
                      </>
                    )}

                    {view === 'long' && (
                      <>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return1Y)}>{fmtPct(fund.return1Y, 2)}</span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return3Y)}>{fmtPct(fund.return3Y, 2)}</span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={`inline-block px-1.5 py-0.5 rounded ${retColor(fund.cagr3Y, true)}`}>
                            {fmtPct(fund.cagr3Y, 2)}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span className={retColor(fund.return5Y)}>{fmtPct(fund.return5Y, 2)}</span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-semibold whitespace-nowrap">
                          <span
                            className={retColor(fund.returnInception)}
                            title={`Từ ngày ${fund.inceptionDate || 'IPO'}`}
                          >
                            {fmtPct(fund.returnInception, 2)}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono text-[#9EACB9] whitespace-nowrap">
                          {fund.managementFee != null && fund.managementFee > 0
                            ? `${fund.managementFee.toFixed(2).replace(/\.00$/, '')}%`
                            : '—'}
                        </td>
                      </>
                    )}

                    <td
                      className="py-3 pl-2 pr-4 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {onPinCompare && (
                        <button
                          type="button"
                          onClick={() => onPinCompare(fund)}
                          title={
                            slot
                              ? `Đang nằm ở vị trí So sánh #${slot}`
                              : `Đưa ${fund.code} lên khối So Sánh Đối Đầu`
                          }
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer border ${
                            slot === 1
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : slot === 2
                                ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                                : 'border-white/10 bg-white/[0.03] text-[#9EACB9] hover:border-blue-400/40 hover:text-white'
                          }`}
                        >
                          <Scale className="size-3" />
                          <span>{slot ? `VS ${slot}` : 'So sánh'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-white/6 bg-white/[0.01] px-5 py-3 text-[11px] text-[#8B949E] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Info className="size-3.5" />
          <span>
            Click vào từng dòng quỹ để xem Cơ cấu tài sản, Cơ cấu ngành, Biểu đồ NAV vs VN-Index và Giả lập SIP.
          </span>
        </div>
        <div>
          Hiển thị <span className="font-semibold text-white">{sortedFunds.length}</span> quỹ mở
        </div>
      </div>
    </div>
  )
}
