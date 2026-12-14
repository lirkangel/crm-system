import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api" }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({
  getBookingRequest: vi.fn(),
  confirmBookingRequest: vi.fn(),
  declineBookingRequest: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as dental from "../api";
import type { AppointmentView, BookingRequestDetail, BookingRequestView } from "../types";
import { RequestPage } from "./RequestPage";

const FUTURE = "2099-12-20T09:00:00+07:00";

function view(over: Partial<BookingRequestView> = {}): BookingRequestView {
  return {
    id: "r1",
    reference: "BK-1",
    fullName: "Tran Thi B",
    phone: "0912345678",
    dateOfBirth: "1990-05-06",
    reasonCode: "PAIN",
    startsAt: FUTURE,
    durationMinutes: 30,
    status: "PENDING",
    createdAt: "2026-12-15T01:00:00+07:00",
    version: 4,
    ...over,
  };
}

function detail(over: Partial<BookingRequestDetail> = {}, request: Partial<BookingRequestView> = {}) {
  return {
    request: view(request),
    note: null,
    matches: [],
    appointmentId: null,
    declineReason: null,
    ...over,
  } as BookingRequestDetail;
}

const appointment = { id: "a9" } as AppointmentView;

const READ = ["dental.bookings.read"];
const BOTH = ["dental.bookings.read", "dental.bookings.write", "dental.appointments.write"];
const BOOKINGS_WRITE = ["dental.bookings.read", "dental.bookings.write"];

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}

