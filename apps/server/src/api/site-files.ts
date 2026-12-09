import { createReadStream, realpathSync, statSync } from "node:fs";
import { extname, join, sep } from "node:path";
import type { FastifyInstance } from "fastify";
import type { AppStore } from "../apps/app-store.ts";
import { activeSiteRoot } from "../releases/static-site.ts";
import { contentType } from "./content-types.ts";

export const SITES_PATH = "/_bare_ship/sites";

interface SiteParams {
  Params: { slug: string; "*": string };
}

function fileInside(root: string, path: string): string | null {
  try {
    const real = realpathSync(join(root, path));
    const inside = real === root || real.startsWith(root + sep);
    if (!inside) return null;
    if (statSync(real).isFile()) return real;
    return fileInside(root, join(path, "index.html"));
  } catch {
    return null;
  }
}

function cacheFor(file: string): string {
  if (file.endsWith(".html")) return "no-cache";
  return file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "public, max-age=300";
}

export function registerSiteFiles(server: FastifyInstance, apps: AppStore): void {
  server.get<SiteParams>(`${SITES_PATH}/:slug/*`, async (request, reply) => {
    const missing = () => reply.code(404).type("text/plain").send("not found\n");
    const site = apps.bySlug(request.params.slug) ? activeSiteRoot(request.params.slug) : null;
    if (site === null) return missing();
    const root = realpathSync(site);
    const wanted = request.params["*"];
    const file = fileInside(root, wanted) ?? (extname(wanted) === "" ? fileInside(root, "index.html") : null);
    if (file === null) return missing();
    return reply
      .type(contentType(file) ?? "application/octet-stream")
      .header("content-length", statSync(file).size)
      .header("cache-control", cacheFor(file))
      .send(createReadStream(file));
  });
}
