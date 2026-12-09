import { createWriteStream, statSync, truncateSync } from "node:fs";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Upload } from "./upload-sessions.ts";

export class UploadError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "UploadError";
    this.statusCode = statusCode;
  }
}

function limiter(maxBytes: number): Transform {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      seen += chunk.length;
      done(seen > maxBytes ? new UploadError(413, "the build is too large for this server") : null, chunk);
    },
  });
}

// a retried part is waved through, a skipped one is sent back to the queue
export async function appendPart(upload: Upload, index: number, body: Readable, maxTotalBytes: number): Promise<void> {
  if (index < upload.nextPart) return;
  if (index > upload.nextPart) throw new UploadError(409, `expected part ${upload.nextPart}, got ${index}`);
  try {
    await pipeline(body, limiter(maxTotalBytes - upload.bytes), createWriteStream(upload.path, { flags: "a", mode: 0o600 }));
  } catch (error) {
    truncateSync(upload.path, upload.bytes);
    throw error;
  }
  upload.bytes = statSync(upload.path).size;
  upload.nextPart += 1;
}
