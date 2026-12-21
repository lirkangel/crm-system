import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { logout as logoutClient, restoreSession } from "./authClient";
import type { AuthStatus } from "./types";

export interface AuthContextValue {
  status: AuthStatus | null;
  isAuthenticated: boolean;
  /**
   * Access token kept in memory only (never web storage) for the API client to
   * attach as a bearer. The refresh token never reaches the webview.
   */
  accessToken: string | null;
  /** True until the startup session restore has settled. */
  loading: boolean;
  /** Adopt a status returned by a login call (no extra round-trip). */
  adoptStatus: (status: AuthStatus) => void;
  /**
   * Unrecoverable auth failure (refresh failed / still 401): drop the session
   * here at once and end it in the shell too, so the keychain token cannot be
   * restored on the next launch. Silent — no toast.
   */
  clearSession: () => void;
  /** Revoke + clear the session via the shell. */
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Hydrate from the Rust shell (source of truth), restoring a session from
  // the OS keychain when a previous run left one. A failed restore (backend
  // unreachable) or no shell at all (browser/tests) means logged out.
  useEffect(() => {
    let active = true;
    restoreSession()
      .then((hydrated) => {
        if (active) setStatus(hydrated);
      })
      .catch(() => {
        if (active) setStatus(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const adoptStatus = useCallback((next: AuthStatus) => {
    setStatus(next);
  }, []);

  const clearSession = useCallback(() => {
    setStatus(null);
    // Usually the shell has already dropped the session (rejected refresh),
    // in which case this call just reports there is nothing to log out.
    logoutClient().catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    try {
      const next = await logoutClient();
      setStatus(next);
    } catch {
      // Even if the revoke call fails, drop the local session — but tell the
      // user, since silently appearing logged-out without a server confirm
      // would be confusing.
      setStatus(null);
      toast.error(t("auth.logoutFailedLocal"));
    }
  }, [t]);

  const value: AuthContextValue = {
    status,
    isAuthenticated: status?.isAuthenticated ?? false,
    accessToken: status?.session?.accessToken ?? null,
    loading,
    adoptStatus,
    clearSession,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export { AuthContext };
