import { ApiError } from "@/api/client";

/** True when `error` is a validation problem of one of the named request fields (shown next to that input). */
export function serverFieldOf(error: unknown, fields: readonly string[]): string | undefined {
  return error instanceof ApiError && error.field && fields.includes(error.field) ? error.field : undefined;
}
