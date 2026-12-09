import type { AppConfig } from "../apps/app-store.ts";
import type { Config } from "../config.ts";
import { applySite } from "../nginx/apply-site.ts";
import type { Site } from "../nginx/render-site.ts";
import { activeRelease } from "../releases/activate.ts";

export function sharesServerDomain(config: Config, app: AppConfig): boolean {
  return app.domain === null || app.domain === config.domain;
}

export function serverSite(config: Config, apps: AppConfig[]): Site {
  const released = apps.filter((app) => activeRelease(app.slug) !== null);
  const root = released.find((app) => app.domain === config.domain);
  const pathApps = released.filter((app) => app.domain === null).map(({ slug, port }) => ({ slug, port }));
  return { domain: config.domain, controlPort: config.port, appPort: root?.port ?? null, pathApps };
}

export function publishApp(config: Config, apps: AppConfig[], app: AppConfig): Promise<unknown> {
  const site =
    app.domain === null || app.domain === config.domain
      ? serverSite(config, apps)
      : { domain: app.domain, controlPort: config.port, appPort: app.port };
  return applySite(site, config.nginxBin);
}
