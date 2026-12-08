import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { appDir } from "../../src/paths.ts";
import type { AppSpec } from "../../src/supervisor/supervisor.ts";

export const FAST = { tickMs: 100, backoffBaseMs: 50, backoffMaxMs: 200, stopGraceMs: 2_000 };

export function useTempHome(): string {
  const home = mkdtempSync(join(tmpdir(), "bare-ship-test-"));
  process.env.BARE_SHIP_HOME = home;
  return home;
}

export function nodeApp(slug: string, source: string, extra: Partial<AppSpec> = {}): AppSpec {
  const cwd = join(appDir(slug), "current");
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(cwd, "app.js"), source);
  return { slug, cwd, command: process.execPath, args: ["app.js"], env: {}, ...extra };
}

export async function waitFor<T>(probe: () => T | Promise<T>, timeoutMs = 10_000): Promise<NonNullable<T>> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("timed out waiting for condition");
    await sleep(50);
  }
}

export const STAY_UP = 'console.log("up"); setInterval(() => {}, 1000);';
