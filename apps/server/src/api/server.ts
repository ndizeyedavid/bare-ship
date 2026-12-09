import fastify, { type FastifyInstance } from "fastify";
import type { BuildQueue } from "../builds/build-queue.ts";
import { type SetupDeps, registerSetupRoutes } from "../github/setup-routes.ts";
import { type WebhookDeps, registerWebhookRoute } from "../webhooks/webhook-route.ts";

export interface ServerDeps extends WebhookDeps {
  queue: BuildQueue;
  setup?: SetupDeps;
}

export function buildServer(deps: ServerDeps): FastifyInstance {
  const server = fastify({ logger: false });
  server.get("/_bare_ship/health", async () => ({ ok: true, queued: deps.queue.size }));
  registerWebhookRoute(server, deps);
  if (deps.setup) registerSetupRoutes(server, deps.setup);
  return server;
}
