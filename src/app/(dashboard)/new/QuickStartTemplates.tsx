"use client";

import { cn } from "@/lib/utils";

export type ContentTemplate =
  | "custom"
  | "podcast"
  | "interview"
  | "comedy"
  | "fitness"
  | "education"
  | "business";

export interface TemplateConfig {
  outputLanguage: "tr" | "en" | "auto";
  subtitleStyle: "tiktok" | "bold" | "minimal" | "none";
}

/**
 * Preset templates that map common content types to optimal language +
 * subtitle style combinations. Click a template → both pickers update at once.
 *
 * Designed for "I don't want to think, just pick the best" influencer workflow.
 */
const TEMPLATES: {
  id: ContentTemplate;
  label: string;
  emoji: string;
  desc: string;
  config: TemplateConfig;
}[] = [
  {
    id: "podcast",
    label: "Podcast",
    emoji: "🎙️",
    desc: "TR · TikTok stili",
    config: { outputLanguage: "tr", subtitleStyle: "tiktok" },
  },
  {
    id: "interview",
    label: "Röportaj",
    emoji: "🎤",
    desc: "TR · Kalın altyazı",
    config: { outputLanguage: "tr", subtitleStyle: "bold" },
  },
  {
    id: "comedy",
    label: "Komedi",
    emoji: "😂",
    desc: "TR · TikTok stili",
    config: { outputLanguage: "tr", subtitleStyle: "tiktok" },
  },
  {
    id: "fitness",
    label: "Fitness",
    emoji: "💪",
    desc: "TR · Kalın altyazı",
    config: { outputLanguage: "tr", subtitleStyle: "bold" },
  },
  {
    id: "education",
    label: "Eğitim",
    emoji: "📚",
    desc: "TR · Minimal altyazı",
    config: { outputLanguage: "tr", subtitleStyle: "minimal" },
  },
  {
    id: "business",
    label: "İş/Girişim",
    emoji: "💼",
    desc: "TR · Minimal altyazı",
    config: { outputLanguage: "tr", subtitleStyle: "minimal" },
  },
];

interface Props {
  active: ContentTemplate;
  disabled?: boolean;
  onSelect: (id: ContentTemplate, config: TemplateConfig) => void;
}

export default function QuickStartTemplates({ active, disabled, onSelect }: Props) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Hızlı Başlangıç
        </p>
        {active !== "custom" && !disabled && (
          <button
            type="button"
            onClick={() =>
              onSelect("custom", { outputLanguage: "tr", subtitleStyle: "tiktok" })
            }
            className="text-[11px] text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
          >
            Manuel yapılandır
          </button>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-6">
        {TEMPLATES.map((tpl) => {
          const isActive = active === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelect(tpl.id, tpl.config)}
              disabled={disabled}
              className={cn(
                "group flex w-32 shrink-0 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all sm:w-auto",
                isActive
                  ? "border-violet-500 bg-violet-500/10 shadow-lg shadow-violet-500/10"
                  : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900",
                disabled && "cursor-not-allowed opacity-50"
              )}
            >
              <span className="text-2xl">{tpl.emoji}</span>
              <span
                className={cn(
                  "text-sm font-semibold transition-colors",
                  isActive ? "text-white" : "text-zinc-200 group-hover:text-white"
                )}
              >
                {tpl.label}
              </span>
              <span className="text-[10px] leading-tight text-zinc-500">
                {tpl.desc}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-zinc-600">
        Bir şablon seç — dil ve altyazı stili otomatik ayarlanır. Sonra istediğin
        gibi değiştirebilirsin.
      </p>
    </div>
  );
}
