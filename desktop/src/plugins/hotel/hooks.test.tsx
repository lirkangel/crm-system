import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("./api", () => ({
  checkIn: vi.fn(),
  addCharge: vi.fn(),
  listArrivals: vi.fn(),
  listInHouse: vi.fn(),
  listDepartures: vi.fn(),
  getReservation: vi.fn(),
  createGuest: vi.fn(),
}));

import * as hotel from "./api";
import {
  useCheckInMutation,
  useAddChargeMutation,
  useFrontDesk,
  useCreateGuestMutation,
} from "./hooks";
import { hotelKeys } from "./keys";

function setup() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

describe("hotel hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("check_in_invalidates_reservation_and_front_desk", async () => {
    vi.mocked(hotel.checkIn).mockResolvedValue({ id: "r1" } as never);
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useCheckInMutation(), { wrapper });

    await act(() => result.current.mutateAsync({ reservationId: "r1", body: { adults: [] } }));

    expect(hotel.checkIn).toHaveBeenCalledWith({ marker: "api" }, "r1", { adults: [] });
    const keys = spy.mock.calls.map((c) => c[0]?.queryKey);
    expect(keys).toContainEqual(hotelKeys.reservation("r1"));
    expect(keys).toContainEqual(hotelKeys.stayGuests("r1"));
    expect(keys).toContainEqual(hotelKeys.frontDeskAll());
    expect(keys).toContainEqual(hotelKeys.folio("r1"));
  });

  it("a folio write invalidates the folio and the reservation", async () => {
    vi.mocked(hotel.addCharge).mockResolvedValue({} as never);
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useAddChargeMutation(), { wrapper });

    await act(() =>
      result.current.mutateAsync({
        reservationId: "r1",
        body: { description: "x", amountGrossVnd: 1 },
      }),
    );

    const keys = spy.mock.calls.map((c) => c[0]?.queryKey);
    expect(keys).toContainEqual(hotelKeys.folio("r1"));
    expect(keys).toContainEqual(hotelKeys.reservation("r1"));
  });

  it("creating a guest invalidates the guest searches", async () => {
    vi.mocked(hotel.createGuest).mockResolvedValue({} as never);
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useCreateGuestMutation(), { wrapper });

    await act(() => result.current.mutateAsync({ fullName: "A", phone: "1" }));

    expect(spy.mock.calls.map((c) => c[0]?.queryKey)).toContainEqual(hotelKeys.guestsAll());
  });

  it("useFrontDesk picks the list function for its kind", async () => {
    vi.mocked(hotel.listDepartures).mockResolvedValue([]);
    const { wrapper } = setup();
    const { result } = renderHook(() => useFrontDesk("departures", "2026-12-02"), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(hotel.listDepartures).toHaveBeenCalledWith({ marker: "api" }, "2026-12-02");
    expect(hotel.listArrivals).not.toHaveBeenCalled();
  });
});
