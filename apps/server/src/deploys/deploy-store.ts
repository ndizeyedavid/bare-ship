import type { DatabaseSync } from "node:sqlite";

export type DeployStatus = "waiting" | "queued" | "building" | "live" | "failed";

export interface DeployRecord {
  id: number;
  appSlug: string;
  sha: string;
  status: DeployStatus;
  error: string | null;
  queuedAt: number;
  finishedAt: number | null;
}

const MAX_ERROR_LENGTH = 500;
const SELECT = `select id, app_slug as appSlug, sha, status, error, queued_at as queuedAt,
  finished_at as finishedAt from deploys`;

export class DeployStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  queue(appSlug: string, sha: string): number {
    const result = this.db
      .prepare("insert into deploys (app_slug, sha, status, queued_at) values (?, ?, 'queued', ?)")
      .run(appSlug, sha, Date.now());
    return Number(result.lastInsertRowid);
  }

  waitFor(appSlug: string, sha: string): number {
    const known = this.findWaiting(appSlug, sha);
    if (known !== null) return known;
    this.db
      .prepare("update deploys set status = 'failed', error = ?, finished_at = ? where app_slug = ? and status = 'waiting'")
      .run("replaced by a newer build", Date.now(), appSlug);
    const result = this.db
      .prepare("insert into deploys (app_slug, sha, status, queued_at) values (?, ?, 'waiting', ?)")
      .run(appSlug, sha, Date.now());
    return Number(result.lastInsertRowid);
  }

  findWaiting(appSlug: string, sha: string): number | null {
    const row = this.db.prepare("select id from deploys where app_slug = ? and sha = ? and status = 'waiting'").get(appSlug, sha);
    return row ? Number(row.id) : null;
  }

  expireWaiting(maxAgeMs: number, reason: string, now: number = Date.now()): number {
    const result = this.db
      .prepare("update deploys set status = 'failed', error = ?, finished_at = ? where status = 'waiting' and queued_at < ?")
      .run(reason, now, now - maxAgeMs);
    return Number(result.changes);
  }

  building(id: number): void {
    this.db.prepare("update deploys set status = 'building' where id = ?").run(id);
  }

  live(id: number): void {
    this.db.prepare("update deploys set status = 'live', finished_at = ? where id = ?").run(Date.now(), id);
  }

  failed(id: number, error: string): void {
    this.db
      .prepare("update deploys set status = 'failed', error = ?, finished_at = ? where id = ?")
      .run(error.slice(0, MAX_ERROR_LENGTH), Date.now(), id);
  }

  failUnfinished(reason: string): number {
    const result = this.db
      .prepare("update deploys set status = 'failed', error = ?, finished_at = ? where status in ('queued', 'building')")
      .run(reason, Date.now());
    return Number(result.changes);
  }

  liveShas(appSlug: string): string[] {
    const rows = this.db
      .prepare("select sha, max(id) as newest from deploys where app_slug = ? and status = 'live' group by sha order by newest desc")
      .all(appSlug);
    return rows.map((row) => String(row.sha));
  }

  latest(appSlug: string, limit: number): DeployRecord[] {
    const rows = this.db.prepare(`${SELECT} where app_slug = ? order by id desc limit ?`).all(appSlug, limit);
    return rows as unknown as DeployRecord[];
  }
}
