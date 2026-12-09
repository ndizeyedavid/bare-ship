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
  return CLIENT_ERRORS.has(error.name) ? 400 : 500;
}
