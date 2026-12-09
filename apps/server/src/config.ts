import { fileURLToPath } from "node:url";
import { isDomain, isPort } from "./validation.ts";

export interface Config {
  port: number;
  domain: string;
  publicUrl: string;
  webhookSecret: string | null;
  githubApi: string;
  oidcIssuer: string;
  webDir: string;
  gitBase: string;
  nginxBin: string;
  nginxInclude: string;
  buildMaxRssMb: number;
  buildTimeoutMs: number;
  startTimeoutMs: number;
}

const MIN_SECRET_LENGTH = 20;

export class ConfigError extends Error {
  constructor(reason: string) {
    super(`bad configuration: ${reason}`);
    this.name = "ConfigError";
  }
}

function integer(raw: string | undefined, fallback: number): number {
  return raw === undefined ? fallback : Number(raw);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = integer(env.BARE_SHIP_PORT, 4600);
  const domain = env.BARE_SHIP_DOMAIN;
  const webhookSecret = env.BARE_SHIP_WEBHOOK_SECRET ?? "";
  const buildMaxRssMb = integer(env.BARE_SHIP_BUILD_MAX_RSS_MB, 160);

  if (!isPort(port)) throw new ConfigError("BARE_SHIP_PORT");
  if (!isDomain(domain)) throw new ConfigError("BARE_SHIP_DOMAIN");
  if (webhookSecret !== "" && webhookSecret.length < MIN_SECRET_LENGTH) {
    throw new ConfigError("BARE_SHIP_WEBHOOK_SECRET is too short");
  }
  if (!Number.isInteger(buildMaxRssMb) || buildMaxRssMb < 32) throw new ConfigError("BARE_SHIP_BUILD_MAX_RSS_MB");

  return {
    port,
    domain,
    publicUrl: env.BARE_SHIP_PUBLIC_URL ?? `http://${domain}`,
    webhookSecret: webhookSecret === "" ? null : webhookSecret,
    githubApi: env.BARE_SHIP_GITHUB_API ?? "https://api.github.com",
    oidcIssuer: env.BARE_SHIP_OIDC_ISSUER ?? "https://token.actions.githubusercontent.com",
    webDir: env.BARE_SHIP_WEB_DIR ?? fileURLToPath(new URL("../../web/dist", import.meta.url)),
    gitBase: env.BARE_SHIP_GIT_BASE ?? "https://github.com/",
    nginxBin: env.BARE_SHIP_NGINX_BIN ?? "nginx",
    nginxInclude: env.BARE_SHIP_NGINX_INCLUDE ?? "/etc/nginx/conf.d/bare-ship.conf",
    buildMaxRssMb,
    buildTimeoutMs: 20 * 60 * 1000,
    startTimeoutMs: 20_000,
  };
}
