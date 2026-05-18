"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase-browser";

interface Props {
  showSignOut?: boolean;
}

export default function SettingsClient({ showSignOut }: Props) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function handleSignOut() {
    const supabase = createBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function handleCancelSubscription() {
    if (!confirmCancel) {
      setConfirmCancel(true);
      return;
    }

    setCancelling(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const json = await res.json();

      if (!json.success) {
        alert(json.error ?? "Abonelik iptal edilemedi.");
        return;
      }

      router.refresh();
    } catch {
      alert("Bir hata oluştu. Lütfen tekrar deneyin.");
    } finally {
      setCancelling(false);
      setConfirmCancel(false);
    }
  }

  if (showSignOut) {
    return (
      <button
        onClick={handleSignOut}
        className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-400 transition hover:border-zinc-500 hover:text-zinc-200"
      >
        Çıkış Yap
      </button>
    );
  }

  return (
    <button
      onClick={handleCancelSubscription}
      disabled={cancelling}
      className="rounded-lg border border-red-800 px-4 py-2 text-sm font-medium text-red-400 transition hover:border-red-600 hover:text-red-300 disabled:opacity-50"
    >
      {cancelling
        ? "İptal ediliyor…"
        : confirmCancel
        ? "Emin misin? Tekrar tıkla"
        : "Aboneliği İptal Et"}
    </button>
  );
}
