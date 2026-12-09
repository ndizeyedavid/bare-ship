import { rmSync } from "node:fs";
import type { AppConfig } from "../apps/app-registry.ts";
import { buildRelease } from "../builds/build-release.ts";
import { fetchSource } from "../builds/fetch-source.ts";
import type { Config } from "../config.ts";
import { applySite } from "../nginx/apply-site.ts";
import { buildLogPath, currentLink, releaseDir } from "../paths.ts";
import { activateRelease, activeRelease, pruneReleases } from "../releases/activate.ts";
import { readManifest } from "../releases/package-manifest.ts";
import { startCommand } from "../releases/start-command.ts";
import { waitForPort } from "../releases/wait-for-port.ts";
import { note } from "../supervisor/log-file.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";

export interface DeployDeps {
  config: Config;
  supervisor: Supervisor;
}

const KEPT_RELEASES = 3;
const PORT_WAIT_MS = 20_000;

async function goLive(deps: DeployDeps, app: AppConfig, dir: string): Promise<void> {
  const start = startCommand(readManifest(dir));
  await deps.supervisor.start({
    slug: app.slug,
    cwd: currentLink(app.slug),
    command: start.command,
    args: start.args,
    env: { PORT: String(app.port), HOST: "127.0.0.1" },
  });
  if (!(await waitForPort(app.port, PORT_WAIT_MS))) throw new Error(`app did not open port ${app.port}`);
  await applySite({ domain: app.domain, controlPort: deps.config.port, appPort: app.port }, deps.config.nginxBin);
}

export async function deploy(deps: DeployDeps, app: AppConfig, sha: string): Promise<void> {
  const logPath = buildLogPath(app.slug, sha);
  if (activeRelease(app.slug) === sha) {
    note(logPath, "deploy: already live, nothing to do");
    return;
  }

  const dir = releaseDir(app.slug, sha);
  const limits = { maxRssMb: deps.config.buildMaxRssMb, timeoutMs: deps.config.buildTimeoutMs };
  let activated = false;
  try {
    await fetchSource({ repoUrl: `${deps.config.gitBase}${app.repo}.git`, sha, dir, logPath }, limits);
    await buildRelease(dir, logPath, limits);
    activateRelease(app.slug, sha);
    activated = true;
    await goLive(deps, app, dir);
    pruneReleases(app.slug, KEPT_RELEASES);
    note(logPath, "deploy: live");
  } catch (error) {
    if (!activated) rmSync(dir, { recursive: true, force: true });
    note(logPath, `deploy: failed, ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}
