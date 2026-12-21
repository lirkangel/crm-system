import { invoke } from "@/lib/tauri";
import type { AuthStatus } from "./types";

/**
 * Typed wrappers over the Tauri auth commands. Command names and argument
 * shapes must match `desktop/src-tauri/src/commands.rs`.
 */

export function login(username: string, password: string): Promise<AuthStatus> {
  return invoke<AuthStatus>("login", { username, password });
}

export function logout(): Promise<AuthStatus> {
  return invoke<AuthStatus>("logout");
}

export function refresh(): Promise<AuthStatus> {
  return invoke<AuthStatus>("refresh");
}

export function getAuthStatus(): Promise<AuthStatus> {
  return invoke<AuthStatus>("auth_status");
}

let restoreInFlight: Promise<AuthStatus> | null = null;

/**
 * Startup path: asks the shell to exchange the refresh token it keeps in the
 * OS keychain for a fresh session. Resolves to the current status unchanged
 * when already authenticated or nothing is stored.
 *
 * Single-flight: the stored refresh token is single-use, so overlapping calls
 * (e.g. React StrictMode running the mount effect twice) share one exchange.
 */
export function restoreSession(): Promise<AuthStatus> {
  if (!restoreInFlight) {
    restoreInFlight = invoke<AuthStatus>("restore_session").finally(() => {
      restoreInFlight = null;
    });
  }
  return restoreInFlight;
}
