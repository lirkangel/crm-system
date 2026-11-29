import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({ listReservations: vi.fn() }));

import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { ReservationView } from "../types";
import { ReservationsPage } from "./ReservationsPage";

const RES: ReservationView = {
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
  status: "CANCELLED",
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
};

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/hotel/reservations"]}>
          <Routes>
            <Route path="/hotel/reservations" element={<ReservationsPage />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("ReservationsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-30T02:00:00Z") }); // HCM: 09:00 on 30/11
    await i18n.changeLanguage("vi");
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { id: "u", username: "u", roles: [], permissions: ["hotel.reservations.read"] },
      loading: false,
    });
    vi.mocked(hotel.listReservations).mockResolvedValue([RES]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reservations_filters_by_dates", async () => {
    renderPage();
    await screen.findByText("RSV-001");
    expect(screen.getByText("Đã hủy")).toBeInTheDocument();
    // Defaults: today (the Ho Chi Minh business date) through 30 days later.
    expect(hotel.listReservations).toHaveBeenCalledWith({ marker: "api" }, "2026-11-30", "2026-12-30");

    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-01" } });
    await waitFor(() =>
      expect(hotel.listReservations).toHaveBeenCalledWith({ marker: "api" }, "2026-12-01", "2026-12-30"),
    );
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-12-10" } });
    await waitFor(() =>
      expect(hotel.listReservations).toHaveBeenCalledWith({ marker: "api" }, "2026-12-01", "2026-12-10"),
    );
  });

  it("defaults_start_on_the_business_date_before_the_cutoff", async () => {
    vi.setSystemTime(new Date("2026-11-29T18:00:00Z")); // 01:00 in Ho Chi Minh on 30/11
    renderPage();
    await screen.findByText("RSV-001");
    expect(hotel.listReservations).toHaveBeenCalledWith({ marker: "api" }, "2026-11-29", "2026-12-29");
  });

  it("reservation_row_opens_reservation", async () => {
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByText("RSV-001"));
    expect(screen.getByTestId("where")).toHaveTextContent("/hotel/reservations/r1");
  });
});
