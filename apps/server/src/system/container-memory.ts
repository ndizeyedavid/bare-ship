import { readFileSync } from "node:fs";

export interface ContainerMemory {
  limitMb: number | null;
  usedMb: number;
}

const V2 = "/sys/fs/cgroup";
const V1 = "/sys/fs/cgroup/memory";
const UNLIMITED_BYTES = 2 ** 50;

function read(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function stat(text: string | null, key: string): number {
  const match = text ? new RegExp(`^${key} (\\d+)$`, "m").exec(text) : null;
  return match?.[1] ? Number(match[1]) : 0;
}

function toMb(bytes: number): number {
  return Math.round(bytes / 1024 / 1024);
}

function limit(raw: string | null): number | null {
  const bytes = Number(raw?.trim());
  return Number.isFinite(bytes) && bytes < UNLIMITED_BYTES ? toMb(bytes) : null;
}

export function containerMemory(): ContainerMemory | null {
  const v2Limit = read(`${V2}/memory.max`);
  if (v2Limit !== null) return { limitMb: limit(v2Limit), usedMb: toMb(stat(read(`${V2}/memory.stat`), "anon")) };
  const v1Limit = read(`${V1}/memory.limit_in_bytes`);
  if (v1Limit !== null) return { limitMb: limit(v1Limit), usedMb: toMb(stat(read(`${V1}/memory.stat`), "total_rss")) };
  return null;
}
