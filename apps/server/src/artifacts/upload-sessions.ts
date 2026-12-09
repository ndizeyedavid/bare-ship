import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { artifactsDir } from "../paths.ts";

export interface Upload {
  slug: string;
  sha: string;
  path: string;
  nextPart: number;
  bytes: number;
  expiresAt: number;
}

const LIFETIME_MS = 15 * 60 * 1000;

export class UploadSessions {
  private readonly open = new Map<string, Upload>();

  start(slug: string, sha: string, now: number = Date.now()): string {
    this.dropExpired(now);
    mkdirSync(artifactsDir(slug), { recursive: true, mode: 0o700 });
    const id = randomBytes(32).toString("base64url");
    const path = join(artifactsDir(slug), `${sha}.${id.slice(0, 12)}.tgz`);
    this.open.set(id, { slug, sha, path, nextPart: 0, bytes: 0, expiresAt: now + LIFETIME_MS });
    return id;
  }

  find(slug: string, id: string, now: number = Date.now()): Upload | null {
    const upload = this.open.get(id);
    return upload && upload.slug === slug && upload.expiresAt > now ? upload : null;
  }

  finish(id: string): void {
    this.open.delete(id);
  }

  private dropExpired(now: number): void {
    for (const [id, upload] of this.open) {
      if (upload.expiresAt > now) continue;
      rmSync(upload.path, { force: true });
      this.open.delete(id);
    }
  }
}
