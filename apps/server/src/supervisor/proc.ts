import { readFileSync, readdirSync } from "node:fs";

interface ProcStat {
  state: string;
  pgrp: number;
  startTicks: string;
}

function readStat(pid: number): ProcStat | null {
  try {
    const raw = readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = raw.slice(raw.lastIndexOf(")") + 2).split(" ");
    const state = fields[0];
    const pgrp = fields[2];
    const startTicks = fields[19];
    if (!state || !pgrp || !startTicks) return null;
    return { state, pgrp: Number(pgrp), startTicks };
  } catch {
    return null;
  }
}

function isLive(stat: ProcStat | null): stat is ProcStat {
  return stat !== null && stat.state !== "Z";
}

export function readStartTicks(pid: number): string | null {
  const stat = readStat(pid);
  return isLive(stat) ? stat.startTicks : null;
}

export function isSameProcess(pid: number, startTicks: string | null): boolean {
  return startTicks !== null && readStartTicks(pid) === startTicks;
}

export function isPidTaken(pid: number): boolean {
  return isLive(readStat(pid));
}

export function groupPids(pgid: number): number[] {
  const pids: number[] = [];
  for (const entry of readdirSync("/proc")) {
    const pid = Number(entry);
    if (!Number.isInteger(pid)) continue;
    const stat = readStat(pid);
    if (isLive(stat) && stat.pgrp === pgid) pids.push(pid);
  }
  return pids;
}

function readRssKb(pid: number): number {
  try {
    const match = /^VmRSS:\s+(\d+) kB$/m.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
    return match?.[1] ? Number(match[1]) : 0;
  } catch {
    return 0;
  }
}

export function groupRssMb(pgid: number): number {
  const totalKb = groupPids(pgid).reduce((sum, pid) => sum + readRssKb(pid), 0);
  return Math.round((totalKb / 1024) * 10) / 10;
}

export function signalGroup(pgid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pgid, signal);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  }
}

// only shoots at ghosts: if the pid has a new tenant, the old group is already empty
export function killLeftovers(pgid: number): void {
  if (!isPidTaken(pgid)) signalGroup(pgid, "SIGKILL");
}
