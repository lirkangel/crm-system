import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../api", () => ({ searchGuests: vi.fn(), createGuest: vi.fn() }));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import { GuestsPage } from "./GuestsPage";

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
        <GuestsPage />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("GuestsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(hotel.searchGuests).mockResolvedValue([
      { id: "g1", fullName: "Nguyen Van A", phone: "0901", email: null, version: 1 },
    ]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("guests_search_debounced", async () => {
    user(["hotel.guests.read"]);
    renderPage();
    await screen.findByText("Nguyen Van A");
    vi.mocked(hotel.searchGuests).mockClear();
    vi.useFakeTimers();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "an" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(hotel.searchGuests).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2);
    });
    expect(hotel.searchGuests).toHaveBeenCalledTimes(1);
    expect(hotel.searchGuests).toHaveBeenCalledWith({ marker: "api" }, "an");
  });

  it("guests_hides_create_without_permission", async () => {
    user(["hotel.guests.read"]);
    renderPage();
    await screen.findByText("Nguyen Van A");
    expect(screen.queryByRole("button", { name: "Thêm khách" })).not.toBeInTheDocument();
  });

  it("guest_create_shows_field_error", async () => {
    user(["hotel.guests.read", "hotel.guests.manage"]);
    vi.mocked(hotel.createGuest).mockRejectedValue(
      new ApiError(400, "VALIDATION", "bad", null, "phone is not a valid number", "phone"),
    );
    const u = userEvent.setup();
    renderPage();
    await screen.findByText("Nguyen Van A");

    await u.click(screen.getByRole("button", { name: "Thêm khách" }));
    await u.type(screen.getByLabelText("Họ và tên"), "Tran B");
    await u.type(screen.getByLabelText("Số điện thoại"), "abc");
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    expect(hotel.createGuest).toHaveBeenCalledWith({ marker: "api" }, { fullName: "Tran B", phone: "abc", email: null });
    expect(await screen.findByText("phone is not a valid number")).toBeInTheDocument();
    expect(screen.getByLabelText("Số điện thoại")).toHaveAttribute("aria-invalid", "true");
  });
});
