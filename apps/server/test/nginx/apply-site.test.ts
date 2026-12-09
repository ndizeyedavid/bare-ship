import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import { applySite } from "../../src/nginx/apply-site.ts";
import { NginxConfigError } from "../../src/nginx/checked-write.ts";
import { nginxDir } from "../../src/paths.ts";

const ACCEPTS = "/bin/true";
const REJECTS = "/bin/false";
const site = { domain: "hello.example.com", controlPort: 4600, appPort: 4701 };
const file = () => join(nginxDir(), "hello.example.com.conf");

before(() => {
  process.env.BARE_SHIP_HOME = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
});

test("a rejected first config leaves no file behind", async () => {
  await assert.rejects(applySite(site, REJECTS), NginxConfigError);
  assert.equal(existsSync(file()), false);
});

test("an accepted config is written once and then left alone", async () => {
  assert.equal(await applySite(site, ACCEPTS), "reloaded");
  assert.equal(await applySite(site, ACCEPTS), "unchanged");
});

test("a rejected change restores the previous config", async () => {
  const before = readFileSync(file(), "utf8");
  await assert.rejects(applySite({ ...site, appPort: 4999 }, REJECTS), NginxConfigError);
  assert.equal(readFileSync(file(), "utf8"), before);
});

test("values that could escape the config are refused", async () => {
  await assert.rejects(applySite({ ...site, domain: "x.com; include /etc/passwd" }, ACCEPTS));
  await assert.rejects(applySite({ ...site, appPort: 80 }, ACCEPTS));
});
