import type { Manifest } from "./package-manifest.ts";

export interface StartCommand {
  command: string;
  args: string[];
}

const NODE_SCRIPT = /^(?:node|nodemon)\s+((?:\.\/)?[A-Za-z0-9_][A-Za-z0-9_./-]*)$/;
const SAFE_FILE = /^(?:\.\/)?[A-Za-z0-9_][A-Za-z0-9_./-]*$/;

function isInsideRelease(file: string): boolean {
  return SAFE_FILE.test(file) && !file.split("/").includes("..");
}

// skipping the npm middleman (and any nodemon chaperone) saves whole idle processes, each a fifth of the box
export function startCommand(manifest: Pick<Manifest, "scripts" | "main">): StartCommand {
  const start = manifest.scripts.start?.trim();
  const file = start ? NODE_SCRIPT.exec(start)?.[1] : undefined;
  if (file && isInsideRelease(file)) return { command: process.execPath, args: [file] };
  if (start) return { command: "npm", args: ["run", "start"] };
  if (manifest.main && isInsideRelease(manifest.main)) return { command: process.execPath, args: [manifest.main] };
  throw new Error("no start script and no main entry in package.json");
}
