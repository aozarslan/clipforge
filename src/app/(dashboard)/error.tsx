"use client";

import { useEffect } from "react";
import Link from "next/link";

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function DashboardError({ error, reset }: Props) {
  useEffect(() => {
    console.error("[DashboardError]", error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-800/40 bg-red-950/30">
        <svg className="h-7 w-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
        </svg>
      </div>
      <h2 className="mb-1.5 text-lg font-bold text-white">Yüklenirken hata oluştu</h2>
      <p className="mb-6 max-w-xs text-sm text-zinc-500">
        İçerik yüklenirken beklenmeyen bir hata oluştu.
        {error.digest && (
          <span className="mt-1 block font-mono text-[11px] text-zinc-700">
            #{error.digest}
          </span>
        )}
      </p>
      <div className="flex gap-2.5">
        <button
          onClick={reset}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500"
        >
          Tekrar Dene
        </button>
        <Link
          href="/dashboard"
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
