export type AppState = "running" | "static" | "stopped" | "backoff" | "errored" | "never started";

export type BuildTarget = "server" | "github";

export interface BuildInfo {
  target: BuildTarget;
  workflow: { path: string; content: string; addUrl: string } | null;
}

export interface AppSummary {
  slug: string;
  repo: string;
  branch: string;
  port: number;
  domain: string | null;
  url: string;
  buildOn: BuildTarget;
  release: string | null;
  state: AppState;
  pid: number | null;
  rssMb: number | null;
  restarts: number;
}

export type DeployStatus = "waiting" | "queued" | "building" | "live" | "failed";

export interface Deploy {
  id: number;
  appSlug: string;
  sha: string;
  status: DeployStatus;
  error: string | null;
  queuedAt: number;
  finishedAt: number | null;
}

export interface Overview {
  domain: string;
  queued: number;
  memory: { limitMb: number | null; usedMb: number } | null;
}

export interface GitHubStatus {
  connected: boolean;
  app?: string;
  installUrl?: string;
}

export interface Repo {
  repo: string;
  private: boolean;
  defaultBranch: string;
}

export interface NewApp {
  slug: string;
  repo: string;
  branch: string;
  port?: number;
  domain?: string;
}

export interface AddedApp extends AppSummary {
  notes: string[];
}
