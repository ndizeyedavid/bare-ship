import type { FastifyInstance, FastifyRequest } from "fastify";
import { SESSION_COOKIE, expiredCookie, readCookie, sessionCookie } from "./cookies.ts";
import type { OneTimeTokens } from "./one-time-tokens.ts";
import type { SessionStore } from "./session-store.ts";

export interface AuthDeps {
  sessions: SessionStore;
  loginLinks: OneTimeTokens;
}

interface LoginQuery {
  Querystring: { token?: string };
}

export const DASHBOARD_PATH = "/_bare_ship/";

export function sessionToken(request: FastifyRequest): string | undefined {
  return readCookie(request.headers.cookie, SESSION_COOKIE);
}

export function registerAuthRoutes(server: FastifyInstance, deps: AuthDeps): void {
  server.get<LoginQuery>("/_bare_ship/login", async (request, reply) => {
    if (!deps.loginLinks.redeem(request.query.token ?? "")) {
      return reply.code(403).type("text/plain").send("This login link has expired or was already used.\n");
    }
    return reply.header("set-cookie", sessionCookie(deps.sessions.create())).redirect(DASHBOARD_PATH);
  });

  server.get("/_bare_ship/api/session", async (request) => ({
    authenticated: deps.sessions.isValid(sessionToken(request)),
  }));

  server.post("/_bare_ship/api/logout", async (request, reply) => {
    const token = sessionToken(request);
    if (token) deps.sessions.revoke(token);
    return reply.header("set-cookie", expiredCookie()).send({ authenticated: false });
  });
}
