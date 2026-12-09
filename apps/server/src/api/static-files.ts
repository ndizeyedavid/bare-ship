import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import type { FastifyInstance } from "fastify";
import { DASHBOARD_PATH } from "../auth/auth-routes.ts";

interface StaticFile {
  body: Buffer;
  type: string;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json",
};
const NOT_BUILT = "The dashboard has not been built yet. Run: npm run build -w @bare-ship/web\n";

function load(dir: string, folder: string): Map<string, StaticFile> {
  const files = new Map<string, StaticFile>();
  try {
    for (const name of readdirSync(join(dir, folder))) {
      const type = TYPES[extname(name)];
      if (type) files.set(name, { body: readFileSync(join(dir, folder, name)), type });
    }
  } catch {
    return files;
  }
  return files;
}

// the whole dashboard lives in memory: fewer bytes than one cat picture, and no path can escape a Map
export function registerStaticFiles(server: FastifyInstance, webDir: string): void {
  const index = load(webDir, ".").get("index.html");
  const assets = load(webDir, "assets");

  server.get(DASHBOARD_PATH, async (_request, reply) => {
    if (!index) return reply.code(503).type("text/plain").send(NOT_BUILT);
    return reply.type(index.type).header("cache-control", "no-store").send(index.body);
  });

  server.get<{ Params: { file: string } }>(`${DASHBOARD_PATH}assets/:file`, async (request, reply) => {
    const file = assets.get(request.params.file);
    if (!file) return reply.code(404).type("text/plain").send("not found\n");
    return reply.type(file.type).header("cache-control", "public, max-age=31536000, immutable").send(file.body);
  });
}
