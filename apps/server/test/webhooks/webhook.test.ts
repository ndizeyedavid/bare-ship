import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { buildServer } from "../../src/api/server.ts";
import { type AppConfig, AppStore } from "../../src/apps/app-store.ts";
import { BuildQueue } from "../../src/builds/build-queue.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { parsePush } from "../../src/webhooks/push-event.ts";
import { isValidSignature } from "../../src/webhooks/signature.ts";

const SECRET = "test-secret-with-enough-length";
const SHA = "a".repeat(40);
const APP: AppConfig = { slug: "hello", repo: "Owner/hello", branch: "main", port: 4701, domain: "hello.example.com" };

function sign(body: string, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

function pushBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ ref: "refs/heads/main", after: SHA, repository: { full_name: "owner/hello" }, ...overrides });
}

function harness() {
  const pushes: string[] = [];
  const registry = new AppStore(openDatabase(IN_MEMORY));
  registry.save(APP);
  const server = buildServer({
    secret: () => SECRET,
    registry,
    queue: new BuildQueue(() => undefined),
    onPush: (app, sha) => pushes.push(`${app.slug}@${sha}`),
  });
  const post = (body: string, signature: string, event = "push") =>
    server.inject({
      method: "POST",
      url: "/_bare_ship/webhooks/github",
      payload: body,
      headers: { "content-type": "application/json", "x-github-event": event, "x-hub-signature-256": signature },
    });
  return { pushes, post };
}

test("signature check accepts only the exact digest", () => {
  const body = Buffer.from("payload");
  assert.equal(isValidSignature(SECRET, body, sign("payload")), true);
  assert.equal(isValidSignature(SECRET, body, sign("payload", "another-secret-of-some-length")), false);
  assert.equal(isValidSignature(SECRET, body, sign("payloae")), false);
  assert.equal(isValidSignature(SECRET, body, "sha256=abc"), false);
  assert.equal(isValidSignature(SECRET, body, undefined), false);
});

test("push payloads with unsafe values are dropped", () => {
  assert.deepEqual(parsePush(JSON.parse(pushBody())), { repo: "owner/hello", branch: "main", sha: SHA });
  assert.equal(parsePush(JSON.parse(pushBody({ ref: "refs/tags/v1" }))), null);
  assert.equal(parsePush(JSON.parse(pushBody({ ref: "refs/heads/../../etc" }))), null);
  assert.equal(parsePush(JSON.parse(pushBody({ after: "HEAD; rm -rf /" }))), null);
  assert.equal(parsePush(JSON.parse(pushBody({ repository: { full_name: "owner/hello;id" } }))), null);
  assert.equal(parsePush(JSON.parse(pushBody({ deleted: true }))), null);
});

test("a signed push for a registered app is queued", async () => {
  const { pushes, post } = harness();
  const body = pushBody();
  const response = await post(body, sign(body));
  assert.equal(response.statusCode, 202);
  assert.deepEqual(pushes, [`hello@${SHA}`]);
});

test("a bad signature is rejected before anything is parsed", async () => {
  const { pushes, post } = harness();
  const response = await post(pushBody(), sign("something else"));
  assert.equal(response.statusCode, 401);
  assert.deepEqual(pushes, []);
});

test("pings, other branches and unknown repos queue nothing", async () => {
  const { pushes, post } = harness();
  const ping = "{}";
  assert.equal((await post(ping, sign(ping), "ping")).statusCode, 200);
  const otherBranch = pushBody({ ref: "refs/heads/dev" });
  assert.equal((await post(otherBranch, sign(otherBranch))).statusCode, 202);
  const otherRepo = pushBody({ repository: { full_name: "owner/other" } });
  assert.equal((await post(otherRepo, sign(otherRepo))).statusCode, 202);
  assert.deepEqual(pushes, []);
});
