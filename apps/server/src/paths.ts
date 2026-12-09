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

export function nginxDir(): string {
  return join(bareShipHome(), "nginx");
}

export function masterKeyPath(): string {
  return join(bareShipHome(), "master.key");
}

export function gitAskpassPath(): string {
  return join(bareShipHome(), "git-askpass.sh");
}

export function controlSocketPath(): string {
  return join(bareShipHome(), "control.sock");
}

export function dbPath(): string {
  return join(bareShipHome(), "db.sqlite");
}

export function releasesDir(slug: string): string {
  return join(appDir(slug), "releases");
}

export function releaseDir(slug: string, sha: string): string {
  return join(releasesDir(slug), sha);
}

export function currentLink(slug: string): string {
  return join(appDir(slug), "current");
}

export function artifactsDir(slug: string): string {
  return join(appDir(slug), "artifacts");
}

export function buildLogPath(slug: string, sha: string): string {
  return join(appDir(slug), "logs", `build-${sha}.log`);
}
