import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";

import { ApiError } from "./client";
import { describeError, isVersionConflict } from "./errors";

// Echo the key so assertions are about which message was chosen.
const MAPPED = new Set(["errors.codes.HOTEL_BALANCE_DUE"]);
const t = ((key: string, opts?: { defaultValue?: string }) =>
  key.startsWith("errors.codes.") && !MAPPED.has(key) ? (opts?.defaultValue ?? key) : key) as unknown as TFunction;

describe("describeError", () => {
  it("maps_version_conflict", () => {
    const err = new ApiError(409, "CONFLICT", "The resource was modified concurrently");
    expect(isVersionConflict(err)).toBe(true);
    expect(describeError(err, t)).toBe("errors.versionConflict");
    // other 409s are business errors, not stale versions
    const other = new ApiError(409, "HOTEL_ROOM_UNAVAILABLE", "m", undefined, "Room taken");
    expect(isVersionConflict(other)).toBe(false);
    expect(describeError(other, t)).toBe("Room taken");
    expect(isVersionConflict(new Error("x"))).toBe(false);
  });

  it("maps_forbidden_and_not_found", () => {
    expect(describeError(new ApiError(403, "FORBIDDEN", "Permission denied"), t)).toBe(
      "errors.forbidden",
    );
    expect(describeError(new ApiError(404, "HOTEL_NOT_FOUND", "m", undefined, "x"), t)).toBe(
      "errors.notFound",
    );
    expect(describeError(new ApiError(401, "AUTH_REFRESH_FAILED", "Session expired"), t)).toBe(
      "errors.sessionExpired",
    );
  });

  it("maps_known_business_codes_over_server_detail", () => {
    const err = new ApiError(409, "HOTEL_BALANCE_DUE", "m", undefined, "balance due: 5 VND");
    expect(describeError(err, t)).toBe("errors.codes.HOTEL_BALANCE_DUE");
  });

  it("falls_back_to_server_detail", () => {
    expect(
      describeError(new ApiError(400, "HOTEL_INVALID_STAY", "m", undefined, "Check-out too early"), t),
    ).toBe("Check-out too early");
    expect(describeError(new ApiError(400, "X", "Plain message"), t)).toBe("Plain message");
    expect(describeError(new ApiError(418, null, ""), t)).toBe("errors.unknown");
    expect(describeError("weird", t)).toBe("errors.unknown");
  });

  it("server_failures_get_a_localised_message_not_the_status_text", () => {
    expect(describeError(new ApiError(500, null, "Internal Server Error"), t)).toBe("errors.server");
    expect(describeError(new ApiError(502, null, "Bad Gateway"), t)).toBe("errors.server");
    expect(describeError(new ApiError(503, "SOMETHING", "m", undefined, "Down for maintenance"), t)).toBe(
      "errors.server",
    );
  });

  it("foundation_codes_are_localised", async () => {
    const { default: i18n } = await import("@/i18n");
    await i18n.changeLanguage("vi");
    const real = i18n.t.bind(i18n) as TFunction;
    expect(describeError(new ApiError(400, "VALIDATION_ERROR", "Request validation failed"), real)).toBe(
      "Dữ liệu gửi lên không hợp lệ. Hãy kiểm tra lại các trường.",
    );
    expect(describeError(new ApiError(400, "BAD_REQUEST", "Invalid request"), real)).toBe(
      "Yêu cầu không hợp lệ. Hãy kiểm tra lại thông tin rồi thử lại.",
    );
    expect(describeError(new ApiError(413, "PAYLOAD_TOO_LARGE", "Upload is too large"), real)).toBe(
      "Tệp quá lớn. Ảnh phải nhỏ hơn 10 MB.",
    );
    expect(describeError(new ApiError(500, "INTERNAL_ERROR", "An unexpected error occurred"), real)).toBe(
      "Máy chủ gặp lỗi. Vui lòng thử lại sau giây lát.",
    );
    expect(describeError(new ApiError(500, null, "Internal Server Error"), real)).toBe(
      "Máy chủ đang gặp sự cố. Vui lòng thử lại sau giây lát.",
    );
  });

  it("network_error_message", () => {
    expect(describeError(new TypeError("Failed to fetch"), t)).toBe("errors.network");
  });
});
