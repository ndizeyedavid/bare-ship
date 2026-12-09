import type { SecretSettings } from "../settings/secret-settings.ts";

export interface GitHubApp {
  id: number;
  slug: string;
  htmlUrl: string;
  webhookSecret: string;
  pem: string;
}

const SETTING = "github_app";
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

export function toGitHubApp(raw: unknown): GitHubApp | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as Record<string, unknown>;
  const slug = text(source.slug);
  const htmlUrl = text(source.html_url ?? source.htmlUrl);
  const webhookSecret = text(source.webhook_secret ?? source.webhookSecret);
  const pem = text(source.pem);

  if (typeof source.id !== "number" || !Number.isInteger(source.id)) return null;
  if (!slug || !SLUG_PATTERN.test(slug) || !webhookSecret || !pem?.includes("PRIVATE KEY")) return null;
  if (!htmlUrl?.startsWith("https://github.com/")) return null;
  return { id: source.id, slug, htmlUrl, webhookSecret, pem };
}

export class GitHubAppStore {
  private readonly settings: SecretSettings;
  private cached: GitHubApp | null | undefined;

  constructor(settings: SecretSettings) {
    this.settings = settings;
  }

  load(): GitHubApp | null {
    if (this.cached === undefined) {
      const stored = this.settings.get(SETTING);
      this.cached = stored === null ? null : toGitHubApp(JSON.parse(stored));
    }
    return this.cached;
  }

  save(app: GitHubApp): void {
    this.settings.set(SETTING, JSON.stringify(app));
    this.cached = app;
  }

  forget(): boolean {
    this.cached = null;
    return this.settings.delete(SETTING);
  }
}
