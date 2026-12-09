import { existsSync } from "node:fs";
import { join } from "node:path";
import { readManifest } from "../releases/package-manifest.ts";
import { type BuildLimits, buildEnv, runStep } from "./build-step.ts";

export async function buildRelease(dir: string, logPath: string, limits: BuildLimits): Promise<void> {
  const options = { cwd: dir, env: buildEnv(limits), logPath, ...limits };
  const install = existsSync(join(dir, "package-lock.json")) ? "ci" : "install";

  await runStep(`npm ${install}`, "npm", [install, "--no-audit", "--no-fund"], options);
  if (readManifest(dir).scripts.build !== undefined) {
    await runStep("npm run build", "npm", ["run", "build"], options);
  }
}
