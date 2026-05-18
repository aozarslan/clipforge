"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface Props {
  onMenuClick: () => void;
}

// ---------------------------------------------------------------------------
// Breadcrumb helpers
// ---------------------------------------------------------------------------

function getBreadcrumbs(pathname: string): { label: string; href?: string }[] {
  const segments = pathname.split("/").filter(Boolean);

  const LABELS: Record<string, string> = {
    dashboard: "Dashboard",
    new: "Yeni Proje",
    project: "Proje",
    settings: "Ayarlar",
    pricing: "Fiyatlandırma",
  };

  // Dashboard root
  if (segments.length === 1 && segments[0] === "dashboard") {
    return [{ label: "Dashboard" }];
  }

  const crumbs: { label: string; href?: string }[] = [
    { label: "Dashboard", href: "/dashboard" },
  ];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isLast = i === segments.length - 1;

    // UUID-like segment — treat as project ID
    if (seg.length > 20 && seg.includes("-")) {
      crumbs.push({ label: "Proje Detayı", ...(isLast ? {} : { href: `/${segments.slice(0, i + 1).join("/")}` }) });
    } else {
      const label = LABELS[seg] ?? seg.charAt(0).toUpperCase() + seg.slice(1);
      crumbs.push({ label, ...(isLast ? {} : { href: `/${segments.slice(0, i + 1).join("/")}` }) });
    }
  }

  return crumbs;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TopBar({ onMenuClick }: Props) {
  const pathname = usePathname();
  const crumbs = getBreadcrumbs(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-zinc-800 bg-zinc-950/80 px-4 backdrop-blur-md">
      {/* Hamburger — mobile only */}
      <button
        onClick={onMenuClick}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 md:hidden"
        aria-label="Menüyü aç"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Breadcrumbs */}
      <nav className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, i) => (
          <span key={i} className="flex items-center gap-1.5 min-w-0">
            {i > 0 && (
              <svg className="h-3.5 w-3.5 shrink-0 text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            )}
            {crumb.href ? (
              <Link
                href={crumb.href}
                className="truncate text-zinc-500 transition hover:text-zinc-300"
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="truncate font-medium text-zinc-200">{crumb.label}</span>
            )}
          </span>
        ))}
      </nav>

      {/* Command palette trigger — keyboard shortcut hint */}
      <CmdKHint />

      {/* Quick action — Yeni Proje */}
      <Link
        href="/new"
        className="flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500"
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        <span className="hidden sm:inline">Yeni Proje</span>
      </Link>
    </header>
  );
}

/**
 * Inline button + keyboard hint that opens the CommandPalette. We dispatch a
 * synthetic Cmd+K keydown rather than coupling to the palette's state — keeps
 * this component decoupled from CommandPalette's internals.
 */
function CmdKHint() {
  const isMac =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);
  const trigger = () => {
    const event = new KeyboardEvent("keydown", {
      key: "k",
      code: "KeyK",
      metaKey: isMac,
      ctrlKey: !isMac,
      bubbles: true,
    });
    window.dispatchEvent(event);
  };
  return (
    <button
      type="button"
      onClick={trigger}
      title="Komut paleti (⌘K)"
      className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 md:flex"
    >
      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
      </svg>
      <span>Komut ara</span>
      <kbd className="ml-1 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-[10px] font-semibold text-zinc-500">
        {isMac ? "⌘K" : "Ctrl K"}
      </kbd>
    </button>
  );
}
