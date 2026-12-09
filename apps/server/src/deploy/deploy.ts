import { rmSync } from "node:fs";
import type { AppConfig } from "../apps/app-store.ts";
import { buildRelease } from "../builds/build-release.ts";
import { BuildError } from "../builds/build-step.ts";
import { fetchSource } from "../builds/fetch-source.ts";
import { basePathFor } from "../frameworks/base-path.ts";
import { buildLogPath, releaseDir } from "../paths.ts";
import { activeRelease } from "../releases/activate.ts";
import { note } from "../supervisor/log-file.ts";
import { ensurePort } from "./ensure-port.ts";
import { type DeployDeps, describe, ensureServing, goLive } from "./go-live.ts";

// the box tapped out, so the next round is fought on GitHub's hardware
function handOverToGitHub(deps: DeployDeps, app: AppConfig, error: BuildError): Error {
  deps.apps.setBuildTarget(app.slug, "github");
  return new Error(`${error.message}. This app now builds on GitHub Actions: add the workflow file from its Build tab`);
}

export async function deploy(deps: DeployDeps, requested: AppConfig, sha: string): Promise<void> {
  const logPath = buildLogPath(requested.slug, sha);
  const app = await ensurePort(deps.supervisor, deps.apps, requested, logPath);
  if (activeRelease(app.slug) === sha) return ensureServing(deps, app, logPath);

  const dir = releaseDir(app.slug, sha);
  const limits = { maxRssMb: deps.config.buildMaxRssMb, timeoutMs: deps.config.buildTimeoutMs };
  try {
    const token = await deps.sourceToken(app.repo).catch((error: unknown) => {
      note(logPath, `no GitHub token, fetching anonymously: ${describe(error)}`);
      return null;
    });
    await fetchSource({ repoUrl: `${deps.config.gitBase}${app.repo}.git`, token, sha, dir, logPath }, limits);
    await buildRelease(dir, logPath, limits, deps.env.resolve(app.slug), basePathFor(app));
    await goLive(deps, app, sha, logPath);
  } catch (error) {
    if (activeRelease(app.slug) !== sha) rmSync(dir, { recursive: true, force: true });
    const failure = error instanceof BuildError && error.outOfMemory ? handOverToGitHub(deps, app, error) : error;
    note(logPath, `deploy: failed, ${describe(failure)}`);
    throw failure;
  }
}
