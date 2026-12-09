import fastify, { type FastifyInstance } from "fastify";
import type { AdminDeps } from "../admin/admin-deps.ts";
import type { GitHubAdminDeps } from "../admin/github-routes.ts";
import { type CiDeps, registerCiRoutes } from "../artifacts/ci-routes.ts";
import { type AuthDeps, registerAuthRoutes } from "../auth/auth-routes.ts";
import type { BuildQueue } from "../builds/build-queue.ts";
import { type SetupDeps, registerSetupRoutes } from "../github/setup-routes.ts";
import { type WebhookDeps, registerWebhookRoute } from "../webhooks/webhook-route.ts";
import { registerDashboardApi } from "./dashboard-api.ts";
import { registerSiteFiles } from "./site-files.ts";
import { registerStaticFiles } from "./static-files.ts";

export interface ServerDeps extends WebhookDeps {
  queue: BuildQueue;
  setup?: SetupDeps;
  ci?: CiDeps;
  dashboard?: { auth: AuthDeps; admin: AdminDeps; github: GitHubAdminDeps; webDir: string };
}

export function buildServer(deps: ServerDeps): FastifyInstance {
  const server = fastify({ logger: false });
  server.get("/_bare_ship/health", async () => ({ ok: true, queued: deps.queue.size }));
  registerWebhookRoute(server, deps);
  registerSiteFiles(server, deps.registry);
  if (deps.setup) registerSetupRoutes(server, deps.setup);
  if (deps.ci) registerCiRoutes(server, deps.ci);
  if (deps.dashboard) {
    registerAuthRoutes(server, deps.dashboard.auth);
    registerDashboardApi(server, deps.dashboard.auth, deps.dashboard.admin, deps.dashboard.github);
    registerStaticFiles(server, deps.dashboard.webDir);
  }
  return server;
}
