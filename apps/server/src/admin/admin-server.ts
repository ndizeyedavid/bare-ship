import { chmodSync, rmSync } from "node:fs";
import fastify, { type FastifyInstance } from "fastify";
import type { OneTimeTokens } from "../auth/one-time-tokens.ts";
import type { AdminDeps } from "./admin-deps.ts";
import { registerAppRoutes } from "./app-routes.ts";
import { registerBuildRoutes } from "./build-routes.ts";
import { registerEnvRoutes } from "./env-routes.ts";
import { type GitHubAdminDeps, registerGitHubRoutes } from "./github-routes.ts";
import { registerLifecycleRoutes } from "./lifecycle-routes.ts";
import { statusFor } from "./http-error.ts";

export interface LoginLinkDeps {
  publicUrl: string;
  loginLinks: OneTimeTokens;
}

export function buildAdminServer(deps: AdminDeps, github?: GitHubAdminDeps, login?: LoginLinkDeps): FastifyInstance {
  const server = fastify({ logger: false });
  server.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    reply.code(statusFor(error)).send({ error: error.message });
  });
  registerAppRoutes(server, deps);
  registerEnvRoutes(server, deps);
  registerLifecycleRoutes(server, deps);
  registerBuildRoutes(server, deps);
  if (github) registerGitHubRoutes(server, deps, github);
  if (login) {
    server.post("/login-link", async () => ({
      open: `${login.publicUrl}/_bare_ship/login?token=${login.loginLinks.issue()}`,
      validFor: "15 minutes, one use",
    }));
  }
  return server;
}

// no port, no password: if you can open this file you already own the box
export async function listenOnSocket(server: FastifyInstance, socketPath: string): Promise<void> {
  rmSync(socketPath, { force: true });
  await server.listen({ path: socketPath });
  chmodSync(socketPath, 0o600);
}
