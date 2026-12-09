import { readdirSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync } from "node:fs";
import { basename, join } from "node:path";
import { currentLink, releasesDir } from "../paths.ts";
import { SHA_PATTERN } from "../validation.ts";

export function activeRelease(slug: string): string | null {
  try {
    return basename(readlinkSync(currentLink(slug)));
  } catch {
    return null;
  }
}

export function activateRelease(slug: string, sha: string): string | null {
  const previous = activeRelease(slug);
  const link = currentLink(slug);
  const staged = `${link}.next`;
  rmSync(staged, { force: true });
  symlinkSync(join("releases", sha), staged);
  renameSync(staged, link);
  return previous;
}

export function deactivateRelease(slug: string): void {
  rmSync(currentLink(slug), { force: true });
}

export function pruneReleases(slug: string, keep: number): string[] {
  const root = releasesDir(slug);
  const active = activeRelease(slug);
  const newestFirst = readdirSync(root)
    .filter((name) => SHA_PATTERN.test(name))
    .map((name) => ({ name, mtime: statSync(join(root, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  const removed: string[] = [];
  for (const { name } of newestFirst.slice(keep)) {
    if (name === active) continue;
    rmSync(join(root, name), { recursive: true, force: true });
    removed.push(name);
  }
  return removed;
}
