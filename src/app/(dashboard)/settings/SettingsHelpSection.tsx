"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const ONBOARDING_KEY = "clipforge:onboarded:v1";

/**
 * Help section: reset onboarding flag + (future) help center link.
 * Mounted in settings page — client-only because localStorage is browser-side.
 */
export default function SettingsHelpSection() {
  const router = useRouter();
  const [hasOnboardingFlag, setHasOnboardingFlag] = useState<boolean | null>(null);
  const [resetState, setResetState] = useState<"idle" | "done">("idle");

  // Read the flag once on mount.
  useEffect(() => {
    try {
      setHasOnboardingFlag(!!window.localStorage.getItem(ONBOARDING_KEY));
    } catch {
      setHasOnboardingFlag(false);
    }
  }, []);

  function resetOnboarding() {
    try {
      window.localStorage.removeItem(ONBOARDING_KEY);
    } catch {
      // No-op — best effort.
    }
    setHasOnboardingFlag(false);
    setResetState("done");
    // Navigate with ?onboarding=1 so the modal force-opens even if user already
    // has projects (the auto-open gate normally only fires for new users).
    setTimeout(() => router.push("/dashboard?onboarding=1"), 600);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={resetOnboarding}
        className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
      >
        {resetState === "done" ? "Yönlendiriliyorsun…" : "Onboarding'i tekrar göster"}
      </button>
      {hasOnboardingFlag === false && resetState === "idle" && (
        <span className="text-[11px] text-zinc-500">Henüz görmedin</span>
      )}
    </div>
  );
}
