import Link from "next/link";

interface Action {
  href: string;
  icon: string;
  title: string;
  desc: string;
  accent: "violet" | "pink" | "emerald" | "amber";
}

const ACTIONS: Action[] = [
  {
    href: "/new",
    icon: "✨",
    title: "Yeni Proje",
    desc: "Video yükle veya YouTube linki ver",
    accent: "violet",
  },
  {
    href: "/projects",
    icon: "📁",
    title: "Tüm Projeler",
    desc: "Arama, filter, toplu silme",
    accent: "pink",
  },
  {
    href: "/analytics",
    icon: "📊",
    title: "Analitik",
    desc: "30 günlük performans grafiği",
    accent: "emerald",
  },
  {
    href: "/help",
    icon: "💡",
    title: "Yardım & SSS",
    desc: "Özellikler + sık sorulan sorular",
    accent: "amber",
  },
];

const ACCENT_CLS: Record<Action["accent"], string> = {
  violet: "from-violet-500/15 to-violet-500/5 ring-violet-500/30 group-hover:ring-violet-500/50",
  pink: "from-pink-500/15 to-pink-500/5 ring-pink-500/30 group-hover:ring-pink-500/50",
  emerald: "from-emerald-500/15 to-emerald-500/5 ring-emerald-500/30 group-hover:ring-emerald-500/50",
  amber: "from-amber-500/15 to-amber-500/5 ring-amber-500/30 group-hover:ring-amber-500/50",
};

/**
 * Quick actions widget for the dashboard — 4 entry points to the most-used
 * pages. Replaces the bare-bones single "+ New" button with a richer
 * navigation surface that signals app depth at first glance.
 */
export default function QuickActions() {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200">Hızlı Aksiyonlar</h2>
        <kbd className="hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 sm:inline-block">
          ⌘K
        </kbd>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ACTIONS.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className={`group relative overflow-hidden rounded-xl bg-gradient-to-br ${ACCENT_CLS[a.accent]} p-4 ring-1 transition`}
          >
            <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-950/40 text-lg ring-1 ring-white/5 backdrop-blur">
              {a.icon}
            </span>
            <h3 className="text-sm font-semibold text-white">{a.title}</h3>
            <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
              {a.desc}
            </p>
            <svg
              className="absolute right-3 top-3 h-3.5 w-3.5 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-300"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13 7l5 5m0 0l-5 5m5-5H6"
              />
            </svg>
          </Link>
        ))}
      </div>
    </section>
  );
}
