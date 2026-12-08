import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { appsDir, runRecordPath } from "../paths.ts";
import { SLUG_PATTERN, validateSpec } from "./app-spec.ts";
import type { AppSpec, DesiredState, ExitInfo, RunState } from "./supervisor.ts";

export interface RunRecord {
  spec: AppSpec;
  desired: DesiredState;
  state: RunState;
  pid: number | null;
  startTicks: string | null;
  startedAt: number | null;
  restarts: number;
  failures: number;
  lastExit: ExitInfo | null;
}

export function emptyRecord(spec: AppSpec): RunRecord {
  return {
    spec,
    desired: "stopped",
    state: "stopped",
    pid: null,
    startTicks: null,
    startedAt: null,
    restarts: 0,
    failures: 0,
    lastExit: null,
  };
}

export class RunStore {
  slugs(): string[] {
    try {
      return readdirSync(appsDir()).filter((name) => SLUG_PATTERN.test(name));
    } catch {
      return [];
    }
  }

  load(slug: string): RunRecord | null {
    try {
      const record = JSON.parse(readFileSync(runRecordPath(slug), "utf8")) as RunRecord;
      if (record.spec.slug !== slug) return null;
      return { ...record, spec: validateSpec(record.spec) };
    } catch {
      return null;
    }
  }

  save(record: RunRecord): void {
    const path = runRecordPath(record.spec.slug);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.tmp`, JSON.stringify(record), { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
  }
}
