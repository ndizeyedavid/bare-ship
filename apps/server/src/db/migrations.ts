import type { DatabaseSync } from "node:sqlite";

const MIGRATIONS: readonly string[] = [
  `
  create table apps (
    slug text primary key,
    repo text not null collate nocase,
    branch text not null,
    port integer not null unique,
    domain text not null unique,
    created_at integer not null,
    unique (repo, branch)
  ) strict;

  create table deploys (
    id integer primary key,
    app_slug text not null references apps (slug) on delete cascade,
    sha text not null,
    status text not null check (status in ('queued', 'building', 'live', 'failed')),
    error text,
    queued_at integer not null,
    finished_at integer
  ) strict;

  create index deploys_by_app on deploys (app_slug, id desc);
  `,
  `
  create table env_vars (
    app_slug text not null references apps (slug) on delete cascade,
    key text not null,
    sealed text not null,
    updated_at integer not null,
    primary key (app_slug, key)
  ) strict;
  `,
  `
  create table settings (
    key text primary key,
    sealed text not null,
    updated_at integer not null
  ) strict;
  `,
];

function currentVersion(db: DatabaseSync): number {
  const row = db.prepare("pragma user_version").get();
  return Number(row?.user_version ?? 0);
}

export function migrate(db: DatabaseSync): number {
  for (let version = currentVersion(db); version < MIGRATIONS.length; version += 1) {
    const sql = MIGRATIONS[version];
    if (sql === undefined) break;
    db.exec("begin");
    try {
      db.exec(sql);
      db.exec(`pragma user_version = ${version + 1}`);
      db.exec("commit");
    } catch (error) {
      db.exec("rollback");
      throw error;
    }
  }
  return currentVersion(db);
}
