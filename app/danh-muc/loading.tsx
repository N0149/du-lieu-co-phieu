import { SiteHeader } from '@/components/site-header'

export default function DanhMucLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground pb-16">
      <SiteHeader />
      <main className="mx-auto max-w-[1600px] px-3 sm:px-6 py-6 space-y-5">
        <div className="border-b border-white/8 pb-5 space-y-2.5">
          <div className="h-3.5 w-24 rounded bg-emerald-500/20 animate-pulse" />
          <div className="h-7 w-72 rounded bg-white/10 animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-white/5 animate-pulse" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-xl border border-white/8 bg-[#14171f] p-3.5 space-y-2">
              <div className="h-3 w-28 rounded bg-white/10 animate-pulse" />
              <div className="h-6 w-20 rounded bg-white/10 animate-pulse" />
              <div className="h-3 w-36 rounded bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>

        <div className="h-12 rounded-xl border border-white/8 bg-[#14171f] animate-pulse" />

        <div className="rounded-xl border border-white/10 bg-[#12161f] overflow-hidden">
          <div className="h-10 bg-[#0e1117] border-b border-white/10" />
          <div className="divide-y divide-white/5">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3 gap-4">
                <div className="h-4 w-16 rounded bg-white/10 animate-pulse" />
                <div className="h-4 w-48 rounded bg-white/5 animate-pulse flex-1" />
                <div className="h-4 w-20 rounded bg-white/10 animate-pulse" />
                <div className="h-4 w-16 rounded bg-white/5 animate-pulse" />
                <div className="h-4 w-16 rounded bg-white/5 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
