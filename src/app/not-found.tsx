import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 text-center text-white">
      {/* Decorative number */}
      <div className="relative mb-8 select-none">
        <span className="text-[120px] font-black leading-none text-zinc-900 md:text-[180px]">
          404
        </span>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-600/20 backdrop-blur-sm">
            <svg className="h-8 w-8 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z" />
            </svg>
          </div>
        </div>
      </div>

      <h1 className="mb-2 text-2xl font-bold text-white">Sayfa bulunamadı</h1>
      <p className="mb-8 max-w-sm text-sm text-zinc-500">
        Aradığın sayfa taşınmış, silinmiş veya hiç var olmamış olabilir.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
        >
          Ana Sayfaya Dön
        </Link>
        <Link
          href="/dashboard"
          className="rounded-xl border border-zinc-700 px-6 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
