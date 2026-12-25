import { describe, expect, it } from "vitest";

import { hasFullYear, hotelBusinessDate, hotelBusinessToday, hotelToday } from "./today";

describe("hotel dates", () => {
  it("calendar today is the Ho Chi Minh date", () => {
    // 18:00 UTC on 29 Nov is 01:00 on 30 Nov in Ho Chi Minh City.
    expect(hotelToday(new Date("2026-11-29T18:00:00Z"))).toBe("2026-11-30");
  });

  it("business today stays on the previous date until the 06:00 cutoff", () => {
    // 01:00 HCM on 30 Nov: still the 29th's business day.
    expect(hotelBusinessToday(new Date("2026-11-29T18:00:00Z"))).toBe("2026-11-29");
    // 05:59 HCM: still the 29th.
    expect(hotelBusinessToday(new Date("2026-11-29T22:59:00Z"))).toBe("2026-11-29");
    // 06:00 HCM: the 30th.
    expect(hotelBusinessToday(new Date("2026-11-29T23:00:00Z"))).toBe("2026-11-30");
    // 23:30 HCM on the 30th: still the 30th.
    expect(hotelBusinessToday(new Date("2026-11-30T16:30:00Z"))).toBe("2026-11-30");
  });

  it("a half-typed year is not a full year", () => {
    for (const date of ["", "0002-12-05", "0020-12-05", "0202-12-05", "20261-12-05"]) expect(hasFullYear(date)).toBe(false);
    for (const date of ["1999-01-01", "2026-12-05", "2100-01-01"]) expect(hasFullYear(date)).toBe(true);
  });

  it("business date of a check-in instant", () => {
    expect(hotelBusinessDate(new Date("2026-11-29T20:00:00Z"))).toBe("2026-11-29"); // 03:00 HCM on the 30th
    expect(hotelBusinessDate(new Date("2026-11-30T02:00:00Z"))).toBe("2026-11-30"); // 09:00 HCM
  });
});
