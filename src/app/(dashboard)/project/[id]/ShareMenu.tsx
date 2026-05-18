"use client";

import { useEffect, useRef, useState } from "react";
import { trackClient } from "@/lib/track-client";

interface Props {
  clipId: string;
  /** Optional caption used to prefill X / WhatsApp share text. */
  shareText?: string;
}

type ActionState = "idle" | "copied" | "error";

/**
 * Compact share popover for a clip. Surfaces four common actions:
 *   - Copy the public /share/[clipId] link
 *   - Download the 1080x1080 poster PNG (for IG feed / X)
 *   - Open Twitter/X intent with prefilled caption + link
 *   - Open WhatsApp share with the link
 *
 * Replaces the single-action share button to make sharing far more
 * discoverable. Influencers tend to use the same 3-4 destinations.
 */
export default function ShareMenu({ clipId, shareText }: Props) {
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<ActionState>("idle");
  const [posterState, setPosterState] = useState<"idle" | "downloading">("idle");
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close on outside click + ESC
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Auto-reset copy feedback
  useEffect(() => {
    if (copyState === "idle") return;
    const t = setTimeout(() => setCopyState("idle"), 2000);
    return () => clearTimeout(t);
  }, [copyState]);

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/share/${clipId}` : "";

  async function copyLink() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopyState("copied");
      setOpen(false);
      trackClient({ event: "clip_shared_link", clipId });
    } catch {
      setCopyState("error");
    }
  }

  function downloadPoster() {
    setPosterState("downloading");
    const a = document.createElement("a");
    a.href = `/api/clips/${clipId}/poster`;
    a.download = `clipforge_${clipId}_poster.png`;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setOpen(false);
    setTimeout(() => setPosterState("idle"), 1500);
    trackClient({ event: "clip_shared_poster", clipId });
  }

  function openTwitter() {
    const text = (shareText ?? "Bu klibi izle 👇").slice(0, 240);
    const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(intent, "_blank", "noopener,noreferrer");
    setOpen(false);
    trackClient({ event: "clip_shared_x", clipId });
  }

  function openWhatsApp() {
    const text = `${shareText ?? "Bu klibi izle"}\n\n${shareUrl}`;
    const intent = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(intent, "_blank", "noopener,noreferrer");
    setOpen(false);
    trackClient({ event: "clip_shared_whatsapp", clipId });
  }

  const buttonStateClass =
    copyState === "copied"
      ? "border-emerald-500/40 text-emerald-400"
      : copyState === "error"
      ? "border-red-500/40 text-red-400"
      : "";

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={copyState === "copied" ? "Bağlantı kopyalandı" : "Paylaş"}
        className={
          "flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200 " +
          buttonStateClass
        }
      >
        {copyState === "copied" ? (
          <CheckIcon />
        ) : posterState === "downloading" ? (
          <SpinnerIcon />
        ) : (
          <ShareIcon />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-56 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/50">
          <MenuItem onClick={copyLink} icon={<LinkIcon />} accent="violet">
            <span className="text-sm font-semibold text-white">Bağlantı kopyala</span>
            <span className="text-[10px] text-zinc-500">/share/{clipId.slice(0, 8)}…</span>
          </MenuItem>
          <MenuItem onClick={downloadPoster} icon={<DownloadIcon />} accent="pink">
            <span className="text-sm font-semibold text-white">Poster indir</span>
            <span className="text-[10px] text-zinc-500">1080×1080 PNG · IG feed için</span>
          </MenuItem>
          <MenuItem onClick={openTwitter} icon={<XIcon />} accent="zinc">
            <span className="text-sm font-semibold text-white">X'te paylaş</span>
            <span className="text-[10px] text-zinc-500">Hazır caption + link</span>
          </MenuItem>
          <MenuItem onClick={openWhatsApp} icon={<WhatsAppIcon />} accent="emerald" last>
            <span className="text-sm font-semibold text-white">WhatsApp'ta paylaş</span>
            <span className="text-[10px] text-zinc-500">Tek tık link gönder</span>
          </MenuItem>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function MenuItem({
  onClick,
  icon,
  accent,
  last,
  children,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  accent: "violet" | "pink" | "zinc" | "emerald";
  last?: boolean;
  children: React.ReactNode;
}) {
  const accentBg =
    accent === "violet"
      ? "bg-violet-500/15 text-violet-400 ring-violet-500/30"
      : accent === "pink"
      ? "bg-pink-500/15 text-pink-400 ring-pink-500/30"
      : accent === "emerald"
      ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
      : "bg-zinc-800 text-zinc-300 ring-zinc-700";

  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-zinc-900 " +
        (last ? "" : "border-b border-zinc-800/80")
      }
    >
      <span
        className={
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 " +
          accentBg
        }
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">{children}</span>
    </button>
  );
}

function ShareIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
      <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L.057 24zM6.597 20.144c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.711.307 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
    </svg>
  );
}
