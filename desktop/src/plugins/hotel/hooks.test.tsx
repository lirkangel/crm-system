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
  listStayGuests: vi.fn(),
  listPreArrivalGuests: vi.fn(),
  getFolio: vi.fn(),
  listReservations: vi.fn(),
  getAvailability: vi.fn(),
  createReservation: vi.fn(),
}));

import * as hotel from "./api";
import {
  useCheckInMutation,
  useAddChargeMutation,
  useAvailability,
  useCreateReservationMutation,
  useFolio,
  useFrontDesk,
  useReservation,
  useReservations,
  useCreateGuestMutation,
  usePreArrivalGuests,
  useStayGuests,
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

  it("check_in_reloads_the_reservation_its_folio_and_guests_once_each", async () => {
    vi.mocked(hotel.checkIn).mockResolvedValue({ id: "r1" } as never);
    vi.mocked(hotel.getReservation).mockResolvedValue({ id: "r1" } as never);
    vi.mocked(hotel.getFolio).mockResolvedValue({ reservationId: "r1" } as never);
    vi.mocked(hotel.listStayGuests).mockResolvedValue([]);
    const { qc, wrapper } = setup();
    qc.setQueryData(hotelKeys.frontDesk("arrivals"), []);
    const { result } = renderHook(
      () => ({ checkIn: useCheckInMutation(), reads: [useReservation("r1"), useFolio("r1"), useStayGuests("r1")] }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.reads.every((q) => q.isSuccess)).toBe(true));
    vi.mocked(hotel.getReservation).mockClear();
    vi.mocked(hotel.getFolio).mockClear();
    vi.mocked(hotel.listStayGuests).mockClear();

    await act(() => result.current.checkIn.mutateAsync({ reservationId: "r1", body: { adults: [] } }));

    expect(hotel.checkIn).toHaveBeenCalledWith({ marker: "api" }, "r1", { adults: [] });
    expect(hotel.getReservation).toHaveBeenCalledTimes(1);
    expect(hotel.getFolio).toHaveBeenCalledTimes(1);
    expect(hotel.listStayGuests).toHaveBeenCalledTimes(1);
    expect(qc.getQueryState(hotelKeys.frontDesk("arrivals"))?.isInvalidated).toBe(true);
  });

  it("a folio write shows the folio it answered with, without reading it again", async () => {
    const before = { reservationId: "r1", balanceGrossVnd: 1 };
    const after = { reservationId: "r1", balanceGrossVnd: 2 };
    vi.mocked(hotel.getFolio).mockResolvedValue(before as never);
    vi.mocked(hotel.getReservation).mockResolvedValue({ id: "r1" } as never);
    vi.mocked(hotel.addCharge).mockResolvedValue(after as never);
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({ add: useAddChargeMutation(), folio: useFolio("r1"), reservation: useReservation("r1") }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.folio.data).toEqual(before));

    await act(() =>
      result.current.add.mutateAsync({ reservationId: "r1", body: { description: "x", amountGrossVnd: 1 } }),
    );

    await waitFor(() => expect(result.current.folio.data).toEqual(after));
    expect(hotel.getFolio).toHaveBeenCalledTimes(1);
    expect(hotel.getReservation).toHaveBeenCalledTimes(1);
  });

  it("a folio read already on its way does not overwrite the answer of a later write", async () => {
    const before = { reservationId: "r1", balanceGrossVnd: 1 };
    const after = { reservationId: "r1", balanceGrossVnd: 2 };
    vi.mocked(hotel.getFolio).mockResolvedValueOnce(before as never);
    vi.mocked(hotel.addCharge).mockResolvedValue(after as never);
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => ({ add: useAddChargeMutation(), folio: useFolio("r1") }), { wrapper });
    await waitFor(() => expect(result.current.folio.data).toEqual(before));
    let answerSlowRead: (folio: unknown) => void = () => {};
    vi.mocked(hotel.getFolio).mockReturnValueOnce(new Promise((resolve) => (answerSlowRead = resolve)) as never);
    act(() => void result.current.folio.refetch());

    await act(() =>
      result.current.add.mutateAsync({ reservationId: "r1", body: { description: "x", amountGrossVnd: 1 } }),
    );
    await act(async () => answerSlowRead(before));

    await act(() => new Promise((resolve) => setTimeout(resolve, 20))); // time for a late answer to land
    expect(qc.getQueryData(hotelKeys.folio("r1"))).toEqual(after);
    await waitFor(() => expect(result.current.folio.data).toEqual(after));
  });

  it("a new reservation does not wait for the room search it was made from", async () => {
    const query = { checkIn: "2026-12-01", checkOut: "2026-12-02", adults: 1 };
    vi.mocked(hotel.getAvailability).mockResolvedValueOnce({ roomTypes: [] } as never);
    vi.mocked(hotel.createReservation).mockResolvedValue({ id: "r9" } as never);
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => ({ create: useCreateReservationMutation(), rooms: useAvailability(query) }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.rooms.isSuccess).toBe(true));
    // The reload of the room search never answers.
    vi.mocked(hotel.getAvailability).mockReturnValue(new Promise(() => {}));

    let created: unknown;
    await act(async () => {
      created = await Promise.race([
        result.current.create.mutateAsync({} as never),
        new Promise((resolve) => setTimeout(() => resolve("still waiting"), 200)),
      ]);
    });

    expect(created).toEqual({ id: "r9" });
    expect(qc.getQueryData(hotelKeys.reservation("r9"))).toEqual({ id: "r9" });
    // Still reloaded, in the background: the room just taken must not be offered to the next booking.
    expect(hotel.getAvailability).toHaveBeenCalledTimes(2);
  });

  it("a year still being typed is not sent to the server", async () => {
    vi.mocked(hotel.listArrivals).mockResolvedValue([]);
    vi.mocked(hotel.listReservations).mockResolvedValue([]);
    const { wrapper } = setup();
    const { rerender } = renderHook(
      ({ date }) => [useFrontDesk("arrivals", date), useReservations(date, "2026-12-31")],
      { wrapper, initialProps: { date: "0002-12-05" } },
    );
    rerender({ date: "0020-12-05" });
    rerender({ date: "0202-12-05" });
    expect(hotel.listArrivals).not.toHaveBeenCalled();
    expect(hotel.listReservations).not.toHaveBeenCalled();

    rerender({ date: "2026-12-05" });
    await waitFor(() => expect(hotel.listArrivals).toHaveBeenCalledTimes(1));
    expect(hotel.listReservations).toHaveBeenCalledTimes(1);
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

  it("identity lists leave the cache as soon as nothing shows them", async () => {
    vi.mocked(hotel.listStayGuests).mockResolvedValue([]);
    vi.mocked(hotel.listPreArrivalGuests).mockResolvedValue([]);
    const { qc, wrapper } = setup();
    const { result, unmount } = renderHook(() => [useStayGuests("r1"), usePreArrivalGuests("r1")], { wrapper });
    await waitFor(() => expect(result.current.every((q) => q.isSuccess)).toBe(true));
    expect(qc.getQueryData(hotelKeys.stayGuests("r1"))).toEqual([]);

    unmount();
    await waitFor(() => {
      expect(qc.getQueryCache().find({ queryKey: hotelKeys.stayGuests("r1") })).toBeUndefined();
      expect(qc.getQueryCache().find({ queryKey: hotelKeys.preArrivalGuests("r1") })).toBeUndefined();
    });
  });
});

