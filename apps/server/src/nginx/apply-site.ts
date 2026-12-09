import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { nginxDir } from "../paths.ts";
import { isDomain, isPort } from "../validation.ts";
import { writeChecked } from "./checked-write.ts";
import { type Site, renderSite } from "./render-site.ts";

export function applySite(site: Site, nginxBin: string): Promise<"unchanged" | "reloaded"> {
  if (!isDomain(site.domain) || !isPort(site.controlPort)) return Promise.reject(new Error("invalid site"));
  if (site.appPort !== null && !isPort(site.appPort)) return Promise.reject(new Error("invalid site"));

  mkdirSync(nginxDir(), { recursive: true, mode: 0o755 });
  return writeChecked(join(nginxDir(), `${site.domain}.conf`), renderSite(site), nginxBin);
}
