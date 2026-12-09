const BASE = "/_bare_ship/api";
export const LOGGED_OUT_EVENT = "bare-ship:logged-out";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
}

function errorMessage(data: unknown, fallback: string): string {
  if (typeof data === "object" && data !== null && "error" in data) return String(data.error);
  return fallback;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};
  if (method !== "GET") headers["x-bare-ship-request"] = "1";
  if (options.body !== undefined) headers["content-type"] = "application/json";

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: "same-origin",
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  const data: unknown = await response.json().catch(() => null);
  if (response.status === 401) window.dispatchEvent(new Event(LOGGED_OUT_EVENT));
  if (!response.ok) throw new ApiError(response.status, errorMessage(data, response.statusText));
  return data as T;
}

export function apiUrl(path: string): string {
  return `${BASE}${path}`;
}
