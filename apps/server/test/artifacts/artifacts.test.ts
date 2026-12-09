import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createSign, generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import { buildServer } from "../../src/api/server.ts";
import { AppStore } from "../../src/apps/app-store.ts";
import { renderAdaptScript } from "../../src/artifacts/ci-adapt-script.ts";
import { OidcKeys } from "../../src/artifacts/oidc-keys.ts";
import { workflowFile } from "../../src/artifacts/workflow-file.ts";
import { DeployStore } from "../../src/deploys/deploy-store.ts";
import { BuildQueue } from "../../src/builds/build-queue.ts";
import { loadConfig } from "../../src/config.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";

const ISSUER = "https://tokens.example.com";
const AUDIENCE = "box.example.com";
const SHA = "a".repeat(40);
const APP = { slug: "shop", repo: "Owner/Shop", branch: "main", port: 4711, domain: null };
const CLAIMS = { iss: ISSUER, aud: AUDIENCE, repository: "owner/shop", ref: "refs/heads/main", sha: SHA };
const signer = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

function token(claims: object, key = signer.privateKey, exp = Date.now() / 1000 + 300): string {
  const unsigned = `${encode({ alg: "RS256", kid: "k1" })}.${encode({ ...claims, exp })}`;
  return `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(key).toString("base64url")}`;
}

function setup(maxBytes = 1024 * 1024) {
  const db = openDatabase(IN_MEMORY);
  const apps = new AppStore(db);
  const deploys = new DeployStore(db);
  apps.save(APP);
  apps.setBuildTarget(APP.slug, "github");
  const received: string[] = [];
  const keys = new OidcKeys(ISSUER, async () => ({ keys: [{ ...signer.publicKey.export({ format: "jwk" }), kid: "k1" }] }));
  const launch = (_app: unknown, _sha: string, archive: string) => received.push(archive);
  const server = buildServer({
    secret: () => null,
    registry: apps,
    queue: new BuildQueue(() => undefined),
    onPush: () => undefined,
    ci: { apps, keys, expected: { issuer: ISSUER, audience: AUDIENCE }, launch, maxBytes, deploys, env: () => ({ API_KEY: "s3cret" }), gitBase: "https://github.com/" },
  });
  const base = "/_bare_ship/ci/shop";
  const open = (bearer: string, sha = SHA) =>
    server.inject({ method: "POST", url: `${base}/releases/${sha}/uploads`, headers: { authorization: `Bearer ${bearer}` } });
  const part = (id: string, index: number, payload: string) =>
    server.inject({ method: "PUT", url: `${base}/uploads/${id}/parts/${index}`, headers: { "content-type": "application/octet-stream" }, payload });
  const complete = (id: string) => server.inject({ method: "POST", url: `${base}/uploads/${id}/complete` });
  const signed = (method: "GET" | "POST", path: string, bearer: string) =>
    server.inject({ method, url: `${base}/releases/${SHA}/${path}`, headers: { authorization: `Bearer ${bearer}` } });
  return { apps, deploys, received, open, part, complete, signed };
}

before(() => {
  process.env.BARE_SHIP_HOME = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
});

test("a build signed by GitHub is taken in parts, in order, and queued once complete", async () => {
  const { received, open, part, complete } = setup();
  const id = (await open(token(CLAIMS))).json().upload as string;
  assert.equal((await part(id, 0, "built ")).statusCode, 200);
  assert.equal((await part(id, 2, "skipped ahead")).statusCode, 409);
  assert.equal((await part(id, 0, "built ")).statusCode, 200);
  assert.equal((await part(id, 1, "files")).statusCode, 200);
  assert.equal((await complete(id)).statusCode, 202);
  assert.equal(readFileSync(received[0] as string, "utf8"), "built files");
  assert.equal((await complete(id)).statusCode, 404);
});

test("uploads with a wrong signature, audience, age, repo, branch or commit never open", async () => {
  const { open, part } = setup();
  assert.equal((await open(token(CLAIMS, stranger.privateKey))).statusCode, 401);
  assert.equal((await open(token({ ...CLAIMS, aud: "other.example.com" }))).statusCode, 401);
  assert.equal((await open(token(CLAIMS, signer.privateKey, Date.now() / 1000 - 10))).statusCode, 401);
  assert.equal((await open("not-a-token")).statusCode, 401);
  assert.equal((await open(token({ ...CLAIMS, repository: "mallory/shop" }))).statusCode, 403);
  assert.equal((await open(token({ ...CLAIMS, ref: "refs/heads/dev" }))).statusCode, 403);
  assert.equal((await open(token(CLAIMS), "b".repeat(40))).statusCode, 403);
  assert.equal((await part("guessed-id", 0, "x")).statusCode, 404);
});

test("oversized builds and apps that build on the server are refused", async () => {
  const { apps, received, open, part, complete } = setup(4);
  const id = (await open(token(CLAIMS))).json().upload as string;
  assert.equal((await part(id, 0, "too many bytes")).statusCode, 413);
  assert.equal((await complete(id)).statusCode, 400);
  apps.setBuildTarget(APP.slug, "server");
  assert.equal((await open(token(CLAIMS))).statusCode, 409);
  assert.deepEqual(received, []);
});

