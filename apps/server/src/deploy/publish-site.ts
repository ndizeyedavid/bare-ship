import type { AppConfig } from "../apps/app-store.ts";
import type { Config } from "../config.ts";
import { expectsPrefix } from "../frameworks/detect-framework.ts";
import { applySite } from "../nginx/apply-site.ts";
import type { Site } from "../nginx/render-site.ts";
import { currentLink } from "../paths.ts";
import { activeRelease } from "../releases/activate.ts";
import { readManifest } from "../releases/package-manifest.ts";

function keepsPrefix(slug: string): boolean {
  try {
    return expectsPrefix(readManifest(currentLink(slug)));
  } catch {
    return false;
  }
}

export function serverSite(config: Config, apps: AppConfig[]): Site {
  const released = apps.filter((app) => activeRelease(app.slug) !== null);
  const root = released.find((app) => app.domain === config.domain);
  const pathApps = released.filter((app) => app.domain === null).map(({ slug, port }) => ({ slug, port, keepPrefix: keepsPrefix(slug) }));
  return { domain: config.domain, controlPort: config.port, appPort: root?.port ?? null, pathApps };
}

export function publishApp(config: Config, apps: AppConfig[], app: AppConfig): Promise<unknown> {
  const site =
    app.domain === null || app.domain === config.domain
      ? serverSite(config, apps)
      : { domain: app.domain, controlPort: config.port, appPort: app.port };
  return applySite(site, config.nginxBin);
}
