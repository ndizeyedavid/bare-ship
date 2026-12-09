import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import fastify from "fastify";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { loadMasterKey } from "../../src/env/secret-box.ts";
import { createAppJwt } from "../../src/github/app-jwt.ts";
import { type GitHubApp, GitHubAppStore } from "../../src/github/github-app-store.ts";
import { GitHubClient } from "../../src/github/github-client.ts";
import { ensureHookUrl } from "../../src/github/hook-url.ts";
import { tokenForRepo } from "../../src/github/installation-token.ts";
import { headSha } from "../../src/github/repositories.ts";
import { connectPage } from "../../src/github/setup-pages.ts";
import { registerSetupRoutes } from "../../src/github/setup-routes.ts";
import { dispatchWorkflow } from "../../src/github/workflow-dispatch.ts";
import { SetupSessions } from "../../src/github/setup-sessions.ts";
import { SecretSettings } from "../../src/settings/secret-settings.ts";
import { fakeGitHub } from "./fake-github.ts";

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const APP: GitHubApp = { id: 42, slug: "bare-ship-abc123", htmlUrl: "https://github.com/apps/bare-ship-abc123", webhookSecret: "hook-secret", pem };
const SHA = "c".repeat(40);

function appStore() {
  const db = openDatabase(IN_MEMORY);
  const key = loadMasterKey(join(mkdtempSync(join(tmpdir(), "bare-ship-key-")), "master.key"));
  return { db, store: new GitHubAppStore(new SecretSettings(db, key)) };
}

test("the app token is a short-lived RS256 JWT GitHub can verify", () => {
  const now = Date.UTC(2026, 11, 9);
  const [header, claims, signature] = createAppJwt(42, pem, now).split(".");
  assert.ok(header && claims && signature);
  const decoded = JSON.parse(Buffer.from(claims, "base64url").toString());
  assert.deepEqual([decoded.iss, decoded.exp - decoded.iat], ["42", 600]);
  const verified = createVerify("RSA-SHA256").update(`${header}.${claims}`).verify(keys.publicKey, signature, "base64url");
  assert.equal(verified, true);
});

test("app credentials are stored encrypted and read back", () => {
  const { db, store } = appStore();
  assert.equal(store.load(), null);
  store.save(APP);
  assert.equal(JSON.stringify(db.prepare("select * from settings").all()).includes("PRIVATE KEY"), false);
  const { store: reopened } = { store: new GitHubAppStore(new SecretSettings(db, loadMasterKey(join(mkdtempSync(join(tmpdir(), "k-")), "k")))) };
  assert.throws(() => reopened.load());
  assert.deepEqual(store.load(), APP);
});

test("a setup link works once, and only with the right token and state", () => {
  const sessions = new SetupSessions();
  const token = sessions.open(1_000);
  assert.equal(sessions.stateFor("wrong", 2_000), null);
  const state = sessions.stateFor(token, 2_000);
  assert.ok(state);
  assert.equal(sessions.consume("wrong", 2_000), false);
  assert.equal(sessions.consume(state, 2_000), true);
  assert.equal(sessions.consume(state, 2_000), false);
  assert.equal(new SetupSessions().stateFor(token), null);

  const expiring = new SetupSessions();
  const old = expiring.open(0);
  assert.equal(expiring.stateFor(old, 25 * 60 * 60 * 1000), null);
});

test("the connect page posts a manifest that reads code and may start builds", () => {
  const html = connectPage("http://box.example.com", 'st"ate');
  assert.match(html, /action="https:\/\/github\.com\/settings\/apps\/new\?state=st%22ate"/);
  const manifest = JSON.parse((/name="manifest" value="([^"]+)"/.exec(html)?.[1] ?? "").replaceAll("&quot;", '"'));
  assert.equal(manifest.hook_attributes.url, "http://box.example.com/_bare_ship/webhooks/github");
  assert.deepEqual(manifest.default_permissions, { contents: "read", metadata: "read", actions: "write" });
  assert.equal(manifest.public, false);
});

