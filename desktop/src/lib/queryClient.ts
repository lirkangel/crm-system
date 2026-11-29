import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/api/client";

/**
 * Retries a failed read once, and only when retrying can help: the server could not be reached (fetch rejects with a
 * TypeError) or answered 5xx. A 403, a 404, a validation error or an expired session fails the same way twice.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false;
  if (error instanceof ApiError) return error.status >= 500;
  return error instanceof TypeError;
}

/** Front-desk defaults: refresh on focus, one retry for transient failures, 30s freshness. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: true,
        retry: shouldRetry,
        staleTime: 30_000,
      },
    },
  });
}
