export type DesiredState = "running" | "stopped";
export type RunState = "running" | "stopped" | "backoff" | "errored";

export interface AppSpec {
  slug: string;
  cwd: string;
  command: string;
  args: readonly string[];
  env: Readonly<Record<string, string>>;
  maxRssMb?: number;
}

export interface ExitInfo {
  code: number | null;
  signal: string | null;
  at: number;
}

export interface AppStatus {
  slug: string;
  state: RunState;
  pid: number | null;
  restarts: number;
  startedAt: number | null;
  rssMb: number | null;
  lastExit: ExitInfo | null;
}

export interface LogOptions {
  lines?: number;
  follow?: boolean;
  signal?: AbortSignal;
}

export interface Supervisor {
  start(spec: AppSpec): Promise<AppStatus>;
  stop(slug: string): Promise<AppStatus>;
  restart(slug: string): Promise<AppStatus>;
  status(slug: string): Promise<AppStatus>;
  logs(slug: string, options?: LogOptions): AsyncIterable<string>;
}

export class UnknownAppError extends Error {
  constructor(slug: string) {
    super(`unknown app: ${slug}`);
    this.name = "UnknownAppError";
  }
}
