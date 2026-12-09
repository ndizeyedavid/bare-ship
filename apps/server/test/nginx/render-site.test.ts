import assert from "node:assert/strict";
import { test } from "node:test";
import { renderSite } from "../../src/nginx/render-site.ts";

test("a site with an app proxies to the app and keeps the platform path", () => {
  const config = renderSite({ domain: "hello.example.com", controlPort: 4600, appPort: 4701 });
  assert.match(config, /server_name hello\.example\.com;/);
  assert.match(config, /location \/_bare_ship\/ \{\s+proxy_pass http:\/\/127\.0\.0\.1:4600;/);
  assert.match(config, /location \/ \{\s+proxy_pass http:\/\/127\.0\.0\.1:4701;/);
});

test("a site without an app answers 404 outside the platform path", () => {
  const config = renderSite({ domain: "hello.example.com", controlPort: 4600, appPort: null });
  assert.match(config, /location \/ \{\s+return 404;/);
});
