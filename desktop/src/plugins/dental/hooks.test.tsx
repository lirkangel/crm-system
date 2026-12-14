import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("./api", () => ({
  listDay: vi.fn(),
  getAppointment: vi.fn(),
  getPrevisit: vi.fn(),
  getBookingRequest: vi.fn(),
  listBookingRequests: vi.fn(),
  markArrived: vi.fn(),
  createVisitLink: vi.fn(),
  confirmBookingRequest: vi.fn(),
  applyPrevisit: vi.fn(),
  rescheduleAppointment: vi.fn(),
}));

import * as dental from "./api";
import {
  useApplyPrevisit,
  useBookingRequest,
  useBookingRequests,
  useConfirmBookingRequest,
  useCreateVisitLink,
  useDentalDay,
  useMarkArrived,
  usePrevisit,
  useRescheduleAppointment,
} from "./hooks";
import { dentalKeys } from "./keys";

function setup() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

const invalidatedKeys = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => (c[0] as { queryKey?: unknown } | undefined)?.queryKey);

describe("dental hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("a day list is read through the api with the date", async () => {
    vi.mocked(dental.listDay).mockResolvedValue([]);
    const { wrapper } = setup();
    const { result } = renderHook(() => useDentalDay("2026-12-20"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(dental.listDay).toHaveBeenCalledWith({ marker: "api" }, "2026-12-20");
  });

  it("previsit_cache_dropped_on_unmount", async () => {
    vi.mocked(dental.getPrevisit).mockResolvedValue({ appointmentId: "a1" } as never);
    const { qc, wrapper } = setup();
    const { result, unmount } = renderHook(() => usePrevisit("a1"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(qc.getQueryData(dentalKeys.previsit("a1"))).toBeDefined();

    unmount();
    await waitFor(() =>
      expect(qc.getQueryCache().find({ queryKey: dentalKeys.previsit("a1") })).toBeUndefined(),
    );
  });

  it("booking requests and their detail are dropped on unmount", async () => {
    vi.mocked(dental.listBookingRequests).mockResolvedValue([]);
    vi.mocked(dental.getBookingRequest).mockResolvedValue({ note: "x" } as never);
    const { qc, wrapper } = setup();
    const { result, unmount } = renderHook(
      () => [useBookingRequests({ status: "PENDING" }), useBookingRequest("b1")],
      { wrapper },
    );
    await waitFor(() => expect(result.current.every((q) => q.isSuccess)).toBe(true));

    unmount();
    await waitFor(() => {
      expect(qc.getQueryCache().find({ queryKey: dentalKeys.bookingRequestsAll() })).toBeUndefined();
      expect(qc.getQueryCache().find({ queryKey: dentalKeys.bookingRequest("b1") })).toBeUndefined();
    });
  });

  it("a refused previsit read is not retried", async () => {
    vi.mocked(dental.getPrevisit).mockRejectedValue(new Error("403"));
    const qc = new QueryClient(); // the library default would retry three times
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePrevisit("a1"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(dental.getPrevisit).toHaveBeenCalledTimes(1);
  });

  it("mark_arrived_invalidates_day_and_appointment", async () => {
    vi.mocked(dental.markArrived).mockResolvedValue({ id: "a1" } as never);
    const { qc, wrapper } = setup();
    qc.setQueryData(dentalKeys.day("2026-12-20"), []);
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useMarkArrived(), { wrapper });

    await act(() => result.current.mutateAsync({ appointmentId: "a1" }));

    expect(dental.markArrived).toHaveBeenCalledWith({ marker: "api" }, "a1");
    const keys = invalidatedKeys(spy);
    expect(keys).toContainEqual(dentalKeys.dayAll());
    expect(keys).toContainEqual(dentalKeys.appointment("a1"));
    expect(qc.getQueryState(dentalKeys.day("2026-12-20"))?.isInvalidated).toBe(true);
  });

  it("reschedule sends the version and invalidates the day and appointment", async () => {
    vi.mocked(dental.rescheduleAppointment).mockResolvedValue({ id: "a1" } as never);
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useRescheduleAppointment(), { wrapper });
    const body = { startsAt: "2026-12-21T10:00:00+07:00" };

    await act(() => result.current.mutateAsync({ appointmentId: "a1", body, version: 3 }));

    expect(dental.rescheduleAppointment).toHaveBeenCalledWith({ marker: "api" }, "a1", body, 3);
    expect(invalidatedKeys(spy)).toContainEqual(dentalKeys.dayAll());
    expect(invalidatedKeys(spy)).toContainEqual(dentalKeys.appointment("a1"));
  });

  it("confirm_invalidates_requests_request_and_day", async () => {
    vi.mocked(dental.confirmBookingRequest).mockResolvedValue({ id: "a9" } as never);
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useConfirmBookingRequest(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ requestId: "b1", version: 4, body: { override: true } }),
    );

    expect(dental.confirmBookingRequest).toHaveBeenCalledWith(
      { marker: "api" },
      "b1",
      { override: true },
      4,
    );
    const keys = invalidatedKeys(spy);
    expect(keys).toContainEqual(dentalKeys.bookingRequestsAll());
    expect(keys).toContainEqual(dentalKeys.bookingRequest("b1"));
    expect(keys).toContainEqual(dentalKeys.dayAll());
  });

  it("apply passes both versions and refreshes the form", async () => {
    vi.mocked(dental.applyPrevisit).mockResolvedValue({ id: "p1" } as never);
    const { qc, wrapper } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useApplyPrevisit(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ appointmentId: "a1", formVersion: 2, patientVersion: 9 }),
    );

    expect(dental.applyPrevisit).toHaveBeenCalledWith({ marker: "api" }, "a1", 2, 9);
    expect(invalidatedKeys(spy)).toContainEqual(dentalKeys.previsit("a1"));
  });

  it("a created visit link goes to the caller and is not written to the cache", async () => {
    vi.mocked(dental.createVisitLink).mockResolvedValue({
      url: "https://x/t/secret",
      expiresAt: "2026-12-30T00:00:00Z",
    });
    const { qc, wrapper } = setup();
    const { result, unmount } = renderHook(() => useCreateVisitLink(), { wrapper });

    let created: { url: string } | undefined;
    await act(async () => {
      created = await result.current.mutateAsync({ appointmentId: "a1" });
    });

    expect(created?.url).toBe("https://x/t/secret");
    expect(JSON.stringify(qc.getQueryCache().getAll().map((q) => q.state.data))).not.toContain("secret");
    // dropped from the mutation cache once settled and no longer observed
    unmount();
    await waitFor(() => expect(qc.getMutationCache().getAll()).toHaveLength(0), { timeout: 2000 });
  });
});
