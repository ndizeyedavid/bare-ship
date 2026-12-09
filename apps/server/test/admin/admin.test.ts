import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import { buildAdminServer } from "../../src/admin/admin-server.ts";
import { AppStore } from "../../src/apps/app-store.ts";
import { BuildQueue } from "../../src/builds/build-queue.ts";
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

function admin() {
  const db = openDatabase(IN_MEMORY);
  const env = new EnvStore(db, loadMasterKey(join(process.env.BARE_SHIP_HOME as string, "master.key")));
  return buildAdminServer({
    apps: new AppStore(db),
    env,
    deploys: new DeployStore(db),
    supervisor: idleSupervisor,
    queue: new BuildQueue(() => undefined),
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
