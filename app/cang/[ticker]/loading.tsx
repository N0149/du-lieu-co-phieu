import { SiteHeader } from '@/components/site-header'

export default function StockPortDetailLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0f1218] text-[#F0F3F6]">
      <SiteHeader />

      <main className="flex-1 pb-24">
        <div className="border-b border-[#1e2430] bg-gradient-to-b from-[#0f1218] via-[#141822] to-[#0f1218] py-8 sm:py-10">
          <div className="mx-auto max-w-[1600px] px-4 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2430] pb-4">
              <div className="h-4 w-56 rounded bg-white/10 animate-pulse" />
              <div className="h-9 w-80 rounded-xl bg-white/5 animate-pulse" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-24 rounded-lg bg-teal-500/20 animate-pulse" />
                <div className="h-8 w-72 rounded-lg bg-white/10 animate-pulse" />
              </div>
              <div className="h-4 w-48 rounded bg-white/5 animate-pulse" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-1">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-[#1e2430] bg-[#161a22] p-4 space-y-2.5"
                >
                  <div className="h-3 w-28 rounded bg-white/5 animate-pulse" />
                  <div className="h-8 w-32 rounded bg-white/10 animate-pulse" />
                  <div className="h-3 w-24 rounded bg-white/5 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-[1600px] px-4 pt-8 space-y-8">
          <div className="h-80 rounded-2xl border border-white/8 bg-[#161a22] animate-pulse" />
          <div className="h-72 rounded-2xl border border-white/8 bg-[#161a22] animate-pulse" />
        </div>
      </main>
    </div>
  )
}
