import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ApiClient } from "@/api/client";
import * as dental from "./api";

const BASE = "/api/v1/plugins/dental";

function mockApi() {
  return {
    request: vi.fn(),
    get: vi.fn().mockResolvedValue("got"),
    post: vi.fn().mockResolvedValue("posted"),
    put: vi.fn().mockResolvedValue("put"),
    patch: vi.fn().mockResolvedValue("patched"),
    del: vi.fn().mockResolvedValue(undefined),
    blob: vi.fn(),
  };
}

const patient = {
  fullName: "Nguyễn A",
  phone: "0901234567",
  dateOfBirth: "1990-01-01",
};

describe("dental api", () => {
  let api: ReturnType<typeof mockApi>;
  const client = () => api as unknown as ApiClient;

  beforeEach(() => {
    api = mockApi();
  });

  it("reads days, appointments and visit links by path", async () => {
    await dental.listDay(client(), "2026-12-20");
    await dental.getAppointment(client(), "a1");
    await dental.getVisitLink(client(), "a1");
    await dental.getPrevisit(client(), "a1");
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/appointments?date=2026-12-20`,
      `${BASE}/appointments/a1`,
      `${BASE}/appointments/a1/visit-link`,
      `${BASE}/appointments/a1/previsit`,
    ]);
  });

  it("searches patients with only the params given", async () => {
    await dental.searchPatients(client(), { phone: "0901" });
    await dental.searchPatients(client(), { q: "Nguyễn A" });
    await dental.searchPatients(client());
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/patients?phone=0901`,
      `${BASE}/patients?q=Nguy%E1%BB%85n+A`,
      `${BASE}/patients`,
    ]);
  });

  it("lists booking requests with the filter given", async () => {
    await dental.listBookingRequests(client(), { status: "PENDING" });
    await dental.listBookingRequests(client(), { from: "2026-12-01", to: "2026-12-31" });
    await dental.listBookingRequests(client());
    await dental.getBookingRequest(client(), "b1");
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/booking-requests?status=PENDING`,
      `${BASE}/booking-requests?from=2026-12-01&to=2026-12-31`,
      `${BASE}/booking-requests`,
      `${BASE}/booking-requests/b1`,
    ]);
  });

  it("books and runs appointment actions without If-Match", async () => {
    const body = { patientId: "p1", startsAt: "2026-12-20T09:00:00+07:00" };
    await dental.bookAppointment(client(), body);
    await dental.cancelAppointment(client(), "a1");
    await dental.markArrived(client(), "a1");
    await dental.markNoShow(client(), "a1");
    await dental.createVisitLink(client(), "a1");
    expect(api.post.mock.calls).toEqual([
      [`${BASE}/appointments`, { body }],
      [`${BASE}/appointments/a1/cancel`],
      [`${BASE}/appointments/a1/arrive`],
      [`${BASE}/appointments/a1/no-show`],
      [`${BASE}/appointments/a1/visit-link`],
    ]);
  });

  it("sends If-Match with the version on a reschedule", async () => {
    const body = { startsAt: "2026-12-21T10:30:00+07:00", durationMinutes: 45 };
    await dental.rescheduleAppointment(client(), "a1", body, 3);
    expect(api.patch).toHaveBeenCalledWith(`${BASE}/appointments/a1`, { body, ifMatch: 3 });
  });

  it("sends If-Match with the version on a patient update", async () => {
    await dental.updatePatient(client(), "p1", patient, 5);
    expect(api.put).toHaveBeenCalledWith(`${BASE}/patients/p1`, { body: patient, ifMatch: 5 });
  });

  it("creates a patient", async () => {
    await dental.createPatient(client(), patient);
    expect(api.post).toHaveBeenCalledWith(`${BASE}/patients`, { body: patient });
  });

  it("applies a form with formVersion in the body and the patient version in If-Match", async () => {
    await dental.applyPrevisit(client(), "a1", 2, 9);
    expect(api.post).toHaveBeenCalledWith(`${BASE}/appointments/a1/previsit/apply`, {
      body: { formVersion: 2 },
      ifMatch: 9,
    });
  });

  it("sends If-Match with the request version on confirm and decline", async () => {
    await dental.confirmBookingRequest(client(), "b1", { override: true }, 4);
    await dental.declineBookingRequest(client(), "b1", { reason: "Full" }, 4);
    expect(api.post.mock.calls).toEqual([
      [`${BASE}/booking-requests/b1/confirm`, { body: { override: true }, ifMatch: 4 }],
      [`${BASE}/booking-requests/b1/decline`, { body: { reason: "Full" }, ifMatch: 4 }],
    ]);
  });

  it("revokes a visit link with a DELETE that returns nothing", async () => {
    await expect(dental.revokeVisitLink(client(), "a1")).resolves.toBeUndefined();
    expect(api.del).toHaveBeenCalledWith(`${BASE}/appointments/a1/visit-link`);
  });

  it("gives the ID photo path for AuthorizedImage", () => {
    expect(dental.previsitScanPath("a1")).toBe(`${BASE}/appointments/a1/previsit/id-scan`);
  });
});
