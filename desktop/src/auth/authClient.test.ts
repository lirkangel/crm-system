import { beforeEach, describe, expect, it, vi } from "vitest";

import { invoke } from "@/lib/tauri";
import type { AuthStatus } from "./types";
import { getAuthStatus, login, logout, refresh, restoreSession } from "./authClient";

vi.mock("@/lib/tauri", () => ({
  invoke: vi.fn(),
}));

const invokeMock = vi.mocked(invoke);

const authenticatedStatus: AuthStatus = {
  session: {
    accessToken: "access.jwt",
    accessTokenExpiresAt: "2030-01-01T00:15:00Z",
    refreshTokenExpiresAt: "2030-01-08T00:00:00Z",
    tokenType: "Bearer",
  },
  hasPendingLogoutRevoke: false,
  isAuthenticated: true,
};

describe("authClient", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("login invokes the `login` command with username and password", async () => {
    invokeMock.mockResolvedValue(authenticatedStatus);

    const result = await login("alice", "secret");

    expect(invokeMock).toHaveBeenCalledWith("login", { username: "alice", password: "secret" });
    expect(result).toEqual(authenticatedStatus);
  });

  it("logout invokes the `logout` command", async () => {
    invokeMock.mockResolvedValue({ ...authenticatedStatus, session: null, isAuthenticated: false });

    await logout();

    expect(invokeMock).toHaveBeenCalledWith("logout");
  });

  it("refresh invokes the `refresh` command", async () => {
    invokeMock.mockResolvedValue(authenticatedStatus);

    await refresh();

    expect(invokeMock).toHaveBeenCalledWith("refresh");
  });

  it("getAuthStatus invokes the `auth_status` command", async () => {
    invokeMock.mockResolvedValue(authenticatedStatus);

    await getAuthStatus();

    expect(invokeMock).toHaveBeenCalledWith("auth_status");
  });

  it("restoreSession invokes the `restore_session` command", async () => {
    invokeMock.mockResolvedValue(authenticatedStatus);

    const result = await restoreSession();

    expect(invokeMock).toHaveBeenCalledWith("restore_session");
    expect(result).toEqual(authenticatedStatus);
  });

  it("restoreSession shares one in-flight exchange (the stored token is single-use)", async () => {
    let resolve!: (status: AuthStatus) => void;
    invokeMock.mockReturnValue(new Promise<AuthStatus>((r) => (resolve = r)));

    const first = restoreSession();
    const second = restoreSession();
    resolve(authenticatedStatus);

    await expect(first).resolves.toEqual(authenticatedStatus);
    await expect(second).resolves.toEqual(authenticatedStatus);
    expect(invokeMock).toHaveBeenCalledTimes(1);

    // Once settled, a later call starts a new exchange.
    invokeMock.mockResolvedValue(authenticatedStatus);
    await restoreSession();
    expect(invokeMock).toHaveBeenCalledTimes(2);
  });

  it("restoreSession allows a retry after a failed exchange", async () => {
    invokeMock.mockRejectedValueOnce("Backend unreachable");
    await expect(restoreSession()).rejects.toBe("Backend unreachable");

    invokeMock.mockResolvedValue(authenticatedStatus);
    await expect(restoreSession()).resolves.toEqual(authenticatedStatus);
  });
});
