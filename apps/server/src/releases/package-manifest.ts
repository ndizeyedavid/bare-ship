import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface Manifest {
  scripts: Record<string, string>;
  main: string | null;
}

export function readManifest(dir: string): Manifest {
  const raw: unknown = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (typeof raw !== "object" || raw === null) throw new Error("package.json is not an object");
  const { scripts, main } = raw as Record<string, unknown>;

  const known: Record<string, string> = {};
  if (typeof scripts === "object" && scripts !== null) {
    for (const [name, value] of Object.entries(scripts)) {
      if (typeof value === "string") known[name] = value;
    }
  }
  return { scripts: known, main: typeof main === "string" ? main : null };
}
