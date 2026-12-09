import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../apps/app-store.ts";
import { appUrl } from "../apps/app-url.ts";
import { rollback } from "../deploy/rollback.ts";
import { startApp } from "../deploy/start-app.ts";
import { activeRelease } from "../releases/activate.ts";
import { activeSiteRoot } from "../releases/static-site.ts";
import { type AdminDeps, type SlugParams, requireApp } from "./admin-deps.ts";
import { registerApp } from "./app-registration.ts";
import { HttpError } from "./http-error.ts";

const DEPLOY_HISTORY = 20;

async function describeApp(deps: AdminDeps, app: AppConfig) {
  const status = await deps.supervisor.status(app.slug).catch(() => null);
  const release = activeRelease(app.slug);
  return {
    ...app,
    url: appUrl(deps.config, app),
    buildOn: deps.apps.buildTarget(app.slug),
    release,
    state: release !== null && activeSiteRoot(app.slug) !== null ? "static" : (status?.state ?? "never started"),
    pid: status?.pid ?? null,
    rssMb: status?.rssMb ?? null,
    restarts: status?.restarts ?? 0,
  };
}

export function registerAppRoutes(server: FastifyInstance, deps: AdminDeps): void {
  server.get("/apps", async () => Promise.all(deps.apps.all().map((app) => describeApp(deps, app))));

  server.post("/apps", async (request) => {
    const { app, notes } = await registerApp(deps, request.body);
    return { ...(await describeApp(deps, app)), notes };
  });

  server.get<SlugParams>("/apps/:slug/deploys", async (request) => {
    const app = requireApp(deps, request.params.slug);
    return deps.deploys.latest(app.slug, DEPLOY_HISTORY);
  });

  server.post<SlugParams>("/apps/:slug/restart", async (request) => {
    const app = requireApp(deps, request.params.slug);
    if (activeRelease(app.slug) === null) throw new HttpError(409, `${app.slug} has no release yet`);
    await deps.queue.run(() => startApp(deps.supervisor, app));
    return describeApp(deps, app);
  });

  server.post<SlugParams>("/apps/:slug/rollback", async (request) => {
    const app = requireApp(deps, request.params.slug);
    const release = await deps.queue.run(() => rollback(deps.supervisor, deps.deploys, app));
    return { rolledBackTo: release };
  });
}
