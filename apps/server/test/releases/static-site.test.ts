import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildServer } from "../../src/api/server.ts";
import { AppStore } from "../../src/apps/app-store.ts";
import { BuildQueue } from "../../src/builds/build-queue.ts";
import { IN_MEMORY, openDatabase } from "../../src/db/database.ts";
import { renderSite } from "../../src/nginx/render-site.ts";
import { appDir, releaseDir } from "../../src/paths.ts";
import { activateRelease } from "../../src/releases/activate.ts";
import { staticFolder } from "../../src/releases/static-site.ts";

const SHA = "e".repeat(40);

function project(pkg: object, files: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "bare-ship-site-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg));
  for (const file of files) {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), file);
  }
  return dir;
}

test("a built app with no server of its own is a static site, anything with a server is not", () => {
  assert.equal(staticFolder(project({ scripts: { build: "vite build" } }, ["dist/index.html"])), "dist");
  assert.equal(staticFolder(project({ scripts: { start: "vite preview" } }, ["dist/index.html"])), "dist");
  assert.equal(staticFolder(project({ scripts: { start: "node server.js" } }, ["dist/index.html"])), null);
  assert.equal(staticFolder(project({ main: "index.js" }, ["dist/index.html"])), null);
  assert.equal(staticFolder(project({ scripts: { build: "vite build" } }, ["src/main.js"])), null);
});

test("static sites are routed to the control plane's file server", () => {
  const config = renderSite({
    domain: "box.example.com",
    controlPort: 4600,
    appPort: null,
    pathApps: [{ slug: "docs", port: 4711, staticSite: true }],
  });
  assert.match(config, /location \/docs\/ \{\s+proxy_pass http:\/\/127\.0\.0\.1:4600\/_bare_ship\/sites\/docs\/;/);
  const own = renderSite({ domain: "docs.example.com", controlPort: 4600, appPort: 4711, staticSlug: "docs" });
  assert.match(own, /location \/ \{\s+proxy_pass http:\/\/127\.0\.0\.1:4600\/_bare_ship\/sites\/docs\/;/);
});

test("a site's files are served, unknown pages fall back to index.html, and nothing outside is reachable", { skip: process.platform === "win32" }, async () => {
  process.env.BARE_SHIP_HOME = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
  const apps = new AppStore(openDatabase(IN_MEMORY));
  apps.save({ slug: "docs", repo: "owner/docs", branch: "main", port: 4711, domain: null });
  const release = releaseDir("docs", SHA);
  mkdirSync(join(release, "dist", "assets"), { recursive: true });
  writeFileSync(join(release, "package.json"), JSON.stringify({ scripts: { build: "vite build" } }));
  writeFileSync(join(release, "dist", "index.html"), "<h1>home</h1>");
  writeFileSync(join(release, "dist", "assets", "app.js"), "console.log(1)");
  writeFileSync(join(appDir("docs"), "secret.txt"), "keep out");
  symlinkSync(join(appDir("docs"), "secret.txt"), join(release, "dist", "leak.txt"));
  activateRelease("docs", SHA);

  const server = buildServer({ secret: () => null, registry: apps, queue: new BuildQueue(() => undefined), onPush: () => undefined });
  const get = (path: string) => server.inject({ method: "GET", url: `/_bare_ship/sites/${path}` });
  assert.equal((await get("docs/")).body, "<h1>home</h1>");
  assert.equal((await get("docs/some/page")).body, "<h1>home</h1>");
  const asset = await get("docs/assets/app.js");
  assert.match(String(asset.headers["content-type"]), /text\/javascript/);
  assert.match(String(asset.headers["cache-control"]), /immutable/);
  assert.equal((await get("docs/assets/missing.js")).statusCode, 404);
  assert.equal((await get("docs/leak.txt")).statusCode, 404);
  assert.equal((await get("docs/..%2F..%2Fsecret.txt")).statusCode, 404);
  assert.equal((await get("ghost/")).statusCode, 404);
});
