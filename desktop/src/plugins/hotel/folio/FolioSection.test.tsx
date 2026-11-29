import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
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
  addCharge: vi.fn(),
  addPayment: vi.fn(),
  voidCharge: vi.fn(),
  voidPayment: vi.fn(),
}));

import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { FolioView } from "../types";
import { FolioSection } from "./FolioSection";

const FOLIO: FolioView = {
  reservationId: "r1",
  status: "CHECKED_IN",
  roomChargeGrossVnd: 2000000,
  charges: [
    { id: "c1", reservationId: "r1", description: "Minibar", amountGrossVnd: 150000, createdAt: "2026-11-30T03:00:00Z", voidedAt: null, voidReason: null, version: 0 },
    { id: "c2", reservationId: "r1", description: "Giặt ủi", amountGrossVnd: 70000, createdAt: "2026-11-30T04:00:00Z", voidedAt: "2026-11-30T05:00:00Z", voidReason: "nhầm", version: 1 },
  ],
  payments: [
    { id: "p1", reservationId: "r1", method: "CASH", otaChannel: null, reference: "SLIP-1", amountGrossVnd: 500000, createdAt: "2026-11-30T03:30:00Z", voidedAt: null, voidReason: null, version: 0 },
  ],
  chargesTotalGrossVnd: 150000,
  paymentsTotalGrossVnd: 500000,
  balanceGrossVnd: 1650000,
};

