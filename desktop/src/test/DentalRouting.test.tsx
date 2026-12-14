import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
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
import { AuthProvider } from "@/auth/AuthContext";
import { SessionCacheGuard } from "@/auth/SessionCacheGuard";
import type { AuthStatus } from "@/auth/types";
import i18n from "@/i18n";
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
    return ok({ id: "u1", username: "le.tan", roles: ["frontdesk"], permissions: ["dental.patients.read"] });
  }
  return new Response("{}", { status: 404 });
});
const meCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/v1/auth/me")).length;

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
              <Location />
              <AppRoutes />
            </MemoryRouter>
          </QueryClientProvider>
        </ApiProvider>
      </AuthProvider>
    </I18nextProvider>,
  );
}

describe("dental routes with the real current-user chain", () => {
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

  it("renders the patients page at /dental/patients with the Nha khoa sidebar group", async () => {
    renderApp("/dental/patients");
    await waitFor(() => expect(meCalls()).toBe(1));
    expect(screen.queryByRole("heading", { name: "Bệnh nhân" })).not.toBeInTheDocument();

    act(() => releaseMe());

    expect(await screen.findByRole("heading", { name: "Bệnh nhân" })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/dental\/patients$/);
    expect(screen.getByText("Nha khoa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bệnh nhân" })).toHaveAttribute("href", "/dental/patients");
    expect(screen.queryByText("Khách sạn")).not.toBeInTheDocument();
  });
});
