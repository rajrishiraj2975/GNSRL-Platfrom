import type { ApiError, ApiFailure, ApiResult } from "@gnsrl/contracts";

export type FetchImplementation = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface ApiClientOptions {
  baseUrl: string;
  fetch?: FetchImplementation;
  getAccessToken?: () => Promise<string | null> | string | null;
  defaultHeaders?: Readonly<Record<string, string>>;
}

export interface ApiClient {
  request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>>;
  get<T>(path: string, init?: RequestInit): Promise<ApiResult<T>>;
  post<T>(path: string, init?: RequestInit): Promise<ApiResult<T>>;
  put<T>(path: string, init?: RequestInit): Promise<ApiResult<T>>;
  patch<T>(path: string, init?: RequestInit): Promise<ApiResult<T>>;
  delete<T>(path: string, init?: RequestInit): Promise<ApiResult<T>>;
}

function resolveApiUrl(baseUrl: string, path: string): string {
  if (/^[a-z][a-z\d+.-]*:/i.test(path)) {
    throw new TypeError("API request paths must be relative to the configured base URL");
  }

  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");

  if (/^https?:\/\//i.test(cleanBase)) {
    return new URL(cleanPath, `${cleanBase}/`).toString();
  }

  return cleanPath ? `${cleanBase}/${cleanPath}` : cleanBase || "/";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCanonicalResult<T>(value: unknown): value is ApiResult<T> {
  if (!isRecord(value) || typeof value.ok !== "boolean") return false;
  if (value.ok) return "data" in value;

  return (
    isRecord(value.error) &&
    typeof value.error.code === "string" &&
    typeof value.error.message === "string"
  );
}

function errorFromPayload(status: number, payload: unknown): ApiError {
  if (isRecord(payload)) {
    const source = isRecord(payload.error) ? payload.error : payload;
    const message =
      typeof source.message === "string"
        ? source.message
        : typeof payload.detail === "string"
          ? payload.detail
          : undefined;

    if (message) {
      return {
        code: typeof source.code === "string" ? source.code : `HTTP_${status}`,
        message,
      };
    }
  }

  return { code: `HTTP_${status}`, message: `Request failed with status ${status}` };
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;

  const text = await response.text();
  if (!text) return undefined;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const fetchImplementation = options.fetch ?? globalThis.fetch;
  if (!fetchImplementation) throw new Error("No fetch implementation is available");

  async function request<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
    try {
      const headers = new Headers(options.defaultHeaders);
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
      if (!headers.has("accept")) headers.set("accept", "application/json");

      const accessToken = await options.getAccessToken?.();
      if (accessToken && !headers.has("authorization")) {
        headers.set("authorization", `Bearer ${accessToken}`);
      }

      const response = await fetchImplementation(resolveApiUrl(options.baseUrl, path), {
        ...init,
        headers,
      });
      const payload = await readPayload(response);

      if (isCanonicalResult<T>(payload)) return payload;
      if (response.ok) return { ok: true, data: payload as T };

      return { ok: false, error: errorFromPayload(response.status, payload) };
    } catch (error) {
      const failure: ApiFailure = {
        ok: false,
        error: {
          code: "NETWORK_ERROR",
          message: error instanceof Error ? error.message : "The request could not be completed",
        },
      };
      return failure;
    }
  }

  const withMethod =
    (method: string) =>
    <T>(path: string, init: RequestInit = {}) =>
      request<T>(path, { ...init, method });

  return {
    request,
    get: withMethod("GET"),
    post: withMethod("POST"),
    put: withMethod("PUT"),
    patch: withMethod("PATCH"),
    delete: withMethod("DELETE"),
  };
}
