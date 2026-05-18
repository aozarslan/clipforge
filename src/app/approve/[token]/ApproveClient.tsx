"use client";

/**
 * Client component for the approval review flow.
 *
 * States:
 *   - pending + not expired → show approve/reject buttons
 *   - approved / rejected   → show outcome banner
 *   - expired               → show expired banner
 */

import { useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";

interface Approval {
  id: string;
  status: "pending" | "approved" | "rejected" | "expired";
  note: string | null;
  reviewerNote: string | null;
  reviewedAt: string | null;
  expiresAt: string;
  createdAt: string;
  expired: boolean;
}

interface Clip {
  id: string;
  title: string | null;
  viralScore: number | null;
  duration: number;
  hashtags: string[];
  projectTitle: string | null;
  videoUrl: string | null;
  thumbUrl: string | null;
}

interface Props {
  initial: { approval: Approval; clip: Clip };
  token: string;
}

export default function ApproveClient({ initial, token }: Props) {
  const [approval, setApproval] = useState<Approval>(initial.approval);
  const [reviewerNote, setReviewerNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clip = initial.clip;

  async function decide(decision: "approved" | "rejected") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/approve/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reviewerNote: reviewerNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Hata");
      setApproval({
        ...approval,
        status: decision,
        reviewerNote: reviewerNote.trim() || null,
        reviewedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hata");
    } finally {
      setBusy(false);
    }
  }

  const isActive =
    approval.status === "pending" && !approval.expired;

  return (
    <main className="min-h-screen bg-zinc-950 px-3 py-6 text-zinc-100 sm:px-4 sm:py-8">
      <div className="mx-auto max-w-2xl space-y-4 sm:space-y-5">
        {/* Branding header */}
        <motion.header
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <Link href="/" className="flex items-center gap-2 transition active:scale-95">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500">
              <span className="text-[10px] font-black text-white">CF</span>
            </div>
            <span className="text-sm font-bold tracking-tight text-white">
              ClipForge
            </span>
          </Link>
          <span className="text-[10px] uppercase tracking-widest text-zinc-500">
            Klip onayı
          </span>
        </motion.header>

        {/* Status banner */}
        <StatusBanner approval={approval} />

        {/* Clip preview */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/40"
        >
          <div className="relative mx-auto aspect-[9/16] w-full max-w-[260px] bg-black sm:max-w-xs">
            {clip.videoUrl ? (
              <video
                src={clip.videoUrl}
                poster={clip.thumbUrl ?? undefined}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                Video yüklenemiyor
              </div>
            )}
            {clip.viralScore != null && (
              <div className="absolute right-2 top-2 rounded-full bg-violet-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-lg shadow-violet-500/30">
                🔥 {clip.viralScore}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-zinc-800 p-3 sm:p-4">
            <h1 className="text-sm font-bold text-white sm:text-base">
              {clip.title || "Başlıksız klip"}
            </h1>
            <p className="text-[11px] text-zinc-500">
              {clip.projectTitle || "Proje"} · {clip.duration}s
            </p>
            {clip.hashtags.length > 0 && (
              <p className="break-all text-[11px] text-violet-300">
                {clip.hashtags.map((h) => `#${h}`).join(" ")}
              </p>
            )}
          </div>
        </motion.section>

        {/* Request note */}
        {approval.note && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3 sm:p-4"
          >
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              Talep notu
            </p>
            <p className="mt-1 text-sm text-zinc-200">{approval.note}</p>
          </motion.div>
        )}

        {/* Decision UI */}
        {isActive ? (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.15 }}
            className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3 sm:p-4"
          >
            <h2 className="text-sm font-bold text-white">Kararın</h2>
            <textarea
              value={reviewerNote}
              onChange={(e) => setReviewerNote(e.target.value)}
              placeholder="Opsiyonel: gerekçe veya notlar…"
              rows={3}
              maxLength={800}
              className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => decide("rejected")}
                disabled={busy}
                className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-3 text-sm font-bold text-red-300 transition active:scale-95 hover:bg-red-500/20 disabled:opacity-50 sm:px-4"
              >
                ✕ Reddet
              </button>
              <button
                type="button"
                onClick={() => decide("approved")}
                disabled={busy}
                className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-3 text-sm font-bold text-white shadow shadow-emerald-500/20 transition active:scale-95 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 sm:px-4"
              >
                ✓ Onayla
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-400">⚠️ {error}</p>
            )}
          </motion.section>
        ) : approval.reviewerNote ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              Reviewer notu
            </p>
            <p className="mt-1 text-sm text-zinc-200">{approval.reviewerNote}</p>
          </div>
        ) : null}

        <p className="text-center text-[10px] text-zinc-600">
          Bu link geçerlilik süresi:{" "}
          {new Date(approval.expiresAt).toLocaleDateString("tr-TR")}
        </p>
      </div>
    </main>
  );
}

function StatusBanner({ approval }: { approval: Approval }) {
  if (approval.status === "approved") {
    return (
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-center"
      >
        <p className="text-2xl">✅</p>
        <h2 className="mt-1 text-base font-bold text-emerald-300">
          Onaylandı
        </h2>
        {approval.reviewedAt && (
          <p className="text-[11px] text-emerald-200/70">
            {new Date(approval.reviewedAt).toLocaleString("tr-TR")}
          </p>
        )}
      </motion.div>
    );
  }
  if (approval.status === "rejected") {
    return (
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-center"
      >
        <p className="text-2xl">⛔</p>
        <h2 className="mt-1 text-base font-bold text-red-300">Reddedildi</h2>
      </motion.div>
    );
  }
  if (approval.expired) {
    return (
      <div className="rounded-2xl border border-zinc-700 bg-zinc-900/50 p-4 text-center">
        <p className="text-2xl">⌛</p>
        <h2 className="mt-1 text-base font-bold text-zinc-300">
          Bu link süresi doldu
        </h2>
        <p className="text-[11px] text-zinc-500">
          Sahip yeni bir onay isteği oluşturmalı.
        </p>
      </div>
    );
  }
  return null;
}
