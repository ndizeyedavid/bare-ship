export const REPO_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
export const BRANCH_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;
export const SHA_PATTERN = /^[0-9a-f]{40}$/;
export const DOMAIN_PATTERN =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const MIN_PORT = 1024;
const MAX_PORT = 65535;

export function isRepo(value: unknown): value is string {
  return typeof value === "string" && REPO_PATTERN.test(value) && !value.includes("..");
}

export function isBranch(value: unknown): value is string {
  return typeof value === "string" && BRANCH_PATTERN.test(value) && !value.includes("..");
}

export function isSha(value: unknown): value is string {
  return typeof value === "string" && SHA_PATTERN.test(value);
}

export function isDomain(value: unknown): value is string {
  return typeof value === "string" && DOMAIN_PATTERN.test(value);
}

export function isPort(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_PORT && value <= MAX_PORT;
}
