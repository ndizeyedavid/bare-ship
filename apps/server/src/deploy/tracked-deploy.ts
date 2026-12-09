import type { AppConfig } from "../apps/app-store.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import { type DeployDeps, deploy } from "./deploy.ts";

export async function trackedDeploy(
  deps: DeployDeps,
  deploys: DeployStore,
  id: number,
  app: AppConfig,
  sha: string,
): Promise<void> {
  deploys.building(id);
  try {
    await deploy(deps, app, sha);
    deploys.live(id);
  } catch (error) {
    deploys.failed(id, error instanceof Error ? error.message : String(error));
    throw error;
  }
}
