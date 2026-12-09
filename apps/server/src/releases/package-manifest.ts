import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface Manifest {
  scripts: Record<string, string>;
  main: string | null;
  dependencies: string[];
}

function keys(value: unknown): string[] {
  return typeof value === "object" && value !== null ? Object.keys(value) : [];
}

export function readManifest(dir: string): Manifest {
  const raw: unknown = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (typeof raw !== "object" || raw === null) throw new Error("package.json is not an object");
  const { scripts, main, dependencies, devDependencies } = raw as Record<string, unknown>;

  const known: Record<string, string> = {};
  if (typeof scripts === "object" && scripts !== null) {
    for (const [name, value] of Object.entries(scripts)) {
      if (typeof value === "string") known[name] = value;
    }
  }
  return {
    scripts: known,
    main: typeof main === "string" ? main : null,
    dependencies: [...keys(dependencies), ...keys(devDependencies)],
  };
}
