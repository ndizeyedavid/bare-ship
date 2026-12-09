import { mkdirSync, renameSync, rmSync } from "node:fs";
import type { AppConfig } from "../apps/app-store.ts";
import { buildEnv, runStep } from "../builds/build-step.ts";
import { buildLogPath, releaseDir } from "../paths.ts";
import { activeRelease } from "../releases/activate.ts";
import { note } from "../supervisor/log-file.ts";
import { ensurePort } from "./ensure-port.ts";
import { type DeployDeps, describe, goLive } from "./go-live.ts";

async function unpack(deps: DeployDeps, archive: string, dir: string, logPath: string): Promise<void> {
  const limits = { maxRssMb: deps.config.buildMaxRssMb, timeoutMs: deps.config.buildTimeoutMs };
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const args = ["-xzf", archive, "-C", dir, "--no-same-owner"];
  await runStep("unpack the build from GitHub Actions", "tar", args, { cwd: dir, env: buildEnv(limits), logPath, ...limits });
}

// same commit, new build: swap the folder under the app while it is not looking
async function replaceActive(deps: DeployDeps, app: AppConfig, sha: string, staged: string, logPath: string): Promise<void> {
  const dir = releaseDir(app.slug, sha);
  const previous = `${dir}.previous`;
  rmSync(previous, { recursive: true, force: true });
  await deps.supervisor.stop(app.slug).catch(() => undefined);
  renameSync(dir, previous);
  renameSync(staged, dir);
  try {
    await goLive(deps, app, sha, logPath);
  } catch (error) {
    await deps.supervisor.stop(app.slug).catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
    renameSync(previous, dir);
    await goLive(deps, app, sha, logPath).catch((failure: unknown) => note(logPath, `restore failed: ${describe(failure)}`));
    throw error;
  }
  rmSync(previous, { recursive: true, force: true });
}

export async function deployArtifact(deps: DeployDeps, requested: AppConfig, sha: string, archive: string): Promise<void> {
  const logPath = buildLogPath(requested.slug, sha);
  const dir = releaseDir(requested.slug, sha);
  const rebuild = activeRelease(requested.slug) === sha;
  const target = rebuild ? `${dir}.incoming` : dir;
  try {
    const app = await ensurePort(deps.supervisor, deps.apps, requested, logPath);
    await unpack(deps, archive, target, logPath);
    if (rebuild) await replaceActive(deps, app, sha, target, logPath);
    else await goLive(deps, app, sha, logPath);
  } catch (error) {
    if (rebuild || activeRelease(requested.slug) !== sha) rmSync(target, { recursive: true, force: true });
    note(logPath, `deploy: failed, ${describe(error)}`);
    throw error;
  } finally {
    rmSync(archive, { force: true });
  }
}
