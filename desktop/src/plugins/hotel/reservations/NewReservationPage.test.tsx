import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("../api", () => ({
  getAvailability: vi.fn(),
  searchGuests: vi.fn(),
  createReservation: vi.fn(),
}));

import { ApiError } from "@/api/client";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { AvailabilityView, ReservationView } from "../types";
import { NewReservationPage } from "./NewReservationPage";

const AVAIL: AvailabilityView = {
  checkIn: "2026-11-30",
  checkOut: "2026-12-02",
  nights: 2,
  roomTypes: [
    {
      roomTypeId: "t1",
      code: "DLX",
      nameI18n: { vi: "Phòng Deluxe", en: "Deluxe" },
      nightlyRateGrossVnd: 1000000,
      totalGrossVnd: 2000000,
      rooms: [
        { id: "r101", number: "101", floor: 1 },
        { id: "r102", number: "102", floor: 1 },
      ],
    },
  ],
};

const CREATED = { id: "res-9", code: "R-9" } as ReservationView;

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/hotel/reservations/new"]}>
          <Routes>
            <Route path="/hotel/reservations/new" element={<NewReservationPage />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

async function toRoomStep(u: ReturnType<typeof userEvent.setup>) {
  await u.click(screen.getByRole("button", { name: "Xem phòng trống" }));
  await screen.findByText("Phòng Deluxe");
}

async function pickRoomAndGuest(u: ReturnType<typeof userEvent.setup>) {
  await toRoomStep(u);
  await u.click(screen.getByRole("button", { name: /101/ }));
  await u.click(await screen.findByRole("button", { name: "Nguyen Van A" }));
  await u.click(screen.getByRole("button", { name: "Tiếp tục" }));
}

describe("NewReservationPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-30T02:00:00Z") }); // HCM: 09:00 on 30/11
    await i18n.changeLanguage("vi");
    vi.mocked(hotel.getAvailability).mockResolvedValue(AVAIL);
    vi.mocked(hotel.searchGuests).mockResolvedValue([
      { id: "g1", fullName: "Nguyen Van A", phone: "0901", email: null, version: 1 },
    ]);
    vi.mocked(hotel.createReservation).mockResolvedValue(CREATED);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("invalid_dates_block_availability", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    const checkOut = screen.getByLabelText("Ngày trả phòng");
    await u.clear(checkOut);
    await u.type(checkOut, "2026-11-30");
    await u.click(screen.getByRole("button", { name: "Xem phòng trống" }));
    expect(screen.getByText("Ngày trả phòng phải sau ngày nhận phòng")).toBeInTheDocument();
    expect(hotel.getAvailability).not.toHaveBeenCalled();
  });

  it("walk_in_after_midnight_defaults_to_the_running_business_night", async () => {
    // 01:00 in Ho Chi Minh on 30/11: before the 06:00 cutoff, so the night of the 29th is still being sold.
    vi.setSystemTime(new Date("2026-11-29T18:00:00Z"));
    renderPage();
    expect(screen.getByLabelText("Ngày nhận phòng")).toHaveValue("2026-11-29");
    expect(screen.getByLabelText("Ngày trả phòng")).toHaveValue("2026-11-30");
  });

  it("pick_room_then_existing_guest_creates_and_navigates", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await pickRoomAndGuest(u);
    expect(hotel.getAvailability).toHaveBeenCalledWith(
      { marker: "api" },
      { checkIn: "2026-11-30", checkOut: "2026-12-01", adults: 1 },
    );
    await u.click(screen.getByRole("button", { name: "Tạo đặt phòng" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/hotel/reservations/res-9"));
    const body = vi.mocked(hotel.createReservation).mock.calls[0]![1];
    expect(body).toMatchObject({ guestId: "g1", roomId: "r101", checkIn: "2026-11-30", adults: 1 });
    expect(body.newGuest).toBeUndefined();
  });

  it("a_double_click_on_create_books_once", async () => {
    let finish: (v: typeof CREATED) => void = () => {};
    vi.mocked(hotel.createReservation).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await pickRoomAndGuest(u);
    const create = screen.getByRole("button", { name: "Tạo đặt phòng" });
    // Both clicks land before React re-renders the button disabled.
    act(() => {
      create.click();
      create.click();
    });
    await waitFor(() => expect(hotel.createReservation).toHaveBeenCalledTimes(1));
    act(() => finish(CREATED));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/hotel/reservations/res-9"));
    expect(hotel.createReservation).toHaveBeenCalledTimes(1);
  });

  it("new_guest_inline_sends_newGuest_only", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await toRoomStep(u);
    await u.click(screen.getByRole("button", { name: /102/ }));
    await u.click(screen.getByRole("button", { name: "Khách mới" }));
    await u.type(screen.getByLabelText("Họ và tên"), "Tran B");
    await u.type(screen.getByLabelText("Số điện thoại"), "0912");
    await u.click(screen.getByRole("button", { name: "Tiếp tục" }));
    await u.click(screen.getByRole("button", { name: "Tạo đặt phòng" }));
    await waitFor(() => expect(hotel.createReservation).toHaveBeenCalled());
    const body = vi.mocked(hotel.createReservation).mock.calls[0]![1];
    expect(body.newGuest).toMatchObject({ fullName: "Tran B", phone: "0912" });
    expect(body.guestId).toBeUndefined();
    expect(body.roomId).toBe("r102");
  });

  it("ota_source_requires_channel", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await pickRoomAndGuest(u);
    await u.selectOptions(screen.getByLabelText("Nguồn đặt phòng"), "OTA");
    await u.click(screen.getByRole("button", { name: "Tạo đặt phòng" }));
    expect(screen.getByText("Chọn kênh OTA")).toBeInTheDocument();
    expect(hotel.createReservation).not.toHaveBeenCalled();

    await u.selectOptions(screen.getByLabelText("Kênh OTA"), "AGODA");
    await u.type(screen.getByLabelText("Mã đặt phòng OTA"), "AG-1");
    await u.click(screen.getByRole("button", { name: "Tạo đặt phòng" }));
    await waitFor(() => expect(hotel.createReservation).toHaveBeenCalled());
    expect(vi.mocked(hotel.createReservation).mock.calls[0]![1]).toMatchObject({
      source: "OTA",
      otaChannel: "AGODA",
      otaReference: "AG-1",
    });
  });

  it("room_taken_conflict_returns_to_room_step", async () => {
    vi.mocked(hotel.createReservation).mockRejectedValue(
      new ApiError(409, "HOTEL_ROOM_UNAVAILABLE", "x", null, "Room 101 is already booked", null),
    );
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await pickRoomAndGuest(u);
    vi.mocked(hotel.getAvailability).mockClear();
    await u.click(screen.getByRole("button", { name: "Tạo đặt phòng" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Phòng đã có đặt phòng khác trong thời gian này");
    expect(screen.getByText("Phòng Deluxe")).toBeInTheDocument();
    await waitFor(() => expect(hotel.getAvailability).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Tạo đặt phòng" })).not.toBeInTheDocument();
  });
});
