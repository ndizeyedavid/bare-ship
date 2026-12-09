import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { setAsideConfig } from "./set-aside-config.ts";

export const NEXT_CONFIG = { stem: "next.config", extensions: ["js", "mjs", "ts"] };

export function renderNextConfig(original: string | null, basePath: string): string {
  const load = original ? [`import * as loaded from ${JSON.stringify(`./${original}`)};`, "const original = loaded.default ?? loaded;"] : ["const original = {};"];
  return [
    ...load,
    "",
    "export default async function config(phase, context) {",
    '  const resolved = typeof original === "function" ? await original(phase, context) : original;',
    `  return { ...resolved, basePath: ${JSON.stringify(basePath)} };`,
    "}",
    "",
  ].join("\n");
}

export function wrapNextConfig(dir: string, basePath: string): void {
  const original = setAsideConfig(dir, NEXT_CONFIG.stem, NEXT_CONFIG.extensions);
  writeFileSync(join(dir, "next.config.mjs"), renderNextConfig(original, basePath));
}