const ALL = ["hotel.folio.read", "hotel.folio.charge", "hotel.folio.pay"];

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderSection(qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <FolioSection reservationId="r1" />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("FolioSection", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(hotel.getFolio).mockResolvedValue(FOLIO);
    user(ALL);
  });

  it("folio_shows_totals_and_balance", async () => {
    renderSection();
    expect(await screen.findByText("Minibar")).toBeInTheDocument();
    expect(screen.getByText("SLIP-1")).toBeInTheDocument();
    expect(screen.getAllByText("2.000.000 ₫").length).toBeGreaterThan(0);
    const balance = screen.getByTestId("folio-balance");
    expect(balance).toHaveTextContent("1.650.000 ₫");
    expect(balance.className).toMatch(/destructive/);
    // Totals: the voided 70.000 is excluded from the charges total.
    expect(screen.getByText("Tổng phí phát sinh").nextElementSibling).toHaveTextContent("150.000 ₫");
    expect(screen.getByText("Tổng thanh toán").nextElementSibling).toHaveTextContent("500.000 ₫");
    // The voided charge is struck through and keeps its reason.
    expect(screen.getByText("Giặt ủi").closest("tr")?.className).toMatch(/line-through/);
    expect(screen.getByText(/nhầm/)).toBeInTheDocument();
  });

  it("balance_zero_is_not_highlighted", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue({ ...FOLIO, balanceGrossVnd: 0 });
    renderSection();
    await screen.findByText("Minibar");
    expect(screen.getByTestId("folio-balance").className).not.toMatch(/destructive/);
  });

  it("balance_not_highlighted_for_cancelled", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue({ ...FOLIO, status: "CANCELLED" });
    renderSection();
    await screen.findByText("Minibar");
    expect(screen.getByTestId("folio-balance").className).not.toMatch(/destructive/);
  });

  it("void_charge_disabled_when_it_would_overpay", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue({ ...FOLIO, balanceGrossVnd: 100000 });
    renderSection();
    const btn = await screen.findByRole("button", { name: "Hủy khoản phí Minibar" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("title", expect.stringContaining("hủy thanh toán trước"));
  });

  it("add_charge_posts_exact_amount", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.addCharge).mockResolvedValue(FOLIO);
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Thêm khoản phí" }));
    const dialog = await screen.findByRole("dialog");
    await u.type(within(dialog).getByLabelText("Mô tả"), " Nước suối ");
    await u.type(within(dialog).getByLabelText("Số tiền"), "123456");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    await waitFor(() =>
      expect(hotel.addCharge).toHaveBeenCalledWith(apiClient, "r1", {
        description: "Nước suối",
        amountGrossVnd: 123456,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("charge_needs_description_and_amount", async () => {
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Thêm khoản phí" }));
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    expect(hotel.addCharge).not.toHaveBeenCalled();
    expect(within(dialog).getAllByText(/bắt buộc|hợp lệ/).length).toBeGreaterThan(0);
  });

  it("ota_payment_requires_channel", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.addPayment).mockResolvedValue(FOLIO);
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Thêm thanh toán" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText("Kênh OTA")).not.toBeInTheDocument();
    await u.selectOptions(within(dialog).getByLabelText("Phương thức"), "OTA");
    await u.type(within(dialog).getByLabelText("Số tiền"), "100000");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    expect(hotel.addPayment).not.toHaveBeenCalled();
    expect(within(dialog).getByText("Chọn kênh OTA")).toBeInTheDocument();

    await u.selectOptions(within(dialog).getByLabelText("Kênh OTA"), "AGODA");
    await u.type(within(dialog).getByLabelText("Mã tham chiếu"), "AG-1");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    await waitFor(() =>
      expect(hotel.addPayment).toHaveBeenCalledWith(apiClient, "r1", {
        method: "OTA",
        otaChannel: "AGODA",
        reference: "AG-1",
        amountGrossVnd: 100000,
      }),
    );
  });

  it("cash_payment_sends_no_channel_and_cannot_exceed_balance", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.addPayment).mockResolvedValue(FOLIO);
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Thêm thanh toán" }));
    const dialog = await screen.findByRole("dialog");
    await u.type(within(dialog).getByLabelText("Số tiền"), "1650001");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    expect(hotel.addPayment).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/vượt quá số dư/)).toBeInTheDocument();
    await u.clear(within(dialog).getByLabelText("Số tiền"));
    await u.type(within(dialog).getByLabelText("Số tiền"), "1650000");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    await waitFor(() =>
      expect(hotel.addPayment).toHaveBeenCalledWith(apiClient, "r1", {
        method: "CASH",
        otaChannel: null,
        reference: null,
        amountGrossVnd: 1650000,
      }),
    );
  });

  it("failed_refresh_keeps_the_folio_and_an_open_dialog", async () => {
    const u = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderSection(qc);
    await u.click(await screen.findByRole("button", { name: "Hủy khoản phí Minibar" }));
    const dialog = await screen.findByRole("dialog");
    await u.type(within(dialog).getByLabelText("Lý do"), "khách trả lại");

    vi.mocked(hotel.getFolio).mockRejectedValue(new TypeError("Failed to fetch"));
    await act(() => qc.refetchQueries());

    expect(await screen.findByText(/Không làm mới được dữ liệu/)).toBeInTheDocument();
    expect(screen.getByTestId("folio-balance")).toHaveTextContent(/1\.650\.000/);
    expect(within(screen.getByRole("dialog")).getByLabelText("Lý do")).toHaveValue("khách trả lại");
  });

  it("void_requires_reason", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.voidCharge).mockResolvedValue(FOLIO);
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Hủy khoản phí Minibar" }));
    const dialog = await screen.findByRole("dialog");
    // The dialog says which line goes.
    expect(within(dialog).getByTestId("void-line")).toHaveTextContent(/Khoản: Minibar · 150\.000\s?₫/);
    await u.click(within(dialog).getByRole("button", { name: "Hủy dòng này" }));
    expect(hotel.voidCharge).not.toHaveBeenCalled();
    expect(within(dialog).getByText("Nhập lý do")).toBeInTheDocument();
    await u.type(within(dialog).getByLabelText("Lý do"), " nhập nhầm ");
    await u.click(within(dialog).getByRole("button", { name: "Hủy dòng này" }));
    await waitFor(() =>
      expect(hotel.voidCharge).toHaveBeenCalledWith(apiClient, "r1", "c1", { reason: "nhập nhầm" }),
    );
  });

  it("void_payment_posts_to_payment_endpoint", async () => {
    const u = userEvent.setup();
    vi.mocked(hotel.voidPayment).mockResolvedValue(FOLIO);
    renderSection();
    await u.click(await screen.findByRole("button", { name: /Hủy thanh toán/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("void-line")).toHaveTextContent(/Tiền mặt SLIP-1 · 500\.000\s?₫/);
    await u.type(within(dialog).getByLabelText("Lý do"), "sai");
    await u.click(within(dialog).getByRole("button", { name: "Hủy dòng này" }));
    await waitFor(() =>
      expect(hotel.voidPayment).toHaveBeenCalledWith(apiClient, "r1", "p1", { reason: "sai" }),
    );
  });

  it("read_only_folio_has_no_write_buttons", async () => {
    user(["hotel.folio.read"]);
    renderSection();
    await screen.findByText("Minibar");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("charge_only_user_cannot_pay_or_void_payments", async () => {
    user(["hotel.folio.read", "hotel.folio.charge"]);
    renderSection();
    await screen.findByText("Minibar");
    expect(screen.getByRole("button", { name: "Thêm khoản phí" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thêm thanh toán" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hủy thanh toán/ })).not.toBeInTheDocument();
  });

  it("confirmed_stay_allows_payments_but_not_charges", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue({ ...FOLIO, status: "CONFIRMED", charges: [] });
    renderSection();
    await screen.findByText("Thêm thanh toán");
    expect(screen.queryByRole("button", { name: "Thêm khoản phí" })).not.toBeInTheDocument();
  });

  it("checked_out_folio_is_read_only", async () => {
    vi.mocked(hotel.getFolio).mockResolvedValue({ ...FOLIO, status: "CHECKED_OUT" });
    renderSection();
    await screen.findByText("Minibar");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("no_folio_read_permission_renders_nothing_and_does_not_fetch", () => {
    user(["hotel.folio.charge"]);
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
    expect(hotel.getFolio).not.toHaveBeenCalled();
  });

  it("write_failure_is_shown_in_the_dialog", async () => {
    const u = userEvent.setup();
    const { ApiError } = await import("@/api/client");
    vi.mocked(hotel.addCharge).mockRejectedValue(new ApiError(409, "HOTEL_INVALID_STATE", "x", undefined, "Stay is not checked in"));
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Thêm khoản phí" }));
    const dialog = await screen.findByRole("dialog");
    await u.type(within(dialog).getByLabelText("Mô tả"), "x");
    await u.type(within(dialog).getByLabelText("Số tiền"), "1000");
    await u.click(within(dialog).getByRole("button", { name: "Thêm" }));
    expect(await within(dialog).findByText(/Trạng thái hiện tại của đặt phòng không cho phép/)).toBeInTheDocument();
  });
});
