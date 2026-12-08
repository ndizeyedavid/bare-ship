import { type ChildProcess, spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import type { AppSpec } from "./supervisor.ts";

const FALLBACK_PATH = "/usr/local/bin:/usr/bin:/bin";

function childEnv(spec: AppSpec): Record<string, string> {
  return {
    PATH: process.env.PATH ?? FALLBACK_PATH,
    HOME: homedir(),
    NODE_ENV: "production",
    ...spec.env,
  };
}

export function launch(spec: AppSpec, logPath: string): ChildProcess {
  mkdirSync(dirname(logPath), { recursive: true });
  const log = openSync(logPath, "a");
  try {
    const child = spawn(spec.command, [...spec.args], {
      cwd: spec.cwd,
      env: childEnv(spec),
      detached: true,
      stdio: ["ignore", log, log],
    });
    child.unref();
    return child;
  } finally {
    closeSync(log);
  }
}
