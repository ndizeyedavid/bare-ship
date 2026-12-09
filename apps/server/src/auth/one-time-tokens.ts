import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

interface Pending {
  hash: Buffer;
  expiresAt: number;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export class OneTimeTokens {
  private pending: Pending[] = [];
  private readonly lifetimeMs: number;

  constructor(lifetimeMs: number) {
    this.lifetimeMs = lifetimeMs;
  }

  issue(nowMs: number = Date.now()): string {
    const token = randomBytes(32).toString("base64url");
    this.pending = [...this.live(nowMs), { hash: sha256(token), expiresAt: nowMs + this.lifetimeMs }];
    return token;
  }

  redeem(token: string, nowMs: number = Date.now()): boolean {
    const given = sha256(token);
    const live = this.live(nowMs);
    const match = live.find((entry) => timingSafeEqual(entry.hash, given));
    this.pending = live.filter((entry) => entry !== match);
    return match !== undefined;
  }

  private live(nowMs: number): Pending[] {
    return this.pending.filter((entry) => entry.expiresAt > nowMs);
  }
}
