"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  token: string;
  teamName: string;
  role: string;
}

export default function AcceptClient({ token, teamName, role }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/team/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Kabul başarısız");
      router.push("/team");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hata");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 text-2xl">
        🎉
      </div>
      <h1 className="text-xl font-bold text-white">
        <span className="bg-gradient-to-r from-white to-violet-200 bg-clip-text text-transparent">
          {teamName}
        </span>
        &apos;a davetlisin
      </h1>
      <p className="mt-2 text-xs text-zinc-400">
        Rol: <span className="font-bold text-violet-300">{role}</span>. Kabul
        edersen ortak kredi havuzunu kullanmaya başlayabilirsin.
      </p>

      <button
        type="button"
        onClick={accept}
        disabled={busy}
        className="mt-6 w-full rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-3 text-sm font-bold text-white shadow shadow-violet-500/20 transition hover:from-violet-500 hover:to-pink-500 disabled:opacity-50"
      >
        {busy ? "Kabul ediliyor…" : "Daveti kabul et"}
      </button>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-[11px] text-red-300">
          ⚠️ {error}
        </p>
      )}
    </div>
  );
}
