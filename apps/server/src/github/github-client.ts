const TIMEOUT_MS = 15_000;

export class GitHubApiError extends Error {
  readonly status: number;

  constructor(status: number, path: string) {
    super(`GitHub answered ${status} for ${path}`);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

export class GitHubClient {
  private readonly apiBase: string;

  constructor(apiBase: string) {
    this.apiBase = apiBase.replace(/\/$/, "");
  }

  async request(method: string, path: string, bearer: string | null, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = {
      accept: "application/vnd.github+json",
      "user-agent": "bare-ship",
      "x-github-api-version": "2022-11-28",
    };
    if (bearer !== null) headers.authorization = `Bearer ${bearer}`;
    if (body !== undefined) headers["content-type"] = "application/json";

    const response = await fetch(`${this.apiBase}${path}`, {
      method,
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new GitHubApiError(response.status, path);
    return response.status === 204 ? null : response.json();
  }
}

export function field(source: unknown, name: string): unknown {
  return typeof source === "object" && source !== null ? (source as Record<string, unknown>)[name] : undefined;
}
