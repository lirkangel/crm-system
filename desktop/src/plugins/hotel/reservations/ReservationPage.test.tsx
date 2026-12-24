import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api", blob: vi.fn() }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  getReservation: vi.fn(),
  listStayGuests: vi.fn(),
  correctStayGuest: vi.fn(),
  getGuestLink: vi.fn(),
  createGuestLink: vi.fn(),
  revokeGuestLink: vi.fn(),
  listPreArrivalGuests: vi.fn(),
  cancelReservation: vi.fn(),
  undoCheckIn: vi.fn(),
  listRooms: vi.fn(),
  getFolio: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { PreArrivalGuestView, ReservationView, StayGuestView } from "../types";
import { hotelPlugin } from "../index";
import { ReservationPage } from "./ReservationPage";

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
  status: "CONFIRMED",
  nightlyRateGrossVnd: 1000000,
  totalGrossVnd: 2000000,
  notes: "Late arrival",
  createdAt: "2026-11-01T00:00:00Z",
  cancelledAt: null,
  source: "OTA",
  otaChannel: "AGODA",
  otaReference: "AG-77",
  checkedInAt: null,
  checkedOutAt: null,
  version: 1,
};

const SG: StayGuestView = {
  id: "sg1",
  idType: "CCCD",
  idNumber: "012345678901",
  fullName: "Tran Thi B",
  dateOfBirth: "1990-05-06",
  nationality: "VN",
  address: "Hanoi",
  visaNumber: null,
  entryDate: null,
  version: 4,
};

const PA: PreArrivalGuestView = {
  id: "pa1",
  idType: "CCCD",
  idNumber: "099988877766",
  fullName: "Le Van C",
  dateOfBirth: "1985-01-02",
  nationality: "VN",
  address: null,
  visaNumber: null,
  entryDate: null,
  idScanId: "scan1",
  editedFields: ["fullName"],
  consentAt: "2026-11-28T01:00:00Z",
  submittedAt: "2026-11-28T01:00:00Z",
};

const ALL = [
  "hotel.reservations.read",
  "hotel.reservations.cancel",
  "hotel.stays.read",
  "hotel.stays.checkin",
];

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderPage() {
  return renderPageWithClient().view;
}

function renderPageWithClient(state?: unknown) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[{ pathname: "/hotel/reservations/r1", state }]}>
          <Routes>
            <Route path="/hotel/reservations/:id" element={<ReservationPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { view, qc };
}

