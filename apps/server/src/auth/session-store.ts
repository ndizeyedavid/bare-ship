import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

export class SessionStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  create(nowMs: number = Date.now()): string {
    this.db.prepare("delete from sessions where expires_at <= ?").run(nowMs);
    const token = randomBytes(32).toString("base64url");
    this.db
      .prepare("insert into sessions (token_hash, created_at, expires_at) values (?, ?, ?)")
      .run(sha256(token), nowMs, nowMs + SESSION_LIFETIME_MS);
    return token;
  }

  isValid(token: string | undefined, nowMs: number = Date.now()): boolean {
    if (!token) return false;
    const row = this.db.prepare("select 1 as found from sessions where token_hash = ? and expires_at > ?").get(sha256(token), nowMs);
    return row !== undefined;
  }

  revoke(token: string): void {
    this.db.prepare("delete from sessions where token_hash = ?").run(sha256(token));
  }
}
