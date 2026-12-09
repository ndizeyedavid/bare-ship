import { rmSync } from "node:fs";
import type { AppConfig, AppStore } from "../apps/app-store.ts";
import type { Config } from "../config.ts";
import { applySite, removeSite } from "../nginx/apply-site.ts";
import { appDir } from "../paths.ts";
import { assertSlug } from "../supervisor/app-spec.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";
import { serverSite } from "./publish-site.ts";

export async function removeApp(config: Config, supervisor: Supervisor, apps: AppStore, app: AppConfig): Promise<void> {
  assertSlug(app.slug);
  await supervisor.stop(app.slug).catch(() => undefined);
  const remaining = apps.all().filter((other) => other.slug !== app.slug);
  if (app.domain === null || app.domain === config.domain) {
    await applySite(serverSite(config, remaining), config.nginxBin);
  } else {
    await removeSite(app.domain, config.nginxBin);
  }
  apps.remove(app.slug);
  rmSync(appDir(app.slug), { recursive: true, force: true });
}