function renderPage(state?: unknown) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[{ pathname: "/dental/requests/r1", state }]}>
          <Routes>
            <Route path="/dental/requests/:id" element={<RequestPage />} />
            <Route path="/dental/requests" element={<Where />} />
            <Route path="/dental/appointments/:id" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("RequestPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail());
    user(BOTH);
  });

  it("shows the request in clinic time", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Tran Thi B" })).toBeInTheDocument();
    expect(screen.getByText("0912345678")).toBeInTheDocument();
    expect(screen.getByText("06/05/1990")).toBeInTheDocument();
    expect(screen.getByText(/20\/12\/2099 09:00/)).toBeInTheDocument();
    expect(screen.getByText("Đau hoặc khó chịu")).toBeInTheDocument();
  });

  it("back link returns to where the user came from, else the list", async () => {
    renderPage({ from: "/dental" });
    expect(await screen.findByRole("link", { name: "Quay lại" })).toHaveAttribute("href", "/dental");
  });

  it("shows the note only when present", async () => {
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail({ note: "Dau rang ham tren" }));
    const { unmount } = renderPage();
    expect(await screen.findByText("Dau rang ham tren")).toBeInTheDocument();
    unmount();
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail());
    renderPage();
    await screen.findByRole("heading", { name: "Tran Thi B" });
    expect(screen.queryByText("Ghi chú của bệnh nhân")).not.toBeInTheDocument();
  });

  it("lists matches only when there are some", async () => {
    vi.mocked(dental.getBookingRequest).mockResolvedValue(
      detail({ matches: [{ patientId: "p1", fullName: "Tran Thi B", dateOfBirth: "1990-05-06" }] }),
    );
    renderPage();
    expect(await screen.findByText("Bệnh nhân đã có cùng số điện thoại")).toBeInTheDocument();
  });

  it("no matches section without matches", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Tran Thi B" });
    expect(screen.queryByText("Bệnh nhân đã có cùng số điện thoại")).not.toBeInTheDocument();
  });

  it("a confirmed request links to its appointment", async () => {
    user([...BOTH, "dental.appointments.read"]);
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail({ appointmentId: "a9" }, { status: "CONFIRMED" }));
    renderPage();
    expect(await screen.findByRole("link", { name: "Mở lịch hẹn" })).toHaveAttribute("href", "/dental/appointments/a9");
    expect(screen.queryByRole("button", { name: "Xác nhận" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Từ chối" })).not.toBeInTheDocument();
  });

  it("the appointment link is hidden without appointments.read", async () => {
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail({ appointmentId: "a9" }, { status: "CONFIRMED" }));
    user(READ);
    renderPage();
    await screen.findByRole("heading", { name: "Tran Thi B" });
    expect(screen.queryByRole("link", { name: "Mở lịch hẹn" })).not.toBeInTheDocument();
  });

  it("a declined request shows the reason and no actions", async () => {
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail({ declineReason: "Het cho" }, { status: "DECLINED" }));
    renderPage();
    expect(await screen.findByText("Lý do từ chối: Het cho")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xác nhận" })).not.toBeInTheDocument();
  });

  it("read-only: no Confirm or Decline", async () => {
    user(READ);
    renderPage();
    await screen.findByRole("heading", { name: "Tran Thi B" });
    expect(screen.queryByRole("button", { name: "Xác nhận" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Từ chối" })).not.toBeInTheDocument();
  });

  it("bookings.write alone: Decline but no Confirm", async () => {
    user(BOOKINGS_WRITE);
    renderPage();
    expect(await screen.findByRole("button", { name: "Từ chối" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xác nhận" })).not.toBeInTheDocument();
  });

  it("an expired request has no actions", async () => {
    vi.mocked(dental.getBookingRequest).mockResolvedValue(detail({}, { status: "EXPIRED" }));
    renderPage();
    await screen.findByRole("heading", { name: "Tran Thi B" });
    expect(screen.queryByRole("button", { name: "Xác nhận" })).not.toBeInTheDocument();
  });

  it("shows a read error through the mapper", async () => {
    vi.mocked(dental.getBookingRequest).mockRejectedValue(new ApiError(500, null, "boom"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Máy chủ đang gặp sự cố");
  });

  it("shows not found for a 404", async () => {
    vi.mocked(dental.getBookingRequest).mockRejectedValue(new ApiError(404, "DENTAL_NOT_FOUND", "x"));
    renderPage();
    expect(await screen.findByText("Không tìm thấy yêu cầu này.")).toBeInTheDocument();
  });

  describe("confirm", () => {
    async function openConfirm(user_: ReturnType<typeof userEvent.setup>) {
      await user_.click(await screen.findByRole("button", { name: "Xác nhận" }));
      return screen.findByRole("dialog");
    }

    it("sends an empty body with If-Match, creating a new patient, then opens the appointment", async () => {
      vi.mocked(dental.confirmBookingRequest).mockResolvedValue(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() => expect(dental.confirmBookingRequest).toHaveBeenCalledWith(apiClient, "r1", {}, 4));
      expect(await screen.findByTestId("where")).toHaveTextContent("/dental/appointments/a9");
    });

    it("without patients.read a note says matches cannot be checked", async () => {
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      expect(within(dialog).getByText(/không kiểm tra được hồ sơ cùng số điện thoại/)).toBeInTheDocument();
    });

    it("with patients.read there is no such note", async () => {
      user([...BOTH, "dental.patients.read"]);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      expect(within(dialog).queryByText(/không kiểm tra được hồ sơ cùng số điện thoại/)).toBeNull();
    });

    it("with matches nothing is preselected and Confirm waits for a choice", async () => {
      vi.mocked(dental.getBookingRequest).mockResolvedValue(
        detail({ matches: [{ patientId: "p1", fullName: "Tran Thi B", dateOfBirth: "1990-05-06" }] }),
      );
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      for (const radio of within(dialog).getAllByRole("radio")) expect(radio).not.toBeChecked();
      const submit = within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" });
      expect(submit).toBeDisabled();
      await u.click(within(dialog).getByRole("radio", { name: "Tạo bệnh nhân mới từ yêu cầu" }));
      expect(submit).toBeEnabled();
    });

    it("without matches new patient is the default", async () => {
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      expect(within(dialog).getByRole("radio", { name: "Tạo bệnh nhân mới từ yêu cầu" })).toBeChecked();
      expect(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" })).toBeEnabled();
    });

    it("fields are locked while a confirm is on its way", async () => {
      let release: (a: AppointmentView) => void = () => {};
      vi.mocked(dental.confirmBookingRequest).mockReturnValue(new Promise((r) => (release = r)));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() => expect(within(dialog).getByLabelText("Giờ bắt đầu")).toBeDisabled());
      expect(within(dialog).getByLabelText("Thời lượng (phút)")).toBeDisabled();
      expect(within(dialog).getByLabelText("Nha sĩ (không bắt buộc)")).toBeDisabled();
      expect(within(dialog).getByRole("radio", { name: "Tạo bệnh nhân mới từ yêu cầu" })).toBeDisabled();
      release(appointment);
      await screen.findByTestId("where");
    });

    it("a changed duration is sent", async () => {
      vi.mocked(dental.confirmBookingRequest).mockResolvedValue(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      const duration = within(dialog).getByLabelText("Thời lượng (phút)");
      await u.clear(duration);
      await u.type(duration, "45");
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() =>
        expect(dental.confirmBookingRequest).toHaveBeenCalledWith(apiClient, "r1", { durationMinutes: 45 }, 4),
      );
    });

    it("choosing a match sends its patientId", async () => {
      vi.mocked(dental.getBookingRequest).mockResolvedValue(
        detail({ matches: [{ patientId: "p1", fullName: "Tran Thi B", dateOfBirth: "1990-05-06" }] }),
      );
      vi.mocked(dental.confirmBookingRequest).mockResolvedValue(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      await u.click(within(dialog).getByRole("radio", { name: /Tran Thi B \(sinh 06\/05\/1990\)/ }));
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() =>
        expect(dental.confirmBookingRequest).toHaveBeenCalledWith(apiClient, "r1", { patientId: "p1" }, 4),
      );
    });

    it("choosing new patient after a match sends no patientId", async () => {
      vi.mocked(dental.getBookingRequest).mockResolvedValue(
        detail({ matches: [{ patientId: "p1", fullName: "Tran Thi B", dateOfBirth: "1990-05-06" }] }),
      );
      vi.mocked(dental.confirmBookingRequest).mockResolvedValue(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      await u.click(within(dialog).getByRole("radio", { name: /Tran Thi B/ }));
      await u.click(within(dialog).getByRole("radio", { name: "Tạo bệnh nhân mới từ yêu cầu" }));
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() => expect(dental.confirmBookingRequest).toHaveBeenCalledWith(apiClient, "r1", {}, 4));
    });

    it("a changed time is sent as clinic time; unchanged fields are omitted", async () => {
      vi.mocked(dental.confirmBookingRequest).mockResolvedValue(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      const time = within(dialog).getByLabelText("Giờ bắt đầu");
      await u.clear(time);
      await u.type(time, "10:30");
      await u.type(within(dialog).getByLabelText("Nha sĩ (không bắt buộc)"), " BS Lan ");
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() =>
        expect(dental.confirmBookingRequest).toHaveBeenCalledWith(
          apiClient,
          "r1",
          { startsAt: "2099-12-20T10:30:00+07:00", dentist: "BS Lan" },
          4,
        ),
      );
    });

    it("confirm_slot_full_then_book_anyway", async () => {
      vi.mocked(dental.confirmBookingRequest)
        .mockRejectedValueOnce(new ApiError(409, "DENTAL_SLOT_FULL", "x"))
        .mockResolvedValueOnce(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      expect(within(dialog).queryByRole("button", { name: "Vẫn đặt lịch" })).not.toBeInTheDocument();
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      expect(await within(dialog).findByText("Không còn ghế trống vào giờ này.")).toBeInTheDocument();
      expect(dental.confirmBookingRequest).toHaveBeenCalledTimes(1);
      const first = vi.mocked(dental.confirmBookingRequest).mock.calls[0]![2];
      expect(first).toEqual({});
      expect("override" in first).toBe(false);

      await u.click(within(dialog).getByRole("button", { name: "Vẫn đặt lịch" }));
      await waitFor(() => expect(dental.confirmBookingRequest).toHaveBeenCalledTimes(2));
      expect(dental.confirmBookingRequest).toHaveBeenLastCalledWith(apiClient, "r1", { override: true }, 4);
      expect(await screen.findByTestId("where")).toHaveTextContent("/dental/appointments/a9");
    });

    it("editing after a full slot drops Book anyway, and the retry carries no override", async () => {
      vi.mocked(dental.confirmBookingRequest)
        .mockRejectedValueOnce(new ApiError(409, "DENTAL_SLOT_FULL", "x"))
        .mockResolvedValueOnce(appointment);
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await within(dialog).findByRole("button", { name: "Vẫn đặt lịch" });
      const time = within(dialog).getByLabelText("Giờ bắt đầu");
      await u.clear(time);
      await u.type(time, "11:00");
      expect(within(dialog).queryByRole("button", { name: "Vẫn đặt lịch" })).not.toBeInTheDocument();
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      await waitFor(() => expect(dental.confirmBookingRequest).toHaveBeenCalledTimes(2));
      expect(vi.mocked(dental.confirmBookingRequest).mock.calls[1]![2]).toEqual({
        startsAt: "2099-12-20T11:00:00+07:00",
      });
    });

    it("a refusal does not show on the next opening", async () => {
      vi.mocked(dental.confirmBookingRequest).mockRejectedValueOnce(new ApiError(400, "DENTAL_INVALID_APPOINTMENT", "x"));
      const u = userEvent.setup();
      renderPage();
      let dialog = await openConfirm(u);
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      expect(await within(dialog).findByText(/Lịch hẹn không hợp lệ/)).toBeInTheDocument();
      await u.click(within(dialog).getByRole("button", { name: "Hủy" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      dialog = await openConfirm(u);
      expect(within(dialog).queryByText(/Lịch hẹn không hợp lệ/)).not.toBeInTheDocument();
    });

    it("a closed request shows the message and refetches", async () => {
      vi.mocked(dental.confirmBookingRequest).mockRejectedValue(new ApiError(409, "DENTAL_REQUEST_CLOSED", "x"));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      vi.mocked(dental.getBookingRequest).mockClear();
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      expect(await within(dialog).findByText("Yêu cầu này đã được người khác xử lý.")).toBeInTheDocument();
      await waitFor(() => expect(dental.getBookingRequest).toHaveBeenCalled());
      expect(within(dialog).queryByRole("button", { name: "Xác nhận và đặt lịch" })).not.toBeInTheDocument();
    });

    it("a version conflict shows the message and refetches", async () => {
      vi.mocked(dental.confirmBookingRequest).mockRejectedValue(new ApiError(409, "CONFLICT", "x"));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      vi.mocked(dental.getBookingRequest).mockClear();
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      expect(await within(dialog).findByText(/đã được người khác thay đổi/)).toBeInTheDocument();
      await waitFor(() => expect(dental.getBookingRequest).toHaveBeenCalled());
    });

    it("rejects a bad duration without calling the server", async () => {
      const u = userEvent.setup();
      renderPage();
      const dialog = await openConfirm(u);
      const duration = within(dialog).getByLabelText("Thời lượng (phút)");
      await u.clear(duration);
      await u.type(duration, "2");
      await u.click(within(dialog).getByRole("button", { name: "Xác nhận và đặt lịch" }));
      expect(await within(dialog).findByText(/Thời lượng phải từ 5 đến 480 phút/)).toBeInTheDocument();
      expect(dental.confirmBookingRequest).not.toHaveBeenCalled();
    });
  });

  describe("decline", () => {
    async function openDecline(u: ReturnType<typeof userEvent.setup>) {
      await u.click(await screen.findByRole("button", { name: "Từ chối" }));
      return screen.findByRole("dialog");
    }

    it("sends the trimmed reason with If-Match", async () => {
      vi.mocked(dental.declineBookingRequest).mockResolvedValue(view({ status: "DECLINED" }));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openDecline(u);
      await u.type(within(dialog).getByLabelText("Lý do (không bắt buộc)"), "  Het cho  ");
      await u.click(within(dialog).getByRole("button", { name: "Từ chối yêu cầu" }));
      await waitFor(() =>
        expect(dental.declineBookingRequest).toHaveBeenCalledWith(apiClient, "r1", { reason: "Het cho" }, 4),
      );
    });

    it("the reason box is locked while the decline is on its way", async () => {
      let finish: (v: BookingRequestView) => void = () => {};
      vi.mocked(dental.declineBookingRequest).mockReturnValue(new Promise((r) => (finish = r)));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openDecline(u);
      await u.click(within(dialog).getByRole("button", { name: "Từ chối yêu cầu" }));
      await waitFor(() => expect(within(dialog).getByLabelText("Lý do (không bắt buộc)")).toBeDisabled());
      finish(view({ status: "DECLINED" }));
    });

    it("the reason is optional", async () => {
      vi.mocked(dental.declineBookingRequest).mockResolvedValue(view({ status: "DECLINED" }));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openDecline(u);
      await u.click(within(dialog).getByRole("button", { name: "Từ chối yêu cầu" }));
      await waitFor(() => expect(dental.declineBookingRequest).toHaveBeenCalledWith(apiClient, "r1", {}, 4));
    });

    it("refuses a reason over 200 characters", async () => {
      const u = userEvent.setup();
      renderPage();
      const dialog = await openDecline(u);
      const box = within(dialog).getByLabelText("Lý do (không bắt buộc)");
      await u.click(box);
      await u.paste("x".repeat(201));
      await u.click(within(dialog).getByRole("button", { name: "Từ chối yêu cầu" }));
      expect(await within(dialog).findByText("Lý do tối đa 200 ký tự.")).toBeInTheDocument();
      expect(dental.declineBookingRequest).not.toHaveBeenCalled();
    });

    it("a closed request shows the message and refetches", async () => {
      vi.mocked(dental.declineBookingRequest).mockRejectedValue(new ApiError(409, "DENTAL_REQUEST_CLOSED", "x"));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openDecline(u);
      vi.mocked(dental.getBookingRequest).mockClear();
      await u.click(within(dialog).getByRole("button", { name: "Từ chối yêu cầu" }));
      expect(await within(dialog).findByText("Yêu cầu này đã được người khác xử lý.")).toBeInTheDocument();
      await waitFor(() => expect(dental.getBookingRequest).toHaveBeenCalled());
      expect(within(dialog).queryByRole("button", { name: "Từ chối yêu cầu" })).not.toBeInTheDocument();
    });

    it("a version conflict shows the reload message and refetches", async () => {
      vi.mocked(dental.declineBookingRequest).mockRejectedValue(new ApiError(409, "CONFLICT", "x"));
      const u = userEvent.setup();
      renderPage();
      const dialog = await openDecline(u);
      vi.mocked(dental.getBookingRequest).mockClear();
      await u.click(within(dialog).getByRole("button", { name: "Từ chối yêu cầu" }));
      expect(await within(dialog).findByText(/đã được người khác thay đổi/)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Tải lại" })).toBeInTheDocument();
      await waitFor(() => expect(dental.getBookingRequest).toHaveBeenCalled());
    });
  });
});
