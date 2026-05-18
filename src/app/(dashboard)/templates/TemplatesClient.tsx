"use client";

/**
 * Templates management UI.
 *
 * Left rail: list of templates (clickable to edit, default highlighted).
 * Right pane: edit form OR new-template form, depending on selection.
 *
 * Save / Delete / Set as default — all via /api/templates endpoints.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";
import { useRouter } from "next/navigation";

export interface Template {
  id: string;
  name: string;
  outputLanguage: string;
  subtitleStyle: string;
  targetDuration: number;
  hashtagSeed: string[];
  promptOverrides: Record<string, unknown> | null;
  isDefault: boolean;
  createdAt: string;
}

type FormState = {
  name: string;
  outputLanguage: string;
  subtitleStyle: string;
  targetDuration: number;
  hashtagSeed: string; // comma/space joined
  promptOverridesJson: string;
  isDefault: boolean;
};

function emptyForm(): FormState {
  return {
    name: "",
    outputLanguage: "tr",
    subtitleStyle: "tiktok",
    targetDuration: 30,
    hashtagSeed: "",
    promptOverridesJson: "",
    isDefault: false,
  };
}

function templateToForm(t: Template): FormState {
  return {
    name: t.name,
    outputLanguage: t.outputLanguage,
    subtitleStyle: t.subtitleStyle,
    targetDuration: t.targetDuration,
    hashtagSeed: t.hashtagSeed.join(" "),
    promptOverridesJson: t.promptOverrides
      ? JSON.stringify(t.promptOverrides, null, 2)
      : "",
    isDefault: t.isDefault,
  };
}

const LANG_META = [
  { code: "tr", flag: "🇹🇷", label: "Türkçe" },
  { code: "en", flag: "🇬🇧", label: "English" },
  { code: "auto", flag: "🌐", label: "Otomatik" },
];

const SUBTITLE_META = [
  { code: "tiktok", label: "TikTok", desc: "Renkli karaoke" },
  { code: "bold", label: "Bold", desc: "Beyaz büyük punto" },
  { code: "minimal", label: "Minimal", desc: "Şeffaf yumuşak" },
  { code: "none", label: "Kapalı", desc: "Altyazısız" },
];

export default function TemplatesClient({ initialTemplates }: { initialTemplates: Template[] }) {
  const toast = useToast();
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>(initialTemplates);
  const [selectedId, setSelectedId] = useState<string | "new" | null>(
    initialTemplates.length > 0 ? initialTemplates[0].id : "new"
  );
  const [form, setForm] = useState<FormState>(
    initialTemplates.length > 0 ? templateToForm(initialTemplates[0]) : emptyForm()
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectNew() {
    setSelectedId("new");
    setForm(emptyForm());
    setError(null);
  }

  function selectExisting(t: Template) {
    setSelectedId(t.id);
    setForm(templateToForm(t));
    setError(null);
  }

  async function save() {
    if (saving) return;
    setError(null);

    // Parse hashtag seed
    const hashtagSeed = form.hashtagSeed
      .split(/[\s,]+/)
      .map((h) => h.replace(/^#+/, "").trim())
      .filter(Boolean)
      .slice(0, 15);

    // Parse JSON overrides
    let promptOverrides: Record<string, unknown> | null = null;
    if (form.promptOverridesJson.trim().length > 0) {
      try {
        const parsed = JSON.parse(form.promptOverridesJson);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          promptOverrides = parsed as Record<string, unknown>;
        } else {
          throw new Error("Object olmalı");
        }
      } catch {
        setError("Prompt JSON geçerli değil.");
        return;
      }
    }

    setSaving(true);
    try {
      const isNew = selectedId === "new";
      const url = isNew ? "/api/templates" : `/api/templates/${selectedId}`;
      const method = isNew ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          outputLanguage: form.outputLanguage,
          subtitleStyle: form.subtitleStyle,
          targetDuration: form.targetDuration,
          hashtagSeed,
          promptOverrides,
          isDefault: form.isDefault,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Kayıt başarısız");

      const t = data.data.template as Template;
      // Normalize: hashtag fields come back unchanged but date is Date in server response
      const normalized: Template = {
        ...t,
        createdAt:
          typeof t.createdAt === "string" ? t.createdAt : new Date().toISOString(),
        promptOverrides:
          (t.promptOverrides as Record<string, unknown> | null) ?? null,
        hashtagSeed: t.hashtagSeed ?? [],
      };

      setTemplates((prev) => {
        if (isNew) return [normalized, ...prev];
        return prev.map((p) =>
          p.id === normalized.id
            ? { ...normalized }
            : form.isDefault
            ? { ...p, isDefault: false }
            : p
        );
      });
      setSelectedId(normalized.id);
      setForm(templateToForm(normalized));
      toast.success(isNew ? "Şablon kaydedildi" : "Şablon güncellendi");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kayıt başarısız");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selectedId || selectedId === "new" || deleting) return;
    if (!confirm("Bu şablonu silmek istediğine emin misin?")) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/templates/${selectedId}`, { method: "DELETE" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Silme başarısız");
      setTemplates((prev) => prev.filter((t) => t.id !== selectedId));
      toast.success("Şablon silindi");
      // Select first remaining or "new"
      setTemplates((prev) => {
        const remaining = prev.filter((t) => t.id !== selectedId);
        if (remaining.length > 0) {
          setSelectedId(remaining[0].id);
          setForm(templateToForm(remaining[0]));
        } else {
          selectNew();
        }
        return remaining;
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Silme başarısız");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-amber-500/8 blur-3xl" />
        <div className="absolute bottom-0 -left-24 h-72 w-72 rounded-full bg-violet-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        {/* Hero */}
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber-500" />
            </span>
            Proje Şablonları
          </div>
          <h1 className="bg-gradient-to-r from-white via-amber-100 to-pink-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
            Bir kez kur, sonsuza dek kullan
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Her yeni projede aynı dili, altyazı stilini, hashtag kümesini
            seçmek zorunda kalma. Bir şablon kaydet → yeni upload&apos;da otomatik
            uygulansın.
          </p>
        </motion.header>

        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[280px_1fr]">
          {/* Sidebar list */}
          <aside className="space-y-2 self-start rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3">
            <button
              type="button"
              onClick={selectNew}
              className={cn(
                "w-full rounded-xl border border-dashed px-3 py-2 text-left text-xs font-bold transition",
                selectedId === "new"
                  ? "border-violet-500/60 bg-violet-500/10 text-violet-300"
                  : "border-zinc-800 text-zinc-400 hover:border-violet-500/40 hover:text-violet-300"
              )}
            >
              + Yeni şablon
            </button>
            <div className="space-y-1">
              {templates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-[11px] text-zinc-500">
                  Henüz şablon yok. Yukarıdan oluştur.
                </div>
              ) : (
                templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectExisting(t)}
                    className={cn(
                      "w-full rounded-xl border px-3 py-2 text-left transition",
                      selectedId === t.id
                        ? "border-violet-500/60 bg-violet-500/10"
                        : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900/60"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <p className="truncate text-xs font-bold text-zinc-100">
                        {t.name}
                      </p>
                      {t.isDefault && (
                        <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-300">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-zinc-500">
                      {t.outputLanguage.toUpperCase()} · {t.subtitleStyle} ·{" "}
                      {t.targetDuration}s
                    </p>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Edit form */}
          <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                {selectedId === "new" ? "Yeni Şablon" : "Şablonu Düzenle"}
              </h2>
              {selectedId !== "new" && (
                <button
                  type="button"
                  onClick={remove}
                  disabled={deleting}
                  className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                >
                  {deleting ? "Siliniyor…" : "Sil"}
                </button>
              )}
            </div>

            <div className="space-y-3">
              <Field label="Şablon adı">
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Örn: TikTok TR Viral"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  maxLength={80}
                />
              </Field>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <Field label="Çıkış dili">
                  <div className="grid grid-cols-3 gap-1">
                    {LANG_META.map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({ ...f, outputLanguage: l.code }))
                        }
                        className={cn(
                          "rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition",
                          form.outputLanguage === l.code
                            ? "border-violet-500/60 bg-violet-500/15 text-violet-200"
                            : "border-zinc-800 text-zinc-400 hover:border-zinc-700"
                        )}
                      >
                        {l.flag} {l.label}
                      </button>
                    ))}
                  </div>
                </Field>

                <Field label="Altyazı stili">
                  <div className="grid grid-cols-2 gap-1">
                    {SUBTITLE_META.map((s) => (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({ ...f, subtitleStyle: s.code }))
                        }
                        className={cn(
                          "rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition",
                          form.subtitleStyle === s.code
                            ? "border-violet-500/60 bg-violet-500/15 text-violet-200"
                            : "border-zinc-800 text-zinc-400 hover:border-zinc-700"
                        )}
                      >
                        <p>{s.label}</p>
                        <p className="text-[9px] font-normal text-zinc-500">
                          {s.desc}
                        </p>
                      </button>
                    ))}
                  </div>
                </Field>

                <Field label={`Hedef süre: ${form.targetDuration}s`}>
                  <input
                    type="range"
                    min={10}
                    max={120}
                    step={5}
                    value={form.targetDuration}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        targetDuration: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-violet-500"
                  />
                  <p className="text-[10px] text-zinc-500">
                    Klip uzunluğu burayı hedef alır (±%20 tolerans).
                  </p>
                </Field>
              </div>

              <Field label="Hashtag çekirdek listesi">
                <input
                  value={form.hashtagSeed}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, hashtagSeed: e.target.value }))
                  }
                  placeholder="#tiktok #viral #komedi"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                />
                <p className="text-[10px] text-zinc-500">
                  Bu hashtag&apos;ler her klibe önek olarak eklenir, AI üstüne özel
                  olanları da koyar. Boşluk veya virgülle ayır.
                </p>
              </Field>

              <Field label="Prompt override (opsiyonel, JSON)">
                <textarea
                  value={form.promptOverridesJson}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      promptOverridesJson: e.target.value,
                    }))
                  }
                  placeholder={`{\n  "tone": "professional",\n  "audience": "B2B SaaS founders"\n}`}
                  rows={6}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-700 focus:border-violet-500 focus:outline-none"
                />
                <p className="text-[10px] text-zinc-500">
                  AI prompt&apos;larına eklenen ekstra talimatlar. JSON object olmak
                  zorunda — anahtarlar dilediğin gibi.
                </p>
              </Field>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 transition hover:border-zinc-700">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isDefault: e.target.checked }))
                  }
                  className="accent-violet-500"
                />
                <span className="text-xs font-semibold text-zinc-200">
                  Bu varsayılan şablon olsun
                </span>
              </label>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300"
                >
                  ⚠️ {error}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center justify-end gap-2 border-t border-zinc-800/60 pt-3">
              <button
                type="button"
                onClick={save}
                disabled={saving || form.name.trim().length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-2 text-xs font-bold text-white shadow shadow-violet-500/20 transition hover:from-violet-500 hover:to-pink-500 disabled:opacity-50"
              >
                {saving
                  ? "Kaydediliyor…"
                  : selectedId === "new"
                  ? "Şablonu oluştur"
                  : "Değişiklikleri kaydet"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
        {label}
      </label>
      {children}
    </div>
  );
}
