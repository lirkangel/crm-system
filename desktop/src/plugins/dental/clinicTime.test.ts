import { describe, expect, it } from "vitest";

import { clinicDate, clinicTimeOfDay, clinicToday, hasStarted, toClinicDateTime } from "./clinicTime";

describe("clinicTime", () => {
  it("reads today in clinic time", () => {
    expect(clinicToday(new Date("2026-12-19T17:30:00Z"))).toBe("2026-12-20");
    expect(clinicToday(new Date("2026-12-19T16:59:00Z"))).toBe("2026-12-19");
  });

  it("builds a +07:00 instant from a clinic date and time", () => {
    expect(toClinicDateTime("2026-12-20", "09:00")).toBe("2026-12-20T09:00:00+07:00");
  });

  it("shows an instant as clinic time of day and date", () => {
    expect(clinicTimeOfDay("2026-12-20T02:00:00Z")).toBe("09:00");
    expect(clinicTimeOfDay("2026-12-19T17:00:00Z")).toBe("00:00");
    expect(clinicDate("2026-12-19T17:30:00Z")).toBe("2026-12-20");
    expect(clinicDate("2026-12-20T09:00:00+07:00")).toBe("2026-12-20");
  });

  it("knows when an appointment has started", () => {
    expect(hasStarted("2026-12-20T09:00:00+07:00", new Date("2026-12-20T02:00:01Z"))).toBe(true);
    expect(hasStarted("2026-12-20T09:00:00+07:00", new Date("2026-12-20T01:59:59Z"))).toBe(false);
  });
});
