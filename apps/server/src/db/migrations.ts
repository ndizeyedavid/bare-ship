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
  `
  create table sessions (
    token_hash blob primary key,
    created_at integer not null,
    expires_at integer not null
  ) strict;
  `,
  `
  create table apps_next (
    slug text primary key,
    repo text not null collate nocase,
    branch text not null,
    port integer not null unique,
    domain text unique,
    created_at integer not null,
    unique (repo, branch)
  ) strict;

  insert into apps_next select slug, repo, branch, port, domain, created_at from apps;
  drop table apps;
  alter table apps_next rename to apps;
  `,
  `
  alter table apps add column build_on text not null default 'server' check (build_on in ('server', 'github'));
  `,
  `
  create table deploys_next (
    id integer primary key,
    app_slug text not null references apps (slug) on delete cascade,
    sha text not null,
    status text not null check (status in ('waiting', 'queued', 'building', 'live', 'failed')),
    error text,
    queued_at integer not null,
    finished_at integer
  ) strict;

  insert into deploys_next select id, app_slug, sha, status, error, queued_at, finished_at from deploys;
  drop table deploys;
  alter table deploys_next rename to deploys;
  create index deploys_by_app on deploys (app_slug, id desc);
  `,
];

function currentVersion(db: DatabaseSync): number {
  const row = db.prepare("pragma user_version").get();
  return Number(row?.user_version ?? 0);
}

function applyPending(db: DatabaseSync): void {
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
}

// rebuilding a table with foreign keys on would cascade its children into the void
export function migrate(db: DatabaseSync): number {
  db.exec("pragma foreign_keys = off");
  try {
    applyPending(db);
  } finally {
    db.exec("pragma foreign_keys = on");
  }
  return currentVersion(db);
}
