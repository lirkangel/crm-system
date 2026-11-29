import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ApiClient } from "@/api/client";
import * as hotel from "./api";

const BASE = "/api/v1/plugins/hotel";

function mockApi() {
  return {
    request: vi.fn(),
    get: vi.fn().mockResolvedValue("got"),
    post: vi.fn().mockResolvedValue("posted"),
    put: vi.fn().mockResolvedValue("put"),
    patch: vi.fn(),
    del: vi.fn().mockResolvedValue(undefined),
    blob: vi.fn().mockResolvedValue(new Blob(["x"])),
  };
}

describe("hotel api", () => {
  let api: ReturnType<typeof mockApi>;
  const client = () => api as unknown as ApiClient;

  beforeEach(() => {
    api = mockApi();
  });

  it("lists the front desk, with the date only where the server takes one", async () => {
    await hotel.listArrivals(client(), "2026-12-01");
    await hotel.listArrivals(client());
    await hotel.listInHouse(client());
    await hotel.listDepartures(client(), "2026-12-02");
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/front-desk/arrivals?date=2026-12-01`,
      `${BASE}/front-desk/arrivals`,
      `${BASE}/front-desk/in-house`,
      `${BASE}/front-desk/departures?date=2026-12-02`,
    ]);
  });

  it("searches reservations, availability and guests with query params", async () => {
    await hotel.listReservations(client(), "2026-12-01", "2026-12-08");
    await hotel.getAvailability(client(), {
      checkIn: "2026-12-01",
      checkOut: "2026-12-03",
      adults: 2,
    });
    await hotel.searchGuests(client(), "Nguyễn A");
    await hotel.searchGuests(client());
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/reservations?from=2026-12-01&to=2026-12-08`,
      `${BASE}/availability?checkIn=2026-12-01&checkOut=2026-12-03&adults=2`,
      `${BASE}/guests?q=Nguy%E1%BB%85n+A`,
      `${BASE}/guests`,
    ]);
  });

  it("reads reservation sub-resources", async () => {
    await hotel.getReservation(client(), "r1");
    await hotel.listStayGuests(client(), "r1");
    await hotel.getFolio(client(), "r1");
    await hotel.getGuestLink(client(), "r1");
    await hotel.listPreArrivalGuests(client(), "r1");
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/reservations/r1`,
      `${BASE}/reservations/r1/stay-guests`,
      `${BASE}/reservations/r1/folio`,
      `${BASE}/reservations/r1/guest-link`,
      `${BASE}/reservations/r1/pre-arrival-guests`,
    ]);
  });

  it("posts reservation lifecycle actions without If-Match", async () => {
    const body = { adults: [], roomId: "room2" };
    await hotel.checkIn(client(), "r1", body);
    await hotel.undoCheckIn(client(), "r1");
    await hotel.checkOut(client(), "r1");
    await hotel.undoCheckOut(client(), "r1");
    await hotel.cancelReservation(client(), "r1");
    expect(api.post.mock.calls).toEqual([
      [`${BASE}/reservations/r1/check-in`, { body }],
      [`${BASE}/reservations/r1/undo-check-in`],
      [`${BASE}/reservations/r1/check-out`],
      [`${BASE}/reservations/r1/undo-check-out`],
      [`${BASE}/reservations/r1/cancel`],
    ]);
  });

  it("creates a reservation and a guest", async () => {
    const req = {
      roomId: "room1",
      checkIn: "2026-12-01",
      checkOut: "2026-12-02",
      adults: 1,
      guestId: "g1",
    };
    await hotel.createReservation(client(), req);
    await hotel.createGuest(client(), { fullName: "A", phone: "090" });
    expect(api.post.mock.calls).toEqual([
      [`${BASE}/reservations`, { body: req }],
      [`${BASE}/guests`, { body: { fullName: "A", phone: "090" } }],
    ]);
  });

  it("sends If-Match with the version on a stay-guest correction", async () => {
    const body = {
      idType: "CCCD" as const,
      idNumber: "1",
      fullName: "A",
      dateOfBirth: "1990-01-01",
      nationality: "VN",
    };
    await hotel.correctStayGuest(client(), "r1", "sg1", body, 7);
    expect(api.put).toHaveBeenCalledWith(`${BASE}/reservations/r1/stay-guests/sg1`, {
      body,
      ifMatch: 7,
    });
  });

  it("sends If-Match with the version on room-type and room updates", async () => {
    const type = {
      code: "DLX",
      nameI18n: { vi: "Deluxe" },
      maxGuests: 2,
      nightlyRateGrossVnd: 1000000,
      active: true,
    };
    const room = { number: "101", roomTypeId: "t1", floor: 1, inService: true };
    await hotel.updateRoomType(client(), "t1", type, 3);
    await hotel.updateRoom(client(), "room1", room, 4);
    expect(api.put.mock.calls).toEqual([
      [`${BASE}/room-types/t1`, { body: type, ifMatch: 3 }],
      [`${BASE}/rooms/room1`, { body: room, ifMatch: 4 }],
    ]);
  });

  it("creates and lists the catalog", async () => {
    await hotel.listRoomTypes(client());
    await hotel.listRooms(client());
    await hotel.createRoomType(client(), {
      code: "A",
      nameI18n: { vi: "A" },
      maxGuests: 1,
      nightlyRateGrossVnd: 0,
      active: true,
    });
    await hotel.createRoom(client(), { number: "1", roomTypeId: "t", inService: true });
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([`${BASE}/room-types`, `${BASE}/rooms`]);
    expect(api.post.mock.calls.map((c) => c[0])).toEqual([`${BASE}/room-types`, `${BASE}/rooms`]);
  });

  it("writes the folio and voids with a reason", async () => {
    await hotel.addCharge(client(), "r1", { description: "Minibar", amountGrossVnd: 50000 });
    await hotel.addPayment(client(), "r1", {
      method: "OTA",
      otaChannel: "AGODA",
      amountGrossVnd: 1,
    });
    await hotel.voidCharge(client(), "r1", "c1", { reason: "typo" });
    await hotel.voidPayment(client(), "r1", "p1", { reason: "wrong" });
    expect(api.post.mock.calls).toEqual([
      [
        `${BASE}/reservations/r1/folio/charges`,
        { body: { description: "Minibar", amountGrossVnd: 50000 } },
      ],
      [
        `${BASE}/reservations/r1/folio/payments`,
        { body: { method: "OTA", otaChannel: "AGODA", amountGrossVnd: 1 } },
      ],
      [`${BASE}/reservations/r1/folio/charges/c1/void`, { body: { reason: "typo" } }],
      [`${BASE}/reservations/r1/folio/payments/p1/void`, { body: { reason: "wrong" } }],
    ]);
  });

  it("creates and revokes the guest link", async () => {
    await hotel.createGuestLink(client(), "r1");
    await hotel.revokeGuestLink(client(), "r1");
    expect(api.post).toHaveBeenCalledWith(`${BASE}/reservations/r1/guest-link`);
    expect(api.del).toHaveBeenCalledWith(`${BASE}/reservations/r1/guest-link`);
  });

  it("uploads an id scan as multipart with the part named image", async () => {
    const file = new File(["bytes"], "cccd.jpg", { type: "image/jpeg" });
    await hotel.uploadIdScan(client(), "r1", file);
    const [path, options] = api.post.mock.calls[0] as [string, { form: FormData; body?: unknown }];
    expect(path).toBe(`${BASE}/reservations/r1/id-scans`);
    expect(options.body).toBeUndefined();
    expect(options.form.get("image")).toBe(file);
  });

  it("fetches identity photos as authorised blobs", async () => {
    await hotel.fetchStayGuestScan(client(), "r1", "sg1");
    await hotel.fetchPreArrivalScan(client(), "r1", "pg1");
    expect(api.blob.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}/reservations/r1/stay-guests/sg1/id-scan`,
      `${BASE}/reservations/r1/pre-arrival-guests/pg1/id-scan`,
    ]);
  });
});
