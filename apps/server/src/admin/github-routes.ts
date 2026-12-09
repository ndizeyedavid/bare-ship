import type { FastifyInstance } from "fastify";
import type { DeployLauncher } from "../deploy/deploy-launcher.ts";
import type { GitHubAppStore } from "../github/github-app-store.ts";
import type { GitHubClient } from "../github/github-client.ts";
import { headSha, listRepos } from "../github/repositories.ts";
import { activeRelease } from "../releases/activate.ts";
import type { SetupSessions } from "../github/setup-sessions.ts";
import { type AdminDeps, type SlugParams, requireApp } from "./admin-deps.ts";
import { HttpError } from "./http-error.ts";

export interface GitHubAdminDeps {
  publicUrl: string;
  store: GitHubAppStore;
  client: GitHubClient;
  sessions: SetupSessions;
  launch: DeployLauncher;
  sourceToken(repo: string): Promise<string | null>;
}

export function registerGitHubRoutes(server: FastifyInstance, deps: AdminDeps, github: GitHubAdminDeps): void {
  server.get("/github", async () => {
    const app = github.store.load();
    if (!app) return { connected: false };
    return { connected: true, app: app.slug, installUrl: `${app.htmlUrl}/installations/new` };
  });

  server.post("/github/setup", async () => {
    if (github.store.load()) throw new HttpError(409, "a GitHub App is already connected");
    const token = github.sessions.open();
    return { open: `${github.publicUrl}/_bare_ship/github/setup?token=${token}`, validFor: "24 hours, one use" };
  });

  server.get("/github/repos", async () => {
    const app = github.store.load();
    if (!app) throw new HttpError(409, "no GitHub App connected yet");
    return listRepos(github.client, app);
  });

  server.post<SlugParams>("/apps/:slug/deploy", async (request) => {
    const app = requireApp(deps, request.params.slug);
    const token = await github.sourceToken(app.repo);
    const sha = await headSha(github.client, app.repo, app.branch, token);
    if (deps.apps.buildTarget(app.slug) === "github" && activeRelease(app.slug) !== sha) {
      if (!deps.requestBuild) throw new HttpError(409, `${app.slug} builds on GitHub Actions: push a commit to deploy it`);
      return { requested: await deps.requestBuild(app), on: "github" };
    }
    return { queued: sha, deploy: github.launch(app, sha), private: token !== null };
  });
}
