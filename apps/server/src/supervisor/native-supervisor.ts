import { runtimeLogPath } from "../paths.ts";
import { AppRunner } from "./app-runner.ts";
import { assertSlug, validateSpec } from "./app-spec.ts";
import { readLogs } from "./log-reader.ts";
import { DEFAULT_OPTIONS, type SupervisorOptions } from "./options.ts";
import { RunStore, emptyRecord } from "./run-store.ts";
import {
  type AppSpec,
  type AppStatus,
  type LogOptions,
  type Supervisor,
  UnknownAppError,
} from "./supervisor.ts";

export class NativeSupervisor implements Supervisor {
  private readonly runners = new Map<string, AppRunner>();
  private readonly store = new RunStore();
  private readonly options: SupervisorOptions;
  private readonly ticker: NodeJS.Timeout;

  constructor(overrides: Partial<SupervisorOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...overrides };
    this.ticker = setInterval(() => this.tick(), this.options.tickMs);
  }

  recover(): void {
    for (const slug of this.store.slugs()) {
      if (this.runners.has(slug)) continue;
      const record = this.store.load(slug);
      if (!record) continue;
      const runner = new AppRunner(record, this.store, this.options);
      this.runners.set(slug, runner);
      runner.recover();
    }
  }

  async start(spec: AppSpec): Promise<AppStatus> {
    const valid = validateSpec(spec);
    let runner = this.runners.get(valid.slug);
    if (!runner) {
      runner = new AppRunner(emptyRecord(valid), this.store, this.options);
      this.runners.set(valid.slug, runner);
    }
    return runner.start(valid);
  }

  async stop(slug: string): Promise<AppStatus> {
    return this.runner(slug).stop();
  }

  async restart(slug: string): Promise<AppStatus> {
    return this.runner(slug).restart();
  }

  async status(slug: string): Promise<AppStatus> {
    return this.runner(slug).status();
  }

  logs(slug: string, options: LogOptions = {}): AsyncIterable<string> {
    this.runner(slug);
    return readLogs(runtimeLogPath(slug), options);
  }

  close(): void {
    clearInterval(this.ticker);
    for (const runner of this.runners.values()) runner.dispose();
  }

  private tick(): void {
    for (const runner of this.runners.values()) runner.tick();
  }

  private runner(slug: string): AppRunner {
    assertSlug(slug);
    const runner = this.runners.get(slug);
    if (!runner) throw new UnknownAppError(slug);
    return runner;
  }
}
