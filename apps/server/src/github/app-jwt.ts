import { createSign } from "node:crypto";

const CLOCK_SKEW_SECONDS = 60;
const LIFETIME_SECONDS = 540;

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function createAppJwt(appId: number, pem: string, nowMs: number = Date.now()): string {
  const now = Math.floor(nowMs / 1000);
  const claims = { iat: now - CLOCK_SKEW_SECONDS, exp: now + LIFETIME_SECONDS, iss: String(appId) };
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(pem, "base64url");
  return `${unsigned}.${signature}`;
}
