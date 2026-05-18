function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-lg bg-zinc-800/60 ${className ?? ""}`} />
  );
}

export default function NewProjectLoading() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      {/* Heading */}
      <div className="mb-8 space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>

      {/* Tab bar */}
      <div className="mb-6 flex gap-2">
        <Skeleton className="h-9 w-28 rounded-xl" />
        <Skeleton className="h-9 w-36 rounded-xl" />
      </div>

      {/* Dropzone */}
      <Skeleton className="mb-4 h-52 w-full rounded-2xl" />

      {/* Plan info row */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-44" />
        <Skeleton className="h-3.5 w-24" />
      </div>
    </div>
  );
}
