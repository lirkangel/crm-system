import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api", blob: vi.fn() }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({
  getAppointment: vi.fn(),
  getVisitLink: vi.fn(),
  getPrevisit: vi.fn(),
  applyPrevisit: vi.fn(),
  previsitScanPath: (id: string) => `/scan/${id}`,
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import { AppointmentPage } from "../appointments/AppointmentPage";
import * as dental from "../api";
import { dentalKeys } from "../keys";
import type { AppointmentView, PrevisitView } from "../types";
import { PrevisitSection } from "./PrevisitSection";

const READ = ["dental.previsit.read"];
const APPLY = ["dental.previsit.read", "dental.patients.write"];

function form(over: Partial<PrevisitView> = {}): PrevisitView {
  return {
    appointmentId: "a1",
    patientId: "p1",
    patientVersion: 4,
    formVersion: 9,
    identity: {
      idType: "CCCD",
      idNumber: "079012345678",
      fullName: "Nguyen Van A",
      dateOfBirth: "1990-05-17",
      nationality: "VN",
      address: "1 Le Loi",
    },
    parentName: null,
    parentPhone: null,
    phone: "0901234567",
    allergies: { none: false, items: ["PENICILLIN", "OTHER"], otherText: "Hat dieu" },
    medicines: { none: false, text: "Aspirin" },
    reason: { code: "PAIN", text: "Dau rang ham" },
    hasIdScan: true,
    editedFields: ["address", "idNumber"],
    consentAt: "2099-12-18T01:00:00Z",
    noticeVersion: "v3",
    submittedAt: "2099-12-18T02:30:00Z",
    ...over,
  };
}

function appt(over: Partial<AppointmentView> = {}): AppointmentView {
  return {
    id: "a1",
    patientId: "p1",
    patientName: "Nguyen Van A",
    patientPhone: "0901234567",
    startsAt: "2099-12-20T09:00:00+07:00",
    durationMinutes: 30,
    dentist: null,
    reason: null,
    status: "BOOKED",
    previsit: "SUBMITTED",
    createdAt: "2026-12-01T00:00:00Z",
    version: 7,
    ...over,
  };
}

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function wrap(qc: QueryClient, children: React.ReactNode) {
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
}
const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

function renderSection(over: Partial<AppointmentView> = {}) {
  const qc = newClient();
  const view = render(wrap(qc, <PrevisitSection appointment={appt(over)} />));
  return { qc, view };
}

