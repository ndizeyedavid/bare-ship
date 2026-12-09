import { readFileSync } from "node:fs";
import { appRegistryPath } from "../paths.ts";
import { SLUG_PATTERN } from "../supervisor/app-spec.ts";
import { isBranch, isDomain, isPort, isRepo } from "../validation.ts";

export interface AppConfig {
  slug: string;
  repo: string;
  branch: string;
  port: number;
  domain: string;
}

function toAppConfig(raw: unknown): AppConfig | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { slug, repo, branch, port, domain } = raw as Record<string, unknown>;
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) return null;
  if (!isRepo(repo) || !isBranch(branch) || !isPort(port) || !isDomain(domain)) return null;
  return { slug, repo, branch, port, domain };
}

export class AppRegistry {
  private readonly apps: AppConfig[];

  constructor(apps: AppConfig[]) {
    this.apps = apps;
  }

  static load(): AppRegistry {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(appRegistryPath(), "utf8"));
    } catch {
      return new AppRegistry([]);
    }
    const entries = Array.isArray(raw) ? raw : [];
    return new AppRegistry(entries.map(toAppConfig).filter((app) => app !== null));
  }

  all(): readonly AppConfig[] {
    return this.apps;
  }

  find(repo: string, branch: string): AppConfig | undefined {
    const wanted = repo.toLowerCase();
    return this.apps.find((app) => app.repo.toLowerCase() === wanted && app.branch === branch);
  }

  byDomain(domain: string): AppConfig | undefined {
    return this.apps.find((app) => app.domain === domain);
  }
}
