export interface SupervisorOptions {
  tickMs: number;
  stableMs: number;
  maxFailures: number;
  stopGraceMs: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  maxLogBytes: number;
  resolveEnv: (slug: string) => Record<string, string>;
}

export const DEFAULT_OPTIONS: SupervisorOptions = {
  tickMs: 2_000,
  stableMs: 30_000,
  maxFailures: 10,
  stopGraceMs: 10_000,
  backoffBaseMs: 1_000,
  backoffMaxMs: 60_000,
  maxLogBytes: 5 * 1024 * 1024,
  resolveEnv: () => ({}),
};
