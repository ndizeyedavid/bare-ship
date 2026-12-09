import type { AppConfig } from "../apps/app-store.ts";
import type { BuildQueue } from "../builds/build-queue.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import type { DeployDeps } from "./deploy.ts";
import { trackedDeploy } from "./tracked-deploy.ts";

export type DeployLauncher = (app: AppConfig, sha: string) => number;

export interface LauncherDeps {
  deploy: DeployDeps;
  deploys: DeployStore;
  queue: BuildQueue;
  log(message: string): void;
}

export function createLauncher(deps: LauncherDeps): DeployLauncher {
  return (app, sha) => {
    const label = `${app.slug}@${sha.slice(0, 7)}`;
    const id = deps.deploys.queue(app.slug, sha);
    deps.log(`deploy ${label} queued`);
    deps.queue.enqueue(label, async () => {
      await trackedDeploy(deps.deploy, deps.deploys, id, app, sha);
      deps.log(`deploy ${label} live`);
    });
    return id;
  };
}
