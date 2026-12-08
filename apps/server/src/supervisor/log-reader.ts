import { open, stat } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import type { LogOptions } from "./supervisor.ts";

const TAIL_WINDOW_BYTES = 64 * 1024;
const FOLLOW_CHUNK_BYTES = 1024 * 1024;
const FOLLOW_POLL_MS = 500;
const DEFAULT_LINES = 200;

async function fileSize(path: string): Promise<number> {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

async function readRange(path: string, start: number, end: number): Promise<string> {
  const handle = await open(path, "r");
  try {
    const buffer = Buffer.alloc(end - start);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start);
    return buffer.toString("utf8", 0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function readTail(path: string, lines: number): Promise<{ lines: string[]; end: number }> {
  const end = await fileSize(path);
  if (end === 0 || lines <= 0) return { lines: [], end };
  const start = Math.max(0, end - TAIL_WINDOW_BYTES);
  const parts = (await readRange(path, start, end)).split("\n");
  if (start > 0) parts.shift();
  if (parts.at(-1) === "") parts.pop();
  return { lines: parts.slice(-lines), end };
}

async function pause(signal: AbortSignal | undefined): Promise<boolean> {
  try {
    await sleep(FOLLOW_POLL_MS, undefined, signal ? { signal } : {});
    return true;
  } catch {
    return false;
  }
}

export async function* readLogs(path: string, options: LogOptions = {}): AsyncGenerator<string> {
  const tail = await readTail(path, options.lines ?? DEFAULT_LINES);
  yield* tail.lines;
  if (!options.follow) return;

  let offset = tail.end;
  let partial = "";
  while (await pause(options.signal)) {
    const size = await fileSize(path);
    if (size < offset) offset = 0;
    if (size === offset) continue;
    offset = Math.max(offset, size - FOLLOW_CHUNK_BYTES);
    const parts = (partial + (await readRange(path, offset, size))).split("\n");
    offset = size;
    partial = parts.pop() ?? "";
    yield* parts;
  }
}
