import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: vi.fn() }));
vi.mock("@/auth/AuthContext", () => ({ useAuth: vi.fn() }));

import { useApi } from "@/api/ApiProvider";
import { useAuth } from "@/auth/AuthContext";
import type { AdminUser } from "./adminTypes";
import { useUsers } from "./useUsers";

const mockUsers: AdminUser[] = [
  { id: "u1", username: "admin", email: "admin@test.com", enabled: true },
  { id: "u2", username: "viewer", email: "viewer@test.com", enabled: false },
];

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

describe("useUsers", () => {
  it("returns users when the API responds successfully", async () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
    } as ReturnType<typeof useAuth>);
    vi.mocked(useApi).mockReturnValue({
      get: vi.fn().mockResolvedValue(mockUsers),
    } as unknown as ReturnType<typeof useApi>);

    const { result } = renderHook(() => useUsers(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.users).toEqual(mockUsers);
    expect(result.current.error).toBeNull();
  });

  it("returns empty array and error string when the API rejects", async () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
    } as ReturnType<typeof useAuth>);
    vi.mocked(useApi).mockReturnValue({
      get: vi.fn().mockRejectedValue(new Error("Network error")),
    } as unknown as ReturnType<typeof useApi>);

    const { result } = renderHook(() => useUsers(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.users).toEqual([]);
    expect(result.current.error).toBe("load_failed");
  });

  it("is loading from the first render, so the empty state never flashes", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<typeof useAuth>);
    vi.mocked(useApi).mockReturnValue({
      get: vi.fn().mockResolvedValue(mockUsers),
    } as unknown as ReturnType<typeof useApi>);
    const seen: boolean[] = [];

    const { result } = renderHook(
      () => {
        const r = useUsers();
        seen.push(r.loading);
        return r;
      },
      { wrapper: makeWrapper() },
    );

    expect(seen[0]).toBe(true);
    await waitFor(() => expect(result.current.users).toEqual(mockUsers));
  });

  it("keeps the list, without a second request, when the API client is rebuilt", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<typeof useAuth>);
    const get = vi.fn().mockResolvedValue(mockUsers);
    vi.mocked(useApi).mockReturnValue({ get } as unknown as ReturnType<typeof useApi>);
    const { result, rerender } = renderHook(() => useUsers(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.users).toEqual(mockUsers));

    vi.mocked(useApi).mockReturnValue({ get } as unknown as ReturnType<typeof useApi>);
    rerender();

    expect(result.current.loading).toBe(false);
    expect(result.current.users).toEqual(mockUsers);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("returns empty users and does not fetch when not authenticated", () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
    } as ReturnType<typeof useAuth>);
    const mockGet = vi.fn();
    vi.mocked(useApi).mockReturnValue({
      get: mockGet,
    } as unknown as ReturnType<typeof useApi>);

    const { result } = renderHook(() => useUsers(), { wrapper: makeWrapper() });

    expect(result.current.users).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });
});
