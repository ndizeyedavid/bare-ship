import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { masterKeyPath } from "../paths.ts";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const KEY_BYTES = 32;
const IV_BYTES = 12;

export function loadMasterKey(path: string = masterKeyPath()): Buffer {
  try {
    const key = readFileSync(path);
    if (key.length !== KEY_BYTES) throw new Error(`master key at ${path} is not ${KEY_BYTES} bytes`);
    return key;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const key = randomBytes(KEY_BYTES);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, key, { mode: 0o600, flag: "wx" });
  return key;
}

export function seal(key: Buffer, context: string, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64"));
  return [VERSION, ...parts].join(".");
}

export function unseal(key: Buffer, context: string, sealed: string): string {
  const [version, ...encoded] = sealed.split(".");
  const [iv, tag, body] = encoded.map((part) => Buffer.from(part, "base64"));
  if (version !== VERSION || !iv || !tag || !body) throw new Error("unreadable sealed value");
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
