import { chmodSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dbPath } from "../paths.ts";
import { migrate } from "./migrations.ts";

export const IN_MEMORY = ":memory:";

export function openDatabase(path: string = dbPath()): DatabaseSync {
  if (path !== IN_MEMORY) mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  if (path !== IN_MEMORY) chmodSync(path, 0o600);
  db.exec("pragma journal_mode = wal");
  db.exec("pragma synchronous = normal");
  db.exec("pragma foreign_keys = on");
  db.exec("pragma busy_timeout = 5000");
  migrate(db);
  return db;
}
