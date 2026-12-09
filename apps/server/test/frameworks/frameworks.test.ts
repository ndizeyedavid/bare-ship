import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { adaptRelease } from "../../src/frameworks/adapt-release.ts";
import { basePathEnv, basePathFor } from "../../src/frameworks/base-path.ts";
import { detectFramework, expectsPrefix } from "../../src/frameworks/detect-framework.ts";
import { renderSite } from "../../src/nginx/render-site.ts";

const APP = { slug: "shop", repo: "owner/shop", branch: "main", port: 4711, domain: null };
const manifest = (dependencies: string[], start = "") => ({ scripts: start ? { start } : {}, main: null, dependencies });

function release(pkg: object, files: Record<string, string> = {}): { dir: string; log: string } {
  const dir = mkdtempSync(join(tmpdir(), "bare-ship-release-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return { dir, log: join(dir, "build.log") };
}

test("only apps without a domain get a base path", () => {
  assert.equal(basePathFor(APP), "/shop");
  assert.equal(basePathFor({ ...APP, domain: "shop.example.com" }), null);
  assert.deepEqual(basePathEnv(null), {});
  assert.equal(basePathEnv("/shop").PUBLIC_URL, "/shop");
});

test("frameworks are told apart, and only prefix-aware servers keep the prefix", () => {
  assert.equal(detectFramework(manifest(["next", "react"])), "next");
  assert.equal(detectFramework(manifest(["vite"])), "vite");
  assert.equal(detectFramework(manifest(["react-scripts"])), "create-react-app");
  assert.equal(detectFramework(manifest(["express"])), "other");
  assert.equal(expectsPrefix(manifest(["next"], "next start")), true);
  assert.equal(expectsPrefix(manifest(["vite"], "vite preview")), true);
  assert.equal(expectsPrefix(manifest(["vite", "express"], "node server.js")), false);
});

test("a vite config is set aside and wrapped with the base path", () => {
  const { dir, log } = release({ devDependencies: { vite: "8", "react-router-dom": "7" } }, { "vite.config.ts": "export default {};" });
  adaptRelease(dir, "/shop", log);
  adaptRelease(dir, "/shop", log);
  assert.equal(readFileSync(join(dir, "vite.config.original.ts"), "utf8"), "export default {};");
  const wrapper = readFileSync(join(dir, "vite.config.mjs"), "utf8");
  assert.match(wrapper, /const original = "vite\.config\.original\.ts";/);
  assert.match(wrapper, /const base = "\/shop\/";/);
  assert.match(readFileSync(log, "utf8"), /react-router-dom found/);
});

test("a next app gets basePath even without a config of its own", () => {
  const { dir, log } = release({ dependencies: { next: "16" } });
  adaptRelease(dir, "/shop", log);
  assert.match(readFileSync(join(dir, "next.config.mjs"), "utf8"), /basePath: "\/shop"/);
});

test("apps on their own domain keep their next config untouched", () => {
  const { dir, log } = release({ dependencies: { next: "16" } }, { "next.config.js": "module.exports = {};" });
  adaptRelease(dir, null, log);
  assert.equal(existsSync(join(dir, "next.config.mjs")), false);
});

test("prefix-aware apps receive the full path, and redirects and cookies stay inside it", () => {
  const config = renderSite({ domain: "box.example.com", controlPort: 4600, appPort: null, pathApps: [{ slug: "shop", port: 4711, keepPrefix: true }] });
  assert.match(config, /location \/shop\/ \{\s+proxy_pass http:\/\/127\.0\.0\.1:4711;/);
  assert.ok(config.includes("proxy_redirect ~^/(?!shop(?![a-z0-9-]))(.*) /shop/$1;"));
  assert.ok(config.includes("proxy_cookie_path ~^/(?!shop(?![a-z0-9-])) /shop/;"));
});
