import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "sonner";

import { restoreSession, logout as logoutClient } from "./authClient";
import { AuthProvider, useAuth } from "./AuthContext";
import type { AuthStatus } from "./types";

vi.mock("./authClient", () => ({
  restoreSession: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const restoreSessionMock = vi.mocked(restoreSession);
const logoutMock = vi.mocked(logoutClient);
const toastErrorMock = vi.mocked(toast.error);

const authedStatus: AuthStatus = {
  session: {
    accessToken: "access.jwt",
    accessTokenExpiresAt: "2030-01-01T00:15:00Z",
    refreshTokenExpiresAt: "2030-01-08T00:00:00Z",
    tokenType: "Bearer",
  },
  hasPendingLogoutRevoke: false,
  isAuthenticated: true,
};

const loggedOutStatus: AuthStatus = {
  session: null,
  hasPendingLogoutRevoke: false,
  isAuthenticated: false,
};

function Probe() {
  const { isAuthenticated, loading, accessToken, adoptStatus, logout, clearSession } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
      <span data-testid="token">{accessToken ?? ""}</span>
      <button onClick={() => adoptStatus(authedStatus)}>adopt</button>
      <button onClick={() => void logout()}>logout</button>
      <button onClick={() => clearSession()}>clear</button>
    </div>
  );
}

function renderProbe() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    restoreSessionMock.mockReset();
    logoutMock.mockReset();
    toastErrorMock.mockReset();
    restoreSessionMock.mockResolvedValue(loggedOutStatus);
    logoutMock.mockResolvedValue(loggedOutStatus);
  });

  it("restores the session from the shell (OS keychain) on mount", async () => {
    restoreSessionMock.mockResolvedValue(authedStatus);

    renderProbe();

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("authed")).toHaveTextContent("true");
    expect(screen.getByTestId("token")).toHaveTextContent("access.jwt");
    expect(restoreSessionMock).toHaveBeenCalledTimes(1);
  });

  it("treats a failed restore (backend unreachable / no shell) as logged out", async () => {
    restoreSessionMock.mockRejectedValue(new Error("unavailable outside the desktop shell"));

    renderProbe();

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("authed")).toHaveTextContent("false");
  });

  it("becomes authenticated after adopting a login result", async () => {
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));

    await userEvent.click(screen.getByRole("button", { name: "adopt" }));

    expect(screen.getByTestId("authed")).toHaveTextContent("true");
    expect(screen.getByTestId("token")).toHaveTextContent("access.jwt");
  });

  it("clearSession drops the session at once and silently ends it in the shell", async () => {
    restoreSessionMock.mockResolvedValue(authedStatus);
    // The shell usually has no session left by then (rejected refresh).
    logoutMock.mockRejectedValue("No active session");
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("true"));

    await userEvent.click(screen.getByRole("button", { name: "clear" }));

    expect(screen.getByTestId("authed")).toHaveTextContent("false");
    expect(screen.getByTestId("token")).toHaveTextContent("");
    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("never writes tokens to web storage (localStorage/sessionStorage)", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    restoreSessionMock.mockResolvedValue(authedStatus);
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("true"));
    await userEvent.click(screen.getByRole("button", { name: "adopt" }));
    await userEvent.click(screen.getByRole("button", { name: "logout" }));

    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it("clears the session and calls the shell logout command on logout", async () => {
    restoreSessionMock.mockResolvedValue(authedStatus);
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("true"));

    await userEvent.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("false"));
    expect(screen.getByTestId("token")).toHaveTextContent("");
    expect(logoutMock).toHaveBeenCalledTimes(1);
  });

  it("still clears the access token and warns when the shell logout fails", async () => {
    restoreSessionMock.mockResolvedValue(authedStatus);
    logoutMock.mockRejectedValue("Backend request failed");
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("true"));

    await userEvent.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(screen.getByTestId("authed")).toHaveTextContent("false"));
    expect(screen.getByTestId("token")).toHaveTextContent("");
    expect(toastErrorMock).toHaveBeenCalledTimes(1);
  });
});
