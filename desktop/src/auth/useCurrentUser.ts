import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/ApiProvider";
import { useAuth } from "./AuthContext";
import type { CurrentUser } from "./types";

export interface UseCurrentUserResult {
  currentUser: CurrentUser | null;
  /** True only until the first answer of this session arrives (a background refetch keeps the user). */
  loading: boolean;
}

/** Query key of /auth/me; the whole cache is cleared when the session ends (SessionCacheGuard). */
export const currentUserKey = (baseUrl?: string) => ["auth", "me", baseUrl ?? null] as const;

/**
 * The current user from /api/v1/auth/me, shared by every consumer through react-query: one request per session,
 * not one per component. The key holds the session's backend, not the API client instance, so a token refresh (which
 * rebuilds the client) neither refetches nor drops the user; a background refetch keeps the previous answer.
 * Returns null while unauthenticated, while the first answer is pending and when the endpoint fails (fail-closed).
 * Data from a previous session never shows: the cache is cleared when the session ends.
 */
export function useCurrentUser(): UseCurrentUserResult {
  const { isAuthenticated } = useAuth();
  const api = useApi();
  const query = useQuery({
    queryKey: currentUserKey(api.baseUrl),
    queryFn: () => api.get<CurrentUser>("/api/v1/auth/me"),
    enabled: isAuthenticated,
    // Every page mounts a consumer: without this, each mount would refetch. Window focus refreshes it after 5 minutes.
    staleTime: 5 * 60_000,
  });

  if (!isAuthenticated) {
    return { currentUser: null, loading: false };
  }
  return { currentUser: query.data ?? null, loading: query.isPending };
}
