import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

interface Session {
  tokenHash: Buffer;
  state: string;
  expiresAt: number;
}

const LIFETIME_MS = 24 * 60 * 60 * 1000;

function hash(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function matches(expected: Buffer, given: string): boolean {
  return timingSafeEqual(expected, hash(given));
}

export class SetupSessions {
  private session: Session | null = null;

  open(nowMs: number = Date.now()): string {
    const token = randomBytes(32).toString("base64url");
    this.session = { tokenHash: hash(token), state: randomBytes(24).toString("base64url"), expiresAt: nowMs + LIFETIME_MS };
    return token;
  }

  stateFor(token: string, nowMs: number = Date.now()): string | null {
    const live = this.live(nowMs);
    return live && matches(live.tokenHash, token) ? live.state : null;
  }

  consume(state: string, nowMs: number = Date.now()): boolean {
    const live = this.live(nowMs);
    if (!live || !matches(hash(live.state), state)) return false;
    this.session = null;
    return true;
  }

  private live(nowMs: number): Session | null {
    if (this.session && this.session.expiresAt <= nowMs) this.session = null;
    return this.session;
  }
}
