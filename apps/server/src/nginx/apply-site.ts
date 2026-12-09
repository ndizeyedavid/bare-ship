import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { nginxDir } from "../paths.ts";
import { isDomain, isPort } from "../validation.ts";
import { type Site, renderSite } from "./render-site.ts";

const run = promisify(execFile);

export class NginxConfigError extends Error {
  constructor(detail: string) {
    super(`nginx rejected the generated config, reverted: ${detail}`);
    this.name = "NginxConfigError";
  }
}

function readOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function put(path: string, content: string | null): void {
  if (content === null) {
    rmSync(path, { force: true });
    return;
  }
  writeFileSync(`${path}.tmp`, content);
  renameSync(`${path}.tmp`, path);
}

export async function applySite(site: Site, nginxBin: string): Promise<"unchanged" | "reloaded"> {
  if (!isDomain(site.domain) || !isPort(site.controlPort)) throw new Error("invalid site");
  if (site.appPort !== null && !isPort(site.appPort)) throw new Error("invalid site");

  mkdirSync(nginxDir(), { recursive: true });
  const path = join(nginxDir(), `${site.domain}.conf`);
  const previous = readOrNull(path);
  const next = renderSite(site);
  if (previous === next) return "unchanged";

  put(path, next);
  try {
    await run(nginxBin, ["-t"]);
  } catch (error) {
    put(path, previous);
    throw new NginxConfigError((error as { stderr?: string }).stderr?.trim() ?? String(error));
  }
  await run(nginxBin, ["-s", "reload"]);
  return "reloaded";
}
