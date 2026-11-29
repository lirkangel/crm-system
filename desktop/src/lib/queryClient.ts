import { QueryClient } from "@tanstack/react-query";

/** Front-desk defaults: refresh on focus, one retry, 30s freshness. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: true,
        retry: 1,
        staleTime: 30_000,
      },
    },
  });
}
