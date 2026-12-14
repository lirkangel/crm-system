import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({
  listDay: vi.fn(),
  markArrived: vi.fn(),
  markNoShow: vi.fn(),
  listBookingRequests: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as dental from "../api";
import type { AppointmentView, BookingRequestView } from "../types";
import { DayPage } from "./DayPage";

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function appt(over: Partial<AppointmentView> = {}): AppointmentView {
  return {
    id: "a1",
    patientId: "p1",
    patientName: "Nguyen Van A",
    patientPhone: "0901234567",
    startsAt: "2026-12-20T09:00:00+07:00",
    durationMinutes: 30,
    dentist: "BS Lan",
    reason: "Kiem tra",
    status: "BOOKED",
    previsit: "NONE",
    createdAt: "2026-12-01T00:00:00Z",
    version: 1,
    ...over,
  };
}

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const request = (id: string) => ({ id, status: "PENDING" }) as BookingRequestView;

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}

function GoBack() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      back
    </button>
  );
}

function renderPage(entry = "/dental") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/dental" element={<DayPage />} />
            <Route path="/dental/appointments/:id" element={<GoBack />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("DayPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    // 08:00 clinic time on 20/12, so a 09:00 appointment has not started.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T01:00:00Z") });
    await i18n.changeLanguage("vi");
    user(["dental.appointments.read"]);
    vi.mocked(dental.listDay).mockResolvedValue([appt()]);
    vi.mocked(dental.listBookingRequests).mockResolvedValue([]);
    vi.mocked(dental.markArrived).mockResolvedValue(appt({ status: "ARRIVED" }));
    vi.mocked(dental.markNoShow).mockResolvedValue(appt({ status: "NO_SHOW" }));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults_to_clinic_today_and_prev_next_change_the_date", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await screen.findByText("Nguyen Van A");
    expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-20");
    await u.click(screen.getByRole("button", { name: "Ngày sau" }));
    await waitFor(() => expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-21"));
    await u.click(screen.getByRole("button", { name: "Ngày trước" }));
    await u.click(screen.getByRole("button", { name: "Ngày trước" }));
    await waitFor(() => expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-19"));
    expect(screen.getByLabelText("Ngày")).toHaveValue("2026-12-19");
  });

  it("the_date_lives_in_the_url_so_back_from_an_appointment_returns_to_it", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await screen.findByText("Nguyen Van A");
    await u.click(screen.getByRole("button", { name: "Ngày sau" }));
    await waitFor(() => expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-21"));
    await u.click(await screen.findByText("Nguyen Van A"));
    await u.click(await screen.findByRole("button", { name: "back" }));
    expect(screen.getByLabelText("Ngày")).toHaveValue("2026-12-21");
    expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-21");
  });

  it("a_date_in_the_url_is_used_and_a_bad_one_falls_back_to_clinic_today", async () => {
    const first = renderPage("/dental?date=2026-12-25");
    await screen.findByText("Nguyen Van A");
    expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-25");
    first.unmount();
    renderPage("/dental?date=nonsense");
    await waitFor(() => expect(dental.listDay).toHaveBeenLastCalledWith({ marker: "api" }, "2026-12-20"));
  });

  it("rows_are_in_start_order_with_clinic_time_and_the_form_badge", async () => {
    vi.mocked(dental.listDay).mockResolvedValue([
      appt({ id: "late", patientName: "Late One", startsAt: "2026-12-20T14:30:00+07:00" }),
      appt({ id: "early", patientName: "Early One", startsAt: "2026-12-20T02:00:00Z", previsit: "SUBMITTED" }),
    ]);
    renderPage();
    await screen.findByText("Early One");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Early One");
    expect(rows[0]).toHaveTextContent("09:00");
    expect(rows[0]).toHaveTextContent("Đã gửi phiếu");
    expect(rows[1]).toHaveTextContent("Late One");
    expect(rows[1]).toHaveTextContent("14:30");
    expect(rows[1]).not.toHaveTextContent("Đã gửi phiếu");
  });

  it("writer_sees_arrived_and_no_show_only_after_the_start", async () => {
    user(["dental.appointments.read", "dental.appointments.write"]);
    vi.mocked(dental.listDay).mockResolvedValue([
      appt({ id: "future", patientName: "Future", startsAt: "2026-12-20T09:00:00+07:00" }),
      appt({ id: "past", patientName: "Past", startsAt: "2026-12-20T07:00:00+07:00" }),
    ]);
    renderPage();
    await screen.findByText("Future");
    const past = screen.getByText("Past").closest("tr")!;
    const future = screen.getByText("Future").closest("tr")!;
    expect(within(future).getByRole("button", { name: "Đã đến" })).toBeInTheDocument();
    expect(within(future).queryByRole("button", { name: "Không đến" })).toBeNull();
    expect(within(past).getByRole("button", { name: "Đã đến" })).toBeInTheDocument();
    expect(within(past).getByRole("button", { name: "Không đến" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lịch hẹn mới" })).toBeInTheDocument();
  });

  it("arrived_and_no_show_call_the_api_without_opening_the_row", async () => {
    user(["dental.appointments.read", "dental.appointments.write"]);
    vi.mocked(dental.listDay).mockResolvedValue([appt({ startsAt: "2026-12-20T07:00:00+07:00" })]);
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đã đến" }));
    await waitFor(() => expect(dental.markArrived).toHaveBeenCalledWith({ marker: "api" }, "a1"));
    await u.click(screen.getByRole("button", { name: "Không đến" }));
    await waitFor(() => expect(dental.markNoShow).toHaveBeenCalledWith({ marker: "api" }, "a1"));
    expect(screen.queryByTestId("where")).toBeNull();
  });

  it("an_idle_day_list_gains_no_show_when_the_start_time_passes", async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-12-20T01:59:30Z")); // 08:59:30 clinic time
    user(["dental.appointments.read", "dental.appointments.write"]);
    renderPage();
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByRole("button", { name: "Không đến" })).toBeNull();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole("button", { name: "Không đến" })).toBeInTheDocument();
  });

  it("success_shows_a_toast_for_arrived_and_no_show", async () => {
    user(["dental.appointments.read", "dental.appointments.write"]);
    vi.mocked(dental.listDay).mockResolvedValue([appt({ startsAt: "2026-12-20T07:00:00+07:00" })]);
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đã đến" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã ghi nhận bệnh nhân đến"));
    await u.click(screen.getByRole("button", { name: "Không đến" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã ghi nhận bệnh nhân không đến"));
  });

  it("a_stale_state_refusal_reloads_the_day_and_offers_reload_and_a_new_date_clears_it", async () => {
    user(["dental.appointments.read", "dental.appointments.write"]);
    vi.mocked(dental.markArrived).mockRejectedValue(new ApiError(409, "DENTAL_INVALID_STATE", "x"));
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đã đến" }));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("button", { name: "Tải lại" })).toBeInTheDocument();
    await waitFor(() => expect(dental.listDay).toHaveBeenCalledTimes(2));
    expect(toast.success).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Ngày sau" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("a_refused_action_shows_through_the_mapper", async () => {
    user(["dental.appointments.read", "dental.appointments.write"]);
    vi.mocked(dental.markArrived).mockRejectedValue(new ApiError(409, "DENTAL_INVALID_STATE", "x"));
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đã đến" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Trạng thái hiện tại không cho phép thao tác này");
  });

  it("read_only_has_no_buttons_and_a_row_opens_the_appointment_page", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByRole("button", { name: "Đã đến" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Không đến" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lịch hẹn mới" })).toBeNull();
    await u.click(screen.getByText("Nguyen Van A"));
    expect(screen.getByRole("button", { name: "back" })).toBeInTheDocument();
  });

  it("shows_the_pending_requests_notice_with_the_bookings_permission", async () => {
    user(["dental.appointments.read", "dental.bookings.read"]);
    vi.mocked(dental.listBookingRequests).mockResolvedValue([request("r1"), request("r2")]);
    renderPage();
    const notice = await screen.findByText(/2 yêu cầu đặt lịch trực tuyến đang chờ/);
    expect(within(notice).getByRole("link", { name: "Xem yêu cầu" })).toHaveAttribute("href", "/dental/requests");
    expect(dental.listBookingRequests).toHaveBeenCalledWith({ marker: "api" }, { status: "PENDING" });
  });

  it("without_the_bookings_permission_no_notice_and_no_request", async () => {
    vi.mocked(dental.listBookingRequests).mockResolvedValue([request("r1"), request("r2")]);
    renderPage();
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByText(/yêu cầu đặt lịch trực tuyến/)).toBeNull();
    expect(dental.listBookingRequests).not.toHaveBeenCalled();
  });

  it("shows_a_failed_load_through_the_mapper", async () => {
    vi.mocked(dental.listDay).mockRejectedValue(new ApiError(403, null, "x"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Bạn không có quyền thực hiện thao tác này.");
  });

  it("shows_a_message_for_an_empty_day", async () => {
    vi.mocked(dental.listDay).mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("Không có lịch hẹn nào trong ngày này.")).toBeInTheDocument();
  });
});

describe("DayPage pending notice in English", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T01:00:00Z") });
    await i18n.changeLanguage("en");
    user(["dental.appointments.read", "dental.bookings.read"]);
    vi.mocked(dental.listDay).mockResolvedValue([]);
  });
  afterEach(async () => {
    vi.useRealTimers();
    await i18n.changeLanguage("vi");
  });

  it("uses_the_singular_for_one_request_and_the_plural_otherwise", async () => {
    vi.mocked(dental.listBookingRequests).mockResolvedValue([request("r1")]);
    const first = renderPage();
    expect(await screen.findByText(/1 online booking request waiting/)).toBeInTheDocument();
    first.unmount();
    vi.mocked(dental.listBookingRequests).mockResolvedValue([request("r1"), request("r2")]);
    renderPage();
    expect(await screen.findByText(/2 online booking requests waiting/)).toBeInTheDocument();
  });
});
