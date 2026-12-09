import type { AppConfig, AppStore } from "../apps/app-store.ts";
import type { Config } from "../config.ts";
import type { EnvStore } from "../env/env-store.ts";
import { activateRelease, deactivateRelease, pruneReleases } from "../releases/activate.ts";
import { note } from "../supervisor/log-file.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";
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

export function describe(error: unknown): string {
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

function publish(deps: DeployDeps, app: AppConfig): Promise<unknown> {
  return publishApp(deps.config, deps.apps.all(), app);
}

export async function goLive(deps: DeployDeps, app: AppConfig, sha: string, logPath: string): Promise<void> {
  const previous = activateRelease(app.slug, sha);
  try {
    await startApp(deps.supervisor, app, deps.config.startTimeoutMs);
  } catch (error) {
    await revert(deps, app, previous, logPath);
    throw error;
  }
  await publish(deps, app);
  pruneReleases(app.slug, KEPT_RELEASES);
  note(logPath, "deploy: live");
}

export async function ensureServing(deps: DeployDeps, app: AppConfig, logPath: string): Promise<void> {
  note(logPath, "deploy: already built, making sure it is running and published");
  const status = await deps.supervisor.status(app.slug).catch(() => null);
  if (status?.state !== "running") await startApp(deps.supervisor, app, deps.config.startTimeoutMs);
  await publish(deps, app);
}
