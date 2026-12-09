import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import type { AdminDeps } from "../../src/admin/admin-deps.ts";
import { buildAdminServer } from "../../src/admin/admin-server.ts";
import { AppStore } from "../../src/apps/app-store.ts";
import { BuildQueue } from "../../src/builds/build-queue.ts";
import { loadConfig } from "../../src/config.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { DeployStore } from "../../src/deploys/deploy-store.ts";
import { EnvStore } from "../../src/env/env-store.ts";
import { loadMasterKey } from "../../src/env/secret-box.ts";
import { type Supervisor, UnknownAppError } from "../../src/supervisor/supervisor.ts";

const APP = { slug: "web", repo: "owner/web", branch: "main", port: 4701, domain: "web.example.com" };

const idleSupervisor: Supervisor = {
  start: async (spec) => Promise.reject(new UnknownAppError(spec.slug)),
  stop: async (slug) => Promise.reject(new UnknownAppError(slug)),
  restart: async (slug) => Promise.reject(new UnknownAppError(slug)),
  status: async (slug) => Promise.reject(new UnknownAppError(slug)),
  logs: async function* () {},
};

function admin(extra: Partial<AdminDeps> = {}) {
  const db = openDatabase(IN_MEMORY);
  const env = new EnvStore(db, loadMasterKey(join(process.env.BARE_SHIP_HOME as string, "master.key")));
  return buildAdminServer({
    apps: new AppStore(db),
    env,
    deploys: new DeployStore(db),
    supervisor: idleSupervisor,
    queue: new BuildQueue(() => undefined),
    config: loadConfig({ BARE_SHIP_DOMAIN: "platform.example.com", BARE_SHIP_NGINX_BIN: "/bin/true" }),
    ...extra,
  });
}

before(() => {
  process.env.BARE_SHIP_HOME = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
});

test("apps can be added and listed, and bad ones are refused", async () => {
  const server = admin();
  assert.equal((await server.inject({ method: "POST", url: "/apps", payload: APP })).statusCode, 200);
  const bad = await server.inject({ method: "POST", url: "/apps", payload: { ...APP, slug: "x", repo: "a/b;c" } });
  assert.equal(bad.statusCode, 400);

  const listed = (await server.inject({ method: "GET", url: "/apps" })).json();
  assert.equal(listed.length, 1);
  assert.deepEqual([listed[0].slug, listed[0].state, listed[0].release], ["web", "never started", null]);
});

test("env vars are set, listed by name only, and removed", async () => {
  const server = admin();
  await server.inject({ method: "POST", url: "/apps", payload: APP });

  const set = await server.inject({ method: "PUT", url: "/apps/web/env", payload: { vars: { TOKEN: "abc", MODE: "x" } } });
  assert.deepEqual(set.json(), { keys: ["MODE", "TOKEN"], restarted: false });
  const listed = await server.inject({ method: "GET", url: "/apps/web/env" });
  assert.equal(listed.body.includes("abc"), false);

  const reserved = await server.inject({ method: "PUT", url: "/apps/web/env", payload: { vars: { PORT: "1", FINE: "y" } } });
  assert.equal(reserved.statusCode, 400);
  const removed = await server.inject({ method: "DELETE", url: "/apps/web/env", payload: { keys: ["TOKEN", "NOPE"] } });
  assert.deepEqual(removed.json(), { keys: ["MODE"], removed: ["TOKEN"], restarted: false });
});

test("unknown apps and apps without a release get clear errors", async () => {
  const server = admin();
  await server.inject({ method: "POST", url: "/apps", payload: APP });
  assert.equal((await server.inject({ method: "GET", url: "/apps/ghost/env" })).statusCode, 404);
  assert.equal((await server.inject({ method: "POST", url: "/apps/web/restart" })).statusCode, 409);
  assert.equal((await server.inject({ method: "POST", url: "/apps/web/rollback" })).statusCode, 400);
});

test("a taken or missing port is replaced with a free one, and the app is told why", async () => {
  const server = admin();
  await server.inject({ method: "POST", url: "/apps", payload: APP });
  const clash = (await server.inject({ method: "POST", url: "/apps", payload: { slug: "api", repo: "owner/api", branch: "main", port: APP.port } })).json();
  assert.notEqual(clash.port, APP.port);
  assert.match(clash.notes[0], /port 4701 is used by web, so port \d+ is used instead/);
  assert.equal(clash.domain, null);
  assert.match(clash.url, /\/api\/$/);

  const unasked = (await server.inject({ method: "POST", url: "/apps", payload: { slug: "jobs", repo: "owner/jobs", branch: "main" } })).json();
  assert.deepEqual(unasked.notes, []);
  assert.equal(new Set([APP.port, clash.port, unasked.port]).size, 3);
});

test("adding a repository without a package.json warns that it will not deploy", async () => {
  const server = admin({ isNodeRepo: async () => false });
  const added = (await server.inject({ method: "POST", url: "/apps", payload: { slug: "api", repo: "owner/flask-api", branch: "main" } })).json();
  assert.match(added.notes[0], /owner\/flask-api has no package\.json on main/);
});
