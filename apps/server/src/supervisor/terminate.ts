import { setTimeout as sleep } from "node:timers/promises";
import { groupPids, signalGroup } from "./proc.ts";

const POLL_MS = 100;
const KILL_WAIT_MS = 2_000;

async function waitUntilEmpty(pgid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (groupPids(pgid).length > 0) {
    if (Date.now() >= deadline) return false;
    await sleep(POLL_MS);
  }
  return true;
}

export async function terminateGroup(pgid: number, graceMs: number): Promise<void> {
  signalGroup(pgid, "SIGTERM");
  if (await waitUntilEmpty(pgid, graceMs)) return;
  signalGroup(pgid, "SIGKILL");
  await waitUntilEmpty(pgid, KILL_WAIT_MS);
}
