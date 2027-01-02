'use client'

import React, { useState, useEffect } from 'react'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts'
import type { CompanyFullProfileData } from '@/lib/company-profile-types'
import {
  Users,
  GitBranch,
  ChevronDown,
  ChevronUp,
  Globe,
  Landmark,
  PieChart as PieIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface CompanyProfileEnhancementProps {
  symbol: string
  data: CompanyFullProfileData | null
}

function fmtNum(n: number | null | undefined): string {
  if (n == null || isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('vi-VN')
}

export function CompanyProfileEnhancement({ symbol, data }: CompanyProfileEnhancementProps) {
  const [profileData, setProfileData] = useState<CompanyFullProfileData | null>(data)
  const [loading, setLoading] = useState(!data)
  const [showAllShareholders, setShowAllShareholders] = useState(false)
  const [showAllSubsidiaries, setShowAllSubsidiaries] = useState(false)

  useEffect(() => {
    setShowAllShareholders(false)
    setShowAllSubsidiaries(false)
    if (data) {
      setProfileData(data)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setProfileData(null)
    setLoading(true)
    fetch(`/api/stock/${encodeURIComponent(symbol)}/profile`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.data) {
          setProfileData(res.data)
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('[CompanyProfileEnhancement] Lỗi tải hồ sơ:', err)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [symbol, data])

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse p-6 rounded-2xl border border-border bg-card">
        <div className="h-6 w-48 rounded bg-muted/60" />
        <div className="h-40 rounded-xl bg-muted/40" />
      </div>
    )
  }

  if (!profileData) return null

  const { ownership, subsidiaries } = profileData

  // 1. Cổ đông
  const allShareholders = ownership?.shareholders || []
  const pieChartData = (ownership?.pieChartData || []).filter(
    (item) => Number.isFinite(Number(item?.value)) && Number(item.value) > 0
  )
  const foreignPct =
    Number.isFinite(Number(ownership?.foreign)) && Number(ownership.foreign) >= 0 && Number(ownership.foreign) <= 100
      ? Number(ownership.foreign)
      : 0
  const statePct =
    Number.isFinite(Number(ownership?.state)) && Number(ownership.state) >= 0 && Number(ownership.state) <= 100
      ? Number(ownership.state)
      : 0
  const otherPct =
    Number.isFinite(Number(ownership?.other)) && Number(ownership.other) >= 0 && Number(ownership.other) <= 100
      ? Number(ownership.other)
      : Math.max(0, 100 - foreignPct - statePct)
  const displayedShareholders = showAllShareholders ? allShareholders : allShareholders.slice(0, 8)

  // 2. Công ty con & liên kết
  const safeSubsidiaries = subsidiaries || []
  const conList = safeSubsidiaries.filter((s) => s.type === 'subsidiary')
  const lkList = safeSubsidiaries.filter((s) => s.type === 'associate')
  const displayedSubsidiaries = showAllSubsidiaries ? safeSubsidiaries : safeSubsidiaries.slice(0, 6)

  if (allShareholders.length === 0 && safeSubsidiaries.length === 0) {
    return null
  }

  return (
    <div className="w-full space-y-6">
      {/* ══════════════════════════════════════════════════════════ */}
      {/* 1. KHỐI CƠ CẤU CỔ ĐÔNG                                   */}
      {/* ══════════════════════════════════════════════════════════ */}
      {allShareholders.length > 0 && (
        <div className="w-full rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs">
          <div className="flex items-center justify-between border-b border-border/60 pb-4 mb-6">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <PieIcon className="size-4.5" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wider text-foreground">
                  Cơ Cấu Cổ Đông {symbol}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Danh sách các cổ đông lớn và tỷ trọng phân bổ sở hữu
                </p>
              </div>
            </div>
            <span className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-semibold text-muted-foreground">
              {allShareholders.length} cổ đông
            </span>
          </div>

          <div className="w-full flex flex-col lg:flex-row gap-6 lg:gap-8 items-stretch">
            {/* CỘT TRÁI: BIỂU ĐỒ TRÒN & 3 THẺ TỶ LỆ */}
            <div className="w-full lg:w-[38%] shrink-0 flex flex-col justify-between space-y-5 lg:border-r lg:border-border/60 lg:pr-8">
              <div className="w-full h-[220px] flex items-center justify-center">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={85}
                      paddingAngle={2}
                      dataKey="value"
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell key={`slice-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        Number.isFinite(Number(val)) ? `${Number(val).toFixed(2)}%` : '—',
                        name,
                      ]}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {pieChartData.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 truncate">
                    <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="truncate text-muted-foreground" title={item.name}>
                      {item.name}
                    </span>
                    <span className="font-mono font-bold text-foreground text-[11px] ml-auto">
                      {Number(item.value || 0).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-border/50">
                <div className="rounded-xl border border-border/80 bg-muted/30 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-muted-foreground">
                    <Globe className="size-3 text-sky-400" />
                    <span>Nước ngoài</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-black text-sky-400">
                    {foreignPct.toFixed(2)}%
                  </div>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/30 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-muted-foreground">
                    <Landmark className="size-3 text-amber-400" />
                    <span>Nhà nước</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-black text-amber-400">
                    {statePct.toFixed(2)}%
                  </div>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/30 p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-muted-foreground">
                    <Users className="size-3 text-emerald-400" />
                    <span>Cổ đông khác</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-black text-emerald-400">
                    {otherPct.toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>

            {/* CỘT PHẢI: BẢNG CHI TIẾT CỔ ĐÔNG LỚN */}
            <div className="w-full lg:w-[62%] flex-1 min-w-0 flex flex-col justify-between">
              <div className="w-full overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 w-[45%]">Cổ đông</th>
                      <th className="px-4 py-3 w-[25%] text-right">Số cổ phiếu</th>
                      <th className="px-4 py-3 w-[15%] text-right">Tỷ lệ</th>
                      <th className="px-4 py-3 w-[15%] text-right">Cập nhật</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {displayedShareholders.map((sh, idx) => (
                      <tr key={idx} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3 font-semibold text-foreground">
                          {sh.name}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-muted-foreground whitespace-nowrap">
                          {sh.shares}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-500 dark:text-emerald-400 whitespace-nowrap">
                          {Number.isFinite(Number(sh.rate)) ? `${Number(sh.rate).toFixed(2)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {sh.updated}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {allShareholders.length > 8 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAllShareholders(!showAllShareholders)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-4 py-1.5 text-xs font-bold text-foreground transition-colors hover:bg-muted cursor-pointer"
                  >
                    {showAllShareholders ? (
                      <>
                        <span>Thu gọn</span>
                        <ChevronUp className="size-3.5" />
                      </>
                    ) : (
                      <>
                        <span>Xem thêm ({allShareholders.length - 8} cổ đông)</span>
                        <ChevronDown className="size-3.5" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* 2. CÔNG TY CON & CÔNG TY LIÊN KẾT                         */}
      {/* ══════════════════════════════════════════════════════════ */}
      {safeSubsidiaries.length > 0 && (
        <div className="w-full rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-4 mb-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                <GitBranch className="size-4.5" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wider text-foreground">
                  Công Ty Con &amp; Công Ty Liên Kết
                </h3>
                <p className="text-xs text-muted-foreground">
                  Mạng lưới công ty thành viên, tỷ lệ sở hữu và vốn điều lệ
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {conList.length > 0 && (
                <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 font-bold text-indigo-400">
                  {conList.length} công ty con
                </span>
              )}
              {lkList.length > 0 && (
                <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 font-bold text-violet-400">
                  {lkList.length} liên kết
                </span>
              )}
            </div>
          </div>

          <div className="w-full overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 w-[15%] min-w-[110px]">Loại hình</th>
                  <th className="px-4 py-3 w-[35%] min-w-[260px]">Đơn vị</th>
                  <th className="px-4 py-3 w-[15%] text-right min-w-[120px]">Vốn điều lệ (tỷ)</th>
                  <th className="px-4 py-3 w-[15%] text-right min-w-[120px]">Vốn góp (tỷ)</th>
                  <th className="px-4 py-3 w-[15%] text-right min-w-[160px]">Tỷ lệ sở hữu (%)</th>
                  <th className="px-4 py-3 w-[10%] text-center min-w-[90px]">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {displayedSubsidiaries.map((sub, idx) => (
                  <tr key={idx} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 align-middle font-bold">
                      <span
                        className={cn(
                          'inline-block rounded-md px-2 py-0.5 text-[10.5px]',
                          sub.type === 'subsidiary'
                            ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
                            : 'bg-violet-500/15 text-violet-400 border border-violet-500/30'
                        )}
                      >
                        {sub.type === 'subsidiary' ? 'Công ty con' : 'Liên kết'}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle font-semibold text-foreground">
                      {sub.name}
                    </td>
                    <td className="px-4 py-3 align-middle text-right font-mono text-muted-foreground">
                      {sub.charterCapital > 0 ? fmtNum(sub.charterCapital) : '—'}
                    </td>
                    <td className="px-4 py-3 align-middle text-right font-mono text-muted-foreground">
                      {sub.contributedCapital > 0 ? fmtNum(sub.contributedCapital) : '—'}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      {(() => {
                        const rawRate = Number(sub.ownershipRate)
                        const validRate =
                          Number.isFinite(rawRate) && rawRate > 0 && rawRate <= 100 ? rawRate : null
                        return (
                          <div className="flex items-center justify-end gap-2.5">
                            <div className="w-20 h-2 rounded-full bg-secondary overflow-hidden">
                              <div
                                className="h-full rounded-full bg-indigo-500"
                                style={{ width: `${validRate != null ? Math.min(100, Math.max(2, validRate)) : 0}%` }}
                              />
                            </div>
                            <span className="font-mono font-bold text-foreground text-[12px] w-14 text-right">
                              {validRate != null ? `${validRate.toFixed(2)}%` : '—'}
                            </span>
                          </div>
                        )
                      })()}
                    </td>
                    <td className="px-4 py-3 align-middle text-center font-mono text-[11px] text-muted-foreground">
                      {sub.note || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {safeSubsidiaries.length > 6 && (
            <div className="flex justify-center pt-3">
              <button
                type="button"
                onClick={() => setShowAllSubsidiaries(!showAllSubsidiaries)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-4 py-1.5 text-xs font-bold text-foreground transition-colors hover:bg-muted cursor-pointer"
              >
                {showAllSubsidiaries ? (
                  <>
                    <span>Thu gọn</span>
                    <ChevronUp className="size-3.5" />
                  </>
                ) : (
                  <>
                    <span>Xem thêm ({safeSubsidiaries.length - 6} đơn vị)</span>
                    <ChevronDown className="size-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
