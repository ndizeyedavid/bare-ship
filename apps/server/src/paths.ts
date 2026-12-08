import { homedir } from "node:os";
import { join } from "node:path";

export function bareShipHome(): string {
  return process.env.BARE_SHIP_HOME ?? join(homedir(), ".bare_ship");
}

export function appsDir(): string {
  return join(bareShipHome(), "apps");
}

export function appDir(slug: string): string {
  return join(appsDir(), slug);
}

export function runtimeLogPath(slug: string): string {
  return join(appDir(slug), "logs", "runtime.log");
}

export function runRecordPath(slug: string): string {
  return join(appDir(slug), "run.json");
}
