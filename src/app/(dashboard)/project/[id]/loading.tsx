function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-lg bg-zinc-800/60 ${className ?? ""}`} />
  );
}

function StepSkeleton({ active }: { active?: boolean }) {
  return (
    <div className="flex items-start gap-4">
      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${active ? "bg-violet-600/30" : "bg-zinc-800"}`}>
        <Skeleton className={`h-4 w-4 rounded-full ${active ? "bg-violet-400/40" : ""}`} />
      </div>
      <div className="flex-1 space-y-1.5 pt-1">
        <Skeleton className={`h-3.5 w-36 ${active ? "bg-violet-400/20" : ""}`} />
        <Skeleton className="h-2.5 w-24" />
      </div>
    </div>
  );
}

export default function ProjectLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {/* Back link */}
      <Skeleton className="mb-6 h-4 w-32" />

      <div className="grid gap-8 lg:grid-cols-5">
        {/* Left: stepper */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <Skeleton className="mb-2 h-5 w-40" />
            <Skeleton className="mb-8 h-3 w-56" />

            {/* Steps */}
            <div className="space-y-6">
              <StepSkeleton active />
              {Array.from({ length: 5 }).map((_, i) => (
                <StepSkeleton key={i} />
              ))}
            </div>

            {/* Progress bar */}
            <div className="mt-8">
              <div className="mb-1.5 flex justify-between">
                <Skeleton className="h-2.5 w-12" />
                <Skeleton className="h-2.5 w-8" />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full w-1/4 animate-pulse rounded-full bg-violet-600/50" />
              </div>
            </div>
          </div>
        </div>

        {/* Right: info card */}
        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <Skeleton className="mb-3 h-5 w-32" />
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-32" />
                </div>
              ))}
            </div>
          </div>

          {/* Transcript preview skeleton */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <Skeleton className="mb-4 h-4 w-28" />
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className={`h-3 ${i % 3 === 2 ? "w-2/3" : "w-full"}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
