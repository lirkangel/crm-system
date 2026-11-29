import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useAuth } from "./AuthContext";

/**
 * Empties the react-query cache whenever there is no session (logout, a failed refresh, a cleared session), so
 * nothing a user loaded (identity records, folios, the current user's permissions) outlives their session or shows
 * to the next user. Mount it inside both AuthProvider and QueryClientProvider.
 */
export function SessionCacheGuard() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isAuthenticated) queryClient.clear();
  }, [isAuthenticated, queryClient]);
  return null;
}
