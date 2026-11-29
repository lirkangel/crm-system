/** Backend success/failure envelope (mirrors Spring `CommonResponse<T>`). */
interface CommonResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: T | null;
}

export interface FieldError {
  field: string;
  message: string;
}

/** Error thrown for any non-success API outcome. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly body: unknown;
  /** Server `detail` of a problem+json body (human-readable, English), if any. */
  readonly detail: string | null;
  /** Name of the offending request field of a validation problem, if any. */
  readonly field: string | null;
  /** Every `{field, message}` entry of a validation problem. */
  readonly fieldErrors: readonly FieldError[];

  constructor(
    status: number,
    code: string | null,
    message: string,
    body?: unknown,
    detail: string | null = null,
    field: string | null = null,
    fieldErrors: readonly FieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.body = body;
    this.detail = detail;
    this.field = field;
    this.fieldErrors = fieldErrors;
  }
}

export interface RequestOptions {
  /** Version of the resource being updated; sent quoted as `If-Match`. */
  ifMatch?: number | string;
  /** JSON body. */
  body?: unknown;
  /** Multipart body; the browser sets the boundary. */
  form?: FormData;
  signal?: AbortSignal;
}

export interface ApiClientDeps {
  baseUrl: string;
  /** Current access token, or null when unauthenticated. */
  getAccessToken: () => string | null;
  /** Refreshes the session and resolves the new access token, or rejects. */
  refreshAccessToken: () => Promise<string>;
  /** Called when auth is unrecoverable (refresh failed / still 401). */
  onAuthFailure: () => void;
  /** Injectable for tests; defaults to global fetch. */
  fetchFn?: typeof fetch;
}

export interface ApiClient {
  /** The backend this client talks to (part of session-wide query keys). */
  readonly baseUrl?: string;
  request<T>(path: string, init?: RequestInit): Promise<T>;
  get<T>(path: string, options?: RequestOptions): Promise<T>;
  post<T>(path: string, options?: RequestOptions): Promise<T>;
  put<T>(path: string, options?: RequestOptions): Promise<T>;
  patch<T>(path: string, options?: RequestOptions): Promise<T>;
  del<T>(path: string, options?: RequestOptions): Promise<T>;
  /** Authorised GET of a binary resource (same refresh-retry as `request`). */
  blob(path: string): Promise<Blob>;
}

export function createApiClient(deps: ApiClientDeps): ApiClient {
  const { baseUrl, getAccessToken, refreshAccessToken, onAuthFailure } = deps;
  const fetchFn = deps.fetchFn ?? fetch;

  // Single-flight refresh: concurrent 401s share one refresh call.
  let refreshing: Promise<string> | null = null;
  const refreshOnce = (): Promise<string> => {
    if (!refreshing) {
      refreshing = refreshAccessToken().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  };

  const doFetch = (path: string, init: RequestInit | undefined, token: string | null) => {
    const headers: Record<string, string> = { ...(init?.headers as Record<string, string>) };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (init?.body !== undefined && !(init.body instanceof FormData) && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    return fetchFn(`${baseUrl}${path}`, { ...init, headers });
  };

  async function handle<T>(res: Response): Promise<T> {
    if (!res.ok) {
      throw await toApiError(res);
    }
    // 204 and other empty successes (e.g. DELETE) carry no envelope.
    const text = await res.text();
    if (text === "") {
      return undefined as T;
    }
    const body = JSON.parse(text) as CommonResponse<T>;
    if (body && typeof body === "object" && "success" in body && !body.success) {
      throw new ApiError(res.status, body.code, body.message, body);
    }
    return (body?.data ?? null) as T;
  }

  /** Sends with the bearer token; on 401 refreshes once and retries. */
  async function send(path: string, init?: RequestInit): Promise<Response> {
    let res = await doFetch(path, init, getAccessToken());

    if (res.status === 401) {
      let newToken: string;
      try {
        newToken = await refreshOnce();
      } catch {
        onAuthFailure();
        throw new ApiError(401, "AUTH_REFRESH_FAILED", "Session expired");
      }
      res = await doFetch(path, init, newToken);
      if (res.status === 401) {
        onAuthFailure();
        throw new ApiError(401, "AUTH_REFRESH_FAILED", "Session expired");
      }
    }

    return res;
  }

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    return handle<T>(await send(path, init));
  }

  const call =
    (method: string) =>
    <T>(path: string, options?: RequestOptions): Promise<T> =>
      request<T>(path, toInit(method, options));

  return {
    baseUrl,
    request,
    get: call("GET"),
    post: call("POST"),
    put: call("PUT"),
    patch: call("PATCH"),
    del: call("DELETE"),
    async blob(path) {
      const res = await send(path, { method: "GET" });
      if (!res.ok) {
        throw await toApiError(res);
      }
      return res.blob();
    },
  };
}

function toInit(method: string, options?: RequestOptions): RequestInit {
  const headers: Record<string, string> = {};
  if (options?.ifMatch !== undefined) {
    headers["If-Match"] = `"${options.ifMatch}"`;
  }
  let body: BodyInit | undefined;
  if (options?.form !== undefined) {
    body = options.form;
  } else if (options?.body !== undefined) {
    body = JSON.stringify(options.body);
  }
  return { method, headers, body, signal: options?.signal };
}

async function toApiError(res: Response): Promise<ApiError> {
  const body = await safeJson(res);
  const detail = stringProp(body, "detail");
  return new ApiError(
    res.status,
    codeOf(body),
    messageOf(body) ?? detail ?? stringProp(body, "title") ?? res.statusText,
    body,
    detail,
    fieldOf(body),
    fieldErrorsOf(body),
  );
}

/** Foundation validation problems carry `errors: [{field, message}]`; the first field wins. */
function fieldOf(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body.errors)) return null;
  const first: unknown = body.errors[0];
  return isRecord(first) && typeof first.field === "string" ? first.field : null;
}

function fieldErrorsOf(body: unknown): FieldError[] {
  if (!isRecord(body) || !Array.isArray(body.errors)) return [];
  const out: FieldError[] = [];
  for (const e of body.errors as unknown[]) {
    if (isRecord(e) && typeof e.field === "string" && typeof e.message === "string") {
      out.push({ field: e.field, message: e.message });
    }
  }
  return out;
}

function stringProp(body: unknown, key: string): string | null {
  return isRecord(body) && typeof body[key] === "string" ? body[key] : null;
}

async function safeJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

function codeOf(body: unknown): string | null {
  return isRecord(body) && typeof body.code === "string" ? body.code : null;
}

function messageOf(body: unknown): string | null {
  return isRecord(body) && typeof body.message === "string" ? body.message : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
