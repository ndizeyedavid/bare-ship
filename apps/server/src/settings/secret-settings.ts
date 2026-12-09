import type { DatabaseSync } from "node:sqlite";
import { seal, unseal } from "../env/secret-box.ts";

const context = (key: string) => `settings:${key}`;

export class SecretSettings {
  private readonly db: DatabaseSync;
  private readonly masterKey: Buffer;

  constructor(db: DatabaseSync, masterKey: Buffer) {
    this.db = db;
    this.masterKey = masterKey;
  }

  get(key: string): string | null {
    const row = this.db.prepare("select sealed from settings where key = ?").get(key);
    return row ? unseal(this.masterKey, context(key), String(row.sealed)) : null;
  }

  set(key: string, value: string): void {
    this.db
      .prepare(
        `insert into settings (key, sealed, updated_at) values (?, ?, ?)
         on conflict (key) do update set sealed = excluded.sealed, updated_at = excluded.updated_at`,
      )
      .run(key, seal(this.masterKey, context(key), value), Date.now());
  }

  delete(key: string): boolean {
    return this.db.prepare("delete from settings where key = ?").run(key).changes > 0;
  }
}