describe("ReservationPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:url-${++n}`);
    URL.revokeObjectURL = vi.fn();
    apiClient.blob.mockResolvedValue(new Blob(["x"]));
    vi.mocked(hotel.getReservation).mockResolvedValue(RES);
    vi.mocked(hotel.listStayGuests).mockResolvedValue([]);
    vi.mocked(hotel.getGuestLink).mockResolvedValue({ exists: false, createdAt: null, expiresAt: null });
    vi.mocked(hotel.listPreArrivalGuests).mockResolvedValue([]);
    vi.mocked(hotel.listRooms).mockResolvedValue([]);
    user(ALL);
  });

  it("header_shows_reservation_fields", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: /RSV-001/ })).toBeInTheDocument();
    expect(screen.getByText("Đã xác nhận")).toBeInTheDocument();
    expect(screen.getByText("Nguyen Van A")).toBeInTheDocument();
    expect(screen.getByText("101")).toBeInTheDocument();
    expect(screen.getByText(/30\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/02\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText("1.000.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("2.000.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("Late arrival")).toBeInTheDocument();
    expect(screen.getByText("AG-77")).toBeInTheDocument();
  });

  it("asks for the folio alongside the reservation, not after it", async () => {
    user([...ALL, "hotel.folio.read"]);
    vi.mocked(hotel.getReservation).mockReturnValue(new Promise(() => {}));
    vi.mocked(hotel.getFolio).mockReturnValue(new Promise(() => {}));
    renderPage();
    await waitFor(() => expect(hotel.getFolio).toHaveBeenCalledWith(apiClient, "r1"));
    expect(hotel.getReservation).toHaveBeenCalledTimes(1);
  });

  it("does not ask for the folio without the permission", async () => {
    renderPage();
    await screen.findByRole("heading", { name: /RSV-001/ });
    expect(hotel.getFolio).not.toHaveBeenCalled();
  });

  it("back_link_returns_to_where_the_user_came_from", async () => {
    renderPageWithClient({ from: "/hotel" });
    await screen.findByRole("heading", { name: /RSV-001/ });
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute("href", "/hotel");
  });

  it("back_link_falls_back_to_the_reservation_list", async () => {
    renderPage();
    await screen.findByRole("heading", { name: /RSV-001/ });
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute(
      "href",
      "/hotel/reservations",
    );
  });

  it("guest_link_create_copy_revoke", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const u = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    vi.mocked(hotel.createGuestLink).mockResolvedValue({
      url: "https://checkin.example/g/TOKEN123",
      expiresAt: "2026-12-01T00:00:00Z",
    });
    vi.mocked(hotel.revokeGuestLink).mockResolvedValue(undefined);
    renderPage();
    const createButton = await screen.findByRole("button", { name: "Tạo liên kết" });
    vi.mocked(hotel.getGuestLink).mockResolvedValue({
      exists: true,
      createdAt: "2026-11-29T00:00:00Z",
      expiresAt: "2026-12-01T00:00:00Z",
    });
    await u.click(createButton);

    expect(hotel.createGuestLink).toHaveBeenCalledWith(apiClient, "r1");
    const link = await screen.findByDisplayValue("https://checkin.example/g/TOKEN123");
    await u.click(screen.getByRole("button", { name: "Sao chép liên kết" }));
    expect(writeText).toHaveBeenCalledWith("https://checkin.example/g/TOKEN123");
    expect(toast.success).toHaveBeenCalledWith("Đã sao chép liên kết");
    expect(link).toBeInTheDocument();

    await u.click(await screen.findByRole("button", { name: "Thu hồi liên kết" }));
    await waitFor(() => expect(hotel.revokeGuestLink).toHaveBeenCalledWith(apiClient, "r1"));
    // The one-time URL does not linger once the link is revoked.
    await waitFor(() =>
      expect(screen.queryByDisplayValue("https://checkin.example/g/TOKEN123")).not.toBeInTheDocument(),
    );
  });

  it("copy_failure_shows_error_toast", async () => {
    const u = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    vi.mocked(hotel.createGuestLink).mockResolvedValue({ url: "https://x/y", expiresAt: "2026-12-01T00:00:00Z" });
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Tạo liên kết" }));
    await u.click(await screen.findByRole("button", { name: "Sao chép liên kết" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Không thể sao chép liên kết"));
  });

  it("pre_arrival_list_shows_submission", async () => {
    vi.mocked(hotel.listPreArrivalGuests).mockResolvedValue([PA]);
    const u = userEvent.setup();
    renderPage();
    expect(await screen.findByText("Le Van C")).toBeInTheDocument();
    expect(screen.getByText("099988877766")).toBeInTheDocument();
    expect(screen.getByText(/Khách đã chỉnh sửa/)).toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Xem ảnh giấy tờ" }));
    await screen.findByAltText("Ảnh giấy tờ của Le Van C");
    expect(apiClient.blob).toHaveBeenCalledWith(
      "/api/v1/plugins/hotel/reservations/r1/pre-arrival-guests/pa1/id-scan",
    );
  });

  it("use_for_checkin_opens_prefilled_check_in_dialog", async () => {
    vi.mocked(hotel.listPreArrivalGuests).mockResolvedValue([PA]);
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Dùng để nhận phòng" }));
    const dialog = await screen.findByRole("dialog");
    const first = within(within(dialog).getByRole("group", { name: "Khách 1" }));
    expect(first.getByLabelText("Họ và tên")).toHaveValue("Le Van C");
  });

  it("check_in_button_only_when_confirmed_and_permitted", async () => {
    const view = renderPage();
    expect(await screen.findByRole("button", { name: "Nhận phòng" })).toBeInTheDocument();
    view.unmount();

    user(["hotel.reservations.read", "hotel.stays.read"]);
    const second = renderPage();
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByRole("button", { name: "Nhận phòng" })).not.toBeInTheDocument();
    second.unmount();

    user(ALL);
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    renderPage();
    await screen.findByText("Đang ở");
    expect(screen.queryByRole("button", { name: "Nhận phòng" })).not.toBeInTheDocument();
  });

  it("undo_check_in_confirms_first", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN", checkedInAt: new Date().toISOString() });
    vi.mocked(hotel.undoCheckIn).mockResolvedValue(RES);
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hoàn tác nhận phòng" }));
    expect(hotel.undoCheckIn).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hoàn tác nhận phòng" }));
    await waitFor(() => expect(hotel.undoCheckIn).toHaveBeenCalledWith(apiClient, "r1"));
    expect(toast.success).toHaveBeenCalledWith("Đã hoàn tác nhận phòng");
  });

  it("undo_check_in_shows_server_refusal", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN", checkedInAt: new Date().toISOString() });
    vi.mocked(hotel.undoCheckIn).mockRejectedValue(
      new ApiError(409, "HOTEL_INVALID_STATE", "x", null, "Check-in can only be undone on the day it happened"),
    );
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hoàn tác nhận phòng" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hoàn tác nhận phòng" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Trạng thái hiện tại của đặt phòng không cho phép thao tác này");
  });

  it("undo_check_in_hidden_after_the_check_in_business_day", async () => {
    const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN", checkedInAt: yesterday });
    renderPage();
    await screen.findByText("Đang ở");
    expect(screen.queryByRole("button", { name: "Hoàn tác nhận phòng" })).not.toBeInTheDocument();
  });

  it("undo_check_in_refusal_reloads_the_reservation", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN", checkedInAt: new Date().toISOString() });
    vi.mocked(hotel.undoCheckIn).mockRejectedValue(new ApiError(409, "HOTEL_INVALID_STATE", "x"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hoàn tác nhận phòng" }));
    const dialog = await screen.findByRole("dialog");
    expect(hotel.getReservation).toHaveBeenCalledTimes(1);
    await u.click(within(dialog).getByRole("button", { name: "Hoàn tác nhận phòng" }));
    await within(dialog).findByRole("alert");
    await waitFor(() => expect(hotel.getReservation).toHaveBeenCalledTimes(2));
  });

  it("failed_refresh_keeps_the_page_and_an_open_dialog", async () => {
    const u = userEvent.setup();
    const { qc } = renderPageWithClient();
    await u.click(await screen.findByRole("button", { name: "Nhận phòng" }));
    const dialog = await screen.findByRole("dialog");
    await u.type(within(dialog).getAllByLabelText("Họ và tên")[0]!, "Tran Thi B");

    vi.mocked(hotel.getReservation).mockRejectedValue(new TypeError("Failed to fetch"));
    await act(() => qc.refetchQueries({ queryKey: ["hotel", "reservation", "r1"], exact: true }));

    expect(await screen.findByText(/Không làm mới được dữ liệu/)).toBeInTheDocument();
    // The modal hides the page from the accessibility tree; it is still rendered behind it.
    expect(screen.getByRole("heading", { name: /RSV-001/, hidden: true })).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getAllByLabelText("Họ và tên")[0]).toHaveValue("Tran Thi B");
  });

  it("pre_arrival_submissions_are_not_fetched_once_checked_in", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    renderPage();
    await screen.findByText("Đang ở");
    expect(hotel.listPreArrivalGuests).not.toHaveBeenCalled();
  });

  it("undo_check_in_hidden_without_permission", async () => {
    user(["hotel.reservations.read", "hotel.stays.read"]);
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    renderPage();
    await screen.findByText("Đang ở");
    expect(screen.queryByRole("button", { name: "Hoàn tác nhận phòng" })).not.toBeInTheDocument();
  });

  it("cancel_only_when_confirmed_and_permitted", async () => {
    vi.mocked(hotel.cancelReservation).mockResolvedValue({ ...RES, status: "CANCELLED" });
    const u = userEvent.setup();
    const view = renderPage();
    await u.click(await screen.findByRole("button", { name: "Hủy đặt phòng" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hủy đặt phòng" }));
    await waitFor(() => expect(hotel.cancelReservation).toHaveBeenCalledWith(apiClient, "r1"));
    expect(toast.success).toHaveBeenCalledWith("Đã hủy đặt phòng");
    view.unmount();

    // Not confirmed: no cancel button.
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    const second = renderPage();
    await screen.findByText("Đang ở");
    expect(screen.queryByRole("button", { name: "Hủy đặt phòng" })).not.toBeInTheDocument();
    second.unmount();

    // Confirmed but not permitted.
    vi.mocked(hotel.getReservation).mockResolvedValue(RES);
    user(["hotel.reservations.read"]);
    renderPage();
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByRole("button", { name: "Hủy đặt phòng" })).not.toBeInTheDocument();
  });

  it("cancel_refused_as_already_cancelled_reloads_the_reservation", async () => {
    vi.mocked(hotel.cancelReservation).mockRejectedValue(new ApiError(409, "HOTEL_ALREADY_CANCELLED", "x"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hủy đặt phòng" }));
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CANCELLED", cancelledAt: "2026-11-29T01:00:00Z" });
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hủy đặt phòng" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Đặt phòng này đã được hủy.");
    await waitFor(() => expect(hotel.getReservation).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Đã hủy", { selector: "span, div" })).toBeInTheDocument();
  });

  it("a_new_reservation_id_starts_a_fresh_page", async () => {
    const route = hotelPlugin.routes.find((r) => r.path === "/hotel/reservations/:id")!;
    vi.mocked(hotel.getReservation).mockImplementation(async (_api, id) => ({ ...RES, id, code: id === "r2" ? "RSV-002" : "RSV-001" }));
    const u = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function GoNext() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate("/hotel/reservations/r2")}>
          next
        </button>
      );
    }
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/hotel/reservations/r1"]}>
            <GoNext />
            <Routes>
              <Route path={route.path} element={route.element} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    );
    await u.click(await screen.findByRole("button", { name: "Hủy đặt phòng" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    // e.g. a notification link while a dialog is open: the dialog belongs to r1 and must not follow to r2.
    fireEvent.click(screen.getByRole("button", { name: "next", hidden: true }));
    expect(await screen.findByRole("heading", { name: /RSV-002/ })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("read_only_user_sees_no_write_buttons", async () => {
    user(["hotel.reservations.read", "hotel.stays.read"]);
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    vi.mocked(hotel.listStayGuests).mockResolvedValue([SG]);
    renderPage();
    await screen.findByText("Tran Thi B");
    expect(screen.queryByRole("button", { name: "Hủy đặt phòng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa thông tin giấy tờ" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tạo liên kết" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thu hồi liên kết" })).not.toBeInTheDocument();
  });

  it("read_only_user_confirmed_sees_link_and_submission_but_no_write_buttons", async () => {
    user(["hotel.reservations.read", "hotel.stays.read"]);
    vi.mocked(hotel.getGuestLink).mockResolvedValue({
      exists: true,
      createdAt: "2026-11-29T00:00:00Z",
      expiresAt: "2026-12-01T00:00:00Z",
    });
    vi.mocked(hotel.listPreArrivalGuests).mockResolvedValue([PA]);
    renderPage();
    expect(await screen.findByText("Le Van C")).toBeInTheDocument();
    expect(screen.getByText(/Đang có liên kết cho khách/)).toBeInTheDocument();
    for (const name of ["Tạo liên kết", "Tạo lại liên kết", "Thu hồi liên kết", "Dùng để nhận phòng", "Hủy đặt phòng"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("checked_out_stay_offers_no_identity_correction", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_OUT" });
    vi.mocked(hotel.listStayGuests).mockResolvedValue([SG]);
    renderPage();
    await screen.findByText("Tran Thi B");
    expect(screen.queryByRole("button", { name: "Sửa thông tin giấy tờ" })).not.toBeInTheDocument();
  });

  it("edited_field_markers_are_translated", async () => {
    vi.mocked(hotel.listPreArrivalGuests).mockResolvedValue([{ ...PA, editedFields: ["fullName", "weird"] }]);
    renderPage();
    expect(await screen.findByText("Khách đã chỉnh sửa: Họ và tên, weird")).toBeInTheDocument();
  });

  it("missing_photo_reads_no_photo", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    vi.mocked(hotel.listStayGuests).mockResolvedValue([SG]);
    apiClient.blob.mockRejectedValue(new ApiError(404, "NOT_FOUND", "gone"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Xem ảnh giấy tờ" }));
    expect(await screen.findByText("Không có ảnh giấy tờ")).toBeInTheDocument();
  });

  it("unknown_reservation_shows_not_found_with_back_link", async () => {
    vi.mocked(hotel.getReservation).mockRejectedValue(new ApiError(404, "NOT_FOUND", "nope"));
    renderPage();
    expect(await screen.findByText("Không tìm thấy đặt phòng")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lễ tân" })).toHaveAttribute("href", "/hotel");
  });

  it("english_nights_pluralises", async () => {
    await i18n.changeLanguage("en");
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, nights: 1 });
    renderPage();
    expect(await screen.findByText(/\(1 night\)/)).toBeInTheDocument();
    await i18n.changeLanguage("vi");
  });

  it("identity_correction_validates_and_maps_server_field", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    vi.mocked(hotel.listStayGuests).mockResolvedValue([{ ...SG, address: null }]);
    vi.mocked(hotel.correctStayGuest).mockRejectedValue(
      new ApiError(400, "VALIDATION", "bad", null, "idNumber too long", "idNumber"),
    );
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Sửa thông tin giấy tờ" }));
    const dialog = await screen.findByRole("dialog");
    // VN without address is rejected locally.
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(within(dialog).getByText("Công dân Việt Nam cần có địa chỉ")).toBeInTheDocument();
    expect(hotel.correctStayGuest).not.toHaveBeenCalled();
    await u.type(within(dialog).getByLabelText("Địa chỉ"), "Hanoi");
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));
    // Server field error lands on the input, no banner.
    expect(await within(dialog).findByText("idNumber too long")).toBeInTheDocument();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("identity_correction_conflict_shows_reload", async () => {
    vi.mocked(hotel.getReservation).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    vi.mocked(hotel.listStayGuests).mockResolvedValue([SG]);
    vi.mocked(hotel.correctStayGuest).mockRejectedValue(new ApiError(409, "CONFLICT", "conflict"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Sửa thông tin giấy tờ" }));
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Họ và tên");
    await u.clear(name);
    await u.type(name, "Tran Thi Bich");
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(hotel.correctStayGuest).toHaveBeenCalledWith(
      apiClient,
      "r1",
      "sg1",
      expect.objectContaining({ fullName: "Tran Thi Bich", idNumber: "012345678901", nationality: "VN" }),
      4,
    );
    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("đã được người khác thay đổi");
    const before = vi.mocked(hotel.listStayGuests).mock.calls.length;
    await u.click(within(alert).getByRole("button", { name: "Tải lại" }));
    await waitFor(() => expect(vi.mocked(hotel.listStayGuests).mock.calls.length).toBeGreaterThan(before));
  });
});
