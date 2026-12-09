import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { groupRssMb, killLeftovers, signalGroup } from "../supervisor/proc.ts";

export interface CommandOptions {
  cwd: string;
  env: Record<string, string>;
  logPath: string;
  timeoutMs: number;
  maxRssMb: number;
}

export interface CommandResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  peakRssMb: number;
  killedFor: "memory" | "timeout" | null;
}

const WATCH_MS = 500;

export function runLogged(command: string, args: readonly string[], options: CommandOptions): Promise<CommandResult> {
  mkdirSync(dirname(options.logPath), { recursive: true });
  const log = openSync(options.logPath, "a");
  const child = (() => {
    try {
      return spawn(command, [...args], {
        cwd: options.cwd,
        env: options.env,
        detached: true,
        stdio: ["ignore", log, log],
      });
    } finally {
      closeSync(log);
    }
  })();

  return new Promise((resolve, reject) => {
    const pid = child.pid;
    const started = Date.now();
    let peakRssMb = 0;
    let killedFor: CommandResult["killedFor"] = null;

    // the bouncer: checks the build's weight twice a second
    const watchdog = setInterval(() => {
      if (pid === undefined) return;
      const rss = groupRssMb(pid);
      peakRssMb = Math.max(peakRssMb, rss);
      if (rss > options.maxRssMb) killedFor ??= "memory";
      else if (Date.now() - started > options.timeoutMs) killedFor ??= "timeout";
      else return;
      signalGroup(pid, "SIGKILL");
    }, WATCH_MS);

    child.once("error", (error) => {
      clearInterval(watchdog);
      reject(error);
    });
    child.once("exit", (code, signal) => {
      clearInterval(watchdog);
      if (pid !== undefined) killLeftovers(pid);
      resolve({ code, signal, peakRssMb, killedFor });
    });
  });
}
