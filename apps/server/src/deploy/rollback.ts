import { existsSync } from "node:fs";
import type { AppConfig } from "../apps/app-store.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import { releaseDir } from "../paths.ts";
import { activateRelease, activeRelease } from "../releases/activate.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";
import { startApp } from "./start-app.ts";

export class NoRollbackTargetError extends Error {
  constructor(slug: string) {
    super(`no earlier live release of ${slug} is still on disk`);
    this.name = "NoRollbackTargetError";
  }
}

export async function rollback(supervisor: Supervisor, deploys: DeployStore, app: AppConfig): Promise<string> {
  const active = activeRelease(app.slug);
  const target = deploys.liveShas(app.slug).find((sha) => sha !== active && existsSync(releaseDir(app.slug, sha)));
  if (target === undefined) throw new NoRollbackTargetError(app.slug);

  const id = deploys.queue(app.slug, target);
  activateRelease(app.slug, target);
  try {
    await startApp(supervisor, app);
    deploys.live(id);
    return target;
  } catch (error) {
    if (active !== null) {
      activateRelease(app.slug, active);
      await startApp(supervisor, app).catch(() => undefined);
    }
    deploys.failed(id, error instanceof Error ? error.message : String(error));
    throw error;
  }
}
