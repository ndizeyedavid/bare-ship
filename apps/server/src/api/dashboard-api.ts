import type { FastifyInstance } from "fastify";
import type { AdminDeps } from "../admin/admin-deps.ts";
import { registerAppRoutes } from "../admin/app-routes.ts";
import { registerBuildRoutes } from "../admin/build-routes.ts";
import { registerEnvRoutes } from "../admin/env-routes.ts";
import { type GitHubAdminDeps, registerGitHubRoutes } from "../admin/github-routes.ts";
import { HttpError, statusFor } from "../admin/http-error.ts";
import { registerLifecycleRoutes } from "../admin/lifecycle-routes.ts";
import { registerLogRoutes } from "../admin/log-routes.ts";
import { type AuthDeps, sessionToken } from "../auth/auth-routes.ts";

const SAFE_METHODS = new Set(["GET", "HEAD"]);
const INTENT_HEADER = "x-bare-ship-request";

export function registerDashboardApi(server: FastifyInstance, auth: AuthDeps, deps: AdminDeps, github: GitHubAdminDeps): void {
  server.register(
    async (scope) => {
      scope.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
        reply.code(statusFor(error)).send({ error: error.message });
      });
      scope.addHook("preHandler", async (request) => {
        if (!auth.sessions.isValid(sessionToken(request))) throw new HttpError(401, "log in first");
        if (!SAFE_METHODS.has(request.method) && request.headers[INTENT_HEADER] !== "1") {
          throw new HttpError(403, "missing request header");
        }
      });
      registerAppRoutes(scope, deps);
      registerEnvRoutes(scope, deps);
      registerLifecycleRoutes(scope, deps);
      registerBuildRoutes(scope, deps);
      registerLogRoutes(scope, deps);
      registerGitHubRoutes(scope, deps, github);
    },
    { prefix: "/_bare_ship/api" },
  );
}
