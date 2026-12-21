/**
 * Mirrors the Tauri shell's serialized auth types (serde camelCase).
 * Source of truth: `desktop/src-tauri/src/auth.rs` (`WebviewSession`,
 * `WebviewAuthStatus`).
 *
 * The webview only ever sees the access token (held in memory by
 * `AuthContext`) and expiries. The refresh token stays in the Rust shell and
 * the OS keychain (D501/F202); it is never sent here and must never be put in
 * localStorage/sessionStorage.
 */

export interface AuthSession {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  tokenType: string;
}

export interface AuthStatus {
  session: AuthSession | null;
  /** A logout whose server-side revoke has not been confirmed yet. */
  hasPendingLogoutRevoke: boolean;
  isAuthenticated: boolean;
}

/** Shape returned by GET /api/v1/auth/me — mirrors the server DTO. */
export interface CurrentUser {
  id: string;
  username: string;
  roles: string[];
  permissions: string[];
}
