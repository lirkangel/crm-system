import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api" }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({
  getAppointment: vi.fn(),
  markArrived: vi.fn(),
  markNoShow: vi.fn(),
  rescheduleAppointment: vi.fn(),
  cancelAppointment: vi.fn(),
  getVisitLink: vi.fn(),
  createVisitLink: vi.fn(),
  revokeVisitLink: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as dental from "../api";
import { dentalPlugin } from "../index";
import type { AppointmentView } from "../types";
import { AppointmentPage } from "./AppointmentPage";

const FUTURE = "2099-12-20T09:00:00+07:00";
const PAST = "2020-12-20T09:00:00+07:00";

function appt(over: Partial<AppointmentView> = {}): AppointmentView {
  return {
    id: "a1",
    patientId: "p1",
    patientName: "Nguyen Van A",
    patientPhone: "0901234567",
    startsAt: FUTURE,
    durationMinutes: 30,
    dentist: "BS Lan",
    reason: "Kiem tra",
    status: "BOOKED",
    previsit: "NONE",
    createdAt: "2026-12-01T00:00:00Z",
    version: 7,
    ...over,
  };
}

const READ = ["dental.appointments.read"];
const WRITE = ["dental.appointments.read", "dental.appointments.write"];

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderPage(state?: unknown) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[{ pathname: "/dental/appointments/a1", state }]}>
          <Routes>
            <Route path="/dental/appointments/:id" element={<AppointmentPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { view, qc };
}

