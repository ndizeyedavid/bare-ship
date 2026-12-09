import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type AppConfig, AppStore, InvalidAppError } from "../../src/apps/app-store.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { migrate } from "../../src/db/migrations.ts";
import { DeployStore } from "../../src/deploys/deploy-store.ts";

const APP: AppConfig = { slug: "hello", repo: "Owner/Hello", branch: "main", port: 4701, domain: "hello.example.com" };
const SHA = "b".repeat(40);

test("migrations run once and data survives reopening", () => {
  const path = join(mkdtempSync(join(tmpdir(), "bare-ship-db-")), "db.sqlite");
  const first = openDatabase(path);
  new AppStore(first).save(APP);
  first.close();

  const second = openDatabase(path);
  assert.equal(migrate(second), migrate(second));
  assert.deepEqual(new AppStore(second).all(), [APP]);
  second.close();
});

test("apps are found by repo without regard to case, and by domain", () => {
  const apps = new AppStore(openDatabase(IN_MEMORY));
  apps.save(APP);
  assert.deepEqual(apps.find("owner/hello", "main"), APP);
  assert.equal(apps.find("owner/hello", "dev"), undefined);
  assert.deepEqual(apps.byDomain("hello.example.com"), APP);
  assert.equal(apps.bySlug("nope"), undefined);
});

test("saving again updates the app, and unsafe or clashing values are refused", () => {
  const apps = new AppStore(openDatabase(IN_MEMORY));
  apps.save(APP);
  apps.save({ ...APP, branch: "release" });
  assert.equal(apps.bySlug("hello")?.branch, "release");

  assert.throws(() => apps.save({ ...APP, slug: "../x" }), InvalidAppError);
  assert.throws(() => apps.save({ ...APP, domain: "x.com; drop" }), InvalidAppError);
  assert.throws(() => apps.save({ ...APP, slug: "other", repo: "owner/other", domain: "other.example.com" }), /port \d+ is already used by hello/);
  assert.throws(() => apps.save({ ...APP, slug: "other", repo: "owner/other", port: APP.port + 1 }), /domain .* is already used by hello/);
  assert.equal(apps.all().length, 1);
});

test("a deploy moves from queued to live or failed", () => {
  const db = openDatabase(IN_MEMORY);
  new AppStore(db).save(APP);
  const deploys = new DeployStore(db);

  const first = deploys.queue("hello", SHA);
  deploys.building(first);
  deploys.live(first);
  const second = deploys.queue("hello", SHA);
  deploys.failed(second, "npm ci failed");
  const third = deploys.queue("hello", SHA);

  assert.equal(deploys.failUnfinished("restarted"), 1);
  const [newest, middle, oldest] = deploys.latest("hello", 10);
  assert.deepEqual([newest?.id, newest?.status, newest?.error], [third, "failed", "restarted"]);
  assert.deepEqual([middle?.status, middle?.error], ["failed", "npm ci failed"]);
  assert.equal(oldest?.status, "live");
  assert.ok(oldest?.finishedAt);
});

test("removing an app removes its deploys", () => {
  const db = openDatabase(IN_MEMORY);
  const apps = new AppStore(db);
  apps.save(APP);
  const deploys = new DeployStore(db);
  deploys.queue("hello", SHA);
  assert.equal(apps.remove("hello"), true);
  assert.deepEqual(deploys.latest("hello", 10), []);
});

test("several apps can go without a domain", () => {
  const apps = new AppStore(openDatabase(IN_MEMORY));
  apps.save({ ...APP, domain: null });
  apps.save({ ...APP, slug: "other", repo: "owner/other", port: APP.port + 1, domain: null });
  assert.deepEqual(apps.all().map((app) => app.domain), [null, null]);
});
