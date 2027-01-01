export default function HangHoaLoading() {
  return (
    <div className="min-h-screen bg-[#0f1218] px-3 py-6 sm:px-6 text-[#F0F3F6]">
      <div className="mx-auto max-w-[1720px] space-y-5 animate-pulse">
        <div className="h-24 rounded-2xl bg-white/[0.04] border border-white/8" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-white/[0.04] border border-white/8" />
          ))}
        </div>
        <div className="h-28 rounded-2xl bg-white/[0.04] border border-white/8" />
        <div className="h-[460px] rounded-2xl bg-white/[0.04] border border-white/8" />
      </div>
    </div>
  )
}
