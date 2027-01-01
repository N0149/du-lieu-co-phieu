export default function StockDetailLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      {/* Top Navigation Bar Skeleton */}
      <div className="border-b border-border/80 bg-card/80 backdrop-blur sticky top-0 z-30 px-3 sm:px-6 lg:px-8 h-14 flex items-center">
        <div className="w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-8 rounded-lg bg-muted animate-pulse" />
            <div className="h-6 w-24 rounded-md bg-muted animate-pulse" />
            <div className="hidden sm:block h-4 w-44 rounded-md bg-muted/70 animate-pulse" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-24 rounded-lg bg-muted animate-pulse" />
            <div className="h-8 w-8 rounded-lg bg-muted animate-pulse" />
          </div>
        </div>
      </div>

      <main className="w-full px-2 sm:px-6 lg:px-8 py-3 sm:py-5 space-y-5">
        {/* Header Profile & Valuation Banner Skeleton */}
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="size-12 rounded-xl bg-muted animate-pulse shrink-0" />
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-7 w-20 rounded-md bg-muted animate-pulse" />
                  <div className="h-5 w-14 rounded-full bg-muted/70 animate-pulse" />
                  <div className="h-5 w-24 rounded-full bg-muted/70 animate-pulse" />
                </div>
                <div className="h-4 w-56 rounded bg-muted/60 animate-pulse" />
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right space-y-1.5">
                <div className="h-8 w-28 rounded bg-muted animate-pulse ml-auto" />
                <div className="h-4 w-20 rounded bg-muted/60 animate-pulse ml-auto" />
              </div>
            </div>
          </div>

          {/* Quick Metrics Bar Skeleton */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2 border-t border-border/60">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="rounded-lg bg-muted/40 border border-border/60 p-2.5 space-y-1.5">
                <div className="h-3 w-14 rounded bg-muted animate-pulse" />
                <div className="h-5 w-20 rounded bg-muted/80 animate-pulse" />
              </div>
            ))}
          </div>
        </div>

        {/* Tab Navigation Skeleton */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className={`h-9 rounded-xl animate-pulse shrink-0 ${
                i === 0 ? 'w-32 bg-primary/25' : 'w-24 bg-muted/70'
              }`}
            />
          ))}
        </div>

        {/* Main Chart / Content Area Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <div className="lg:col-span-8 rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-5 w-44 rounded bg-muted animate-pulse" />
              <div className="flex items-center gap-2">
                <div className="h-7 w-16 rounded bg-muted/70 animate-pulse" />
                <div className="h-7 w-16 rounded bg-muted/70 animate-pulse" />
              </div>
            </div>
            <div className="h-[420px] w-full rounded-xl bg-muted/40 border border-border/60 animate-pulse" />
          </div>
          <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
            <div className="h-5 w-36 rounded bg-muted animate-pulse" />
            <div className="h-[420px] w-full rounded-xl bg-muted/40 border border-border/60 animate-pulse" />
          </div>
        </div>
      </main>
    </div>
  )
}
