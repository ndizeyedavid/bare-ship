import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { setAsideConfig } from "./set-aside-config.ts";

export const VITE_CONFIG = { stem: "vite.config", extensions: ["js", "mjs", "ts", "cjs", "mts", "cts"] };

export function renderViteConfig(original: string | null, basePath: string | null): string {
  return [
    'import { loadConfigFromFile, mergeConfig } from "vite";',
    "",
    `const original = ${JSON.stringify(original)};`,
    `const base = ${JSON.stringify(basePath === null ? null : `${basePath}/`)};`,
    "const port = Number(process.env.PORT);",
    'const preview = port > 0 ? { port, strictPort: true, host: "127.0.0.1", allowedHosts: true } : {};',
    "",
    "export default async (env) => {",
    "  const loaded = original ? await loadConfigFromFile(env, original) : null;",
    "  return mergeConfig(loaded?.config ?? {}, { ...(base ? { base } : {}), preview });",
    "};",
    "",
  ].join("\n");
}

export function wrapViteConfig(dir: string, basePath: string | null): void {
  const original = setAsideConfig(dir, VITE_CONFIG.stem, VITE_CONFIG.extensions);
  writeFileSync(join(dir, "vite.config.mjs"), renderViteConfig(original, basePath));
}
