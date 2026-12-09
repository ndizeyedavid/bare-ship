import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";

export function setAsideConfig(dir: string, stem: string, extensions: readonly string[]): string | null {
  const kept = extensions.map((extension) => `${stem}.original.${extension}`).find((name) => existsSync(join(dir, name)));
  if (kept) return kept;
  const extension = extensions.find((candidate) => existsSync(join(dir, `${stem}.${candidate}`)));
  if (!extension) return null;
  renameSync(join(dir, `${stem}.${extension}`), join(dir, `${stem}.original.${extension}`));
  return `${stem}.original.${extension}`;
}
