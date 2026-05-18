"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query-client";
import { ToastProvider } from "./ToastProvider";
import { LocaleProvider } from "./LocaleProvider";
import type { Locale } from "@/lib/i18n";

interface Props {
  children: React.ReactNode;
  /** Initial locale from server (cookie or Accept-Language). Defaults to "tr". */
  initialLocale?: Locale;
}

export default function QueryProvider({ children, initialLocale = "tr" }: Props) {
  // NOTE: getQueryClient() returns a stable browser singleton —
  // do NOT call useState here or the client resets on every render.
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider initialLocale={initialLocale}>
        <ToastProvider>{children}</ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
