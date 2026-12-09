import type { AppConfig, AppStore } from "../apps/app-store.ts";
import type { RequestBuild } from "../artifacts/request-build.ts";
import type { BuildQueue } from "../builds/build-queue.ts";
import type { Config } from "../config.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import type { EnvStore } from "../env/env-store.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";
import { HttpError } from "./http-error.ts";

export interface AdminDeps {
  apps: AppStore;
  env: EnvStore;
  deploys: DeployStore;
  supervisor: Supervisor;
  queue: BuildQueue;
  config: Config;
  requestBuild?: RequestBuild;
  isNodeRepo?(app: AppConfig): Promise<boolean | null>;
}

export interface SlugParams {
  Params: { slug: string };
}

export function requireApp(deps: AdminDeps, slug: string): AppConfig {
  const app = deps.apps.bySlug(slug);
  if (!app) throw new HttpError(404, `unknown app: ${slug}`);
  return app;
}
