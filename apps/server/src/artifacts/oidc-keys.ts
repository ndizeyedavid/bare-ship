import { type JsonWebKey, type KeyObject, createPublicKey } from "node:crypto";

export type FetchJson = (url: string) => Promise<unknown>;

const REFRESH_AFTER_MS = 60 * 60 * 1000;
const RETRY_AFTER_MS = 60 * 1000;

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`could not load signing keys: ${response.status}`);
  return response.json();
}

function isSigningKey(value: unknown): value is JsonWebKey & { kid: string } {
  return typeof value === "object" && value !== null && typeof (value as { kid?: unknown }).kid === "string";
}

export class OidcKeys {
  private readonly url: string;
  private readonly load: FetchJson;
  private keys = new Map<string, KeyObject>();
  private loadedAt = 0;

  constructor(issuer: string, load: FetchJson = fetchJson) {
    this.url = `${issuer}/.well-known/jwks`;
    this.load = load;
  }

  async find(kid: string, now: number = Date.now()): Promise<KeyObject | null> {
    const known = this.keys.get(kid);
    const age = now - this.loadedAt;
    if (known && age < REFRESH_AFTER_MS) return known;
    if (!known && age < RETRY_AFTER_MS) return null;
    await this.refresh(now);
    return this.keys.get(kid) ?? null;
  }

  private async refresh(now: number): Promise<void> {
    const body = await this.load(this.url);
    const listed = typeof body === "object" && body !== null ? (body as { keys?: unknown }).keys : null;
    const fresh = new Map<string, KeyObject>();
    for (const key of Array.isArray(listed) ? listed : []) {
      if (isSigningKey(key)) fresh.set(key.kid, createPublicKey({ key, format: "jwk" }));
    }
    this.keys = fresh;
    this.loadedAt = now;
  }
}
