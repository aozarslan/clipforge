import { QueryClient } from "@tanstack/react-query";

// Singleton for server-side (per-request in RSC)
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // SSR: don't refetch immediately on client mount
        staleTime: 60 * 1000,
        // Keep unused data in cache for 5 minutes
        gcTime: 5 * 60 * 1000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

// Browser singleton — reused across navigations
let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  if (typeof window === "undefined") {
    // Server: always make a new client
    return makeQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}
