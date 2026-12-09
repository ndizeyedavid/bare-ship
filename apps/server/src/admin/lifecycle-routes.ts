import type { FastifyInstance } from "fastify";
import { removeApp } from "../deploy/remove-app.ts";
import { containerMemory } from "../system/container-memory.ts";
import { type AdminDeps, type SlugParams, requireApp } from "./admin-deps.ts";

export function registerLifecycleRoutes(server: FastifyInstance, deps: AdminDeps): void {
  server.get("/overview", async () => ({
    domain: deps.config.domain,
    queued: deps.queue.size,
    memory: containerMemory(),
  }));

  server.post<SlugParams>("/apps/:slug/stop", async (request) => {
    const app = requireApp(deps, request.params.slug);
    const status = await deps.queue.run(() => deps.supervisor.stop(app.slug));
    return { slug: app.slug, state: status.state };
  });

  server.delete<SlugParams>("/apps/:slug", async (request) => {
    const app = requireApp(deps, request.params.slug);
    await deps.queue.run(() => removeApp(deps.config, deps.supervisor, deps.apps, app));
    return { removed: app.slug };
  });
}
