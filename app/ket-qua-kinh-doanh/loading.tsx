export default function KetQuaKinhDoanhLoading() {
  return (
    <div className="min-h-screen bg-[#0f1218] px-3 sm:px-4 py-4">
      <div className="w-full space-y-4 animate-pulse">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-6 w-80 rounded-lg bg-white/10" />
            <div className="h-3.5 w-96 rounded bg-white/6" />
          </div>
          <div className="h-9 w-80 rounded-xl bg-white/8" />
        </div>

        <div className="h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20" />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[#161a23] border border-white/8" />
          ))}
        </div>

        <div className="h-24 rounded-xl bg-[#161a23] border border-white/8" />

        <div className="h-[520px] rounded-xl bg-[#141821] border border-white/8" />
      </div>
    </div>
  )
}
