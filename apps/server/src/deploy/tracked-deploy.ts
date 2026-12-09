import type { AppConfig } from "../apps/app-store.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import { deploy } from "./deploy.ts";
import type { DeployDeps } from "./go-live.ts";

export async function tracked(deploys: DeployStore, id: number, run: () => Promise<void>): Promise<void> {
  deploys.building(id);
  try {
    await run();
    deploys.live(id);
  } catch (error) {
    deploys.failed(id, error instanceof Error ? error.message : String(error));
    throw error;
  }
}

export function trackedDeploy(deps: DeployDeps, deploys: DeployStore, id: number, app: AppConfig, sha: string): Promise<void> {
  return tracked(deploys, id, () => deploy(deps, app, sha));
}
