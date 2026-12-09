import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { AppStore } from "../../src/apps/app-store.ts";
import type { Config } from "../../src/config.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { deployArtifact } from "../../src/deploy/deploy-artifact.ts";
import { deploy } from "../../src/deploy/deploy.ts";
import type { DeployDeps } from "../../src/deploy/go-live.ts";
import { rollback } from "../../src/deploy/rollback.ts";
import { trackedDeploy } from "../../src/deploy/tracked-deploy.ts";
import { DeployStore } from "../../src/deploys/deploy-store.ts";
import { EnvStore } from "../../src/env/env-store.ts";
import { loadMasterKey } from "../../src/env/secret-box.ts";
import { nginxDir, releaseDir, runRecordPath } from "../../src/paths.ts";
import { activeRelease } from "../../src/releases/activate.ts";
import { NativeSupervisor } from "../../src/supervisor/native-supervisor.ts";
import { type GitFixture, createGitFixture, server } from "./git-fixture.ts";

const APP = { slug: "web", repo: "owner/web", branch: "main", port: 47311, domain: "web.example.com" };
const answer = () =>
  new Promise<string>((resolve, reject) => {
    get({ port: APP.port, host: "127.0.0.1", agent: false }, (response) => {
      let text = "";
      response.on("data", (chunk: Buffer) => (text += chunk.toString()));
      response.on("end", () => resolve(text));
    }).on("error", reject);
  });

let fixture: GitFixture;
let deps: DeployDeps;
let deploys: DeployStore;
let supervisor: NativeSupervisor;
let good = "";

before(() => {
  const home = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
  process.env.BARE_SHIP_HOME = home;
  fixture = createGitFixture(home, APP.repo);

  const db = openDatabase(IN_MEMORY);
  const apps = new AppStore(db);
  apps.save(APP);
  deploys = new DeployStore(db);
  const env = new EnvStore(db, loadMasterKey());
  env.set(APP.slug, "GREETING", "hi");
  supervisor = new NativeSupervisor({ tickMs: 100, backoffBaseMs: 50, stopGraceMs: 2_000, resolveEnv: (slug) => env.resolve(slug) });
  const config: Config = {
    port: 4600,
    domain: "platform.example.com",
    publicUrl: "http://platform.example.com",
    githubApi: "http://127.0.0.1:1",
    oidcIssuer: "http://127.0.0.1:1",
    webDir: join(home, "web"),
    webhookSecret: "x".repeat(32),
    gitBase: fixture.gitBase,
    nginxBin: "/bin/true",
    nginxInclude: join(home, "include.conf"),
    buildMaxRssMb: 200,
    buildTimeoutMs: 120_000,
    startTimeoutMs: 3_000,
  };
  deps = { config, apps, supervisor, env, sourceToken: async () => null };
});

after(async () => {
  await supervisor.stop(APP.slug).catch(() => undefined);
  supervisor.close();
});

test("a deploy goes live with the app's env vars, which stay out of the state file", async () => {
  good = fixture.commit(server("v1"));
  await trackedDeploy(deps, deploys, deploys.queue(APP.slug, good), APP, good);
  assert.equal(await answer(), "v1 greeting=hi");
  assert.equal(activeRelease(APP.slug), good);
  assert.equal(readFileSync(runRecordPath(APP.slug), "utf8").includes("GREETING"), false);
});

test("a release that will not start is rolled back automatically", async () => {
  const broken = fixture.commit("process.exit(1);");
  await assert.rejects(deploy(deps, APP, broken), /did not open port/);
  assert.equal(activeRelease(APP.slug), good);
  assert.equal(await answer(), "v1 greeting=hi");
  assert.equal(existsSync(releaseDir(APP.slug, broken)), false);
});

test("a manual rollback returns to the previous live release", async () => {
  const next = fixture.commit(server("v3"));
  await trackedDeploy(deps, deploys, deploys.queue(APP.slug, next), APP, next);
  assert.equal(await answer(), "v3 greeting=hi");

  assert.equal(await rollback(supervisor, deploys, APP), good);
  assert.equal(await answer(), "v1 greeting=hi");
  assert.equal(deploys.latest(APP.slug, 1)[0]?.status, "live");
});

test("a first deploy that will not start leaves no release behind", async () => {
  const fresh = { ...APP, slug: "fresh", port: 47312, domain: "fresh.example.com" };
  const broken = fixture.commit("process.exit(1);");
  await assert.rejects(deploy(deps, fresh, broken), /must listen on the PORT/);
  assert.equal(activeRelease(fresh.slug), null);
  assert.equal(existsSync(releaseDir(fresh.slug, broken)), false);
});

test("deploying the release that is already active republishes its site", async () => {
  const site = join(nginxDir(), `${APP.domain}.conf`);
  const active = activeRelease(APP.slug) ?? "";
  rmSync(site);
  await deploy(deps, APP, active);
  assert.match(readFileSync(site, "utf8"), new RegExp(`127.0.0.1:${APP.port}`));
});

test("a build sent from GitHub Actions is unpacked and goes live without building here", async () => {
  const built = mkdtempSync(join(tmpdir(), "bare-ship-built-"));
  const sha = "c".repeat(40);
  const archive = join(built, "release.tgz");
  writeFileSync(join(built, "package.json"), JSON.stringify({ scripts: { start: "node server.js" } }));
  writeFileSync(join(built, "server.js"), server("from-actions"));
  execFileSync("tar", ["-czf", archive, "-C", built, "package.json", "server.js"]);

  await deployArtifact(deps, APP, sha, archive);
  assert.equal(await answer(), "from-actions greeting=hi");
  assert.equal(activeRelease(APP.slug), sha);
  assert.equal(existsSync(archive), false);
});

test("a build that runs out of memory here moves the app to GitHub Actions", async () => {
  const heavy = fixture.commit(server("heavy"));
  const starved = { ...deps, config: { ...deps.config, buildMaxRssMb: 1 } };
  await assert.rejects(deploy(starved, APP, heavy), /now builds on GitHub Actions/);
  assert.equal(deps.apps.buildTarget(APP.slug), "github");
});
