import assert from "node:assert/strict";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AppStore } from "../../src/apps/app-store.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { InvalidEnvError } from "../../src/env/env-rules.ts";
import { EnvStore } from "../../src/env/env-store.ts";
import { loadMasterKey, seal, unseal } from "../../src/env/secret-box.ts";

const keyFile = () => join(mkdtempSync(join(tmpdir(), "bare-ship-key-")), "master.key");

function stores() {
  const db = openDatabase(IN_MEMORY);
  new AppStore(db).save({ slug: "web", repo: "owner/web", branch: "main", port: 4701, domain: "web.example.com" });
  new AppStore(db).save({ slug: "api", repo: "owner/api", branch: "main", port: 4702, domain: "api.example.com" });
  return { db, env: new EnvStore(db, loadMasterKey(keyFile())) };
}

test("the master key is created once, private, and reused", () => {
  const path = keyFile();
  const first = loadMasterKey(path);
  assert.equal(first.length, 32);
  assert.deepEqual(loadMasterKey(path), first);
  if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o777, 0o600);
});

test("sealed values open only with the same key and context", () => {
  const key = loadMasterKey(keyFile());
  const sealed = seal(key, "web:TOKEN", "s3cret");
  assert.equal(unseal(key, "web:TOKEN", sealed), "s3cret");
  assert.notEqual(seal(key, "web:TOKEN", "s3cret"), sealed);
  assert.throws(() => unseal(key, "api:TOKEN", sealed));
  assert.throws(() => unseal(loadMasterKey(keyFile()), "web:TOKEN", sealed));
  assert.throws(() => unseal(key, "web:TOKEN", `${sealed.slice(0, -4)}AAAA`));
});

test("values are stored encrypted and resolved per app", () => {
  const { db, env } = stores();
  env.set("web", "DATABASE_URL", "mysql://user:hunter2@db/web");
  env.set("web", "EMPTY", "");
  env.set("api", "DATABASE_URL", "mysql://other");

  assert.deepEqual(env.keys("web"), ["DATABASE_URL", "EMPTY"]);
  assert.deepEqual(env.resolve("web"), { DATABASE_URL: "mysql://user:hunter2@db/web", EMPTY: "" });
  assert.deepEqual(env.resolve("api"), { DATABASE_URL: "mysql://other" });

  const raw = JSON.stringify(db.prepare("select * from env_vars").all());
  assert.equal(raw.includes("hunter2"), false);
});

test("a sealed value moved to another app or key cannot be read", () => {
  const { db, env } = stores();
  env.set("web", "TOKEN", "abc");
  db.prepare("update env_vars set app_slug = 'api' where key = 'TOKEN'").run();
  assert.throws(() => env.resolve("api"));
});

test("platform-owned and malformed keys are refused, and unset removes", () => {
  const { env } = stores();
  assert.throws(() => env.set("web", "PORT", "1"), InvalidEnvError);
  assert.throws(() => env.set("web", "path", "/x"), InvalidEnvError);
  assert.throws(() => env.set("web", "BAD KEY", "x"), InvalidEnvError);
  assert.throws(() => env.set("web", "OK", "a\0b"), InvalidEnvError);
  env.set("web", "OK", "1");
  assert.equal(env.unset("web", "OK"), true);
  assert.equal(env.unset("web", "OK"), false);
  assert.deepEqual(env.keys("web"), []);
});
