import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthContext, type AuthContextValue } from "./AuthContext";
import { SessionCacheGuard } from "./SessionCacheGuard";

function auth(isAuthenticated: boolean): AuthContextValue {
  return {
    status: null,
    isAuthenticated,
    accessToken: isAuthenticated ? "t" : null,
    loading: false,
    adoptStatus: vi.fn(),
    clearSession: vi.fn(),
    logout: vi.fn(async () => {}),
  };
}

function tree(qc: QueryClient, isAuthenticated: boolean) {
  return (
    <AuthContext.Provider value={auth(isAuthenticated)}>
      <QueryClientProvider client={qc}>
        <SessionCacheGuard />
      </QueryClientProvider>
    </AuthContext.Provider>
  );
}

describe("SessionCacheGuard", () => {
  it("keeps the cache during a session and empties it when the session ends", () => {
    const qc = new QueryClient();
    const { rerender } = render(tree(qc, true));
    qc.setQueryData(["hotel", "reservation", "r1", "stay-guests"], [{ idNumber: "012345678901" }]);
    qc.setQueryData(["auth", "me", null], { id: "u1" });

    rerender(tree(qc, true));
    expect(qc.getQueryCache().getAll()).toHaveLength(2);

    // Logout or a failed refresh: nothing of this session may stay for the next user.
    rerender(tree(qc, false));
    expect(qc.getQueryCache().getAll()).toHaveLength(0);
  });
});
