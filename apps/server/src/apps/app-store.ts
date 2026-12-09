import type { DatabaseSync } from "node:sqlite";
import { SLUG_PATTERN } from "../supervisor/app-spec.ts";
import { isBranch, isDomain, isPort, isRepo } from "../validation.ts";

export interface AppConfig {
  slug: string;
  repo: string;
  branch: string;
  port: number;
  domain: string;
}

export class InvalidAppError extends Error {
  constructor() {
    super("invalid app: check slug, repo, branch, port and domain");
    this.name = "InvalidAppError";
  }
}

const COLUMNS = "slug, repo, branch, port, domain";

function toAppConfig(raw: unknown): AppConfig | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { slug, repo, branch, port, domain } = raw as Record<string, unknown>;
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) return null;
  if (!isRepo(repo) || !isBranch(branch) || !isPort(port) || !isDomain(domain)) return null;
  return { slug, repo, branch, port, domain };
}

function present(app: AppConfig | null): app is AppConfig {
  return app !== null;
}

export class AppStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  all(): AppConfig[] {
    return this.db.prepare(`select ${COLUMNS} from apps order by slug`).all().map(toAppConfig).filter(present);
  }

  find(repo: string, branch: string): AppConfig | undefined {
    return this.one(`select ${COLUMNS} from apps where repo = ? and branch = ?`, repo, branch);
  }

  byDomain(domain: string): AppConfig | undefined {
    return this.one(`select ${COLUMNS} from apps where domain = ?`, domain);
  }

  bySlug(slug: string): AppConfig | undefined {
    return this.one(`select ${COLUMNS} from apps where slug = ?`, slug);
  }

  save(candidate: AppConfig): AppConfig {
    const app = toAppConfig(candidate);
    if (!app) throw new InvalidAppError();
    this.db
      .prepare(
        `insert into apps (${COLUMNS}, created_at) values (?, ?, ?, ?, ?, ?)
         on conflict (slug) do update set repo = excluded.repo, branch = excluded.branch,
           port = excluded.port, domain = excluded.domain`,
      )
      .run(app.slug, app.repo, app.branch, app.port, app.domain, Date.now());
    return app;
  }

  remove(slug: string): boolean {
    return this.db.prepare("delete from apps where slug = ?").run(slug).changes > 0;
  }

  private one(sql: string, ...params: string[]): AppConfig | undefined {
    return toAppConfig(this.db.prepare(sql).get(...params)) ?? undefined;
  }
}
