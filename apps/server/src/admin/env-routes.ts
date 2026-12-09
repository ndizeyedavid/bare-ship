import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../apps/app-store.ts";
import { startApp } from "../deploy/start-app.ts";
import { assertEnvKey, assertEnvValue } from "../env/env-rules.ts";
import { activeRelease } from "../releases/activate.ts";
import { type AdminDeps, type SlugParams, requireApp } from "./admin-deps.ts";
import { HttpError } from "./http-error.ts";

function field(body: unknown, name: string): unknown {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>)[name] : undefined;
}

function readVars(body: unknown): Array<[string, string]> {
  const vars = field(body, "vars");
  if (typeof vars !== "object" || vars === null) throw new HttpError(400, "expected { vars: { KEY: value } }");
  const entries = Object.entries(vars);
  for (const [key, value] of entries) {
    if (typeof value !== "string") throw new HttpError(400, `${key} must be a string`);
    assertEnvKey(key);
    assertEnvValue(value);
  }
  return entries as Array<[string, string]>;
}

function readKeys(body: unknown): string[] {
  const keys = field(body, "keys");
  if (!Array.isArray(keys) || keys.some((key) => typeof key !== "string")) {
    throw new HttpError(400, "expected { keys: [KEY] }");
  }
  return keys as string[];
}

async function rebuildOnGitHub(deps: AdminDeps, app: AppConfig): Promise<{ rebuild?: string }> {
  if (deps.apps.buildTarget(app.slug) !== "github" || !deps.requestBuild) return {};
  return deps
    .requestBuild(app)
    .then(() => ({ rebuild: "a new build was started on GitHub Actions" }))
    .catch((error: Error) => ({ rebuild: `no new build was started: ${error.message}` }));
}

async function applyToRunningApp(deps: AdminDeps, app: AppConfig): Promise<boolean> {
  if (activeRelease(app.slug) === null) return false;
  await deps.queue.run(() => startApp(deps.supervisor, app));
  return true;
}

export function registerEnvRoutes(server: FastifyInstance, deps: AdminDeps): void {
  server.get<SlugParams>("/apps/:slug/env", async (request) => {
    const app = requireApp(deps, request.params.slug);
    return { keys: deps.env.keys(app.slug) };
  });

  server.put<SlugParams>("/apps/:slug/env", async (request) => {
    const app = requireApp(deps, request.params.slug);
    for (const [key, value] of readVars(request.body)) deps.env.set(app.slug, key, value);
    const restarted = await applyToRunningApp(deps, app);
    return { keys: deps.env.keys(app.slug), restarted, ...(await rebuildOnGitHub(deps, app)) };
  });

  server.delete<SlugParams>("/apps/:slug/env", async (request) => {
    const app = requireApp(deps, request.params.slug);
    const removed = readKeys(request.body).filter((key) => deps.env.unset(app.slug, key));
    const restarted = removed.length > 0 && (await applyToRunningApp(deps, app));
    return { keys: deps.env.keys(app.slug), removed, restarted, ...(removed.length > 0 ? await rebuildOnGitHub(deps, app) : {}) };
  });
}
