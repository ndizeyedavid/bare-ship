import { mkdirSync } from "node:fs";
import { nginxDir } from "../paths.ts";
import { writeChecked } from "./checked-write.ts";

export function ensureInclude(includePath: string, nginxBin: string): Promise<"unchanged" | "reloaded"> {
  mkdirSync(nginxDir(), { recursive: true, mode: 0o755 });
  return writeChecked(includePath, `include ${nginxDir()}/*.conf;\n`, nginxBin);
}
