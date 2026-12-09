import { rmSync } from "node:fs";
import type { AppConfig, AppStore } from "../apps/app-store.ts";
import { buildRelease } from "../builds/build-release.ts";
import { fetchSource } from "../builds/fetch-source.ts";
import type { Config } from "../config.ts";
import type { EnvStore } from "../env/env-store.ts";
import { basePathFor } from "../frameworks/base-path.ts";
import { buildLogPath, releaseDir } from "../paths.ts";
import { activateRelease, activeRelease, deactivateRelease, pruneReleases } from "../releases/activate.ts";
import { note } from "../supervisor/log-file.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";
import { ensurePort } from "./ensure-port.ts";
import { publishApp } from "./publish-site.ts";
import { startApp } from "./start-app.ts";

export interface DeployDeps {
  config: Config;
  apps: AppStore;
  supervisor: Supervisor;
  env: EnvStore;
  sourceToken(repo: string): Promise<string | null>;
}

const KEPT_RELEASES = 3;

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function revert(deps: DeployDeps, app: AppConfig, previous: string | null, logPath: string): Promise<void> {
  if (previous === null) {
    await deps.supervisor.stop(app.slug).catch(() => undefined);
    deactivateRelease(app.slug);
    return;
  }
  activateRelease(app.slug, previous);
  note(logPath, `deploy: rolled back to ${previous}`);
  await startApp(deps.supervisor, app).catch((error: unknown) => note(logPath, `rollback start failed: ${describe(error)}`));
}

async function switchTo(deps: DeployDeps, app: AppConfig, sha: string, logPath: string): Promise<void> {
  const previous = activateRelease(app.slug, sha);
  try {
    await startApp(deps.supervisor, app, deps.config.startTimeoutMs);
  } catch (error) {
    await revert(deps, app, previous, logPath);
    throw error;
  }
  await publish(deps, app);
}

function publish(deps: DeployDeps, app: AppConfig): Promise<unknown> {
  return publishApp(deps.config, deps.apps.all(), app);
}

async function ensureServing(deps: DeployDeps, app: AppConfig): Promise<void> {
  const status = await deps.supervisor.status(app.slug).catch(() => null);
  if (status?.state !== "running") await startApp(deps.supervisor, app, deps.config.startTimeoutMs);
  await publish(deps, app);
}

export async function deploy(deps: DeployDeps, requested: AppConfig, sha: string): Promise<void> {
  const logPath = buildLogPath(requested.slug, sha);
  const app = await ensurePort(deps.supervisor, deps.apps, requested, logPath);
  if (activeRelease(app.slug) === sha) {
    note(logPath, "deploy: already built, making sure it is running and published");
    await ensureServing(deps, app);
    return;
  }

  const dir = releaseDir(app.slug, sha);
  const limits = { maxRssMb: deps.config.buildMaxRssMb, timeoutMs: deps.config.buildTimeoutMs };
  try {
    const token = await deps.sourceToken(app.repo).catch((error: unknown) => {
      note(logPath, `no GitHub token, fetching anonymously: ${describe(error)}`);
      return null;
    });
    await fetchSource({ repoUrl: `${deps.config.gitBase}${app.repo}.git`, token, sha, dir, logPath }, limits);
    await buildRelease(dir, logPath, limits, deps.env.resolve(app.slug), basePathFor(app));
    await switchTo(deps, app, sha, logPath);
    pruneReleases(app.slug, KEPT_RELEASES);
    note(logPath, "deploy: live");
  } catch (error) {
    if (activeRelease(app.slug) !== sha) rmSync(dir, { recursive: true, force: true });
    note(logPath, `deploy: failed, ${describe(error)}`);
    throw error;
  }
}
