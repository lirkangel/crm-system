import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({
  listArrivals: vi.fn(),
  listInHouse: vi.fn(),
  listDepartures: vi.fn(),
}));

import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { FrontDeskEntry } from "../types";
import { FrontDeskPage } from "./FrontDeskPage";

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function entry(over: Partial<FrontDeskEntry["reservation"]> = {}, pre = 0): FrontDeskEntry {
  return {
    late: false,
    overdue: false,
    preArrivalAdults: pre,
    reservation: {
      id: "r1",
      code: "RSV-001",
      guestId: "g1",
      guestName: "Nguyen Van A",
      roomId: "rm1",
      roomNumber: "101",
      checkIn: "2026-11-30",
      checkOut: "2026-12-02",
      nights: 2,
      adults: 2,
      status: "CONFIRMED",
      nightlyRateGrossVnd: 1000000,
      totalGrossVnd: 2000000,
      notes: null,
      createdAt: "2026-11-01T00:00:00Z",
      cancelledAt: null,
      source: "PHONE",
      otaChannel: null,
      otaReference: null,
      checkedInAt: null,
      checkedOutAt: null,
      version: 1,
      ...over,
    },
  };
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/hotel"]}>
          <Routes>
            <Route path="/hotel" element={<FrontDeskPage />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("FrontDeskPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    // 18:00 UTC on 29 Nov is 01:00 on 30 Nov in Ho Chi Minh City: before the 06:00 cutoff, so still the 29th's
    // business day (the server's desk "today").
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-29T18:00:00Z") });
    await i18n.changeLanguage("vi");
    user(["hotel.reservations.read"]);
    vi.mocked(hotel.listArrivals).mockResolvedValue([entry({}, 1)]);
    vi.mocked(hotel.listInHouse).mockResolvedValue([
      entry({ id: "r2", code: "RSV-002", guestName: "Tran B", status: "CHECKED_IN" }),
    ]);
    vi.mocked(hotel.listDepartures).mockResolvedValue([
      entry({ id: "r3", code: "RSV-003", guestName: "Le C", status: "CHECKED_IN" }),
    ]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("front_desk_shows_three_tabs_and_rows", async () => {
    const u = userEvent.setup();
    renderPage();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Đến hôm nay",
      "Đang lưu trú",
      "Trả phòng",
    ]);
    const row = (await screen.findByText("RSV-001")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Nguyen Van A")).toBeInTheDocument();
    expect(within(row).getByText("101")).toBeInTheDocument();
    expect(within(row).getByText("30/11/2026 – 02/12/2026")).toBeInTheDocument();
    expect(within(row).getByText("Đã xác nhận")).toBeInTheDocument();
    expect(within(row).getByText("Đã khai báo online (1)")).toBeInTheDocument();

    await u.click(screen.getByRole("tab", { name: "Đang lưu trú" }));
    expect(await screen.findByText("RSV-002")).toBeInTheDocument();
    expect(screen.getByText("Đang ở")).toBeInTheDocument();
    await u.click(screen.getByRole("tab", { name: "Trả phòng" }));
    expect(await screen.findByText("RSV-003")).toBeInTheDocument();
  });

  it("row_click_opens_reservation", async () => {
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByText("RSV-001"));
    expect(screen.getByTestId("where")).toHaveTextContent("/hotel/reservations/r1");
  });

  it("new_reservation_button_needs_create_permission", async () => {
    renderPage();
    await screen.findByText("RSV-001");
    expect(screen.queryByRole("button", { name: "Đặt phòng mới" })).not.toBeInTheDocument();
  });

  it("new_reservation_button_navigates_with_permission", async () => {
    user(["hotel.reservations.read", "hotel.reservations.create"]);
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đặt phòng mới" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/hotel/reservations/new");
  });

  it("date_change_refetches_with_date_param", async () => {
    renderPage();
    await screen.findByText("RSV-001");
    // Today (the business date in Ho Chi Minh, not UTC nor the calendar date) is sent as no date at all.
    expect(hotel.listArrivals).toHaveBeenCalledWith({ marker: "api" }, undefined);
    const input = screen.getByLabelText("Ngày");
    expect(input).toHaveValue("2026-11-29");

    fireEvent.change(input, { target: { value: "2026-12-05" } });
    await waitFor(() =>
      expect(hotel.listArrivals).toHaveBeenCalledWith({ marker: "api" }, "2026-12-05"),
    );

    fireEvent.change(input, { target: { value: "2026-11-29" } });
    // Back on today the date is dropped again (served from cache or refetched, never with a date).
    await waitFor(() => expect(screen.getByText("RSV-001")).toBeInTheDocument());
    for (const call of vi.mocked(hotel.listArrivals).mock.calls.slice(2)) {
      expect(call[1]).toBeUndefined();
    }
  });

  it("board_follows_the_business_date_past_the_cutoff_until_a_date_is_picked", async () => {
    vi.useRealTimers();
    // 05:59 in Ho Chi Minh on 30 Nov: still the 29th.
    vi.useFakeTimers({
      toFake: ["Date", "setInterval", "clearInterval"],
      now: new Date("2026-11-29T22:59:00Z"),
    });
    renderPage();
    await screen.findByText("RSV-001");
    const input = screen.getByLabelText("Ngày");
    expect(input).toHaveValue("2026-11-29");

    // Two minutes later the cutoff has passed: the board moves to the 30th by itself.
    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(input).toHaveValue("2026-11-30");
    expect(vi.mocked(hotel.listArrivals).mock.calls.every((call) => call[1] === undefined)).toBe(true);

    // A picked date stays put.
    fireEvent.change(input, { target: { value: "2026-12-05" } });
    act(() => vi.advanceTimersByTime(24 * 60 * 60_000));
    expect(input).toHaveValue("2026-12-05");
  });

  it("failed_refresh_keeps_the_rows_with_a_banner", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/hotel"]}>
            <Routes>
              <Route path="/hotel" element={<FrontDeskPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    );
    await screen.findByText("RSV-001");
    vi.mocked(hotel.listArrivals).mockRejectedValue(new TypeError("Failed to fetch"));
    await act(() => qc.refetchQueries());

    expect(await screen.findByRole("alert")).toHaveTextContent("Không làm mới được dữ liệu");
    expect(screen.getByText("RSV-001")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeInTheDocument();
  });

  it("shows_error_with_reload", async () => {
    vi.mocked(hotel.listArrivals).mockRejectedValue(new Error("boom"));
    renderPage();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeInTheDocument();
  });
});
