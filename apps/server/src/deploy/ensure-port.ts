import type { AppConfig, AppStore } from "../apps/app-store.ts";
import { pickPort } from "../apps/pick-port.ts";
import { note } from "../supervisor/log-file.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";

export async function ensurePort(supervisor: Supervisor, apps: AppStore, app: AppConfig, logPath: string): Promise<AppConfig> {
  const status = await supervisor.status(app.slug).catch(() => null);
  if (status?.state === "running") return app;
  const others = apps.all().filter((other) => other.slug !== app.slug);
  const picked = await pickPort(app.port, others);
  if (picked.port === app.port) return app;
  note(logPath, `deploy: ${picked.note}`);
  return apps.save({ ...app, port: picked.port });
}
