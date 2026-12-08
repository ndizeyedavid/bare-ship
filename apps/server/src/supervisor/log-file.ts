import { appendFileSync, copyFileSync, mkdirSync, statSync, truncateSync } from "node:fs";
import { dirname } from "node:path";

export function note(logPath: string, message: string): void {
  try {
    mkdirSync(dirname(logPath), { recursive: true });
    appendFileSync(logPath, `[bare-ship] ${new Date().toISOString()} ${message}\n`);
  } catch {
    return;
  }
}

export function rotateIfLarge(logPath: string, maxBytes: number): void {
  try {
    if (statSync(logPath).size <= maxBytes) return;
    copyFileSync(logPath, `${logPath}.1`);
    truncateSync(logPath, 0);
  } catch {
    return;
  }
}
