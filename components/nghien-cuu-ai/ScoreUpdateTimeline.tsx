import { Zap, ArrowRight, History, ExternalLink } from 'lucide-react'
import type { NghienCuuAiReport } from '@/lib/nghien-cuu-ai-service'
import { cn } from '@/lib/utils'

interface ScoreUpdateTimelineProps {
  report: Pick<
    NghienCuuAiReport,
    'ticker' | 'updateHistory' | 'updateEvents' | 'latestUpdate' | 'totalFundamentalDelta'
  >
}

export function ScoreUpdateTimeline({ report }: ScoreUpdateTimelineProps) {
  const events = report.updateEvents || []
  const history = report.updateHistory
  if (events.length === 0) return null

  const totalDelta = report.totalFundamentalDelta ?? 0
  const fmtDelta = (d: number) => `${d > 0 ? '+' : ''}${d.toFixed(1)}đ`

  return (
    <section className="rounded-xl border border-purple-500/30 bg-gradient-to-br from-purple-500/[0.08] via-[#171c29] to-[#141824] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <History className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Nhật Ký Cập Nhật Tin Mới &amp; Quá Trình Thay Đổi Điểm</span>
              <span className="rounded-full bg-purple-500/20 border border-purple-500/35 px-2 py-0.5 text-[10px] font-mono font-bold text-purple-200">
                {events.length} sự kiện
              </span>
            </h3>
            <p className="text-[11px] text-[#9EACB9]">
              Định lượng biến động điểm nội tại (tại cùng thị giá) tách biệt với biến động giá thị trường hàng ngày.
            </p>
          </div>
        </div>

        <div
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-bold border',
            totalDelta > 0
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              : totalDelta < 0
                ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                : 'bg-white/5 border-white/10 text-slate-300'
          )}
        >
          <Zap className="size-3.5" />
          <span>Tổng Δ nội tại: {fmtDelta(totalDelta)}</span>
        </div>
      </div>

      {/* Bảng Quá trình Thay đổi Điểm */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#121621]">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.03] text-[10.5px] uppercase tracking-wider text-[#9EACB9]">
              <th className="px-3 py-2 font-semibold">Ngày</th>
              <th className="px-3 py-2 font-semibold">Sự kiện / Tin mới</th>
              <th className="px-3 py-2 font-semibold">Loại</th>
              <th className="px-3 py-2 font-semibold text-right">Giá</th>
              <th className="px-3 py-2 font-semibold text-right">Điểm cũ → Mới</th>
              <th className="px-3 py-2 font-semibold text-right">Δ Nội tại</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {events.map((ev) => (
              <tr key={ev.id} className="hover:bg-white/[0.02] transition-colors">
                <td className="px-3 py-2.5 font-mono text-[#9EACB9] whitespace-nowrap align-top">
                  {ev.date}
                </td>
                <td className="px-3 py-2.5 align-top">
                  <div className="font-semibold text-white flex items-center gap-1.5 flex-wrap">
                    <span>{ev.title}</span>
                    {ev.sourceRef && /^https?:\/\//i.test(ev.sourceRef) && (
                      <a
                        href={ev.sourceRef}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[10px] text-sky-400 hover:underline font-normal"
                      >
                        <span>Nguồn</span>
                        <ExternalLink className="size-2.5" />
                      </a>
                    )}
                  </div>
                  {ev.summary && (
                    <p className="text-[11px] text-[#9EACB9] mt-0.5 leading-relaxed">{ev.summary}</p>
                  )}
                  {ev.paramDiffs && ev.paramDiffs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {ev.paramDiffs.map((d) => (
                        <span
                          key={d.field}
                          className="inline-flex items-center gap-1 rounded bg-white/[0.05] border border-white/10 px-1.5 py-0.5 text-[10px] font-mono text-slate-200"
                        >
                          <span className="text-[#9EACB9]">{d.label}:</span>
                          <span className="text-slate-400">{d.oldValue}</span>
                          <ArrowRight className="size-2.5 text-purple-300" />
                          <span className="text-white font-bold">{d.newValue}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap align-top">
                  <span className="rounded-md bg-purple-500/15 border border-purple-500/25 px-2 py-0.5 text-[10.5px] font-medium text-purple-200">
                    {ev.eventType}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-mono text-right text-slate-300 whitespace-nowrap align-top">
                  {ev.priceAtEvent.toFixed(1)}k
                </td>
                <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap align-top">
                  <span className="text-[#9EACB9]">{ev.oldScoreAtSamePrice.toFixed(1)}</span>
                  <span className="mx-1 text-[#64748B]">→</span>
                  <span className="font-bold text-white">{ev.newScoreAtSamePrice.toFixed(1)}đ</span>
                </td>
                <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap align-top">
                  <span
                    className={cn(
                      'inline-block rounded px-1.5 py-0.5 font-bold',
                      ev.fundamentalDelta > 0
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : ev.fundamentalDelta < 0
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-white/5 text-slate-400'
                    )}
                  >
                    {fmtDelta(ev.fundamentalDelta)}
                  </span>
                </td>
              </tr>
            ))}

            {/* Mốc Báo cáo định giá gốc ban đầu */}
            {history && (
              <tr className="bg-white/[0.015] text-[#9EACB9]">
                <td className="px-3 py-2 font-mono whitespace-nowrap">{history.initialDate}</td>
                <td className="px-3 py-2 font-medium">Báo cáo định giá chuyên sâu gốc (5 trụ cột)</td>
                <td className="px-3 py-2">
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10.5px]">Mốc gốc</span>
                </td>
                <td className="px-3 py-2 font-mono text-right">{history.initialPrice.toFixed(1)}k</td>
                <td className="px-3 py-2 font-mono text-right font-bold text-slate-200">
                  {history.initialScore.toFixed(1)}đ
                </td>
                <td className="px-3 py-2 font-mono text-right text-[#64748B]">—</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
