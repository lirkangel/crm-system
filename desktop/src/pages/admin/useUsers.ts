import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/ApiProvider";
import { useAuth } from "@/auth/AuthContext";
import type { AdminUser } from "./adminTypes";

export interface UseUsersResult {
  users: AdminUser[];
  /** True until the first answer; a background refetch keeps the list on screen. */
  loading: boolean;
  /** Set only when there is no list to show. */
  error: string | null;
}

export function useUsers(): UseUsersResult {
  const { isAuthenticated } = useAuth();
  const api = useApi();
  const query = useQuery({
    queryKey: ["admin", "users", api.baseUrl],
    queryFn: () => api.get<AdminUser[]>("/api/v1/users"),
    enabled: isAuthenticated,
  });

  if (!isAuthenticated) {
    return { users: [], loading: false, error: null };
  }
  return {
    users: query.data ?? [],
    loading: query.isPending,
    error: query.isError && query.data === undefined ? "load_failed" : null,
  };
}
