import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, createApiClient, type ApiClientDeps } from "./client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function ok<T>(data: T): Response {
  return jsonResponse({ success: true, code: "OK", message: "", data });
}

function makeDeps(overrides: Partial<ApiClientDeps> = {}): {
  deps: ApiClientDeps;
  fetchFn: ReturnType<typeof vi.fn>;
  refreshAccessToken: ReturnType<typeof vi.fn>;
  onAuthFailure: ReturnType<typeof vi.fn>;
} {
  const fetchFn = vi.fn();
  const refreshAccessToken = vi.fn();
  const onAuthFailure = vi.fn();
  const deps: ApiClientDeps = {
    baseUrl: "http://api.test",
    getAccessToken: () => "old-token",
    refreshAccessToken,
    onAuthFailure,
    fetchFn: fetchFn as unknown as typeof fetch,
    ...overrides,
  };
  return { deps, fetchFn, refreshAccessToken, onAuthFailure };
}

describe("createApiClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("attaches the bearer token and unwraps CommonResponse data", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(ok({ id: 7, name: "room" }));
    const client = createApiClient(deps);

    const result = await client.get<{ id: number; name: string }>("/api/v1/rooms/7");

    expect(result).toEqual({ id: 7, name: "room" });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("http://api.test/api/v1/rooms/7");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer old-token");
  });

  it("throws ApiError on a non-2xx response without refreshing", async () => {
    const { deps, fetchFn, refreshAccessToken } = makeDeps();
    fetchFn.mockResolvedValue(
      jsonResponse({ success: false, code: "ROOM_NOT_FOUND", message: "No room" }, 404),
    );
    const client = createApiClient(deps);

    await expect(client.get("/api/v1/rooms/9")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "ROOM_NOT_FOUND",
    });
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });

  it("throws ApiError when a 2xx body reports success:false", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(jsonResponse({ success: false, code: "BIZ", message: "nope" }, 200));
    const client = createApiClient(deps);

    await expect(client.get("/x")).rejects.toBeInstanceOf(ApiError);
  });

  it("on 401 refreshes once, retries with the new token, and returns data", async () => {
    const { deps, fetchFn, refreshAccessToken } = makeDeps();
    refreshAccessToken.mockResolvedValue("new-token");
    fetchFn
      .mockResolvedValueOnce(
        jsonResponse({ success: false, code: "AUTH", message: "expired" }, 401),
      )
      .mockResolvedValueOnce(ok({ ok: true }));
    const client = createApiClient(deps);

    const result = await client.get<{ ok: boolean }>("/api/v1/me");

    expect(result).toEqual({ ok: true });
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect((fetchFn.mock.calls[1][1].headers as Record<string, string>).Authorization).toBe(
      "Bearer new-token",
    );
  });

  it("logs out and throws when refresh fails after a 401", async () => {
    const { deps, fetchFn, refreshAccessToken, onAuthFailure } = makeDeps();
    refreshAccessToken.mockRejectedValue(new Error("refresh rejected"));
    fetchFn.mockResolvedValue(
      jsonResponse({ success: false, code: "AUTH", message: "expired" }, 401),
    );
    const client = createApiClient(deps);

    await expect(client.get("/api/v1/me")).rejects.toBeInstanceOf(ApiError);
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it("logs out when the retry after refresh is still 401", async () => {
    const { deps, fetchFn, refreshAccessToken, onAuthFailure } = makeDeps();
    refreshAccessToken.mockResolvedValue("new-token");
    fetchFn.mockResolvedValue(
      jsonResponse({ success: false, code: "AUTH", message: "expired" }, 401),
    );
    const client = createApiClient(deps);

    await expect(client.get("/api/v1/me")).rejects.toBeInstanceOf(ApiError);
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it("shares a single refresh across concurrent 401s", async () => {
    const { deps, fetchFn, refreshAccessToken } = makeDeps();
    refreshAccessToken.mockResolvedValue("new-token");
    fetchFn.mockImplementation((_url: string, init: RequestInit) => {
      const auth = (init.headers as Record<string, string>).Authorization;
      return Promise.resolve(
        auth === "Bearer new-token"
          ? ok({ ok: true })
          : jsonResponse({ success: false, code: "AUTH", message: "expired" }, 401),
      );
    });
    const client = createApiClient(deps);

    await Promise.all([client.get("/a"), client.get("/b"), client.get("/c")]);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it("sends a JSON body and Content-Type on post", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(ok({ created: true }));
    const client = createApiClient(deps);

    await client.post("/api/v1/rooms", { body: { name: "201" } });

    const [, init] = fetchFn.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ name: "201" }));
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("parses_problem_json_code_and_detail", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(
      new Response(
        JSON.stringify({
          type: "urn:problem-type:plugin",
          title: "Not Found",
          status: 404,
          detail: "Link not found",
          code: "HOTEL_NOT_FOUND",
        }),
        { status: 404, headers: { "Content-Type": "application/problem+json" } },
      ),
    );
    const client = createApiClient(deps);

    await expect(client.get("/x")).rejects.toMatchObject({
      status: 404,
      code: "HOTEL_NOT_FOUND",
      detail: "Link not found",
      message: "Link not found",
      field: null,
    });
  });

  it("surfaces the first field of a validation problem", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(
      jsonResponse(
        {
          title: "Bad Request",
          status: 400,
          detail: "Request validation failed",
          code: "VALIDATION_ERROR",
          errors: [{ field: "phone", message: "must not be blank" }],
        },
        400,
      ),
    );
    const client = createApiClient(deps);

    await expect(client.post("/x", { body: {} })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      field: "phone",
    });
  });

  it("sends_if_match_header", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockImplementation(() => Promise.resolve(ok({})));
    const client = createApiClient(deps);

    await client.put("/api/v1/hotel/rooms/1", { ifMatch: 3, body: { name: "a" } });
    await client.patch("/api/v1/hotel/rooms/1", { ifMatch: "4", body: {} });

    const [, put] = fetchFn.mock.calls[0];
    expect(put.method).toBe("PUT");
    expect((put.headers as Record<string, string>)["If-Match"]).toBe('"3"');
    const [, patch] = fetchFn.mock.calls[1];
    expect(patch.method).toBe("PATCH");
    expect((patch.headers as Record<string, string>)["If-Match"]).toBe('"4"');
  });

  it("sends_multipart_without_json_content_type", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(ok({}));
    const client = createApiClient(deps);
    const form = new FormData();
    form.append("file", new Blob(["x"]), "a.png");

    await client.post("/upload", { form });

    const [, init] = fetchFn.mock.calls[0];
    expect(init.body).toBe(form);
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
  });

  it("passes the abort signal through", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(ok({}));
    const client = createApiClient(deps);
    const controller = new AbortController();

    await client.get("/x", { signal: controller.signal });

    expect(fetchFn.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it("blob_uses_bearer_and_refresh_retry", async () => {
    const { deps, fetchFn, refreshAccessToken } = makeDeps();
    refreshAccessToken.mockResolvedValue("new-token");
    fetchFn
      .mockResolvedValueOnce(jsonResponse({ code: "AUTH", message: "expired" }, 401))
      .mockResolvedValueOnce(new Response("img", { headers: { "Content-Type": "image/png" } }));
    const client = createApiClient(deps);

    const blob = await client.blob("/api/v1/hotel/scans/1");

    expect(await blob.text()).toBe("img");
    const headers = (i: number) => fetchFn.mock.calls[i][1].headers as Record<string, string>;
    expect(headers(0).Authorization).toBe("Bearer old-token");
    expect(headers(1).Authorization).toBe("Bearer new-token");
    expect(fetchFn.mock.calls[1][1].method).toBe("GET");
  });

  it("blob throws ApiError on a failure", async () => {
    const { deps, fetchFn } = makeDeps();
    fetchFn.mockResolvedValue(jsonResponse({ code: "HOTEL_NOT_FOUND", detail: "gone" }, 404));
    const client = createApiClient(deps);

    await expect(client.blob("/x")).rejects.toMatchObject({ status: 404, code: "HOTEL_NOT_FOUND" });
  });
});

describe("createApiClient empty bodies", () => {
  it("returns undefined for a 204 response without a body", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const api = createApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "t",
      refreshAccessToken: vi.fn(),
      onAuthFailure: vi.fn(),
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    await expect(api.del("/x")).resolves.toBeUndefined();
  });

  it("returns undefined for a 200 response with an empty body", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    const api = createApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "t",
      refreshAccessToken: vi.fn(),
      onAuthFailure: vi.fn(),
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    await expect(api.post("/x")).resolves.toBeUndefined();
  });
});