describe("AppointmentPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(dental.getAppointment).mockResolvedValue(appt());
    vi.mocked(dental.getVisitLink).mockResolvedValue({ exists: false, createdAt: null, expiresAt: null });
    user(WRITE);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("header_shows_the_appointment_in_clinic_time", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Nguyen Van A" })).toBeInTheDocument();
    expect(screen.getByText("Đã đặt")).toBeInTheDocument();
    expect(screen.getByText("0901234567")).toBeInTheDocument();
    expect(screen.getByText("20/12/2099")).toBeInTheDocument();
    expect(screen.getByText("09:00")).toBeInTheDocument();
    expect(screen.getByText("30 phút")).toBeInTheDocument();
    expect(screen.getByText("BS Lan")).toBeInTheDocument();
    expect(screen.getByText("Kiem tra")).toBeInTheDocument();
  });

  it("back_link_returns_to_where_the_user_came_from_else_the_day_list", async () => {
    const first = renderPage({ from: "/dental/patients" });
    await screen.findByRole("heading", { name: "Nguyen Van A" });
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute("href", "/dental/patients");
    first.view.unmount();
    renderPage();
    await screen.findByRole("heading", { name: "Nguyen Van A" });
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute("href", "/dental");
  });

  it("booked_with_write_shows_arrived_reschedule_cancel_but_no_no_show_before_the_start", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Nguyen Van A" });
    expect(screen.getByRole("button", { name: "Đã đến" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Đổi lịch" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hủy lịch hẹn" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Không đến" })).not.toBeInTheDocument();
  });

  it("no_show_is_offered_once_the_start_has_passed", async () => {
    vi.mocked(dental.getAppointment).mockResolvedValue(appt({ startsAt: PAST }));
    renderPage();
    expect(await screen.findByRole("button", { name: "Không đến" })).toBeInTheDocument();
  });

  it("an_open_page_gains_no_show_when_the_start_time_passes", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2099-12-20T01:59:30Z")); // 08:59:30 clinic time
    renderPage();
    await screen.findByRole("heading", { name: "Nguyen Van A" });
    expect(screen.queryByRole("button", { name: "Không đến" })).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole("button", { name: "Không đến" })).toBeInTheDocument();
    expect(dental.getAppointment).toHaveBeenCalledTimes(1);
  });

  it.each(["ARRIVED", "CANCELLED", "NO_SHOW"] as const)("%s_shows_no_actions_and_no_visit_link", async (status) => {
    vi.mocked(dental.getAppointment).mockResolvedValue(appt({ status, startsAt: PAST }));
    renderPage();
    await screen.findByRole("heading", { name: "Nguyen Van A" });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Liên kết khám cho bệnh nhân")).not.toBeInTheDocument();
    expect(dental.getVisitLink).not.toHaveBeenCalled();
  });

  it("read_only_renders_the_header_and_link_state_without_write_controls", async () => {
    user(READ);
    renderPage();
    await screen.findByRole("heading", { name: "Nguyen Van A" });
    await screen.findByText("Chưa có liên kết");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("arrived_marks_the_appointment", async () => {
    vi.mocked(dental.markArrived).mockResolvedValue(appt({ status: "ARRIVED" }));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đã đến" }));
    await waitFor(() => expect(dental.markArrived).toHaveBeenCalledWith(apiClient, "a1"));
    expect(toast.success).toHaveBeenCalledWith("Đã ghi nhận bệnh nhân đến");
  });

  it("no_show_marks_the_appointment", async () => {
    vi.mocked(dental.getAppointment).mockResolvedValue(appt({ startsAt: PAST }));
    vi.mocked(dental.markNoShow).mockResolvedValue(appt({ status: "NO_SHOW" }));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Không đến" }));
    await waitFor(() => expect(dental.markNoShow).toHaveBeenCalledWith(apiClient, "a1"));
    expect(toast.success).toHaveBeenCalledWith("Đã ghi nhận bệnh nhân không đến");
  });

  it("a_refused_action_shows_its_message_and_reloads_the_appointment", async () => {
    vi.mocked(dental.markArrived).mockRejectedValue(new ApiError(409, "DENTAL_INVALID_STATE", "x"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đã đến" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Trạng thái hiện tại không cho phép thao tác này");
    await waitFor(() => expect(dental.getAppointment).toHaveBeenCalledTimes(2));
  });

  it("reschedule_prefills_in_clinic_time_and_sends_the_version", async () => {
    vi.mocked(dental.rescheduleAppointment).mockResolvedValue(appt());
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đổi lịch" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Ngày hẹn")).toHaveValue("2099-12-20");
    expect(within(dialog).getByLabelText("Giờ bắt đầu")).toHaveValue("09:00");
    expect(within(dialog).getByLabelText("Thời lượng (phút)")).toHaveValue(30);
    expect(within(dialog).getByLabelText("Nha sĩ")).toHaveValue("BS Lan");

    const time = within(dialog).getByLabelText("Giờ bắt đầu");
    await u.clear(time);
    await u.type(time, "10:30");
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(dental.rescheduleAppointment).toHaveBeenCalledWith(
        apiClient,
        "a1",
        { startsAt: "2099-12-20T10:30:00+07:00", durationMinutes: 30, dentist: "BS Lan" },
        7,
      ),
    );
    expect(toast.success).toHaveBeenCalledWith("Đã đổi lịch hẹn");
  });

  it("reschedule_sends_the_current_dentist_when_the_field_is_unchanged", async () => {
    vi.mocked(dental.rescheduleAppointment).mockResolvedValue(appt());
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đổi lịch" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(dental.rescheduleAppointment).toHaveBeenCalledWith(
        apiClient,
        "a1",
        { startsAt: FUTURE, durationMinutes: 30, dentist: "BS Lan" },
        7,
      ),
    );
  });

  it("reschedule_clearing_the_dentist_sends_an_empty_string", async () => {
    vi.mocked(dental.rescheduleAppointment).mockResolvedValue(appt({ dentist: null }));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đổi lịch" }));
    const dialog = await screen.findByRole("dialog");
    await u.clear(within(dialog).getByLabelText("Nha sĩ"));
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(dental.rescheduleAppointment).toHaveBeenCalledWith(
        apiClient,
        "a1",
        { startsAt: FUTURE, durationMinutes: 30, dentist: "" },
        7,
      ),
    );
  });

  it("reschedule_validates_duration_and_dentist_length_before_sending", async () => {
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đổi lịch" }));
    const dialog = await screen.findByRole("dialog");
    const duration = within(dialog).getByLabelText("Thời lượng (phút)");
    await u.clear(duration);
    await u.type(duration, "4");
    const dentist = within(dialog).getByLabelText("Nha sĩ");
    await u.clear(dentist);
    await u.click(dentist);
    await u.paste("x".repeat(201));
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(within(dialog).getByText("Thời lượng phải từ 5 đến 480 phút.")).toBeInTheDocument();
    expect(within(dialog).getByText("Tên nha sĩ tối đa 200 ký tự.")).toBeInTheDocument();
    expect(dental.rescheduleAppointment).not.toHaveBeenCalled();
  });

  it("reschedule_conflict_says_changed_by_someone_else_and_reloads", async () => {
    vi.mocked(dental.rescheduleAppointment).mockRejectedValue(new ApiError(409, "CONFLICT", "x"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Đổi lịch" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/người khác/i);
    expect(within(dialog).getByRole("button", { name: "Tải lại" })).toBeInTheDocument();
    await waitFor(() => expect(dental.getAppointment).toHaveBeenCalledTimes(2));
  });

  it("cancel_asks_for_confirmation_first", async () => {
    vi.mocked(dental.cancelAppointment).mockResolvedValue(appt({ status: "CANCELLED" }));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hủy lịch hẹn" }));
    expect(dental.cancelAppointment).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Nguyen Van A");
    await u.click(within(dialog).getByRole("button", { name: "Hủy lịch hẹn" }));
    await waitFor(() => expect(dental.cancelAppointment).toHaveBeenCalledWith(apiClient, "a1"));
    expect(toast.success).toHaveBeenCalledWith("Đã hủy lịch hẹn");
  });

  it("keeping_the_appointment_in_the_cancel_dialog_does_not_cancel", async () => {
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hủy lịch hẹn" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Giữ lịch hẹn" }));
    expect(dental.cancelAppointment).not.toHaveBeenCalled();
  });

  it("cancel_refusal_shows_dental_invalid_state_message", async () => {
    vi.mocked(dental.cancelAppointment).mockRejectedValue(new ApiError(409, "DENTAL_INVALID_STATE", "x"));
    const u = userEvent.setup();
    renderPage();
    await u.click(await screen.findByRole("button", { name: "Hủy lịch hẹn" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Hủy lịch hẹn" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Trạng thái hiện tại không cho phép thao tác này");
  });

  it("not_found_shows_a_message_and_a_way_back", async () => {
    vi.mocked(dental.getAppointment).mockRejectedValue(new ApiError(404, "DENTAL_NOT_FOUND", "x"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy lịch hẹn này.");
  });

  it("a_failed_read_is_shown_through_the_mapper_with_a_reload", async () => {
    vi.mocked(dental.getAppointment).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPage();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeInTheDocument();
  });

  it("the_route_is_registered_for_appointments_read", () => {
    const route = dentalPlugin.routes.find((r) => r.path === "/dental/appointments/:id");
    expect(route?.permission).toBe("dental.appointments.read");
  });
});
