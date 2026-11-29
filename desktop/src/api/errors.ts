import type { TFunction } from "i18next";

import { ApiError } from "./client";

/** Foundation's code for an optimistic-lock failure (stale `If-Match` version): 409 CONFLICT. */
const VERSION_CONFLICT_CODE = "CONFLICT";
const AUTH_REFRESH_FAILED = "AUTH_REFRESH_FAILED";

/** True when the write lost to a newer version of the same resource. */
export function isVersionConflict(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409 && err.code === VERSION_CONFLICT_CODE;
}

/** Turns any thrown value into a localised, user-safe message (never a stack). */
export function describeError(err: unknown, t: TFunction): string {
  if (err instanceof ApiError) {
    if (err.code === AUTH_REFRESH_FAILED) return t("errors.sessionExpired");
    if (isVersionConflict(err)) return t("errors.versionConflict");
    if (err.status === 403) return t("errors.forbidden");
    if (err.status === 404) return t("errors.notFound");
    // A localised message for the server's business code beats its English detail.
    if (err.code) {
      const localised = t(`errors.codes.${err.code}`, { defaultValue: "" });
      if (localised) return localised;
    }
    // A server failure's detail (or the bare HTTP status text) is English and says nothing useful to the desk.
    if (err.status >= 500) return t("errors.server");
    return err.detail?.trim() || err.message?.trim() || t("errors.unknown");
  }
  // fetch rejects with a TypeError when the server can't be reached
  if (err instanceof TypeError) return t("errors.network");
  return t("errors.unknown");
}
