const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const RESERVED = new Set(["PORT", "HOST", "PATH", "HOME"]);
const MAX_VALUE_BYTES = 8 * 1024;

export class InvalidEnvError extends Error {
  constructor(reason: string) {
    super(`invalid env var: ${reason}`);
    this.name = "InvalidEnvError";
  }
}

export function assertEnvKey(key: string): void {
  if (!KEY_PATTERN.test(key)) throw new InvalidEnvError("key must be letters, digits and underscores");
  if (RESERVED.has(key.toUpperCase())) throw new InvalidEnvError(`${key} is set by the platform`);
}

export function assertEnvValue(value: string): void {
  if (value.includes("\0")) throw new InvalidEnvError("value contains a NUL byte");
  if (Buffer.byteLength(value) > MAX_VALUE_BYTES) throw new InvalidEnvError("value is larger than 8 KiB");
}
