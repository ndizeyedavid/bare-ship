import { isAbsolute, relative, resolve } from "node:path";
import { appDir } from "../paths.ts";
import type { AppSpec } from "./supervisor.ts";

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const MIN_RSS_MB = 16;
const MAX_RSS_MB = 4096;

export class InvalidSpecError extends Error {
  constructor(reason: string) {
    super(`invalid app spec: ${reason}`);
    this.name = "InvalidSpecError";
  }
}

export function assertSlug(slug: string): void {
  if (!SLUG_PATTERN.test(slug)) throw new InvalidSpecError("slug");
}

function isInside(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path !== "" && !path.startsWith("..") && !isAbsolute(path);
}

function hasNul(value: string): boolean {
  return value.includes("\0");
}

export function validateSpec(spec: AppSpec): AppSpec {
  assertSlug(spec.slug);

  const cwd = resolve(spec.cwd);
  if (!isAbsolute(spec.cwd) || !isInside(appDir(spec.slug), cwd)) {
    throw new InvalidSpecError("cwd must be inside the app directory");
  }
  if (spec.command === "" || hasNul(spec.command)) throw new InvalidSpecError("command");
  if (spec.args.some(hasNul)) throw new InvalidSpecError("args");

  for (const [key, value] of Object.entries(spec.env)) {
    if (!ENV_KEY_PATTERN.test(key) || hasNul(value)) throw new InvalidSpecError(`env ${key}`);
  }

  const limit = spec.maxRssMb;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < MIN_RSS_MB || limit > MAX_RSS_MB)) {
    throw new InvalidSpecError("maxRssMb");
  }

  const clean: AppSpec = {
    slug: spec.slug,
    cwd,
    command: spec.command,
    args: [...spec.args],
    env: { ...spec.env },
  };
  if (limit !== undefined) clean.maxRssMb = limit;
  return clean;
}
