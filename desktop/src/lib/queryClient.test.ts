import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/client";
import { createQueryClient, shouldRetry } from "./queryClient";

describe("createQueryClient", () => {
  it("uses the front-desk defaults", () => {
    const q = createQueryClient().getDefaultOptions().queries;
    expect(q?.refetchOnWindowFocus).toBe(true);
    expect(q?.retry).toBe(shouldRetry);
    expect(q?.staleTime).toBe(30_000);
  });

  it("retries network errors and 5xx once", () => {
    expect(shouldRetry(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(shouldRetry(0, new ApiError(503, null, "Service Unavailable"))).toBe(true);
    expect(shouldRetry(1, new TypeError("Failed to fetch"))).toBe(false);
    expect(shouldRetry(1, new ApiError(500, "INTERNAL_ERROR", "x"))).toBe(false);
  });

  it("never retries client errors or an expired session", () => {
    expect(shouldRetry(0, new ApiError(403, "FORBIDDEN", "x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(404, "NOT_FOUND", "x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(400, "VALIDATION_ERROR", "x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(401, "AUTH_REFRESH_FAILED", "Session expired"))).toBe(false);
    expect(shouldRetry(0, new Error("x"))).toBe(false);
  });
});
