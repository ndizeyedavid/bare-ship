import { execFile } from "node:child_process";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);

export class NginxConfigError extends Error {
  constructor(detail: string) {
    super(`nginx rejected the generated config, reverted: ${detail}`);
    this.name = "NginxConfigError";
  }
}

function readOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function put(path: string, content: string | null): void {
  if (content === null) {
    rmSync(path, { force: true });
    return;
  }
  writeFileSync(`${path}.tmp`, content, { mode: 0o644 });
  renameSync(`${path}.tmp`, path);
}

export async function writeChecked(
  path: string,
  next: string | null,
  nginxBin: string,
): Promise<"unchanged" | "reloaded"> {
  const previous = readOrNull(path);
  if (previous === next) return "unchanged";

  put(path, next);
  try {
    await run(nginxBin, ["-t"]);
  } catch (error) {
    put(path, previous);
    throw new NginxConfigError((error as { stderr?: string }).stderr?.trim() ?? String(error));
  }
  await run(nginxBin, ["-s", "reload"]);
  return "reloaded";
}
