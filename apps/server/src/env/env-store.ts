import type { DatabaseSync } from "node:sqlite";
import { assertEnvKey, assertEnvValue } from "./env-rules.ts";
import { seal, unseal } from "./secret-box.ts";

function context(appSlug: string, key: string): string {
  return `${appSlug}:${key}`;
}

export class EnvStore {
  private readonly db: DatabaseSync;
  private readonly masterKey: Buffer;

  constructor(db: DatabaseSync, masterKey: Buffer) {
    this.db = db;
    this.masterKey = masterKey;
  }

  set(appSlug: string, key: string, value: string): void {
    assertEnvKey(key);
    assertEnvValue(value);
    this.db
      .prepare(
        `insert into env_vars (app_slug, key, sealed, updated_at) values (?, ?, ?, ?)
         on conflict (app_slug, key) do update set sealed = excluded.sealed, updated_at = excluded.updated_at`,
      )
      .run(appSlug, key, seal(this.masterKey, context(appSlug, key), value), Date.now());
  }

  unset(appSlug: string, key: string): boolean {
    return this.db.prepare("delete from env_vars where app_slug = ? and key = ?").run(appSlug, key).changes > 0;
  }

  keys(appSlug: string): string[] {
    const rows = this.db.prepare("select key from env_vars where app_slug = ? order by key").all(appSlug);
    return rows.map((row) => String(row.key));
  }

  resolve(appSlug: string): Record<string, string> {
    const rows = this.db.prepare("select key, sealed from env_vars where app_slug = ?").all(appSlug);
    const env: Record<string, string> = {};
    for (const row of rows) {
      const key = String(row.key);
      env[key] = unseal(this.masterKey, context(appSlug, key), String(row.sealed));
    }
    return env;
  }
}
