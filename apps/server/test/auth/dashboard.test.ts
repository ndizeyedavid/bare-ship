import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildServer } from "../../src/api/server.ts";
import { AppStore } from "../../src/apps/app-store.ts";
import { OneTimeTokens } from "../../src/auth/one-time-tokens.ts";
import { SessionStore } from "../../src/auth/session-store.ts";
import { BuildQueue } from "../../src/builds/build-queue.ts";
import { loadConfig } from "../../src/config.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { DeployStore } from "../../src/deploys/deploy-store.ts";
import { EnvStore } from "../../src/env/env-store.ts";
import { loadMasterKey } from "../../src/env/secret-box.ts";
import { GitHubAppStore } from "../../src/github/github-app-store.ts";
import { GitHubClient } from "../../src/github/github-client.ts";
import { SetupSessions } from "../../src/github/setup-sessions.ts";
import { SecretSettings } from "../../src/settings/secret-settings.ts";
import { type Supervisor, UnknownAppError } from "../../src/supervisor/supervisor.ts";

const APP = { slug: "web", repo: "owner/web", branch: "main", port: 4701, domain: "web.example.com" };
const INTENT = { "x-bare-ship-request": "1" };
const never = async (slug: string) => Promise.reject(new UnknownAppError(slug));
const supervisor: Supervisor = { start: (spec) => never(spec.slug), stop: never, restart: never, status: never, logs: async function* () {} };

function dashboard(withBuild: boolean) {
  const home = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
  process.env.BARE_SHIP_HOME = home;
  const webDir = join(home, "web");
  if (withBuild) {
    mkdirSync(join(webDir, "assets"), { recursive: true });
    writeFileSync(join(webDir, "index.html"), "<!doctype html><title>bare-ship</title>");
    writeFileSync(join(webDir, "assets", "app-abc.js"), "console.log(1)");
  }
  const db = openDatabase(IN_MEMORY);
  const key = loadMasterKey();
  const apps = new AppStore(db);
  const queue = new BuildQueue(() => undefined);
  const config = loadConfig({ BARE_SHIP_DOMAIN: "platform.example.com", BARE_SHIP_NGINX_BIN: "/bin/true" });
  const auth = { sessions: new SessionStore(db), loginLinks: new OneTimeTokens(60_000) };
  const github = {
    publicUrl: config.publicUrl,
    store: new GitHubAppStore(new SecretSettings(db, key)),
    client: new GitHubClient("http://127.0.0.1:1"),
    sessions: new SetupSessions(),
    launch: () => 1,
    sourceToken: async () => null,
  };
  const admin = { apps, env: new EnvStore(db, key), deploys: new DeployStore(db), supervisor, queue, config };
  const server = buildServer({ secret: () => null, registry: apps, queue, onPush: () => 1, dashboard: { auth, admin, github, webDir } });
  return { server, auth };
}

async function logIn(server: ReturnType<typeof dashboard>["server"], token: string): Promise<string> {
  const response = await server.inject(`/_bare_ship/login?token=${token}`);
  assert.equal(response.statusCode, 302);
  return String(response.headers["set-cookie"]).split(";")[0] ?? "";
}

test("the api is closed without a session, and a login link opens it once", async () => {
  const { server, auth } = dashboard(false);
  assert.equal((await server.inject("/_bare_ship/api/apps")).statusCode, 401);
  assert.deepEqual((await server.inject("/_bare_ship/api/session")).json(), { authenticated: false });
  assert.equal((await server.inject("/_bare_ship/login?token=guess")).statusCode, 403);

  const link = auth.loginLinks.issue();
  const cookie = await logIn(server, link);
  assert.match(cookie, /^bare_ship_session=.{40,}$/);
  assert.equal((await server.inject(`/_bare_ship/login?token=${link}`)).statusCode, 403);
  assert.equal((await server.inject({ url: "/_bare_ship/api/apps", headers: { cookie } })).statusCode, 200);
  assert.equal((await server.inject({ url: "/_bare_ship/api/apps", headers: { cookie: "bare_ship_session=forged" } })).statusCode, 401);
});

test("changes need the intent header as well as the session, and logout ends it", async () => {
  const { server, auth } = dashboard(false);
  const cookie = await logIn(server, auth.loginLinks.issue());
  const add = (headers: Record<string, string>) => server.inject({ method: "POST", url: "/_bare_ship/api/apps", payload: APP, headers });

  assert.equal((await add({ cookie })).statusCode, 403);
  assert.equal((await add({ cookie, ...INTENT })).statusCode, 200);
  const overview = (await server.inject({ url: "/_bare_ship/api/overview", headers: { cookie } })).json();
  assert.deepEqual([overview.domain, overview.queued], ["platform.example.com", 0]);

  await server.inject({ method: "POST", url: "/_bare_ship/api/logout", headers: { cookie } });
  assert.equal((await server.inject({ url: "/_bare_ship/api/apps", headers: { cookie } })).statusCode, 401);
});

test("the dashboard files are served from memory, and nothing outside them", async () => {
  const built = dashboard(true).server;
  assert.match((await built.inject("/_bare_ship/")).body, /<title>bare-ship<\/title>/);
  const asset = await built.inject("/_bare_ship/assets/app-abc.js");
  assert.deepEqual([asset.statusCode, asset.headers["content-type"]], [200, "text/javascript; charset=utf-8"]);
  assert.equal((await built.inject("/_bare_ship/assets/..%2Findex.html")).statusCode, 404);
  assert.equal((await built.inject("/_bare_ship/assets/missing.js")).statusCode, 404);
  assert.equal((await dashboard(false).server.inject("/_bare_ship/")).statusCode, 503);
});
