import { existsSync } from "node:fs";
import { join } from "node:path";
import { adaptRelease } from "../frameworks/adapt-release.ts";
import { basePathEnv } from "../frameworks/base-path.ts";
import { readManifest } from "../releases/package-manifest.ts";
import { type BuildLimits, buildEnv, runStep } from "./build-step.ts";

export async function buildRelease(
  dir: string,
  logPath: string,
  limits: BuildLimits,
  appEnv: Record<string, string>,
  basePath: string | null = null,
): Promise<void> {
  adaptRelease(dir, basePath, logPath);
  const options = { cwd: dir, env: buildEnv(limits, { ...basePathEnv(basePath), ...appEnv }), logPath, ...limits };
  const install = existsSync(join(dir, "package-lock.json")) ? "ci" : "install";

  await runStep(`npm ${install}`, "npm", [install, "--include=dev", "--no-audit", "--no-fund"], options);
  if (readManifest(dir).scripts.build !== undefined) {
    await runStep("npm run build", "npm", ["run", "build"], options);
  }
}
