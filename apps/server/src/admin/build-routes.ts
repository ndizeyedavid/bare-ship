import type { FastifyInstance } from "fastify";
import { workflowFile } from "../artifacts/workflow-file.ts";
import { type AdminDeps, type SlugParams, requireApp } from "./admin-deps.ts";
import { HttpError } from "./http-error.ts";

function describeBuild(deps: AdminDeps, slug: string) {
  const app = requireApp(deps, slug);
  const target = deps.apps.buildTarget(app.slug);
  return { target, workflow: target === "github" ? workflowFile(deps.config, app) : null };
}

export function registerBuildRoutes(server: FastifyInstance, deps: AdminDeps): void {
  server.get<SlugParams>("/apps/:slug/build", async (request) => describeBuild(deps, request.params.slug));

  server.put<SlugParams>("/apps/:slug/build", async (request) => {
    const app = requireApp(deps, request.params.slug);
    const target = (request.body as { target?: unknown } | null)?.target;
    if (target !== "server" && target !== "github") throw new HttpError(400, 'target must be "server" or "github"');
    deps.apps.setBuildTarget(app.slug, target);
    return describeBuild(deps, app.slug);
  });
}