test("the workflow builds for the app's branch and path and reports to this server", () => {
  const config = loadConfig({ BARE_SHIP_DOMAIN: AUDIENCE });
  const workflow = workflowFile(config, APP);
  assert.match(workflow.content, /branches: \["main"\]/);
  assert.match(workflow.content, /BARE_SHIP_URL: "http:\/\/box\.example\.com\/_bare_ship\/ci\/shop"/);
  assert.match(workflow.content, /split -b 900k/);
  assert.match(workflow.content, /BASE_PATH: "\/shop"/);
  assert.match(workflow.addUrl, /^https:\/\/github\.com\/Owner\/Shop\/new\/main\?filename=/);
});

test("the script the workflow runs wraps a next config the same way the server does", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bare-ship-ci-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ dependencies: { next: "16" } }));
  writeFileSync(join(dir, "next.config.ts"), "export default {};");
  writeFileSync(join(dir, "adapt.mjs"), renderAdaptScript("/shop"));
  await promisify(execFile)(process.execPath, ["adapt.mjs"], { cwd: dir, env: { PATH: process.env.PATH ?? "" } });
  assert.equal(existsSync(join(dir, "next.config.original.ts")), true);
  const wrapper = readFileSync(join(dir, "next.config.mjs"), "utf8");
  assert.match(wrapper, /from "\.\/next\.config\.original\.ts"/);
  assert.match(wrapper, /basePath: "\/shop"/);
});

test("a build in progress shows as waiting, gets the app's env vars, and can report its own failure", async () => {
  const { deploys, signed } = setup();
  const env = await signed("GET", "env", token(CLAIMS));
  assert.deepEqual(env.json(), { vars: { API_KEY: "s3cret" } });
  assert.equal(deploys.latest(APP.slug, 1)[0]?.status, "waiting");
  assert.equal((await signed("GET", "env", token(CLAIMS, stranger.privateKey))).statusCode, 401);

  assert.equal((await signed("POST", "failed", token({ ...CLAIMS, run_id: "991" }))).statusCode, 200);
  const [failed] = deploys.latest(APP.slug, 1);
  assert.equal(failed?.status, "failed");
  assert.match(failed?.error ?? "", /github\.com\/Owner\/Shop\/actions\/runs\/991/);
});

test("a newer build replaces an older one that is still waiting, and lost builds expire", () => {
  const { deploys } = setup();
  const first = deploys.waitFor(APP.slug, SHA);
  assert.equal(deploys.waitFor(APP.slug, SHA), first);
  const second = deploys.waitFor(APP.slug, "d".repeat(40));
  assert.deepEqual(deploys.latest(APP.slug, 2).map((deploy) => deploy.status), ["waiting", "failed"]);
  assert.equal(deploys.findWaiting(APP.slug, "d".repeat(40)), second);
  assert.equal(deploys.expireWaiting(1000, "never arrived", Date.now() + 5000), 1);
  assert.equal(deploys.latest(APP.slug, 1)[0]?.error, "never arrived");
});

test("the workflow script loads the app's env vars into the build and masks them", async () => {
  const github = createServer((request, response) => {
    const body = request.url?.startsWith("/token") ? { value: "identity" } : { vars: { API_KEY: "s3cret", NOTE: "two\nlines" } };
    response.end(JSON.stringify(request.url?.includes("/env") && request.headers.authorization !== "Bearer identity" ? {} : body));
  });
  await new Promise<void>((resolve) => github.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(github.address() as AddressInfo).port}`;
  const dir = mkdtempSync(join(tmpdir(), "bare-ship-ci-"));
  writeFileSync(join(dir, "package.json"), "{}");
  writeFileSync(join(dir, "adapt.mjs"), renderAdaptScript(null));
  const env = {
    PATH: process.env.PATH ?? "",
    ACTIONS_ID_TOKEN_REQUEST_URL: `${origin}/token?v=1`,
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: "runner-key",
    BARE_SHIP_URL: `${origin}/ci/shop`,
    BARE_SHIP_AUDIENCE: AUDIENCE,
    GITHUB_SHA: SHA,
    GITHUB_ENV: join(dir, "github.env"),
  };
  const { stdout } = await promisify(execFile)(process.execPath, ["adapt.mjs"], { cwd: dir, env });
  github.close();
  assert.match(stdout, /::add-mask::s3cret/);
  const written = readFileSync(env.GITHUB_ENV, "utf8");
  assert.match(written, /^API_KEY<<(bare_ship_\S+)\ns3cret\n\1\n/);
  assert.match(written, /NOTE<<(bare_ship_\S+)\ntwo\nlines\n\1\n$/);
});

test("the workflow script says plainly when the repository is not a Node app", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bare-ship-ci-"));
  writeFileSync(join(dir, "adapt.mjs"), renderAdaptScript(null));
  const run = promisify(execFile)(process.execPath, ["adapt.mjs"], { cwd: dir, env: { PATH: process.env.PATH ?? "" } });
  await assert.rejects(run, (error: { stdout: string }) => /::error::there is no package\.json/.test(error.stdout));
});
