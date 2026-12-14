import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiClient = vi.hoisted(() => ({ marker: "api" }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", () => ({ listBookingRequests: vi.fn() }));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as dental from "../api";
import type { BookingRequestView } from "../types";
import { RequestsPage } from "./RequestsPage";

function req(over: Partial<BookingRequestView> = {}): BookingRequestView {
  return {
    id: "r1",
    reference: "BK-1",
    fullName: "Tran Thi B",
    phone: "0912345678",
    dateOfBirth: "1990-05-06",
    reasonCode: "PAIN",
    startsAt: "2026-12-20T09:00:00+07:00",
    durationMinutes: 30,
    status: "PENDING",
    createdAt: "2026-12-15T01:00:00+07:00",
    version: 3,
    ...over,
  };
}

function Where() {
  const l = useLocation();
  return (
    <div data-testid="where">
      {l.pathname} {JSON.stringify(l.state)}
    </div>
  );
}

function renderPage(entry = "/dental/requests") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/dental/requests" element={<RequestsPage />} />
            <Route path="/dental/requests/:id" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("RequestsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { id: "u", username: "u", roles: [], permissions: ["dental.bookings.read"] },
      loading: false,
    });
    vi.mocked(dental.listBookingRequests).mockResolvedValue([req()]);
  });

  it("lists pending requests by default in clinic time", async () => {
    renderPage();
    const table = await screen.findByRole("table", { name: "Yêu cầu đặt lịch trực tuyến" });
    expect(within(table).getByText("Tran Thi B")).toBeInTheDocument();
    expect(within(table).getByText(/20\/12\/2026 09:00/)).toBeInTheDocument();
    expect(within(table).getByText("Đau hoặc khó chịu")).toBeInTheDocument();
    expect(within(table).getByText("BK-1")).toBeInTheDocument();
    expect(within(table).getByText("06/05/1990")).toBeInTheDocument();
    expect(dental.listBookingRequests).toHaveBeenCalledWith(apiClient, { status: "PENDING" });
  });

  it("maps each tab to its status", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Tran Thi B");
    await user.click(screen.getByRole("tab", { name: "Đã xác nhận" }));
    await waitFor(() =>
      expect(dental.listBookingRequests).toHaveBeenLastCalledWith(apiClient, { status: "CONFIRMED" }),
    );
    await user.click(screen.getByRole("tab", { name: "Đã từ chối" }));
    await waitFor(() =>
      expect(dental.listBookingRequests).toHaveBeenLastCalledWith(apiClient, { status: "DECLINED" }),
    );
    await user.click(screen.getByRole("tab", { name: "Quá hạn" }));
    await waitFor(() =>
      expect(dental.listBookingRequests).toHaveBeenLastCalledWith(apiClient, { status: "EXPIRED" }),
    );
  });

  it("passes the from and to dates", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Tran Thi B");
    await user.type(screen.getByLabelText("Từ ngày"), "2026-12-18");
    await user.type(screen.getByLabelText("Đến ngày"), "2026-12-22");
    await waitFor(() =>
      expect(dental.listBookingRequests).toHaveBeenLastCalledWith(apiClient, {
        status: "PENDING",
        from: "2026-12-18",
        to: "2026-12-22",
      }),
    );
  });

  it("opens a request with the list as the back target", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByText("Tran Thi B"));
    expect(await screen.findByTestId("where")).toHaveTextContent('/dental/requests/r1 {"from":"/dental/requests"}');
  });

  it("keeps the tab and dates in the URL, so the view is restored from the back target", async () => {
    const user = userEvent.setup();
    renderPage("/dental/requests?status=DECLINED&from=2026-12-01");
    await screen.findByText("Tran Thi B");
    expect(dental.listBookingRequests).toHaveBeenLastCalledWith(apiClient, {
      status: "DECLINED",
      from: "2026-12-01",
    });
    expect(screen.getByRole("tab", { name: "Đã từ chối" })).toHaveAttribute("data-state", "active");
    await user.click(screen.getByText("Tran Thi B"));
    expect(await screen.findByTestId("where")).toHaveTextContent(
      '/dental/requests/r1 {"from":"/dental/requests?status=DECLINED&from=2026-12-01"}',
    );
  });

  it("shows an empty message", async () => {
    vi.mocked(dental.listBookingRequests).mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("Không có yêu cầu nào.")).toBeInTheDocument();
  });

  it("shows a read error through the mapper", async () => {
    vi.mocked(dental.listBookingRequests).mockRejectedValue(new ApiError(500, null, "boom"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Máy chủ đang gặp sự cố");
  });
});
