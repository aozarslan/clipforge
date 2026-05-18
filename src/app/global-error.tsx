"use client";

import { useEffect } from "react";
import Link from "next/link";

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: Props) {
  useEffect(() => {
    // Log to error monitoring service in production
    console.error("[GlobalError]", error);
  }, [error]);

  return (
    <html lang="tr" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-zinc-950 text-white">
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-red-800/50 bg-red-950/30">
            <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>
          <h1 className="mb-2 text-2xl font-bold text-white">Bir şeyler ters gitti</h1>
          <p className="mb-8 max-w-sm text-sm text-zinc-500">
            Beklenmeyen bir hata oluştu. Sayfayı yenilemeyi deneyin.
            {error.digest && (
              <span className="mt-1 block font-mono text-xs text-zinc-700">
                Hata kodu: {error.digest}
              </span>
            )}
          </p>
          <div className="flex gap-3">
            <button
              onClick={reset}
              className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Tekrar Dene
            </button>
            <Link
              href="/"
              className="rounded-xl border border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              Ana Sayfa
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
