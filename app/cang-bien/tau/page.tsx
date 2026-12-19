import React from 'react'
import { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { getDashboardSummary, formatDWT } from '@/lib/maritime'
import { MaritimeSubNav } from '@/components/cang-bien/MaritimeSubNav'
import { Ship, Search, ChevronRight, Anchor, Navigation, ArrowLeft, LayoutGrid, Database, Activity } from 'lucide-react'
import { VesselSearchClient } from './vessel-search-client'
import { AuthGate } from '@/components/auth/AuthGate'
export const metadata: Metadata = {
  title: 'Tra Cứu Tàu Biển & Lịch Sử Cập Cảng Việt Nam | Dữ Liệu Cảng Biển',
  description:
    'Tìm kiếm thông tin tàu biển qua các cảng Việt Nam: Chiều dài (LOA), Mớn nước, Trọng tải (DWT, GRT), Cảng thường ghé và lịch sử điều động.',
  alternates: { canonical: '/cang-bien/tau' },
}

export default async function VesselSearchPage() {
  const summary = getDashboardSummary()
  const calls = summary?.recent_port_calls || []

  // Aggregate unique vessels from recent calls
  const vesselMap = new Map<string, any>()
  calls.forEach((c: any) => {
    if (!vesselMap.has(c.vessel_name)) {
      vesselMap.set(c.vessel_name, {
        name: c.vessel_name,
        dwt: c.dwt || 0,
        gt: c.gt || 0,
        loa: c.loa || 0,
        draft: c.draft || 0,
        lastBerth: c.berth_name || '—',
        stockTicker: c.stock_ticker || null,
        authority: c.authority_id || 'haiphong',
        lastDate: c.call_date,
        callsCount: 1,
      })
    } else {
      const existing = vesselMap.get(c.vessel_name)
      existing.callsCount += 1
      if (!existing.dwt && c.dwt) existing.dwt = c.dwt
    }
  })

  const vessels = Array.from(vesselMap.values()).sort((a, b) => b.dwt - a.dwt)

  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-[#F0F3F6] selection:bg-teal-500 selection:text-slate-950">
      {/* Site Header */}
      <SiteHeader />

      <main className="flex-1 pb-24">
        {/* Top Banner */}
      <div className="relative border-b border-[#1e2430] bg-gradient-to-b from-[#0f1218] via-[#141822] to-[#0f1218] py-8 sm:py-10 overflow-hidden">
        {/* Ambient Glow */}
        <div className="absolute top-0 left-1/3 -translate-x-1/2 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="mx-auto max-w-[1600px] px-4 space-y-6 relative z-10">
          {/* Breadcrumb & Sub-nav */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2430] pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Link href="/" className="hover:text-slate-200 transition-colors">
                Trang chủ
              </Link>
              <ChevronRight className="size-3 text-slate-600" />
              <Link href="/cang-bien" className="hover:text-slate-200 transition-colors">
                Cảng Biển
              </Link>
              <ChevronRight className="size-3 text-slate-600" />
              <span className="text-teal-400 font-bold">Tra cứu tàu</span>
            </div>

            {/* Maritime Sub-navigation Tabs */}
            <MaritimeSubNav activeTab="tau" />
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1 text-xs font-black text-teal-300 mb-2.5">
                <Ship className="size-3.5 text-teal-400" />
                <span>HỒ SƠ TÀU BIỂN TOÀN CẦU &amp; VIỆT NAM</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                Tra Cứu Tàu Biển Cập Cảng Việt Nam
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
                Thông số kích thước chiều dài LOA, mớn nước, trọng tải thiết kế DWT và lịch sử điều động
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container with Search Client */}
      <div className="mx-auto max-w-[1600px] px-4 pt-8">
        <AuthGate
          variant="blur"
          blurHeight={300}
          title="Mở khóa Tra Cứu Tàu Biển & Lịch Sử Cập Cảng"
          subtitle="Đăng nhập tài khoản miễn phí để tra cứu thông số kỹ thuật chi tiết (LOA, DWT, GT, Draft) và lịch sử cập cảng của toàn bộ tàu biển."
          features={[
            'Tra cứu thông số kỹ thuật chi tiết hơn 2.500+ tàu biển',
            'Lịch sử các chuyến tàu thường ghé qua các cảng Việt Nam',
            'Đăng nhập nhanh 1-click bằng Google',
          ]}
          ctaText="Đăng nhập để tra cứu tàu"
        >
          <VesselSearchClient initialVessels={vessels} />
        </AuthGate>
      </div>
    </main>
  </div>
)
}
