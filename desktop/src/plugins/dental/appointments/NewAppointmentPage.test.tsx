import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("../api", () => ({ bookAppointment: vi.fn(), searchPatients: vi.fn() }));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as dental from "../api";
import type { AppointmentView, PatientView } from "../types";
import { NewAppointmentPage } from "./NewAppointmentPage";

const PATIENT: PatientView = {
  id: "p1",
  fullName: "Nguyen Van A",
  phone: "0901234567",
  dateOfBirth: "1990-05-17",
  idType: null,
  idNumber: null,
  nationality: "VN",
  address: null,
  createdAt: "2026-12-01T00:00:00Z",
  version: 1,
};
const CREATED = { id: "ap-9" } as AppointmentView;

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/dental/appointments/new"]}>
          <Routes>
            <Route path="/dental/appointments/new" element={<NewAppointmentPage />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

function setDateAndTime(date: string, time: string) {
  fireEvent.change(screen.getByLabelText("Ngày hẹn"), { target: { value: date } });
  fireEvent.change(screen.getByLabelText("Giờ bắt đầu"), { target: { value: time } });
}

async function fillNewPatient(u: ReturnType<typeof userEvent.setup>) {
  await u.type(screen.getByLabelText("Họ và tên"), "Tran Thi B");
  await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
  fireEvent.change(screen.getByLabelText("Ngày sinh"), { target: { value: "1985-01-02" } });
}

describe("NewAppointmentPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv("TZ", "America/New_York"); // a device far from the clinic
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T01:00:00Z") });
    await i18n.changeLanguage("vi");
    user(["dental.appointments.write", "dental.patients.read"]);
    vi.mocked(dental.searchPatients).mockResolvedValue([PATIENT]);
    vi.mocked(dental.bookAppointment).mockResolvedValue(CREATED);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("searched_patient_books_in_clinic_time_and_opens_the_appointment", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    setDateAndTime("2026-12-20", "09:00");
    await u.type(screen.getByRole("searchbox", { name: "Tìm bệnh nhân" }), "Nguyen");
    await u.click(await screen.findByRole("button", { name: "Nguyen Van A" }));
    await u.click(screen.getByRole("button", { name: "Tạo lịch hẹn" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/dental/appointments/ap-9"));
    const body = vi.mocked(dental.bookAppointment).mock.calls[0]![1];
    expect(body).toMatchObject({ patientId: "p1", startsAt: "2026-12-20T09:00:00+07:00", durationMinutes: 30 });
    expect(body.newPatient).toBeUndefined();
    expect(dental.searchPatients).toHaveBeenCalledWith({ marker: "api" }, { q: "Nguyen" });
    expect(toast.success).toHaveBeenCalledWith("Đã tạo lịch hẹn");
  });

  it("a_partial_phone_is_not_searched_and_shows_a_hint_until_it_looks_complete", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    const box = screen.getByRole("searchbox", { name: "Tìm bệnh nhân" });
    await u.type(box, "090123");
    expect(await screen.findByText(/Nhập đủ số điện thoại/)).toBeInTheDocument();
    expect(dental.searchPatients).not.toHaveBeenCalled();
    await u.type(box, "4567");
    await screen.findByRole("button", { name: "Nguyen Van A" });
    expect(dental.searchPatients).toHaveBeenCalledTimes(1);
    expect(dental.searchPatients).toHaveBeenCalledWith({ marker: "api" }, { phone: "0901234567" });
  });

  it("a_number_one_digit_short_or_without_plus_is_not_searched", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    const box = screen.getByRole("searchbox", { name: "Tìm bệnh nhân" });
    for (const partial of ["090123456", "84901234567", "(090) 123 4567"]) {
      await u.clear(box);
      await u.type(box, partial);
      // Past the search debounce (only Date is faked here).
      await act(() => new Promise((r) => setTimeout(r, 400)));
      expect(screen.getByText(/Nhập đủ số điện thoại/)).toBeInTheDocument();
    }
    expect(dental.searchPatients).not.toHaveBeenCalled();
  });

  it("a_plus84_number_with_spaces_dots_or_dashes_searches_by_phone", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.type(screen.getByRole("searchbox", { name: "Tìm bệnh nhân" }), "+84 901.234-567");
    await screen.findByRole("button", { name: "Nguyen Van A" });
    expect(dental.searchPatients).toHaveBeenCalledWith({ marker: "api" }, { phone: "+84 901.234-567" });
  });

  it("dentist_and_reason_are_capped_at_the_server_limits", () => {
    renderPage();
    expect(screen.getByLabelText("Nha sĩ (không bắt buộc)")).toHaveAttribute("maxlength", "200");
    expect(screen.getByLabelText("Lý do khám (không bắt buộc)")).toHaveAttribute("maxlength", "500");
  });

  it("a_phone_number_searches_by_phone", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.type(screen.getByRole("searchbox", { name: "Tìm bệnh nhân" }), "0901234567");
    await screen.findByRole("button", { name: "Nguyen Van A" });
    expect(dental.searchPatients).toHaveBeenCalledWith({ marker: "api" }, { phone: "0901234567" });
  });

  it("new_patient_sends_new_patient_and_no_patient_id", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.click(screen.getByRole("button", { name: "Bệnh nhân mới" }));
    await fillNewPatient(u);
    setDateAndTime("2026-12-21", "14:30");
    await u.clear(screen.getByLabelText("Thời lượng (phút)"));
    await u.type(screen.getByLabelText("Thời lượng (phút)"), "45");
    await u.type(screen.getByLabelText("Nha sĩ (không bắt buộc)"), "BS Lan");
    await u.click(screen.getByRole("button", { name: "Tạo lịch hẹn" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/dental/appointments/ap-9"));
    const body = vi.mocked(dental.bookAppointment).mock.calls[0]![1];
    expect(body).toMatchObject({
      newPatient: { fullName: "Tran Thi B", phone: "0912345678", dateOfBirth: "1985-01-02" },
      startsAt: "2026-12-21T14:30:00+07:00",
      durationMinutes: 45,
      dentist: "BS Lan",
      reason: null,
    });
    expect(body.patientId).toBeUndefined();
  });

  it("without_patients_read_only_the_new_patient_form_shows", () => {
    user(["dental.appointments.write"]);
    renderPage();
    expect(screen.getByLabelText("Họ và tên")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Bệnh nhân đã có" })).toBeNull();
    expect(dental.searchPatients).not.toHaveBeenCalled();
  });

  it("a_problem_on_the_new_patient_phone_shows_beside_the_phone_field", async () => {
    vi.mocked(dental.bookAppointment).mockRejectedValue(
      new ApiError(400, "DENTAL_INVALID_PHONE", "x", null, "bad phone", "newPatient.phone"),
    );
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.click(screen.getByRole("button", { name: "Bệnh nhân mới" }));
    await fillNewPatient(u);
    await u.click(screen.getByRole("button", { name: "Tạo lịch hẹn" }));
    const message = await screen.findByText("Số điện thoại không hợp lệ.");
    expect(message.previousElementSibling).toBe(screen.getByLabelText("Số điện thoại"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("other_refusals_show_through_the_mapper", async () => {
    vi.mocked(dental.bookAppointment).mockRejectedValue(new ApiError(409, "DENTAL_SLOT_TAKEN", "x"));
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.type(screen.getByRole("searchbox", { name: "Tìm bệnh nhân" }), "Nguyen");
    await u.click(await screen.findByRole("button", { name: "Nguyen Van A" }));
    await u.click(screen.getByRole("button", { name: "Tạo lịch hẹn" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Giờ này đã có người đặt.");
  });

  it("requires_a_patient_and_valid_fields_before_calling_the_api", async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await u.clear(screen.getByLabelText("Thời lượng (phút)"));
    await u.type(screen.getByLabelText("Thời lượng (phút)"), "3");
    await u.click(screen.getByRole("button", { name: "Tạo lịch hẹn" }));
    expect(screen.getByText("Hãy chọn một bệnh nhân.")).toBeInTheDocument();
    expect(screen.getByText("Thời lượng phải từ 5 đến 480 phút.")).toBeInTheDocument();
    expect(dental.bookAppointment).not.toHaveBeenCalled();
  });
});
