import type { AppConfig } from "../apps/app-store.ts";
import type { BuildQueue } from "../builds/build-queue.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import { deployArtifact } from "./deploy-artifact.ts";
import { deploy } from "./deploy.ts";
import type { DeployDeps } from "./go-live.ts";
import { tracked } from "./tracked-deploy.ts";

export type DeployLauncher = (app: AppConfig, sha: string) => number;
export type ArtifactLauncher = (app: AppConfig, sha: string, archive: string) => number;

export interface LauncherDeps {
  deploy: DeployDeps;
  deploys: DeployStore;
  queue: BuildQueue;
  log(message: string): void;
}

function launch(deps: LauncherDeps, app: AppConfig, sha: string, run: () => Promise<void>): number {
  const label = `${app.slug}@${sha.slice(0, 7)}`;
  const id = deps.deploys.findWaiting(app.slug, sha) ?? deps.deploys.queue(app.slug, sha);
  deps.log(`deploy ${label} queued`);
  deps.queue.enqueue(label, async () => {
    await tracked(deps.deploys, id, run);
    deps.log(`deploy ${label} live`);
  });
  return id;
}

export function createLauncher(deps: LauncherDeps): DeployLauncher {
  return (app, sha) => launch(deps, app, sha, () => deploy(deps.deploy, app, sha));
}

export function createArtifactLauncher(deps: LauncherDeps): ArtifactLauncher {
  return (app, sha, archive) => launch(deps, app, sha, () => deployArtifact(deps.deploy, app, sha, archive));
}
