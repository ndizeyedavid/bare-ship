import type { Readable } from "node:stream";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { HttpError, statusFor } from "../admin/http-error.ts";
import type { AppConfig, AppStore } from "../apps/app-store.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import type { ArtifactLauncher } from "../deploy/deploy-launcher.ts";
import { basePathFor } from "../frameworks/base-path.ts";
import { isSha } from "../validation.ts";
import { UploadError, appendPart } from "./append-part.ts";
import { renderAdaptScript } from "./ci-adapt-script.ts";
import type { OidcKeys } from "./oidc-keys.ts";
import { type BuildClaims, type ExpectedToken, verifyBuildToken } from "./oidc-token.ts";
import { UploadSessions } from "./upload-sessions.ts";

export interface CiDeps {
  apps: AppStore;
  keys: OidcKeys;
  expected: ExpectedToken;
  launch: ArtifactLauncher;
  deploys: DeployStore;
  env(slug: string): Record<string, string>;
  gitBase: string;
  maxBytes?: number;
}

type Slug = { slug: string };

const MAX_ARTIFACT_BYTES = 400 * 1024 * 1024;
const MAX_PART_BYTES = 8 * 1024 * 1024;
const BEARER = /^Bearer (.+)$/i;
const PART_INDEX = /^\d{1,6}$/;

function requireApp(deps: CiDeps, slug: string): AppConfig {
  const app = deps.apps.bySlug(slug);
  if (!app) throw new HttpError(404, `unknown app: ${slug}`);
  return app;
}

async function authorize(deps: CiDeps, app: AppConfig, sha: string, header: string | undefined): Promise<BuildClaims> {
  const token = BEARER.exec(header ?? "")?.[1];
  if (!token) throw new HttpError(401, "send the GitHub Actions identity token as a bearer token");
  const claims = await verifyBuildToken(token, deps.keys, deps.expected);
  const sameRepo = claims.repository.toLowerCase() === app.repo.toLowerCase();
  if (!sameRepo || claims.ref !== `refs/heads/${app.branch}` || claims.sha !== sha) {
    throw new HttpError(403, `this build is not ${app.repo}@${app.branch} at ${sha}`);
  }
  return claims;
}

export function registerCiRoutes(server: FastifyInstance, deps: CiDeps): void {
  const maxBytes = deps.maxBytes ?? MAX_ARTIFACT_BYTES;
  const uploads = new UploadSessions();
  const requireUpload = (slug: string, id: string) => {
    const upload = uploads.find(slug, id);
    if (!upload) throw new HttpError(404, "no such upload, or it has expired");
    return upload;
  };

  const trusted = async (request: FastifyRequest<{ Params: Slug & { sha: string } }>) => {
    const app = requireApp(deps, request.params.slug);
    if (!isSha(request.params.sha)) throw new HttpError(400, "bad sha");
    const claims = await authorize(deps, app, request.params.sha, request.headers.authorization);
    if (deps.apps.buildTarget(app.slug) !== "github") {
      throw new HttpError(409, `${app.slug} builds on the server; switch it to GitHub Actions on its Build tab first`);
    }
    return { app, sha: request.params.sha, claims };
  };

  server.register(
    async (scope) => {
      scope.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
        reply.code(statusFor(error)).send({ error: error.message });
      });
      scope.addContentTypeParser("application/octet-stream", (_request, payload, done) => done(null, payload));

      scope.get<{ Params: Slug }>("/:slug/adapt.mjs", async (request, reply) => {
        const app = requireApp(deps, request.params.slug);
        return reply.type("text/javascript; charset=utf-8").send(renderAdaptScript(basePathFor(app)));
      });

      scope.get<{ Params: Slug & { sha: string } }>("/:slug/releases/:sha/env", async (request) => {
        const { app, sha } = await trusted(request);
        deps.deploys.waitFor(app.slug, sha);
        return { vars: deps.env(app.slug) };
      });

      scope.post<{ Params: Slug & { sha: string } }>("/:slug/releases/:sha/failed", async (request) => {
        const { app, sha, claims } = await trusted(request);
        const where = claims.runId ? `: ${deps.gitBase}${app.repo}/actions/runs/${claims.runId}` : "";
        deps.deploys.failed(deps.deploys.waitFor(app.slug, sha), `the build failed on GitHub Actions${where}`);
        return { recorded: sha };
      });

      scope.post<{ Params: Slug & { sha: string } }>("/:slug/releases/:sha/uploads", async (request) => {
        const { app, sha } = await trusted(request);
        deps.deploys.waitFor(app.slug, sha);
        return { upload: uploads.start(app.slug, sha) };
      });

      scope.put<{ Params: Slug & { id: string; index: string } }>(
        "/:slug/uploads/:id/parts/:index",
        { bodyLimit: MAX_PART_BYTES },
        async (request) => {
          const upload = requireUpload(request.params.slug, request.params.id);
          if (!PART_INDEX.test(request.params.index)) throw new HttpError(400, "bad part number");
          const declared = Number(request.headers["content-length"] ?? 0);
          if (declared > MAX_PART_BYTES || upload.bytes + declared > maxBytes) throw new UploadError(413, "the build is too large for this server");
          await appendPart(upload, Number(request.params.index), request.body as Readable, maxBytes);
          return { received: upload.nextPart, bytes: upload.bytes };
        },
      );

      scope.post<{ Params: Slug & { id: string } }>("/:slug/uploads/:id/complete", async (request, reply) => {
        const upload = requireUpload(request.params.slug, request.params.id);
        if (upload.bytes === 0) throw new HttpError(400, "nothing was uploaded");
        const app = requireApp(deps, upload.slug);
        uploads.finish(request.params.id);
        return reply.code(202).send({ queued: upload.sha, deploy: deps.launch(app, upload.sha, upload.path) });
      });
    },
    { prefix: "/_bare_ship/ci" },
  );
}
