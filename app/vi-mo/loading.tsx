import { SiteHeader } from '@/components/site-header';

export default function MacroLoading() {
  return (
    <div className="min-h-screen bg-[#0f1218] text-[#F0F3F6] flex flex-col">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-[1720px] px-3 sm:px-6 pt-4 pb-16">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Desktop Sidebar Skeleton */}
          <aside className="hidden lg:flex w-72 shrink-0 flex-col gap-3 rounded-xl border border-white/8 bg-[#14171f] p-3">
            <div className="flex items-center justify-between pb-2 border-b border-white/8">
              <div className="h-6 w-32 rounded bg-white/10 animate-pulse" />
              <div className="h-5 w-16 rounded-full bg-emerald-500/15 animate-pulse" />
            </div>
            <div className="h-8 w-full rounded-lg bg-white/5 animate-pulse" />
            <div className="space-y-2 pt-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="h-8 w-full rounded-lg bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          </aside>

          {/* Main Content Skeleton */}
          <section className="flex-1 flex flex-col gap-4 min-w-0">
            {/* 6 KPI Cards Skeleton */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-white/8 bg-[#14171f] p-3 space-y-2">
                  <div className="flex justify-between">
                    <div className="h-3 w-20 rounded bg-white/10 animate-pulse" />
                    <div className="h-3 w-10 rounded bg-white/5 animate-pulse" />
                  </div>
                  <div className="h-6 w-24 rounded bg-emerald-500/15 animate-pulse" />
                  <div className="h-3 w-28 rounded bg-white/5 animate-pulse" />
                </div>
              ))}
            </div>

            {/* Banner Skeleton */}
            <div className="rounded-xl border border-white/8 bg-[#14171f] p-4 space-y-2">
              <div className="h-4 w-48 rounded bg-white/10 animate-pulse" />
              <div className="h-6 w-64 rounded bg-white/15 animate-pulse" />
              <div className="h-3 w-96 max-w-full rounded bg-white/5 animate-pulse" />
            </div>

            {/* Chart Skeleton */}
            <div className="rounded-xl border border-white/8 bg-[#14171f] p-4 space-y-3">
              <div className="flex justify-between">
                <div className="h-4 w-52 rounded bg-white/10 animate-pulse" />
                <div className="h-6 w-32 rounded bg-white/5 animate-pulse" />
              </div>
              <div className="h-64 sm:h-72 w-full rounded-lg bg-[#0e1117] border border-white/5 animate-pulse" />
            </div>

            {/* Table Skeleton */}
            <div className="rounded-xl border border-white/8 bg-[#14171f] p-4 space-y-2.5">
              <div className="h-4 w-44 rounded bg-white/10 animate-pulse" />
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-8 w-full rounded bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
