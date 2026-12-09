import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { type BuildLimits, buildEnv, runStep } from "./build-step.ts";
import { gitAuth } from "./git-auth.ts";

export interface SourceRequest {
  repoUrl: string;
  token: string | null;
  sha: string;
  dir: string;
  logPath: string;
}

export async function fetchSource(request: SourceRequest, limits: BuildLimits): Promise<void> {
  const { sha, dir, logPath } = request;
  const auth = gitAuth(request.repoUrl, request.token);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });

  const options = { cwd: dirname(dir), env: { ...buildEnv(limits), ...auth.env }, logPath, ...limits };
  await runStep("git init", "git", ["init", "-q", dir], options);
  await runStep("git remote", "git", ["-C", dir, "remote", "add", "origin", auth.url], options);
  await runStep("git fetch", "git", ["-C", dir, "fetch", "-q", "--depth", "1", "origin", sha], options);
  await runStep("git checkout", "git", ["-C", dir, "checkout", "-q", "FETCH_HEAD"], options);
  rmSync(join(dir, ".git"), { recursive: true, force: true });
}
