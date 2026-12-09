import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import { releaseDir, releasesDir } from "../../src/paths.ts";
import { activateRelease, activeRelease, pruneReleases } from "../../src/releases/activate.ts";
import { startCommand } from "../../src/releases/start-command.ts";

const sha = (letter: string) => letter.repeat(40);

before(() => {
  process.env.BARE_SHIP_HOME = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
  ["a", "b", "c", "d"].forEach((letter, age) => {
    const dir = releaseDir("web", sha(letter));
    mkdirSync(dir, { recursive: true });
    utimesSync(dir, 1000 + age, 1000 + age);
  });
});

test("activating swaps the current link and reports the previous release", () => {
  assert.equal(activeRelease("web"), null);
  assert.equal(activateRelease("web", sha("a")), null);
  assert.equal(activateRelease("web", sha("d")), sha("a"));
  assert.equal(activeRelease("web"), sha("d"));
});

test("pruning keeps the newest releases and never the active one", () => {
  activateRelease("web", sha("a"));
  const removed = pruneReleases("web", 2);
  assert.deepEqual(removed, [sha("b")]);
  assert.deepEqual(readdirSync(releasesDir("web")).sort(), [sha("a"), sha("c"), sha("d")]);
});

test("start command prefers running node directly", () => {
  assert.deepEqual(startCommand({ scripts: { start: "node server.js" }, main: null }), {
    command: process.execPath,
    args: ["server.js"],
  });
  assert.deepEqual(startCommand({ scripts: { start: "nodemon ./src/server.js" }, main: null }), {
    command: process.execPath,
    args: ["./src/server.js"],
  });
  assert.deepEqual(startCommand({ scripts: { start: "next start" }, main: null }), { command: "npm", args: ["run", "start"] });
  assert.deepEqual(startCommand({ scripts: { start: "nodemon --exec sh x.js" }, main: null }).command, "npm");
  assert.deepEqual(startCommand({ scripts: { start: "node ../../x.js" }, main: null }).command, "npm");
  assert.deepEqual(startCommand({ scripts: {}, main: "index.js" }).args, ["index.js"]);
  assert.throws(() => startCommand({ scripts: {}, main: null }));
});
