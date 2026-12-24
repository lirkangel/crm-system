import { render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { logout, refresh, restoreSession } from "@/auth/authClient";
import type { AuthStatus } from "@/auth/types";
import { ApiProvider, useApi } from "./ApiProvider";

vi.mock("@/auth/authClient", () => ({
  restoreSession: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@/lib/tauri", () => ({
  invoke: vi.fn().mockRejectedValue(new Error("no shell")),
}));

const restoreSessionMock = vi.mocked(restoreSession);
const refreshMock = vi.mocked(refresh);
const logoutMock = vi.mocked(logout);

const loggedOutStatus: AuthStatus = {
  session: null,
  hasPendingLogoutRevoke: false,
  isAuthenticated: false,
};

function authedWith(accessToken: string): AuthStatus {
  return {
    session: {
      accessToken,
      accessTokenExpiresAt: "2030-01-01T00:15:00Z",
      refreshTokenExpiresAt: "2030-01-08T00:00:00Z",
      tokenType: "Bearer",
    },
    hasPendingLogoutRevoke: false,
    isAuthenticated: true,
  };
}

function Probe() {
  const api = useApi();
  const { isAuthenticated, accessToken } = useAuth();
  return (
    <div>
      <span data-testid="api">
        {String(typeof api.get === "function" && typeof api.post === "function")}
      </span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
      <span data-testid="token">{accessToken ?? ""}</span>
      <button onClick={() => void api.get("/api/v1/auth/me").catch(() => {})}>call</button>
    </div>
  );
}

function renderProbe() {
  return render(
    <AuthProvider>
      <ApiProvider>
        <Probe />
      </ApiProvider>
    </AuthProvider>,
  );
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ApiProvider", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    restoreSessionMock.mockReset();
    refreshMock.mockReset();
    logoutMock.mockReset();
    fetchMock.mockReset();
    restoreSessionMock.mockResolvedValue(loggedOutStatus);
    logoutMock.mockResolvedValue(loggedOutStatus);
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("provides an api client to consumers", () => {
    renderProbe();

    expect(screen.getByTestId("api")).toHaveTextContent("true");
  });

  it("refreshes through the shell on 401 and retries with the new access token", async () => {
    restoreSessionMock.mockResolvedValue(authedWith("old-access"));
    refreshMock.mockResolvedValue(authedWith("new-access"));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { success: false, code: "AUTH", message: "expired" }))
      .mockResolvedValueOnce(jsonResponse(200, { success: true, code: "OK", message: "", data: {} }));
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("old-access"));

    await userEvent.click(screen.getByRole("button", { name: "call" }));

    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("new-access"));
    expect(refreshMock).toHaveBeenCalledTimes(1);
    const retryInit = fetchMock.mock.calls[1][1] as RequestInit;
    expect((retryInit.headers as Record<string, string>).Authorization).toBe("Bearer new-access");
    expect(logoutMock).not.toHaveBeenCalled();
  });

  it("keeps the same client across a token refresh, and sends the new token with it", async () => {
    restoreSessionMock.mockResolvedValue(authedWith("old-access"));
    refreshMock.mockResolvedValue(authedWith("new-access"));
    fetchMock.mockImplementation(async (_url, init) =>
      (init?.headers as Record<string, string>).Authorization === "Bearer new-access"
        ? jsonResponse(200, { success: true, code: "OK", message: "", data: {} })
        : jsonResponse(401, { success: false, code: "AUTH", message: "expired" }),
    );
    const clients = new Set<unknown>();
    function ClientProbe() {
      const api = useApi();
      useEffect(() => {
        clients.add(api);
      }, [api]);
      return null;
    }
    render(
      <AuthProvider>
        <ApiProvider>
          <Probe />
          <ClientProbe />
        </ApiProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("old-access"));

    await userEvent.click(screen.getByRole("button", { name: "call" }));
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("new-access"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    await userEvent.click(screen.getByRole("button", { name: "call" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const headers = (fetchMock.mock.calls[2]![1] as RequestInit).headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer new-access");
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(clients.size).toBe(1);
  });

  it("logs out in the shell too when the refresh token is rejected", async () => {
    restoreSessionMock.mockResolvedValue(authedWith("old-access"));
    // The shell reports a rejected refresh token as a logged-out status.
    refreshMock.mockResolvedValue(loggedOutStatus);
    fetchMock.mockResolvedValue(
      jsonResponse(401, { success: false, code: "AUTH", message: "expired" }),
    );
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("true"));

    await userEvent.click(screen.getByRole("button", { name: "call" }));

    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("false"));
    expect(screen.getByTestId("token")).toHaveTextContent("");
    expect(logoutMock).toHaveBeenCalledTimes(1);
  });

  it("throws when useApi is used outside an ApiProvider", () => {
    function Bare() {
      useApi();
      return null;
    }
    // The throw is the point of the test: keep React's error log and jsdom's uncaught-error report out of the output.
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const swallow = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener("error", swallow);
    try {
      expect(() => render(<Bare />)).toThrow(/ApiProvider/);
    } finally {
      window.removeEventListener("error", swallow);
      spy.mockRestore();
    }
  });
});
