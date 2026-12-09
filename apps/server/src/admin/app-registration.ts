import type { AppConfig } from "../apps/app-store.ts";
import { pickPort } from "../apps/pick-port.ts";
import type { AdminDeps } from "./admin-deps.ts";
import { HttpError } from "./http-error.ts";

export interface Registration {
  app: AppConfig;
  notes: string[];
}

function text(body: Record<string, unknown>, name: string): string {
  const value = body[name];
  return typeof value === "string" ? value.trim() : "";
}

function wantedPort(body: Record<string, unknown>, existing: AppConfig | undefined): number | undefined {
  const { port } = body;
  if (port === undefined || port === null || port === "") return existing?.port;
  if (typeof port !== "number") throw new HttpError(400, "port must be a number");
  return port;
}

export async function registerApp(deps: AdminDeps, raw: unknown): Promise<Registration> {
  if (typeof raw !== "object" || raw === null) throw new HttpError(400, "expected an app");
  const body = raw as Record<string, unknown>;
  const slug = text(body, "slug");
  const existing = deps.apps.bySlug(slug);
  const others = deps.apps.all().filter((other) => other.slug !== slug);
  const wanted = wantedPort(body, existing);
  const picked = wanted !== undefined && wanted === existing?.port ? { port: wanted, note: null } : await pickPort(wanted, others);
  const app = deps.apps.save({
    slug,
    repo: text(body, "repo"),
    branch: text(body, "branch"),
    port: picked.port,
    domain: text(body, "domain") || null,
  });
  const notes = picked.note ? [picked.note] : [];
  if ((await deps.isNodeRepo?.(app)) === false) notes.push(`${app.repo} has no package.json on ${app.branch}, so it will not deploy: bare-ship only deploys Node apps`);
  return { app, notes };
}
