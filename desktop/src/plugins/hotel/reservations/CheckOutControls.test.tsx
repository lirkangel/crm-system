import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api" }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  getFolio: vi.fn(),
  checkOut: vi.fn(),
  undoCheckOut: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { FolioView, ReservationView } from "../types";
import { CheckOutControls } from "./CheckOutControls";

const RES: ReservationView = {
  id: "r1",
  code: "RSV-001",
  guestId: "g1",
  guestName: "A",
  roomId: "rm1",
  roomNumber: "101",
  checkIn: "2026-11-29",
  checkOut: "2026-12-01",
  nights: 2,
  adults: 1,
  status: "CHECKED_IN",
  nightlyRateGrossVnd: 1000000,
  totalGrossVnd: 2000000,
  notes: null,
  createdAt: "2026-11-01T00:00:00Z",
  cancelledAt: null,
  source: "PHONE",
  otaChannel: null,
  otaReference: null,
  checkedInAt: "2026-11-29T03:00:00Z",
  checkedOutAt: null,
  version: 1,
};

const FOLIO = (balance: number): FolioView => ({
  reservationId: "r1",
  status: "CHECKED_IN",
  roomChargeGrossVnd: 2000000,
  charges: [],
  payments: [],
  chargesTotalGrossVnd: 0,
  paymentsTotalGrossVnd: 2000000 - balance,
  balanceGrossVnd: balance,
});

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderControls(r: ReservationView = RES) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (reservation: ReservationView) => (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <CheckOutControls reservation={reservation} />
      </QueryClientProvider>
    </I18nextProvider>
  );
  const { rerender } = render(ui(r));
  return { show: (reservation: ReservationView) => rerender(ui(reservation)) };
}

describe("CheckOutControls", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    user(["hotel.folio.read", "hotel.stays.checkout"]);
  });

  it("checkout_hidden_until_zero_balance", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO(500000));
    renderControls();
    expect(await screen.findByText(/Còn nợ 500\.000 ₫/)).toBeInTheDocument();
    expect(screen.getByText(/thanh toán đủ trước khi trả phòng/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Trả phòng" })).not.toBeInTheDocument();
  });

  it("checkout_shown_at_zero_balance", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO(0));
    renderControls();
    expect(await screen.findByRole("button", { name: "Trả phòng" })).toBeInTheDocument();
  });

  it("checkout_confirms_and_posts", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO(0));
    vi.mocked(hotel.checkOut).mockResolvedValue({ ...RES, status: "CHECKED_OUT" });
    renderControls();
    await u.click(await screen.findByRole("button", { name: "Trả phòng" }));
    const dialog = await screen.findByRole("dialog");
    expect(hotel.checkOut).not.toHaveBeenCalled();
    await u.click(within(dialog).getByRole("button", { name: "Xác nhận trả phòng" }));
    await waitFor(() => expect(hotel.checkOut).toHaveBeenCalledWith(apiClient, "r1"));
    expect(toast.success).toHaveBeenCalledWith("Đã trả phòng");
  });

  it("a reservation that turns checked-out under the open dialog does not ask to undo it", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO(0));
    vi.mocked(hotel.checkOut).mockReturnValue(new Promise(() => {}));
    const { show } = renderControls();
    await u.click(await screen.findByRole("button", { name: "Trả phòng" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Xác nhận trả phòng" }));

    show({ ...RES, status: "CHECKED_OUT", checkedOutAt: new Date().toISOString() });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hoàn tác trả phòng" })).toBeInTheDocument();
  });

  it("checkout_balance_due_from_server_is_shown", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO(0));
    vi.mocked(hotel.checkOut).mockRejectedValue(
      new ApiError(409, "HOTEL_BALANCE_DUE", "x", undefined, "balance due: 5 VND"),
    );
    renderControls();
    await u.click(await screen.findByRole("button", { name: "Trả phòng" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Xác nhận trả phòng" }));
    expect(await within(dialog).findByText(/Không thể trả phòng khi số dư chưa bằng 0/)).toBeInTheDocument();
    expect(within(dialog).queryByText("balance due: 5 VND")).not.toBeInTheDocument();
    // The stale zero balance is refetched.
    await waitFor(() => expect(hotel.getFolio).toHaveBeenCalledTimes(2));
  });

  it("undo_refusal_is_localised", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.undoCheckOut).mockRejectedValue(
      new ApiError(409, "HOTEL_INVALID_STATE", "x", undefined, "Check-out can only be undone on the day it happened (2026-11-29)"),
    );
    renderControls({ ...RES, status: "CHECKED_OUT", checkedOutAt: new Date(Date.now() - 3600_000).toISOString() });
    await u.click(screen.getByRole("button", { name: "Hoàn tác trả phòng" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hoàn tác trả phòng" }));
    expect(await within(dialog).findByText("Chỉ có thể hoàn tác trả phòng trong ngày trả phòng.")).toBeInTheDocument();
  });

  it("no_checkout_permission_shows_nothing", async () => {
    user(["hotel.folio.read"]);
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO(0));
    renderControls();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/Còn nợ/)).not.toBeInTheDocument();
  });

  it("without_folio_read_the_server_decides", async () => {
    user(["hotel.stays.checkout"]);
    renderControls();
    expect(await screen.findByRole("button", { name: "Trả phòng" })).toBeInTheDocument();
    expect(hotel.getFolio).not.toHaveBeenCalled();
  });

  it("undo_checkout_shown_for_recent_checkout_and_posts", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.undoCheckOut).mockResolvedValue(RES);
    renderControls({ ...RES, status: "CHECKED_OUT", checkedOutAt: new Date(Date.now() - 3600_000).toISOString() });
    await u.click(screen.getByRole("button", { name: "Hoàn tác trả phòng" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hoàn tác trả phòng" }));
    await waitFor(() => expect(hotel.undoCheckOut).toHaveBeenCalledWith(apiClient, "r1"));
    expect(hotel.getFolio).not.toHaveBeenCalled();
  });

  it("undo_checkout_hidden_after_a_day", () => {
    renderControls({ ...RES, status: "CHECKED_OUT", checkedOutAt: new Date(Date.now() - 30 * 3600_000).toISOString() });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("other_statuses_show_nothing", () => {
    renderControls({ ...RES, status: "CONFIRMED" });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
