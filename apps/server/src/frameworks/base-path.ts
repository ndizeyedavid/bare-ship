import type { AppConfig } from "../apps/app-store.ts";

export function basePathFor(app: AppConfig): string | null {
  return app.domain === null ? `/${app.slug}` : null;
}

export function basePathEnv(basePath: string | null): Record<string, string> {
  if (basePath === null) return {};
  return { BASE_PATH: basePath, PUBLIC_URL: basePath, NUXT_APP_BASE_URL: `${basePath}/` };
}
