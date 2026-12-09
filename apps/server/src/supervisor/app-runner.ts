import type { ChildProcess } from "node:child_process";
import { runtimeLogPath } from "../paths.ts";
import { backoffDelayMs } from "./backoff.ts";
import { launch } from "./launcher.ts";
import { note, rotateIfLarge } from "./log-file.ts";
import type { SupervisorOptions } from "./options.ts";
import { groupRssMb, isSameProcess, killLeftovers, readStartTicks, signalGroup } from "./proc.ts";
import type { RunRecord, RunStore } from "./run-store.ts";
import type { AppSpec, AppStatus, ExitInfo } from "./supervisor.ts";
import { terminateGroup } from "./terminate.ts";

export class AppRunner {
  private record: RunRecord;
  private readonly store: RunStore;
  private readonly options: SupervisorOptions;
  private readonly logPath: string;
  private child: ChildProcess | null = null;
  private restartTimer: NodeJS.Timeout | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private disposed = false;

  constructor(record: RunRecord, store: RunStore, options: SupervisorOptions) {
    this.record = record;
    this.store = store;
    this.options = options;
    this.logPath = runtimeLogPath(record.spec.slug);
  }

  start(spec: AppSpec): Promise<AppStatus> {
    return this.enqueue(async () => {
      await this.halt();
      this.record = { ...this.record, spec, desired: "running", restarts: 0, failures: 0 };
      this.spawnNow();
      return this.status();
    });
  }

  stop(): Promise<AppStatus> {
    return this.enqueue(async () => {
      this.record.desired = "stopped";
      await this.halt();
      this.record.state = "stopped";
      this.store.save(this.record);
      return this.status();
    });
  }

  restart(): Promise<AppStatus> {
    return this.start(this.record.spec);
  }

  status(): AppStatus {
    const { spec, state, pid, restarts, startedAt, lastExit } = this.record;
    const running = state === "running" && pid !== null;
    return {
      slug: spec.slug,
      state,
      pid,
      restarts,
      startedAt: running ? startedAt : null,
      rssMb: running ? groupRssMb(pid) : null,
      lastExit,
    };
  }

  recover(): void {
    const { pid, startTicks, desired, state } = this.record;
    if (pid !== null && isSameProcess(pid, startTicks)) return;
    if (pid !== null) {
      killLeftovers(pid);
      this.record.pid = null;
    }
    if (desired !== "running" || state === "errored") return;
    this.record.failures = 0;
    this.spawnNow();
  }

  tick(): void {
    const { pid, startTicks, state, spec } = this.record;
    if (state !== "running" || pid === null) return;
    if (!isSameProcess(pid, startTicks)) {
      if (this.child === null) this.onExit(pid, null, null);
      else if (startTicks === null) this.record.startTicks = readStartTicks(pid);
      return;
    }
    rotateIfLarge(this.logPath, this.options.maxLogBytes);
    if (spec.maxRssMb !== undefined && groupRssMb(pid) > spec.maxRssMb) {
      note(this.logPath, `memory limit of ${spec.maxRssMb} MiB exceeded, killing`);
      signalGroup(pid, "SIGKILL");
    }
  }

  dispose(): void {
    this.disposed = true;
    this.cancelRestart();
  }

  private cancelRestart(): void {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async halt(): Promise<void> {
    this.cancelRestart();
    const { pid, startTicks } = this.record;
    if (pid === null) return;
    const ownsLiveChild = this.child !== null && this.child.exitCode === null && this.child.signalCode === null;
    this.record.pid = null;
    this.child = null;
    if (ownsLiveChild || isSameProcess(pid, startTicks)) await terminateGroup(pid, this.options.stopGraceMs);
    else killLeftovers(pid);
    this.record.lastExit = { code: null, signal: "SIGTERM", at: Date.now() };
    this.record.startedAt = null;
  }

  private spawnNow(): void {
    this.restartTimer = null;
    let child: ChildProcess;
    try {
      const { spec } = this.record;
      child = launch(spec, this.logPath, this.options.resolveEnv(spec.slug));
    } catch (error) {
      this.failedToSpawn(error);
      return;
    }
    child.on("error", (error) => note(this.logPath, `process error: ${error.message}`));
    const pid = child.pid;
    if (pid === undefined) {
      this.failedToSpawn(new Error("no pid"));
      return;
    }
    this.child = child;
    this.record.pid = pid;
    this.record.startTicks = readStartTicks(pid);
    this.record.startedAt = Date.now();
    this.record.state = "running";
    this.store.save(this.record);
    child.once("exit", (code, signal) => this.onExit(pid, code, signal));
  }

  private failedToSpawn(error: unknown): void {
    note(this.logPath, `spawn failed: ${error instanceof Error ? error.message : String(error)}`);
    this.record.startedAt = null;
    this.afterExit({ code: null, signal: null, at: Date.now() });
  }

  private onExit(pid: number, code: number | null, signal: string | null): void {
    if (this.disposed || this.record.pid !== pid) return;
    this.child = null;
    killLeftovers(pid);
    this.record.pid = null;
    this.afterExit({ code, signal, at: Date.now() });
  }

  private afterExit(exit: ExitInfo): void {
    const { stableMs, maxFailures, backoffBaseMs, backoffMaxMs } = this.options;
    const uptime = this.record.startedAt === null ? 0 : exit.at - this.record.startedAt;
    this.record.startedAt = null;
    this.record.lastExit = exit;
    this.record.failures = uptime >= stableMs ? 1 : this.record.failures + 1;

    if (this.record.failures > maxFailures) {
      this.record.state = "errored";
      note(this.logPath, `giving up after ${maxFailures} failed starts in a row`);
      this.store.save(this.record);
      return;
    }
    this.record.state = "backoff";
    this.record.restarts += 1;
    this.store.save(this.record);
    const delay = backoffDelayMs(this.record.failures, backoffBaseMs, backoffMaxMs);
    this.restartTimer = setTimeout(() => this.spawnNow(), delay);
  }
}
