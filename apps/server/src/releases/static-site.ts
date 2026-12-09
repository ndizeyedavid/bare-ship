import { existsSync } from "node:fs";
import { join } from "node:path";
import { currentLink } from "../paths.ts";
import { readManifest } from "./package-manifest.ts";

const OUTPUT_FOLDERS = ["dist", "build", "out"];
const VITE_PREVIEW = /^vite\s+preview\b/;

// no server of its own, just files: the cheapest tenant a 256 MiB box can have
export function staticFolder(dir: string): string | null {
  const manifest = readManifest(dir);
  const start = manifest.scripts.start?.trim();
  const hasServer = start === undefined ? manifest.main !== null : !VITE_PREVIEW.test(start);
  if (hasServer) return null;
  return OUTPUT_FOLDERS.find((name) => existsSync(join(dir, name, "index.html"))) ?? null;
}

export function activeSiteRoot(slug: string): string | null {
  try {
    const folder = staticFolder(currentLink(slug));
    return folder ? join(currentLink(slug), folder) : null;
  } catch {
    return null;
  }
}
