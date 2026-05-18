"use client";

/**
 * Brand Kit UI — kullanıcının marka rengini, logosunu ve görünür adını ayarlamasını sağlar.
 *
 * Akış:
 *   1. GET /api/user/brand-kit ile mevcut değerleri yükle
 *   2. Color preset'leri veya custom hex input
 *   3. Logo upload: POST /api/user/brand-kit (presigned URL) → PUT to R2 → PATCH /api/user/brand-kit
 *   4. Live preview: poster mockup hex + logo ile render
 *
 * Plan gating: FREE plan'da disabled + upgrade CTA.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

interface BrandKit {
  brandColor: string | null;
  brandLogoKey: string | null;
  brandName: string | null;
  available: boolean;
  plan: string;
}

const COLOR_PRESETS = [
  "#7c3aed", // violet (default)
  "#ec4899", // pink
  "#f59e0b", // amber
  "#10b981", // emerald
  "#3b82f6", // blue
  "#ef4444", // red
  "#14b8a6", // teal
  "#000000", // black
];

export function BrandKitSection() {
  const toast = useToast();
  const [loaded, setLoaded] = useState(false);
  const [data, setData] = useState<BrandKit | null>(null);
  const [color, setColor] = useState<string>("#7c3aed");
  const [name, setName] = useState<string>("");
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load existing
  useEffect(() => {
    fetch("/api/user/brand-kit")
      .then((r) => r.json())
      .then((res) => {
        if (!res.success) throw new Error(res.error);
        const d = res.data as BrandKit;
        setData(d);
        setColor(d.brandColor ?? "#7c3aed");
        setName(d.brandName ?? "");
        setLogoKey(d.brandLogoKey);
      })
      .catch(() => {
        // silent — section just shows defaults
      })
      .finally(() => setLoaded(true));
  }, []);

  const saveMutation = useMutation({
    mutationFn: async (patch: Partial<BrandKit>) => {
      const res = await fetch("/api/user/brand-kit", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.error);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Brand Kit kaydedildi");
    },
    onError: (err) => {
      toast.error("Kaydedilemedi", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  async function handleLogoUpload(file: File) {
    if (!data?.available) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo çok büyük", { description: "Maksimum 2 MB" });
      return;
    }
    setUploading(true);
    try {
      // 1. Get presigned URL
      const presignedRes = await fetch("/api/user/brand-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentType: file.type,
          ext: file.name.split(".").pop(),
        }),
      });
      const presignedData = await presignedRes.json();
      if (!presignedData.success) throw new Error(presignedData.error);
      const { uploadUrl, key } = presignedData.data;

      // 2. PUT to R2
      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!uploadRes.ok) throw new Error("Upload failed");

      // 3. Save key to user record
      setLogoKey(key);
      await saveMutation.mutateAsync({ brandLogoKey: key });
      toast.success("Logo yüklendi");
    } catch (err) {
      toast.error("Logo yüklenemedi", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  }

  const isLocked = data && !data.available;

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-400">
              🎨 Brand Kit
            </p>
            {isLocked && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                PRO+
              </span>
            )}
          </div>
          <h2 className="text-sm font-bold text-white">Marka kimliği</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Logon ve rengin watermark'a, share kartına ve poster'lara uygulanır.
          </p>
        </div>
      </div>

      {!loaded ? (
        <div className="h-24 animate-pulse rounded-xl bg-zinc-900/60" />
      ) : isLocked ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-center">
          <p className="text-sm text-zinc-300">Brand Kit STARTER plan ve üzeri için.</p>
          <Link
            href="/pricing"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            Planı Yükselt →
          </Link>
        </div>
      ) : (
        <>
          {/* Color */}
          <div>
            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Marka rengi
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setColor(c);
                    saveMutation.mutate({ brandColor: c });
                  }}
                  className={cn(
                    "h-9 w-9 rounded-lg ring-2 transition",
                    color.toLowerCase() === c.toLowerCase()
                      ? "ring-white scale-110"
                      : "ring-zinc-800 hover:ring-zinc-600"
                  )}
                  style={{ backgroundColor: c }}
                  aria-label={`Renk ${c}`}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                onBlur={() => saveMutation.mutate({ brandColor: color })}
                className="h-9 w-9 cursor-pointer rounded-lg border-2 border-zinc-800 bg-transparent"
                aria-label="Özel renk"
              />
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                onBlur={() => saveMutation.mutate({ brandColor: color })}
                placeholder="#RRGGBB"
                className="h-9 w-28 rounded-lg border border-zinc-800 bg-zinc-950 px-2 font-mono text-xs text-white outline-none focus:border-violet-500"
              />
            </div>
          </div>

          {/* Logo */}
          <div>
            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Logo (PNG, maks 2MB, transparan arka plan önerilir)
            </label>
            <div className="flex items-center gap-3">
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-950"
                style={logoKey ? { borderStyle: "solid" } : {}}
              >
                {logoKey ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/r2-proxy?key=${encodeURIComponent(logoKey)}`}
                    alt="Logo"
                    className="h-full w-full rounded-lg object-contain p-1"
                  />
                ) : (
                  <span className="text-2xl text-zinc-700">🎨</span>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:text-white disabled:opacity-50"
                >
                  {uploading ? "Yükleniyor…" : logoKey ? "Logo değiştir" : "Logo yükle"}
                </button>
                {logoKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoKey(null);
                      saveMutation.mutate({ brandLogoKey: null });
                    }}
                    className="text-[10px] text-zinc-500 underline-offset-2 hover:text-red-400 hover:underline"
                  >
                    Logo'yu kaldır
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLogoUpload(f);
                  // Reset so same file can be re-uploaded
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {/* Brand name */}
          <div>
            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Görünür ad (opsiyonel)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => saveMutation.mutate({ brandName: name })}
              placeholder="Markanın adı (varsayılan: profil adın)"
              maxLength={60}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          {/* Live preview */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Önizleme
            </p>
            <div
              className="relative h-32 overflow-hidden rounded-xl border border-zinc-800"
              style={{
                background: `linear-gradient(135deg, ${color}15, ${color}30)`,
              }}
            >
              <div className="absolute inset-0 flex items-center justify-between p-5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color }}>
                    Paylaşılan klip
                  </p>
                  <p className="mt-1 text-base font-bold text-white">
                    {name || "ClipForge"}
                  </p>
                </div>
                {logoKey && (
                  <div className="h-14 w-14 rounded-lg bg-white/10 p-1 backdrop-blur">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/r2-proxy?key=${encodeURIComponent(logoKey)}`}
                      alt="Logo preview"
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
              </div>
              <div
                className="absolute bottom-0 left-0 right-0 h-1"
                style={{ background: color }}
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
