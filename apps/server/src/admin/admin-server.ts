import { chmodSync, rmSync } from "node:fs";
import fastify, { type FastifyInstance } from "fastify";
import type { AdminDeps } from "./admin-deps.ts";
import { registerAppRoutes } from "./app-routes.ts";
import { registerEnvRoutes } from "./env-routes.ts";
import { type GitHubAdminDeps, registerGitHubRoutes } from "./github-routes.ts";
import { statusFor } from "./http-error.ts";

export function buildAdminServer(deps: AdminDeps, github?: GitHubAdminDeps): FastifyInstance {
  const server = fastify({ logger: false });
  server.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    reply.code(statusFor(error)).send({ error: error.message });
  });
  registerAppRoutes(server, deps);
  registerEnvRoutes(server, deps);
  if (github) registerGitHubRoutes(server, deps, github);
  return server;
}

// no port, no password: if you can open this file you already own the box
export async function listenOnSocket(server: FastifyInstance, socketPath: string): Promise<void> {
  rmSync(socketPath, { force: true });
  await server.listen({ path: socketPath });
  chmodSync(socketPath, 0o600);
}
