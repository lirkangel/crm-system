import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The real routing stack (AuthProvider, ApiProvider, react-query, the real useCurrentUser, PermissionRoute and
 * AppRoutes): only the Tauri shell and the network are faked. This is the one place fetch is mocked outside the
 * client's own tests, because the point is the whole chain from /auth/me to a rendered plugin route.
 */
const shell = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/lib/tauri", () => shell);

import { ApiProvider } from "@/api/ApiProvider";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { SessionCacheGuard } from "@/auth/SessionCacheGuard";
import type { AuthStatus } from "@/auth/types";
import i18n from "@/i18n";
import type { ReservationView } from "@/plugins/hotel/types";
import { AppRoutes } from "@/routes";

function status(token: string): AuthStatus {
  return {
    session: {
      accessToken: token,
      accessTokenExpiresAt: "2030-01-01T00:15:00Z",
      refreshToken: "00000000-0000-0000-0000-000000000001",
      refreshTokenExpiresAt: "2030-01-08T00:00:00Z",
      tokenType: "Bearer",
    },
    pendingLogoutRevoke: null,
    isAuthenticated: true,
  };
}

const RES: ReservationView = {
  id: "r1",
  code: "R-2026-000014",
  guestId: "g1",
  guestName: "Nguyen Van A",
  roomId: "rm1",
  roomNumber: "101",
  checkIn: "2026-11-29",
  checkOut: "2026-11-30",
  nights: 1,
  adults: 1,
  status: "CONFIRMED",
  nightlyRateGrossVnd: 1000000,
  totalGrossVnd: 1000000,
  notes: null,
  createdAt: "2026-11-01T00:00:00Z",
  cancelledAt: null,
  source: "WALK_IN",
  otaChannel: null,
  otaReference: null,
  checkedInAt: null,
  checkedOutAt: null,
  version: 1,
};

const HOTEL_PERMISSIONS = ["hotel.reservations.read", "hotel.reservations.create", "hotel.stays.checkin"];

function ok(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, code: "OK", message: "ok", data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

let releaseMe: () => void = () => {};
const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
  const path = new URL(String(input)).pathname;
  if (path === "/api/v1/auth/me") {
    await new Promise<void>((resolve) => {
      releaseMe = resolve;
    });
    return ok({ id: "u1", username: "le.tan", roles: ["frontdesk"], permissions: HOTEL_PERMISSIONS });
  }
  if (path.startsWith("/api/v1/plugins/hotel/front-desk/")) return ok([]);
  if (path === "/api/v1/plugins/hotel/reservations/r1") return ok(RES);
  if (path === "/api/v1/plugins/hotel/reservations/r1/guest-link") {
    return ok({ exists: false, createdAt: null, expiresAt: null });
  }
  return new Response("{}", { status: 404 });
});
const meCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/v1/auth/me")).length;

/** Swaps the access token the way a refresh does: the ApiProvider rebuilds its client. */
function TokenRotator() {
  const { adoptStatus } = useAuth();
  return (
    <button type="button" onClick={() => adoptStatus(status("access.rotated"))}>
      rotate-token
    </button>
  );
}

function Location() {
  return <span data-testid="location">{useLocation().pathname}</span>;
}

function renderApp(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider>
        <ApiProvider>
          <QueryClientProvider client={qc}>
            <SessionCacheGuard />
            <MemoryRouter initialEntries={[path]}>
              <TokenRotator />
              <Location />
              <AppRoutes />
            </MemoryRouter>
          </QueryClientProvider>
        </ApiProvider>
      </AuthProvider>
    </I18nextProvider>,
  );
}

describe("hotel routes with the real current-user chain", () => {
  beforeEach(async () => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    shell.invoke.mockReset();
    shell.invoke.mockImplementation((command: string) =>
      command === "auth_status" ? Promise.resolve(status("access.first")) : Promise.reject(new Error("no shell")),
    );
    await i18n.changeLanguage("vi");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the front desk at /hotel once /auth/me answers, without bouncing to the dashboard", async () => {
    renderApp("/hotel");

    // /auth/me is still pending: a placeholder, not a redirect.
    await waitFor(() => expect(meCalls()).toBe(1));
    expect(screen.getByTestId("location")).toHaveTextContent("/hotel");
    expect(screen.queryByText("Bạn đã đăng nhập thành công")).not.toBeInTheDocument();

    act(() => releaseMe());

    expect(await screen.findByRole("heading", { name: "Lễ tân" })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/hotel$/);
    expect(screen.queryByText("Bạn đã đăng nhập thành công")).not.toBeInTheDocument();
    expect(meCalls()).toBe(1);
  });

  it("keeps an open check-in dialog and its typed data across a token refresh", async () => {
    renderApp("/hotel/reservations/r1");
    await waitFor(() => expect(meCalls()).toBe(1));
    act(() => releaseMe());

    await userEvent.click(await screen.findByRole("button", { name: "Nhận phòng" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Họ và tên"), "Tran Thi B");

    // The modal makes the page behind it inert to the pointer; a token refresh happens behind it all the same.
    fireEvent.click(screen.getByRole("button", { name: "rotate-token", hidden: true }));

    // The rebuilt client neither refetches /auth/me nor drops the user, so nothing unmounts or redirects.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getByLabelText("Họ và tên")).toHaveValue("Tran Thi B");
    expect(screen.getByTestId("location")).toHaveTextContent("/hotel/reservations/r1");
    expect(meCalls()).toBe(1);
  });
});
