import { verify } from "node:crypto";
import type { OidcKeys } from "./oidc-keys.ts";

export interface BuildClaims {
  repository: string;
  ref: string;
  sha: string;
  runId: string | null;
}

export interface ExpectedToken {
  issuer: string;
  audience: string;
}

export class OidcError extends Error {
  readonly statusCode = 401;

  constructor(reason: string) {
    super(`build token refused: ${reason}`);
    this.name = "OidcError";
  }
}

const CLOCK_SKEW_SECONDS = 60;

function decode(part: string | undefined): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(Buffer.from(part ?? "", "base64url").toString("utf8"));
    if (typeof value === "object" && value !== null) return value as Record<string, unknown>;
  } catch {
    throw new OidcError("not a token");
  }
  throw new OidcError("not a token");
}

function hasAudience(claim: unknown, audience: string): boolean {
  return Array.isArray(claim) ? claim.includes(audience) : claim === audience;
}

function text(claims: Record<string, unknown>, name: string): string {
  const value = claims[name];
  if (typeof value !== "string" || value === "") throw new OidcError(`no ${name} claim`);
  return value;
}

export async function verifyBuildToken(token: string, keys: OidcKeys, expected: ExpectedToken, now: number = Date.now()): Promise<BuildClaims> {
  const [head, body, signature, ...rest] = token.split(".");
  if (!head || !body || !signature || rest.length > 0) throw new OidcError("not a token");
  const header = decode(head);
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new OidcError("unsupported signature");
  const key = await keys.find(header.kid, now);
  if (!key) throw new OidcError("unknown signing key");
  if (!verify("RSA-SHA256", Buffer.from(`${head}.${body}`), key, Buffer.from(signature, "base64url"))) {
    throw new OidcError("bad signature");
  }

  const claims = decode(body);
  const seconds = now / 1000;
  if (claims.iss !== expected.issuer) throw new OidcError("wrong issuer");
  if (!hasAudience(claims.aud, expected.audience)) throw new OidcError("wrong audience");
  if (typeof claims.exp !== "number" || claims.exp < seconds) throw new OidcError("expired");
  if (typeof claims.nbf === "number" && claims.nbf > seconds + CLOCK_SKEW_SECONDS) throw new OidcError("not valid yet");
  const runId = typeof claims.run_id === "string" && /^\d+$/.test(claims.run_id) ? claims.run_id : null;
  return { repository: text(claims, "repository"), ref: text(claims, "ref"), sha: text(claims, "sha"), runId };
}
