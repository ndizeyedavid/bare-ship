import { SESSION_LIFETIME_MS } from "./session-store.ts";

export const SESSION_COOKIE = "bare_ship_session";
const ATTRIBUTES = "Path=/_bare_ship; HttpOnly; SameSite=Strict";

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return undefined;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; ${ATTRIBUTES}; Max-Age=${Math.floor(SESSION_LIFETIME_MS / 1000)}`;
}

export function expiredCookie(): string {
  return `${SESSION_COOKIE}=; ${ATTRIBUTES}; Max-Age=0`;
}
