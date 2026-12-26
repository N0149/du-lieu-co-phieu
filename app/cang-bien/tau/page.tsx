import React from 'react'
import { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { getAllVesselsDirectory, getTrackedMaritimeTickers } from '@/lib/maritime'
import { MaritimeSubNav } from '@/components/cang-bien/MaritimeSubNav'
import { Ship, ChevronRight } from 'lucide-react'
import { VesselSearchClient } from './vessel-search-client'
import { AuthGate } from '@/components/auth/AuthGate'
import { getAuthenticatedUser } from '@/lib/auth-user-helper'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Tra Cứu Tàu Biển & Lịch Sử Cập Cảng Việt Nam | Cảng Biển & Vận Tải Biển',
  description:
    'Tìm kiếm thông tin 1.900+ tàu biển qua các cảng Việt Nam: Chiều dài (LOA), Mớn nước, Trọng tải (DWT, GRT), Cảng thường ghé và lịch sử điều động.',
  alternates: { canonical: '/cang-bien/tau' },
}

export default async function VesselSearchPage() {
  const [authUser, allVessels, trackedTickers] = await Promise.all([
    getAuthenticatedUser(),
    Promise.resolve(getAllVesselsDirectory()),
    Promise.resolve(getTrackedMaritimeTickers()),
  ])
  const isLoggedIn = Boolean(authUser)
  // Chỉ nhúng 24 tàu trang 1 (hoặc 6 thẻ preview cho khách) vào SSR HTML thay vì toàn bộ 1.900+ tàu (~450KB);
  // tìm kiếm/lọc/phân trang 1.900+ tàu tải tức thì (<5ms) qua /api/maritime/vessels
  const safeVessels = isLoggedIn ? allVessels.slice(0, 24) : allVessels.slice(0, 6)
  const vesselCountLabel = allVessels.length.toLocaleString('vi-VN')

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
                Cảng Biển &amp; Vận Tải Biển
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
                <span>HỒ SƠ {vesselCountLabel} TÀU BIỂN TOÀN CẦU &amp; VIỆT NAM</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                Tra Cứu Tàu Biển Cập Cảng Việt Nam
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
                Thông số kích thước chiều dài LOA, mớn nước, trọng tải thiết kế DWT và lịch sử điều động qua các cảng Việt Nam
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container with Search Client */}
      <div className="mx-auto max-w-[1600px] px-4 pt-8">
        <AuthGate
          isLoggedIn={isLoggedIn}
          variant="blur"
          blurHeight={300}
          title="Mở khóa Tra Cứu Tàu Biển & Lịch Sử Cập Cảng"
          subtitle={`Đăng nhập tài khoản miễn phí để tra cứu thông số kỹ thuật chi tiết (LOA, DWT, GT, Draft) và lịch sử cập cảng của toàn bộ ${vesselCountLabel} tàu biển.`}
          features={[
            `Tra cứu thông số kỹ thuật chi tiết ${vesselCountLabel} tàu biển thực tế`,
            'Lịch sử các chuyến tàu thường ghé qua các cảng Việt Nam',
            'Đăng nhập nhanh 1-click bằng Google',
          ]}
          ctaText="Đăng nhập để tra cứu tàu"
        >
          <VesselSearchClient
            initialVessels={safeVessels}
            trackedTickers={trackedTickers}
            totalCount={isLoggedIn ? allVessels.length : safeVessels.length}
            serverPaginated={isLoggedIn}
          />
        </AuthGate>
      </div>
    </main>
  </div>
)
}
