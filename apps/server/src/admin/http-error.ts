export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

const CLIENT_ERRORS = new Set(["InvalidAppError", "InvalidEnvError", "InvalidSpecError", "NoRollbackTargetError"]);

export function statusFor(error: Error & { statusCode?: number }): number {
  if (error.statusCode !== undefined) return error.statusCode;
  if (error.name === "GitHubApiError") return 502;
  if (error.name === "UnknownAppError") return 404;
  return CLIENT_ERRORS.has(error.name) ? 400 : 500;
}
