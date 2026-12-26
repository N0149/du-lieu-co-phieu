'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { ArrowUpDown, ArrowUp, ArrowDown, Info, RotateCcw } from 'lucide-react'
import type { Fund } from '@/lib/funds-types'
import { fmtNum, fmtPct } from '@/lib/format'

type SortField =
  | 'nav'
  | 'ytdReturn'
  | 'return1Y'
  | 'return3Y'
  | 'returnInception'
  | 'managementFee'
  | 'name'
type SortOrder = 'asc' | 'desc'

interface FundTableProps {
  funds: Fund[]
  onSelectFund: (fund: Fund) => void
  onResetFilters?: () => void
}

export function FundTable({ funds, onSelectFund, onResetFilters }: FundTableProps) {
  const [sortField, setSortField] = useState<SortField>('ytdReturn')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')

  const handleSort = (field: SortField) => {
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
      const aValid = typeof aVal === 'number' && Number.isFinite(aVal) && (sortField !== 'managementFee' || aVal > 0)
      const bValid = typeof bVal === 'number' && Number.isFinite(bVal) && (sortField !== 'managementFee' || bVal > 0)

      // Luôn đẩy các quỹ chưa có dữ liệu (null) xuống cuối bảng bất kể asc hay desc
      if (aValid && !bValid) return -1
      if (!aValid && bValid) return 1
      if (!aValid && !bValid) return 0

      return sortOrder === 'asc'
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number)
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

  return (
    <div className="overflow-hidden rounded-xl border border-white/8 bg-[#181C26] shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/6 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-[#9EACB9]">
              <th
                onClick={() => handleSort('name')}
                className="cursor-pointer py-3 pl-5 pr-3 transition-colors hover:text-white"
              >
                <div className="flex items-center gap-1.5">
                  <span>Tên Quỹ</span>
                  {getSortIcon('name')}
                </div>
              </th>

              <th className="py-3 px-3">Tổ chức</th>

              <th className="py-3 px-3 min-w-[180px]">Top 3 Nắm Giữ</th>

              <th
                onClick={() => handleSort('nav')}
                className="cursor-pointer py-3 px-3 text-right transition-colors hover:text-white"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>Giá NAV</span>
                  {getSortIcon('nav')}
                </div>
              </th>

              <th
                onClick={() => handleSort('ytdReturn')}
                className="cursor-pointer py-3 px-3 text-right transition-colors hover:text-white"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>YTD</span>
                  {getSortIcon('ytdReturn')}
                </div>
              </th>

              <th
                onClick={() => handleSort('return1Y')}
                className="cursor-pointer py-3 px-3 text-right transition-colors hover:text-white"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>1 Năm</span>
                  {getSortIcon('return1Y')}
                </div>
              </th>

              <th
                onClick={() => handleSort('return3Y')}
                className="cursor-pointer py-3 px-3 text-right transition-colors hover:text-white"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>3 Năm</span>
                  {getSortIcon('return3Y')}
                </div>
              </th>

              <th
                onClick={() => handleSort('returnInception')}
                className="cursor-pointer py-3 px-3 text-right transition-colors hover:text-white"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>Từ khi lập</span>
                  {getSortIcon('returnInception')}
                </div>
              </th>

              <th
                onClick={() => handleSort('managementFee')}
                className="cursor-pointer py-3 pl-3 pr-5 text-right transition-colors hover:text-white"
                title="Phí quản lý thường niên (%/năm)"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>Phí QL</span>
                  {getSortIcon('managementFee')}
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-white/6 text-[#D0D7DE]">
            {sortedFunds.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-[#8B949E]">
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
              sortedFunds.map((fund) => (
                <tr
                  key={fund.id}
                  onClick={() => onSelectFund(fund)}
                  className="group cursor-pointer transition-colors hover:bg-white/[0.04]"
                >
                  <td className="py-3 pl-5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 font-mono text-xs font-bold text-blue-400 border border-blue-500/20 group-hover:border-blue-400/50">
                        {fund.code.slice(0, 2)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#F0F3F6] group-hover:text-blue-400">
                            {fund.code}
                          </span>
                          <span className="text-[11px] text-[#8B949E]">-</span>
                          {getCategoryBadge(fund.category)}
                        </div>
                        <div className="text-[11px] text-[#8B949E] line-clamp-1">{fund.name}</div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-3 font-medium text-[#9EACB9]">
                    <span className="inline-block rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-[#D0D7DE]">
                      {fund.issuer}
                    </span>
                  </td>

                  <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                    {fund.holdings.length === 0 ? (
                      <span className="text-[11px] text-[#6E7681]">Chưa công bố</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {fund.holdings.slice(0, 3).map((h, idx) => {
                          const sym = (h.symbol || '').trim().toUpperCase()
                          const isStock = /^[A-Z]{3}$/.test(sym) && h.industry !== 'Trái phiếu'
                          return isStock ? (
                            <Link
                              key={`${sym}-${idx}`}
                              href={`/stock/${sym}`}
                              prefetch={false}
                              className="inline-flex items-center gap-1 rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-white transition-colors"
                              title={`${h.name} (${h.industry}) · Tỷ trọng ${h.weight.toFixed(1)}%`}
                            >
                              <span>{sym}</span>
                              <span className="text-emerald-400/80 font-normal">{h.weight.toFixed(1)}%</span>
                            </Link>
                          ) : (
                            <span
                              key={`${sym}-${idx}`}
                              className="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300"
                              title={`${h.name} · Tỷ trọng ${h.weight.toFixed(1)}%`}
                            >
                              <span>{sym.slice(0, 8)}</span>
                              <span className="text-amber-400/80 font-normal">{h.weight.toFixed(1)}%</span>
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

                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <div className="font-mono font-bold text-[#F0F3F6]">{fmtNum(fund.nav, 0)} đ</div>
                    <div className="text-[10px] text-[#8B949E]">NAV {fund.navDate}</div>
                  </td>

                  <td className="py-3 px-3 text-right font-mono font-semibold whitespace-nowrap">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded ${
                        fund.ytdReturn == null
                          ? 'text-[#8B949E]'
                          : fund.ytdReturn >= 0
                            ? 'text-emerald-400 bg-emerald-500/10'
                            : 'text-rose-400 bg-rose-500/10'
                      }`}
                    >
                      {fmtPct(fund.ytdReturn, 2)}
                    </span>
                  </td>

                  <td className="py-3 px-3 text-right font-mono font-semibold whitespace-nowrap">
                    <span
                      className={
                        fund.return1Y == null
                          ? 'text-[#8B949E]'
                          : fund.return1Y >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }
                    >
                      {fmtPct(fund.return1Y, 2)}
                    </span>
                  </td>

                  <td className="py-3 px-3 text-right font-mono font-semibold whitespace-nowrap">
                    <span
                      className={
                        fund.return3Y == null
                          ? 'text-[#8B949E]'
                          : fund.return3Y >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }
                    >
                      {fmtPct(fund.return3Y, 2)}
                    </span>
                  </td>

                  <td className="py-3 px-3 text-right font-mono font-semibold whitespace-nowrap">
                    <span
                      className={
                        fund.returnInception == null
                          ? 'text-[#8B949E]'
                          : fund.returnInception >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }
                      title={`Từ ngày ${fund.inceptionDate || 'IPO'}`}
                    >
                      {fmtPct(fund.returnInception, 2)}
                    </span>
                  </td>

                  <td className="py-3 pl-3 pr-5 text-right font-mono text-[#9EACB9] whitespace-nowrap">
                    {fund.managementFee != null && fund.managementFee > 0
                      ? `${fund.managementFee.toFixed(2).replace(/\.00$/, '')}%`
                      : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-white/6 bg-white/[0.01] px-5 py-3 text-[11px] text-[#8B949E] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Info className="size-3.5" />
          <span>Click vào dòng từng quỹ để xem chi tiết toàn bộ danh mục Top Holdings, hoặc click trực tiếp vào mã cổ phiếu.</span>
        </div>
        <div>
          Hiển thị <span className="font-semibold text-white">{sortedFunds.length}</span> quỹ mở
        </div>
      </div>
    </div>
  )
}
