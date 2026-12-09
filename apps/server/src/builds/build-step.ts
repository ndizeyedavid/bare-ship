import { homedir } from "node:os";
import { note } from "../supervisor/log-file.ts";
import { type CommandOptions, runLogged } from "./run-command.ts";

export class BuildError extends Error {
  readonly outOfMemory: boolean;

  constructor(step: string, reason: string, outOfMemory = false) {
    super(`${step} failed: ${reason}`);
    this.name = "BuildError";
    this.outOfMemory = outOfMemory;
  }
}

export interface BuildLimits {
  maxRssMb: number;
  timeoutMs: number;
}

const HEAP_SHARE = 0.75;

export function buildEnv(limits: BuildLimits, appEnv: Record<string, string> = {}): Record<string, string> {
  return {
    ...appEnv,
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    HOME: homedir(),
    CI: "1",
    GIT_TERMINAL_PROMPT: "0",
    npm_config_update_notifier: "false",
    NODE_OPTIONS: `--max-old-space-size=${Math.floor(limits.maxRssMb * HEAP_SHARE)}`,
  };
}

export async function runStep(
  step: string,
  command: string,
  args: readonly string[],
  options: CommandOptions,
): Promise<void> {
  note(options.logPath, `${step}: start`);
  const result = await runLogged(command, args, options);
  const summary = `peak ${result.peakRssMb} MiB`;
  if (result.killedFor === "memory") throw new BuildError(step, `over the ${options.maxRssMb} MiB limit (${summary})`, true);
  if (result.killedFor === "timeout") throw new BuildError(step, "timed out");
  if (result.code !== 0) throw new BuildError(step, `exit ${result.code ?? result.signal} (${summary})`);
  note(options.logPath, `${step}: done, ${summary}`);
}
