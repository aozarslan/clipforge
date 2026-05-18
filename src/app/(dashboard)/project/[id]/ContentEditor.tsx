"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import type { ClipData } from "./types";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  clip: ClipData;
  onSave: (changes: Partial<ClipData>) => void;
  onCancel: () => void;
}

export default function ContentEditor({ clip, onSave, onCancel }: Props) {
  const caption = (clip.caption ?? {}) as Record<string, string>;
  const hook = (clip.hook ?? {}) as Record<string, unknown>;

  const [title, setTitle] = useState(clip.title ?? "");
  const [tikTok, setTikTok] = useState(caption.tiktok ?? "");
  const [instagram, setInstagram] = useState(caption.instagram ?? "");
  const [shorts, setShorts] = useState(caption.youtube_shorts ?? "");
  const [hookText, setHookText] = useState(
    typeof hook.text === "string" ? hook.text : ""
  );
  const [hashtagsRaw, setHashtagsRaw] = useState(clip.hashtags.join(", "));

  const saveMutation = useMutation({
    mutationFn: async () => {
      const hashtags = hashtagsRaw
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean);

      const res = await fetch(`/api/clips/${clip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title || undefined,
          caption: { tiktok: tikTok, instagram, youtube_shorts: shorts },
          hook: { text: hookText },
          hashtags,
        }),
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Save failed");
      return data.data as Partial<ClipData>;
    },
    onSuccess: (data) => {
      onSave(data);
    },
  });

  return (
    <div className="space-y-4 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-violet-400">
        ✏️ Düzenleme Modu
      </p>

      {/* Title */}
      <Field label="Başlık">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Klip başlığı"
          className={inputCls}
        />
      </Field>

      {/* Captions */}
      <div>
        <p className="mb-2 text-xs font-medium text-zinc-400">Caption</p>
        <div className="space-y-2">
          {[
            { label: "TikTok", value: tikTok, onChange: setTikTok },
            { label: "Instagram Reels", value: instagram, onChange: setInstagram },
            { label: "YouTube Shorts", value: shorts, onChange: setShorts },
          ].map(({ label, value, onChange }) => (
            <div key={label}>
              <label className="mb-1 block text-[11px] text-zinc-600">{label}</label>
              <textarea
                value={value}
                onChange={(e) => onChange(e.target.value)}
                rows={2}
                maxLength={300}
                className={cn(inputCls, "resize-none")}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Hook */}
      <Field label="Hook">
        <textarea
          value={hookText}
          onChange={(e) => setHookText(e.target.value)}
          rows={2}
          maxLength={200}
          placeholder="İzleyiciyi durduracak ilk cümle"
          className={cn(inputCls, "resize-none")}
        />
      </Field>

      {/* Hashtags */}
      <Field label="Hashtags (virgülle ayır, # olmadan)">
        <input
          type="text"
          value={hashtagsRaw}
          onChange={(e) => setHashtagsRaw(e.target.value)}
          placeholder="viral, motivasyon, başarı"
          className={inputCls}
        />
      </Field>

      {/* Error */}
      {saveMutation.isError && (
        <p className="text-xs text-red-400">
          {saveMutation.error instanceof Error
            ? saveMutation.error.message
            : "Kayıt başarısız"}
        </p>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className={cn(
            "flex-1 rounded-lg py-2 text-sm font-semibold text-white transition",
            saveMutation.isPending
              ? "cursor-not-allowed bg-violet-600/50"
              : "bg-violet-600 hover:bg-violet-500 active:scale-[0.98]"
          )}
        >
          {saveMutation.isPending ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <button
          onClick={onCancel}
          disabled={saveMutation.isPending}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
        >
          İptal
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared styles
// ---------------------------------------------------------------------------

const inputCls =
  "w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-violet-500 focus:ring-1 focus:ring-violet-500";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-zinc-400">{label}</p>
      {children}
    </div>
  );
}