test("the callback trades the code for credentials and sends the owner to install", async () => {
  const github = await fakeGitHub({
    "POST /app-manifests/abc123/conversions": { status: 201, body: { id: 42, slug: APP.slug, html_url: APP.htmlUrl, webhook_secret: "hook-secret", pem } },
  });
  const { store } = appStore();
  const sessions = new SetupSessions();
  const server = fastify();
  registerSetupRoutes(server, { publicUrl: "http://box.example.com", sessions, store, client: new GitHubClient(github.url) });

  const token = sessions.open();
  assert.equal((await server.inject(`/_bare_ship/github/setup?token=nope`)).statusCode, 403);
  assert.equal((await server.inject(`/_bare_ship/github/setup?token=${token}`)).statusCode, 200);
  assert.equal((await server.inject(`/_bare_ship/github/callback?code=abc123&state=forged`)).statusCode, 403);
  assert.equal(store.load(), null);

  const state = sessions.stateFor(token);
  const done = await server.inject(`/_bare_ship/github/callback?code=abc123&state=${state}`);
  assert.equal(done.statusCode, 302);
  assert.equal(done.headers.location, `${APP.htmlUrl}/installations/new`);
  assert.deepEqual(store.load(), APP);
  assert.equal((await server.inject(`/_bare_ship/github/callback?code=abc123&state=${state}`)).statusCode, 403);
  await github.close();
});

test("a repo token is scoped to that repo, and an uninstalled repo gets none", async () => {
  const github = await fakeGitHub({
    "GET /repos/owner/private-app/installation": { body: { id: 7 } },
    "POST /app/installations/7/access_tokens": { status: 201, body: { token: "ghs_scoped" } },
    "GET /repos/owner/private-app/commits/feat%2Fx": { body: { sha: SHA } },
    "GET /app/hook/config": { body: { url: "http://old-host/_bare_ship/webhooks/github" } },
    "PATCH /app/hook/config": { body: {} },
  });
  const client = new GitHubClient(github.url);

  assert.equal(await tokenForRepo(client, APP, "owner/private-app"), "ghs_scoped");
  assert.equal(await tokenForRepo(client, APP, "owner/not-installed"), null);
  assert.equal(await headSha(client, "owner/private-app", "feat/x", "ghs_scoped"), SHA);
  assert.equal(github.authorizations.at(-1), "Bearer ghs_scoped");
  assert.equal(await ensureHookUrl(client, APP, "http://new-host/_bare_ship/webhooks/github"), "updated");
  assert.ok(github.calls.includes("PATCH /app/hook/config"));
  await github.close();
});

test("a build is started on the branch, and missing permission or workflow file is explained", async () => {
  const installed = { "GET /repos/owner/app/installation": { body: { id: 7 } } };
  const granted = { ...installed, "POST /app/installations/7/access_tokens": { status: 201, body: { token: "ghs_actions" } } };
  const dispatch = "POST /repos/owner/app/actions/workflows/bare-ship.yml/dispatches";

  const ready = await fakeGitHub({ ...granted, [dispatch]: { status: 204, body: null } });
  await dispatchWorkflow(new GitHubClient(ready.url), APP, "owner/app", "main");
  assert.equal(ready.calls.at(-1), dispatch);
  assert.equal(ready.authorizations.at(-1), "Bearer ghs_actions");

  const noFile = await fakeGitHub(granted);
  await assert.rejects(dispatchWorkflow(new GitHubClient(noFile.url), APP, "owner/app", "main"), /has no \.github\/workflows\/bare-ship\.yml/);

  const noPermission = await fakeGitHub({ ...installed, "POST /app/installations/7/access_tokens": { status: 422, body: {} } });
  await assert.rejects(dispatchWorkflow(new GitHubClient(noPermission.url), APP, "owner/app", "main"), /set Actions to "Read and write"/);
  await Promise.all([ready.close(), noFile.close(), noPermission.close()]);
});