describe("PrevisitSection", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(dental.getPrevisit).mockResolvedValue(form());
    user(APPLY);
  });

  it("is_hidden_and_silent_without_previsit_read_or_without_a_submitted_form", async () => {
    user(["dental.patients.write"]);
    const a = renderSection();
    expect(a.view.container).toBeEmptyDOMElement();
    a.view.unmount();
    user(READ);
    const b = renderSection({ previsit: "NONE" });
    expect(b.view.container).toBeEmptyDOMElement();
    expect(dental.getPrevisit).not.toHaveBeenCalled();
  });

  it("renders_identity_answers_edited_fields_and_times_in_clinic_time", async () => {
    renderSection();
    expect(await screen.findByText("079012345678")).toBeInTheDocument();
    expect(screen.getByText("17/05/1990")).toBeInTheDocument();
    expect(screen.getByText("0901234567")).toBeInTheDocument();
    expect(screen.getByText("Penicillin, Dị ứng khác: Hat dieu")).toBeInTheDocument();
    expect(screen.getByText("Aspirin")).toBeInTheDocument();
    expect(screen.getByText("Đau hoặc khó chịu: Dau rang ham")).toBeInTheDocument();
    expect(screen.getByText(/Bệnh nhân đã sửa sau khi quét giấy tờ: Địa chỉ, Số giấy tờ/)).toBeInTheDocument();
    expect(screen.getByText(/Đồng ý xử lý dữ liệu lúc 18\/12\/2099 08:00 \(bản thông báo v3\)/)).toBeInTheDocument();
    expect(screen.getByText(/Gửi lúc 18\/12\/2099 09:30/)).toBeInTheDocument();
  });

  it("shows_none_answers_and_a_childs_form_with_a_parent", async () => {
    vi.mocked(dental.getPrevisit).mockResolvedValue(
      form({
        identity: null,
        parentName: "Me Be",
        parentPhone: "0912345678",
        allergies: { none: true, items: null, otherText: null },
        medicines: { none: true, text: null },
        reason: { code: "CHECKUP", text: null },
        hasIdScan: false,
        editedFields: [],
      }),
    );
    renderSection();
    expect(await screen.findByText("Me Be")).toBeInTheDocument();
    expect(screen.getByText("0912345678")).toBeInTheDocument();
    expect(screen.getByText("Không dị ứng")).toBeInTheDocument();
    expect(screen.getByText("Không dùng thuốc")).toBeInTheDocument();
    expect(screen.getByText("Khám tổng quát")).toBeInTheDocument();
    expect(screen.getByText(/Không có giấy tờ/)).toBeInTheDocument();
    expect(screen.queryByText(/sửa sau khi quét/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xem ảnh giấy tờ" })).not.toBeInTheDocument();
  });

  it("the_photo_loads_only_on_request_and_only_when_a_scan_exists", async () => {
    apiClient.blob.mockResolvedValue(new Blob(["x"]));
    URL.createObjectURL = vi.fn(() => "blob:scan");
    URL.revokeObjectURL = vi.fn();
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Xem ảnh giấy tờ" }));
    expect(apiClient.blob).toHaveBeenCalledWith("/scan/a1");
    expect(await screen.findByRole("img", { name: "Ảnh giấy tờ của bệnh nhân" })).toBeInTheDocument();
  });

  it("read_only_user_sees_the_form_but_no_apply", async () => {
    user(READ);
    renderSection();
    await screen.findByText("079012345678");
    expect(screen.queryByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" })).not.toBeInTheDocument();
  });

  it.each(["CANCELLED", "NO_SHOW"] as const)("no_apply_for_a_%s_appointment", async (status) => {
    renderSection({ status });
    await screen.findByText("079012345678");
    expect(screen.queryByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" })).not.toBeInTheDocument();
  });

  it("apply_confirms_then_sends_both_versions", async () => {
    vi.mocked(dental.applyPrevisit).mockResolvedValue({} as never);
    const u = userEvent.setup();
    renderSection({ status: "ARRIVED" });
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    expect(screen.getByText(/Chỉ các thông tin bệnh nhân đã điền/)).toBeInTheDocument();
    expect(dental.applyPrevisit).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(dental.applyPrevisit).toHaveBeenCalledWith(apiClient, "a1", 9, 4));
    expect(toast.success).toHaveBeenCalledWith("Đã áp dụng phiếu vào hồ sơ");
  });

  it("apply_dialog_names_the_record_and_flags_a_different_name", async () => {
    const u = userEvent.setup();
    const first = renderSection({ status: "ARRIVED" });
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    expect(screen.getByText("Hồ sơ sẽ bị ghi đè: Nguyen Van A")).toBeInTheDocument();
    expect(screen.queryByRole("note")).toBeNull();
    first.view.unmount();

    renderSection({ status: "ARRIVED", patientName: "Nguyen V. A" });
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    expect(screen.getByText("Hồ sơ sẽ bị ghi đè: Nguyen V. A")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Họ tên trong phiếu (Nguyen Van A) khác với hồ sơ (Nguyen V. A).");
  });

  it("apply_dialog_ignores_unicode_form_and_spacing_differences_in_the_name", async () => {
    vi.mocked(dental.getPrevisit).mockResolvedValue(
      form({ identity: { ...form().identity!, fullName: "Nguyễn  Văn An".normalize("NFD") } }),
    );
    const u = userEvent.setup();
    renderSection({ status: "ARRIVED", patientName: "Nguyễn Văn An" });
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    expect(screen.getByText("Hồ sơ sẽ bị ghi đè: Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("apply_dialog_still_flags_a_name_that_differs_only_in_accents", async () => {
    const u = userEvent.setup();
    renderSection({ status: "ARRIVED", patientName: "Nguyễn Văn A" });
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    expect(screen.getByRole("note")).toHaveTextContent("Họ tên trong phiếu (Nguyen Van A) khác với hồ sơ (Nguyễn Văn A).");
  });

  it("apply_form_changed_reloads", async () => {
    vi.mocked(dental.applyPrevisit).mockRejectedValue(new ApiError(409, "DENTAL_FORM_CHANGED", "x"));
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    vi.mocked(dental.getPrevisit).mockResolvedValue(form({ formVersion: 10, phone: "0999999999" }));
    await u.click(screen.getByRole("button", { name: "Áp dụng" }));
    expect(await screen.findByText("Bệnh nhân vừa sửa phiếu; hãy đọc lại trước khi áp dụng.")).toBeInTheDocument();
    expect(await screen.findByText("0999999999")).toBeInTheDocument();
    expect(dental.getPrevisit).toHaveBeenCalledTimes(2);
  });

  it("apply_version_conflict_shows_the_reload_message_and_reloads", async () => {
    vi.mocked(dental.applyPrevisit).mockRejectedValue(new ApiError(409, "CONFLICT", "x"));
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    await u.click(screen.getByRole("button", { name: "Áp dụng" }));
    expect(await screen.findByText(/đã được người khác thay đổi/)).toBeInTheDocument();
    await waitFor(() => expect(dental.getPrevisit).toHaveBeenCalledTimes(2));
  });

  it("reopening_apply_after_a_refusal_shows_no_stale_error_and_success_clears_the_notice", async () => {
    vi.mocked(dental.applyPrevisit).mockRejectedValueOnce(new ApiError(409, "DENTAL_FORM_CHANGED", "x"));
    vi.mocked(dental.applyPrevisit).mockResolvedValueOnce({} as never);
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    await u.click(screen.getByRole("button", { name: "Áp dụng" }));
    const msg = "Bệnh nhân vừa sửa phiếu; hãy đọc lại trước khi áp dụng.";
    expect(await screen.findByText(msg)).toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    expect(screen.getByText(/Chỉ các thông tin bệnh nhân đã điền/)).toBeInTheDocument();
    expect(screen.queryByText(msg)).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã áp dụng phiếu vào hồ sơ"));
    expect(screen.queryByText(msg)).not.toBeInTheDocument();
  });

  it("apply_invalid_state_refetches_the_appointment", async () => {
    vi.mocked(dental.applyPrevisit).mockRejectedValue(new ApiError(409, "DENTAL_INVALID_STATE", "x"));
    vi.mocked(dental.getAppointment).mockResolvedValue(appt());
    const qc = newClient();
    render(wrap(qc, <PrevisitSection appointment={appt()} />));
    const spy = vi.spyOn(qc, "invalidateQueries");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "Áp dụng vào hồ sơ bệnh nhân" }));
    await u.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({ queryKey: dentalKeys.appointment("a1") }),
    );
  });

  it("a_failed_read_is_shown_through_the_mapper", async () => {
    vi.mocked(dental.getPrevisit).mockRejectedValue(new ApiError(403, "FORBIDDEN", "x"));
    renderSection();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("079012345678")).not.toBeInTheDocument();
  });

  it("previsit_cache_cleared_on_unmount", async () => {
    vi.mocked(dental.getAppointment).mockResolvedValue(appt());
    vi.mocked(dental.getVisitLink).mockResolvedValue({ exists: false, createdAt: null, expiresAt: null });
    user([...APPLY, "dental.appointments.read"]);
    const qc = newClient();
    const view = render(
      wrap(
        qc,
        <MemoryRouter initialEntries={["/dental/appointments/a1"]}>
          <Routes>
            <Route path="/dental/appointments/:id" element={<AppointmentPage />} />
          </Routes>
        </MemoryRouter>,
      ),
    );
    await screen.findByText("079012345678");
    expect(qc.getQueryData(dentalKeys.previsit("a1"))).toBeDefined();
    view.unmount();
    await waitFor(() => expect(qc.getQueryData(dentalKeys.previsit("a1"))).toBeUndefined());
    expect(JSON.stringify(qc.getQueryCache().getAll().map((q) => q.state.data))).not.toContain("079012345678");
  });
});
