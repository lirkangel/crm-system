import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../api", () => ({ searchPatients: vi.fn(), createPatient: vi.fn(), updatePatient: vi.fn() }));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as dental from "../api";
import type { PatientView } from "../types";
import { PatientsPage } from "./PatientsPage";

const PATIENT: PatientView = {
  id: "p1",
  fullName: "Nguyen Van A",
  phone: "0901234567",
  dateOfBirth: "1990-05-17",
  idType: "CCCD",
  idNumber: "079090000001",
  nationality: "VN",
  address: "Quan 1",
  createdAt: "2026-12-01T00:00:00Z",
  version: 3,
};

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <PatientsPage />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("PatientsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(dental.searchPatients).mockResolvedValue([PATIENT]);
  });

  it("search_needs_phone_or_name_then_lists", async () => {
    user(["dental.patients.read"]);
    const u = userEvent.setup();
    renderPage();
    const button = screen.getByRole("button", { name: "Tìm kiếm" });
    expect(button).toBeDisabled();
    expect(dental.searchPatients).not.toHaveBeenCalled();

    await u.type(screen.getByLabelText("Họ tên"), "Nguyen");
    expect(button).toBeEnabled();
    await u.click(button);

    expect(await screen.findByText("Nguyen Van A")).toBeInTheDocument();
    expect(screen.getByText("17/05/1990")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Số giấy tờ" })).toBeInTheDocument();
    expect(screen.getByText("079090000001")).toBeInTheDocument();
    expect(dental.searchPatients).toHaveBeenCalledWith({ marker: "api" }, { q: "Nguyen" });
  });

  it("search_by_phone_sends_phone", async () => {
    user(["dental.patients.read"]);
    const u = userEvent.setup();
    renderPage();
    await u.type(screen.getByLabelText("Số điện thoại"), "0901234567");
    await u.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    await screen.findByText("Nguyen Van A");
    expect(dental.searchPatients).toHaveBeenCalledWith({ marker: "api" }, { phone: "0901234567" });
  });

  it("read_only_user_sees_no_create_or_edit", async () => {
    user(["dental.patients.read"]);
    const u = userEvent.setup();
    renderPage();
    await u.type(screen.getByLabelText("Họ tên"), "Nguyen");
    await u.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByRole("button", { name: "Thêm bệnh nhân" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa" })).not.toBeInTheDocument();
  });

  it("search_failure_shown_through_the_mapper", async () => {
    user(["dental.patients.read"]);
    vi.mocked(dental.searchPatients).mockRejectedValue(new ApiError(400, "DENTAL_INVALID_QUERY", "bad", null, "x", null));
    const u = userEvent.setup();
    renderPage();
    await u.type(screen.getByLabelText("Họ tên"), "N");
    await u.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    expect(await screen.findByText("Tham số tìm kiếm không hợp lệ.")).toBeInTheDocument();
  });

  it("create_sends_the_request_with_defaults", async () => {
    user(["dental.patients.read", "dental.patients.write"]);
    vi.mocked(dental.createPatient).mockResolvedValue(PATIENT);
    const u = userEvent.setup();
    renderPage();

    await u.click(screen.getByRole("button", { name: "Thêm bệnh nhân" }));
    expect(screen.getByLabelText("Quốc tịch (mã 2 chữ cái)")).toHaveValue("VN");
    await u.click(screen.getByRole("button", { name: "Lưu" }));
    expect(dental.createPatient).not.toHaveBeenCalled();
    expect(screen.getAllByText("Bắt buộc")).toHaveLength(3);

    await u.type(screen.getByLabelText("Họ và tên"), " Tran B ");
    await u.type(screen.getByLabelText("Số điện thoại", { selector: "#patient-phone" }), "0912345678");
    await u.type(screen.getByLabelText("Ngày sinh"), "2001-02-03");
    await u.selectOptions(screen.getByLabelText("Loại giấy tờ"), "PASSPORT");
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    expect(dental.createPatient).toHaveBeenCalledWith(
      { marker: "api" },
      {
        fullName: "Tran B",
        phone: "0912345678",
        dateOfBirth: "2001-02-03",
        idType: "PASSPORT",
        idNumber: null,
        nationality: "VN",
        address: null,
      },
    );
  });

  it("create_shows_field_error_from_server", async () => {
    user(["dental.patients.read", "dental.patients.write"]);
    vi.mocked(dental.createPatient).mockRejectedValue(
      new ApiError(400, "DENTAL_INVALID_PHONE", "bad", null, "phone invalid", "phone"),
    );
    const u = userEvent.setup();
    renderPage();
    await u.click(screen.getByRole("button", { name: "Thêm bệnh nhân" }));
    await u.type(screen.getByLabelText("Họ và tên"), "Tran B");
    await u.type(screen.getByLabelText("Số điện thoại", { selector: "#patient-phone" }), "abc");
    await u.type(screen.getByLabelText("Ngày sinh"), "2001-02-03");
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    expect(await screen.findByText("Số điện thoại không hợp lệ.")).toBeInTheDocument();
    expect(screen.getByLabelText("Số điện thoại", { selector: "#patient-phone" })).toHaveAttribute("aria-invalid", "true");
  });

  async function openEdit(u: ReturnType<typeof userEvent.setup>) {
    renderPage();
    await u.type(screen.getByLabelText("Họ tên"), "Nguyen");
    await u.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    await screen.findByText("Nguyen Van A");
    await u.click(screen.getByRole("button", { name: "Sửa" }));
  }

  it("edit_sends_the_row_version", async () => {
    user(["dental.patients.read", "dental.patients.write"]);
    vi.mocked(dental.updatePatient).mockResolvedValue({ ...PATIENT, version: 4 });
    const u = userEvent.setup();
    await openEdit(u);

    const name = screen.getByLabelText("Họ và tên");
    expect(name).toHaveValue("Nguyen Van A");
    await u.clear(name);
    await u.type(name, "Nguyen Van B");
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    expect(dental.updatePatient).toHaveBeenCalledWith(
      { marker: "api" },
      "p1",
      expect.objectContaining({ fullName: "Nguyen Van B", dateOfBirth: "1990-05-17", idType: "CCCD" }),
      3,
    );
  });

  it("editing_a_patient_with_id_type_other_or_an_unknown_one_shows_it_not_none", async () => {
    user(["dental.patients.read", "dental.patients.write"]);
    const u = userEvent.setup();
    vi.mocked(dental.searchPatients).mockResolvedValue([{ ...PATIENT, idType: "OTHER" }]);
    const first = renderPage();
    await u.type(screen.getByLabelText("Họ tên"), "Nguyen");
    await u.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    await screen.findByText("Nguyen Van A");
    await u.click(screen.getByRole("button", { name: "Sửa" }));
    expect(screen.getByLabelText("Loại giấy tờ")).toHaveDisplayValue("Giấy tờ khác");
    first.unmount();

    vi.mocked(dental.searchPatients).mockResolvedValue([{ ...PATIENT, idType: "DRIVING" }]);
    renderPage();
    await u.type(screen.getByLabelText("Họ tên"), "Nguyen");
    await u.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    await screen.findByText("Nguyen Van A");
    await u.click(screen.getByRole("button", { name: "Sửa" }));
    expect(screen.getByLabelText("Loại giấy tờ")).toHaveDisplayValue("DRIVING");
  });

  it("edit_conflict_shows_reload_message_and_reload_refetches", async () => {
    user(["dental.patients.read", "dental.patients.write"]);
    vi.mocked(dental.updatePatient).mockRejectedValue(new ApiError(409, "CONFLICT", "stale", null, "stale", null));
    const u = userEvent.setup();
    await openEdit(u);
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    expect(await screen.findByText(/đã được người khác thay đổi/)).toBeInTheDocument();
    vi.mocked(dental.searchPatients).mockClear();
    await u.click(screen.getByRole("button", { name: "Tải lại" }));
    expect(dental.searchPatients).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
