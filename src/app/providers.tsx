"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { shouldRetryQuery } from "./_lib/api";
import { QUERY_GC_TIME, QUERY_STALE_TIME } from "./_lib/query-config";
import { AppUpdateProvider } from "./app-updates";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME,
        gcTime: QUERY_GC_TIME,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: shouldRetryQuery,
      },
    },
  }));

  return <QueryClientProvider client={queryClient}><AppUpdateProvider>{children}</AppUpdateProvider></QueryClientProvider>;
}
