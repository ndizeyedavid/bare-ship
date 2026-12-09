const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function shortSha(sha: string | null): string {
  return sha ? sha.slice(0, 7) : "none";
}

export function timeAgo(timestamp: number, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < MINUTE) return `${seconds}s ago`;
  if (seconds < HOUR) return `${Math.floor(seconds / MINUTE)}m ago`;
  if (seconds < DAY) return `${Math.floor(seconds / HOUR)}h ago`;
  return `${Math.floor(seconds / DAY)}d ago`;
}

export function duration(from: number, to: number | null): string {
  if (to === null) return "running";
  const seconds = Math.round((to - from) / 1000);
  return seconds < MINUTE ? `${seconds}s` : `${Math.floor(seconds / MINUTE)}m ${seconds % MINUTE}s`;
}

export function withoutScheme(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function parseEnvBlock(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of block.split("\n")) {
    const line = raw.trim();
    const split = line.indexOf("=");
    if (line === "" || line.startsWith("#") || split < 1) continue;
    const value = line.slice(split + 1).trim();
    const quoted = /^(["'])(.*)\1$/.exec(value);
    vars[line.slice(0, split).trim()] = quoted?.[2] ?? value;
  }
  return vars;
}

export function slugFromRepo(repo: string): string {
  const name = repo.slice(repo.indexOf("/") + 1).toLowerCase();
  return name.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}
